import { isGroundPipeTileGid } from "../levels/tiles.ts";

/**
 * Editor GIDs are 0-16 plus pipe corners at 22-24 and quarters at 97-104.
 * GIDs 17-21 are runtime grass and vines and must never be persisted.
 */
export function isPersistableEditorGid(gid: number): boolean {
  if (!Number.isInteger(gid) || gid < 0) {
    return false;
  }
  if (gid <= 16) {
    return true;
  }
  return isGroundPipeTileGid(gid);
}

export function tileDataHasOnlyEditorGids(data: readonly number[]): boolean {
  return data.every(isPersistableEditorGid);
}
