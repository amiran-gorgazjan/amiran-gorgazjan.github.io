import type { Action } from "./policy";
import type { World } from "./world";

// Each bit represents a separate skill. Directional dash tags, contact with
// terrain and key pickups are useful telemetry but add no variety by themselves.
const skills = [
  "jump",
  "dash",
  "roll",
  "wallSlide",
  "wallJump",
  "climb",
  "climbJump",
  "superSpring",
  "cover",
  "duct",
  "canopy",
  "crawl",
] as const;
export type Technique = (typeof skills)[number];
export interface Complexity {
  score: number;
  techniques: Technique[];
  links: string[];
  chain: number;
}
export interface ComplexityPolicy {
  /** Price only increases in complexity. Elapsed time still breaks ties. */
  weight?: number;
  maxScore?: number;
  maxTechniques?: number;
  maxChain?: number;
}

function size(mask: number) {
  let n = 0;
  for (; mask; mask &= mask - 1) n++;
  return n;
}

// Mutable within ONE branch. Links are copy-on-write so a fork per macro
// costs no additional allocation for unchanged history.
export class Movement {
  private used = 0;
  private active = 0;
  private last = -1;
  private links: number[] = [];
  private grounded = 0;
  private slide = 0;
  private roll = 0;
  private climb = 0;
  private canopy = 0;
  private crawl = 0;
  chain = 0;
  score = 0;

  fork() {
    return Object.assign(new Movement(), this);
  }

  private add(skill: Technique) {
    const id = skills.indexOf(skill);
    const bit = 1 << id;
    if (this.last >= 0 && this.last !== id) {
      const pair = this.last * skills.length + id;
      if (!this.links.includes(pair)) this.links = [...this.links, pair];
    }
    this.last = id;
    this.used |= bit;
    this.active |= bit;
    this.chain = Math.max(this.chain, size(this.active));
    this.score = 2 * size(this.used) + Math.min(3, this.links.length);
  }

  tick(before: World, after: World, events: readonly Action[]) {
    const p = after.player;
    const prev = before.player;
    // Six consecutive ordinary grounded ticks end a combination. A launch
    // out of a roll or a ground dash retains its link even on solid ground.
    if (p.grounded && !p.rolling && !p.dashTimeRemaining) {
      if (++this.grounded >= 6) {
        this.last = -1;
        this.active = 0;
      }
    } else this.grounded = 0;
    this.roll = p.rolling ? this.roll + 1 : 0;
    this.slide = p.wallSlideDirection ? this.slide + 1 : 0;
    const travelled = p.climbDirection
      ? this.climb + Math.abs(p.bounds.y - prev.bounds.y)
      : 0;
    // A quick launch qualifies immediately. Holding Down through the same
    // jump must not manufacture a reverse jump → roll link on frame four.
    if (events.includes("rollJump")) {
      this.add("roll");
      if (p.rolling) this.roll = Math.max(4, this.roll);
    } else if (this.roll === 4) this.add("roll");
    if (this.slide === 6) this.add("wallSlide");
    if (this.climb < 6 && travelled >= 6) this.add("climb");
    this.climb = travelled;
    // Steering vertically through leaves is separate from blocking sight.
    // Ignore entering foliage, standing still and incidental posture changes.
    const canopy =
      prev.inLeaves && p.inLeaves
        ? this.canopy + Math.abs(p.bounds.y - prev.bounds.y)
        : 0;
    if (this.canopy < 16 && canopy >= 16) this.add("canopy");
    this.canopy = canopy;
    const crawl =
      prev.crouching && p.crouching && p.grounded
        ? this.crawl + Math.abs(p.bounds.x - prev.bounds.x)
        : 0;
    if (this.crawl < 8 && crawl >= 8) this.add("crawl");
    this.crawl = crawl;
    for (const event of events) {
      switch (event) {
        case "jump":
        case "dash":
        case "wallJump":
        case "climbJump":
        case "superSpring":
        case "cover":
        case "duct":
          this.add(event);
      }
    }
  }

  exceeds(policy: ComplexityPolicy) {
    return (
      this.score > (policy.maxScore ?? Infinity) ||
      this.chain > (policy.maxChain ?? Infinity) ||
      size(this.used) > (policy.maxTechniques ?? Infinity)
    );
  }

  // The actual identities matter. A state reached with jump + dash has
  // different remaining options than one reached with wall jump + dash.
  key() {
    return [
      this.used,
      this.active,
      this.last,
      this.chain,
      this.links.length >= 3 ? "*" : this.links.join("."),
      Math.min(6, this.grounded),
      Math.min(4, this.roll),
      Math.min(6, this.slide),
      Math.min(6, this.climb),
      Math.min(16, this.canopy),
      Math.min(8, this.crawl),
    ].join("/");
  }

  summary(): Complexity {
    return {
      score: this.score,
      chain: this.chain,
      techniques: skills.filter((_, i) => this.used & (1 << i)),
      links: this.links.map(
        (pair) =>
          skills[Math.floor(pair / skills.length)] +
          " → " +
          skills[pair % skills.length],
      ),
    };
  }
}
