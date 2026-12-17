import { describe, expect, it } from "vitest";

import {
  checkStamina,
  createPlayerState,
  DEFAULT_PLAYER_CONFIG,
  isTired,
  probeGround,
  probeWall,
  snapBoundsToWall,
  updatePlayer,
  type PlayerConfig,
  type PlayerInput,
  type PlayerState,
} from "@/player";
import type { Solid } from "@/physics";

const PLAYER_WIDTH = DEFAULT_PLAYER_CONFIG.width;
const PLAYER_HEIGHT = DEFAULT_PLAYER_CONFIG.height;
const FLOOR: Solid = { x: -100, y: PLAYER_HEIGHT, width: 200, height: 10 };
const LONG_FLOOR: Solid = {
  x: -100,
  y: PLAYER_HEIGHT,
  width: 500,
  height: 10,
};
const LEFT_WALL: Solid = { x: -10, y: -100, width: 10, height: 200 };
const RIGHT_WALL: Solid = { x: PLAYER_WIDTH, y: -100, width: 10, height: 200 };
const NO_INPUT = {
  moveX: 0,
  moveY: 0,
  jumpPressed: false,
  dashPressed: false,
  climbHeld: false,
} as const;
const MOVE_LEFT = { ...NO_INPUT, moveX: -1 } as const;
const MOVE_RIGHT = { ...NO_INPUT, moveX: 1 } as const;
const DOWN = { ...NO_INPUT, moveY: 1 } as const;
const DASH = { ...NO_INPUT, dashPressed: true } as const;
const JUMP = { ...NO_INPUT, jumpPressed: true } as const;
const RIGHT_JUMP = { ...JUMP, moveX: 1 } as const;
const CLING_RIGHT = { ...MOVE_RIGHT, climbHeld: true } as const;
const CLING_RIGHT_JUMP = { ...CLING_RIGHT, jumpPressed: true } as const;
const CLIMB_RIGHT_UP = { ...CLING_RIGHT, moveY: -1 } as const;
const CLIMB_RIGHT_DOWN = { ...CLING_RIGHT, moveY: 1 } as const;
const CLIMB_JUMP_AWAY = {
  ...JUMP,
  moveX: -1,
  climbHeld: true,
} as const;
const FRAME = 1 / 60;


function step(
  state: Readonly<PlayerState>,
  dt: number,
  input: Readonly<PlayerInput>,
  solids: readonly Solid[],
  config: Readonly<PlayerConfig> = DEFAULT_PLAYER_CONFIG,
  iceBlocks: readonly Solid[] = [],
): PlayerState {
  return updatePlayer(state, dt, input, solids, config, iceBlocks).state;
}


function groundedState(): PlayerState {
  return {
    ...createPlayerState({ x: 0, y: 0 }),
    grounded: true,
  };
}

function playerWithVelocity(y: number): PlayerState {
  return {
    ...createPlayerState({ x: 0, y: 0 }),
    velocity: { x: 0, y },
  };
}

function rollingState(floor: Solid = LONG_FLOOR): PlayerState {
  const dashing = step(
    groundedState(),
    0.05,
    { ...DASH, moveX: 1 },
    [floor],
  );
  return step(
    dashing,
    DEFAULT_PLAYER_CONFIG.dashDuration - 0.05,
    DOWN,
    [floor],
  );
}

function crouchingState(): PlayerState {
  return step(groundedState(), FRAME, DOWN, [LONG_FLOOR]);
}

describe("createPlayerState", () => {
  it("creates a stationary player at the requested top-left position", () => {
    const player = createPlayerState({ x: 4, y: 8 });

    expect(player.bounds).toEqual({
      x: 4,
      y: 8,
      width: DEFAULT_PLAYER_CONFIG.width,
      height: DEFAULT_PLAYER_CONFIG.height,
    });
    expect(player.velocity).toEqual({ x: 0, y: 0 });
    expect(player.facing).toBe(1);
    expect(player.crouching).toBe(false);
    expect(player.inLeaves).toBe(false);
    expect(player.dashAvailable).toBe(true);
    expect(player.stamina).toBe(DEFAULT_PLAYER_CONFIG.maximumStamina);
  });
});

describe("wall probes", () => {
  it("detects left and right slide contact", () => {
    const bounds = createPlayerState({ x: 0, y: 0 }).bounds;

    expect(probeWall(bounds, -1, 1, [LEFT_WALL])).toBe(true);
    expect(probeWall(bounds, 1, 1, [RIGHT_WALL])).toBe(true);
    expect(probeWall(bounds, -1, 1, [RIGHT_WALL])).toBe(false);
  });

  it.each([0, 1, 2])(
    "accepts a wall-jump probe across a %ipx gap",
    (gap) => {
      const wall: Solid = {
        ...RIGHT_WALL,
        x: PLAYER_WIDTH + gap,
      };

      expect(
        probeWall(
          createPlayerState({ x: 0, y: 0 }).bounds,
          1,
          DEFAULT_PLAYER_CONFIG.wallJumpCheckDistance,
          [wall],
        ),
      ).toBe(true);
    },
  );

  it("rejects a wall-jump probe at a 3px gap", () => {
    const wall: Solid = { ...RIGHT_WALL, x: PLAYER_WIDTH + 3 };

    expect(
      probeWall(
        createPlayerState({ x: 0, y: 0 }).bounds,
        1,
        DEFAULT_PLAYER_CONFIG.wallJumpCheckDistance,
        [wall],
      ),
    ).toBe(false);
  });

  it("does not count floor or ceiling edges as walls", () => {
    const bounds = createPlayerState({ x: 0, y: 0 }).bounds;
    const floorEdge: Solid = {
      x: PLAYER_WIDTH,
      y: PLAYER_HEIGHT - 1,
      width: 20,
      height: 10,
    };
    const ceilingEdge: Solid = {
      x: PLAYER_WIDTH,
      y: -9,
      width: 20,
      height: 10,
    };

    expect(probeWall(bounds, 1, 3, [floorEdge])).toBe(false);
    expect(probeWall(bounds, 1, 3, [ceilingEdge])).toBe(false);
  });

  it("detects supporting terrain without counting a side edge", () => {
    const bounds = createPlayerState({ x: 0, y: 0 }).bounds;

    expect(probeGround(bounds, 1, [FLOOR])).toBe(true);
    expect(probeGround(bounds, 1, [RIGHT_WALL])).toBe(false);
  });
});

