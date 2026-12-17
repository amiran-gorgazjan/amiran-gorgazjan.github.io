import { describe, expect, it } from "vitest";

import { renderPlayerSpriteSheet } from "./generatePlayerSprites.ts";
import {
  FRAME_ANCHOR,
  FRAME_HEIGHT,
  FRAME_WIDTH,
  PLAYER_ANIMATIONS,
  SHEET_COLUMNS,
} from "./playerSpritePoses.ts";
import {
  PALETTE,
  createCanvas,
  renderPose,
  rotateAbout,
  type PixelCanvas,
  type Pose,
} from "./playerSpriteRig.ts";

const HITBOX_WIDTH = 14;
const STANDING_HEIGHT = 22;
const COMPACT_HEIGHT = 14;

const { canvas, rows } = renderPlayerSpriteSheet();

interface Bounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

/** Bounding box of the opaque pixels of one frame, in frame-local pixels. */
function frameBounds(row: number, column: number): Bounds | null {
  let minX = FRAME_WIDTH;
  let maxX = -1;
  let minY = FRAME_HEIGHT;
  let maxY = -1;
  for (let y = 0; y < FRAME_HEIGHT; y += 1) {
    for (let x = 0; x < FRAME_WIDTH; x += 1) {
      const sheetX = column * FRAME_WIDTH + x;
      const sheetY = row * FRAME_HEIGHT + y;
      if ((canvas.data[(sheetY * canvas.width + sheetX) * 4 + 3] ?? 0) === 0) {
        continue;
      }
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  return maxX < 0 ? null : { minX, maxX, minY, maxY };
}

function eachFrame(
  visit: (bounds: Bounds, label: string) => void,
): void {
  PLAYER_ANIMATIONS.forEach((animation, row) => {
    animation.poses.forEach((_pose, column) => {
      const bounds = frameBounds(row, column);
      expect(bounds, `${animation.key} frame ${column} is empty`).not.toBeNull();
      if (bounds !== null) {
        visit(bounds, `${animation.key} frame ${column}`);
      }
    });
  });
}

/** Hitbox edges in frame-local pixels, given the anchor is its bottom centre. */
function hitbox(height: number): Bounds {
  return {
    minX: FRAME_ANCHOR.x - HITBOX_WIDTH / 2,
    maxX: FRAME_ANCHOR.x + HITBOX_WIDTH / 2 - 1,
    minY: FRAME_ANCHOR.y - height,
    maxY: FRAME_ANCHOR.y - 1,
  };
}

/** Silhouette that sits exactly one pixel outside the given hitbox. */
function grownHitbox(height: number): Bounds {
  const box = hitbox(height);
  return {
    minX: box.minX - 1,
    maxX: box.maxX + 1,
    minY: box.minY - 1,
    maxY: box.maxY + 1,
  };
}

describe("player sprite sheet", () => {
  it("gives every animation its own row", () => {
    expect(canvas.width).toBe(FRAME_WIDTH * SHEET_COLUMNS);
    expect(canvas.height).toBe(FRAME_HEIGHT * PLAYER_ANIMATIONS.length);
    expect(rows.map((row) => row.firstFrame)).toEqual(
      PLAYER_ANIMATIONS.map((_animation, index) => index * SHEET_COLUMNS),
    );
    expect(rows.map((row) => row.frameCount)).toEqual(
      PLAYER_ANIMATIONS.map((animation) => animation.poses.length),
    );
  });

  it("keeps the original cycle time after doubling frame counts", () => {
    const seconds = (animation: (typeof PLAYER_ANIMATIONS)[number]): number =>
      animation.poses.length / animation.frameRate;
    const byKey = Object.fromEntries(
      PLAYER_ANIMATIONS.map((animation) => [animation.key, seconds(animation)]),
    );
    expect(byKey["idle"]).toBeCloseTo(4 / 6);
    expect(byKey["run"]).toBeCloseTo(6 / 14);
    expect(byKey["crouchIdle"]).toBeCloseTo(4 / 6);
    expect(byKey["crouchWalk"]).toBeCloseTo(6 / 10);
    expect(byKey["jump"]).toBeCloseTo(6 / 12);
    expect(byKey["hurt"]).toBeCloseTo(2 / 10);
    expect(byKey["climb"]).toBeCloseTo(6 / 8);
    expect(byKey["climbHang"]).toBeCloseTo(4 / 6);
    expect(byKey["roll"]).toBeCloseTo(6 / 16);
    expect(byKey["dash"]).toBeCloseTo(4 / 14);
    expect(byKey["dashUp"]).toBeCloseTo(4 / 14);
    expect(byKey["dashDiagonal"]).toBeCloseTo(4 / 14);
  });

  it("puts the anchor on the frame centre line so mirroring is exact", () => {
    expect(FRAME_ANCHOR.x * 2).toBe(FRAME_WIDTH);
  });

  it("keeps every pose clear of the frame edges", () => {
    eachFrame((bounds, label) => {
      expect(bounds.minX, `${label} touches the left edge`).toBeGreaterThan(0);
      expect(bounds.maxX, `${label} touches the right edge`).toBeLessThan(
        FRAME_WIDTH - 1,
      );
      expect(bounds.minY, `${label} touches the top edge`).toBeGreaterThan(0);
      expect(bounds.maxY, `${label} touches the bottom edge`).toBeLessThan(
        FRAME_HEIGHT - 1,
      );
    });
  });

  it("draws the idle stance exactly 2px larger than the standing hitbox", () => {
    const expected = grownHitbox(STANDING_HEIGHT);
    PLAYER_ANIMATIONS[0]?.poses.forEach((_pose, column) => {
      expect(frameBounds(0, column)).toEqual(expected);
    });
  });

  it("draws the rolling ball exactly 2px larger than the compact hitbox", () => {
    const row = PLAYER_ANIMATIONS.findIndex(
      (animation) => animation.key === "roll",
    );
    const expected = grownHitbox(COMPACT_HEIGHT);
    PLAYER_ANIMATIONS[row]?.poses.forEach((_pose, column) => {
      expect(frameBounds(row, column)).toEqual(expected);
    });
  });

  it("lays the dash out along the ground rather than upright", () => {
    const row = PLAYER_ANIMATIONS.findIndex(
      (animation) => animation.key === "dash",
    );
    PLAYER_ANIMATIONS[row]?.poses.forEach((_pose, column) => {
      const bounds = frameBounds(row, column);
      expect(bounds).not.toBeNull();
      if (bounds === null) {
        return;
      }
      const width = bounds.maxX - bounds.minX + 1;
      const height = bounds.maxY - bounds.minY + 1;
      expect(width).toBeGreaterThan(height * 1.5);
      // The dive trails well behind the hitbox it belongs to.
      expect(bounds.minX).toBeLessThan(hitbox(STANDING_HEIGHT).minX);
    });
  });

  it("stands the up dash taller than it is wide", () => {
    const row = PLAYER_ANIMATIONS.findIndex(
      (animation) => animation.key === "dashUp",
    );
    const box = hitbox(STANDING_HEIGHT);
    PLAYER_ANIMATIONS[row]?.poses.forEach((_pose, column) => {
      const bounds = frameBounds(row, column);
      expect(bounds).not.toBeNull();
      if (bounds === null) {
        return;
      }
      const width = bounds.maxX - bounds.minX + 1;
      const height = bounds.maxY - bounds.minY + 1;
      expect(height).toBeGreaterThan(width * 1.5);
      expect(bounds.minY).toBeLessThan(box.minY);
    });
  });

  it("throws the diagonal dash both forward and up", () => {
    const row = PLAYER_ANIMATIONS.findIndex(
      (animation) => animation.key === "dashDiagonal",
    );
    const box = hitbox(STANDING_HEIGHT);
    PLAYER_ANIMATIONS[row]?.poses.forEach((_pose, column) => {
      const bounds = frameBounds(row, column);
      expect(bounds).not.toBeNull();
      if (bounds === null) {
        return;
      }
      expect(bounds.maxX).toBeGreaterThan(box.maxX);
      expect(bounds.minY).toBeLessThan(box.minY);
      expect(bounds.minX).toBeLessThan(box.minX);
    });
  });

  it("draws the crouch poses shorter than the standing idle", () => {
    const idleRow = PLAYER_ANIMATIONS.findIndex(
      (animation) => animation.key === "idle",
    );
    const idleBounds = frameBounds(idleRow, 0);
    const crouchRow = PLAYER_ANIMATIONS.findIndex(
      (animation) => animation.key === "crouchIdle",
    );
    const walkRow = PLAYER_ANIMATIONS.findIndex(
      (animation) => animation.key === "crouchWalk",
    );
    expect(idleBounds).not.toBeNull();
    const idleTop = idleBounds?.minY ?? 0;
    const idleHeight = (idleBounds?.maxY ?? 0) - (idleBounds?.minY ?? 0) + 1;

    for (const row of [crouchRow, walkRow]) {
      PLAYER_ANIMATIONS[row]?.poses.forEach((_pose, column) => {
        const bounds = frameBounds(row, column);
        expect(bounds).not.toBeNull();
        if (bounds === null) {
          return;
        }
        expect(bounds.minY).toBeGreaterThan(idleTop);
        expect(bounds.maxY - bounds.minY + 1).toBeLessThan(idleHeight - 4);
        expect(bounds.maxY - bounds.minY + 1).toBeLessThanOrEqual(
          COMPACT_HEIGHT + 5,
        );
      });
    }
  });

  it("leans the run ahead of the hitbox", () => {
    const row = PLAYER_ANIMATIONS.findIndex(
      (animation) => animation.key === "run",
    );
    const box = hitbox(STANDING_HEIGHT);
    PLAYER_ANIMATIONS[row]?.poses.forEach((_pose, column) => {
      const bounds = frameBounds(row, column);
      expect(bounds?.maxX ?? 0).toBeGreaterThan(box.maxX + 1);
    });
  });

  it("pumps the running arms on an arc from behind the hip to in front of the face", () => {
    const poses = PLAYER_ANIMATIONS.find((animation) => animation.key === "run")
      ?.poses;
    const back = poses?.[0];
    const forward = poses?.[Math.floor((poses?.length ?? 0) / 2)];
    expect(back).toBeDefined();
    expect(forward).toBeDefined();
    if (back === undefined || forward === undefined) {
      return;
    }

    const leaned = (
      pose: Pose,
      joint: { readonly x: number; readonly y: number },
    ) => rotateAbout(joint, pose.hip, pose.lean);
    const satHead = (pose: Pose) => {
      const shoulder = leaned(pose, pose.shoulder);
      return rotateAbout(
        rotateAbout(pose.head, pose.hip, pose.lean),
        shoulder,
        -pose.lean,
      );
    };

    const rearHand = leaned(back, back.frontArm.hand);
    expect(rearHand.x, "rear fist is still in front of the hip").toBeLessThan(
      back.hip.x,
    );
    expect(
      rearHand.y,
      "rear fist stays at shoulder height",
    ).toBeGreaterThan(leaned(back, back.shoulder).y);

    const leadHand = leaned(forward, forward.frontArm.hand);
    expect(
      leadHand.x,
      "lead fist does not clear the face",
    ).toBeGreaterThan(satHead(forward).x + 4);
    expect(
      leadHand.y,
      "lead fist stays below the shoulder",
    ).toBeLessThan(leaned(forward, forward.shoulder).y);

    poses?.forEach((pose, column) => {
      for (const arm of [pose.frontArm, pose.backArm]) {
        expect(
          leaned(pose, arm.hand).y,
          `run frame ${column} hand windmills through the feet`,
        ).toBeLessThan(-3);
      }
    });
  });

  it("throws the running torso forward while the face stays level", () => {
    const row = PLAYER_ANIMATIONS.findIndex(
      (animation) => animation.key === "run",
    );
    PLAYER_ANIMATIONS[row]?.poses.forEach((pose, column) => {
      expect(pose.lean, `run frame ${column} torso is upright`).toBeGreaterThan(
        0.35,
      );
      expect(pose.faceLean, `run frame ${column} face follows the torso`).toBe(
        0,
      );
      expect(
        spineThrow(pose),
        `run frame ${column} chest is stacked on the hips`,
      ).toBeGreaterThan(2.5);
      const gaze = faceGaze(canvas, row, column);
      expect(gaze, `run frame ${column} has no face`).not.toBeNull();
      expect(gaze?.dy ?? 99, `run frame ${column} looks down`).toBeLessThan(0.5);
    });
  });

  it("turns the face without un-leaning the torso", () => {
    const run = PLAYER_ANIMATIONS.find((animation) => animation.key === "run")
      ?.poses[0];
    expect(run).toBeDefined();
    if (run === undefined) {
      return;
    }
    const lookingAhead = renderFrame(run);
    const lookingBack = renderFrame({ ...run, faceLean: Math.PI });
    expect(spineThrow(run)).toBeGreaterThan(2.5);
    expect(spineThrow({ ...run, faceLean: Math.PI })).toBe(spineThrow(run));
    const ahead = faceGaze(lookingAhead, 0, 0);
    const back = faceGaze(lookingBack, 0, 0);
    expect(ahead, "forward face missing").not.toBeNull();
    expect(back, "backward face missing").not.toBeNull();
    expect(ahead?.dx ?? 0).toBeGreaterThan(0.5);
    expect(back?.dx ?? 0).toBeLessThan(-0.5);
    // Looking back mirrors the head upright instead of hanging it upside down.
    expect(hairEyeDrop(lookingAhead, 0, 0) ?? 0).toBeLessThan(-1);
    expect(hairEyeDrop(lookingBack, 0, 0) ?? 0).toBeLessThan(-1);
  });

  it("keeps the face looking along the horizon while running, crouching, and dashing", () => {
    const keys = [
      "run",
      "crouchIdle",
      "crouchWalk",
      "dash",
      "dashUp",
      "dashDiagonal",
    ];
    for (const key of keys) {
      const row = PLAYER_ANIMATIONS.findIndex(
        (animation) => animation.key === key,
      );
      PLAYER_ANIMATIONS[row]?.poses.forEach((_pose, column) => {
        const gaze = faceGaze(canvas, row, column);
        expect(gaze, `${key} frame ${column} has no face`).not.toBeNull();
        if (gaze === null) {
          return;
        }
        expect(gaze.dx, `${key} frame ${column} looks backward`).toBeGreaterThan(
          0.5,
        );
        expect(gaze.dy, `${key} frame ${column} looks down`).toBeLessThan(0.5);
      });
    }
  });

  it("looks away from the wall while hanging and at it while climbing", () => {
    const hangRow = PLAYER_ANIMATIONS.findIndex(
      (animation) => animation.key === "climbHang",
    );
    PLAYER_ANIMATIONS[hangRow]?.poses.forEach((_pose, column) => {
      const gaze = faceGaze(canvas, hangRow, column);
      expect(gaze, `climbHang frame ${column} has no face`).not.toBeNull();
      expect(
        gaze?.dx ?? 0,
        `climbHang frame ${column} looks at the wall`,
      ).toBeLessThan(-0.5);
      expect(
        hairEyeDrop(canvas, hangRow, column) ?? 0,
        `climbHang frame ${column} head is upside down`,
      ).toBeLessThan(-1);
    });
    const climbRow = PLAYER_ANIMATIONS.findIndex(
      (animation) => animation.key === "climb",
    );
    PLAYER_ANIMATIONS[climbRow]?.poses.forEach((_pose, column) => {
      const gaze = faceGaze(canvas, climbRow, column);
      expect(gaze, `climb frame ${column} has no face`).not.toBeNull();
      expect(
        gaze?.dx ?? 0,
        `climb frame ${column} looks away from the wall`,
      ).toBeGreaterThan(0.5);
    });
  });

  it("keeps the hanging grip and feet planted while the torso breathes", () => {
    const poses = PLAYER_ANIMATIONS.find(
      (animation) => animation.key === "climbHang",
    )?.poses;
    expect(poses?.length).toBeGreaterThan(1);
    if (poses === undefined || poses.length < 2) {
      return;
    }
    const first = poses[0]!;
    for (const pose of poses.slice(1)) {
      expect(pose.backArm.hand).toEqual(first.backArm.hand);
      expect(pose.frontLeg.ankle).toEqual(first.frontLeg.ankle);
      expect(pose.frontLeg.toe).toEqual(first.frontLeg.toe);
      expect(pose.backLeg.ankle).toEqual(first.backLeg.ankle);
      expect(pose.backLeg.toe).toEqual(first.backLeg.toe);
    }
    const hips = poses.map((pose) => pose.hip.y);
    expect(Math.max(...hips) - Math.min(...hips)).toBeGreaterThan(0);
    for (const pose of poses) {
      expect(
        pose.frontArm.hand.x,
        "free hand stays off the wall",
      ).toBeLessThan(pose.backArm.hand.x - 2);
      expect(
        pose.frontArm.hand.x,
        "free hand hangs beside the torso",
      ).toBeLessThan(pose.shoulder.x);
      expect(
        pose.frontArm.hand.x,
        "free hand does not stretch away from the body",
      ).toBeGreaterThan(pose.shoulder.x - 5);
      expect(
        pose.frontArm.hand.y,
        "free hand hangs below the shoulder",
      ).toBeGreaterThan(pose.shoulder.y + 3);
      expect(
        pose.frontArm.elbow.x,
        "free elbow hangs beside the torso",
      ).toBeLessThan(pose.shoulder.x);
    }
  });
});

function renderFrame(pose: Pose): PixelCanvas {
  const frame = createCanvas(FRAME_WIDTH, FRAME_HEIGHT);
  renderPose(frame, pose, FRAME_ANCHOR);
  return frame;
}

function colorAt(
  source: PixelCanvas,
  row: number,
  column: number,
  x: number,
  y: number,
): readonly [number, number, number, number] {
  const offset =
    ((row * FRAME_HEIGHT + y) * source.width + (column * FRAME_WIDTH + x)) * 4;
  return [
    source.data[offset] ?? 0,
    source.data[offset + 1] ?? 0,
    source.data[offset + 2] ?? 0,
    source.data[offset + 3] ?? 0,
  ];
}

function matches(
  color: readonly [number, number, number, number],
  expected: readonly number[],
): boolean {
  return (
    color[0] === expected[0] &&
    color[1] === expected[1] &&
    color[2] === expected[2] &&
    color[3] === 255
  );
}

function centroid(
  points: readonly { readonly x: number; readonly y: number }[],
): { readonly x: number; readonly y: number } | null {
  if (points.length === 0) {
    return null;
  }
  return {
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
  };
}

/** How far the leaned chest sits ahead of the hip. */
function spineThrow(pose: Pose): number {
  return rotateAbout(pose.shoulder, pose.hip, pose.lean).x - pose.hip.x;
}

/**
 * Eye centroid relative to nearby skin; +x faces right, +y looks down.
 * Nearby-only so hands and the neck do not pull the face centroid.
 */
function faceGaze(
  source: PixelCanvas,
  row: number,
  column: number,
): { readonly dx: number; readonly dy: number } | null {
  const eyes: { x: number; y: number }[] = [];
  const skin: { x: number; y: number }[] = [];
  for (let y = 0; y < FRAME_HEIGHT; y += 1) {
    for (let x = 0; x < FRAME_WIDTH; x += 1) {
      const color = colorAt(source, row, column, x, y);
      if (matches(color, PALETTE.eye)) {
        eyes.push({ x, y });
      }
      if (matches(color, PALETTE.skin)) {
        skin.push({ x, y });
      }
    }
  }
  const eye = centroid(eyes);
  if (eye === null) {
    return null;
  }
  const face = centroid(
    skin.filter(
      (point) => Math.hypot(point.x - eye.x, point.y - eye.y) <= 7,
    ),
  );
  if (face === null) {
    return null;
  }
  return { dx: eye.x - face.x, dy: eye.y - face.y };
}

/**
 * Hair centroid relative to the eyes; negative means the cap sits above the
 * face (upright), positive means it hangs below it (upside down).
 */
function hairEyeDrop(
  source: PixelCanvas,
  row: number,
  column: number,
): number | null {
  const eyes: { x: number; y: number }[] = [];
  const hair: { x: number; y: number }[] = [];
  for (let y = 0; y < FRAME_HEIGHT; y += 1) {
    for (let x = 0; x < FRAME_WIDTH; x += 1) {
      const color = colorAt(source, row, column, x, y);
      if (matches(color, PALETTE.eye)) {
        eyes.push({ x, y });
      }
      if (
        matches(color, PALETTE.hairMid) ||
        matches(color, PALETTE.hairDark)
      ) {
        hair.push({ x, y });
      }
    }
  }
  const eye = centroid(eyes);
  const cap = centroid(hair);
  if (eye === null || cap === null) {
    return null;
  }
  return cap.y - eye.y;
}
