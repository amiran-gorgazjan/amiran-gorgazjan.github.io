import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const WIDTH = 64;
const HEIGHT = 48;
const TILE_SIZE = 16;

const EMPTY = 0;
const GROUND = 1;
const SPIKE_UP = 3;
const SPIKE_DOWN = 4;
const SPIKE_LEFT = 5;
const SPIKE_RIGHT = 6;
const ICE = 7;

const tiles = new Array(WIDTH * HEIGHT).fill(EMPTY);

function setTile(x, y, gid) {
  if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT) {
    throw new RangeError(`Tile (${x}, ${y}) is outside Level 6`);
  }
  tiles[y * WIDTH + x] = gid;
}

function groundRect(x, y, width, height) {
  for (let ty = y; ty < y + height; ty += 1) {
    for (let tx = x; tx < x + width; tx += 1) {
      setTile(tx, ty, GROUND);
    }
  }
}

function iceRect(x, y, width, height) {
  for (let ty = y; ty < y + height; ty += 1) {
    for (let tx = x; tx < x + width; tx += 1) {
      setTile(tx, ty, ICE);
    }
  }
}

function spikeRun(x, y, count, gid) {
  for (let offset = 0; offset < count; offset += 1) {
    setTile(x + offset, y, gid);
  }
}

function spikeColumn(x, y, count, gid) {
  for (let offset = 0; offset < count; offset += 1) {
    setTile(x, y + offset, gid);
  }
}

// World shell. The right boundary becomes an Ice Block wall in the late climb.
groundRect(0, 0, WIDTH, 1);
groundRect(0, HEIGHT - 1, WIDTH, 1);
groundRect(0, 0, 1, HEIGHT);
groundRect(WIDTH - 1, 0, 1, HEIGHT);
iceRect(WIDTH - 1, 8, 1, 12);

// I. The frozen runway: build speed, then manage momentum over two spike beds.
iceRect(1, 46, 7, 1);
spikeRun(8, 46, 3, SPIKE_UP);
iceRect(11, 46, 7, 1);
spikeRun(18, 46, 3, SPIKE_UP);
groundRect(21, 46, 19, 1);
iceRect(28, 45, 7, 1);
spikeRun(35, 45, 3, SPIKE_UP);

// II. Central ascent: alternating landings, icy side walls, and side spikes.
iceRect(24, 28, 1, 15);
iceRect(39, 27, 1, 19);
iceRect(25, 43, 8, 1);
groundRect(31, 40, 8, 1);
iceRect(25, 37, 8, 1);
groundRect(31, 34, 8, 1);
iceRect(25, 31, 8, 1);
groundRect(25, 28, 8, 1);
spikeColumn(25, 39, 2, SPIKE_RIGHT);
spikeColumn(38, 36, 2, SPIKE_LEFT);
spikeColumn(25, 33, 2, SPIKE_RIGHT);
spikeColumn(38, 30, 2, SPIKE_LEFT);
spikeRun(34, 41, 3, SPIKE_DOWN);
spikeRun(32, 35, 3, SPIKE_DOWN);

// III. Westbound shelf: alternating ice and rock with recoverable spike jumps.
groundRect(2, 28, 23, 1);
iceRect(20, 28, 5, 1);
spikeRun(17, 27, 3, SPIKE_UP);
iceRect(11, 28, 6, 1);
spikeRun(8, 27, 3, SPIKE_UP);
iceRect(2, 28, 6, 1);
groundRect(3, 24, 5, 1);
spikeRun(4, 25, 3, SPIKE_DOWN);

// IV. Compact left ascent into the long middle traverse.
iceRect(13, 19, 1, 6);
groundRect(7, 25, 7, 1);
iceRect(2, 22, 7, 1);
groundRect(7, 19, 8, 1);
spikeColumn(12, 23, 2, SPIKE_LEFT);
spikeColumn(1, 20, 2, SPIKE_RIGHT);
spikeRun(5, 23, 3, SPIKE_DOWN);

// V. The long gallery: repeated ice launches under a hostile ceiling.
groundRect(13, 19, 50, 1);
iceRect(15, 19, 5, 1);
spikeRun(20, 18, 3, SPIKE_UP);
iceRect(23, 19, 8, 1);
spikeRun(31, 18, 4, SPIKE_UP);
iceRect(35, 19, 8, 1);
spikeRun(43, 18, 3, SPIKE_UP);
iceRect(46, 19, 7, 1);
groundRect(16, 12, 12, 1);
groundRect(34, 12, 13, 1);
groundRect(53, 12, 10, 1);
spikeRun(23, 13, 4, SPIKE_DOWN);
spikeRun(39, 13, 4, SPIKE_DOWN);
spikeRun(56, 13, 4, SPIKE_DOWN);

