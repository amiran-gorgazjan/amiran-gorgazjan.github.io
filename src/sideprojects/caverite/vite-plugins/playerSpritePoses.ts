/**
 * Pose catalogue for the generated player sprite sheet.
 *
 * See `playerSpriteRig.ts` for the coordinate conventions. The 22px standing
 * budget is split as roughly 11px of head and hair, 6px of chunky torso and
 * 5px of stubby leg, so poses are built from the hip: the shoulder sits
 * `TORSO_LENGTH` above it and the head `HEAD_RISE` above it. The rig's outline
 * pass then grows every pose by the 1px-per-side margin the design calls for,
 * which lands the idle stance on 16×24 around a 14×22 hitbox and the rolling
 * ball on 16×16 around a 14×14 one. Crouch idle and walk share that compact
 * box but stay a squat, so knees and hair are allowed to spill the way the
 * dash spills behind a standing collider.
 *
 * Dash is authored once as a near-horizontal dive and then rotated about the
 * standing hitbox centre for the up and diagonal rows. Runtime flips reuse
 * those three rows for the remaining five directions.
 */

import {
  normalize,
  point,
  rotateAbout,
  type Point,
  type Pose,
} from "./playerSpriteRig.ts";

export const FRAME_WIDTH = 40;
export const FRAME_HEIGHT = 34;
/**
 * Longest animation row. Cyclic poses are sampled at twice the authored
 * key count so the doubled frame rates keep the same cycle time.
 */
export const SHEET_COLUMNS = 12;
/** Frame pixel that lines up with the bottom-centre of the player hitbox. */
export const FRAME_ANCHOR: Point = { x: 20, y: 29 };

const IDLE_FRAMES = 8;
const CYCLE_FRAMES = 12;
const HURT_FRAMES = 4;
const DASH_FRAMES = 8;

const TORSO_LENGTH = 4.2;
const HEAD_RISE = 10.4;
/** Ankle height for a planted foot; boots reach the hitbox floor from here. */
const GROUND_Y = -1.3;
/** Standing hitbox centre in anchor space; dash rows rotate about this. */
const DASH_PIVOT = point(0, -11);

export interface PlayerAnimationSpec {
  readonly key: string;
  readonly frameRate: number;
  /** -1 loops forever, 0 plays once and holds the final frame. */
  readonly repeat: number;
  readonly poses: readonly Pose[];
}

function frames(
  count: number,
  build: (index: number, count: number) => Pose,
): Pose[] {
  return Array.from({ length: count }, (_unused, index) => build(index, count));
}

function phaseOf(index: number, count: number): number {
  return (index / count) * Math.PI * 2;
}

function shoulderOf(hip: Point, forward: number): Point {
  return point(hip.x + forward, hip.y - TORSO_LENGTH);
}

function headOf(hip: Point, forward: number): Point {
  return point(hip.x + forward, hip.y - HEAD_RISE);
}

function rotateVec(direction: Point, angle: number): Point {
  return rotateAbout(direction, point(0, 0), angle);
}

function rotatePose(pose: Pose, angle: number, centre: Point): Pose {
  const rotated = (p: Point): Point => rotateAbout(p, centre, angle);
  const rotatedArm = (arm: Pose["frontArm"]): Pose["frontArm"] => ({
    elbow: rotated(arm.elbow),
    hand: rotated(arm.hand),
  });
  const rotatedLeg = (leg: Pose["frontLeg"]): Pose["frontLeg"] => ({
    knee: rotated(leg.knee),
    ankle: rotated(leg.ankle),
    toe: rotated(leg.toe),
  });
  return {
    ...pose,
    // Joints now encode the body orientation; the face keeps its own facing.
    lean: 0,
    faceLean: pose.faceLean ?? 0,
    hip: rotated(pose.hip),
    shoulder: rotated(pose.shoulder),
    head: rotated(pose.head),
    hairFlow: normalize(rotateVec(pose.hairFlow, angle)),
    frontArm: rotatedArm(pose.frontArm),
    backArm: rotatedArm(pose.backArm),
    frontLeg: rotatedLeg(pose.frontLeg),
    backLeg: rotatedLeg(pose.backLeg),
    ...(pose.spinCenter === undefined
      ? {}
      : { spinCenter: rotated(pose.spinCenter) }),
  };
}

