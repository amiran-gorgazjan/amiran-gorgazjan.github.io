import { describe, expect, it } from "vitest";

import {
  advancePlayerAnimationState,
  createPlayerAnimationState,
  createPlayerState,
  DEFAULT_PLAYER_CONFIG,
  PLAYER_ANIMATION_FRAMES,
  PLAYER_HURT_DURATION,
  selectPlayerAnimation,
  triggerPlayerHurt,
  type PlayerState,
} from "@/player";

const CONFIG = DEFAULT_PLAYER_CONFIG;
const IDLE_STATE: PlayerState = {
  ...createPlayerState({ x: 0, y: 0 }, CONFIG),
  grounded: true,
};

function select(
  overrides: Partial<PlayerState>,
  animation = createPlayerAnimationState(),
) {
  return selectPlayerAnimation(
    animation,
    { ...IDLE_STATE, ...overrides },
    CONFIG,
  );
}

describe("selectPlayerAnimation", () => {
  it("idles when grounded and still", () => {
    expect(select({}).key).toBe("idle");
  });

  it("runs once grounded speed passes the standing threshold", () => {
    expect(select({ velocity: { x: 4, y: 0 } }).key).toBe("idle");
    expect(select({ velocity: { x: 60, y: 0 } }).key).toBe("run");
  });

  it("scales the run cadence with ground speed", () => {
    const walk = select({ velocity: { x: CONFIG.runSpeed / 2, y: 0 } });
    const sprint = select({ velocity: { x: CONFIG.runSpeed, y: 0 } });
    expect(walk.timeScale).toBeLessThan(sprint.timeScale);
    expect(sprint.timeScale).toBeCloseTo(1);
  });

  it("mirrors frames when facing left", () => {
    expect(select({ facing: 1 }).flipX).toBe(false);
    expect(select({ facing: -1 }).flipX).toBe(true);
  });

  it("prefers a dash over the crouch poses while the dash is active", () => {
    expect(
      select({ crouching: true, dashTimeRemaining: 0.1 }).key,
    ).toBe("dash");
  });

  it("prefers the rolling ball over the dash and crouch poses", () => {
    const selection = select({
      rolling: true,
      crouching: true,
      dashTimeRemaining: 0.1,
    });
    expect(selection.key).toBe("roll");
  });

  it("spins the roll in the direction of travel, not the facing", () => {
    const selection = select({
      rolling: true,
      facing: 1,
      velocity: { x: -100, y: 0 },
    });
    expect(selection.flipX).toBe(true);
  });

  it("uses the crouch idle when crouching still", () => {
    const selection = select({ crouching: true });
    expect(selection.key).toBe("crouchIdle");
    expect(selection.heldFrame).toBeNull();
  });

  it("shuffles once crouched speed passes the standing threshold", () => {
    expect(select({ crouching: true, velocity: { x: 4, y: 0 } }).key).toBe(
      "crouchIdle",
    );
    expect(select({ crouching: true, velocity: { x: 40, y: 0 } }).key).toBe(
      "crouchWalk",
    );
  });

  it("scales the crouch walk cadence with crouch speed", () => {
    const walk = select({
      crouching: true,
      velocity: { x: CONFIG.crouchSpeed / 2, y: 0 },
    });
    const shuffle = select({
      crouching: true,
      velocity: { x: CONFIG.crouchSpeed, y: 0 },
    });
    expect(walk.key).toBe("crouchWalk");
    expect(walk.timeScale).toBeLessThan(shuffle.timeScale);
    expect(shuffle.timeScale).toBeCloseTo(1);
  });

  it("faces the dash along its direction", () => {
    const selection = select({
      dashTimeRemaining: 0.1,
      dashDirection: { x: -1, y: 0 },
      facing: 1,
    });
    expect(selection.key).toBe("dash");
    expect(selection.flipX).toBe(true);
  });

  it("keeps the facing for a purely vertical dash", () => {
    const selection = select({
      dashTimeRemaining: 0.1,
      dashDirection: { x: 0, y: -1 },
      facing: -1,
    });
    expect(selection.key).toBe("dashUp");
    expect(selection.flipX).toBe(true);
    expect(selection.flipY).toBe(false);
  });

  it("reuses the up dash flipped for a downward dash", () => {
    const selection = select({
      dashTimeRemaining: 0.1,
      dashDirection: { x: 0, y: 1 },
      facing: 1,
    });
    expect(selection.key).toBe("dashUp");
    expect(selection.flipY).toBe(true);
  });

  it("uses the diagonal dash for up-right travel", () => {
    const selection = select({
      dashTimeRemaining: 0.1,
      dashDirection: { x: Math.SQRT1_2, y: -Math.SQRT1_2 },
    });
    expect(selection.key).toBe("dashDiagonal");
    expect(selection.flipX).toBe(false);
    expect(selection.flipY).toBe(false);
  });

  it("reuses the diagonal dash for the other three diagonals", () => {
    const downLeft = select({
      dashTimeRemaining: 0.1,
      dashDirection: { x: -Math.SQRT1_2, y: Math.SQRT1_2 },
    });
    expect(downLeft.key).toBe("dashDiagonal");
    expect(downLeft.flipX).toBe(true);
    expect(downLeft.flipY).toBe(true);
  });

  it("faces the wall while climbing and hanging", () => {
    const climbing = select({
      climbDirection: -1,
      facing: 1,
      grounded: false,
      velocity: { x: 0, y: -CONFIG.climbUpSpeed },
    });
    expect(climbing.key).toBe("climb");
    expect(climbing.flipX).toBe(true);
    const hanging = select({ climbDirection: -1, facing: 1, grounded: false });
    expect(hanging.key).toBe("climbHang");
    expect(hanging.flipX).toBe(true);
  });

  it("climbs while moving up or down and hangs when still", () => {
    const hanging = select({ climbDirection: 1, grounded: false });
    expect(hanging.key).toBe("climbHang");
    expect(hanging.heldFrame).toBeNull();
    const movingDown = select({
      climbDirection: 1,
      grounded: false,
      velocity: { x: 0, y: CONFIG.climbDownSpeed },
    });
    expect(movingDown.key).toBe("climb");
    expect(movingDown.heldFrame).toBeNull();
    const movingUp = select({
      climbDirection: 1,
      grounded: false,
      velocity: { x: 0, y: -CONFIG.climbUpSpeed },
    });
    expect(movingUp.key).toBe("climb");
    expect(movingUp.heldFrame).toBeNull();
  });

  it("hangs with the rest pose while wall sliding", () => {
    const selection = select({
      grounded: false,
      wallSlideDirection: 1,
      velocity: { x: 0, y: 40 },
    });
    expect(selection.key).toBe("climbHang");
    expect(selection.heldFrame).toBeNull();
  });

  it("walks the airborne pose from rise to terminal fall", () => {
    const airborne = { grounded: false } as const;
    const settled = { hurtTimeRemaining: 0, airTime: 1 };
    const frameFor = (speedY: number): number | null =>
      select({ ...airborne, velocity: { x: 0, y: speedY } }, settled).heldFrame;

    const last = PLAYER_ANIMATION_FRAMES.jump.frameCount - 1;
    const at = (originalIndex: number): number =>
      Math.round((originalIndex / 5) * last);
    expect(frameFor(-CONFIG.jumpSpeed)).toBe(at(1));
    expect(frameFor(-0.4 * CONFIG.jumpSpeed)).toBe(at(2));
    expect(frameFor(0)).toBe(at(3));
    expect(frameFor(0.4 * CONFIG.maximumFallSpeed)).toBe(at(4));
    expect(frameFor(CONFIG.maximumFallSpeed)).toBe(last);
  });

  it("holds the take-off frame for the first moments of a jump", () => {
    const rising = { grounded: false, velocity: { x: 0, y: -CONFIG.jumpSpeed } };
    expect(select(rising, { hurtTimeRemaining: 0, airTime: 0.01 }).heldFrame).toBe(0);
    expect(select(rising, { hurtTimeRemaining: 0, airTime: 0.2 }).heldFrame).toBe(
      Math.round((1 / 5) * (PLAYER_ANIMATION_FRAMES.jump.frameCount - 1)),
    );
  });

  it("overrides every other pose while hurt", () => {
    const hurt = triggerPlayerHurt(createPlayerAnimationState());
    expect(select({ rolling: true, dashTimeRemaining: 0.1 }, hurt).key).toBe("hurt");
  });
});

describe("advancePlayerAnimationState", () => {
  it("counts down the hurt timer and clamps it at zero", () => {
    let animation = triggerPlayerHurt(createPlayerAnimationState());
    animation = advancePlayerAnimationState(animation, IDLE_STATE, 0.1);
    expect(animation.hurtTimeRemaining).toBeCloseTo(PLAYER_HURT_DURATION - 0.1);
    animation = advancePlayerAnimationState(animation, IDLE_STATE, 10);
    expect(animation.hurtTimeRemaining).toBe(0);
  });

  it("accumulates air time and resets it on landing", () => {
    const airborne = { ...IDLE_STATE, grounded: false };
    let animation = advancePlayerAnimationState(
      createPlayerAnimationState(),
      airborne,
      0.05,
    );
    animation = advancePlayerAnimationState(animation, airborne, 0.05);
    expect(animation.airTime).toBeCloseTo(0.1);
    animation = advancePlayerAnimationState(animation, IDLE_STATE, 0.05);
    expect(animation.airTime).toBe(0);
  });
});
