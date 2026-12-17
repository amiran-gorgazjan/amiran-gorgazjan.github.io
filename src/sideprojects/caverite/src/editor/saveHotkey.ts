export interface LevelSaveHotkeyEvent {
  readonly key: string;
  readonly metaKey: boolean;
  readonly ctrlKey: boolean;
  readonly altKey?: boolean;
}

export function isLevelSaveHotkey(event: LevelSaveHotkeyEvent): boolean {
  if (event.altKey === true) {
    return false;
  }
  if (event.key !== "s" && event.key !== "S") {
    return false;
  }
  return event.metaKey || event.ctrlKey;
}
