import { describe, expect, it } from "vitest";

import {
  collectLeafFoliageEmitters,
  createFoliageParticleSystemState,
  emitLeafOccupancyParticles,
  FOLIAGE_PARTICLE_BURST_COUNT,
  FOLIAGE_PARTICLE_CARRY,
  FOLIAGE_PARTICLE_MAX_LIFETIME,
  FOLIAGE_PARTICLE_SPAWN_SPREAD_X,
  FOLIAGE_PARTICLE_SPAWN_SPREAD_Y,
  FOLIAGE_TURBULENCE_GUST,
  foliageTurbulence,
  leafOccupancyBurstVelocity,
  updateFoliageParticles,
  type FoliageParticle,
  type FoliageParticleEmitter,
  type FoliageParticlePlayer,
  type FoliageParticleSystemState,
  type LeafOccupancyParticlePlayer,
} from "@/game/foliageParticles";
import {
  GROUND_TILE_GID,
  TREE_LEAVES_TILE_GID,
  TREE_TRUNK_TILE_GID,
} from "@/levels/tiles";

const TILE = 16;

const grass: FoliageParticleEmitter = {
  bounds: { x: 16, y: 0, width: TILE, height: TILE },
};

const vine: FoliageParticleEmitter = {
  bounds: { x: 16, y: 0, width: TILE, height: TILE },
};

function playerAt(
  x: number,
  y: number,
  velocityX: number,
  velocityY = 0,
): FoliageParticlePlayer {
  return {
    bounds: { x, y, width: 14, height: 22 },
    velocity: { x: velocityX, y: velocityY },
  };
}

const overlappingRight = playerAt(17, 0, 135);
const overlappingStill = playerAt(17, 0, 0);
const away = playerAt(80, 0, 135);

function step(
  state: FoliageParticleSystemState,
  dt: number,
  player: FoliageParticlePlayer,
  emitters: readonly FoliageParticleEmitter[] = [grass],
): FoliageParticleSystemState {
  return updateFoliageParticles(state, dt, player, emitters);
}

function run(
  frames: number,
  player: FoliageParticlePlayer,
  emitters: readonly FoliageParticleEmitter[] = [grass],
  dt = 1 / 60,
): FoliageParticleSystemState {
  let state = createFoliageParticleSystemState();
  for (let index = 0; index < frames; index += 1) {
    state = step(state, dt, player, emitters);
  }
  return state;
}

function tracer(
  x: number,
  y: number,
  spawnVx = 0,
  spawnVy = 0,
): FoliageParticle {
  return {
    x,
    y,
    spawnVx,
    spawnVy,
    age: 0,
    lifetime: 2,
    color: 0x8fd46a,
  };
}

describe("foliageTurbulence", () => {
  it("returns the same vector for the same point in time", () => {
    expect(foliageTurbulence(24, 10, 0.4)).toEqual(foliageTurbulence(24, 10, 0.4));
  });

  it("keeps distant particles in the same overall current", () => {
    const left = foliageTurbulence(0, 8, 1.2);
    const right = foliageTurbulence(48, 8, 1.2);
    expect(left.x * right.x + left.y * right.y).toBeGreaterThan(0);
    const relative = Math.hypot(right.x - left.x, right.y - left.y);
    expect(relative).toBeLessThan(FOLIAGE_TURBULENCE_GUST * 1.6);
  });
});

