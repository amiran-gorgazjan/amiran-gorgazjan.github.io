import { evaluateEnemyVision } from "@/game/enemyVision";
import { keyDoorSolid } from "@/game/keyDoor";
import { GAME_PLAYER_CONFIG } from "@/game/playerConfig";
import { activeCrumbleSolids } from "@/game/crumblePlatforms";
import { resolveLevelAutotiles } from "@/levels/autotileGround";
import { CRUMBLE_BLOCK_TILE_GID } from "@/levels/tiles";
import type { LevelData, Rect, Vec2 } from "@/levels";
import { PLAYER_ANIMATION_FRAMES, selectPlayerAnimation } from "@/player";
import {
  PLAYER_SPRITE_ANCHOR_X,
  PLAYER_SPRITE_ANCHOR_Y,
  PLAYER_SPRITE_FRAME_HEIGHT,
  PLAYER_SPRITE_FRAME_WIDTH,
} from "@/player/playerSprites.generated";
import type { World } from "../world";

function image(src: string) {
  const img = new Image();
  img.src = src;
  return img;
}
const tiles = image("/assets/tilesets/poc-ground.png");
const sprite = image("/assets/characters/player.png");
const door = image("/assets/objects/locked-door.svg");
const key = image("/assets/objects/golden-key.svg");
export const art = Promise.all(
  [tiles, sprite, door, key].map((img) => img.decode()),
);