describe("dash", () => {
  it.each([
    [-1, -1, -Math.SQRT1_2, -Math.SQRT1_2],
    [0, -1, 0, -1],
    [1, -1, Math.SQRT1_2, -Math.SQRT1_2],
    [-1, 0, -1, 0],
    [1, 0, 1, 0],
    [-1, 1, -Math.SQRT1_2, Math.SQRT1_2],
    [0, 1, 0, 1],
    [1, 1, Math.SQRT1_2, Math.SQRT1_2],
  ])(
    "dashes in the (%i, %i) direction",
    (moveX, moveY, expectedX, expectedY) => {
      const next = step(
        createPlayerState({ x: 0, y: 0 }),
        FRAME,
        { ...DASH, moveX, moveY },
        [],
      );

      expect(next.velocity.x).toBeCloseTo(
        expectedX * DEFAULT_PLAYER_CONFIG.dashSpeed,
      );
      expect(next.velocity.y).toBeCloseTo(
        expectedY * DEFAULT_PLAYER_CONFIG.dashSpeed,
      );
      expect(Math.hypot(next.velocity.x, next.velocity.y)).toBeCloseTo(
        DEFAULT_PLAYER_CONFIG.dashSpeed,
      );
    },
  );

  it("uses the last horizontal facing direction for a neutral dash", () => {
    const facingLeft = step(
      createPlayerState({ x: 0, y: 0 }),
      FRAME,
      MOVE_LEFT,
      [],
    );
    const dashed = step(facingLeft, FRAME, DASH, []);

    expect(facingLeft.facing).toBe(-1);
    expect(dashed.velocity).toEqual({
      x: -DEFAULT_PLAYER_CONFIG.dashSpeed,
      y: 0,
    });
  });

  it("allows only one dash before touching the ground", () => {
    const first = step(
      createPlayerState({ x: 0, y: 0 }),
      0.05,
      { ...DASH, moveX: 1 },
      [],
    );
    const attemptedRedirect = step(
      first,
      0.05,
      { ...DASH, moveY: -1 },
      [],
    );

    expect(first.dashAvailable).toBe(false);
    expect(attemptedRedirect.dashAvailable).toBe(false);
    expect(attemptedRedirect.dashDirection).toEqual({ x: 1, y: 0 });
    expect(attemptedRedirect.dashTimeRemaining).toBeCloseTo(
      DEFAULT_PLAYER_CONFIG.dashDuration - 0.1,
    );
  });

  it("refreshes the dash upon landing", () => {
    const spentAndFalling: PlayerState = {
      ...createPlayerState({ x: 0, y: -0.1 }),
      velocity: { x: 0, y: 20 },
      dashAvailable: false,
    };
    const landed = step(
      spentAndFalling,
      0.01,
      NO_INPUT,
      [FLOOR],
    );
    const dashed = step(
      landed,
      FRAME,
      { ...DASH, moveY: -1 },
      [FLOOR],
    );

    expect(landed.grounded).toBe(true);
    expect(landed.dashAvailable).toBe(true);
    expect(dashed.velocity.y).toBe(-DEFAULT_PLAYER_CONFIG.dashSpeed);
    expect(dashed.dashAvailable).toBe(false);
  });

  it("suspends normal movement, gravity, and clinging during the burst", () => {
    const next = step(
      playerWithVelocity(80),
      0.05,
      {
        ...DASH,
        moveX: 1,
        moveY: -1,
        climbHeld: true,
        jumpPressed: true,
      },
      [RIGHT_WALL],
    );

    expect(next.velocity.x).toBeCloseTo(0);
    expect(next.velocity.y).toBeCloseTo(
      -DEFAULT_PLAYER_CONFIG.dashSpeed * Math.SQRT1_2,
    );
    expect(next.wallSlideDirection).toBe(0);
    expect(next.stamina).toBe(DEFAULT_PLAYER_CONFIG.maximumStamina);
    expect(next.jumpBufferTimeRemaining).toBe(
      DEFAULT_PLAYER_CONFIG.jumpBufferTime,
    );
  });

  it("uses the crouching hitbox after Down is pressed during a grounded dash", () => {
    const dashing = step(
      groundedState(),
      0.05,
      { ...DASH, moveX: 1 },
      [LONG_FLOOR],
    );
    const crouchedDash = step(dashing, FRAME, DOWN, [LONG_FLOOR]);
    const finished = step(
      crouchedDash,
      crouchedDash.dashTimeRemaining,
      NO_INPUT,
      [LONG_FLOOR],
    );

    expect(crouchedDash.bounds).toMatchObject({
      y: PLAYER_HEIGHT - DEFAULT_PLAYER_CONFIG.crouchSize,
      width: PLAYER_WIDTH,
      height: DEFAULT_PLAYER_CONFIG.crouchSize,
    });
    expect(crouchedDash.velocity.x).toBe(DEFAULT_PLAYER_CONFIG.dashSpeed);
    expect(crouchedDash.crouching).toBe(true);
    expect(crouchedDash.dashTimeRemaining).toBeGreaterThan(0);
    expect(finished.bounds).toMatchObject({
      y: 0,
      width: PLAYER_WIDTH,
      height: PLAYER_HEIGHT,
    });
    expect(finished.crouching).toBe(false);
  });

  it("does not crouch when Down is pressed during an airborne dash", () => {
    const dashing = step(
      createPlayerState({ x: 0, y: -40 }),
      0.05,
      { ...DASH, moveX: 1 },
      [LONG_FLOOR],
    );
    const stillStanding = step(dashing, FRAME, DOWN, [LONG_FLOOR]);

    expect(stillStanding.bounds.width).toBe(PLAYER_WIDTH);
    expect(stillStanding.bounds.height).toBe(PLAYER_HEIGHT);
    expect(stillStanding.crouching).toBe(false);
  });

  it("turns a supported horizontal dash into a scaled super jump", () => {
    const dashing = step(
      groundedState(),
      0.05,
      { ...DASH, moveX: 1 },
      [LONG_FLOOR],
    );
    const jumped = updatePlayer(dashing, FRAME, JUMP, [LONG_FLOOR]);

    expect(dashing.grounded).toBe(true);
    expect(dashing.dashAvailable).toBe(false);
    expect(jumped.events).toContain("jump");
    expect(jumped.state.velocity).toEqual({
      x: DEFAULT_PLAYER_CONFIG.superJumpHorizontalSpeed,
      y: -DEFAULT_PLAYER_CONFIG.jumpSpeed,
    });
    expect(jumped.state.dashTimeRemaining).toBe(0);
    expect(jumped.state.grounded).toBe(false);
  });

  it("applies Celeste's crouched-super multipliers to a hyper jump", () => {
    const dashing = step(
      groundedState(),
      0.05,
      { ...DASH, moveX: 1, moveY: 1 },
      [LONG_FLOOR],
    );
    const jumped = updatePlayer(dashing, FRAME, JUMP, [LONG_FLOOR]);

    expect(jumped.events).toContain("jump");
    expect(jumped.state.velocity).toEqual({
      x:
        DEFAULT_PLAYER_CONFIG.superJumpHorizontalSpeed *
        DEFAULT_PLAYER_CONFIG.hyperJumpHorizontalMultiplier,
      y:
        -DEFAULT_PLAYER_CONFIG.jumpSpeed *
        DEFAULT_PLAYER_CONFIG.hyperJumpVerticalMultiplier,
    });
    expect(jumped.state.bounds.height).toBe(PLAYER_HEIGHT);
    expect(jumped.state.rolling).toBe(false);
    expect(jumped.state.crouching).toBe(false);
    expect(jumped.state.dashAvailable).toBe(false);
  });

  it("produces a hyper jump from a grounded crouched horizontal dash", () => {
    const dashing = step(
      crouchingState(),
      0.05,
      { ...DASH, moveX: -1 },
      [LONG_FLOOR],
    );
    const jumped = updatePlayer(dashing, FRAME, JUMP, [LONG_FLOOR]);

    expect(dashing.crouching).toBe(false);
    expect(jumped.events).toContain("jump");
    expect(jumped.state.velocity).toEqual({
      x:
        -DEFAULT_PLAYER_CONFIG.superJumpHorizontalSpeed *
        DEFAULT_PLAYER_CONFIG.hyperJumpHorizontalMultiplier,
      y:
        -DEFAULT_PLAYER_CONFIG.jumpSpeed *
        DEFAULT_PLAYER_CONFIG.hyperJumpVerticalMultiplier,
    });
  });

  it("buffers but does not perform a dash-jump without room to stand", () => {
    const ceiling: Solid = {
      x: -100,
      y: -20,
      width: 500,
      height: 26,
    };
    const dashing = step(
      crouchingState(),
      0.05,
      { ...DASH, moveX: 1 },
      [LONG_FLOOR, ceiling],
    );
    const blocked = updatePlayer(dashing, FRAME, JUMP, [
      LONG_FLOOR,
      ceiling,
    ]);

    expect(blocked.events).not.toContain("jump");
    expect(blocked.state.dashTimeRemaining).toBeGreaterThan(0);
    expect(blocked.state.jumpBufferTimeRemaining).toBe(
      DEFAULT_PLAYER_CONFIG.jumpBufferTime,
    );
    expect(blocked.state.crouching).toBe(true);
  });

  it("allows a horizontal dash-jump during coyote time", () => {
    const dashing = step(
      {
        ...createPlayerState({ x: 0, y: 0 }),
        coyoteTimeRemaining: 0.05,
      },
      0.01,
      { ...DASH, moveX: -1 },
      [],
    );
    const jumped = updatePlayer(dashing, 0.01, JUMP, []);

    expect(jumped.events).toContain("jump");
    expect(jumped.state.velocity.x).toBe(
      -DEFAULT_PLAYER_CONFIG.superJumpHorizontalSpeed,
    );
    expect(jumped.state.velocity.y).toBe(-DEFAULT_PLAYER_CONFIG.jumpSpeed);
  });

  it("limits dash travel to its configured duration", () => {
    const next = step(
      createPlayerState({ x: 0, y: 0 }),
      1,
      { ...DASH, moveX: 1 },
      [],
    );

    expect(next.bounds.x).toBeCloseTo(
      DEFAULT_PLAYER_CONFIG.dashSpeed *
        DEFAULT_PLAYER_CONFIG.dashDuration,
    );
    expect(next.dashTimeRemaining).toBe(0);
  });

  it("ends when fully blocked by a solid", () => {
    const wall: Solid = { x: 20, y: -20, width: 10, height: 100 };
    const next = step(
      createPlayerState({ x: 0, y: 0 }),
      0.1,
      { ...DASH, moveX: 1 },
      [wall],
    );

    expect(next.bounds.x).toBe(20 - PLAYER_WIDTH);
    expect(next.velocity.x).toBe(0);
    expect(next.dashTimeRemaining).toBe(0);
  });
});

