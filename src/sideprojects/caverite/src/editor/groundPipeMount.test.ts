import { describe, expect, it } from "vitest";

import { groundPipeGidForNeighbors } from "@/editor/groundPipeMount";
import {
  GROUND_PIPE_BOTTOM_LEFT_QUARTER_TILE_GID,
  GROUND_PIPE_BOTTOM_LEFT_TILE_GID,
  GROUND_PIPE_BOTTOM_RIGHT_QUARTER_TILE_GID,
  GROUND_PIPE_BOTTOM_RIGHT_TILE_GID,
  GROUND_PIPE_BOTTOM_TILE_GID,
  GROUND_PIPE_LEFT_TILE_GID,
  GROUND_PIPE_RIGHT_TILE_GID,
  GROUND_PIPE_TOP_LEFT_QUARTER_TILE_GID,
  GROUND_PIPE_TOP_LEFT_TILE_GID,
  GROUND_PIPE_TOP_RIGHT_QUARTER_TILE_GID,
  GROUND_PIPE_TOP_RIGHT_TILE_GID,
  GROUND_PIPE_TOP_TILE_GID,
  GROUND_TILE_GID,
} from "@/levels/tiles";

const WIDTH = 4;
const HEIGHT = 4;
const G = GROUND_TILE_GID;

function grid(rows: readonly (readonly number[])[]): number[] {
  return rows.flatMap((row) => [...row]);
}

function empty(): number[] {
  return new Array(WIDTH * HEIGHT).fill(0);
}

