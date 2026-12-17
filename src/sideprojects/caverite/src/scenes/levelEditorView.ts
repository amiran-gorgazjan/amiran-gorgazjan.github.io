import Phaser from "phaser";

import {
  EDITOR_PALETTE,
  isBrushableEditorTool,
  type EditorToolId,
  type LevelEditorState,
} from "@/editor";
import { EDITOR_TILES_KEY } from "@/game/levels";

const HUD_FONT = "system-ui, sans-serif";
const SLOT_SIZE = 36;
const SLOT_GAP = 6;
const SELECTED_COLOR = 0xfde68a;
const IDLE_COLOR = 0x768096;
const CURSOR_ICON_KEY = "editor-cursor-icon";
const SPRING_ICON_KEY = "editor-spring-icon";
const ENEMY_ICON_KEY = "editor-enemy-icon";

export interface LevelEditorView {
  readonly objects: readonly Phaser.GameObjects.GameObject[];
  sync(editor: LevelEditorState): void;
  blocksPointer(pointer: Phaser.Input.Pointer): boolean;
  setSaveStatus(message: string): void;
}

function ensureCursorIcon(scene: Phaser.Scene): void {
  if (scene.textures.exists(CURSOR_ICON_KEY)) {
    return;
  }

  const graphics = scene.add.graphics();
  graphics.fillStyle(0xf5f7ff);
  graphics.lineStyle(1, 0x1a1d27);
  graphics.beginPath();
  graphics.moveTo(1.5, 1.5);
  graphics.lineTo(1.5, 14);
  graphics.lineTo(4.5, 11);
  graphics.lineTo(7, 16.5);
  graphics.lineTo(9, 15.5);
  graphics.lineTo(6.4, 10);
  graphics.lineTo(11.5, 10);
  graphics.closePath();
  graphics.fillPath();
  graphics.strokePath();
  graphics.generateTexture(CURSOR_ICON_KEY, 16, 18);
  graphics.destroy();
}

function ensureSpringIcon(scene: Phaser.Scene): void {
  if (scene.textures.exists(SPRING_ICON_KEY)) {
    return;
  }

  const graphics = scene.add.graphics();
  graphics.fillStyle(0xc89a5e, 1);
  graphics.fillRect(1, 1, 18, 4);
  graphics.fillRect(1, 13, 18, 4);
  graphics.lineStyle(1, 0x2a1f14, 1);
  graphics.strokeRect(1, 1, 18, 4);
  graphics.strokeRect(1, 13, 18, 4);
  graphics.lineStyle(2, 0x9aa0a6, 1);
  graphics.lineBetween(5, 5, 5, 13);
  graphics.lineBetween(10, 5, 10, 13);
  graphics.lineBetween(15, 5, 15, 13);
  graphics.generateTexture(SPRING_ICON_KEY, 20, 18);
  graphics.destroy();
}

function ensureEnemyIcon(scene: Phaser.Scene): void {
  if (scene.textures.exists(ENEMY_ICON_KEY)) {
    return;
  }

  const graphics = scene.add.graphics();
  graphics.fillStyle(0xef4444, 1);
  graphics.fillRect(1, 1, 18, 18);
  graphics.lineStyle(1, 0xffc4c4, 1);
  graphics.strokeRect(1, 1, 18, 18);
  graphics.fillStyle(0xffffff, 1);
  graphics.fillCircle(14, 6, 2.5);
  graphics.lineStyle(1, 0x1f2937, 1);
  graphics.strokeCircle(14, 6, 2.5);
  graphics.lineStyle(2, 0xfde68a, 1);
  graphics.lineBetween(2, 16, 18, 16);
  graphics.fillStyle(0xfde68a, 1);
  graphics.fillCircle(2, 16, 2);
  graphics.fillCircle(18, 16, 2);
  graphics.generateTexture(ENEMY_ICON_KEY, 20, 20);
  graphics.destroy();
}

