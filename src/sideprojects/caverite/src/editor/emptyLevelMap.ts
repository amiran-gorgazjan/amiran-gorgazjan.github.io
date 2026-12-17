import { GROUND_TILE_GID } from "../levels/tiles.ts";

export const EMPTY_LEVEL_WIDTH = 30;
export const EMPTY_LEVEL_HEIGHT = 20;
export const EMPTY_LEVEL_TILE_SIZE = 16;
const SPAWN_WIDTH = 16;
const SPAWN_HEIGHT = 32;
const GOAL_WIDTH = 16;
const GOAL_HEIGHT = 32;

function tiledRectangle(
  id: number,
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
): Record<string, unknown> {
  return {
    height,
    id,
    name,
    opacity: 1,
    rotation: 0,
    type: "",
    visible: true,
    width,
    x,
    y,
  };
}

/**
 * A small Tiled map: empty interior, a ground floor, and spawn/goal objects.
 */
export function createEmptyLevelMap(
  width = EMPTY_LEVEL_WIDTH,
  height = EMPTY_LEVEL_HEIGHT,
): unknown {
  const data = Array.from({ length: width * height }, () => 0);
  const floorRow = height - 1;
  for (let x = 0; x < width; x += 1) {
    data[floorRow * width + x] = GROUND_TILE_GID;
  }

  const tileSize = EMPTY_LEVEL_TILE_SIZE;
  const floorTop = floorRow * tileSize;
  const objectY = floorTop - SPAWN_HEIGHT;
  const spawnX = tileSize;
  const goalX = (width - 2) * tileSize;

  return {
    compressionlevel: -1,
    height,
    infinite: false,
    layers: [
      {
        data,
        height,
        id: 1,
        name: "tiles",
        opacity: 1,
        type: "tilelayer",
        visible: true,
        width,
        x: 0,
        y: 0,
      },
      {
        draworder: "topdown",
        id: 2,
        name: "entities",
        objects: [
          tiledRectangle(1, "spawn", spawnX, objectY, SPAWN_WIDTH, SPAWN_HEIGHT),
          tiledRectangle(2, "goal", goalX, objectY, GOAL_WIDTH, GOAL_HEIGHT),
        ],
        opacity: 1,
        type: "objectgroup",
        visible: true,
        x: 0,
        y: 0,
      },
    ],
    nextlayerid: 3,
    nextobjectid: 3,
    orientation: "orthogonal",
    renderorder: "right-down",
    tiledversion: "1.12.2",
    tileheight: tileSize,
    tilesets: [
      {
        columns: 8,
        firstgid: 1,
        image: "../../tilesets/poc-ground.png",
        // Designer tiles plus autotiles. Serialize grows this to 104×208 when
        // a ground-pipe quarter (GID 97–104) is present so Phaser can index it.
        imageheight: 176,
        imagewidth: 128,
        margin: 0,
        name: "poc-ground",
        spacing: 0,
        tilecount: 88,
        tileheight: tileSize,
        tilewidth: tileSize,
      },
    ],
    tilewidth: tileSize,
    type: "map",
    version: "1.10",
    width,
  };
}