describe("rolling", () => {
  it("enters from a grounded horizontal dash while Down is held at its end", () => {
    const rolled = rollingState();

    expect(rolled.rolling).toBe(true);
    expect(rolled.bounds.x).toBeCloseTo(
      DEFAULT_PLAYER_CONFIG.dashSpeed * DEFAULT_PLAYER_CONFIG.dashDuration,
    );
    expect(rolled.bounds.y).toBe(PLAYER_HEIGHT - DEFAULT_PLAYER_CONFIG.rollSize);
    expect(rolled.bounds.width).toBe(PLAYER_WIDTH);
    expect(rolled.bounds.height).toBe(DEFAULT_PLAYER_CONFIG.rollSize);
    expect(rolled.velocity.x).toBe(DEFAULT_PLAYER_CONFIG.endDashSpeed);
    expect(rolled.grounded).toBe(true);
  });

  it("turns grounded diagonal dashes into slides and rolls at end speed", () => {
    const dashing = step(
      groundedState(),
      0.05,
      { ...DASH, moveX: 1, moveY: 1 },
      [LONG_FLOOR],
    );
    const rolled = step(
      dashing,
      DEFAULT_PLAYER_CONFIG.dashDuration - 0.05,
      { ...DOWN, moveX: 1 },
      [LONG_FLOOR],
    );
    const downward = step(
      groundedState(),
      0.05,
      { ...DASH, moveY: 1 },
      [LONG_FLOOR],
    );

    expect(dashing.dashSliding).toBe(true);
    expect(dashing.dashDirection).toEqual({ x: 1, y: 0 });
    expect(dashing.velocity.x).toBeCloseTo(
      DEFAULT_PLAYER_CONFIG.dashSpeed *
        Math.SQRT1_2 *
        DEFAULT_PLAYER_CONFIG.dodgeSlideSpeedMultiplier,
    );
    expect(dashing.velocity.y).toBe(0);
    expect(rolled.rolling).toBe(true);
    expect(rolled.grounded).toBe(true);
    expect(rolled.velocity.x).toBe(DEFAULT_PLAYER_CONFIG.endDashSpeed);
    expect(downward.rolling).toBe(false);
    expect(downward.crouching).toBe(true);
    expect(downward.velocity.x).toBe(0);
  });

  it("requires Down at dash end and ground support", () => {
    const groundedDash = step(
      groundedState(),
      0.05,
      { ...DASH, moveX: 1 },
      [LONG_FLOOR],
    );
    const noDown = step(
      groundedDash,
      DEFAULT_PLAYER_CONFIG.dashDuration - 0.05,
      NO_INPUT,
      [LONG_FLOOR],
    );

    const airborneDash = step(
      createPlayerState({ x: 0, y: -40 }),
      0.05,
      { ...DASH, moveX: 1 },
      [LONG_FLOOR],
    );
    const airborne = step(
      airborneDash,
      DEFAULT_PLAYER_CONFIG.dashDuration - 0.05,
      DOWN,
      [LONG_FLOOR],
    );

    const shortFloor: Solid = {
      x: -100,
      y: PLAYER_HEIGHT,
      width: 137,
      height: 10,
    };
    const leavingGround = step(
      groundedState(),
      0.05,
      { ...DASH, moveX: 1 },
      [shortFloor],
    );
    const unsupported = step(
      leavingGround,
      DEFAULT_PLAYER_CONFIG.dashDuration - 0.05,
      DOWN,
      [shortFloor],
    );

    expect(noDown.rolling).toBe(false);
    expect(airborne.rolling).toBe(false);
    expect(unsupported.rolling).toBe(false);
  });

  it("can roll when a dash that started airborne ends on the ground", () => {
    const dashing = step(
      createPlayerState({ x: 0, y: -20 }),
      0.05,
      { ...DASH, moveX: 1, moveY: 1 },
      [LONG_FLOOR],
    );
    const rolled = step(
      dashing,
      DEFAULT_PLAYER_CONFIG.dashDuration - 0.05,
      { ...DOWN, moveX: 1 },
      [LONG_FLOOR],
    );

    expect(rolled.rolling).toBe(true);
    expect(rolled.grounded).toBe(true);
  });

  it("enters crouch at or below the configured crouch speed", () => {
    const movingAtCrouchSpeed = {
      ...groundedState(),
      velocity: { x: DEFAULT_PLAYER_CONFIG.crouchSpeed, y: 0 },
    };
    const crouchedWhileMoving = step(
      movingAtCrouchSpeed,
      FRAME,
      { ...DOWN, moveX: 1 },
      [LONG_FLOOR],
    );
    const crouched = step(groundedState(), FRAME, DOWN, [LONG_FLOOR]);

    expect(crouchedWhileMoving.rolling).toBe(false);
    expect(crouchedWhileMoving.crouching).toBe(true);
    expect(crouchedWhileMoving.bounds.height).toBe(
      DEFAULT_PLAYER_CONFIG.crouchSize,
    );
    expect(crouchedWhileMoving.velocity.x).toBe(
      DEFAULT_PLAYER_CONFIG.crouchSpeed,
    );
    expect(crouched.crouching).toBe(true);
    expect(crouched.velocity.x).toBe(0);
  });

  it("rolls when Down is pressed above crouch speed, then crouches", () => {
    const running = step(groundedState(), FRAME, MOVE_RIGHT, [LONG_FLOOR]);
    let compact = step(
      running,
      FRAME,
      { ...DOWN, moveX: 1 },
      [LONG_FLOOR],
    );

    expect(compact.rolling).toBe(true);
    expect(compact.crouching).toBe(false);
    expect(compact.velocity.x).toBeGreaterThan(
      DEFAULT_PLAYER_CONFIG.crouchSpeed,
    );
    expect(compact.bounds.height).toBe(DEFAULT_PLAYER_CONFIG.rollSize);

    for (let frame = 0; frame < 180 && compact.rolling; frame++) {
      compact = step(compact, FRAME, { ...DOWN, moveX: 1 }, [LONG_FLOOR]);
    }

    expect(compact.rolling).toBe(false);
    expect(compact.crouching).toBe(true);
    expect(compact.velocity.x).toBeLessThanOrEqual(
      DEFAULT_PLAYER_CONFIG.crouchSpeed,
    );
    expect(compact.bounds.height).toBe(DEFAULT_PLAYER_CONFIG.crouchSize);
  });

  it("enters crouch when landing while Down is held", () => {
    let player = step(groundedState(), FRAME, JUMP, [LONG_FLOOR]);
    expect(player.grounded).toBe(false);

    for (let frame = 0; frame < 120 && !player.grounded; frame++) {
      player = step(player, FRAME, DOWN, [LONG_FLOOR]);
    }

    expect(player.grounded).toBe(true);
    expect(player.rolling).toBe(false);
    expect(player.crouching).toBe(true);
    expect(player.bounds.height).toBe(DEFAULT_PLAYER_CONFIG.crouchSize);
  });

  it("rolls when landing while Down is held with extra momentum", () => {
    const falling: PlayerState = {
      ...createPlayerState({ x: 0, y: -0.1 }),
      velocity: { x: DEFAULT_PLAYER_CONFIG.runSpeed, y: 80 },
    };
    const landed = step(
      falling,
      0.01,
      { ...DOWN, moveX: 1 },
      [LONG_FLOOR],
    );

    expect(landed.grounded).toBe(true);
    expect(landed.rolling).toBe(true);
    expect(landed.crouching).toBe(false);
    expect(landed.velocity.x).toBe(DEFAULT_PLAYER_CONFIG.runSpeed);
    expect(landed.bounds.height).toBe(DEFAULT_PLAYER_CONFIG.rollSize);
  });

  it("enters crouch after an airborne dash ends and the player later lands holding Down", () => {
    const dashing = step(
      createPlayerState({ x: 0, y: -80 }),
      0.05,
      { ...DASH, moveX: 1 },
      [],
    );
    let player = step(
      dashing,
      DEFAULT_PLAYER_CONFIG.dashDuration,
      DOWN,
      [],
    );
    expect(player.rolling).toBe(false);
    expect(player.dashTimeRemaining).toBe(0);

    for (let frame = 0; frame < 180 && !player.grounded; frame++) {
      player = step(player, FRAME, DOWN, [LONG_FLOOR]);
    }

    expect(player.grounded).toBe(true);
    expect(player.rolling).toBe(false);
    expect(player.crouching).toBe(true);
  });

  it("ignores steering while decelerating on normal ground", () => {
    const rolled = rollingState();
    const next = updatePlayer(
      rolled,
      0.1,
      { ...DOWN, moveX: -1 },
      [LONG_FLOOR],
    );

    expect(next.state.rolling).toBe(true);
    expect(next.state.velocity.x).toBe(
      DEFAULT_PLAYER_CONFIG.endDashSpeed -
        DEFAULT_PLAYER_CONFIG.rollDeceleration * 0.1,
    );
    expect(next.state.velocity.x).toBeGreaterThan(0);
  });

  it("dashes out of a roll with the crouch hitbox when Down is used for aim", () => {
    const dashed = updatePlayer(
      rollingState(),
      FRAME,
      { ...DOWN, moveX: 1, dashPressed: true },
      [LONG_FLOOR],
    );

    expect(dashed.events).toContain("dash");
    expect(dashed.state.rolling).toBe(false);
    expect(dashed.state.crouching).toBe(true);
    expect(dashed.state.bounds.height).toBe(DEFAULT_PLAYER_CONFIG.crouchSize);
    expect(dashed.state.dashTimeRemaining).toBeGreaterThan(0);
    expect(dashed.state.dashSliding).toBe(true);
    expect(dashed.state.dashDirection).toEqual({ x: 1, y: 0 });
    expect(dashed.state.velocity.x).toBeCloseTo(
      DEFAULT_PLAYER_CONFIG.dashSpeed *
        Math.SQRT1_2 *
        DEFAULT_PLAYER_CONFIG.dodgeSlideSpeedMultiplier,
    );
  });

  it("re-enters a roll at the dash's remaining speed when Down is still held", () => {
    const dashed = step(
      rollingState(),
      FRAME,
      { ...DOWN, moveX: 1, dashPressed: true },
      [LONG_FLOOR],
    );
    const rolled = step(
      dashed,
      DEFAULT_PLAYER_CONFIG.dashDuration,
      { ...DOWN, moveX: 1 },
      [LONG_FLOOR],
    );

    expect(rolled.rolling).toBe(true);
    expect(rolled.dashTimeRemaining).toBe(0);
    expect(rolled.velocity.x).toBe(DEFAULT_PLAYER_CONFIG.endDashSpeed);
  });

  it("does not dash out of a roll until there is room to stand", () => {
    const ceiling: Solid = {
      x: -100,
      y: -20,
      width: 500,
      height: 26,
    };
    const next = updatePlayer(
      rollingState(),
      FRAME,
      { ...DOWN, dashPressed: true },
      [LONG_FLOOR, ceiling],
    );

    expect(next.events).not.toContain("dash");
    expect(next.state.rolling).toBe(true);
    expect(next.state.dashTimeRemaining).toBe(0);
    expect(next.state.bounds.height).toBe(DEFAULT_PLAYER_CONFIG.rollSize);
  });

  it("starts a down-dash from standing on the same frame Down is pressed", () => {
    const dashed = updatePlayer(
      groundedState(),
      FRAME,
      { ...DASH, moveX: 1, moveY: 1 },
      [LONG_FLOOR],
    );

    expect(dashed.events).toContain("dash");
    expect(dashed.state.rolling).toBe(false);
    expect(dashed.state.crouching).toBe(true);
    expect(dashed.state.bounds.height).toBe(DEFAULT_PLAYER_CONFIG.crouchSize);
    expect(dashed.state.dashTimeRemaining).toBeGreaterThan(0);
  });

  it("transitions to crouch upon decelerating to crouch speed", () => {
    const decelerationFloor: Solid = {
      ...LONG_FLOOR,
      width: 2_000,
    };
    let rolled = rollingState(decelerationFloor);

    for (let frame = 0; frame < 180 && rolled.rolling; frame++) {
      rolled = step(rolled, FRAME, DOWN, [decelerationFloor]);
    }

    expect(rolled.velocity.x).toBeLessThanOrEqual(
      DEFAULT_PLAYER_CONFIG.crouchSpeed,
    );
    expect(rolled.rolling).toBe(false);
    expect(rolled.crouching).toBe(true);
    expect(rolled.bounds.height).toBe(DEFAULT_PLAYER_CONFIG.crouchSize);

    const turned = step(
      rolled,
      FRAME,
      { ...DOWN, moveX: -1 },
      [decelerationFloor],
    );
    expect(turned.velocity.x).toBe(-DEFAULT_PLAYER_CONFIG.crouchSpeed);
    expect(turned.facing).toBe(-1);
  });

  it("jumps without leaving the rolled form while Down is held", () => {
    const jumped = step(
      rollingState(),
      FRAME,
      { ...DOWN, jumpPressed: true },
      [LONG_FLOOR],
    );

    expect(jumped.rolling).toBe(true);
    expect(jumped.bounds.height).toBe(DEFAULT_PLAYER_CONFIG.rollSize);
    expect(jumped.grounded).toBe(false);
    expect(jumped.velocity.y).toBe(-DEFAULT_PLAYER_CONFIG.jumpSpeed);
  });

  it("stays rolled off ledges and preserves airborne horizontal momentum", () => {
    const dashTravel =
      DEFAULT_PLAYER_CONFIG.dashSpeed * DEFAULT_PLAYER_CONFIG.dashDuration;
    const ledge: Solid = {
      x: -100,
      y: PLAYER_HEIGHT,
      width: 100 + dashTravel + 24,
      height: 10,
    };
    let rolled = rollingState(ledge);

    for (let frame = 0; frame < 60 && rolled.grounded; frame++) {
      rolled = step(rolled, FRAME, DOWN, [ledge]);
    }
    expect(rolled.grounded).toBe(false);

    const airborneSpeed = rolled.velocity.x;
    const falling = step(rolled, FRAME, DOWN, [ledge]);
    expect(falling.rolling).toBe(true);
    expect(falling.bounds.height).toBe(DEFAULT_PLAYER_CONFIG.rollSize);
    expect(falling.velocity.x).toBe(airborneSpeed);
  });

  it("transitions to crouch when a wall stops the roll", () => {
    const dashTravel =
      DEFAULT_PLAYER_CONFIG.dashSpeed * DEFAULT_PLAYER_CONFIG.dashDuration;
    const wall: Solid = {
      x: dashTravel + 34,
      y: -20,
      width: 10,
      height: 100,
    };
    const stopped = step(rollingState(), 0.2, DOWN, [LONG_FLOOR, wall]);

    expect(stopped.bounds.x).toBe(wall.x - PLAYER_WIDTH);
    expect(stopped.velocity.x).toBe(0);
    expect(stopped.rolling).toBe(false);
    expect(stopped.crouching).toBe(true);
  });

  it("restores standing height on release while preserving the bottom edge", () => {
    const rolled = rollingState();
    const bottom = rolled.bounds.y + rolled.bounds.height;
    const standing = step(rolled, FRAME, NO_INPUT, [LONG_FLOOR]);

    expect(standing.rolling).toBe(false);
    expect(standing.bounds.height).toBe(PLAYER_HEIGHT);
    expect(standing.bounds.y + standing.bounds.height).toBe(bottom);
  });

  it("remains rolled until there is enough overhead clearance to stand", () => {
    const ceiling: Solid = {
      x: -100,
      y: -20,
      width: 500,
      height: 26,
    };
    const rolled = rollingState();
    const blocked = step(rolled, FRAME, NO_INPUT, [LONG_FLOOR, ceiling]);
    const cleared = step(blocked, FRAME, NO_INPUT, [LONG_FLOOR]);

    expect(blocked.rolling).toBe(true);
    expect(blocked.bounds.height).toBe(DEFAULT_PLAYER_CONFIG.rollSize);
    expect(cleared.rolling).toBe(false);
    expect(cleared.bounds.height).toBe(PLAYER_HEIGHT);
  });
});

