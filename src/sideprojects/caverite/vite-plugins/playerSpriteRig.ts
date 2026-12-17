/**
 * Pixel-art rig used to draw the player sprite sheet at build time.
 *
 * Every joint is authored in "anchor space": the origin is the bottom-centre of
 * the player hitbox, +x is the way the character faces and +y points down.
 * Frames are only ever drawn facing right; the runtime mirrors them, which is
 * exact because the anchor sits on the frame's vertical centre line.
 *
 * Two coordinate conventions share that space:
 *   - Hip, shoulder, head and arm joints are authored as if the body were
 *     upright, and `lean` then rotates them about the hip.
 *   - Leg joints are authored where they should actually appear, so feet stay
 *     planted no matter how far the torso leans.
 *
 * The head is a separate joint. `lean` throws the torso; `faceLean` orients
 * the face on its own and, when it differs from `lean`, sits the head on the
 * neck rather than along the spine. That is how a run can stay diagonal while
 * the eyes look along the horizon — and how a climb can later look back
 * without un-leaning the body.
 *
 * Bodies are filled at hitbox size and then given a 1px silhouette outline, so
 * a pose ends up exactly 2px wider and taller than the volume it fills. Volumes
 * are chibi: a large round head sitting on a short, thick torso and stubby
 * limbs, so the 14×22 standing fill reads as two heads tall.
 */

export type Rgba = readonly [number, number, number, number];

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface PixelCanvas {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;
}

/**
 * Values are spread deliberately: hair and skin are the only bright tones, the
 * jacket sits in the mid range and legs drop towards the outline, so a 14×22
 * silhouette still separates torso from legs.
 */
export const PALETTE = {
  outline: [0x12, 0x0d, 0x1a, 0xff],
  jacket: [0x5b, 0x47, 0x88, 0xff],
  jacketLit: [0x82, 0x68, 0xbd, 0xff],
  jacketDark: [0x3b, 0x2e, 0x5c, 0xff],
  jacketBack: [0x2e, 0x24, 0x48, 0xff],
  pants: [0x3d, 0x2e, 0x5e, 0xff],
  pantsBack: [0x23, 0x1a, 0x3a, 0xff],
  boot: [0x14, 0x10, 0x1e, 0xff],
  skin: [0xf2, 0xcb, 0xa6, 0xff],
  skinShade: [0xb8, 0x82, 0x5f, 0xff],
  hairDark: [0x5f, 0x2f, 0x9e, 0xff],
  hairMid: [0x9b, 0x5f, 0xd6, 0xff],
  hairLight: [0xcf, 0xa4, 0xf7, 0xff],
  eye: [0x8f, 0xe9, 0xf2, 0xff],
  accent: [0xe8, 0x79, 0xc6, 0xff],
  trail: [0xa8, 0x55, 0xf7, 0xff],
} as const satisfies Record<string, Rgba>;

export interface Arm {
  readonly elbow: Point;
  readonly hand: Point;
}

export interface Leg {
  readonly knee: Point;
  readonly ankle: Point;
  readonly toe: Point;
}

export interface Pose {
  /** Forward tilt of the torso in radians, applied about the hip. */
  readonly lean: number;
  /**
   * Facing of the head in radians, independent of `lean`. Defaults to `lean`
   * so the face follows the torso. When set, the head sits on the neck instead
   * of continuing along the spine, so a thrown-forward chest can still look
   * along the horizon — or, later, back over the shoulder while climbing.
   * `0` looks along the horizon; `π` looks the other way while staying
   * upright.
   */
  readonly faceLean?: number;
  readonly hip: Point;
  readonly shoulder: Point;
  readonly head: Point;
  /** Direction the hair trails, in anchor space. */
  readonly hairFlow: Point;
  readonly hairLength: number;
  readonly frontArm: Arm;
  readonly backArm: Arm;
  readonly frontLeg: Leg;
  readonly backLeg: Leg;
  /** Rotation of the whole pose about `spinCenter`, used by the rolling ball. */
  readonly spin?: number;
  readonly spinCenter?: Point;
  /** Radius of a filler disc that keeps the rolling silhouette round. */
  readonly ballRadius?: number;
  /** Number of motion streaks drawn behind the body. */
  readonly streaks?: number;
  /**
   * Multiplier for the head discs. Rolling tucks the face into the ball by
   * drawing it smaller than the standing chibi head.
   */
  readonly headScale?: number;
}

