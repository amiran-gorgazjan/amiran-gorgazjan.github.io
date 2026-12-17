import {
  CRUMBLE_BLOCK_TILE_GID,
  GROUND_TILE_GID,
  GROUND_PIPE_TILE_GID,
  ICE_BLOCK_TILE_GID,
  SCAFFOLDING_TILE_GID,
  SPIKE_UP_TILE_GID,
  TREE_LEAVES_TILE_GID,
  TREE_TRUNK_TILE_GID,
} from "@/levels/tiles";

export const EDITOR_PALETTE = [
  {
    id: "cursor",
    label: "Cursor",
  },
  {
    id: "ground",
    gid: GROUND_TILE_GID,
    label: "Ground",
    localTileId: GROUND_TILE_GID - 1,
  },
  {
    id: "scaffolding",
    gid: SCAFFOLDING_TILE_GID,
    label: "Scaffolding",
    localTileId: SCAFFOLDING_TILE_GID - 1,
  },
  {
    id: "treeTrunk",
    gid: TREE_TRUNK_TILE_GID,
    label: "Tree trunk",
    localTileId: TREE_TRUNK_TILE_GID - 1,
  },
  {
    id: "treeLeaves",
    gid: TREE_LEAVES_TILE_GID,
    label: "Tree leaves",
    localTileId: TREE_LEAVES_TILE_GID - 1,
  },
  {
    id: "ice",
    gid: ICE_BLOCK_TILE_GID,
    label: "Ice block",
    localTileId: ICE_BLOCK_TILE_GID - 1,
  },
  {
    id: "crumble",
    gid: CRUMBLE_BLOCK_TILE_GID,
    label: "Crumble block",
    localTileId: CRUMBLE_BLOCK_TILE_GID - 1,
  },
  {
    id: "groundPipe",
    gid: GROUND_PIPE_TILE_GID,
    label: "Ground pipe",
    localTileId: GROUND_PIPE_TILE_GID - 1,
  },
  {
    id: "spike",
    gid: SPIKE_UP_TILE_GID,
    label: "Spike",
    localTileId: SPIKE_UP_TILE_GID - 1,
  },
  {
    id: "spring",
    label: "Spring",
  },
  {
    id: "manhole",
    label: "Manhole",
  },
  {
    id: "enemy",
    label: "Enemy",
  },
] as const;

export type EditorToolId = (typeof EDITOR_PALETTE)[number]["id"];
export type EditorTileToolId = Exclude<EditorToolId, "cursor" | "spring" | "manhole" | "enemy">;
export type EditorObjectToolId = Extract<EditorToolId, "spring" | "manhole" | "enemy">;

export function isEditorTileTool(
  toolId: EditorToolId,
): toolId is EditorTileToolId {
  return (
    toolId === "ground" ||
    toolId === "scaffolding" ||
    toolId === "treeTrunk" ||
    toolId === "treeLeaves" ||
    toolId === "ice" ||
    toolId === "crumble" ||
    toolId === "groundPipe" ||
    toolId === "spike"
  );
}

export function isEditorObjectTool(
  toolId: EditorToolId,
): toolId is EditorObjectToolId {
  return toolId === "spring" || toolId === "manhole" || toolId === "enemy";
}

export function editorToolGid(toolId: EditorTileToolId): number {
  for (const tool of EDITOR_PALETTE) {
    if (tool.id === toolId && "gid" in tool) {
      return tool.gid;
    }
  }
  throw new Error(`Unknown editor tool: ${toolId}`);
}