describe("crouching", () => {
  it("restores standing height on release while preserving the bottom edge", () => {
    const crouched = crouchingState();
    const bottom = crouched.bounds.y + crouched.bounds.height;
    const standing = step(crouched, FRAME, NO_INPUT, [LONG_FLOOR]);

    expect(standing.crouching).toBe(false);
    expect(standing.bounds.height).toBe(PLAYER_HEIGHT);
    expect(standing.bounds.y + standing.bounds.height).toBe(bottom);
  });

  it("remains crouched until there is enough overhead clearance to stand", () => {
    const ceiling: Solid = {
      x: -100,
      y: -20,
      width: 500,
      height: 26,
    };
    const crouched = crouchingState();
    const blocked = step(crouched, FRAME, NO_INPUT, [LONG_FLOOR, ceiling]);
    const cleared = step(blocked, FRAME, NO_INPUT, [LONG_FLOOR]);

    expect(blocked.crouching).toBe(true);
    expect(blocked.bounds.height).toBe(DEFAULT_PLAYER_CONFIG.crouchSize);
    expect(cleared.crouching).toBe(false);
    expect(cleared.bounds.height).toBe(PLAYER_HEIGHT);
  });

  it("allows jumping and dashing", () => {
    const crouched = crouchingState();
    const jumped = step(
      crouched,
      FRAME,
      { ...DOWN, jumpPressed: true },
      [LONG_FLOOR],
    );
    const dashed = updatePlayer(
      crouched,
      FRAME,
      { ...DOWN, moveX: 1, dashPressed: true },
      [LONG_FLOOR],
    );

    expect(jumped.crouching).toBe(true);
    expect(jumped.grounded).toBe(false);
    expect(jumped.velocity.y).toBe(-DEFAULT_PLAYER_CONFIG.jumpSpeed);
    expect(dashed.events).toContain("dash");
    expect(dashed.state.crouching).toBe(true);
    expect(dashed.state.bounds.height).toBe(DEFAULT_PLAYER_CONFIG.crouchSize);
    expect(dashed.state.dashTimeRemaining).toBeGreaterThan(0);
  });

  it("dashes with the crouch hitbox when there is no room to stand", () => {
    const ceiling: Solid = {
      x: -100,
      y: -20,
      width: 500,
      height: 26,
    };
    const dashed = updatePlayer(
      crouchingState(),
      FRAME,
      { ...DOWN, moveX: 1, dashPressed: true },
      [LONG_FLOOR, ceiling],
    );

    expect(dashed.events).toContain("dash");
    expect(dashed.state.crouching).toBe(true);
    expect(dashed.state.bounds.height).toBe(DEFAULT_PLAYER_CONFIG.crouchSize);
    expect(dashed.state.dashTimeRemaining).toBeGreaterThan(0);
  });

  it("caps carried ice momentum at crouch speed", () => {
    const crouching = {
      ...crouchingState(),
      velocity: { x: DEFAULT_PLAYER_CONFIG.runSpeed, y: 0 },
    };
    const crouched = step(
      crouching,
      FRAME,
      { ...DOWN, moveX: 1 },
      [LONG_FLOOR],
      DEFAULT_PLAYER_CONFIG,
      [LONG_FLOOR],
    );

    expect(crouched.crouching).toBe(true);
    expect(crouched.velocity.x).toBe(DEFAULT_PLAYER_CONFIG.crouchSpeed);
  });

  it("uses crouchSpeed independently of runSpeed", () => {
    const config = {
      ...DEFAULT_PLAYER_CONFIG,
      runSpeed: 200,
      crouchSpeed: 40,
    };
    const crouched = step(
      groundedState(),
      FRAME,
      DOWN,
      [LONG_FLOOR],
      config,
    );
    const moved = step(
      crouched,
      FRAME,
      { ...DOWN, moveX: 1 },
      [LONG_FLOOR],
      config,
    );

    expect(moved.crouching).toBe(true);
    expect(moved.velocity.x).toBe(config.crouchSpeed);
  });
});

describe("wall slide", () => {
  it("starts only while airborne, falling, and holding toward a wall", () => {
    const sliding = step(
      createPlayerState({ x: 0, y: 0 }),
      FRAME,
      MOVE_RIGHT,
      [RIGHT_WALL],
    );
    const noInput = step(
      createPlayerState({ x: 0, y: 0 }),
      FRAME,
      NO_INPUT,
      [RIGHT_WALL],
    );
    const rising = step(
      playerWithVelocity(-20),
      FRAME,
      MOVE_RIGHT,
      [RIGHT_WALL],
    );
    const grounded = step(
      groundedState(),
      FRAME,
      MOVE_RIGHT,
      [FLOOR, RIGHT_WALL],
    );

    expect(sliding.wallSlideDirection).toBe(1);
    expect(noInput.wallSlideDirection).toBe(0);
    expect(rising.wallSlideDirection).toBe(0);
    expect(grounded.wallSlideDirection).toBe(0);
  });

  it.each([
    [1.2, 15],
    [0.6, 127.5],
    [0, 240],
  ])(
    "uses a %ss remaining slide cap of %ipx/s",
    (wallSlideTimeRemaining, expected) => {
      const player: PlayerState = {
        ...playerWithVelocity(0),
        wallSlideTimeRemaining,
      };
      const next = step(
        player,
        1,
        MOVE_RIGHT,
        [RIGHT_WALL],
      );

      expect(next.velocity.y).toBe(expected);
    },
  );

  it("decelerates toward the slide cap instead of snapping", () => {
    const next = step(
      playerWithVelocity(200),
      0.1,
      MOVE_RIGHT,
      [RIGHT_WALL],
    );

    expect(next.velocity.y).toBe(140);
    expect(next.velocity.y).toBeGreaterThan(
      DEFAULT_PLAYER_CONFIG.wallSlideInitialMaximumFallSpeed,
    );
  });

  it("spends slide time only during a slide and preserves it detached", () => {
    const started = step(
      createPlayerState({ x: 0, y: 0 }),
      0.1,
      MOVE_RIGHT,
      [RIGHT_WALL],
    );
    const spent = step(
      started,
      0.1,
      MOVE_RIGHT,
      [RIGHT_WALL],
    );
    const detached = step(spent, 0.1, NO_INPUT, []);
    const preserved = step(detached, 0.1, NO_INPUT, []);

    expect(started.wallSlideTimeRemaining).toBe(1.2);
    expect(spent.wallSlideTimeRemaining).toBeCloseTo(1.1);
    expect(detached.wallSlideTimeRemaining).toBeCloseTo(1.1);
    expect(preserved.wallSlideTimeRemaining).toBeCloseTo(1.1);
  });

  it("refills slide time on landing", () => {
    const falling: PlayerState = {
      ...createPlayerState({ x: 0, y: -0.1 }),
      velocity: { x: 0, y: 20 },
      wallSlideTimeRemaining: 0.25,
    };
    const landed = step(falling, 0.01, NO_INPUT, [FLOOR]);

    expect(landed.grounded).toBe(true);
    expect(landed.wallSlideTimeRemaining).toBe(
      DEFAULT_PLAYER_CONFIG.wallSlideTime,
    );
  });
});