const terrain = new WeakMap<LevelData, readonly number[]>();
function center(b: Rect) {
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

export function paint(
  canvas: HTMLCanvasElement,
  level: LevelData,
  route: World[],
  comparison: World[],
  frame: number,
  zoom: boolean,
) {
  const c = canvas.getContext("2d")!;
  const ratio = devicePixelRatio;
  canvas.width = canvas.clientWidth * ratio;
  canvas.height = canvas.clientHeight * ratio;
  const w = canvas.width,
    h = canvas.height;
  const current = route[frame]!;
  const points = route.map((state) => center(state.player.bounds));
  const bounds = (axis: "x" | "y", limit: number) => {
    if (!zoom) return [0, limit] as const;
    const values = points.map((p) => p[axis]);
    return [
      Math.max(0, Math.min(...values) - 85),
      Math.min(limit, Math.max(...values) + 85),
    ] as const;
  };
  const [left, right] = bounds("x", level.width);
  const [top, bottom] = bounds("y", level.height);
  const scale = Math.min(w / (right - left), h / (bottom - top));
  const u = ratio / scale;
  c.translate(
    (w - (right + left) * scale) / 2,
    (h - (bottom + top) * scale) / 2,
  );
  c.scale(scale, scale);
  c.imageSmoothingEnabled = false;
  const sky = c.createLinearGradient(0, top, 0, bottom);
  sky.addColorStop(0, "#223840");
  sky.addColorStop(1, "#122022");
  c.fillStyle = sky;
  c.fillRect(0, 0, level.width, level.height);
  c.fillStyle = "#ffffff25";
  for (let y = 0; y < level.height; y += 32)
    for (let x = 0; x < level.width; x += 32) c.fillRect(x, y, u, u);
  const t = level.tileSize;
  const { firstGid, columns } = level.tileset;
  const tile = (gid: number, x: number, y: number) => {
    const i = gid - firstGid;
    c.drawImage(
      tiles,
      (i % columns) * t,
      Math.floor(i / columns) * t,
      t,
      t,
      x,
      y,
      t,
      t,
    );
  };
  c.globalAlpha = 0.72;
  if (!terrain.has(level)) terrain.set(level, resolveLevelAutotiles(level));
  terrain.get(level)!.forEach((gid, i) => {
    if (gid && level.tileLayer.data[i] !== CRUMBLE_BLOCK_TILE_GID)
      tile(
        gid,
        (i % level.tileLayer.width) * t,
        Math.floor(i / level.tileLayer.width) * t,
      );
  });
  const loose = activeCrumbleSolids(current.crumbles);
  for (const block of loose) tile(CRUMBLE_BLOCK_TILE_GID, block.x, block.y);
  c.globalAlpha = 1;
  const box = (r: Rect, color: string) => {
    c.fillStyle = color;
    c.fillRect(r.x, r.y, r.width, r.height);
  };
  for (const pad of level.springs) box(pad, "#e8885a");
  for (const lid of level.manholeCovers) box(lid, "#acbebf");
  const doors = current.doors.flatMap((state, i) => {
    const definition = level.keyDoors[i]!;
    if (state.phase === "idle" || state.phase === "following")
      c.drawImage(
        key,
        state.keyPosition.x - 8,
        state.keyPosition.y - 8,
        16,
        16,
      );
    const r = keyDoorSolid(state, definition);
    if (!r) return [];
    c.drawImage(door, r.x, r.y, r.width, r.height);
    return [r];
  });
  const path = (points: readonly Vec2[]) => {
    c.beginPath();
    for (const p of points) c.lineTo(p.x, p.y);
  };
  for (const guard of current.enemies) {
    const vision = evaluateEnemyVision(guard, current.player.bounds, [
      ...level.solids,
      ...loose,
      ...doors,
      ...level.manholeCovers,
      ...level.leafTiles,
    ]);
    path(vision.polygon);
    c.fillStyle = vision.seesPlayer ? "#ff554c59" : "#f2ab5033";
    c.fill();
    box(guard.bounds, "#c36453");
    c.fillStyle = "#ffd9bc";
    c.fillRect(vision.eye.x - 3, vision.eye.y - 1, 6, 3);
  }
  for (const bullet of current.bullets.bullets) box(bullet.bounds, "#ffbe95");
  for (const cp of level.checkpoints) box(cp, "#74bef782");
  box(level.goal, "#74ef92ad");
  c.lineJoin = "round";
  if (comparison.length) {
    path(comparison.map((s) => center(s.player.bounds)));
    c.setLineDash([5 * u, 4 * u]);
    c.lineWidth = 2 * u;
    c.strokeStyle = "#79dafa";
    c.stroke();
    c.setLineDash([]);
  }
  path(points);
  c.strokeStyle = "#00131db0";
  c.lineWidth = 4 * u;
  c.stroke();
  c.strokeStyle = "#ffd5789c";
  c.lineWidth = 2 * u;
  c.stroke();
  path(points.slice(0, frame + 1));
  c.strokeStyle = "#ffcf62";
  c.lineWidth = 3 * u;
  c.stroke();
  for (const [i, cp] of level.checkpoints.entries()) {
    const x = cp.x + cp.width / 2,
      y = cp.y - 9 * u;
    c.beginPath();
    c.arc(x, y, 9 * u, 0, Math.PI * 2);
    c.fillStyle = "#183546";
    c.fill();
    c.font = "bold " + 11 * u + "px monospace";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "#9dddfa";
    c.fillText(String(i + 1), x, y);
  }
  const p = current.player;
  const sel = selectPlayerAnimation(
    { hurtTimeRemaining: 0, airTime: 1 },
    p,
    GAME_PLAYER_CONFIG,
  );
  const a = PLAYER_ANIMATION_FRAMES[sel.key];
  const idx =
    a.firstFrame +
    (sel.heldFrame ?? Math.floor((frame * a.frameRate) / 60) % a.frameCount);
  const sw = PLAYER_SPRITE_FRAME_WIDTH,
    sh = PLAYER_SPRITE_FRAME_HEIGHT;
  const cols = sprite.width / sw;
  const b = p.bounds;
  c.translate(b.x + b.width / 2, b.y + b.height);
  c.scale(sel.flipX ? -1 : 1, sel.flipY ? -1 : 1);
  c.drawImage(
    sprite,
    (idx % cols) * sw,
    Math.floor(idx / cols) * sh,
    sw,
    sh,
    -PLAYER_SPRITE_ANCHOR_X,
    sel.flipY ? b.height - PLAYER_SPRITE_ANCHOR_Y : -PLAYER_SPRITE_ANCHOR_Y,
    sw,
    sh,
  );
}
