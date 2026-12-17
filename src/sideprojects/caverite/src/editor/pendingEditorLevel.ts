import { isLevelMapUrl } from "@/editor/mapUrl";

export const PENDING_EDITOR_LEVEL_KEY = "caverite.pendingEditorLevel";
export const PENDING_EDITOR_LEVEL_NEWEST = "newest";

export type PendingEditorLevel = string;

function storageOrNull(storage: Storage | undefined): Storage | null {
  return storage ?? (typeof sessionStorage === "undefined" ? null : sessionStorage);
}

export function rememberPendingEditorLevel(
  value: PendingEditorLevel,
  storage?: Storage,
): void {
  storageOrNull(storage)?.setItem(PENDING_EDITOR_LEVEL_KEY, value);
}

export function clearPendingEditorLevel(storage?: Storage): void {
  storageOrNull(storage)?.removeItem(PENDING_EDITOR_LEVEL_KEY);
}

export function takePendingEditorLevel(storage?: Storage): string | null {
  const store = storageOrNull(storage);
  if (store === null) {
    return null;
  }
  const value = store.getItem(PENDING_EDITOR_LEVEL_KEY);
  store.removeItem(PENDING_EDITOR_LEVEL_KEY);
  if (value === null) {
    return null;
  }
  if (value === PENDING_EDITOR_LEVEL_NEWEST || isLevelMapUrl(value)) {
    return value;
  }
  return null;
}

export function resolvePendingEditorLevelId<Id extends number>(
  pending: string | null,
  options: {
    readonly newestId: Id | undefined;
    readonly idForMapUrl: (mapUrl: string) => Id | undefined;
  },
): Id | undefined {
  if (pending === null) {
    return undefined;
  }
  if (pending === PENDING_EDITOR_LEVEL_NEWEST) {
    return options.newestId;
  }
  return options.idForMapUrl(pending);
}