describe("wall climb stamina", () => {
  it("holds near vertical position while grabbing toward an adjacent wall", () => {
    const next = step(
      playerWithVelocity(80),
      FRAME,
      CLING_RIGHT,
      [RIGHT_WALL],
    );

    expect(next.climbDirection).toBe(1);
    expect(next.velocity.y).toBeLessThan(80 * DEFAULT_PLAYER_CONFIG.climbGrabYMult);
    expect(next.velocity.y).toBeGreaterThanOrEqual(0);
    expect(next.wallSlideDirection).toBe(0);
  });

  it("drains still-cost stamina while clinging", () => {
    const next = step(
      createPlayerState({ x: 0, y: 0 }),
      0.1,
      CLING_RIGHT,
      [RIGHT_WALL],
    );

    expect(next.climbDirection).toBe(1);
    expect(next.climbNoMoveTimeRemaining).toBe(0);
    expect(next.stamina).toBeCloseTo(
      DEFAULT_PLAYER_CONFIG.maximumStamina -
        DEFAULT_PLAYER_CONFIG.climbStillCostRate * 0.1,
    );
  });

  it("skips stamina drain and climb movement during climb no-move grace", () => {
    const grabbing = step(
      createPlayerState({ x: 0, y: 0 }),
      FRAME,
      CLING_RIGHT,
      [RIGHT_WALL],
    );

    expect(grabbing.climbDirection).toBe(1);
    expect(grabbing.climbNoMoveTimeRemaining).toBeCloseTo(
      DEFAULT_PLAYER_CONFIG.climbNoMoveTime - FRAME,
    );
    expect(grabbing.stamina).toBe(DEFAULT_PLAYER_CONFIG.maximumStamina);

    const climbing = step(
      grabbing,
      FRAME,
      CLIMB_RIGHT_UP,
      [RIGHT_WALL],
    );

    expect(climbing.climbNoMoveTimeRemaining).toBeGreaterThan(0);
    expect(climbing.stamina).toBe(grabbing.stamina);
    expect(climbing.velocity.y).toBeGreaterThanOrEqual(0);
  });

  it("drains climb-up cost and moves upward while climbing", () => {
    const grabbing = step(
      createPlayerState({ x: 0, y: 0 }),
      FRAME,
      CLING_RIGHT,
      [RIGHT_WALL],
    );
    const climbing = step(grabbing, 0.1, CLIMB_RIGHT_UP, [RIGHT_WALL]);

    expect(climbing.climbDirection).toBe(1);
    expect(climbing.velocity.y).toBeLessThan(0);
    expect(climbing.bounds.y).toBeLessThan(grabbing.bounds.y);
    expect(climbing.stamina).toBeCloseTo(
      grabbing.stamina - DEFAULT_PLAYER_CONFIG.climbUpCostRate * 0.1,
    );
  });

  it("climbs down without draining stamina", () => {
    const grabbing = step(
      createPlayerState({ x: 0, y: 0 }),
      FRAME,
      CLING_RIGHT,
      [RIGHT_WALL],
    );
    const climbingDown = step(
      grabbing,
      0.1,
      CLIMB_RIGHT_DOWN,
      [RIGHT_WALL],
    );

    expect(climbingDown.climbDirection).toBe(1);
    expect(climbingDown.velocity.y).toBeGreaterThan(0);
    expect(climbingDown.stamina).toBeCloseTo(grabbing.stamina);
  });

  it("falls into a wall slide when stamina is empty", () => {
    const exhausted: PlayerState = {
      ...createPlayerState({ x: 0, y: 0 }),
      stamina: 0,
    };
    const next = step(exhausted, 0.1, CLING_RIGHT, [RIGHT_WALL]);

    expect(next.stamina).toBe(0);
    expect(next.climbDirection).toBe(0);
    expect(next.wallSlideDirection).toBe(1);
    expect(next.velocity.y).toBe(
      DEFAULT_PLAYER_CONFIG.wallSlideInitialMaximumFallSpeed,
    );
  });

  it("stops climbing on the frame stamina is depleted", () => {
    const nearlyExhausted: PlayerState = {
      ...createPlayerState({ x: 0, y: 0 }),
      climbDirection: 1,
      stamina: DEFAULT_PLAYER_CONFIG.climbStillCostRate * 0.05,
    };
    const next = step(
      nearlyExhausted,
      0.05,
      CLING_RIGHT,
      [RIGHT_WALL],
    );

    expect(next.stamina).toBe(0);
    expect(next.climbDirection).toBe(0);
    expect(next.wallSlideDirection).toBe(1);
    expect(next.velocity.y).toBeGreaterThan(0);
  });

  it("cannot start a new grab while tired but can keep climbing", () => {
    const tired: PlayerState = {
      ...createPlayerState({ x: 0, y: 0 }),
      stamina: DEFAULT_PLAYER_CONFIG.climbTiredThreshold - 1,
    };
    const blocked = step(tired, FRAME, CLING_RIGHT, [RIGHT_WALL]);
    expect(blocked.climbDirection).toBe(0);
    expect(blocked.wallSlideDirection).toBe(1);

    const continuing: PlayerState = {
      ...tired,
      climbDirection: 1,
      stamina: DEFAULT_PLAYER_CONFIG.climbTiredThreshold - 1,
    };
    const kept = step(continuing, FRAME, CLING_RIGHT, [RIGHT_WALL]);
    expect(kept.climbDirection).toBe(1);
  });

  it("can start a grab at the tired threshold", () => {
    const atThreshold: PlayerState = {
      ...createPlayerState({ x: 0, y: 0 }),
      stamina: DEFAULT_PLAYER_CONFIG.climbTiredThreshold,
    };
    const next = step(atThreshold, FRAME, CLING_RIGHT, [RIGHT_WALL]);
    expect(next.climbDirection).toBe(1);
  });

  it("restores all stamina upon landing", () => {
    const falling: PlayerState = {
      ...createPlayerState({ x: 0, y: -0.1 }),
      velocity: { x: 0, y: 20 },
      stamina: 1,
    };
    const landed = step(falling, 0.01, NO_INPUT, [FLOOR]);

    expect(landed.grounded).toBe(true);
    expect(landed.stamina).toBe(DEFAULT_PLAYER_CONFIG.maximumStamina);
  });

  it("climb-jumps while grabbing and spends climb-jump cost", () => {
    const clinging = step(
      createPlayerState({ x: 0, y: 0 }),
      FRAME,
      CLING_RIGHT,
      [RIGHT_WALL],
    );
    const jumped = step(
      clinging,
      FRAME,
      CLING_RIGHT_JUMP,
      [RIGHT_WALL],
    );

    expect(jumped.velocity).toEqual({
      x: 0,
      y: -DEFAULT_PLAYER_CONFIG.jumpSpeed,
    });
    expect(jumped.climbDirection).toBe(0);
    expect(jumped.stamina).toBeCloseTo(
      clinging.stamina - DEFAULT_PLAYER_CONFIG.climbJumpCost,
    );
  });

  it("wall-jumps for free when jumping away while grabbing", () => {
    const clinging = step(
      createPlayerState({ x: 0, y: 0 }),
      FRAME,
      CLING_RIGHT,
      [RIGHT_WALL],
    );
    const jumped = step(
      clinging,
      FRAME,
      CLIMB_JUMP_AWAY,
      [RIGHT_WALL],
    );

    expect(jumped.velocity).toEqual({
      x: -DEFAULT_PLAYER_CONFIG.wallJumpHorizontalSpeed,
      y: -DEFAULT_PLAYER_CONFIG.jumpSpeed,
    });
    expect(jumped.stamina).toBeCloseTo(clinging.stamina);
  });

  it("refunds climb-jump stamina when pressing away during wall-boost window", () => {
    const clinging = step(
      createPlayerState({ x: 0, y: 0 }),
      FRAME,
      CLING_RIGHT,
      [RIGHT_WALL],
    );
    const climbJumped = step(
      clinging,
      FRAME,
      { ...JUMP, climbHeld: true },
      [RIGHT_WALL],
    );
    expect(climbJumped.stamina).toBeCloseTo(
      clinging.stamina - DEFAULT_PLAYER_CONFIG.climbJumpCost,
    );
    expect(climbJumped.wallBoostTimeRemaining).toBeGreaterThan(0);

    const boosted = step(
      climbJumped,
      FRAME,
      MOVE_LEFT,
      [RIGHT_WALL],
    );
    expect(boosted.stamina).toBeCloseTo(clinging.stamina);
    expect(boosted.velocity.x).toBe(
      -DEFAULT_PLAYER_CONFIG.wallJumpHorizontalSpeed,
    );
    expect(boosted.wallBoostTimeRemaining).toBe(0);
  });

  it("treats wall-boost CheckStamina as not tired so a new grab can start", () => {
    const belowTired = DEFAULT_PLAYER_CONFIG.climbTiredThreshold - 1;
    const afterClimbJump: PlayerState = {
      ...createPlayerState({ x: 0, y: 0 }),
      stamina: belowTired,
      wallBoostDirection: -1,
      wallBoostTimeRemaining: DEFAULT_PLAYER_CONFIG.climbJumpBoostTime,
    };

    expect(isTired({ stamina: belowTired, wallBoostTimeRemaining: 0 })).toBe(
      true,
    );
    expect(isTired(afterClimbJump)).toBe(false);
    expect(checkStamina(afterClimbJump)).toBeCloseTo(
      belowTired + DEFAULT_PLAYER_CONFIG.climbJumpCost,
    );

    const grabbed = step(
      afterClimbJump,
      FRAME,
      CLING_RIGHT,
      [RIGHT_WALL],
    );
    expect(grabbed.climbDirection).toBe(1);
  });

  it("marks tired from raw stamina once the wall-boost window ends", () => {
    const belowTired = DEFAULT_PLAYER_CONFIG.climbTiredThreshold - 1;
    const exhaustedBoost: PlayerState = {
      ...createPlayerState({ x: 0, y: 0 }),
      stamina: belowTired,
      wallBoostDirection: -1,
      wallBoostTimeRemaining: FRAME / 2,
    };
    expect(isTired(exhaustedBoost)).toBe(false);

    const afterWindow = step(
      exhaustedBoost,
      FRAME,
      NO_INPUT,
      [RIGHT_WALL],
    );
    expect(afterWindow.wallBoostTimeRemaining).toBe(0);
    expect(isTired(afterWindow)).toBe(true);
    expect(
      step(afterWindow, FRAME, CLING_RIGHT, [RIGHT_WALL]).climbDirection,
    ).toBe(0);
  });

  it("resumes wall sliding immediately when climb is released", () => {
    const clinging = step(
      playerWithVelocity(80),
      FRAME,
      CLING_RIGHT,
      [RIGHT_WALL],
    );
    const sliding = step(
      clinging,
      FRAME,
      MOVE_RIGHT,
      [RIGHT_WALL],
    );

    expect(sliding.climbDirection).toBe(0);
    expect(sliding.wallSlideDirection).toBe(1);
    expect(sliding.velocity.y).toBeGreaterThan(0);
    expect(sliding.velocity.y).toBeLessThanOrEqual(
      DEFAULT_PLAYER_CONFIG.wallSlideInitialMaximumFallSpeed,
    );
  });
});

