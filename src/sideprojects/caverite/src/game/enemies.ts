import type { EnemyData, Rect, Vec2 } from "@/levels";
import { resolveAabbMove, type Solid } from "@/physics";

export const ENEMY_WIDTH = 16;
export const ENEMY_HEIGHT = 22;
export const ENEMY_SPEED = 50;
export const ENEMY_VERTEX_WAIT_SECONDS = 2;
export const ENEMY_ALERT_DELAY_SECONDS = 0.5;
export const ENEMY_SHOT_INTERVAL_SECONDS = 0.5;
export const ENEMY_MEMORY_SECONDS = 2;

const ROUTE_ANCHOR_X = ENEMY_WIDTH / 2;
const ROUTE_ANCHOR_Y = ENEMY_HEIGHT - ENEMY_WIDTH / 2;
const ARRIVAL_EPSILON = 0.000_001;
const SUPPORT_EPSILON = 0.001;
const EYE_LEADING_INSET = 3;
const EYE_TOP_OFFSET = ENEMY_HEIGHT - 16;

type PatrolDirection = -1 | 1;
export type EnemyFacing = -1 | 1;

export interface EnemyState {
  readonly bounds: Rect;
  /** The waypoint currently being approached. */
  readonly targetWaypointIndex: number;
  readonly direction: PatrolDirection;
  readonly facing: EnemyFacing;
  readonly waitTimeRemaining: number;
  readonly lastKnownPlayerPosition: Vec2 | null;
  readonly memoryTimeRemaining: number;
  readonly alertDelayRemaining: number;
  readonly shotTimeRemaining: number;
}

export interface EnemyPerception {
  /** Current player center when visible; otherwise `null`. */
  readonly visiblePlayerPosition: Vec2 | null;
}

export interface EnemyShotEvent {
  readonly origin: Vec2;
  readonly target: Vec2;
}

export interface EnemyShot extends EnemyShotEvent {
  readonly enemyIndex: number;
}

export interface EnemyUpdate {
  readonly state: EnemyState;
  readonly shots: readonly EnemyShotEvent[];
}

export interface EnemiesUpdate {
  readonly states: readonly EnemyState[];
  readonly shots: readonly EnemyShot[];
}

function boundsAtWaypoint(waypoint: Vec2): Rect {
  return {
    x: waypoint.x - ROUTE_ANCHOR_X,
    y: waypoint.y - ROUTE_ANCHOR_Y,
    width: ENEMY_WIDTH,
    height: ENEMY_HEIGHT,
  };
}

function routeAnchor(bounds: Rect): Vec2 {
  return {
    x: bounds.x + ROUTE_ANCHOR_X,
    y: bounds.y + ROUTE_ANCHOR_Y,
  };
}

export function enemyEyePosition(state: EnemyState): Vec2 {
  return {
    x:
      state.facing === 1
        ? state.bounds.x + state.bounds.width - EYE_LEADING_INSET
        : state.bounds.x + EYE_LEADING_INSET,
    y: state.bounds.y + EYE_TOP_OFFSET,
  };
}

export function isEnemyAware(state: EnemyState): boolean {
  return state.lastKnownPlayerPosition !== null;
}

function initialFacing(waypoints: readonly Vec2[]): EnemyFacing {
  const start = waypoints[0];
  if (start === undefined) {
    return 1;
  }
  for (let index = 1; index < waypoints.length; index += 1) {
    const waypoint = waypoints[index];
    if (
      waypoint !== undefined &&
      Math.abs(waypoint.x - start.x) > ARRIVAL_EPSILON
    ) {
      return waypoint.x > start.x ? 1 : -1;
    }
  }
  return 1;
}

function facingToward(
  current: EnemyFacing,
  from: Vec2,
  target: Vec2 | undefined,
): EnemyFacing {
  if (target === undefined || Math.abs(target.x - from.x) <= ARRIVAL_EPSILON) {
    return current;
  }
  return target.x > from.x ? 1 : -1;
}

