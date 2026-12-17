import { isTreeLeavesTileGid } from "@/levels/tiles";
import { rectsOverlap } from "@/physics";
import type { Rect, Vec2 } from "@/types";

/** Travel through overlapping foliage, in pixels, per spawned particle. */
export const FOLIAGE_PARTICLE_SPAWN_SPACING = 4;

/** Inherited share of the player's velocity at spawn. */
export const FOLIAGE_PARTICLE_CARRY = 0.22;

/** Half-width of the spawn cluster around the tile's horizontal center. */
export const FOLIAGE_PARTICLE_SPAWN_SPREAD_X = 5;

/** How far above the tile's bottom edge particles may spawn, in pixels. */
export const FOLIAGE_PARTICLE_SPAWN_SPREAD_Y = 3;

export const FOLIAGE_PARTICLE_MIN_LIFETIME = 0.32;
export const FOLIAGE_PARTICLE_MAX_LIFETIME = 0.7;
export const FOLIAGE_PARTICLE_MAX_COUNT = 96;

/** Particles released in one occupancy enter or exit. */
export const FOLIAGE_PARTICLE_BURST_COUNT = 12;

/** Half-angle of occupancy-burst spray, in radians. */
export const FOLIAGE_PARTICLE_BURST_ANGLE_SPREAD = 0.45;

/** Shared gust speed, in pixels per second. Identical for every particle. */
export const FOLIAGE_TURBULENCE_GUST = 14;

/** Spatial eddy speed, in pixels per second. Weaker than the shared gust. */
export const FOLIAGE_TURBULENCE_SWIRL = 9;

const MOVE_SPEED_EPSILON = 1;
const CARRY_DECAY = 3.2;

const PARTICLE_COLORS: readonly number[] = [
  0x4e9a45,
  0x8fd46a,
  0xb6e08a,
  0x6bb85a,
];

export interface FoliageParticlePlayer {
  readonly bounds: Rect;
  readonly velocity: Vec2;
}

export interface LeafOccupancyParticlePlayer extends FoliageParticlePlayer {
  readonly inLeaves: boolean;
}

export interface FoliageParticleEmitter {
  readonly bounds: Rect;
}

export interface CollectLeafFoliageEmittersOptions {
  readonly data: readonly number[];
  readonly width: number;
  readonly height: number;
  readonly tileSize: number;
}

export interface FoliageParticle {
  readonly x: number;
  readonly y: number;
  readonly spawnVx: number;
  readonly spawnVy: number;
  readonly age: number;
  readonly lifetime: number;
  readonly color: number;
}

export interface FoliageParticleSystemState {
  readonly nextId: number;
  readonly elapsed: number;
  readonly spawnRemainder: number;
  readonly particles: readonly FoliageParticle[];
}

export function createFoliageParticleSystemState(): FoliageParticleSystemState {
  return {
    nextId: 0,
    elapsed: 0,
    spawnRemainder: 0,
    particles: [],
  };
}

/**
 * Shared air current at a world point. Nearby samples agree; every particle
 * also rides the same time-varying gust so the cloud moves as one.
 */
export function foliageTurbulence(x: number, y: number, time: number): Vec2 {
  const gustAngle = time * 2.35;
  const gustX = Math.cos(gustAngle) * FOLIAGE_TURBULENCE_GUST;
  const gustY = Math.sin(gustAngle * 0.71 + 1.2) * FOLIAGE_TURBULENCE_GUST * 0.62;

  const t = time * 1.85;
  const k1 = 0.11;
  const k2 = 0.13;
  const k3 = 0.07;
  const k4 = 0.09;
  const a = 0.55;
  const dPhiDy =
    Math.sin(k1 * x + 2.1 * t) * (-k2 * Math.sin(k2 * y + 1.7 * t)) +
    a * Math.sin(k3 * x - 1.3 * t) * (-k4 * Math.sin(k4 * y + 2.4 * t));
  const dPhiDx =
    k1 * Math.cos(k1 * x + 2.1 * t) * Math.cos(k2 * y + 1.7 * t) +
    a * k3 * Math.cos(k3 * x - 1.3 * t) * Math.cos(k4 * y + 2.4 * t);
  const swirlScale = FOLIAGE_TURBULENCE_SWIRL / 0.18;

  return {
    x: gustX + dPhiDy * swirlScale,
    y: gustY - dPhiDx * swirlScale,
  };
}

