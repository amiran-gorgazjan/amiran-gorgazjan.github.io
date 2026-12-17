import type { LevelData, Rect, Vec2 } from "@/levels";
import type { World } from "./world";

// A reverse distance field supplies direction around corners. It deliberately
// ignores gravity, timed hazards and collapsible terrain. Only step() decides
// whether a move can actually be made.
export class Guide {
  private readonly width: number;
  private readonly walls: Uint8Array;
  private readonly risk = new Set<number>();
  private readonly fields = new Map<string, Float64Array>();

  constructor(
    private readonly level: LevelData,
    private readonly target: Rect,
  ) {
    this.width = level.width / level.tileSize;
    this.walls = new Uint8Array((this.width * level.height) / level.tileSize);
    for (const solid of [...level.solids, ...level.spikes])
      this.paint(this.walls, solid);
    // A low ceiling over spikes leaves little room for a recovery jump.
    // Charge for that corridor without forbidding a precise dash through it.
    for (const spike of level.spikes) {
      const cell = this.index(spike);
      if (this.walls[cell - 3 * this.width]) {
        this.risk.add(cell - this.width);
        this.risk.add(cell - 2 * this.width);
      }
    }
  }

  private paint(grid: Uint8Array, r: Rect) {
    const t = this.level.tileSize;
    for (let y = Math.floor(r.y / t); y < (r.y + r.height) / t; ++y) {
      for (let x = Math.floor(r.x / t); x < (r.x + r.width) / t; ++x)
        grid[y * this.width + x] = 1;
    }
  }

  private index(p: Vec2) {
    return (
      Math.floor(p.y / this.level.tileSize) * this.width +
      Math.floor(p.x / this.level.tileSize)
    );
  }

  private flood(walls: Uint8Array, origin: Vec2) {
    const distance = new Float64Array(walls.length).fill(Infinity);
    const queue = [this.index(origin)];
    distance[queue[0]!] = 0;
    for (let i = 0; i < queue.length; i++) {
      const cell = queue[i]!;
      for (const next of [
        cell - 1,
        cell + 1,
        cell - this.width,
        cell + this.width,
      ]) {
        if (
          walls[next] !== 0 ||
          Math.abs((next % this.width) - (cell % this.width)) > 1
        )
          continue;
        const cost = distance[cell]! + (this.risk.has(next) ? 5 : 1);
        if (distance[next]! <= cost) continue;
        distance[next] = cost;
        queue.push(next);
      }
    }
    return distance;
  }

  private field(world: World, position: Vec2) {
    const mask = world.doors
      .map((d) => (d.phase === "idle" ? "1" : "0"))
      .join("");
    const cached = this.fields.get(mask);
    if (cached) return cached;
    const walls = this.walls.slice();
    this.level.keyDoors.forEach((pair, i) => {
      if (mask[i] === "1") this.paint(walls, pair.door);
    });
    let field = this.flood(walls, {
      x: this.target.x + this.target.width / 2,
      y: this.target.y + this.target.height / 2,
    });
    if (field[this.index(position)] === Infinity && mask.includes("1")) {
      // Only seek a key when closed doors actually separate us from the target.
      const reachable = this.flood(walls, position);
      const keys = this.level.keyDoors.filter(
        (pair, i) =>
          mask[i] === "1" && Number.isFinite(reachable[this.index(pair.key)]),
      );
      keys.sort(
        (a, b) => reachable[this.index(a.key)]! - reachable[this.index(b.key)]!,
      );
      if (keys[0]) field = this.flood(walls, keys[0].key);
    }
    this.fields.set(mask, field);
    return field;
  }

  distance(world: World) {
    const b = world.player.bounds;
    const p = { x: b.x + b.width / 2, y: b.y + b.height - 7 };
    const field = this.field(world, p);
    const cell = this.index(p);
    const t = this.level.tileSize;
    const x = p.x / t - Math.floor(p.x / t) - 0.5;
    const y = p.y / t - Math.floor(p.y / t) - 0.5;
    let best = field[cell]! + Math.abs(x) + Math.abs(y);
    for (const [offset, delta] of [
      [1, x],
      [-1, -x],
      [this.width, y],
      [-this.width, -y],
    ] as const) {
      if (
        Math.abs(offset) === 1 &&
        Math.floor(cell / this.width) !==
          Math.floor((cell + offset) / this.width)
      )
        continue;
      const next = field[cell + offset];
      if (next !== undefined) best = Math.min(best, next + 1 - delta);
    }
    return (
      best + world.doors.filter((d) => d.phase === "idle").length * field.length
    );
  }
}