export function createEnemyState(definition: EnemyData): EnemyState {
  const firstWaypoint = definition.waypoints[0];
  if (firstWaypoint === undefined || definition.waypoints.length < 2) {
    throw new Error("Enemy routes require at least two waypoints");
  }

  return {
    bounds: boundsAtWaypoint(firstWaypoint),
    targetWaypointIndex: 1,
    direction: 1,
    facing: initialFacing(definition.waypoints),
    waitTimeRemaining: ENEMY_VERTEX_WAIT_SECONDS,
    lastKnownPlayerPosition: null,
    memoryTimeRemaining: 0,
    alertDelayRemaining: 0,
    shotTimeRemaining: 0,
  };
}

function nextTarget(
  targetWaypointIndex: number,
  direction: PatrolDirection,
  waypointCount: number,
): Pick<EnemyState, "targetWaypointIndex" | "direction"> {
  if (targetWaypointIndex === waypointCount - 1) {
    return {
      targetWaypointIndex: targetWaypointIndex - 1,
      direction: -1,
    };
  }
  if (targetWaypointIndex === 0) {
    return {
      targetWaypointIndex: 1,
      direction: 1,
    };
  }

  return {
    targetWaypointIndex: targetWaypointIndex + direction,
    direction,
  };
}

function updatePatrol(
  state: EnemyState,
  definition: EnemyData,
  dt: number,
  solids: readonly Solid[],
): EnemyState {
  if (dt <= 0) {
    return state;
  }

  let nextState = state;
  let remainingTime = dt;

  while (remainingTime > ARRIVAL_EPSILON) {
    if (nextState.waitTimeRemaining > 0) {
      const waited = Math.min(remainingTime, nextState.waitTimeRemaining);
      const waitTimeRemaining = Math.max(
        0,
        nextState.waitTimeRemaining - waited,
      );
      nextState = {
        ...nextState,
        facing:
          waitTimeRemaining === 0
            ? facingToward(
                nextState.facing,
                routeAnchor(nextState.bounds),
                definition.waypoints[nextState.targetWaypointIndex],
              )
            : nextState.facing,
        waitTimeRemaining,
      };
      remainingTime -= waited;
      continue;
    }

    const target = definition.waypoints[nextState.targetWaypointIndex];
    if (target === undefined) {
      return createEnemyState(definition);
    }

    const anchor = routeAnchor(nextState.bounds);
    const offset = {
      x: target.x - anchor.x,
      y: target.y - anchor.y,
    };
    const distanceToTarget = Math.hypot(offset.x, offset.y);

    if (distanceToTarget <= ARRIVAL_EPSILON) {
      const targetState = nextTarget(
        nextState.targetWaypointIndex,
        nextState.direction,
        definition.waypoints.length,
      );
      nextState = {
        ...nextState,
        ...targetState,
        waitTimeRemaining: ENEMY_VERTEX_WAIT_SECONDS,
      };
      continue;
    }

    const attemptedTime = Math.min(remainingTime, distanceToTarget / ENEMY_SPEED);
    const attemptedDistance = ENEMY_SPEED * attemptedTime;
    const scale = attemptedDistance / distanceToTarget;
    const move = resolveAabbMove(
      nextState.bounds,
      { x: offset.x * scale, y: offset.y * scale },
      solids,
    );
    nextState = {
      ...nextState,
      bounds: move.rect,
      facing: facingToward(nextState.facing, anchor, target),
    };

    if (
      move.collisions.left ||
      move.collisions.right ||
      move.collisions.up ||
      move.collisions.down
    ) {
      break;
    }

    remainingTime -= attemptedTime;
    if (attemptedDistance >= distanceToTarget - ARRIVAL_EPSILON) {
      const targetState = nextTarget(
        nextState.targetWaypointIndex,
        nextState.direction,
        definition.waypoints.length,
      );
      nextState = {
        ...nextState,
        ...targetState,
        waitTimeRemaining: ENEMY_VERTEX_WAIT_SECONDS,
      };
    }
  }

  return nextState;
}