function hash01(value: number): number {
  let hash = Math.imul(value ^ 0x9e3779b9, 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  hash ^= hash >>> 16;
  return (hash >>> 0) / 4294967296;
}

/**
 * One emitter per tree-leaf cell so travel through the canopy sheds particles
 * the same way overlapping grass does.
 */
export function collectLeafFoliageEmitters(
  options: CollectLeafFoliageEmittersOptions,
): readonly FoliageParticleEmitter[] {
  const { data, width, height, tileSize } = options;
  const emitters: FoliageParticleEmitter[] = [];
  for (let index = 0; index < data.length; index += 1) {
    if (!isTreeLeavesTileGid(data[index] ?? 0)) {
      continue;
    }
    const tileX = index % width;
    const tileY = Math.floor(index / width);
    if (tileY >= height) {
      continue;
    }
    emitters.push({
      bounds: {
        x: tileX * tileSize,
        y: tileY * tileSize,
        width: tileSize,
        height: tileSize,
      },
    });
  }
  return emitters;
}

function overlappingEmitters(
  player: Rect,
  emitters: readonly FoliageParticleEmitter[],
): FoliageParticleEmitter[] {
  return emitters.filter((emitter) => rectsOverlap(player, emitter.bounds));
}

function rectCenter(bounds: Rect): Vec2 {
  return {
    x: bounds.x + bounds.width / 2,
    y: bounds.y + bounds.height / 2,
  };
}

function rotate(velocity: Vec2, angle: number): Vec2 {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: velocity.x * cos - velocity.y * sin,
    y: velocity.x * sin + velocity.y * cos,
  };
}

function negate(velocity: Vec2): Vec2 {
  return {
    x: velocity.x === 0 ? 0 : -velocity.x,
    y: velocity.y === 0 ? 0 : -velocity.y,
  };
}

/**
 * Spray direction for a tree-leaves occupancy crossing: opposite the approach
 * on enter, with the departure on exit. Near-zero velocity falls back to the
 * bounds travel.
 */
export function leafOccupancyBurstVelocity(
  previous: LeafOccupancyParticlePlayer,
  next: LeafOccupancyParticlePlayer,
): Vec2 | null {
  if (previous.inLeaves === next.inLeaves) {
    return null;
  }
  const source = previous.inLeaves ? next.velocity : previous.velocity;
  if (Math.hypot(source.x, source.y) > MOVE_SPEED_EPSILON) {
    return previous.inLeaves ? { x: source.x, y: source.y } : negate(source);
  }
  const from = rectCenter(previous.bounds);
  const to = rectCenter(next.bounds);
  const delta = { x: to.x - from.x, y: to.y - from.y };
  if (Math.hypot(delta.x, delta.y) <= MOVE_SPEED_EPSILON) {
    return null;
  }
  return previous.inLeaves ? delta : negate(delta);
}

function spawnParticle(
  id: number,
  tile: Rect,
  velocity: Vec2,
): FoliageParticle {
  const u = hash01(id);
  const v = hash01(id ^ 0x85ebca6b);
  const lifeMix = hash01(id ^ 0x27d4eb2f);
  const colorIndex = Math.floor(u * PARTICLE_COLORS.length);
  return {
    x: tile.x + tile.width / 2 + (u - 0.5) * 2 * FOLIAGE_PARTICLE_SPAWN_SPREAD_X,
    y: tile.y + tile.height - 1 - v * FOLIAGE_PARTICLE_SPAWN_SPREAD_Y,
    spawnVx: velocity.x * FOLIAGE_PARTICLE_CARRY,
    spawnVy: velocity.y * FOLIAGE_PARTICLE_CARRY,
    age: 0,
    lifetime:
      FOLIAGE_PARTICLE_MIN_LIFETIME +
      lifeMix * (FOLIAGE_PARTICLE_MAX_LIFETIME - FOLIAGE_PARTICLE_MIN_LIFETIME),
    color: PARTICLE_COLORS[colorIndex] ?? PARTICLE_COLORS[0] ?? 0x8fd46a,
  };
}