export function point(x: number, y: number): Point {
  return { x, y };
}

export function createCanvas(width: number, height: number): PixelCanvas {
  return { width, height, data: new Uint8Array(width * height * 4) };
}

export function plot(
  canvas: PixelCanvas,
  x: number,
  y: number,
  color: Rgba,
): void {
  if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) {
    return;
  }
  const offset = (y * canvas.width + x) * 4;
  canvas.data[offset] = color[0];
  canvas.data[offset + 1] = color[1];
  canvas.data[offset + 2] = color[2];
  canvas.data[offset + 3] = color[3];
}

function alphaAt(canvas: PixelCanvas, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) {
    return 0;
  }
  return canvas.data[(y * canvas.width + x) * 4 + 3] ?? 0;
}

function distanceToSegment(px: number, py: number, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t =
    lengthSquared === 0
      ? 0
      : Math.min(
          1,
          Math.max(0, ((px - a.x) * dx + (py - a.y) * dy) / lengthSquared),
        );
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
}

/** Fills every pixel whose centre lies within `radius` of the segment a-b. */
export function fillCapsule(
  canvas: PixelCanvas,
  a: Point,
  b: Point,
  radius: number,
  color: Rgba,
): void {
  const minX = Math.floor(Math.min(a.x, b.x) - radius);
  const maxX = Math.ceil(Math.max(a.x, b.x) + radius);
  const minY = Math.floor(Math.min(a.y, b.y) - radius);
  const maxY = Math.ceil(Math.max(a.y, b.y) + radius);
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      if (distanceToSegment(x + 0.5, y + 0.5, a, b) <= radius) {
        plot(canvas, x, y, color);
      }
    }
  }
}

export function fillDisc(
  canvas: PixelCanvas,
  centre: Point,
  radius: number,
  color: Rgba,
): void {
  fillCapsule(canvas, centre, centre, radius, color);
}

/**
 * Capsule whose radius eases from `radiusA` to `radiusB`. Tapering is what
 * makes a waist read as narrower than a chest at this pixel budget.
 */
export function fillTaperedCapsule(
  canvas: PixelCanvas,
  a: Point,
  b: Point,
  radiusA: number,
  radiusB: number,
  color: Rgba,
): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const maxRadius = Math.max(radiusA, radiusB);
  const minX = Math.floor(Math.min(a.x, b.x) - maxRadius);
  const maxX = Math.ceil(Math.max(a.x, b.x) + maxRadius);
  const minY = Math.floor(Math.min(a.y, b.y) - maxRadius);
  const maxY = Math.ceil(Math.max(a.y, b.y) + maxRadius);
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const px = x + 0.5;
      const py = y + 0.5;
      const t =
        lengthSquared === 0
          ? 0
          : Math.min(
              1,
              Math.max(0, ((px - a.x) * dx + (py - a.y) * dy) / lengthSquared),
            );
      const distance = Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
      if (distance <= radiusA + (radiusB - radiusA) * t) {
        plot(canvas, x, y, color);
      }
    }
  }
}

/**
 * Even-odd scanline fill. Capsules always add their radius past both
 * endpoints, which makes a short torso far too tall, so body masses use
 * polygons with flat ends instead.
 */
