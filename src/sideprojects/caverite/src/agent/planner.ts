import type { LevelData, Rect, Vec2 } from "@/levels";
import { rectsOverlap } from "@/physics";
import type { PlayerInput, PlayerState } from "@/player";
import { Movement } from "./complexity";
import { Guide } from "./guide";
import {
  actions,
  meets,
  type Action,
  type Counts,
  type Policy,
} from "./policy";
import { HZ, step, type World } from "./world";

interface Move {
  input: PlayerInput;
  frames: number;
}

interface Branch {
  world: World;
  parent?: Branch;
  move?: Move;
  time: number;
  cost: number;
  counts: Counts;
  movement: Movement | undefined;
  rank: number;
  distance: number;
}

function moves(p: PlayerState, extended: boolean): Move[] {
  const options: Move[] = [];
  function add(moveX: number, moveY: number, frames: number, button = "") {
    options.push({
      frames,
      input: {
        moveX,
        moveY,
        jumpPressed: button.includes("C"),
        dashPressed: button === "X",
        climbHeld: button.includes("Z"),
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
    if (extended) {
      // Jump while holding Down to stay compact through the launch.
      if (
        (p.grounded || p.coyoteTimeRemaining > 0) &&
        (p.rolling || (x && p.grounded))
      )
        add(x, 1, 10, "C");
      if (p.climbDirection && x === p.climbDirection) add(x, -1, 10, "CZ");
      if (p.rolling && x) add(x, 1, 4);
    }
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
  private readonly visited = new Map<string, number>();
  private readonly tracked: Action[];
  private best: Branch;
  private landing?: Branch;
  private solution?: Branch;
  expanded = 0;

  constructor(
    private readonly level: LevelData,
    start: World,
    readonly target: Rect = level.goal,
    private readonly policy: Policy = {},
  ) {
    this.tracked = Object.keys({ ...policy.min, ...policy.max }) as Action[];
    if (
      !Number.isFinite(policy.distanceWeight ?? 1) ||
      (policy.distanceWeight ?? 1) < 0
    )
      throw RangeError("Invalid distance weight");
    for (const value of Object.values(policy.weights ?? {}))
      if (!Number.isFinite(value) || value < 0)
        throw RangeError("Invalid action cost");
    for (const limits of [policy.min, policy.max])
      for (const value of Object.values(limits ?? {}))
        if (!Number.isInteger(value) || value < 0)
          throw RangeError("Invalid action budget");
    for (const [name, value] of Object.entries(policy.complexity ?? {}))
      if (
        !Number.isFinite(value) ||
        value < 0 ||
        (name !== "weight" && !Number.isInteger(value))
      )
        throw RangeError("Invalid complexity limit");
    this.guide = new Guide(level, target);
    this.best = {
      world: start,
      time: 0,
      counts: {},
      movement: policy.complexity ? new Movement() : undefined,
      cost: 0,
      rank: 0,
      distance: this.guide.distance(start),
    };
    if (
      rectsOverlap(start.player.bounds, target) &&
      meets({}, policy.min ?? {})
    )
      this.solution = this.best;
    else this.push(this.best);
  }

  get solved() {
    return !!this.solution;
  }
  get done() {
    return this.solved || !this.frontier.length;
  }
  inputs(lookahead = 0) {
    // When committing a partial route, prefer a known landing over a
    // slightly closer mid-air position with no continuation yet.
    if (!this.solved && this.landing && this.best.time < lookahead)
      return path(this.landing);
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

  // Remaining allowances affect future moves. A cheap arrival must also
  // be able to reopen an approximate state first reached by a costly path.
  private key(world: World, counts: Counts, movement: Movement | undefined) {
    let key = signature(world);
    if (movement) key += ":" + movement.key();
    for (const action of this.tracked) {
      const limit = this.policy.max?.[action] ?? this.policy.min?.[action] ?? 0;
      key += ":" + Math.min(limit, counts[action] ?? 0);
    }
    return key;
  }

  advance(budget: number) {
    while (!this.done && budget > 0) {
      const node = this.pop();
      const key = this.key(node.world, node.counts, node.movement);
      if ((this.visited.get(key) ?? Infinity) <= node.cost) continue;
      this.visited.set(key, node.cost);
      this.expanded++;
      budget--;
      for (const move of moves(
        node.world.player,
        !!node.movement ||
          this.tracked.includes("rollJump") ||
          this.tracked.includes("climbJump"),
      )) {
        this.tryMove(node, move);
        if (this.solved) return;
      }
    }
  }

  private tryMove(parent: Branch, move: Move) {
    let world = parent.world;
    const { weights, max, min, complexity } = this.policy;
    const movement = parent.movement?.fork();
    let counts = parent.counts;
    let cost = parent.cost;
    if (move.input.dashPressed && max?.dash === 0) return;
    const hold = held(move.input);
    for (let i = 0; i < move.frames; i++) {
      const input = i === 0 ? move.input : hold;
      const frame = step(this.level, world, input);
      if (weights || this.tracked.length || movement) {
        cost += (weights?.seconds ?? 0) / HZ;
        const events = actions(this.level, world, input, frame);
        if (movement && complexity) {
          const oldScore = movement.score;
          movement.tick(world, frame.world, events);
          if (movement.exceeds(complexity)) return;
          cost += (movement.score - oldScore) * (complexity.weight ?? 0);
        }
        for (const action of events) {
          cost += weights?.[action] ?? 0;
          if (max?.[action] === undefined && min?.[action] === undefined)
            continue;
          if (counts === parent.counts) counts = { ...counts };
          const n = (counts[action] ?? 0) + 1;
          if (n > (max?.[action] ?? Infinity)) return;
          counts[action] = n;
        }
      }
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
        if (min && !meets(counts, min)) return;
        this.solution = {
          cost,
          counts,
          movement,
          world,
          parent,
          move: { ...move, frames: i + 1 },
          time: parent.time + i + 1,
          rank: 0,
          distance: 0,
        };
        return;
      }
      if (this.target !== this.level.goal && rectsOverlap(b, this.level.goal))
        return;
    }
    if (
      (this.visited.get(this.key(world, counts, movement)) ?? Infinity) <= cost
    )
      return;
    const distance = this.guide.distance(world);
    if (!Number.isFinite(distance)) return;
    const time = parent.time + move.frames;
    const rank =
      distance * (this.policy.distanceWeight ?? 1) +
      (weights ? cost : cost + time * 0.018);
    const node = {
      world,
      parent,
      move,
      time,
      distance,
      rank,
      counts,
      cost,
      movement,
    };
    if (
      (world.player.grounded || world.player.inLeaves) &&
      (!this.landing || distance < this.landing.distance)
    )
      this.landing = node;
    if (distance < this.best.distance) this.best = node;
    this.push(node);
  }
}