/** Upright rest stance with a slow breathing sink. */
function idlePose(index: number, count: number): Pose {
  const phase = phaseOf(index, count);
  const sink = 0.4 * (1 - Math.cos(phase));
  const sway = 0.3 * Math.sin(phase);
  const hip = point(0, -5.8 + sink * 0.25);
  const shoulder = shoulderOf(hip, 0.15);
  return {
    lean: 0.02,
    hip,
    shoulder,
    head: headOf(hip, 0.9),
    hairFlow: point(-0.96, -0.26 + sway * 0.3),
    hairLength: 4.6,
    frontArm: {
      elbow: point(2.6, shoulder.y + 1.9 + sink * 0.25),
      hand: point(2.8, shoulder.y + 3.6 + sink * 0.15),
    },
    backArm: {
      elbow: point(-2.3, shoulder.y + 1.9 + sink * 0.25),
      hand: point(-2.6, shoulder.y + 3.6 + sink * 0.15),
    },
    frontLeg: {
      knee: point(2.1, -3.2),
      ankle: point(2.6, GROUND_Y),
      toe: point(5.2, GROUND_Y),
    },
    backLeg: {
      knee: point(-2.1, -3.2),
      ankle: point(-2.8, GROUND_Y),
      toe: point(-0.4, GROUND_Y),
    },
  };
}

const RUN_LEAN = 0.42;
const RUN_HIP_X = 0.0;

function runLeg(phase: number, hipY: number): Pose["frontLeg"] {
  // Stance runs from foot-forward to foot-back; the swing half lifts the foot.
  const swing = Math.cos(phase);
  const lift = Math.max(0, -Math.sin(phase));
  const ankle = point(RUN_HIP_X + 2.8 * swing, GROUND_Y - 3.2 * lift);
  return {
    knee: point(
      (RUN_HIP_X + ankle.x) / 2 + 1.2 + 1.6 * lift,
      (hipY + ankle.y) / 2 + 0.2,
    ),
    ankle,
    toe: point(ankle.x + 2.1, ankle.y - 0.4 * lift),
  };
}

/**
 * Shoulder-local run-arm joints. +x faces, +y is down. Hands walk a shallow
 * curve about the shoulder: behind the hip at the back, past the waist in the
 * middle, and in front of the face at the front. Elbows are keyed separately
 * so the arm stays bent — a chord from shoulder to fist would drive the
 * sleeve through the face on the forward pump.
 */
const RUN_HAND_BACK = point(-7.2, 7.0);
const RUN_HAND_PASS = point(2.2, 4.4);
const RUN_HAND_FORWARD = point(8.0, -7.2);
const RUN_ELBOW_BACK = point(-3.8, 2.6);
const RUN_ELBOW_PASS = point(1.2, 3.8);
const RUN_ELBOW_FORWARD = point(4.8, 1.8);