describe("wall jump", () => {
  it.each([
    [LEFT_WALL, 130],
    [RIGHT_WALL, -130],
  ])("jumps away from either wall", (wall, expectedVelocityX) => {
    const depleted: PlayerState = {
      ...createPlayerState({ x: 0, y: 0 }),
      wallSlideTimeRemaining: 0.2,
    };
    const next = step(
      depleted,
      FRAME,
      JUMP,
      [wall],
    );

    expect(next.velocity).toEqual({
      x: expectedVelocityX,
      y: -DEFAULT_PLAYER_CONFIG.jumpSpeed,
    });
    expect(next.wallSlideTimeRemaining).toBe(
      DEFAULT_PLAYER_CONFIG.wallSlideTime,
    );
  });

  it("works near a wall without sliding and while rising", () => {
    const next = step(
      playerWithVelocity(-40),
      FRAME,
      JUMP,
      [RIGHT_WALL],
    );

    expect(next.wallSlideDirection).toBe(0);
    expect(next.velocity).toEqual({
      x: -DEFAULT_PLAYER_CONFIG.wallJumpHorizontalSpeed,
      y: -DEFAULT_PLAYER_CONFIG.jumpSpeed,
    });
  });

  it("uses a buffered jump when a wall comes into range", () => {
    const buffered = step(
      createPlayerState({ x: 0, y: 0 }),
      0.02,
      JUMP,
      [],
    );
    const nearWall: PlayerState = {
      ...buffered,
      bounds: { ...buffered.bounds, x: 0 },
    };
    const jumped = step(nearWall, 0.02, NO_INPUT, [RIGHT_WALL]);

    expect(jumped.velocity.y).toBe(-DEFAULT_PLAYER_CONFIG.jumpSpeed);
    expect(jumped.jumpBufferTimeRemaining).toBe(0);
  });

  it("gives a grounded or coyote jump priority", () => {
    const groundedJump = step(
      groundedState(),
      FRAME,
      JUMP,
      [FLOOR, RIGHT_WALL],
    );
    const coyoteJump = step(
      {
        ...createPlayerState({ x: 0, y: 0 }),
        coyoteTimeRemaining: 0.05,
      },
      FRAME,
      JUMP,
      [RIGHT_WALL],
    );

    expect(groundedJump.velocity.x).toBe(0);
    expect(coyoteJump.velocity.x).toBe(0);
    expect(groundedJump.velocity.y).toBe(-DEFAULT_PLAYER_CONFIG.jumpSpeed);
    expect(coyoteJump.velocity.y).toBe(-DEFAULT_PLAYER_CONFIG.jumpSpeed);
  });

  it("force-locks non-neutral wall jumps away from the wall", () => {
    const jumped = step(
      createPlayerState({ x: 0, y: 0 }),
      FRAME,
      RIGHT_JUMP,
      [RIGHT_WALL],
    );
    const locked = step(
      jumped,
      0.05,
      MOVE_RIGHT,
      [],
    );

    expect(jumped.forcedMoveX).toBe(-1);
    expect(jumped.forcedMoveTimeRemaining).toBe(0.16);
    expect(locked.velocity.x).toBe(
      -DEFAULT_PLAYER_CONFIG.wallJumpHorizontalSpeed,
    );
  });

  it("does not force-lock a neutral wall jump", () => {
    const jumped = step(
      createPlayerState({ x: 0, y: 0 }),
      FRAME,
      JUMP,
      [RIGHT_WALL],
    );
    const steered = step(
      jumped,
      0.05,
      MOVE_RIGHT,
      [],
    );

    expect(jumped.forcedMoveX).toBe(0);
    expect(jumped.forcedMoveTimeRemaining).toBe(0);
    expect(steered.velocity.x).toBe(DEFAULT_PLAYER_CONFIG.runSpeed);
  });

  it("snaps an air wall-jump to the wall and defers the push-off by one frame", () => {
    const wall: Solid = { ...RIGHT_WALL, x: PLAYER_WIDTH + 2 };
    const start = createPlayerState({ x: 0, y: 0 });
    const jumped = updatePlayer(start, FRAME, JUMP, [wall]);

    // Snapped to touching (wall.x - width), inertia preserved via velocity.
    expect(jumped.state.bounds.x).toBe(wall.x - PLAYER_WIDTH);
    expect(jumped.state.velocity.x).toBe(
      -DEFAULT_PLAYER_CONFIG.wallJumpHorizontalSpeed,
    );
    expect(jumped.state.velocity.y).toBe(-DEFAULT_PLAYER_CONFIG.jumpSpeed);
    expect(jumped.state.bounds.y).toBeLessThan(0);
    expect(jumped.wallJumpContact).toEqual({
      x: wall.x - PLAYER_WIDTH,
      y: 0,
      width: PLAYER_WIDTH,
      height: PLAYER_HEIGHT,
    });

    // Horizontal push-off applies on the next frame.
    const leaving = step(jumped.state, FRAME, NO_INPUT, [wall]);
    expect(leaving.bounds.x).toBeLessThan(jumped.state.bounds.x);
    expect(leaving.velocity.x).toBeLessThan(0);
  });

  it("moves away immediately when already touching the wall", () => {
    const jumped = updatePlayer(
      createPlayerState({ x: 0, y: 0 }),
      FRAME,
      JUMP,
      [RIGHT_WALL],
    );

    expect(jumped.state.bounds.x).toBeLessThan(0);
    expect(jumped.state.velocity.x).toBe(
      -DEFAULT_PLAYER_CONFIG.wallJumpHorizontalSpeed,
    );
    expect(jumped.wallJumpContact).toEqual({
      x: 0,
      y: 0,
      width: PLAYER_WIDTH,
      height: PLAYER_HEIGHT,
    });
  });

  it("snaps a climb-jump from a gap to the wall", () => {
    const wall: Solid = { ...RIGHT_WALL, x: PLAYER_WIDTH + 2 };
    const start: PlayerState = {
      ...createPlayerState({ x: 0, y: 0 }),
      facing: 1,
    };
    const jumped = updatePlayer(
      start,
      FRAME,
      { ...JUMP, climbHeld: true },
      [wall],
    );

    expect(jumped.events).toContain("climbJump");
    expect(jumped.state.bounds.x).toBe(wall.x - PLAYER_WIDTH);
    expect(jumped.state.velocity.x).toBe(0);
    expect(jumped.wallJumpContact?.x).toBe(wall.x - PLAYER_WIDTH);
  });

  it("omits wall-jump contact for grounded and coyote jumps", () => {
    const grounded = updatePlayer(groundedState(), FRAME, JUMP, [FLOOR]);
    expect(grounded.wallJumpContact).toBeUndefined();

    const coyote: PlayerState = {
      ...createPlayerState({ x: 0, y: 0 }),
      coyoteTimeRemaining: 0.05,
    };
    const jumped = updatePlayer(coyote, FRAME, JUMP, [RIGHT_WALL]);
    expect(jumped.events).toContain("jump");
    expect(jumped.wallJumpContact).toBeUndefined();
  });
});

describe("snapBoundsToWall", () => {
  it("snaps to the closest wall on the jumped side", () => {
    const near: Solid = { ...RIGHT_WALL, x: PLAYER_WIDTH + 2 };
    const far: Solid = { ...RIGHT_WALL, x: PLAYER_WIDTH + 1 };
    const bounds = createPlayerState({ x: 0, y: 0 }).bounds;

    expect(
      snapBoundsToWall(
        bounds,
        1,
        DEFAULT_PLAYER_CONFIG.wallJumpCheckDistance,
        [near, far],
      ).x,
    ).toBe(1);
  });

  it("returns a copy when no wall is in probe range", () => {
    const bounds = createPlayerState({ x: 0, y: 0 }).bounds;
    const snapped = snapBoundsToWall(
      bounds,
      1,
      DEFAULT_PLAYER_CONFIG.wallJumpCheckDistance,
      [],
    );

    expect(snapped).toEqual(bounds);
    expect(snapped).not.toBe(bounds);
  });
});