export function fillPolygon(
  canvas: PixelCanvas,
  vertices: readonly Point[],
  color: Rgba,
): void {
  if (vertices.length < 3) {
    return;
  }
  const minY = Math.floor(Math.min(...vertices.map((vertex) => vertex.y)));
  const maxY = Math.ceil(Math.max(...vertices.map((vertex) => vertex.y)));
  for (let y = minY; y <= maxY; y += 1) {
    const scanY = y + 0.5;
    const crossings: number[] = [];
    for (let index = 0; index < vertices.length; index += 1) {
      const a = vertices[index];
      const b = vertices[(index + 1) % vertices.length];
      if (a === undefined || b === undefined) {
        continue;
      }
      if (a.y <= scanY === b.y <= scanY) {
        continue;
      }
      crossings.push(a.x + ((scanY - a.y) / (b.y - a.y)) * (b.x - a.x));
    }
    crossings.sort((left, right) => left - right);
    for (let pair = 0; pair + 1 < crossings.length; pair += 2) {
      const from = crossings[pair] ?? 0;
      const to = crossings[pair + 1] ?? 0;
      for (let x = Math.floor(from); x <= Math.ceil(to); x += 1) {
        if (x + 0.5 >= from && x + 0.5 <= to) {
          plot(canvas, x, y, color);
        }
      }
    }
  }
}

/** Draws `color` on every transparent pixel touching the current silhouette. */
export function addOutline(canvas: PixelCanvas, color: Rgba): void {
  const mask = new Uint8Array(canvas.width * canvas.height);
  for (let y = 0; y < canvas.height; y += 1) {
    for (let x = 0; x < canvas.width; x += 1) {
      mask[y * canvas.width + x] = alphaAt(canvas, x, y) > 0 ? 1 : 0;
    }
  }
  const filled = (x: number, y: number): boolean =>
    x >= 0 &&
    y >= 0 &&
    x < canvas.width &&
    y < canvas.height &&
    mask[y * canvas.width + x] === 1;

  for (let y = 0; y < canvas.height; y += 1) {
    for (let x = 0; x < canvas.width; x += 1) {
      if (filled(x, y)) {
        continue;
      }
      if (
        filled(x - 1, y) ||
        filled(x + 1, y) ||
        filled(x, y - 1) ||
        filled(x, y + 1)
      ) {
        plot(canvas, x, y, color);
      }
    }
  }
}

function add(a: Point, b: Point): Point {
  return { x: a.x + b.x, y: a.y + b.y };
}

function scale(p: Point, factor: number): Point {
  return { x: p.x * factor, y: p.y * factor };
}

export function normalize(p: Point): Point {
  const length = Math.hypot(p.x, p.y);
  return length === 0 ? { x: 1, y: 0 } : { x: p.x / length, y: p.y / length };
}

function rotate(p: Point, angle: number): Point {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos };
}

export function rotateAbout(p: Point, centre: Point, angle: number): Point {
  return add(centre, rotate({ x: p.x - centre.x, y: p.y - centre.y }, angle));
}

