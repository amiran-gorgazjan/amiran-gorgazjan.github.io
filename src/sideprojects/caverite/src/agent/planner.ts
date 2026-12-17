import type { LevelData, Rect, Vec2 } from "@/levels";
import { rectsOverlap } from "@/physics";
import type { PlayerInput, PlayerState } from "@/player";
import { Guide } from "./guide";
import { step, type World } from "./world";

interface Move {
  input: PlayerInput;
  frames: number;
}

interface Branch {
  world: World;
  parent?: Branch;
  move?: Move;
  time: number;
  rank: number;
  distance: number;
}

function moves(p: PlayerState): Move[] {
  const options: Move[] = [];
  function add(moveX: number, moveY: number, frames: number, button = "") {
    options.push({
      frames,
      input: {
        moveX,
        moveY,
        jumpPressed: button === "C",
        dashPressed: button === "X",
        climbHeld: button === "Z",
      },
    });
  }
  for (const x of [1, -1, 0]) {
    add(x, 0, 12);
    if (p.inLeaves) {
      add(x, -1, 10);
      add(x, 1, 10);
      continue;
    }
    if (
      p.grounded ||
      p.coyoteTimeRemaining > 0 ||
      p.wallSlideDirection ||
      p.climbDirection ||
      p.dashTimeRemaining > 0 ||
      Math.abs(p.velocity.x) < 1
    )
      add(x, 0, 12, "C");
    if (p.grounded || p.rolling || p.crouching) add(x, 1, 12);
    if (x && !p.grounded) add(x, -1, 15, "Z");
    if (p.dashAvailable && !p.dashTimeRemaining) {
      for (const y of [-1, 0, 1]) {
        if (x || y) add(x, y, p.grounded && x && y >= 0 ? 6 : 13, "X");
      }
    }
  }
  return options;
}

function held(input: PlayerInput): PlayerInput {
  return { ...input, jumpPressed: false, dashPressed: false };
}

function path(node: Branch): PlayerInput[] {
  const chain: Move[] = [];
  for (let n: Branch | undefined = node; n?.move; n = n.parent)
    chain.push(n.move);
  return chain
    .reverse()
    .flatMap(({ input, frames }) => [
      input,
      ...Array<PlayerInput>(frames - 1).fill(held(input)),
    ]);
}

// Quantize only for duplicate suppression, never for physics.
function signature(world: World) {
  const p = world.player;
  return [
    Math.round(p.bounds.x / 8),
    Math.round(p.bounds.y / 8),
    Math.round(p.velocity.x / 90),
    Math.round(p.velocity.y / 90),
    +p.dashAvailable,
    +p.grounded,
    +p.inLeaves,
    +p.crouching,
    p.climbDirection,
    ...world.doors.map((d) => d.phase),
    ...world.enemies.map((e) => Math.round(e.bounds.x / 32) * e.facing),
  ].join(",");
}

export function near(point: Vec2, radius = 1): Rect {
  return {
    x: point.x - radius,
    y: point.y - radius,
    width: radius * 2,
    height: radius * 2,
  };
}

export class Planner {
  private readonly guide: Guide;
  private readonly frontier: Branch[] = [];
  private readonly visited = new Set<string>();
  private best: Branch;
  private solution?: Branch;
  expanded = 0;

  constructor(
    private readonly level: LevelData,
    start: World,
    readonly target: Rect = level.goal,
  ) {
    this.guide = new Guide(level, target);
    this.best = {
      world: start,
      time: 0,
      rank: 0,
      distance: this.guide.distance(start),
    };
    if (rectsOverlap(start.player.bounds, target)) this.solution = this.best;
    else this.push(this.best);
  }

  get solved() {
    return !!this.solution;
  }
  get done() {
    return this.solved || !this.frontier.length;
  }
  inputs() {
    return path(this.solution ?? this.best);
  }
  get closest() {
    return this.best.world.player.bounds;
  }

  private push(node: Branch) {
    const heap = this.frontier;
    let i = heap.length;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (heap[parent]!.rank <= node.rank) break;
      heap[i] = heap[parent]!;
      i = parent;
    }
    heap[i] = node;
  }

  private pop() {
    const heap = this.frontier;
    const first = heap[0]!;
    const last = heap.pop()!;
    if (heap.length) {
      let i = 0;
      while (2 * i + 1 < heap.length) {
        let child = 2 * i + 1;
        if (
          child + 1 < heap.length &&
          heap[child + 1]!.rank < heap[child]!.rank
        )
          child++;
        if (heap[child]!.rank >= last.rank) break;
        heap[i] = heap[child]!;
        i = child;
      }
      heap[i] = last;
    }
    return first;
  }

  advance(budget: number) {
    while (!this.done && budget > 0) {
      const node = this.pop();
      const key = signature(node.world);
      if (this.visited.has(key)) continue;
      this.visited.add(key);
      this.expanded++;
      budget--;
      for (const move of moves(node.world.player)) {
        this.tryMove(node, move);
        if (this.solved) return;
      }
    }
  }

  private tryMove(parent: Branch, move: Move) {
    let world = parent.world;
    const hold = held(move.input);
    for (let i = 0; i < move.frames; i++) {
      const frame = step(this.level, world, i === 0 ? move.input : hold);
      world = frame.world;
      const b = world.player.bounds;
      if (
        frame.dead ||
        b.x < 0 ||
        b.x + b.width > this.level.width ||
        b.y < 0 ||
        b.y + b.height > this.level.height
      )
        return;
      if (rectsOverlap(b, this.target)) {
        this.solution = {
          world,
          parent,
          move: { ...move, frames: i + 1 },
          time: parent.time + i + 1,
          rank: 0,
          distance: 0,
        };
        return;
      }
    }
    if (this.visited.has(signature(world))) return;
    const distance = this.guide.distance(world);
    if (!Number.isFinite(distance)) return;
    const time = parent.time + move.frames;
    const rank = distance + time * 0.018;
    const node = { world, parent, move, time, distance, rank };
    if (distance < this.best.distance) this.best = node;
    this.push(node);
  }
}
