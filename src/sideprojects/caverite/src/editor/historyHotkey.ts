export interface LevelHistoryHotkeyEvent {
  readonly key: string;
  readonly metaKey: boolean;
  readonly ctrlKey: boolean;
  readonly shiftKey?: boolean;
  readonly altKey?: boolean;
}

function isZKey(key: string): boolean {
  return key === "z" || key === "Z";
}

function hasPrimaryModifier(event: LevelHistoryHotkeyEvent): boolean {
  return event.metaKey || event.ctrlKey;
}

export function isLevelUndoHotkey(event: LevelHistoryHotkeyEvent): boolean {
  if (event.altKey === true || event.shiftKey === true) {
    return false;
  }
  return isZKey(event.key) && hasPrimaryModifier(event);
}

export function isLevelRedoHotkey(event: LevelHistoryHotkeyEvent): boolean {
  if (event.altKey === true || event.shiftKey !== true) {
    return false;
  }
  return isZKey(event.key) && hasPrimaryModifier(event);
}