export function createLevelEditorView(
  scene: Phaser.Scene,
  editor: LevelEditorState,
  handlers: {
    readonly onToggle: () => void;
    readonly onSelectTool: (toolId: EditorToolId) => void;
  },
): LevelEditorView {
  ensureCursorIcon(scene);
  ensureSpringIcon(scene);
  ensureEnemyIcon(scene);
  const { width, height } = scene.scale;
  const objects: Phaser.GameObjects.GameObject[] = [];

  const button = scene.add
    .rectangle(width - 8, 8, 92, 18, 0x222936)
    .setOrigin(1, 0)
    .setStrokeStyle(1, IDLE_COLOR)
    .setScrollFactor(0)
    .setDepth(12)
    .setInteractive({ useHandCursor: true });
  const buttonLabel = scene.add
    .text(width - 54, 17, "Edit level", {
      color: "#f5f7ff",
      fontFamily: HUD_FONT,
      fontSize: "9px",
    })
    .setOrigin(0.5)
    .setScrollFactor(0)
    .setDepth(13);
  const saveStatus = scene.add
    .text(width - 8, 30, "", {
      color: "#fde68a",
      fontFamily: HUD_FONT,
      fontSize: "9px",
    })
    .setOrigin(1, 0)
    .setScrollFactor(0)
    .setDepth(12);

  if (import.meta.env.DEV) {
    button.on("pointerdown", handlers.onToggle);
  } else {
    button.disableInteractive().setVisible(false);
    buttonLabel.setVisible(false);
  }
  objects.push(button, buttonLabel, saveStatus);

  const slotCount = EDITOR_PALETTE.length;
  const barWidth = slotCount * SLOT_SIZE + (slotCount - 1) * SLOT_GAP + 16;
  const barHeight = SLOT_SIZE + 32;
  const barX = width / 2;
  const barY = height - 10;
  const bar = scene.add
    .rectangle(barX, barY, barWidth, barHeight, 0x222936, 0.94)
    .setOrigin(0.5, 1)
    .setStrokeStyle(1, IDLE_COLOR)
    .setScrollFactor(0)
    .setDepth(12)
    .setInteractive();
  const hint = scene.add
    .text(
      barX,
      barY - 6,
      "1–9,0 select  ·  LMB paint/move/place  ·  RMB erase/delete  ·  WASD fly  ·  cursor drag selects, Shift+drag adds, drag selection moves\n⌘/Ctrl+click rotate (spike/pipe/spring)  ·  ⌘/Ctrl+drag enemy route  ·  drag route tips  ·  scroll brush size  ·  ⌘/Ctrl+S save",
      {
        color: "#b9c0d4",
        fontFamily: HUD_FONT,
        fontSize: "8px",
        align: "center",
      },
    )
    .setOrigin(0.5, 1)
    .setScrollFactor(0)
    .setDepth(13);
  const brushLabel = scene.add
    .text(barX, barY - barHeight - 4, "", {
      color: "#fde68a",
      fontFamily: HUD_FONT,
      fontSize: "8px",
      align: "center",
    })
    .setOrigin(0.5, 1)
    .setScrollFactor(0)
    .setDepth(13);
  const hotbarVisible: Array<
    Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle | Phaser.GameObjects.Text
  > = [bar, hint, brushLabel];

  const slotStartsX = barX - barWidth / 2 + 8 + SLOT_SIZE / 2;
  const slotY = barY - 24 - SLOT_SIZE / 2;
  const slots: Phaser.GameObjects.Rectangle[] = [];

  EDITOR_PALETTE.forEach((tool, index) => {
    const x = slotStartsX + index * (SLOT_SIZE + SLOT_GAP);
    const slot = scene.add
      .rectangle(x, slotY, SLOT_SIZE, SLOT_SIZE, 0x10131a)
      .setStrokeStyle(1, IDLE_COLOR)
      .setScrollFactor(0)
      .setDepth(13)
      .setInteractive({ useHandCursor: true });
    const icon =
      "localTileId" in tool
        ? scene.add
            .image(x, slotY - 2, EDITOR_TILES_KEY, tool.localTileId)
            .setDisplaySize(20, 20)
            .setScrollFactor(0)
            .setDepth(14)
        : tool.id === "spring"
          ? scene.add
              .image(x, slotY - 2, SPRING_ICON_KEY)
              .setDisplaySize(20, 18)
              .setScrollFactor(0)
              .setDepth(14)
          : tool.id === "enemy"
            ? scene.add
                .image(x, slotY - 2, ENEMY_ICON_KEY)
                .setDisplaySize(20, 20)
                .setScrollFactor(0)
                .setDepth(14)
          : scene.add
              .image(x, slotY - 2, CURSOR_ICON_KEY)
              .setDisplaySize(14, 16)
              .setScrollFactor(0)
              .setDepth(14);
    const hotkey = index < 9 ? `${index + 1}` : "0";
    const label = scene.add
      .text(x, slotY + SLOT_SIZE / 2 - 7, `${hotkey} ${tool.label}`, {
        color: "#f5f7ff",
        fontFamily: HUD_FONT,
        fontSize: "7px",
        align: "center",
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(14);
    slot.on("pointerdown", () => {
      handlers.onSelectTool(tool.id);
    });
    slots.push(slot);
    hotbarVisible.push(slot, icon, label);
  });
  objects.push(...hotbarVisible);

  const view: LevelEditorView = {
    objects,
    sync(nextEditor: LevelEditorState): void {
      buttonLabel.setText(nextEditor.enabled ? "Stop editing" : "Edit level");
      button.setStrokeStyle(1, nextEditor.enabled ? SELECTED_COLOR : IDLE_COLOR);
      for (const object of hotbarVisible) {
        object.setVisible(nextEditor.enabled);
      }
      if (nextEditor.enabled && isBrushableEditorTool(nextEditor.selectedToolId)) {
        brushLabel.setText(
          `Brush ${nextEditor.brushSize}×${nextEditor.brushSize} · scroll to resize`,
        );
        brushLabel.setVisible(true);
      } else {
        brushLabel.setText("");
        brushLabel.setVisible(false);
      }
      for (const slot of slots) {
        if (nextEditor.enabled) {
          slot.setInteractive({ useHandCursor: true });
        } else {
          slot.disableInteractive();
        }
      }
      if (nextEditor.enabled) {
        bar.setInteractive();
      } else {
        bar.disableInteractive();
      }
      EDITOR_PALETTE.forEach((tool, index) => {
        const slot = slots[index];
        if (slot === undefined) {
          return;
        }
        slot.setStrokeStyle(
          1,
          nextEditor.selectedToolId === tool.id ? SELECTED_COLOR : IDLE_COLOR,
        );
      });
    },
    blocksPointer(pointer: Phaser.Input.Pointer): boolean {
      if (button.visible && button.getBounds().contains(pointer.x, pointer.y)) {
        return true;
      }
      if (saveStatus.getBounds().contains(pointer.x, pointer.y)) {
        return true;
      }
      if (brushLabel.visible && brushLabel.getBounds().contains(pointer.x, pointer.y)) {
        return true;
      }
      return bar.visible && bar.getBounds().contains(pointer.x, pointer.y);
    },
    setSaveStatus(message: string): void {
      saveStatus.setText(message);
    },
  };

  view.sync(editor);
  return view;
}
