import {
  addEnemyShots,
  type EnemyBulletState,
  type EnemyBulletSystemState,
  updateEnemyBullets,
} from "@/game/enemyBullets";
import {
  createEnemyState,
  updateEnemies,
  type EnemyState,
} from "@/game/enemies";
import {
  evaluateEnemyVisions,
  type EnemyVision,
} from "@/game/enemyVision";
import type { EnemyData, Rect, Vec2 } from "@/levels";
import type { BenchmarkCase, BenchmarkOptions } from "@/performance/benchmark";
import type { Solid } from "@/physics";
import type {
  EnemyBulletGraphicsView,
  EnemyBulletView,
} from "@/scenes/enemyBulletView";
import { syncEnemyCombatViews } from "@/scenes/enemyCombatView";
import type {
  EnemyAlertView,
  EnemyBodyView,
  EnemyEyeView,
  EnemyView,
  EnemyVisionView,
} from "@/scenes/enemyView";
import { raySegmentDistance } from "@/visibility/visibility";

export const ENEMY_VISION_BENCHMARK_VERSION = 2;
export const RAY_SEGMENTS_PER_OPERATION = 96;

export interface EnemyVisionBenchmarkDefinition {
  readonly benchmark: BenchmarkCase;
  readonly options: Required<
    Pick<
      BenchmarkOptions,
      "sampleCount" | "iterationsPerSample" | "warmupIterations"
    >
  >;
}

interface RaySegmentCase {
  readonly source: Vec2;
  readonly direction: Vec2;
  readonly start: Vec2;
  readonly end: Vec2;
}

function rayPoint(source: Vec2, direction: Vec2, distance: number): Vec2 {
  return {
    x: source.x + direction.x * distance,
    y: source.y + direction.y * distance,
  };
}

function raySegmentCases(): readonly RaySegmentCase[] {
  return Array.from({ length: RAY_SEGMENTS_PER_OPERATION }, (_, index) => {
    const angle = ((index * 37) % 360) * (Math.PI / 180);
    const direction = { x: Math.cos(angle), y: Math.sin(angle) };
    const normal = { x: -direction.y, y: direction.x };
    const source = { x: (index % 7) * 13 - 39, y: (index % 11) * 9 - 45 };
    const distance = 24 + (index % 17) * 7;
    const hit = rayPoint(source, direction, distance);
    const halfLength = 5 + (index % 5) * 3;

    switch (index % 6) {
      case 0:
        return {
          source,
          direction,
          start: rayPoint(hit, normal, -halfLength),
          end: rayPoint(hit, normal, halfLength),
        };
      case 1: {
        const behind = rayPoint(source, direction, -distance);
        return {
          source,
          direction,
          start: rayPoint(behind, normal, -halfLength),
          end: rayPoint(behind, normal, halfLength),
        };
      }
      case 2:
        return {
          source,
          direction,
          start: hit,
          end: rayPoint(hit, direction, halfLength * 2),
        };
      case 3: {
        const missedCenter = rayPoint(hit, normal, halfLength * 3);
        return {
          source,
          direction,
          start: rayPoint(missedCenter, normal, -halfLength),
          end: rayPoint(missedCenter, normal, halfLength),
        };
      }
      case 4:
        return {
          source,
          direction,
          start: hit,
          end: rayPoint(hit, normal, halfLength * 2),
        };
      default:
        return {
          source,
          direction,
          start: hit,
          end: {
            x: hit.x + direction.x * halfLength + normal.x * 1e-9,
            y: hit.y + direction.y * halfLength + normal.y * 1e-9,
          },
        };
    }
  });
}

const RAY_SEGMENT_CASES = raySegmentCases();

export function runRaySegmentDistanceWorkload(): number {
  let checksum = 0;
  for (let index = 0; index < RAY_SEGMENT_CASES.length; index += 1) {
    const fixture = RAY_SEGMENT_CASES[index];
    if (fixture === undefined) {
      continue;
    }
    const distance = raySegmentDistance(
      fixture.source,
      fixture.direction,
      fixture.start,
      fixture.end,
    );
    checksum += distance === null ? -(index + 1) : distance;
  }
  return checksum;
}

class BodyViewFixture implements EnemyBodyView {
  public checksum = 0;

  public setPosition(x: number, y: number): this {
    this.checksum += x + y;
    return this;
  }

  public setFillStyle(color: number): this {
    this.checksum ^= color;
    return this;
  }

  public destroy(): void {}
}

class EyeViewFixture implements EnemyEyeView {
  public checksum = 0;

  public setPosition(x: number, y: number): this {
    this.checksum += x + y;
    return this;
  }

  public destroy(): void {}
}

class AlertViewFixture implements EnemyAlertView {
  public checksum = 0;