function connectedSupportRange(
  bounds: Rect,
  solids: readonly Solid[],
): { readonly minX: number; readonly maxX: number } | null {
  const supportY = bounds.y + bounds.height;
  const candidates = solids
    .filter(
      (solid) =>
        Math.abs(solid.y - supportY) <= SUPPORT_EPSILON &&
        solid.width > 0 &&
        solid.height > 0,
    )
    .map((solid) => ({ minX: solid.x, maxX: solid.x + solid.width }));

  const bodyMinX = bounds.x;
  const bodyMaxX = bounds.x + bounds.width;
  const initialSupports = candidates.filter(
    (candidate) =>
      candidate.maxX >= bodyMinX - SUPPORT_EPSILON &&
      candidate.minX <= bodyMaxX + SUPPORT_EPSILON,
  );
  if (initialSupports.length === 0) {
    return null;
  }

  let minX = Math.min(...initialSupports.map((support) => support.minX));
  let maxX = Math.max(...initialSupports.map((support) => support.maxX));
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const candidate of candidates) {
      if (
        candidate.maxX < minX - SUPPORT_EPSILON ||
        candidate.minX > maxX + SUPPORT_EPSILON
      ) {
        continue;
      }
      const nextMinX = Math.min(minX, candidate.minX);
      const nextMaxX = Math.max(maxX, candidate.maxX);
      if (nextMinX !== minX || nextMaxX !== maxX) {
        minX = nextMinX;
        maxX = nextMaxX;
        expanded = true;
      }
    }
  }

  return { minX, maxX };
}

function moveHorizontallyToward(
  state: EnemyState,
  target: Vec2,
  dt: number,
  solids: readonly Solid[],
): EnemyState {
  const centerX = state.bounds.x + state.bounds.width / 2;
  const offsetX = target.x - centerX;
  const facing: EnemyFacing =
    Math.abs(offsetX) <= ARRIVAL_EPSILON ? state.facing : offsetX > 0 ? 1 : -1;
  if (Math.abs(offsetX) <= ARRIVAL_EPSILON || dt <= 0) {
    return { ...state, facing };
  }

  const support = connectedSupportRange(state.bounds, solids);
  if (support === null || support.maxX - support.minX < state.bounds.width) {
    return { ...state, facing };
  }

  const distance = Math.min(Math.abs(offsetX), ENEMY_SPEED * dt);
  const resolved = resolveAabbMove(
    state.bounds,
    { x: Math.sign(offsetX) * distance, y: 0 },
    solids,
  );
  const platformX = Math.max(
    support.minX,
    Math.min(resolved.rect.x, support.maxX - state.bounds.width),
  );
  return {
    ...state,
    bounds: { ...resolved.rect, x: platformX },
    facing,
  };
}

function updateAlertedEnemy(
  state: EnemyState,
  dt: number,
  solids: readonly Solid[],
): EnemyUpdate {
  const target = state.lastKnownPlayerPosition;
  if (target === null || dt <= 0) {
    return { state, shots: [] };
  }

  let nextState = state;
  let remainingTime = dt;
  const shots: EnemyShotEvent[] = [];
  while (remainingTime > ARRIVAL_EPSILON) {
    if (nextState.alertDelayRemaining > ARRIVAL_EPSILON) {
      const elapsed = Math.min(remainingTime, nextState.alertDelayRemaining);
      const alertDelayRemaining = Math.max(
        0,
        nextState.alertDelayRemaining - elapsed,
      );
      nextState = {
        ...nextState,
        facing: facingToward(
          nextState.facing,
          {
            x: nextState.bounds.x + nextState.bounds.width / 2,
            y: nextState.bounds.y + nextState.bounds.height / 2,
          },
          target,
        ),
        alertDelayRemaining,
        shotTimeRemaining: Math.max(0, nextState.shotTimeRemaining - elapsed),
      };
      remainingTime -= elapsed;
      if (alertDelayRemaining <= ARRIVAL_EPSILON) {
        shots.push({ origin: enemyEyePosition(nextState), target });
        nextState = {
          ...nextState,
          alertDelayRemaining: 0,
          shotTimeRemaining: ENEMY_SHOT_INTERVAL_SECONDS,
        };
      }
      continue;
    }

    const untilShot = Math.max(0, nextState.shotTimeRemaining);
    const elapsed = Math.min(remainingTime, untilShot);
    nextState = moveHorizontallyToward(nextState, target, elapsed, solids);
    nextState = {
      ...nextState,
      shotTimeRemaining: Math.max(0, untilShot - elapsed),
    };
    remainingTime -= elapsed;

    if (nextState.shotTimeRemaining <= ARRIVAL_EPSILON) {
      shots.push({ origin: enemyEyePosition(nextState), target });
      nextState = {
        ...nextState,
        shotTimeRemaining: ENEMY_SHOT_INTERVAL_SECONDS,
      };
    }
  }

  return { state: nextState, shots };
}

