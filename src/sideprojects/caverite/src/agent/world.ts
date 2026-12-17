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
  updateKeyDoor,
} from "@/game/keyDoor";
import { manholeCoverSolidsForFrame } from "@/game/manholeCovers";
import { GAME_PLAYER_CONFIG } from "@/game/playerConfig";
import { createSpringStates, updateSprings } from "@/game/springs";
import type { LevelData } from "@/levels";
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
  };
}

export type World = ReturnType<typeof initialWorld>;

// GameScene update order, omitting render-only state (including lid spin).
// A search branch ends on death. No teleportation or checkpoint resets.
export function step(level: LevelData, state: World, input: PlayerInput) {
  const solids = [
    ...level.solids,
    ...activeCrumbleSolids(state.crumbles),
    ...state.doors.flatMap(
      (door, i) => keyDoorSolid(door, level.keyDoors[i]!) ?? [],
    ),
    ...manholeCoverSolidsForFrame(
      level.manholeCovers,
      state.player,
      input.dashPressed && input.moveY !== 0,
    ),
  ];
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
  if (enemies.length || bullets.bullets.length) {
    const blockers = [...solids, ...level.leafTiles];
    const center = {
      x: bounds.x + bounds.width / 2,
      y: bounds.y + bounds.height / 2,
    };
    const patrol = updateEnemies(
      enemies,
      level.enemies,
      dt,
      blockers,
      enemies.map((enemy) => ({
        visiblePlayerPosition:
          Math.abs(enemy.bounds.x - bounds.x) <= ENEMY_VISION_RANGE + 32 &&
          Math.abs(enemy.bounds.y - bounds.y) <= ENEMY_VISION_RANGE &&
          evaluateEnemyVision(enemy, bounds, blockers).seesPlayer
            ? center
            : null,
      })),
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
    },
    dead,
    events: motion.events,
    bounces: bounce.events,
  };
}