describe("foliage particles", () => {
  it("does not spawn while standing still in foliage", () => {
    expect(run(20, overlappingStill).particles).toEqual([]);
  });

  it("does not spawn while moving away from foliage", () => {
    expect(run(20, away).particles).toEqual([]);
  });

  it("releases particles when running through grass", () => {
    const state = run(18, overlappingRight, [grass]);
    expect(state.particles.length).toBeGreaterThan(3);
    expect(
      state.particles.every(
        (particle) =>
          particle.lifetime <= FOLIAGE_PARTICLE_MAX_LIFETIME && particle.color !== 0,
      ),
    ).toBe(true);
  });

  it("uses the same release rule for vines, including while airborne", () => {
    const throughVine = playerAt(17, 0, 40, 180);
    const grassState = run(18, throughVine, [grass]);
    const vineState = run(18, throughVine, [vine]);
    expect(vineState.particles.length).toBe(grassState.particles.length);
    expect(vineState.particles.length).toBeGreaterThan(3);
  });

  it("uses the same release rule for tree-leaf tiles", () => {
    const leaf: FoliageParticleEmitter = {
      bounds: { x: 16, y: 0, width: TILE, height: TILE },
    };
    const throughLeaf = playerAt(17, 0, 40, 180);
    const grassState = run(18, throughLeaf, [grass]);
    const leafState = run(18, throughLeaf, [leaf]);
    expect(leafState.particles.length).toBe(grassState.particles.length);
    expect(leafState.particles.length).toBeGreaterThan(3);
  });

  it("carries particles in the player's direction", () => {
    const right = run(24, overlappingRight, [grass]);
    const left = run(24, playerAt(17, 0, -135), [grass]);
    const meanX = (particles: readonly FoliageParticle[]): number =>
      particles.reduce((sum, particle) => sum + particle.x, 0) / particles.length;
    expect(meanX(right.particles)).toBeGreaterThan(meanX(left.particles));
  });

  it("inherits a fraction of the player's velocity at spawn", () => {
    const state = run(12, overlappingRight);
    expect(state.particles.length).toBeGreaterThan(0);
    expect(
      state.particles.every(
        (particle) => particle.spawnVx === 135 * FOLIAGE_PARTICLE_CARRY,
      ),
    ).toBe(true);
  });

  it("spawns along the bottom of the foliage tile", () => {
    const state = step(createFoliageParticleSystemState(), 0.2, overlappingRight);
    expect(state.particles.length).toBeGreaterThan(3);
    const centerX = grass.bounds.x + grass.bounds.width / 2;
    const bottom = grass.bounds.y + grass.bounds.height;
    for (const particle of state.particles) {
      expect(particle.age).toBe(0);
      expect(Math.abs(particle.x - centerX)).toBeLessThanOrEqual(
        FOLIAGE_PARTICLE_SPAWN_SPREAD_X,
      );
      expect(particle.y).toBeGreaterThanOrEqual(
        bottom - 1 - FOLIAGE_PARTICLE_SPAWN_SPREAD_Y,
      );
      expect(particle.y).toBeLessThan(bottom);
    }
  });

  it("moves two particles from the same point along the same path", () => {
    const seed: FoliageParticleSystemState = {
      ...createFoliageParticleSystemState(),
      particles: [tracer(20, 8), tracer(20, 8)],
    };
    const next = step(seed, 0.05, away, []);
    expect(next.particles).toHaveLength(2);
    expect(next.particles[0]).toEqual(next.particles[1]);
  });

  it("curves tracers through the shared field instead of sliding in a straight line", () => {
    let state: FoliageParticleSystemState = {
      ...createFoliageParticleSystemState(),
      particles: [tracer(20, 8)],
    };
    const heading: number[] = [];
    for (let index = 0; index < 20; index += 1) {
      const previous = state.particles[0];
      state = step(state, 0.04, away, []);
      const particle = state.particles[0];
      if (previous === undefined || particle === undefined) {
        continue;
      }
      heading.push(Math.atan2(particle.y - previous.y, particle.x - previous.x));
    }
    const first = heading[0];
    const later = heading[heading.length - 1];
    expect(first).toBeDefined();
    expect(later).toBeDefined();
    if (first === undefined || later === undefined) {
      return;
    }
    expect(Math.abs(later - first)).toBeGreaterThan(0.05);
  });

  it("removes particles after their lifetime", () => {
    const seed: FoliageParticleSystemState = {
      ...createFoliageParticleSystemState(),
      particles: [{ ...tracer(20, 8), lifetime: 0.05 }],
    };
    const next = step(seed, 0.08, away, []);
    expect(next.particles).toEqual([]);
  });
});

function occupancyAt(
  x: number,
  y: number,
  inLeaves: boolean,
  velocityX: number,
  velocityY = 0,
): LeafOccupancyParticlePlayer {
  return {
    bounds: { x, y, width: 14, height: 14 },
    velocity: { x: velocityX, y: velocityY },
    inLeaves,
  };
}