export function updateEnemy(
  state: EnemyState,
  definition: EnemyData,
  dt: number,
  solids: readonly Solid[],
  perception: EnemyPerception = { visiblePlayerPosition: null },
): EnemyUpdate {
  if (dt <= 0) {
    return { state, shots: [] };
  }

  const wasAware = isEnemyAware(state);
  const visibleTarget = perception.visiblePlayerPosition;
  let awareState: EnemyState = state;
  if (visibleTarget !== null) {
    awareState = {
      ...state,
      lastKnownPlayerPosition: { ...visibleTarget },
      memoryTimeRemaining: ENEMY_MEMORY_SECONDS,
      alertDelayRemaining: wasAware
        ? state.alertDelayRemaining
        : ENEMY_ALERT_DELAY_SECONDS,
      shotTimeRemaining: wasAware
        ? state.shotTimeRemaining
        : ENEMY_ALERT_DELAY_SECONDS,
    };
  }

  if (!isEnemyAware(awareState)) {
    return {
      state: updatePatrol(awareState, definition, dt, solids),
      shots: [],
    };
  }

  const alertedTime =
    visibleTarget === null ? Math.min(dt, awareState.memoryTimeRemaining) : dt;
  const alertUpdate = updateAlertedEnemy(awareState, alertedTime, solids);
  const memoryTimeRemaining =
    visibleTarget === null
      ? Math.max(0, awareState.memoryTimeRemaining - alertedTime)
      : ENEMY_MEMORY_SECONDS;
  if (memoryTimeRemaining > ARRIVAL_EPSILON) {
    return {
      state: { ...alertUpdate.state, memoryTimeRemaining },
      shots: alertUpdate.shots,
    };
  }

  const patrolState: EnemyState = {
    ...alertUpdate.state,
    lastKnownPlayerPosition: null,
    memoryTimeRemaining: 0,
    alertDelayRemaining: 0,
    shotTimeRemaining: 0,
  };
  return {
    state: updatePatrol(patrolState, definition, dt - alertedTime, solids),
    shots: alertUpdate.shots,
  };
}

export function updateEnemies(
  states: readonly EnemyState[],
  definitions: readonly EnemyData[],
  dt: number,
  solids: readonly Solid[],
  perceptions: readonly EnemyPerception[] = [],
): EnemiesUpdate {
  const updates = definitions.map((definition, index) =>
    updateEnemy(
      states[index] ?? createEnemyState(definition),
      definition,
      dt,
      solids,
      perceptions[index],
    ),
  );
  return {
    states: updates.map((update) => update.state),
    shots: updates.flatMap((update, enemyIndex) =>
      update.shots.map((shot) => ({ ...shot, enemyIndex })),
    ),
  };
}

export function resetEnemyStates(
  definitions: readonly EnemyData[],
): readonly EnemyState[] {
  return definitions.map(createEnemyState);
}
