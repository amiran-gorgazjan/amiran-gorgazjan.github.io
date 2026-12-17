import { describe, expect, it } from "vitest";

import {
  createLevelFromTiled,
  spikeHitbox,
  TiledLevelError,
} from "@/levels/createLevelFromTiled";
import { mergeSolidTiles } from "@/levels/mergeSolidTiles";
import {
  CRUMBLE_BLOCK_TILE_GID,
  DEFAULT_SIGN_TEXT,
  GROUND_PIPE_TOP_TILE_GID,
  GROUND_TILE_GID,
  ICE_BLOCK_TILE_GID,
  isIceBlockTileGid,
  isSolidTileGid,
  SCAFFOLDING_TILE_GID,
  SIGN_TILE_GID,
  SPIKE_DOWN_TILE_GID,
  SPIKE_LEFT_TILE_GID,
  SPIKE_RIGHT_TILE_GID,
  SPIKE_TILE_GID,
  TREE_LEAVES_TILE_GID,
  TREE_TRUNK_TILE_GID,
} from "@/levels/tiles";
import type { TiledMapJson } from "@/levels/types";

function makeMap(): TiledMapJson {
  return {
    orientation: "orthogonal",
    width: 3,
    height: 2,
    tilewidth: 16,
    tileheight: 16,
    layers: [
      {
        id: 1,
        name: "tiles",
        type: "tilelayer",
        width: 3,
        height: 2,
        data: [0, 0, 0, 1, 1, 1],
      },
      {
        id: 2,
        name: "entities",
        type: "objectgroup",
        objects: [
          { id: 2, name: "spawn", x: 16, y: 0, width: 16, height: 32 },
          { id: 3, name: "goal", x: 32, y: 0, width: 16, height: 16 },
        ],
      },
    ],
    tilesets: [
      {
        firstgid: 1,
        name: "poc-ground",
        image: "../tilesets/poc-ground.png",
        tilewidth: 16,
        tileheight: 16,
        columns: 4,
      },
    ],
  };
}