  public setPosition(x: number, y: number): this {
    this.checksum += x + y;
    return this;
  }

  public setVisible(visible: boolean): this {
    this.checksum += visible ? 1 : -1;
    return this;
  }

  public destroy(): void {}
}

class VisionViewFixture implements EnemyVisionView {
  public checksum = 0;
  public pointCount = 0;

  public clear(): this {
    this.checksum = 0;
    this.pointCount = 0;
    return this;
  }

  public fillStyle(color: number, alpha = 1): this {
    this.checksum += color * alpha;
    return this;
  }

  public beginPath(): this {
    return this;
  }

  public moveTo(x: number, y: number): this {
    this.checksum += x + y;
    this.pointCount += 1;
    return this;
  }

  public lineTo(x: number, y: number): this {
    this.checksum += x + y;
    this.pointCount += 1;
    return this;
  }

  public closePath(): this {
    return this;
  }

  public fillPath(): this {
    return this;
  }

  public destroy(): void {}
}

class BulletGraphicsFixture implements EnemyBulletGraphicsView {
  public checksum = 0;
  public rectangleCount = 0;

  public clear(): this {
    this.checksum = 0;
    this.rectangleCount = 0;
    return this;
  }

  public fillStyle(color: number): this {
    this.checksum ^= color;
    return this;
  }

  public fillRect(x: number, y: number, width: number, height: number): this {
    this.checksum += x + y + width + height;
    this.rectangleCount += 1;
    return this;
  }

  public lineStyle(width: number, color: number): this {
    this.checksum += width + color;
    return this;
  }

  public strokeRect(x: number, y: number, width: number, height: number): this {
    this.checksum += x + y + width + height;
    return this;
  }
}

export interface EnemyCombatFrameFixture {
  readonly definitions: readonly EnemyData[];
  readonly states: readonly EnemyState[];
  readonly solids: readonly Solid[];
  readonly playerBounds: Rect;
  readonly worldBounds: Rect;
  readonly bullets: EnemyBulletSystemState;
  readonly views: readonly EnemyView[];
  readonly bulletView: EnemyBulletView;
}

export interface EnemyCombatFrameResult {
  readonly perceptionVisions: readonly EnemyVision[];
  readonly displayVisions: readonly EnemyVision[];
  readonly states: readonly EnemyState[];
  readonly bullets: readonly EnemyBulletState[];
  readonly enemyViewPointCount: number;
  readonly bulletViewRectangleCount: number;
  readonly checksum: number;
}

const ENEMY_DEFINITIONS: readonly EnemyData[] = [
  { waypoints: [{ x: 56, y: 240 }, { x: 112, y: 240 }] },
  { waypoints: [{ x: 216, y: 240 }, { x: 152, y: 240 }] },
  { waypoints: [{ x: 280, y: 176 }, { x: 344, y: 176 }] },
  { waypoints: [{ x: 440, y: 240 }, { x: 376, y: 240 }] },
  { waypoints: [{ x: 536, y: 144 }, { x: 600, y: 144 }] },
  { waypoints: [{ x: 712, y: 240 }, { x: 648, y: 240 }] },
];

const SOLIDS: readonly Solid[] = [
  { x: 0, y: 248, width: 768, height: 32 },
  { x: 0, y: 0, width: 768, height: 16 },
  { x: 0, y: 16, width: 16, height: 232 },
  { x: 752, y: 16, width: 16, height: 232 },
  { x: 120, y: 104, width: 16, height: 144 },
  { x: 248, y: 152, width: 16, height: 96 },
  { x: 360, y: 88, width: 16, height: 160 },
  { x: 488, y: 120, width: 16, height: 128 },
  { x: 624, y: 72, width: 16, height: 176 },
  { x: 264, y: 184, width: 96, height: 16 },
  { x: 504, y: 152, width: 120, height: 16 },
  { x: 48, y: 200, width: 48, height: 16 },
  { x: 152, y: 216, width: 64, height: 16 },
  { x: 392, y: 200, width: 64, height: 16 },
  { x: 656, y: 184, width: 64, height: 16 },
  { x: 312, y: 40, width: 16, height: 48 },
  { x: 552, y: 16, width: 16, height: 64 },
  { x: 80, y: 56, width: 48, height: 16 },
];