describe("updatePlayer", () => {
  it("applies horizontal movement and gravity", () => {
    const player = createPlayerState({ x: 0, y: 0 });
    const next = step(
      player,
      0.1,
      MOVE_RIGHT,
      [],
    );

    expect(next.bounds).toMatchObject({ x: 13.5, y: 6 });
    expect(next.velocity).toEqual({
      x: DEFAULT_PLAYER_CONFIG.runSpeed,
      y: 60,
    });
  });

  it("decelerates horizontal momentum after input is released in air", () => {
    const airborne: PlayerState = {
      ...createPlayerState({ x: 0, y: 0 }),
      velocity: { x: 100, y: 0 },
    };
    const slowing = step(airborne, 0.1, NO_INPUT, []);
    const stopped = step(slowing, 0.1, NO_INPUT, []);

    expect(slowing.velocity.x).toBe(
      100 - DEFAULT_PLAYER_CONFIG.airFriction * 0.1,
    );
    expect(stopped.velocity.x).toBe(0);
  });

  it("preserves initial horizontal momentum when jumping without input", () => {
    const running: PlayerState = {
      ...groundedState(),
      velocity: { x: 100, y: 0 },
    };
    const jumped = step(running, FRAME, JUMP, [FLOOR]);

    expect(jumped.grounded).toBe(false);
    expect(jumped.velocity.x).toBe(
      100 - DEFAULT_PLAYER_CONFIG.airFriction * FRAME,
    );
    expect(jumped.velocity.x).toBeGreaterThan(0);
  });

  it("lands on solids and becomes grounded", () => {
    const next = step(
      createPlayerState({ x: 0, y: 0 }),
      1 / 60,
      NO_INPUT,
      [FLOOR],
    );

    expect(next.bounds.y).toBe(0);
    expect(next.velocity.y).toBe(0);
    expect(next.grounded).toBe(true);
  });

  it("jumps while grounded", () => {
    const next = step(
      groundedState(),
      1 / 60,
      JUMP,
      [FLOOR],
    );

    expect(next.bounds.y).toBeLessThan(0);
    expect(next.velocity.y).toBe(-DEFAULT_PLAYER_CONFIG.jumpSpeed);
    expect(next.grounded).toBe(false);
  });

  it("allows a jump during coyote time", () => {
    const afterLeavingLedge = step(
      groundedState(),
      1 / 60,
      NO_INPUT,
      [],
    );
    const next = step(
      afterLeavingLedge,
      0.05,
      JUMP,
      [],
    );

    expect(afterLeavingLedge.grounded).toBe(false);
    expect(next.velocity.y).toBe(-DEFAULT_PLAYER_CONFIG.jumpSpeed);
  });

  it("rejects a coyote jump after the grace period expires", () => {
    const afterLeavingLedge = step(
      groundedState(),
      1 / 60,
      NO_INPUT,
      [],
    );
    const afterGracePeriod = step(
      afterLeavingLedge,
      DEFAULT_PLAYER_CONFIG.coyoteTime,
      NO_INPUT,
      [],
    );
    const next = step(
      afterGracePeriod,
      1 / 60,
      JUMP,
      [],
    );

    expect(next.velocity.y).toBeGreaterThan(0);
  });

  it("buffers a jump shortly before landing", () => {
    const falling: PlayerState = {
      ...createPlayerState({ x: 0, y: -0.1 }),
      velocity: { x: 0, y: 0 },
    };
    const buffered = step(
      falling,
      0.01,
      JUMP,
      [FLOOR],
    );
    const next = step(buffered, 0.01, NO_INPUT, [FLOOR]);

    expect(buffered.grounded).toBe(false);
    expect(next.bounds.y).toBe(0);
    expect(next.velocity.y).toBe(-DEFAULT_PLAYER_CONFIG.jumpSpeed);
    expect(next.grounded).toBe(false);
  });

  it("stops horizontal velocity at walls", () => {
    const wall: Solid = { x: 20, y: -20, width: 10, height: 100 };
    const next = step(
      createPlayerState({ x: 0, y: 0 }),
      0.1,
      MOVE_RIGHT,
      [wall],
    );

    expect(next.bounds.x).toBe(20 - PLAYER_WIDTH);
    expect(next.velocity.x).toBe(0);
  });

  it("rejects invalid timesteps", () => {
    expect(() =>
      step(
        createPlayerState({ x: 0, y: 0 }),
        Number.NaN,
        NO_INPUT,
        [],
      ),
    ).toThrow(RangeError);
  });
});

describe("Ice Blocks", () => {
  it("accelerates gradually instead of snapping to run speed", () => {
    const next = step(
      groundedState(),
      0.1,
      MOVE_RIGHT,
      [FLOOR],
      DEFAULT_PLAYER_CONFIG,
      [FLOOR],
    );

    expect(next.velocity.x).toBe(DEFAULT_PLAYER_CONFIG.iceAcceleration * 0.1);
    expect(next.velocity.x).toBeLessThan(DEFAULT_PLAYER_CONFIG.runSpeed);
  });

  it("preserves momentum with low friction after input is released", () => {
    const sliding: PlayerState = {
      ...groundedState(),
      velocity: { x: 100, y: 0 },
    };
    const next = step(
      sliding,
      0.1,
      NO_INPUT,
      [FLOOR],
      DEFAULT_PLAYER_CONFIG,
      [FLOOR],
    );

    expect(next.velocity.x).toBe(
      100 - DEFAULT_PLAYER_CONFIG.iceFriction * 0.1,
    );
  });

  it("glides without run footsteps after horizontal input is released", () => {
    const running: PlayerState = {
      ...groundedState(),
      velocity: { x: 100, y: 0 },
    };
    const started = updatePlayer(
      running,
      FRAME,
      NO_INPUT,
      [FLOOR],
      DEFAULT_PLAYER_CONFIG,
      [FLOOR],
    );

    expect(started.events).toContain("iceGlideStart");
    expect(started.events).not.toContain("run");
    expect(started.state.iceGliding).toBe(true);

    const continuing = updatePlayer(
      started.state,
      FRAME,
      NO_INPUT,
      [FLOOR],
      DEFAULT_PLAYER_CONFIG,
      [FLOOR],
    );
    expect(continuing.events).not.toContain("iceGlideStart");

    const resumedRunning = updatePlayer(
      continuing.state,
      FRAME,
      MOVE_RIGHT,
      [FLOOR],
      DEFAULT_PLAYER_CONFIG,
      [FLOOR],
    );
    expect(resumedRunning.events).toContain("run");
    expect(resumedRunning.events).toContain("iceGlideStop");
    expect(resumedRunning.state.iceGliding).toBe(false);
  });

  it("cannot be grabbed or used for a slowed wall slide", () => {
    const falling: PlayerState = {
      ...createPlayerState({ x: 0, y: 0 }),
      velocity: { x: 0, y: 50 },
    };
    const next = step(
      falling,
      FRAME,
      CLING_RIGHT,
      [RIGHT_WALL],
      DEFAULT_PLAYER_CONFIG,
      [RIGHT_WALL],
    );

    expect(next.climbDirection).toBe(0);
    expect(next.wallSlideDirection).toBe(0);
    expect(next.velocity.y).toBeGreaterThan(50);
  });

  it("does not consume wall-slide time while pressed into an icy wall", () => {
    const sliding: PlayerState = {
      ...createPlayerState({ x: 0, y: 0 }),
      velocity: { x: 0, y: 50 },
      wallSlideDirection: 1,
      wallSlideTimeRemaining: 0.75,
    };
    const next = step(
      sliding,
      FRAME,
      MOVE_RIGHT,
      [RIGHT_WALL],
      DEFAULT_PLAYER_CONFIG,
      [RIGHT_WALL],
    );

    expect(next.wallSlideDirection).toBe(0);
    expect(next.wallSlideTimeRemaining).toBe(0.75);
  });

  it("still allows a wall jump from an icy wall", () => {
    const next = step(
      createPlayerState({ x: 0, y: 0 }),
      FRAME,
      RIGHT_JUMP,
      [RIGHT_WALL],
      DEFAULT_PLAYER_CONFIG,
      [RIGHT_WALL],
    );

    expect(next.velocity.x).toBe(-DEFAULT_PLAYER_CONFIG.wallJumpHorizontalSpeed);
    expect(next.velocity.y).toBe(-DEFAULT_PLAYER_CONFIG.jumpSpeed);
  });

  it("uses a wall jump instead of a climb-jump when climb is held on ice", () => {
    const next = step(
      createPlayerState({ x: 0, y: 0 }),
      FRAME,
      CLING_RIGHT_JUMP,
      [RIGHT_WALL],
      DEFAULT_PLAYER_CONFIG,
      [RIGHT_WALL],
    );

    expect(next.velocity.x).toBe(-DEFAULT_PLAYER_CONFIG.wallJumpHorizontalSpeed);
    expect(next.climbDirection).toBe(0);
    expect(next.stamina).toBe(DEFAULT_PLAYER_CONFIG.maximumStamina);
  });

  it("applies ice acceleration on the landing frame", () => {
    const falling: PlayerState = {
      ...createPlayerState({ x: 0, y: -0.1 }),
      velocity: { x: 0, y: 20 },
    };
    const next = step(
      falling,
      0.01,
      MOVE_RIGHT,
      [FLOOR],
      DEFAULT_PLAYER_CONFIG,
      [FLOOR],
    );

    expect(next.grounded).toBe(true);
    expect(next.velocity.x).toBe(DEFAULT_PLAYER_CONFIG.iceAcceleration * 0.01);
  });

  it("carries ice glide momentum off a ledge instead of stopping", () => {
    // Platform ends at x=40. Player width is 14, so ≤1px support starts at x≥39.
    const iceLedge: Solid = { x: 0, y: PLAYER_HEIGHT, width: 40, height: 16 };
    let state: PlayerState = {
      ...createPlayerState({ x: 28, y: 0 }),
      grounded: true,
      velocity: { x: 100, y: 0 },
    };

    for (let i = 0; i < 60; i++) {
      state = step(
        state,
        FRAME,
        NO_INPUT,
        [iceLedge],
        DEFAULT_PLAYER_CONFIG,
        [iceLedge],
      );
    }

    expect(state.grounded).toBe(false);
    expect(state.bounds.x + state.bounds.width).toBeGreaterThan(40);
    expect(state.bounds.y).toBeGreaterThan(0);
  });
});