function lerp(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** Perpendicular to a-b pointing the same way as `forward`. */
function forwardNormal(a: Point, b: Point, forward: Point): Point {
  const direction = normalize({ x: b.x - a.x, y: b.y - a.y });
  const normal = { x: -direction.y, y: direction.x };
  const sign = normal.x * forward.x + normal.y * forward.y >= 0 ? 1 : -1;
  return scale(normal, sign);
}

interface PoseTransform {
  /** Anchor-space point authored upright: leans about the hip, then spins. */
  readonly body: (p: Point) => Point;
  /** Anchor-space point authored in place: spins only. */
  readonly world: (p: Point) => Point;
  /** Head centre after torso lean and any neck sit. */
  readonly head: Point;
  /** Across the chest, from the actual hip→shoulder spine. */
  readonly torsoForward: Point;
  /** Head facing from `faceLean` + spin. */
  readonly forward: Point;
  readonly up: Point;
}

/**
 * Torso lean carries the authored head with the shoulders. If `faceLean` is
 * set, the head then sits on the neck instead of continuing along the spine,
 * so facing can change without un-leaning the body.
 */
function posedHead(pose: Pose): Point {
  const leanedHead = rotateAbout(pose.head, pose.hip, pose.lean);
  if (pose.ballRadius !== undefined || pose.faceLean === undefined) {
    return leanedHead;
  }
  return rotateAbout(
    leanedHead,
    rotateAbout(pose.shoulder, pose.hip, pose.lean),
    -pose.lean,
  );
}

/**
 * Head basis from `faceLean` plus `spin`. Small `faceLean` tilts the head in
 * the picture plane, while angles past ±90° mirror it upright so `π` looks
 * back over the shoulder instead of hanging the face upside down. `spin`
 * still rotates the whole head, which is what the rolling ball relies on.
 */
function faceBasis(
  faceLean: number | undefined,
  lean: number,
  spin: number,
): { readonly forward: Point; readonly up: Point } {
  const raw = faceLean ?? lean;
  const normalized = Math.atan2(Math.sin(raw), Math.cos(raw));
  const lookingBack = Math.abs(normalized) > Math.PI / 2;
  const tilt = lookingBack
    ? normalized - Math.sign(normalized || 1) * Math.PI
    : normalized;
  let forward = rotate({ x: 1, y: 0 }, tilt);
  let up = rotate({ x: 0, y: -1 }, tilt);
  if (lookingBack) {
    forward = { x: -forward.x, y: forward.y };
    up = { x: -up.x, y: up.y };
  }
  return { forward: rotate(forward, spin), up: rotate(up, spin) };
}

function poseTransform(pose: Pose, anchor: Point): PoseTransform {
  const spin = pose.spin ?? 0;
  const spinCentre = pose.spinCenter ?? pose.hip;
  const face = faceBasis(pose.faceLean, pose.lean, spin);
  const world = (p: Point): Point =>
    add(anchor, rotateAbout(p, spinCentre, spin));
  const body = (p: Point): Point => world(rotateAbout(p, pose.hip, pose.lean));
  const hip = body(pose.hip);
  const shoulder = body(pose.shoulder);
  // Hint from `lean`, not `faceLean`, so looking back does not flip the jacket.
  const facingHint = rotate({ x: 1, y: 0 }, pose.lean + spin);
  return {
    world,
    body,
    head: world(posedHead(pose)),
    torsoForward: forwardNormal(hip, shoulder, facingHint),
    forward: face.forward,
    up: face.up,
  };
}

function plotAt(canvas: PixelCanvas, p: Point, color: Rgba): void {
  plot(canvas, Math.floor(p.x), Math.floor(p.y), color);
}

function drawArm(
  canvas: PixelCanvas,
  pose: Pose,
  arm: Arm,
  transform: PoseTransform,
  sleeve: Rgba,
  hand: Rgba,
): void {
  const a = transform.body(pose.shoulder);
  const b = transform.body(arm.elbow);
  const c = transform.body(arm.hand);
  fillTaperedCapsule(canvas, a, b, 2.05, 1.7, sleeve);
  fillTaperedCapsule(canvas, b, c, 1.7, 1.4, sleeve);
  fillDisc(canvas, c, 1.4, hand);
}

function drawLeg(
  canvas: PixelCanvas,
  pose: Pose,
  leg: Leg,
  transform: PoseTransform,
  pants: Rgba,
  boot: Rgba,
): void {
  const hip = transform.body(pose.hip);
  const knee = transform.world(leg.knee);
  const ankle = transform.world(leg.ankle);
  const toe = transform.world(leg.toe);
  fillTaperedCapsule(canvas, hip, knee, 2.45, 2.0, pants);
  fillTaperedCapsule(canvas, knee, ankle, 2.0, 1.65, pants);
  fillCapsule(canvas, ankle, toe, 1.7, boot);
}

function drawHairStrands(
  canvas: PixelCanvas,
  pose: Pose,
  transform: PoseTransform,
): void {
  const head = transform.head;
  const spin = pose.spin ?? 0;
  const flow = rotate(normalize(pose.hairFlow), spin);
  const s = pose.headScale ?? 1;
  const root = add(head, scale(transform.forward, -2.2 * s));
  for (let strand = 0; strand < 3; strand += 1) {
    const direction = rotate(flow, (strand - 1) * 0.42);
    const length = pose.hairLength * (strand === 1 ? 1 : 0.72);
    const tip = add(root, scale(direction, length));
    const mid = add(root, scale(direction, length * 0.5));
    fillCapsule(canvas, root, mid, 1.9 * s, PALETTE.hairMid);
    fillCapsule(canvas, mid, tip, 1.2 * s, PALETTE.hairDark);
  }
}

/**
 * Hair is a cap on the top and back; the face is a large disc that sits
 * forward and down so the chibi head reads as mostly skin. Offsets scale with
 * `headScale` so the rolling ball can tuck a smaller face.
 */
function drawHead(
  canvas: PixelCanvas,
  pose: Pose,
  transform: PoseTransform,
): void {
  const head = transform.head;
  const { forward, up } = transform;
  const s = pose.headScale ?? 1;
  const at = (alongForward: number, alongUp: number): Point =>
    add(
      add(head, scale(forward, alongForward * s)),
      scale(up, alongUp * s),
    );

  fillDisc(canvas, at(-2.0, 1.8), 4.4, PALETTE.hairMid);
  fillDisc(canvas, at(-3.6, 0.2), 3.2, PALETTE.hairDark);
  fillDisc(canvas, at(1.1, -0.9), 4.5, PALETTE.skin);
  fillCapsule(canvas, at(-2.8, 3.8), at(1.6, 3.4), 1.8, PALETTE.hairMid);
  fillCapsule(canvas, at(-2.0, 4.6), at(0.8, 4.2), 0.9, PALETTE.hairLight);
  // Short fringe on the brow only, so the cheeks and eye stay visible.
  fillCapsule(canvas, at(0.2, 2.8), at(2.4, 2.2), 1.0, PALETTE.hairMid);
  if (pose.ballRadius === undefined) {
    // A back spike gives the silhouette character, but it would break the
    // circle the rolling pose relies on.
    fillCapsule(canvas, at(-3.4, 3.6), at(-5.8, 4.2), 1.0, PALETTE.hairMid);
  }
  plotAt(canvas, at(3.4, -2.4), PALETTE.skinShade);
  plotAt(canvas, at(3.0, -0.6), PALETTE.eye);
  plotAt(canvas, at(2.0, -0.6), PALETTE.eye);
  plotAt(canvas, at(3.0, -1.6), PALETTE.eye);
  plotAt(canvas, at(2.0, -1.6), PALETTE.eye);
}

function drawTorso(
  canvas: PixelCanvas,
  pose: Pose,
  transform: PoseTransform,
): void {
  const hip = transform.body(pose.hip);
  const shoulder = transform.body(pose.shoulder);
  const normal = forwardNormal(hip, shoulder, transform.torsoForward);
  const WAIST_HALF = 3.2;
  const CHEST_HALF = 4.1;
  fillPolygon(
    canvas,
    [
      add(hip, scale(normal, WAIST_HALF)),
      add(shoulder, scale(normal, CHEST_HALF)),
      add(shoulder, scale(normal, -CHEST_HALF)),
      add(hip, scale(normal, -WAIST_HALF)),
    ],
    PALETTE.jacket,
  );
  fillPolygon(
    canvas,
    [
      add(hip, scale(normal, -WAIST_HALF)),
      add(shoulder, scale(normal, -CHEST_HALF)),
      add(shoulder, scale(normal, -CHEST_HALF + 1.2)),
      add(hip, scale(normal, -WAIST_HALF + 1.2)),
    ],
    PALETTE.jacketDark,
  );
  // Collar stud, the one warm accent on an otherwise cool silhouette.
  plotAt(
    canvas,
    add(lerp(hip, shoulder, 0.82), scale(normal, 1.6)),
    PALETTE.accent,
  );
}

/** Belly drawn after the head so a thrown chest is not swallowed by the face. */
function drawBelly(
  canvas: PixelCanvas,
  pose: Pose,
  transform: PoseTransform,
): void {
  if (pose.ballRadius !== undefined) {
    return;
  }
  const hip = transform.body(pose.hip);
  const shoulder = transform.body(pose.shoulder);
  fillDisc(canvas, lerp(hip, shoulder, 0.32), 3.1, PALETTE.jacket);
}

/** Dark jacket hem that stops the torso and legs reading as one mass. */
function drawWaist(
  canvas: PixelCanvas,
  pose: Pose,
  transform: PoseTransform,
): void {
  const hip = transform.body(pose.hip);
  const shoulder = transform.body(pose.shoulder);
  const normal = forwardNormal(hip, shoulder, transform.torsoForward);
  fillCapsule(
    canvas,
    add(hip, scale(normal, 3.1)),
    add(hip, scale(normal, -3.1)),
    0.6,
    PALETTE.boot,
  );
}

function drawStreaks(
  canvas: PixelCanvas,
  pose: Pose,
  transform: PoseTransform,
): void {
  const count = pose.streaks ?? 0;
  if (count === 0) {
    return;
  }
  const flow = normalize(pose.hairFlow);
  const across = { x: -flow.y, y: flow.x };
  const origin = transform.body(pose.hip);
  for (let index = 0; index < count; index += 1) {
    const start = add(
      add(origin, scale(flow, 4 + (index % 3) * 2.5)),
      scale(across, ((index % 4) - 1.5) * 4),
    );
    fillCapsule(
      canvas,
      start,
      add(start, scale(flow, 2 + (index % 2) * 1.5)),
      0.4,
      PALETTE.trail,
    );
  }
}

/** Renders one pose into `canvas`, including its silhouette outline. */
export function renderPose(
  canvas: PixelCanvas,
  pose: Pose,
  anchor: Point,
): void {
  const transform = poseTransform(pose, anchor);

  if (pose.ballRadius !== undefined) {
    const centre = transform.world(pose.spinCenter ?? pose.hip);
    fillDisc(canvas, centre, pose.ballRadius, PALETTE.pants);
    fillDisc(
      canvas,
      add(centre, scale(transform.up, 1.4)),
      pose.ballRadius - 1.6,
      PALETTE.jacketDark,
    );
  }

  drawLeg(
    canvas,
    pose,
    pose.backLeg,
    transform,
    PALETTE.pantsBack,
    PALETTE.boot,
  );
  drawArm(
    canvas,
    pose,
    pose.backArm,
    transform,
    PALETTE.jacketBack,
    PALETTE.skinShade,
  );
  drawHairStrands(canvas, pose, transform);
  drawTorso(canvas, pose, transform);
  drawHead(canvas, pose, transform);
  drawBelly(canvas, pose, transform);
  drawLeg(canvas, pose, pose.frontLeg, transform, PALETTE.pants, PALETTE.boot);
  drawWaist(canvas, pose, transform);
  drawArm(
    canvas,
    pose,
    pose.frontArm,
    transform,
    PALETTE.jacketLit,
    PALETTE.skin,
  );

  addOutline(canvas, PALETTE.outline);
  drawStreaks(canvas, pose, transform);
}

/** Copies the opaque pixels of `source` into `target` at (x, y). */
export function blit(
  target: PixelCanvas,
  source: PixelCanvas,
  x: number,
  y: number,
): void {
  for (let row = 0; row < source.height; row += 1) {
    for (let column = 0; column < source.width; column += 1) {
      const offset = (row * source.width + column) * 4;
      if ((source.data[offset + 3] ?? 0) === 0) {
        continue;
      }
      plot(target, x + column, y + row, [
        source.data[offset] ?? 0,
        source.data[offset + 1] ?? 0,
        source.data[offset + 2] ?? 0,
        source.data[offset + 3] ?? 0,
      ]);
    }
  }
}
