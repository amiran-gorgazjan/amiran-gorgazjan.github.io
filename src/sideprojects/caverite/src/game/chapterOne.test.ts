import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { LEVEL_IDS, LEVELS, nextLevelId } from "@/game/levels";
import { createLevelFromTiled } from "@/levels/createLevelFromTiled";
import { rectsOverlap } from "@/physics";
import { createPlayerState } from "@/player";

const campaign = LEVEL_IDS.filter((id) => LEVELS[id].chapter === 1);
const maps = campaign.map((id) =>
  createLevelFromTiled(JSON.parse(readFileSync(`public${LEVELS[id].mapUrl}`, "utf8"))),
);

describe("The Timber Line", () => {
  it("plays in order and ends before the test grounds", () => {
    expect(campaign.length).toBeGreaterThanOrEqual(20);
    campaign.forEach((id, i) => {
      expect(nextLevelId(id)).toBe(campaign[i + 1]);
      expect(LEVELS[id].mapUrl).toBe(`/assets/maps/chapter-1/level${i + 1}.json`);
    });
  });

  it("grows from one screen to ten", () => {
    const areas = maps.slice(0, 20).map((map) => map.width * map.height / (480 * 270));
    expect(areas[0]).toBeCloseTo(1, 1);
    expect(areas[19]).toBeCloseTo(10, 0);
    areas.slice(1).forEach((area, i) => expect(area).toBeGreaterThan(areas[i]!));
  });

  maps.forEach((map, i) => {
    it(`level ${i + 1} has safe footing at every restart`, () => {
      if (i >= 2) expect(map.checkpoints.length).toBeGreaterThan(0);
      const hazards = [...map.solids, ...map.spikes, ...map.leafTiles,
        ...map.springs, ...map.keyDoors.map((pair) => pair.door)];
      for (const point of [map.spawn, ...map.checkpoints.map((cp) => cp.respawn)]) {
        const { bounds } = createPlayerState(point);
        expect(hazards.filter((rect) => rectsOverlap(bounds, rect))).toEqual([]);
        const below = { ...bounds, y: bounds.y + 1 };
        expect(map.solids.some((solid) => rectsOverlap(below, solid))).toBe(true);
      }
    });
  });
});