// VI. Right ascent: short alternating jumps teach that icy walls cannot be held.
iceRect(51, 7, 1, 9);
iceRect(52, 16, 7, 1);
groundRect(57, 13, 6, 1);
iceRect(52, 10, 7, 1);
groundRect(48, 8, 15, 1);
spikeColumn(62, 14, 2, SPIKE_LEFT);
spikeColumn(52, 11, 2, SPIKE_RIGHT);
spikeRun(58, 14, 3, SPIKE_DOWN);

// VII. Final westbound summit run: four increasingly tight launch lanes.
groundRect(2, 8, 46, 1);
iceRect(45, 8, 13, 1);
spikeRun(42, 7, 3, SPIKE_UP);
iceRect(33, 8, 9, 1);
spikeRun(30, 7, 3, SPIKE_UP);
iceRect(21, 8, 9, 1);
spikeRun(18, 7, 3, SPIKE_UP);
iceRect(11, 8, 7, 1);
spikeRun(8, 7, 3, SPIKE_UP);
iceRect(2, 8, 6, 1);
groundRect(4, 2, 9, 1);
groundRect(18, 2, 10, 1);
groundRect(34, 2, 11, 1);
spikeRun(8, 3, 4, SPIKE_DOWN);
spikeRun(23, 3, 4, SPIKE_DOWN);
spikeRun(39, 3, 4, SPIKE_DOWN);

// Recovery islands and architectural masses make missed routes readable,
// while their spike trims prevent them from becoming unintended shortcuts.
iceRect(5, 36, 9, 1);
groundRect(6, 37, 7, 2);
spikeRun(5, 35, 2, SPIKE_UP);
spikeRun(12, 35, 2, SPIKE_UP);
groundRect(15, 32, 6, 5);
iceRect(15, 31, 6, 1);
spikeRun(17, 30, 2, SPIKE_UP);
iceRect(43, 38, 7, 1);
groundRect(44, 39, 5, 4);
spikeRun(43, 37, 2, SPIKE_UP);
spikeRun(48, 37, 2, SPIKE_UP);
groundRect(43, 24, 6, 3);
iceRect(43, 23, 6, 1);
spikeRun(45, 22, 2, SPIKE_UP);

const map = {
  compressionlevel: -1,
  height: HEIGHT,
  infinite: false,
  layers: [
    {
      data: tiles,
      height: HEIGHT,
      id: 1,
      name: "tiles",
      opacity: 1,
      type: "tilelayer",
      visible: true,
      width: WIDTH,
      x: 0,
      y: 0,
    },
    {
      draworder: "topdown",
      id: 2,
      name: "entities",
      objects: [
        {
          height: 32,
          id: 1,
          name: "spawn",
          opacity: 1,
          rotation: 0,
          type: "",
          visible: true,
          width: 16,
          x: 32,
          y: 704,
        },
        {
          height: 32,
          id: 2,
          name: "goal",
          opacity: 1,
          rotation: 0,
          type: "",
          visible: true,
          width: 32,
          x: 32,
          y: 96,
        },
        ...[
          [3, 352, 704],
          [4, 64, 416],
          [5, 256, 272],
          [6, 864, 272],
          [7, 768, 96],
        ].map(([id, x, y]) => ({
          height: 32,
          id,
          name: "checkpoint",
          opacity: 1,
          rotation: 0,
          type: "",
          visible: true,
          width: 16,
          x,
          y,
        })),
      ],
      opacity: 1,
      type: "objectgroup",
      visible: true,
      x: 0,
      y: 0,
    },
  ],
  nextlayerid: 3,
  nextobjectid: 8,
  orientation: "orthogonal",
  renderorder: "right-down",
  tiledversion: "1.12.2",
  tileheight: TILE_SIZE,
  tilesets: [
    {
      columns: 7,
      firstgid: 1,
      image: "../tilesets/poc-ground.png",
      imageheight: TILE_SIZE,
      imagewidth: 112,
      margin: 0,
      name: "poc-ground",
      spacing: 0,
      tilecount: 7,
      tileheight: TILE_SIZE,
      tilewidth: TILE_SIZE,
    },
  ],
  tilewidth: TILE_SIZE,
  type: "map",
  version: "1.10",
  width: WIDTH,
};

const outputUrl = new URL("../public/assets/maps/level6.json", import.meta.url);
await writeFile(fileURLToPath(outputUrl), `${JSON.stringify(map, null, 1)}\n`);