describe("createLevelFromTiled", () => {
  it("extracts rendering and gameplay data from the supported Tiled subset", () => {
    const tileData = [0, 0, 0, 1, 1, 1] as const;
    const level = createLevelFromTiled(makeMap());
    const expectedSolids = mergeSolidTiles({
      data: tileData,
      width: 3,
      height: 2,
      tileSize: 16,
      isSolid: isSolidTileGid,
    });

    expect(level).toMatchObject({
      width: 48,
      height: 32,
      tileSize: 16,
      spawn: { x: 17, y: 10 },
      goal: { x: 32, y: 0, width: 16, height: 16 },
      solids: expectedSolids,
      iceBlocks: [],
      leafTiles: [],
      crumblePlatforms: [],
      enemies: [],
      signs: [],
      spikes: [],
      checkpoints: [],
      tileLayer: { name: "tiles", width: 3, height: 2 },
      tileset: {
        name: "poc-ground",
        image: "../tilesets/poc-ground.png",
        firstGid: 1,
      },
    });
    expect(level.solids).toEqual([{ x: 0, y: 16, width: 48, height: 16 }]);
    expect(level.tileLayer.data).toEqual([...tileData]);
  });

  it("accepts the alternate entities layer name", () => {
    const fixture = makeMap();
    const layers = fixture.layers.map((layer) =>
      layer.name === "entities" ? { ...layer, name: "objects" } : layer,
    );

    expect(createLevelFromTiled({ ...fixture, layers }).spawn).toEqual({ x: 17, y: 10 });
  });

  it("rejects tile arrays whose size does not match the map", () => {
    const fixture = makeMap();
    const layers = fixture.layers.map((layer) =>
      layer.type === "tilelayer" ? { ...layer, data: [1] } : layer,
    );

    expect(() => createLevelFromTiled({ ...fixture, layers })).toThrow(
      "Tile layer dimensions must match the map",
    );
  });

  it("reports a missing required entity", () => {
    const fixture = makeMap();
    const layers = fixture.layers.map((layer) =>
      layer.type === "objectgroup" && layer.name === "entities"
        ? { ...layer, objects: layer.objects.filter((object) => object.name !== "goal") }
        : layer,
    );

    expect(() => createLevelFromTiled({ ...fixture, layers })).toThrowError(TiledLevelError);
    expect(() => createLevelFromTiled({ ...fixture, layers })).toThrow(
      'Layer "entities" is missing object "goal"',
    );
  });

  it("extracts sign tiles with optional text from a matching sign object", () => {
    const level = createLevelFromTiled({
      ...makeMap(),
      width: 3,
      height: 2,
      layers: [
        {
          id: 1,
          name: "tiles",
          type: "tilelayer",
          width: 3,
          height: 2,
          data: [SIGN_TILE_GID, 0, SIGN_TILE_GID, 1, 1, 1],
        },
        {
          id: 2,
          name: "entities",
          type: "objectgroup",
          objects: [
            { id: 2, name: "spawn", x: 16, y: 0, width: 16, height: 32 },
            { id: 3, name: "goal", x: 32, y: 0, width: 16, height: 16 },
            {
              id: 4,
              name: "sign",
              x: 4,
              y: 4,
              point: true,
              properties: [{ name: "text", type: "string", value: "Hello climber" }],
            },
          ],
        },
      ],
    });

    expect(level.signs).toEqual([
      { x: 0, y: 0, width: 16, height: 16, text: "Hello climber" },
      { x: 32, y: 0, width: 16, height: 16, text: DEFAULT_SIGN_TEXT },
    ]);
    expect(level.solids).toEqual([{ x: 0, y: 16, width: 48, height: 16 }]);
  });

  it("ignores a leftover solids object layer", () => {
    const fixture = makeMap();
    const level = createLevelFromTiled({
      ...fixture,
      layers: [
        ...fixture.layers,
        {
          id: 99,
          name: "solids",
          type: "objectgroup",
          objects: [{ id: 50, name: "stale", x: 0, y: 0, width: 8, height: 8 }],
        },
      ],
    });

    expect(level.solids).toEqual([{ x: 0, y: 16, width: 48, height: 16 }]);
  });

  it("extracts spike hitboxes without treating them as solids", () => {
    const level = createLevelFromTiled({
      ...makeMap(),
      layers: [
        {
          id: 1,
          name: "tiles",
          type: "tilelayer",
          width: 3,
          height: 2,
          data: [SPIKE_TILE_GID, SPIKE_TILE_GID, 0, 1, 1, 1],
        },
        {
          id: 2,
          name: "entities",
          type: "objectgroup",
          objects: [
            { id: 2, name: "spawn", x: 16, y: 0, width: 16, height: 32 },
            { id: 3, name: "goal", x: 32, y: 0, width: 16, height: 16 },
          ],
        },
      ],
    });

    expect(level.spikes).toEqual([spikeHitbox(0, 0, 16), spikeHitbox(1, 0, 16)]);
    expect(level.solids).toEqual([{ x: 0, y: 16, width: 48, height: 16 }]);
  });

  it("extracts Ice Blocks as both solid terrain and ice contact regions", () => {
    const level = createLevelFromTiled({
      ...makeMap(),
      layers: [
        {
          id: 1,
          name: "tiles",
          type: "tilelayer",
          width: 3,
          height: 2,
          data: [0, 0, 0, ICE_BLOCK_TILE_GID, ICE_BLOCK_TILE_GID, 1],
        },
        {
          id: 2,
          name: "entities",
          type: "objectgroup",
          objects: [
            { id: 2, name: "spawn", x: 16, y: 0, width: 16, height: 32 },
            { id: 3, name: "goal", x: 32, y: 0, width: 16, height: 16 },
          ],
        },
      ],
    });

    expect(isIceBlockTileGid(ICE_BLOCK_TILE_GID)).toBe(true);
    expect(isSolidTileGid(ICE_BLOCK_TILE_GID)).toBe(true);
    expect(level.solids).toEqual([{ x: 0, y: 16, width: 48, height: 16 }]);
    expect(level.iceBlocks).toEqual([
      { x: 0, y: 16, width: 32, height: 16 },
    ]);
  });

  it("treats Metal Scaffolding and tree trunk exactly like ordinary solid ground", () => {
    const rows = [
      {
        data: [0, 0, 0, SCAFFOLDING_TILE_GID, 1, SCAFFOLDING_TILE_GID],
        gids: [SCAFFOLDING_TILE_GID],
      },
      {
        data: [0, 0, 0, TREE_TRUNK_TILE_GID, 1, TREE_TRUNK_TILE_GID],
        gids: [TREE_TRUNK_TILE_GID],
      },
    ] as const;

    for (const row of rows) {
      const fixture = makeMap();
      const layers = fixture.layers.map((layer) =>
        layer.type === "tilelayer" ? { ...layer, data: row.data } : layer,
      );
      const level = createLevelFromTiled({ ...fixture, layers });

      for (const gid of row.gids) {
        expect(isSolidTileGid(gid)).toBe(true);
      }
      expect(level.solids).toEqual([{ x: 0, y: 16, width: 48, height: 16 }]);
      expect(level.iceBlocks).toEqual([]);
      expect(level.leafTiles).toEqual([]);
      expect(level.crumblePlatforms).toEqual([]);
    }
  });

  it("extracts tree leaves as occupancy volumes instead of solids", () => {
    const fixture = makeMap();
    const layers = fixture.layers.map((layer) =>
      layer.type === "tilelayer"
        ? {
            ...layer,
            data: [
              0,
              0,
              0,
              TREE_TRUNK_TILE_GID,
              TREE_LEAVES_TILE_GID,
              GROUND_TILE_GID,
            ],
          }
        : layer,
    );
    const level = createLevelFromTiled({ ...fixture, layers });

    expect(isSolidTileGid(TREE_LEAVES_TILE_GID)).toBe(false);
    expect(level.solids).toEqual([
      { x: 0, y: 16, width: 16, height: 16 },
      { x: 32, y: 16, width: 16, height: 16 },
    ]);
    expect(level.leafTiles).toEqual([{ x: 16, y: 16, width: 16, height: 16 }]);
    expect(level.iceBlocks).toEqual([]);
    expect(level.crumblePlatforms).toEqual([]);
  });

  it("merges ground pipes with ground as full-tile solids", () => {
    const fixture = makeMap();
    const layers = fixture.layers.map((layer) =>
      layer.type === "tilelayer"
        ? {
            ...layer,
            data: [
              GROUND_PIPE_TOP_TILE_GID,
              GROUND_PIPE_TOP_TILE_GID,
              0,
              0,
              GROUND_TILE_GID,
              0,
            ],
          }
        : layer,
    );
    const level = createLevelFromTiled({ ...fixture, layers });

    expect(isSolidTileGid(GROUND_PIPE_TOP_TILE_GID)).toBe(true);
    expect(level.solids).toEqual([
      { x: 0, y: 0, width: 32, height: 16 },
      { x: 16, y: 16, width: 16, height: 16 },
    ]);
  });

  it("groups four-way-adjacent Crumble Blocks into one dynamic platform", () => {
    const level = createLevelFromTiled({
      ...makeMap(),
      width: 4,
      height: 2,
      layers: [
        {
          id: 1,
          name: "tiles",
          type: "tilelayer",
          width: 4,
          height: 2,
          data: [
            CRUMBLE_BLOCK_TILE_GID,
            CRUMBLE_BLOCK_TILE_GID,
            0,
            CRUMBLE_BLOCK_TILE_GID,
            0,
            CRUMBLE_BLOCK_TILE_GID,
            0,
            0,
          ],
        },
        {
          id: 2,
          name: "entities",
          type: "objectgroup",
          objects: [
            { id: 2, name: "spawn", x: 0, y: 0, width: 16, height: 32 },
            { id: 3, name: "goal", x: 48, y: 16, width: 16, height: 16 },
          ],
        },
      ],
    });

    expect(level.solids).toEqual([]);
    expect(level.crumblePlatforms).toEqual([
      {
        tiles: [
          { x: 0, y: 0, width: 16, height: 16 },
          { x: 16, y: 0, width: 16, height: 16 },
          { x: 16, y: 16, width: 16, height: 16 },
        ],
      },
      {
        tiles: [{ x: 48, y: 0, width: 16, height: 16 }],
      },
    ]);
  });

  it("places four-pixel-deep spike hitboxes against each tile's mounted edge", () => {
    expect(spikeHitbox(0, 0, 16, "up")).toEqual({
      x: 2,
      y: 12,
      width: 12,
      height: 4,
    });
    expect(spikeHitbox(0, 0, 16, "down")).toEqual({
      x: 2,
      y: 0,
      width: 12,
      height: 4,
    });
    expect(spikeHitbox(0, 0, 16, "left")).toEqual({
      x: 12,
      y: 2,
      width: 4,
      height: 12,
    });
    expect(spikeHitbox(0, 0, 16, "right")).toEqual({
      x: 0,
      y: 2,
      width: 4,
      height: 12,
    });
  });

  it("extracts oriented spike hitboxes for top, left, and right tiles", () => {
    const level = createLevelFromTiled({
      ...makeMap(),
      width: 4,
      height: 1,
      layers: [
        {
          id: 1,
          name: "tiles",
          type: "tilelayer",
          width: 4,
          height: 1,
          data: [
            SPIKE_TILE_GID,
            SPIKE_DOWN_TILE_GID,
            SPIKE_LEFT_TILE_GID,
            SPIKE_RIGHT_TILE_GID,
          ],
        },
        {
          id: 2,
          name: "entities",
          type: "objectgroup",
          objects: [
            { id: 2, name: "spawn", x: 0, y: 0, width: 16, height: 32 },
            { id: 3, name: "goal", x: 48, y: 0, width: 16, height: 16 },
          ],
        },
      ],
    });

    expect(level.spikes).toEqual([
      spikeHitbox(0, 0, 16, "up"),
      spikeHitbox(1, 0, 16, "down"),
      spikeHitbox(2, 0, 16, "left"),
      spikeHitbox(3, 0, 16, "right"),
    ]);
    expect(level.solids).toEqual([]);
  });

  it("extracts checkpoint rectangles and respawns standing at the bottom", () => {
    const level = createLevelFromTiled({
      ...makeMap(),
      layers: [
        {
          id: 1,
          name: "tiles",
          type: "tilelayer",
          width: 3,
          height: 2,
          data: [0, 0, 0, 1, 1, 1],
        },
        {
          id: 2,
          name: "entities",
          type: "objectgroup",
          objects: [
            { id: 2, name: "spawn", x: 16, y: 0, width: 16, height: 32 },
            { id: 3, name: "goal", x: 32, y: 0, width: 16, height: 16 },
            { id: 4, name: "checkpoint", x: 16, y: 0, width: 16, height: 32 },
            { id: 5, name: "checkpoint", x: 32, y: 8, width: 32, height: 24 },
          ],
        },
      ],
    });

    expect(level.checkpoints).toEqual([
      { x: 16, y: 0, width: 16, height: 32, respawn: { x: 17, y: 10 } },
      { x: 32, y: 8, width: 32, height: 24, respawn: { x: 41, y: 10 } },
    ]);
  });

  it("rejects point checkpoints", () => {
    expect(() =>
      createLevelFromTiled({
        ...makeMap(),
        layers: [
          {
            id: 1,
            name: "tiles",
            type: "tilelayer",
            width: 3,
            height: 2,
            data: [0, 0, 0, 1, 1, 1],
          },
          {
            id: 2,
            name: "entities",
            type: "objectgroup",
            objects: [
              { id: 2, name: "spawn", x: 16, y: 0, width: 16, height: 32 },
              { id: 3, name: "goal", x: 32, y: 0, width: 16, height: 16 },
              { id: 4, name: "checkpoint", x: 16, y: 16, point: true },
            ],
          },
        ],
      }),
    ).toThrow('Object "checkpoint" in layer "entities" must be a non-empty rectangle');
  });

  it("pairs keys and locked doors from entity-layer order", () => {
    const fixture = makeMap();
    const level = createLevelFromTiled({
      ...fixture,
      layers: fixture.layers.map((layer) =>
        layer.type === "objectgroup"
          ? {
              ...layer,
              objects: [
                ...layer.objects,
                { id: 4, name: "key", x: 8, y: 4, width: 16, height: 16 },
                {
                  id: 5,
                  name: "lockedDoor",
                  x: 32,
                  y: 0,
                  width: 16,
                  height: 32,
                },
              ],
            }
          : layer,
      ),
    });

    expect(level.keyDoors).toEqual([
      {
        key: { x: 16, y: 12 },
        door: { x: 32, y: 0, width: 16, height: 32 },
      },
    ]);
  });

  it("resolves enemy route references and normalizes vertices to tile centers", () => {
    const fixture = makeMap();
    const level = createLevelFromTiled({
      ...fixture,
      layers: fixture.layers.map((layer) =>
        layer.type === "objectgroup"
          ? {
              ...layer,
              objects: [
                ...layer.objects,
                {
                  id: 4,
                  name: "",
                  type: "Enemy",
                  x: 0,
                  y: 0,
                  width: 16,
                  height: 16,
                  properties: [{ name: "route", type: "object", value: 5 }],
                },
                {
                  id: 5,
                  name: "",
                  type: "",
                  x: 5,
                  y: 7,
                  polyline: [
                    { x: 0, y: 0 },
                    { x: 20.5, y: 0 },
                    { x: 35, y: 20 },
                  ],
                },
                {
                  id: 6,
                  name: "",
                  type: "Enemy",
                  x: 48,
                  y: 32,
                  width: 16,
                  height: 16,
                  properties: [{ name: "route", type: "object", value: 7 }],
                },
                {
                  id: 7,
                  name: "",
                  type: "",
                  x: 60,
                  y: 40,
                  polyline: [
                    { x: 0, y: 0 },
                    { x: 32, y: 0 },
                  ],
                },
              ],
            }
          : layer,
      ),
    });

    expect(level.enemies).toEqual([
      {
        waypoints: [
          { x: 8, y: 8 },
          { x: 24, y: 8 },
          { x: 40, y: 24 },
        ],
      },
      {
        waypoints: [
          { x: 56, y: 40 },
          { x: 88, y: 40 },
        ],
      },
    ]);
  });

  it("rejects enemies without a valid route reference", () => {
    const fixture = makeMap();
    const layers = fixture.layers.map((layer) =>
      layer.type === "objectgroup"
        ? {
            ...layer,
            objects: [
              ...layer.objects,
              { id: 4, name: "", type: "Enemy", x: 0, y: 0, width: 16, height: 16 },
            ],
          }
        : layer,
    );

    expect(() => createLevelFromTiled({ ...fixture, layers })).toThrow(
      'must have an object-reference "route" property',
    );
  });

  it("rejects routes whose normalized vertices do not span two tiles", () => {
    const fixture = makeMap();
    const layers = fixture.layers.map((layer) =>
      layer.type === "objectgroup"
        ? {
            ...layer,
            objects: [
              ...layer.objects,
              {
                id: 4,
                name: "",
                type: "Enemy",
                x: 0,
                y: 0,
                width: 16,
                height: 16,
                properties: [{ name: "route", type: "object", value: 5 }],
              },
              {
                id: 5,
                name: "",
                type: "",
                x: 1,
                y: 1,
                polyline: [
                  { x: 0, y: 0 },
                  { x: 2, y: 2 },
                ],
              },
            ],
          }
        : layer,
    );

    expect(() => createLevelFromTiled({ ...fixture, layers })).toThrow(
      "must span at least two tiles",
    );
  });

  it("rejects unpaired key and locked-door entities", () => {
    const fixture = makeMap();
    const layers = fixture.layers.map((layer) =>
      layer.type === "objectgroup"
        ? {
            ...layer,
            objects: [...layer.objects, { id: 4, name: "key", x: 8, y: 4, point: true }],
          }
        : layer,
    );

    expect(() => createLevelFromTiled({ ...fixture, layers })).toThrow(
      'must contain the same number of "key" and "lockedDoor" objects',
    );
  });

  it("rejects point spawn", () => {
    expect(() =>
      createLevelFromTiled({
        ...makeMap(),
        layers: [
          {
            id: 1,
            name: "tiles",
            type: "tilelayer",
            width: 3,
            height: 2,
            data: [0, 0, 0, 1, 1, 1],
          },
          {
            id: 2,
            name: "entities",
            type: "objectgroup",
            objects: [
              { id: 2, name: "spawn", x: 16, y: 0, point: true },
              { id: 3, name: "goal", x: 32, y: 0, width: 16, height: 16 },
            ],
          },
        ],
      }),
    ).toThrow('Object "spawn" in layer "entities" must be a non-empty rectangle');
  });

  it("ignores leftover checkpoint* objects", () => {
    const level = createLevelFromTiled({
      ...makeMap(),
      layers: [
        {
          id: 1,
          name: "tiles",
          type: "tilelayer",
          width: 3,
          height: 2,
          data: [0, 0, 0, 1, 1, 1],
        },
        {
          id: 2,
          name: "entities",
          type: "objectgroup",
          objects: [
            { id: 2, name: "spawn", x: 16, y: 0, width: 16, height: 32 },
            { id: 3, name: "goal", x: 32, y: 0, width: 16, height: 16 },
            { id: 5, name: "checkpoint*", x: 48, y: 4, point: true },
          ],
        },
      ],
    });

    expect(level.spawn).toEqual({ x: 17, y: 10 });
    expect(level.checkpoints).toEqual([]);
  });

});