describe("player events", () => {
  it("emits dash when a dash begins", () => {
    const { events } = updatePlayer(
      createPlayerState({ x: 0, y: 0 }),
      FRAME,
      DASH,
      [],
    );
    expect(events).toEqual(["dash"]);
  });

  it("emits jump from grounded coyote", () => {
    const { events } = updatePlayer(groundedState(), FRAME, JUMP, [FLOOR]);
    expect(events).toEqual(["jump"]);
  });

  it("emits land when becoming grounded", () => {
    const falling: PlayerState = {
      ...createPlayerState({ x: 0, y: 0 }),
      velocity: { x: 0, y: 80 },
      grounded: false,
    };
    const { events } = updatePlayer(falling, 0.01, NO_INPUT, [FLOOR]);
    // Below terminal fall speed, so air-wind was never started.
    expect(events).toEqual(["land"]);
  });

  it("emits climbGrab when grab begins", () => {
    const airborne = {
      ...createPlayerState({ x: 0, y: 0 }),
      grounded: false,
      velocity: { x: 0, y: 40 },
    };
    const { events } = updatePlayer(airborne, FRAME, CLING_RIGHT, [RIGHT_WALL]);
    expect(events).toContain("climbGrab");
  });

  it("emits wallJump and climbJump distinctly", () => {
    const nearWall = {
      ...createPlayerState({ x: 0, y: 0 }),
      grounded: false,
      velocity: { x: 0, y: 20 },
    };
    const wallJump = updatePlayer(nearWall, FRAME, RIGHT_JUMP, [RIGHT_WALL]);
    expect(wallJump.events).toEqual(["wallJump"]);

    const climbJump = updatePlayer(
      nearWall,
      FRAME,
      CLING_RIGHT_JUMP,
      [RIGHT_WALL],
    );
    expect(climbJump.events).toEqual(["climbJump"]);
  });

  it("emits jump instead of land for a buffered landing jump", () => {
    const falling: PlayerState = {
      ...createPlayerState({ x: 0, y: -0.1 }),
      velocity: { x: 0, y: 0 },
    };
    const buffered = updatePlayer(falling, 0.01, JUMP, [FLOOR]).state;
    const { events } = updatePlayer(buffered, 0.01, NO_INPUT, [FLOOR]);
    expect(events).toContain("jump");
    expect(events).not.toContain("land");
  });

  it("emits run footsteps while grounded and moving", () => {
    const first = updatePlayer(groundedState(), FRAME, MOVE_RIGHT, [FLOOR]);
    expect(first.events).toEqual(["run"]);
    expect(first.state.footstepTimeRemaining).toBe(
      DEFAULT_PLAYER_CONFIG.footstepInterval,
    );

    const midInterval = updatePlayer(
      first.state,
      DEFAULT_PLAYER_CONFIG.footstepInterval / 2,
      MOVE_RIGHT,
      [FLOOR],
    );
    expect(midInterval.events).toEqual([]);

    const nextStep = updatePlayer(
      midInterval.state,
      DEFAULT_PLAYER_CONFIG.footstepInterval / 2 + FRAME,
      MOVE_RIGHT,
      [FLOOR],
    );
    expect(nextStep.events).toEqual(["run"]);
  });

  it("emits crouch footsteps less frequently based on movement speed", () => {
    const input = { ...DOWN, moveX: 1 };
    const crouchInterval =
      (DEFAULT_PLAYER_CONFIG.footstepInterval *
        DEFAULT_PLAYER_CONFIG.runSpeed) /
      DEFAULT_PLAYER_CONFIG.crouchSpeed;
    const first = updatePlayer(crouchingState(), FRAME, input, [LONG_FLOOR]);

    expect(first.events).toEqual(["run"]);
    expect(first.state.footstepTimeRemaining).toBe(crouchInterval);

    const midInterval = updatePlayer(
      first.state,
      crouchInterval / 2,
      input,
      [LONG_FLOOR],
    );
    expect(midInterval.events).toEqual([]);

    const nextStep = updatePlayer(
      midInterval.state,
      crouchInterval / 2 + FRAME,
      input,
      [LONG_FLOOR],
    );
    expect(nextStep.events).toEqual(["run"]);
  });

  it("adjusts the remaining footstep time when ground speed changes", () => {
    const input = { ...DOWN, moveX: 1 };
    const slowed = updatePlayer(
      {
        ...crouchingState(),
        velocity: { x: DEFAULT_PLAYER_CONFIG.runSpeed, y: 0 },
        footstepTimeRemaining: DEFAULT_PLAYER_CONFIG.footstepInterval,
      },
      FRAME,
      input,
      [LONG_FLOOR],
    );
    const expectedSpeed =
      DEFAULT_PLAYER_CONFIG.runSpeed -
      DEFAULT_PLAYER_CONFIG.runReduce * FRAME;
    const adjustedInterval =
      (DEFAULT_PLAYER_CONFIG.footstepInterval *
        DEFAULT_PLAYER_CONFIG.runSpeed) /
      expectedSpeed;

    expect(slowed.events).toEqual([]);
    expect(slowed.state.footstepTimeRemaining).toBeCloseTo(
      adjustedInterval - FRAME,
    );
  });

  it("does not emit run while standing still or airborne", () => {
    const idle = updatePlayer(groundedState(), FRAME, NO_INPUT, [FLOOR]);
    expect(idle.events).toEqual([]);

    const airborne = updatePlayer(
      {
        ...createPlayerState({ x: 0, y: 0 }),
        grounded: false,
        velocity: { x: DEFAULT_PLAYER_CONFIG.runSpeed, y: 40 },
      },
      FRAME,
      MOVE_RIGHT,
      [],
    );
    expect(airborne.events).not.toContain("run");
  });

  it("emits climb footsteps while moving on a wall", () => {
    const grabbing = updatePlayer(
      createPlayerState({ x: 0, y: 0 }),
      FRAME,
      CLING_RIGHT,
      [RIGHT_WALL],
    ).state;
    const afterGrace = updatePlayer(
      grabbing,
      DEFAULT_PLAYER_CONFIG.climbNoMoveTime,
      CLIMB_RIGHT_UP,
      [RIGHT_WALL],
    );

    expect(afterGrace.events).toContain("climb");
    expect(afterGrace.state.footstepTimeRemaining).toBe(
      DEFAULT_PLAYER_CONFIG.climbFootstepInterval,
    );

    const midInterval = updatePlayer(
      afterGrace.state,
      DEFAULT_PLAYER_CONFIG.climbFootstepInterval / 2,
      CLIMB_RIGHT_UP,
      [RIGHT_WALL],
    );
    expect(midInterval.events).not.toContain("climb");

    const nextStep = updatePlayer(
      midInterval.state,
      DEFAULT_PLAYER_CONFIG.climbFootstepInterval / 2 + FRAME,
      CLIMB_RIGHT_UP,
      [RIGHT_WALL],
    );
    expect(nextStep.events).toContain("climb");
  });

  it("does not emit climb while hanging still or during grab grace", () => {
    const grabbing = updatePlayer(
      createPlayerState({ x: 0, y: 0 }),
      FRAME,
      CLING_RIGHT,
      [RIGHT_WALL],
    );
    expect(grabbing.events).not.toContain("climb");
    expect(grabbing.state.climbNoMoveTimeRemaining).toBeGreaterThan(0);

    const hanging = updatePlayer(
      {
        ...grabbing.state,
        climbNoMoveTimeRemaining: 0,
        footstepTimeRemaining: 0,
      },
      FRAME,
      CLING_RIGHT,
      [RIGHT_WALL],
    );
    expect(hanging.events).not.toContain("climb");
  });

  it("emits wallSlideStart and wallSlideStop around a slide", () => {
    const started = updatePlayer(
      createPlayerState({ x: 0, y: 0 }),
      FRAME,
      MOVE_RIGHT,
      [RIGHT_WALL],
    );
    expect(started.events).toContain("wallSlideStart");
    expect(started.state.wallSlideDirection).toBe(1);

    const continuing = updatePlayer(
      started.state,
      FRAME,
      MOVE_RIGHT,
      [RIGHT_WALL],
    );
    expect(continuing.events).not.toContain("wallSlideStart");
    expect(continuing.events).not.toContain("wallSlideStop");

    const stopped = updatePlayer(
      continuing.state,
      FRAME,
      NO_INPUT,
      [RIGHT_WALL],
    );
    expect(stopped.events).toContain("wallSlideStop");
    expect(stopped.state.wallSlideDirection).toBe(0);
  });

  it("stops the wall-slide loop when a dash interrupts", () => {
    const sliding = updatePlayer(
      createPlayerState({ x: 0, y: 0 }),
      FRAME,
      MOVE_RIGHT,
      [RIGHT_WALL],
    ).state;
    expect(sliding.wallSlideDirection).toBe(1);

    const dashed = updatePlayer(sliding, FRAME, DASH, [RIGHT_WALL]);
    expect(dashed.events).toContain("dash");
    expect(dashed.events).toContain("wallSlideStop");
    expect(dashed.state.wallSlideDirection).toBe(0);
  });

  it("emits airWindStart and airWindStop only at terminal free-fall", () => {
    const maxFall = DEFAULT_PLAYER_CONFIG.maximumFallSpeed;

    const jumped = updatePlayer(groundedState(), FRAME, JUMP, [FLOOR]);
    expect(jumped.events).not.toContain("airWindStart");
    expect(jumped.state.grounded).toBe(false);
    expect(jumped.state.velocity.y).toBeLessThan(0);

    // Slow free-fall — below terminal, no wind.
    const slowFall: PlayerState = {
      ...createPlayerState({ x: 0, y: 0 }),
      grounded: false,
      velocity: { x: 0, y: 80 },
    };
    const stillSlow = updatePlayer(slowFall, FRAME, NO_INPUT, []);
    expect(stillSlow.events).not.toContain("airWindStart");
    expect(stillSlow.state.velocity.y).toBeLessThan(maxFall);

    // Cross into terminal free-fall — start the wind.
    const approaching: PlayerState = {
      ...createPlayerState({ x: 0, y: 0 }),
      grounded: false,
      velocity: { x: 0, y: maxFall - 1 },
    };
    const terminal = updatePlayer(approaching, FRAME, NO_INPUT, []);
    expect(terminal.events).toContain("airWindStart");
    expect(terminal.state.velocity.y).toBeGreaterThanOrEqual(maxFall);

    // Leaving free-fall (dash) while at terminal — stop immediately.
    const atTerminal: PlayerState = {
      ...createPlayerState({ x: 0, y: 0 }),
      grounded: false,
      velocity: { x: 0, y: maxFall },
    };
    const dashed = updatePlayer(atTerminal, FRAME, DASH, []);
    expect(dashed.events).toContain("airWindStop");

    // Landing from terminal also stops.
    const landing: PlayerState = {
      ...createPlayerState({ x: 0, y: -0.1 }),
      grounded: false,
      velocity: { x: 0, y: maxFall },
    };
    const landed = updatePlayer(landing, 0.01, NO_INPUT, [FLOOR]);
    expect(landed.events).toContain("airWindStop");
    expect(landed.events).toContain("land");
    expect(landed.state.grounded).toBe(true);
  });
});
