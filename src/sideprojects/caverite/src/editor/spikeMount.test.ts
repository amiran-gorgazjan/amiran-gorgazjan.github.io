import { describe, expect, it } from "vitest";

import { spikeGidAgainstNearestWall } from "@/editor/spikeMount";
import {
  CRUMBLE_BLOCK_TILE_GID,
  GROUND_PIPE_TOP_TILE_GID,
  GROUND_TILE_GID,
  ICE_BLOCK_TILE_GID,
  SCAFFOLDING_TILE_GID,
  SIGN_TILE_GID,
  SPIKE_DOWN_TILE_GID,
  SPIKE_LEFT_TILE_GID,
  SPIKE_RIGHT_TILE_GID,
  SPIKE_UP_TILE_GID,
  TREE_LEAVES_TILE_GID,
  TREE_TRUNK_TILE_GID,
} from "@/levels/tiles";

const WIDTH = 4;
const HEIGHT = 4;

function grid(data: readonly number[]): readonly number[] {
  return data;
}

describe("spikeGidAgainstNearestWall", () => {
  it("mounts on the floor when the cell below is standable", () => {
    const data = grid([
      0, 0, 0, 0,
      0, 0, 0, 0,
      0, GROUND_TILE_GID, 0, 0,
      0, 0, 0, 0,
    ]);
    expect(spikeGidAgainstNearestWall(data, WIDTH, HEIGHT, 1, 1)).toBe(
      SPIKE_UP_TILE_GID,
    );
  });

  it("mounts on the ceiling when only the cell above is standable", () => {
    const data = grid([
      0, GROUND_TILE_GID, 0, 0,
      0, 0, 0, 0,
      0, 0, 0, 0,
      0, 0, 0, 0,
    ]);
    expect(spikeGidAgainstNearestWall(data, WIDTH, HEIGHT, 1, 1)).toBe(
      SPIKE_DOWN_TILE_GID,
    );
  });

  it("mounts on the left wall when only the cell to the left is standable", () => {
    const data = grid([
      0, 0, 0, 0,
      GROUND_TILE_GID, 0, 0, 0,
      0, 0, 0, 0,
      0, 0, 0, 0,
    ]);
    expect(spikeGidAgainstNearestWall(data, WIDTH, HEIGHT, 1, 1)).toBe(
      SPIKE_RIGHT_TILE_GID,
    );
  });

  it("mounts on the right wall when only the cell to the right is standable", () => {
    const data = grid([
      0, 0, 0, 0,
      0, 0, GROUND_TILE_GID, 0,
      0, 0, 0, 0,
      0, 0, 0, 0,
    ]);
    expect(spikeGidAgainstNearestWall(data, WIDTH, HEIGHT, 1, 1)).toBe(
      SPIKE_LEFT_TILE_GID,
    );
  });

  it("prefers floor, then ceiling, then left wall, then right wall", () => {
    const floorAndWalls = grid([
      0, GROUND_TILE_GID, 0, 0,
      GROUND_TILE_GID, 0, GROUND_TILE_GID, 0,
      0, GROUND_TILE_GID, 0, 0,
      0, 0, 0, 0,
    ]);
    expect(spikeGidAgainstNearestWall(floorAndWalls, WIDTH, HEIGHT, 1, 1)).toBe(
      SPIKE_UP_TILE_GID,
    );

    const ceilingAndWalls = grid([
      0, GROUND_TILE_GID, 0, 0,
      GROUND_TILE_GID, 0, GROUND_TILE_GID, 0,
      0, 0, 0, 0,
      0, 0, 0, 0,
    ]);
    expect(spikeGidAgainstNearestWall(ceilingAndWalls, WIDTH, HEIGHT, 1, 1)).toBe(
      SPIKE_DOWN_TILE_GID,
    );

    const bothWalls = grid([
      0, 0, 0, 0,
      GROUND_TILE_GID, 0, GROUND_TILE_GID, 0,
      0, 0, 0, 0,
      0, 0, 0, 0,
    ]);
    expect(spikeGidAgainstNearestWall(bothWalls, WIDTH, HEIGHT, 1, 1)).toBe(
      SPIKE_RIGHT_TILE_GID,
    );
  });

  it("treats ice, scaffolding, tree trunk, crumble, and ground pipe as walls", () => {
    for (const gid of [
      ICE_BLOCK_TILE_GID,
      SCAFFOLDING_TILE_GID,
      TREE_TRUNK_TILE_GID,
      CRUMBLE_BLOCK_TILE_GID,
      GROUND_PIPE_TOP_TILE_GID,
    ]) {
      expect(
        spikeGidAgainstNearestWall(
          [0, 0, 0, 0, 0, 0, 0, 0, 0, gid, 0, 0, 0, 0, 0, 0],
          WIDTH,
          HEIGHT,
          1,
          1,
        ),
      ).toBe(SPIKE_UP_TILE_GID);
    }
  });

  it("does not treat tree leaves as a wall", () => {
    const data = [
      0, 0, 0, 0,
      TREE_LEAVES_TILE_GID, 0, 0, 0,
      0, 0, 0, 0,
      0, 0, 0, 0,
    ];
    expect(spikeGidAgainstNearestWall(data, WIDTH, HEIGHT, 1, 1)).toBe(
      SPIKE_UP_TILE_GID,
    );
  });

  it("ignores neighboring spikes and defaults to pointing up when isolated", () => {
    const data = grid([
      0, SPIKE_DOWN_TILE_GID, 0, 0,
      SPIKE_RIGHT_TILE_GID, 0, SPIKE_LEFT_TILE_GID, 0,
      0, SPIKE_UP_TILE_GID, 0, 0,
      0, 0, 0, 0,
    ]);
    expect(spikeGidAgainstNearestWall(data, WIDTH, HEIGHT, 1, 1)).toBe(
      SPIKE_UP_TILE_GID,
    );
    expect(spikeGidAgainstNearestWall(empty(), WIDTH, HEIGHT, 1, 1)).toBe(
      SPIKE_UP_TILE_GID,
    );
  });

  it("does not treat signs or out-of-bounds as standable", () => {
    const signBelowAndGroundLeft = grid([
      0, 0, 0, 0,
      GROUND_TILE_GID, 0, 0, 0,
      0, SIGN_TILE_GID, 0, 0,
      0, 0, 0, 0,
    ]);
    expect(
      spikeGidAgainstNearestWall(signBelowAndGroundLeft, WIDTH, HEIGHT, 1, 1),
    ).toBe(SPIKE_RIGHT_TILE_GID);
    expect(spikeGidAgainstNearestWall(empty(), WIDTH, HEIGHT, 0, 0)).toBe(
      SPIKE_UP_TILE_GID,
    );
    expect(spikeGidAgainstNearestWall(empty(), WIDTH, HEIGHT, 3, 3)).toBe(
      SPIKE_UP_TILE_GID,
    );
  });
});

function empty(): readonly number[] {
  return [
    0, 0, 0, 0,
    0, 0, 0, 0,
    0, 0, 0, 0,
    0, 0, 0, 0,
  ];
}