describe("collectLeafFoliageEmitters", () => {
  it("collects one emitter per tree-leaf cell and skips other tiles", () => {
    expect(
      collectLeafFoliageEmitters({
        data: [
          0,
          TREE_LEAVES_TILE_GID,
          TREE_TRUNK_TILE_GID,
          GROUND_TILE_GID,
          TREE_LEAVES_TILE_GID,
          0,
        ],
        width: 3,
        height: 2,
        tileSize: TILE,
      }),
    ).toEqual([
      { bounds: { x: 16, y: 0, width: TILE, height: TILE } },
      { bounds: { x: 16, y: 16, width: TILE, height: TILE } },
    ]);
  });
});

describe("leaf occupancy particles", () => {
  it("does not spawn when occupancy is unchanged", () => {
    const inside = occupancyAt(16, 8, true, 101);
    expect(
      emitLeafOccupancyParticles(
        createFoliageParticleSystemState(),
        inside,
        inside,
      ).particles,
    ).toEqual([]);
  });

  it("throws particles against the approach when entering", () => {
    expect(
      leafOccupancyBurstVelocity(
        occupancyAt(0, 8, false, 135),
        occupancyAt(8, 8, true, 0),
      ),
    ).toEqual({ x: -135, y: 0 });
    expect(
      leafOccupancyBurstVelocity(
        occupancyAt(8, 0, false, 0, 240),
        occupancyAt(8, 16, true, 0),
      ),
    ).toEqual({ x: 0, y: -240 });

    const burst = emitLeafOccupancyParticles(
      createFoliageParticleSystemState(),
      occupancyAt(0, 8, false, 135),
      occupancyAt(8, 8, true, 0),
    );
    expect(burst.particles).toHaveLength(FOLIAGE_PARTICLE_BURST_COUNT);
    expect(burst.particles.every((particle) => particle.spawnVx < 0)).toBe(true);
  });

  it("throws particles with the exit when leaving", () => {
    expect(
      leafOccupancyBurstVelocity(
        occupancyAt(8, 8, true, 101),
        occupancyAt(16, 8, false, 101),
      ),
    ).toEqual({ x: 101, y: 0 });
    expect(
      leafOccupancyBurstVelocity(
        occupancyAt(8, 8, true, 0, -101),
        occupancyAt(8, 0, false, 0, -101),
      ),
    ).toEqual({ x: 0, y: -101 });

    const burst = emitLeafOccupancyParticles(
      createFoliageParticleSystemState(),
      occupancyAt(8, 8, true, 101),
      occupancyAt(16, 8, false, 101),
    );
    expect(burst.particles.every((particle) => particle.spawnVx > 0)).toBe(true);
  });

  it("uses bounds travel when velocity is too small to aim the spray", () => {
    expect(
      leafOccupancyBurstVelocity(
        occupancyAt(0, 8, false, 0),
        occupancyAt(10, 8, true, 0),
      ),
    ).toEqual({ x: -10, y: 0 });
    expect(
      leafOccupancyBurstVelocity(
        occupancyAt(0, 8, true, 0),
        occupancyAt(10, 8, false, 0),
      ),
    ).toEqual({ x: 10, y: 0 });
  });

  it("spawns the burst around the occupancy crossing", () => {
    const previous = occupancyAt(0, 8, false, 135);
    const next = occupancyAt(8, 8, true, 0);
    const burst = emitLeafOccupancyParticles(
      createFoliageParticleSystemState(),
      previous,
      next,
    );
    const originX = 11;
    const originY = 15;
    for (const particle of burst.particles) {
      expect(Math.abs(particle.x - originX)).toBeLessThanOrEqual(
        FOLIAGE_PARTICLE_SPAWN_SPREAD_X,
      );
      expect(Math.abs(particle.y - originY)).toBeLessThanOrEqual(
        FOLIAGE_PARTICLE_SPAWN_SPREAD_Y,
      );
      expect(particle.lifetime).toBeLessThanOrEqual(FOLIAGE_PARTICLE_MAX_LIFETIME);
    }
    expect(
      burst.particles.every(
        (particle) =>
          Math.abs(particle.spawnVx) > 0 &&
          Math.abs(particle.spawnVx) <= 135 * FOLIAGE_PARTICLE_CARRY + 1e-6,
      ),
    ).toBe(true);
  });
});
