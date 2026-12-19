import {
  activeCrumbleSolids,
  createCrumblePlatformStates,
  updateCrumblePlatformStates,
} from "@/game/crumblePlatforms";
import { resetEnemyStates, updateEnemies } from "@/game/enemies";
import {
  addEnemyShots,
  createEnemyBulletSystemState,
  updateEnemyBullets,
} from "@/game/enemyBullets";
import { ENEMY_VISION_RANGE, evaluateEnemyVision } from "@/game/enemyVision";
import {
  createKeyDoorState,
  keyDoorSolid,
  respawnKeyDoor,
  updateKeyDoor,
} from "@/game/keyDoor";
import { manholeCoverSolidsForFrame } from "@/game/manholeCovers";
import {
  GAME_PLAYER_CONFIG,
  RESPAWN_CONTROL_LOCK_SECONDS,
} from "@/game/playerConfig";
import { createSpringStates, updateSprings } from "@/game/springs";
import { visibilityPolygonIntersectsRect } from "@/visibility/visibility";
import type { LevelData, Vec2 } from "@/levels";
import { rectsOverlap } from "@/physics";
import { createPlayerState, updatePlayer, type PlayerInput } from "@/player";

export const HZ = 60;
const dt = 1 / HZ;

export function initialWorld(level: LevelData) {
  return {
    player: createPlayerState(level.spawn, GAME_PLAYER_CONFIG),
    crumbles: createCrumblePlatformStates(level.crumblePlatforms, () => 0.5),
    springs: createSpringStates(level.springs),
    doors: level.keyDoors.map(createKeyDoorState) as readonly ReturnType<
      typeof createKeyDoorState
    >[],
    enemies: resetEnemyStates(level.enemies),
    bullets: createEnemyBulletSystemState(),
    seen: false,
    concealed: false,
  };
}

export type World = ReturnType<typeof initialWorld>;

// Branches repeatedly sample the same patrol poses. Cache the exact sight
// polygon, never the answer for a particular player. Static solids belong
// to the level and the dynamic occluders are included in the key.
const views = new WeakMap<LevelData, Map<string, readonly Vec2[]>>();

// GameScene update order, omitting render-only state (including lid spin).
// A search branch ends on death. No teleportation or checkpoint resets.
export function step(level: LevelData, state: World, input: PlayerInput) {
  const solids = [
    ...level.solids,
    ...activeCrumbleSolids(state.crumbles),
    ...state.doors.flatMap(
      (door, i) => keyDoorSolid(door, level.keyDoors[i]!) ?? [],
    ),
  ];
  if (level.manholeCovers.length)
    solids.push(
      ...manholeCoverSolidsForFrame(
        level.manholeCovers,
        state.player,
        input.dashPressed && input.moveY !== 0,
        solids,
      ),
    );
  const motion = updatePlayer(
    state.player,
    dt,
    input,
    solids,
    GAME_PLAYER_CONFIG,
    level.iceBlocks,
    level.leafTiles,
  );
  const bounce = updateSprings(
    state.springs,
    dt,
    motion.state,
    solids,
    GAME_PLAYER_CONFIG,
  );
  const { player } = bounce;
  const { bounds } = player;
  let { enemies, bullets } = state;
  let hit = false;
  let seen = false;
  let concealed = false;
  if (enemies.length || bullets.bullets.length) {
    const blockers = [...solids, ...level.leafTiles];
    const center = {
      x: bounds.x + bounds.width / 2,
      y: bounds.y + bounds.height / 2,
    };
    let cache = views.get(level);
    if (!cache) views.set(level, (cache = new Map()));
    if (cache.size > 4096) cache.clear();
    let geometry: string | undefined;
    function visible(enemy: World["enemies"][number], foliage: boolean) {
      geometry ??= solids
        .slice(level.solids.length)
        .map((r) => [r.x, r.y, r.width, r.height].join(","))
        .join(";");
      const key = [
        enemy.bounds.x,
        enemy.bounds.y,
        enemy.facing,
        +foliage,
        geometry,
      ].join("/");
      const polygon = cache!.get(key);
      if (polygon) return visibilityPolygonIntersectsRect(polygon, bounds);
      const sight = evaluateEnemyVision(
        enemy,
        bounds,
        foliage ? blockers : solids,
      );
      cache!.set(key, sight.polygon);
      return sight.seesPlayer;
    }
    const patrol = updateEnemies(
      enemies,
      level.enemies,
      dt,
      blockers,
      enemies.map((enemy) => {
        const close =
          Math.abs(enemy.bounds.x - bounds.x) <= ENEMY_VISION_RANGE + 32 &&
          Math.abs(enemy.bounds.y - bounds.y) <= ENEMY_VISION_RANGE;
        if (close && visible(enemy, true)) {
          seen = true;
          return { visiblePlayerPosition: center };
        }
        // Credit cover only if foliage actually blocks a guard's sight line.
        if (close && player.inLeaves && visible(enemy, false)) concealed = true;
        return { visiblePlayerPosition: null };
      }),
    );
    enemies = patrol.states;
    const shots = updateEnemyBullets(bullets, dt, blockers, bounds, {
      x: 0,
      y: 0,
      width: level.width,
      height: level.height,
    });
    bullets = addEnemyShots(shots.state, patrol.shots);
    hit =
      shots.hitPlayer ||
      enemies.some((enemy) => rectsOverlap(bounds, enemy.bounds));
  }
  const doors = state.doors.map(
    (door, i) => updateKeyDoor(door, level.keyDoors[i]!, dt, bounds).state,
  );
  const crumbles = updateCrumblePlatformStates(state.crumbles, dt, {
    bounds,
    climbDirection: player.climbDirection,
    ...(motion.wallJumpContact
      ? { wallJumpContact: motion.wallJumpContact }
      : {}),
  }).states;
  const dead =
    hit ||
    bounds.y > level.height + 64 ||
    level.spikes.some((s) => rectsOverlap(bounds, s));
  return {
    world: {
      player,
      crumbles,
      springs: bounce.states,
      doors,
      enemies,
      bullets,
      seen,
      concealed: concealed && !seen,
    },
    dead,
    events: motion.events,
    bounces: bounce.events,
  };
}

export const idle: PlayerInput = {
  moveX: 0,
  moveY: 0,
  jumpPressed: false,
  dashPressed: false,
  climbHeld: false,
};

// Mirror GameScene.respawnPlayer, including locks already opened on approach.
// The clock continues running while movement is disabled after death.
export function restart(level: LevelData, contact: World, index: number) {
  const marker = level.checkpoints[index];
  if (!marker || !rectsOverlap(contact.player.bounds, marker))
    throw Error("Restart requires a checkpoint contact");
  let world: World = {
    ...initialWorld(level),
    player: createPlayerState(marker.respawn, GAME_PLAYER_CONFIG),
    doors: contact.doors.map((door, i) =>
      respawnKeyDoor(door, level.keyDoors[i]!),
    ),
  };
  let frames = 0;
  for (let lock = RESPAWN_CONTROL_LOCK_SECONDS; lock > 0; lock -= dt) {
    const tick = step(level, world, idle);
    if (tick.dead) throw Error("Unsafe checkpoint during control lock");
    world = tick.world;
    frames++;
  }
  return { world, frames };
}