function spawnBurstParticle(
  id: number,
  origin: Vec2,
  velocity: Vec2,
): FoliageParticle {
  const u = hash01(id);
  const v = hash01(id ^ 0x85ebca6b);
  const lifeMix = hash01(id ^ 0x27d4eb2f);
  const angleMix = hash01(id ^ 0xc2b2ae35);
  const colorIndex = Math.floor(u * PARTICLE_COLORS.length);
  const carried = {
    x: velocity.x * FOLIAGE_PARTICLE_CARRY,
    y: velocity.y * FOLIAGE_PARTICLE_CARRY,
  };
  const spray = rotate(
    carried,
    (angleMix - 0.5) * 2 * FOLIAGE_PARTICLE_BURST_ANGLE_SPREAD,
  );
  return {
    x: origin.x + (u - 0.5) * 2 * FOLIAGE_PARTICLE_SPAWN_SPREAD_X,
    y: origin.y + (v - 0.5) * 2 * FOLIAGE_PARTICLE_SPAWN_SPREAD_Y,
    spawnVx: spray.x,
    spawnVy: spray.y,
    age: 0,
    lifetime:
      FOLIAGE_PARTICLE_MIN_LIFETIME +
      lifeMix * (FOLIAGE_PARTICLE_MAX_LIFETIME - FOLIAGE_PARTICLE_MIN_LIFETIME),
    color: PARTICLE_COLORS[colorIndex] ?? PARTICLE_COLORS[0] ?? 0x8fd46a,
  };
}

/**
 * Releases a grass-like particle spray when occupancy starts or ends. Entering
 * throws particles against the approach; leaving throws them with the exit.
 */
export function emitLeafOccupancyParticles(
  state: FoliageParticleSystemState,
  previous: LeafOccupancyParticlePlayer,
  next: LeafOccupancyParticlePlayer,
): FoliageParticleSystemState {
  const velocity = leafOccupancyBurstVelocity(previous, next);
  if (velocity === null) {
    return state;
  }
  const from = rectCenter(previous.bounds);
  const to = rectCenter(next.bounds);
  const origin = {
    x: (from.x + to.x) / 2,
    y: (from.y + to.y) / 2,
  };
  const living = [...state.particles];
  let nextId = state.nextId;
  let remaining = FOLIAGE_PARTICLE_BURST_COUNT;
  while (remaining > 0 && living.length < FOLIAGE_PARTICLE_MAX_COUNT) {
    living.push(spawnBurstParticle(nextId, origin, velocity));
    nextId += 1;
    remaining -= 1;
  }
  return {
    ...state,
    nextId,
    particles: living,
  };
}

function advanceParticle(
  particle: FoliageParticle,
  dt: number,
  elapsed: number,
): FoliageParticle {
  const age = particle.age + dt;
  const carry = Math.exp(-age * CARRY_DECAY);
  const swirl = foliageTurbulence(particle.x, particle.y, elapsed);
  return {
    ...particle,
    x: particle.x + (particle.spawnVx * carry + swirl.x) * dt,
    y: particle.y + (particle.spawnVy * carry + swirl.y) * dt,
    age,
  };
}

export function updateFoliageParticles(
  state: FoliageParticleSystemState,
  dt: number,
  player: FoliageParticlePlayer,
  emitters: readonly FoliageParticleEmitter[],
): FoliageParticleSystemState {
  const elapsed = state.elapsed + dt;
  const living: FoliageParticle[] = [];
  for (const particle of state.particles) {
    const next = advanceParticle(particle, dt, elapsed);
    if (next.age < next.lifetime) {
      living.push(next);
    }
  }

  const speed = Math.hypot(player.velocity.x, player.velocity.y);
  const hits = speed > MOVE_SPEED_EPSILON ? overlappingEmitters(player.bounds, emitters) : [];
  if (hits.length === 0) {
    return {
      nextId: state.nextId,
      elapsed,
      spawnRemainder: 0,
      particles: living,
    };
  }

  let remainder =
    state.spawnRemainder + (speed * dt * hits.length) / FOLIAGE_PARTICLE_SPAWN_SPACING;
  let nextId = state.nextId;
  while (remainder >= 1 && living.length < FOLIAGE_PARTICLE_MAX_COUNT) {
    remainder -= 1;
    const emitter = hits[nextId % hits.length];
    if (emitter !== undefined) {
      living.push(spawnParticle(nextId, emitter.bounds, player.velocity));
    }
    nextId += 1;
  }

  return {
    nextId,
    elapsed,
    spawnRemainder: remainder,
    particles: living,
  };
}
