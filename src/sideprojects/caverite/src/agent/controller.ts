import type { LevelData, Rect } from "@/levels";
import { rectsOverlap } from "@/physics";
import type { PlayerInput } from "@/player";
import { Planner } from "./planner";
import type { Policy } from "./policy";
import { idle, step, type World } from "./world";

const horizon = 24;
function diverged(expected: Rect, actual: Rect, tolerance: number) {
  return (
    Math.abs(expected.x - actual.x) > tolerance ||
    Math.abs(expected.y - actual.y) > tolerance ||
    expected.width !== actual.width ||
    expected.height !== actual.height
  );
}

/**
 * Receding-horizon controller for an actor using Caverite's player physics.
 * Pass the actor's current state and the latest target every simulation tick.
 * No game state is mutated. The caller applies the returned input once.
 */
export class Controller {
  private target?: Rect;
  private expected: Rect | undefined;
  private inputs: PlayerInput[] = [];
  private fallback: PlayerInput[] = [];
  private pending: Planner | undefined;
  private previous: PlayerInput = idle;

  constructor(
    private readonly level: LevelData,
    private readonly budget = 5,
    private readonly weights?: Policy["weights"],
  ) {}

  /** Prime a long fixed journey with a solved route from a loading screen or worker. */
  follow(target: Rect, inputs: readonly PlayerInput[]) {
    this.target = { ...target };
    this.inputs = [...inputs];
    this.fallback = [];
    this.pending = undefined;
    this.expected = undefined;
  }

  private search(world: World, target: Rect) {
    return new Planner(
      this.level,
      world,
      target,
      this.weights ? { weights: this.weights } : {},
    );
  }

  private plan(world: World, target: Rect) {
    this.pending ??= this.search(world, target);
    this.pending.advance(this.budget);
    if (this.inputs.length) return;
    const route = this.pending.inputs(horizon + 48);
    if (this.pending.solved) {
      this.follow(target, route);
      return;
    }

    // Plan from the predicted end of the committed prefix while the actor
    // executes it. Retain the previous suffix for local minima and detours.

    const path =
      route.length >= Math.max(horizon, this.fallback.length) ||
      !this.fallback.length
        ? route
        : this.fallback;
    if (!path.length) {
      if (this.pending.done) this.pending = undefined;
      return;
    }
    this.inputs = path.slice(0, horizon);
    this.fallback = path.slice(horizon);
    let future = world;
    for (const input of this.inputs)
      future = step(this.level, future, input).world;
    this.pending = this.search(future, target);
  }

  next(world: World, target: Rect): PlayerInput {
    const { bounds } = world.player;
    const arrived = rectsOverlap(bounds, target);
    if (
      arrived ||
      !this.target ||
      rectsOverlap(bounds, this.target) ||
      diverged(this.target, target, 8) ||
      (this.expected && diverged(this.expected, bounds, 2))
    ) {
      this.follow(target, []);
    }
    if (!arrived && (!this.inputs.length || this.pending))
      this.plan(world, this.target!);

    let input = this.inputs.shift() ?? idle;
    // At a replan boundary an edge-triggered button needs a release frame.
    if (
      (input.jumpPressed && this.previous.jumpPressed) ||
      (input.dashPressed && this.previous.dashPressed)
    ) {
      input = idle;
      this.follow(target, []);
    }
    let prediction = step(this.level, world, input);
    if (prediction.dead) {
      this.follow(target, []);
      input = idle;
      prediction = step(this.level, world, input);
    }
    this.expected = prediction.world.player.bounds;
    this.previous = input;
    return input;
  }
}