const PLAYER_BOUNDS: Rect = { x: 320, y: 168, width: 8, height: 11 };
const WORLD_BOUNDS: Rect = { x: 0, y: 0, width: 768, height: 280 };
const VISIBLE_PLAYER_BOUNDS: Rect = {
  x: 380,
  y: 220,
  width: 8,
  height: 11,
};
const VISIBLE_PLAYER_ENEMY_DEFINITIONS: readonly EnemyData[] = [
  { waypoints: [{ x: 160, y: 240 }, { x: 192, y: 240 }] },
  { waypoints: [{ x: 200, y: 240 }, { x: 232, y: 240 }] },
  { waypoints: [{ x: 240, y: 240 }, { x: 272, y: 240 }] },
  { waypoints: [{ x: 608, y: 240 }, { x: 576, y: 240 }] },
  { waypoints: [{ x: 568, y: 240 }, { x: 536, y: 240 }] },
  { waypoints: [{ x: 528, y: 240 }, { x: 496, y: 240 }] },
];
const VISIBLE_PLAYER_SOLIDS: readonly Solid[] = [
  { x: 0, y: 248, width: 768, height: 32 },
  { x: 0, y: 0, width: 768, height: 16 },
  { x: 0, y: 16, width: 16, height: 232 },
  { x: 752, y: 16, width: 16, height: 232 },
  { x: 32, y: 32, width: 32, height: 16 },
  { x: 80, y: 64, width: 48, height: 16 },
  { x: 144, y: 96, width: 32, height: 16 },
  { x: 208, y: 48, width: 48, height: 16 },
  { x: 280, y: 112, width: 32, height: 16 },
  { x: 336, y: 64, width: 40, height: 16 },
  { x: 392, y: 104, width: 40, height: 16 },
  { x: 456, y: 56, width: 32, height: 16 },
  { x: 512, y: 96, width: 48, height: 16 },
  { x: 584, y: 48, width: 32, height: 16 },
  { x: 640, y: 112, width: 40, height: 16 },
  { x: 696, y: 64, width: 32, height: 16 },
  { x: 304, y: 144, width: 32, height: 16 },
  { x: 440, y: 144, width: 32, height: 16 },
];

function createEnemyViewsFixture(): readonly EnemyView[] {
  return ENEMY_DEFINITIONS.map(() => ({
    body: new BodyViewFixture(),
    eye: new EyeViewFixture(),
    vision: new VisionViewFixture(),
    alert: new AlertViewFixture(),
  }));
}

export function createEnemyCombatFrameFixture(): EnemyCombatFrameFixture {
  const states = ENEMY_DEFINITIONS.map((definition, index) => {
    const state = createEnemyState(definition);
    if (index !== 1 && index !== 4) {
      return state;
    }
    return {
      ...state,
      lastKnownPlayerPosition: { x: 332, y: 225 },
      memoryTimeRemaining: 1.25,
      alertDelayRemaining: 0,
      shotTimeRemaining: index === 1 ? 0 : 0.3,
    };
  });
  return {
    definitions: ENEMY_DEFINITIONS,
    states,
    solids: SOLIDS,
    playerBounds: PLAYER_BOUNDS,
    worldBounds: WORLD_BOUNDS,
    bullets: {
      nextId: 8,
      bullets: Array.from({ length: 8 }, (_, index) => ({
        id: index,
        bounds: {
          x: 48 + index * 76,
          y: 96 + (index % 3) * 24,
          width: 4,
          height: 4,
        },
        velocity: { x: index % 2 === 0 ? 180 : -220, y: (index % 3) * 15 },
      })),
    },
    views: createEnemyViewsFixture(),
    bulletView: { graphics: new BulletGraphicsFixture() },
  };
}

/**
 * Stress fixture for the costly gameplay case: every enemy currently sees the
 * player, becomes aware, and moves, invalidating display-pass vision reuse.
 */
export function createVisiblePlayerEnemyCombatFrameFixture(): EnemyCombatFrameFixture {
  const playerCenter = {
    x: VISIBLE_PLAYER_BOUNDS.x + VISIBLE_PLAYER_BOUNDS.width / 2,
    y: VISIBLE_PLAYER_BOUNDS.y + VISIBLE_PLAYER_BOUNDS.height / 2,
  };
  return {
    definitions: VISIBLE_PLAYER_ENEMY_DEFINITIONS,
    states: VISIBLE_PLAYER_ENEMY_DEFINITIONS.map((definition) => ({
      ...createEnemyState(definition),
      lastKnownPlayerPosition: playerCenter,
      memoryTimeRemaining: 2,
      alertDelayRemaining: 0,
      shotTimeRemaining: 0.3,
    })),
    solids: VISIBLE_PLAYER_SOLIDS,
    playerBounds: VISIBLE_PLAYER_BOUNDS,
    worldBounds: WORLD_BOUNDS,
    bullets: {
      nextId: 8,
      bullets: Array.from({ length: 8 }, (_, index) => ({
        id: index,
        bounds: {
          x: 96 + index * 72,
          y: 184 + (index % 2) * 16,
          width: 4,
          height: 4,
        },
        velocity: { x: index % 2 === 0 ? 180 : -220, y: 0 },
      })),
    },
    views: VISIBLE_PLAYER_ENEMY_DEFINITIONS.map(() => ({
      body: new BodyViewFixture(),
      eye: new EyeViewFixture(),
      vision: new VisionViewFixture(),
      alert: new AlertViewFixture(),
    })),
    bulletView: { graphics: new BulletGraphicsFixture() },
  };
}

