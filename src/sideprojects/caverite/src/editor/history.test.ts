import { describe, expect, it } from "vitest";

import {
  applyCommand,
  commitObjectPatches,
  commitPatches,
  createEditorHistory,
  historyIsDirty,
  markHistorySaved,
  recordPatch,
  redoHistory,
  revertCommand,
  undoHistory,
} from "@/editor/history";

describe("recordPatch", () => {
  it("records a cell change and keeps the original from when the same cell is patched again", () => {
    const first = recordPatch([], 3, 0, 1);
    const second = recordPatch(first, 3, 1, 2);
    expect(second).toEqual([{ index: 3, from: 0, to: 2 }]);
  });

  it("drops a patch that returns a cell to its original gid", () => {
    const painted = recordPatch([], 3, 0, 1);
    expect(recordPatch(painted, 3, 1, 0)).toEqual([]);
  });

  it("ignores a no-op from-to pair", () => {
    expect(recordPatch([], 3, 1, 1)).toEqual([]);
  });
});

describe("editor command history", () => {
  it("undoes and redoes committed patches", () => {
    const history = commitPatches(createEditorHistory(), [
      { index: 0, from: 0, to: 1 },
      { index: 1, from: 0, to: 1 },
    ]);
    const tiles = [1, 1, 0];

    const undone = undoHistory(history);
    expect(undone).not.toBeNull();
    if (undone === null || undone.command.kind !== "tiles") {
      return;
    }
    expect(revertCommand(tiles, undone.command)).toEqual([0, 0, 0]);

    const redone = redoHistory(undone.history);
    expect(redone).not.toBeNull();
    if (redone === null || redone.command.kind !== "tiles") {
      return;
    }
    expect(applyCommand([0, 0, 0], redone.command)).toEqual([1, 1, 0]);
  });

  it("clears redo when a new command is committed", () => {
    const first = commitPatches(createEditorHistory(), [
      { index: 0, from: 0, to: 1 },
    ]);
    const undone = undoHistory(first);
    expect(undone).not.toBeNull();
    if (undone === null) {
      return;
    }
    const branched = commitPatches(undone.history, [
      { index: 1, from: 0, to: 2 },
    ]);
    expect(redoHistory(branched)).toBeNull();
    expect(undoHistory(branched)?.command).toEqual({
      id: 2,
      kind: "tiles",
      patches: [{ index: 1, from: 0, to: 2 }],
    });
  });

  it("tracks dirty relative to the saved command, including after a branch", () => {
    const empty = createEditorHistory();
    expect(historyIsDirty(empty)).toBe(false);

    const painted = commitPatches(empty, [{ index: 0, from: 0, to: 1 }]);
    expect(historyIsDirty(painted)).toBe(true);

    const saved = markHistorySaved(painted);
    expect(historyIsDirty(saved)).toBe(false);

    const undone = undoHistory(saved);
    expect(undone).not.toBeNull();
    if (undone === null) {
      return;
    }
    expect(historyIsDirty(undone.history)).toBe(true);
    expect(historyIsDirty(redoHistory(undone.history)?.history ?? empty)).toBe(
      false,
    );

    const branched = commitPatches(undone.history, [
      { index: 2, from: 0, to: 3 },
    ]);
    expect(historyIsDirty(branched)).toBe(true);
    expect(historyIsDirty(undoHistory(branched)?.history ?? empty)).toBe(true);
  });

  it("stores a map extent on a tile command", () => {
    const history = commitPatches(
      createEditorHistory(),
      [{ index: 5, from: 0, to: 1 }],
      {
        fromWidth: 2,
        fromHeight: 2,
        toWidth: 3,
        toHeight: 2,
        padLeft: 0,
        padTop: 0,
      },
    );
    expect(undoHistory(history)?.command).toMatchObject({
      kind: "tiles",
      patches: [{ index: 5, from: 0, to: 1 }],
      extent: {
        fromWidth: 2,
        fromHeight: 2,
        toWidth: 3,
        toHeight: 2,
        padLeft: 0,
        padTop: 0,
      },
    });
  });

  it("treats the empty history as saved after saving with no commands", () => {
    const saved = markHistorySaved(createEditorHistory());
    expect(saved).toEqual(createEditorHistory());
    expect(historyIsDirty(saved)).toBe(false);
  });
});

describe("object command history", () => {
  it("undoes and redoes committed object moves", () => {
    const history = commitObjectPatches(createEditorHistory(), [
      { objectId: 7, from: { x: 32, y: 32 }, to: { x: 48, y: 40 } },
    ]);
    const undone = undoHistory(history);
    expect(undone).not.toBeNull();
    if (undone === null || undone.command.kind !== "objects") {
      return;
    }
    expect(undone.command.patches).toEqual([
      { objectId: 7, from: { x: 32, y: 32 }, to: { x: 48, y: 40 } },
    ]);

    const redone = redoHistory(undone.history);
    expect(redone).not.toBeNull();
    if (redone === null || redone.command.kind !== "objects") {
      return;
    }
    expect(redone.command.patches[0]?.to).toEqual({ x: 48, y: 40 });
  });

  it("clears tile redo when an object command is committed", () => {
    const painted = commitPatches(createEditorHistory(), [
      { index: 0, from: 0, to: 1 },
    ]);
    const undone = undoHistory(painted);
    expect(undone).not.toBeNull();
    if (undone === null) {
      return;
    }
    const moved = commitObjectPatches(undone.history, [
      { objectId: 1, from: { x: 0, y: 0 }, to: { x: 8, y: 0 } },
    ]);
    expect(redoHistory(moved)).toBeNull();
    expect(undoHistory(moved)?.command.kind).toBe("objects");
  });
});