describe("groundPipeGidForNeighbors", () => {
  it("faces the pipe toward air on flat surfaces", () => {
    // Air above, ground below and on both sides -> top pipe.
    expect(
      groundPipeGidForNeighbors(
        grid([
          [0, 0, 0, 0],
          [G, 0, G, 0],
          [0, G, 0, 0],
          [0, 0, 0, 0],
        ]),
        WIDTH,
        HEIGHT,
        1,
        1,
      ),
    ).toBe(GROUND_PIPE_TOP_TILE_GID);

    // Ground above and on both sides, air below -> bottom pipe.
    expect(
      groundPipeGidForNeighbors(
        grid([
          [0, 0, 0, 0],
          [0, G, 0, 0],
          [G, 0, G, 0],
          [0, 0, 0, 0],
        ]),
        WIDTH,
        HEIGHT,
        1,
        2,
      ),
    ).toBe(GROUND_PIPE_BOTTOM_TILE_GID);
  });

  it("paints vertical runs with left and right edges", () => {
    // Solid right + top/bottom, air left -> left pipe.
    expect(
      groundPipeGidForNeighbors(
        grid([
          [0, G, 0, 0],
          [0, 0, G, 0],
          [0, G, 0, 0],
          [0, 0, 0, 0],
        ]),
        WIDTH,
        HEIGHT,
        1,
        1,
      ),
    ).toBe(GROUND_PIPE_LEFT_TILE_GID);

    // Solid left + top/bottom, air right -> right pipe.
    expect(
      groundPipeGidForNeighbors(
        grid([
          [0, G, 0, 0],
          [G, 0, 0, 0],
          [0, G, 0, 0],
          [0, 0, 0, 0],
        ]),
        WIDTH,
        HEIGHT,
        1,
        1,
      ),
    ).toBe(GROUND_PIPE_RIGHT_TILE_GID);
  });

  it("paints corners where two adjacent sides face air", () => {
    const cornerCases: Array<[number[], number, number, number]> = [
      // Air top + left, solid right + bottom -> top-left.
      [
        grid([
          [0, 0, 0, 0],
          [0, 0, G, 0],
          [0, G, G, 0],
          [0, 0, 0, 0],
        ]),
        1,
        1,
        GROUND_PIPE_TOP_LEFT_TILE_GID,
      ],
      // Air top + right -> top-right.
      [
        grid([
          [0, 0, 0, 0],
          [G, 0, 0, 0],
          [G, G, 0, 0],
          [0, 0, 0, 0],
        ]),
        1,
        1,
        GROUND_PIPE_TOP_RIGHT_TILE_GID,
      ],
      // Air bottom + left -> bottom-left.
      [
        grid([
          [0, G, 0, 0],
          [0, 0, G, 0],
          [0, 0, G, 0],
          [0, 0, 0, 0],
        ]),
        1,
        1,
        GROUND_PIPE_BOTTOM_LEFT_TILE_GID,
      ],
      // Air bottom + right -> bottom-right.
      [
        grid([
          [0, G, 0, 0],
          [G, 0, 0, 0],
          [G, 0, 0, 0],
          [0, 0, 0, 0],
        ]),
        1,
        1,
        GROUND_PIPE_BOTTOM_RIGHT_TILE_GID,
      ],
    ];
    for (const [data, x, y, expected] of cornerCases) {
      expect(groundPipeGidForNeighbors(data, WIDTH, HEIGHT, x, y)).toBe(
        expected,
      );
    }
  });

  it("defaults to the top edge for interiors and isolated cells", () => {
    // Plus-shaped solids: every diagonal is air, so this is not a quarter.
    expect(
      groundPipeGidForNeighbors(
        grid([
          [0, G, 0, 0],
          [G, 0, G, 0],
          [0, G, 0, 0],
          [0, 0, 0, 0],
        ]),
        WIDTH,
        HEIGHT,
        1,
        1,
      ),
    ).toBe(GROUND_PIPE_TOP_TILE_GID);
    expect(
      groundPipeGidForNeighbors(
        grid([
          [G, G, G, 0],
          [G, 0, G, 0],
          [G, G, G, 0],
          [0, 0, 0, 0],
        ]),
        WIDTH,
        HEIGHT,
        1,
        1,
      ),
    ).toBe(GROUND_PIPE_TOP_TILE_GID);
    expect(groundPipeGidForNeighbors(empty(), WIDTH, HEIGHT, 1, 1)).toBe(
      GROUND_PIPE_TOP_TILE_GID,
    );
  });

  it("paints a ground quarter when exactly one diagonal faces air", () => {
    const quarterCases: Array<[number[], number]> = [
      [
        grid([
          [0, G, G, 0],
          [G, 0, G, 0],
          [G, G, G, 0],
          [0, 0, 0, 0],
        ]),
        GROUND_PIPE_TOP_LEFT_QUARTER_TILE_GID,
      ],
      [
        grid([
          [G, G, 0, 0],
          [G, 0, G, 0],
          [G, G, G, 0],
          [0, 0, 0, 0],
        ]),
        GROUND_PIPE_TOP_RIGHT_QUARTER_TILE_GID,
      ],
      [
        grid([
          [G, G, G, 0],
          [G, 0, G, 0],
          [G, G, 0, 0],
          [0, 0, 0, 0],
        ]),
        GROUND_PIPE_BOTTOM_RIGHT_QUARTER_TILE_GID,
      ],
      [
        grid([
          [G, G, G, 0],
          [G, 0, G, 0],
          [0, G, G, 0],
          [0, 0, 0, 0],
        ]),
        GROUND_PIPE_BOTTOM_LEFT_QUARTER_TILE_GID,
      ],
    ];
    for (const [data, expected] of quarterCases) {
      expect(groundPipeGidForNeighbors(data, WIDTH, HEIGHT, 1, 1)).toBe(
        expected,
      );
    }
  });

  it("treats neighboring pipes as solid so runs keep their side", () => {
    // Pipe on the left counts as solid: only the right faces air.
    expect(
      groundPipeGidForNeighbors(
        grid([
          [0, G, 0, 0],
          [GROUND_PIPE_TOP_TILE_GID, 0, 0, 0],
          [0, G, 0, 0],
          [0, 0, 0, 0],
        ]),
        WIDTH,
        HEIGHT,
        1,
        1,
      ),
    ).toBe(GROUND_PIPE_RIGHT_TILE_GID);
  });
});