export function runEnemyCombatFrameFixture(
  fixture: EnemyCombatFrameFixture,
): EnemyCombatFrameResult {
  const perceptionVisions = evaluateEnemyVisions(
    fixture.states,
    fixture.playerBounds,
    fixture.solids,
  );
  const playerCenter = {
    x: fixture.playerBounds.x + fixture.playerBounds.width / 2,
    y: fixture.playerBounds.y + fixture.playerBounds.height / 2,
  };
  const enemyUpdate = updateEnemies(
    fixture.states,
    fixture.definitions,
    1 / 60,
    fixture.solids,
    perceptionVisions.map((vision) => ({
      visiblePlayerPosition: vision.seesPlayer ? playerCenter : null,
    })),
  );
  const bulletUpdate = updateEnemyBullets(
    fixture.bullets,
    1 / 60,
    fixture.solids,
    fixture.playerBounds,
    fixture.worldBounds,
  );
  const bullets = addEnemyShots(bulletUpdate.state, enemyUpdate.shots);
  const displayVisions = syncEnemyCombatViews({
    enemyViews: fixture.views,
    enemyStates: enemyUpdate.states,
    playerBounds: fixture.playerBounds,
    solids: fixture.solids,
    bulletView: fixture.bulletView,
    bullets: bullets.bullets,
    reusableVisions: {
      states: fixture.states,
      playerBounds: fixture.playerBounds,
      occluders: fixture.solids,
      visions: perceptionVisions,
    },
  });
  const enemyViewPointCount = fixture.views.reduce(
    (total, view) =>
      total +
      (view.vision instanceof VisionViewFixture ? view.vision.pointCount : 0),
    0,
  );
  const enemyViewChecksum = fixture.views.reduce((total, view) => {
    const body = view.body instanceof BodyViewFixture ? view.body.checksum : 0;
    const eye = view.eye instanceof EyeViewFixture ? view.eye.checksum : 0;
    const vision =
      view.vision instanceof VisionViewFixture ? view.vision.checksum : 0;
    const alert = view.alert instanceof AlertViewFixture ? view.alert.checksum : 0;
    return total + body + eye + vision + alert;
  }, 0);
  const bulletGraphics = fixture.bulletView.graphics;
  const bulletViewRectangleCount =
    bulletGraphics instanceof BulletGraphicsFixture
      ? bulletGraphics.rectangleCount
      : 0;
  const bulletChecksum =
    bulletGraphics instanceof BulletGraphicsFixture ? bulletGraphics.checksum : 0;

  return {
    perceptionVisions,
    displayVisions,
    states: enemyUpdate.states,
    bullets: bullets.bullets,
    enemyViewPointCount,
    bulletViewRectangleCount,
    checksum:
      enemyViewChecksum +
      bulletChecksum +
      perceptionVisions.reduce((total, vision) => total + vision.polygon.length, 0) +
      displayVisions.reduce((total, vision) => total + vision.polygon.length, 0),
  };
}

export function createEnemyVisionBenchmarkDefinitions(): readonly EnemyVisionBenchmarkDefinition[] {
  const frameFixture = createEnemyCombatFrameFixture();
  const visiblePlayerFrameFixture =
    createVisiblePlayerEnemyCombatFrameFixture();
  return [
    {
      benchmark: {
        name: `raySegmentDistance (${RAY_SEGMENTS_PER_OPERATION} deterministic segments)`,
        run: runRaySegmentDistanceWorkload,
      },
      options: {
        sampleCount: 40,
        iterationsPerSample: 5_000,
        warmupIterations: 10_000,
      },
    },
    {
      benchmark: {
        name: "enemy combat frame (6 enemies, 18 solids, 8 bullets, 2 vision passes)",
        run: () => runEnemyCombatFrameFixture(frameFixture).checksum,
      },
      options: {
        sampleCount: 40,
        iterationsPerSample: 100,
        warmupIterations: 200,
      },
    },
    {
      benchmark: {
        name: "visible-player enemy combat frame (6/6 enemies see player, 18 solids, 8 bullets, 2 fresh vision passes)",
        run: () =>
          runEnemyCombatFrameFixture(visiblePlayerFrameFixture).checksum,
      },
      options: {
        sampleCount: 40,
        iterationsPerSample: 100,
        warmupIterations: 200,
      },
    },
  ];
}