function lerpNumber(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpPoint(a: Point, b: Point, t: number): Point {
  return point(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
}

function quadBezier(start: Point, control: Point, end: Point, t: number): Point {
  return lerpPoint(lerpPoint(start, control, t), lerpPoint(control, end, t), t);
}

/** Control point that puts `mid` on the quadratic at t = 0.5. */
function bezierControl(start: Point, mid: Point, end: Point): Point {
  return point(
    2 * mid.x - 0.5 * start.x - 0.5 * end.x,
    2 * mid.y - 0.5 * start.y - 0.5 * end.y,
  );
}

function alongCurve(
  origin: Point,
  back: Point,
  pass: Point,
  forward: Point,
  t: number,
): Point {
  const local = quadBezier(back, bezierControl(back, pass, forward), forward, t);
  return point(origin.x + local.x, origin.y + local.y);
}

function runArm(shoulder: Point, phase: number): Pose["frontArm"] {
  // Counter-swing against the same-side leg: -1 is the rear hip, +1 the face.
  const t = (-Math.cos(phase) + 1) / 2;
  return {
    elbow: alongCurve(
      shoulder,
      RUN_ELBOW_BACK,
      RUN_ELBOW_PASS,
      RUN_ELBOW_FORWARD,
      t,
    ),
    hand: alongCurve(
      shoulder,
      RUN_HAND_BACK,
      RUN_HAND_PASS,
      RUN_HAND_FORWARD,
      t,
    ),
  };
}

/** Hard forward lean so the silhouette reads as speed even when static. */
function runPose(index: number, count: number): Pose {
  const phase = phaseOf(index, count);
  const hip = point(RUN_HIP_X, -5.2 + 0.45 * Math.sin(phase));
  const shoulder = point(hip.x + 2.4, hip.y - 6.4);
  return {
    lean: RUN_LEAN,
    // Chest throws forward; the head sits on that neck but faces the horizon.
    faceLean: 0,
    hip,
    shoulder,
    head: point(hip.x + 5.4, hip.y - 12.6),
    hairFlow: point(-0.94, -0.34),
    hairLength: 6.8,
    frontArm: runArm(shoulder, phase),
    backArm: runArm(shoulder, phase + Math.PI),
    frontLeg: runLeg(phase, hip.y),
    backLeg: runLeg(phase + Math.PI, hip.y),
  };
}

const CROUCH_HIP_Y = -2.8;
const CROUCH_TORSO = 3.0;
const CROUCH_HEAD_RISE = 7.4;
const CROUCH_WALK_LEAN = 0.4;
const CROUCH_WALK_HIP_X = 0.2;

function crouchShoulder(hip: Point, forward: number): Point {
  return point(hip.x + forward, hip.y - CROUCH_TORSO);
}

function crouchHead(hip: Point, forward: number): Point {
  return point(hip.x + forward, hip.y - CROUCH_HEAD_RISE);
}

/** Squatting rest stance; feet stay planted while the torso breathes. */
function crouchIdlePose(index: number, count: number): Pose {
  const phase = phaseOf(index, count);
  const sink = 0.35 * (1 - Math.cos(phase));
  const sway = 0.25 * Math.sin(phase);
  const hip = point(0.2, CROUCH_HIP_Y + sink * 0.25);
  const shoulder = crouchShoulder(hip, 0.9);
  return {
    lean: 0.38,
    faceLean: 0,
    hip,
    shoulder,
    head: crouchHead(hip, 0.2),
    hairFlow: point(-0.78, -0.62 + sway * 0.2),
    hairLength: 4.0,
    frontArm: {
      elbow: point(2.6, shoulder.y + 1.5 + sink * 0.15),
      hand: point(3.8, -2.6 + sink * 0.12),
    },
    backArm: {
      elbow: point(-1.1, shoulder.y + 1.7 + sink * 0.15),
      hand: point(-2.4, -2.4 + sink * 0.12),
    },
    frontLeg: {
      knee: point(4.0, -2.4),
      ankle: point(4.2, GROUND_Y),
      toe: point(6.4, GROUND_Y),
    },
    backLeg: {
      knee: point(-2.5, -2.2),
      ankle: point(-3.4, GROUND_Y),
      toe: point(-1.2, GROUND_Y),
    },
  };
}

function crouchWalkLeg(
  phase: number,
  hipY: number,
  kneeOut: number,
): Pose["frontLeg"] {
  const swing = Math.cos(phase);
  const lift = Math.max(0, -Math.sin(phase));
  const ankle = point(CROUCH_WALK_HIP_X + 2.6 * swing, GROUND_Y - 0.9 * lift);
  return {
    knee: point(
      (CROUCH_WALK_HIP_X + ankle.x) / 2 + kneeOut,
      hipY + 1.2 + 0.3 * lift,
    ),
    ankle,
    toe: point(ankle.x + 2.0, ankle.y - 0.15 * lift),
  };
}

/** Low shuffle: the same squat as idle, with a short stride and a mild lean. */
function crouchWalkPose(index: number, count: number): Pose {
  const phase = phaseOf(index, count);
  const hip = point(CROUCH_WALK_HIP_X, CROUCH_HIP_Y + 0.28 * Math.sin(phase));
  const shoulder = crouchShoulder(hip, 0.85);
  const reach = Math.cos(phase);
  return {
    lean: CROUCH_WALK_LEAN,
    faceLean: 0,
    hip,
    shoulder,
    head: crouchHead(hip, 0.15),
    hairFlow: point(-0.88, -0.48),
    hairLength: 4.4,
    frontArm: {
      elbow: point(2.4, shoulder.y + 1.4),
      hand: point(3.6 + 0.55 * reach, -2.5),
    },
    backArm: {
      elbow: point(-0.9, shoulder.y + 1.6),
      hand: point(-2.2 - 0.4 * reach, -2.3),
    },
    frontLeg: crouchWalkLeg(phase, hip.y, 2.1),
    backLeg: crouchWalkLeg(phase + Math.PI, hip.y, -2.1),
  };
}

interface JumpSpec {
  readonly lean: number;
  readonly hipY: number;
  readonly hipX?: number;
  readonly headForward: number;
  readonly hairFlow: Point;
  readonly hairLength: number;
  /** Arm joints as offsets from the shoulder. */
  readonly frontArm: readonly [Point, Point];
  readonly backArm: readonly [Point, Point];
  readonly frontLeg: Pose["frontLeg"];
  readonly backLeg: Pose["backLeg"];
}

function fromJumpSpec(spec: JumpSpec): Pose {
  const hip = point(spec.hipX ?? 0, spec.hipY);
  const shoulder = shoulderOf(hip, 0);
  const offset = (joint: Point): Point =>
    point(shoulder.x + joint.x, shoulder.y + joint.y);
  return {
    lean: spec.lean,
    hip,
    shoulder,
    head: headOf(hip, spec.headForward),
    hairFlow: spec.hairFlow,
    hairLength: spec.hairLength,
    frontArm: { elbow: offset(spec.frontArm[0]), hand: offset(spec.frontArm[1]) },
    backArm: { elbow: offset(spec.backArm[0]), hand: offset(spec.backArm[1]) },
    frontLeg: spec.frontLeg,
    backLeg: spec.backLeg,
  };
}

/**
 * Take-off through terminal fall. The runtime picks a frame from vertical
 * velocity rather than playing this as a timed loop.
 */
const JUMP_SPECS: readonly JumpSpec[] = [
  {
    // Push-off: legs still extending, arms thrown back.
    lean: 0.2,
    hipY: -5.8,
    hipX: 0.35,
    headForward: 0.8,
    hairFlow: point(-0.5, 0.86),
    hairLength: 3.8,
    frontArm: [point(-1.6, 1.5), point(-2.6, 2.8)],
    backArm: [point(-2.1, 1.8), point(-3.1, 3.2)],
    frontLeg: { knee: point(1.6, -3.2), ankle: point(1.2, -0.6), toe: point(3.4, -0.4) },
    backLeg: { knee: point(-1.4, -3.0), ankle: point(-2.4, -0.3), toe: point(-0.4, -0.1) },
  },
  {
    // Fast rise: body stretched, arms overhead, stubby legs trailing.
    lean: 0.14,
    hipY: -8.4,
    headForward: 0.6,
    hairFlow: point(-0.42, 0.9),
    hairLength: 4.6,
    frontArm: [point(1.4, -2.0), point(1.2, -3.8)],
    backArm: [point(-1.4, -1.8), point(-2.1, -3.6)],
    frontLeg: { knee: point(0.8, -5.0), ankle: point(0.2, -1.8), toe: point(2.4, -1.5) },
    backLeg: { knee: point(-1.5, -4.8), ankle: point(-2.4, -1.5), toe: point(-0.4, -1.2) },
  },
  {
    // Rise slowing: knees start folding up.
    lean: 0.1,
    hipY: -8.8,
    headForward: 0.5,
    hairFlow: point(-0.5, 0.86),
    hairLength: 5.0,
    frontArm: [point(1.9, -2.0), point(2.4, -3.8)],
    backArm: [point(-1.7, -1.8), point(-2.4, -3.6)],
    frontLeg: { knee: point(2.2, -6.2), ankle: point(1.6, -3.0), toe: point(3.8, -2.6) },
    backLeg: { knee: point(-0.7, -6.0), ankle: point(-1.8, -3.3), toe: point(0.2, -2.9) },
  },
  {
    // Apex float: tucked knees, arms opened out.
    lean: 0.04,
    hipY: -8.6,
    headForward: 0.5,
    hairFlow: point(-0.9, 0.44),
    hairLength: 4.6,
    frontArm: [point(2.6, 1.0), point(4.6, 2.2)],
    backArm: [point(-2.4, 1.2), point(-4.3, 2.4)],
    frontLeg: { knee: point(2.9, -6.4), ankle: point(1.8, -3.4), toe: point(3.9, -3.0) },
    backLeg: { knee: point(-1.5, -6.2), ankle: point(-2.7, -3.6), toe: point(-0.7, -3.2) },
  },
  {
    // Falling: legs reach for the ground, hair lifts.
    lean: -0.08,
    hipY: -7.8,
    headForward: 0.25,
    hairFlow: point(-0.44, -0.9),
    hairLength: 5.0,
    frontArm: [point(2.2, -1.6), point(3.7, -3.2)],
    backArm: [point(-2.1, -1.5), point(-3.6, -3.0)],
    frontLeg: { knee: point(1.7, -4.6), ankle: point(2.0, -1.5), toe: point(4.2, -1.2) },
    backLeg: { knee: point(-1.5, -4.4), ankle: point(-2.0, -1.4), toe: point(0.2, -1.1) },
  },
  {
    // Terminal fall: fully extended, hair straight up.
    lean: -0.04,
    hipY: -7.2,
    headForward: 0.1,
    hairFlow: point(-0.2, -0.98),
    hairLength: 5.4,
    frontArm: [point(1.7, -2.2), point(2.6, -4.0)],
    backArm: [point(-1.9, -2.0), point(-2.9, -3.8)],
    frontLeg: { knee: point(1.4, -4.0), ankle: point(1.5, -0.8), toe: point(3.6, -0.6) },
    backLeg: { knee: point(-1.7, -4.0), ankle: point(-1.8, -0.7), toe: point(0.4, -0.5) },
  },
];

/** Knocked backwards: arched spine, hair whipped ahead of the body. */
const HURT_POSES: readonly Pose[] = [
  {
    lean: -0.46,
    faceLean: -0.62,
    hip: point(-0.7, -6.8),
    shoulder: point(0.15, -11.2),
    head: point(0.9, -15.6),
    hairFlow: point(0.86, -0.5),
    hairLength: 5.0,
    frontArm: { elbow: point(2.8, -10.2), hand: point(4.8, -9.4) },
    backArm: { elbow: point(2.2, -12.6), hand: point(4.0, -13.8) },
    frontLeg: { knee: point(2.4, -4.2), ankle: point(4.4, -2.2), toe: point(6.4, -1.4) },
    backLeg: { knee: point(-1.8, -3.8), ankle: point(-2.8, -1.2), toe: point(-0.8, -0.9) },
    streaks: 2,
  },
  {
    lean: -0.32,
    faceLean: -0.46,
    hip: point(-0.2, -7.2),
    shoulder: point(0.15, -11.6),
    head: point(0.9, -16.0),
    hairFlow: point(0.94, -0.24),
    hairLength: 4.4,
    frontArm: { elbow: point(2.4, -11.0), hand: point(4.3, -10.6) },
    backArm: { elbow: point(2.0, -13.2), hand: point(3.4, -14.4) },
    frontLeg: { knee: point(1.7, -4.6), ankle: point(3.8, -3.0), toe: point(5.8, -2.5) },
    backLeg: { knee: point(-2.2, -4.2), ankle: point(-3.2, -1.8), toe: point(-1.2, -1.4) },
    streaks: 3,
  },
];

/**
 * Wall hug seen from the side; the wall is on the +x side. Hands stay out at
 * the wall so they never merge into the oversized chibi face.
 */
function climbPose(index: number, count: number): Pose {
  const phase = phaseOf(index, count);
  const reach = Math.sin(phase);
  const hip = point(0.5, -6.6 + 0.9 * reach);
  const shoulder = shoulderOf(hip, 0.7);
  const head = headOf(hip, 0.35);
  const frontHandY = head.y - 1.6 - 1.2 * reach;
  const backHandY = head.y - 1.6 + 1.2 * reach;
  const frontLift = Math.max(0, -reach);
  const backLift = Math.max(0, reach);
  return {
    lean: 0.06,
    faceLean: 0.15,
    hip,
    shoulder,
    head,
    hairFlow: point(-0.55, 0.83),
    hairLength: 4.2,
    frontArm: {
      elbow: point(4.4, (shoulder.y + frontHandY) / 2 + 0.3),
      hand: point(6.2, frontHandY),
    },
    backArm: {
      elbow: point(2.6, (shoulder.y + backHandY) / 2 + 0.5),
      hand: point(4.8, backHandY),
    },
    frontLeg: {
      knee: point(3.0, -3.6 - 1.1 * frontLift),
      ankle: point(4.0, -1.4 - 2.4 * frontLift),
      toe: point(5.5, -1.9 - 2.4 * frontLift),
    },
    backLeg: {
      knee: point(-0.6, -3.4 - 1.1 * backLift),
      ankle: point(0.6, -1.0 - 2.4 * backLift),
      toe: point(2.2, -1.5 - 2.4 * backLift),
    },
  };
}

/**
 * Resting hang on the wall, seen from the side; the wall is on the +x side
 * like `climbPose`. The far hand grips above the head and both feet stay
 * planted while the near hand hangs down away from the wall, and
 * the face looks away from the wall (`faceLean: π`). The torso breathes like
 * `idlePose` while the planted grip and feet stay fixed in the world.
 */
function climbHangPose(index: number, count: number): Pose {
  const phase = phaseOf(index, count);
  const sink = 0.4 * (1 - Math.cos(phase));
  const sway = 0.3 * Math.sin(phase);
  const hip = point(0.2, -6.4 + sink * 0.25);
  const shoulder = shoulderOf(hip, -5);
  const head = headOf(hip, -5);
  // Far-hand grip reaches above the hair cap so the hand stays visible; the
  // arm itself passes behind the head like the far arm should.
  const gripHand = point(7.0, -20.0);
  return {
    lean: -0.04,
    faceLean: Math.PI,
    hip,
    shoulder,
    head,
    // Root sits on the wall side once the face turns, so the strands hang
    // straight down instead of sweeping across the face.
    hairFlow: point(0.35 + sway * 0.05, 0.94),
    hairLength: 4.2,
    frontArm: {
      elbow: point(shoulder.x - 3.6, shoulder.y + 4 + sink * 0.2),
      hand: point(shoulder.x - 3.2, shoulder.y + 5 + sink * 0.25),
    },
    backArm: {
      elbow: point(4.5, (shoulder.y + gripHand.y) / 2 + 0.3),
      hand: gripHand,
    },
    frontLeg: {
      knee: point(3.2, -3.2),
      ankle: point(4.0, -1.2),
      toe: point(6.0, -1.7),
    },
    backLeg: {
      knee: point(2.6, -5.0),
      ankle: point(3.6, -4.2),
      toe: point(5.6, -4.7),
    },
  };
}

const ROLL_CENTRE: Point = { x: 0, y: -7 };
/** Fills a 14px circle so the outline lands on the requested 16px diameter. */
const ROLL_RADIUS = 7;

function rollPose(index: number, count: number): Pose {
  return {
    lean: 0,
    faceLean: 1.3,
    hip: point(-2.2, -4.6),
    shoulder: point(0.1, -7.8),
    head: point(1.0, -8.2),
    // Hair sweeps inwards so the spinning silhouette stays circular.
    hairFlow: point(-0.8, 0.6),
    hairLength: 2.8,
    frontArm: { elbow: point(2.8, -6.2), hand: point(3.0, -4.4) },
    backArm: { elbow: point(2.0, -7.0), hand: point(2.2, -5.2) },
    frontLeg: { knee: point(3.5, -4.0), ankle: point(1.3, -2.1), toe: point(-0.5, -2.5) },
    backLeg: { knee: point(2.6, -5.2), ankle: point(0.4, -3.2), toe: point(-1.4, -3.4) },
    spin: phaseOf(index, count),
    spinCenter: ROLL_CENTRE,
    ballRadius: ROLL_RADIUS,
    headScale: 0.55,
  };
}

const DASH_FLUTTER = [0, 1, 0.4, -0.6] as const;
const DASH_BOB = [0, -0.35, 0.18, -0.18] as const;

/** Sample a looping key table so doubled frame counts land on in-betweens. */
function sampleLoop(
  keys: readonly number[],
  index: number,
  count: number,
): number {
  const t = (index / count) * keys.length;
  const i0 = Math.floor(t) % keys.length;
  const i1 = (i0 + 1) % keys.length;
  return lerpNumber(keys[i0] ?? 0, keys[i1] ?? 0, t - Math.floor(t));
}

/** Near-horizontal dive; the hitbox stays upright underneath it. */
function dashPose(index: number, count: number): Pose {
  const flutter = sampleLoop(DASH_FLUTTER, index, count);
  const bob = sampleLoop(DASH_BOB, index, count);
  return {
    lean: 0,
    faceLean: 0,
    hip: point(-3.0, -11.2 + bob),
    shoulder: point(2.0, -11.8 + bob),
    head: point(7.4, -12.3 + bob),
    hairFlow: normalize(point(-1, -0.06 - 0.08 * flutter)),
    hairLength: 5.6,
    frontArm: { elbow: point(-0.6, -13.4 + bob), hand: point(-3.4, -13.8 + bob) },
    backArm: { elbow: point(-0.8, -9.6 + bob), hand: point(-3.6, -9.0 + bob) },
    frontLeg: {
      knee: point(-6.4, -10.4 + bob + 0.6 * flutter),
      ankle: point(-10.0, -9.6 + bob + 1.2 * flutter),
      toe: point(-12.0, -8.6 + bob + 1.4 * flutter),
    },
    backLeg: {
      knee: point(-6.6, -12.2 + bob - 0.5 * flutter),
      ankle: point(-10.2, -12.6 + bob - 1.1 * flutter),
      toe: point(-12.2, -11.4 + bob - 1.2 * flutter),
    },
    streaks: 5,
  };
}

function translatePose(pose: Pose, by: Point): Pose {
  const moved = (p: Point): Point => point(p.x + by.x, p.y + by.y);
  const movedArm = (arm: Pose["frontArm"]): Pose["frontArm"] => ({
    elbow: moved(arm.elbow),
    hand: moved(arm.hand),
  });
  const movedLeg = (leg: Pose["frontLeg"]): Pose["frontLeg"] => ({
    knee: moved(leg.knee),
    ankle: moved(leg.ankle),
    toe: moved(leg.toe),
  });
  return {
    ...pose,
    hip: moved(pose.hip),
    shoulder: moved(pose.shoulder),
    head: moved(pose.head),
    frontArm: movedArm(pose.frontArm),
    backArm: movedArm(pose.backArm),
    frontLeg: movedLeg(pose.frontLeg),
    backLeg: movedLeg(pose.backLeg),
    ...(pose.spinCenter === undefined
      ? {}
      : { spinCenter: moved(pose.spinCenter) }),
  };
}

function orientedDashPose(index: number, count: number, angle: number): Pose {
  const rotated = rotatePose(dashPose(index, count), angle, DASH_PIVOT);
  // Push the dive further along its travel so the head leads out of the box.
  return translatePose(rotated, rotateVec(point(1.6, 0), angle));
}

function lerpArm(
  a: Pose["frontArm"],
  b: Pose["frontArm"],
  t: number,
): Pose["frontArm"] {
  return {
    elbow: lerpPoint(a.elbow, b.elbow, t),
    hand: lerpPoint(a.hand, b.hand, t),
  };
}

function lerpLeg(
  a: Pose["frontLeg"],
  b: Pose["frontLeg"],
  t: number,
): Pose["frontLeg"] {
  return {
    knee: lerpPoint(a.knee, b.knee, t),
    ankle: lerpPoint(a.ankle, b.ankle, t),
    toe: lerpPoint(a.toe, b.toe, t),
  };
}

function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const faceLean =
    a.faceLean === undefined && b.faceLean === undefined
      ? undefined
      : lerpNumber(a.faceLean ?? a.lean, b.faceLean ?? b.lean, t);
  const spin =
    a.spin === undefined && b.spin === undefined
      ? undefined
      : lerpNumber(a.spin ?? 0, b.spin ?? 0, t);
  const ballRadius =
    a.ballRadius === undefined && b.ballRadius === undefined
      ? undefined
      : lerpNumber(a.ballRadius ?? 0, b.ballRadius ?? 0, t);
  const streaks =
    a.streaks === undefined && b.streaks === undefined
      ? undefined
      : Math.round(lerpNumber(a.streaks ?? 0, b.streaks ?? 0, t));
  const headScale =
    a.headScale === undefined && b.headScale === undefined
      ? undefined
      : lerpNumber(a.headScale ?? 1, b.headScale ?? 1, t);
  const spinCenter =
    a.spinCenter === undefined && b.spinCenter === undefined
      ? undefined
      : lerpPoint(
          a.spinCenter ?? a.hip,
          b.spinCenter ?? b.hip,
          t,
        );
  return {
    lean: lerpNumber(a.lean, b.lean, t),
    ...(faceLean === undefined ? {} : { faceLean }),
    hip: lerpPoint(a.hip, b.hip, t),
    shoulder: lerpPoint(a.shoulder, b.shoulder, t),
    head: lerpPoint(a.head, b.head, t),
    hairFlow: normalize(lerpPoint(a.hairFlow, b.hairFlow, t)),
    hairLength: lerpNumber(a.hairLength, b.hairLength, t),
    frontArm: lerpArm(a.frontArm, b.frontArm, t),
    backArm: lerpArm(a.backArm, b.backArm, t),
    frontLeg: lerpLeg(a.frontLeg, b.frontLeg, t),
    backLeg: lerpLeg(a.backLeg, b.backLeg, t),
    ...(spin === undefined ? {} : { spin }),
    ...(spinCenter === undefined ? {} : { spinCenter }),
    ...(ballRadius === undefined ? {} : { ballRadius }),
    ...(streaks === undefined ? {} : { streaks }),
    ...(headScale === undefined ? {} : { headScale }),
  };
}

/** Resample a one-shot key list so doubled frame counts keep the same duration. */
function interpolatePoses(poses: readonly Pose[], count: number): Pose[] {
  if (poses.length === 0) {
    return [];
  }
  if (poses.length === 1) {
    return Array.from({ length: count }, () => poses[0]!);
  }
  const last = poses.length - 1;
  return Array.from({ length: count }, (_unused, index) => {
    const t = (index / (count - 1)) * last;
    const i0 = Math.min(Math.floor(t), last - 1);
    return lerpPose(poses[i0]!, poses[i0 + 1]!, t - i0);
  });
}

export const PLAYER_ANIMATIONS: readonly PlayerAnimationSpec[] = [
  { key: "idle", frameRate: 12, repeat: -1, poses: frames(IDLE_FRAMES, idlePose) },
  { key: "run", frameRate: 28, repeat: -1, poses: frames(CYCLE_FRAMES, runPose) },
  {
    key: "crouchIdle",
    frameRate: 12,
    repeat: -1,
    poses: frames(IDLE_FRAMES, crouchIdlePose),
  },
  {
    key: "crouchWalk",
    frameRate: 20,
    repeat: -1,
    poses: frames(CYCLE_FRAMES, crouchWalkPose),
  },
  {
    key: "jump",
    frameRate: 24,
    repeat: 0,
    poses: interpolatePoses(JUMP_SPECS.map(fromJumpSpec), CYCLE_FRAMES),
  },
  {
    key: "hurt",
    frameRate: 20,
    repeat: 0,
    poses: interpolatePoses(HURT_POSES, HURT_FRAMES),
  },
  { key: "climb", frameRate: 16, repeat: -1, poses: frames(CYCLE_FRAMES, climbPose) },
  {
    key: "climbHang",
    frameRate: 12,
    repeat: -1,
    poses: frames(IDLE_FRAMES, climbHangPose),
  },
  { key: "roll", frameRate: 32, repeat: -1, poses: frames(CYCLE_FRAMES, rollPose) },
  { key: "dash", frameRate: 28, repeat: -1, poses: frames(DASH_FRAMES, dashPose) },
  {
    key: "dashUp",
    frameRate: 28,
    repeat: -1,
    poses: frames(DASH_FRAMES, (index, count) =>
      orientedDashPose(index, count, -Math.PI / 2),
    ),
  },
  {
    key: "dashDiagonal",
    frameRate: 28,
    repeat: -1,
    poses: frames(DASH_FRAMES, (index, count) =>
      orientedDashPose(index, count, -Math.PI / 4),
    ),
  },
];
