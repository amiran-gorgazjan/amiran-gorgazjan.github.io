export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

export interface Rect extends Vec2 {
  readonly width: number;
  readonly height: number;
}

export interface TileLayerData {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly data: readonly number[];
}

export interface LevelTileset {
  readonly name: string;
  readonly image: string;
  readonly firstGid: number;
  readonly tileWidth: number;
  readonly tileHeight: number;
  readonly columns: number;
}

export interface SignMarker {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly text: string;
}

/**
 * Trigger zone authored as a rectangle (typically 16×32). `respawn` is a
 * standing player origin at the bottom of the zone.
 */
export interface CheckpointMarker extends Rect {
  readonly respawn: Vec2;
}

/** Connected crumble tiles that activate and disappear as one platform. */
export interface CrumblePlatformData {
  readonly tiles: readonly Rect[];
}

/** A collectible key paired with the solid lock it opens. */
export interface KeyDoorData {
  /** Center position of the key before collection. */
  readonly key: Vec2;
  readonly door: Rect;
}

/** A fixed patrol route authored as an object-linked Tiled polyline. */
export interface EnemyData {
  /** Tile-center world positions visited in order, then in reverse. */
  readonly waypoints: readonly Vec2[];
}

/** Bounce direction of a wooden spring pad. Up pushes up; sides push away + up. */
export type SpringDirection = "up" | "left" | "right";

/** A 2-block-wide bounce pad authored as a `spring` rectangle object. */
export interface SpringData extends Rect {
  readonly direction: SpringDirection;
}

/** A 2-tiles-wide, half-tile-tall lid authored as a `manholeCover` rectangle. */
export type ManholeCoverData = Rect;

export interface LevelData {
  /** World width in pixels. */
  readonly width: number;
  /** World height in pixels. */
  readonly height: number;
  readonly tileSize: number;
  /** All collidable terrain, including Ice Blocks. Tree leaves are not solids. */
  readonly solids: readonly Rect[];
  /** Ice-only collision rectangles used to derive contact behavior by face. */
  readonly iceBlocks: readonly Rect[];
  /** Merged tree-leaf volumes the player can occupy. */
  readonly leafTiles: readonly Rect[];
  /** Four-way-connected crumble tiles, grouped into independently timed platforms. */
  readonly crumblePlatforms: readonly CrumblePlatformData[];
  /** Key/lock pairs in entity-layer order. */
  readonly keyDoors: readonly KeyDoorData[];
  /** Fixed-route enemies in entity-layer order. */
  readonly enemies: readonly EnemyData[];
  /** Bounce pads in entity-layer order. */
  readonly springs: readonly SpringData[];
  /** Manhole lids in entity-layer order (thin solids, dash-through vertically). */
  readonly manholeCovers: readonly ManholeCoverData[];
  readonly signs: readonly SignMarker[];
  /** One-hit-kill hazard AABBs (from spike tiles). */
  readonly spikes: readonly Rect[];
  readonly checkpoints: readonly CheckpointMarker[];
  /** Standing player origin derived from the authored spawn rectangle. */
  readonly spawn: Vec2;
  readonly goal: Rect;
  readonly tileLayer: TileLayerData;
  readonly tileset: LevelTileset;
}

export interface TiledProperty {
  readonly name: string;
  readonly type?: string;
  readonly value: string | number | boolean;
}

export interface TiledObject {
  readonly id: number;
  readonly name: string;
  readonly type?: string;
  readonly x: number;
  readonly y: number;
  readonly width?: number;
  readonly height?: number;
  readonly point?: boolean;
  readonly polyline?: readonly Vec2[];
  readonly properties?: readonly TiledProperty[];
}

export interface TiledTileLayer {
  readonly id: number;
  readonly name: string;
  readonly type: "tilelayer";
  readonly width: number;
  readonly height: number;
  readonly data: readonly number[];
}

export interface TiledObjectLayer {
  readonly id: number;
  readonly name: string;
  readonly type: "objectgroup";
  readonly objects: readonly TiledObject[];
}

export type TiledLayer = TiledTileLayer | TiledObjectLayer;

export interface TiledTileset {
  readonly firstgid: number;
  readonly name: string;
  readonly image: string;
  readonly tilewidth: number;
  readonly tileheight: number;
  readonly columns: number;
}

export interface TiledMapJson {
  readonly orientation: string;
  readonly width: number;
  readonly height: number;
  readonly tilewidth: number;
  readonly tileheight: number;
  readonly layers: readonly TiledLayer[];
  readonly tilesets: readonly TiledTileset[];
}
