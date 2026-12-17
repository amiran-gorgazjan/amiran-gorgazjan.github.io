import Phaser from "phaser";

import {
  createPhaserMusicPlayer,
  createPhaserSoundPlayer,
  type SoundPlayer,
} from "@/audio";
import {
  clearPendingEditorLevel,
  createLevelMap,
  PENDING_EDITOR_LEVEL_NEWEST,
  rememberPendingEditorLevel,
} from "@/editor";
import { LEVEL_IDS, LEVELS, type LevelId } from "@/game/levels";
import { addCenteredLabel } from "@/scenes/addCenteredLabel";
import { GameScene } from "@/scenes/GameScene";

const LEVEL_OPTION_COLUMNS = 3;
const LEVEL_OPTION_ROW_SPACING = 36;
const CREATE_BUTTON_WIDTH = 180;
const CREATE_BUTTON_HEIGHT = 28;

export interface MenuSceneData {
  readonly message?: string;
}

interface MenuKeys {
  readonly up: Phaser.Input.Keyboard.Key;
  readonly down: Phaser.Input.Keyboard.Key;
  readonly confirm: Phaser.Input.Keyboard.Key;
}

function keyboardFor(scene: Phaser.Scene): Phaser.Input.Keyboard.KeyboardPlugin {
  if (scene.input.keyboard === null) {
    throw new Error("Keyboard input is unavailable");
  }
  return scene.input.keyboard;
}

export class MenuScene extends Phaser.Scene {
  public static readonly KEY = "MenuScene";

  private message = "";
  private selectedIndex = 0;
  private optionLabels: Phaser.GameObjects.Text[] = [];
  private createButton!: Phaser.GameObjects.Rectangle;
  private createButtonLabel!: Phaser.GameObjects.Text;
  private statusLabel!: Phaser.GameObjects.Text;
  private keys!: MenuKeys;
  private soundPlayer!: SoundPlayer;
  private creating = false;

  public constructor() {
    super(MenuScene.KEY);
  }

  public init(data: MenuSceneData = {}): void {
    this.message = data.message ?? "";
    this.selectedIndex = 0;
    this.creating = false;
  }

  public create(): void {
    this.soundPlayer = createPhaserSoundPlayer(this.sound);
    // Safety net: any path into the menu leaves gameplay BGM behind.
    createPhaserMusicPlayer(this.sound).stop();
    this.cameras.main.setBackgroundColor("#10131a");
    addCenteredLabel(this, "Caverite", { y: 42, fontSize: "36px" });
    addCenteredLabel(
      this,
      "Arrow keys: move (hold toward a wall to slide)\nZ + toward wall: grab/climb (uses stamina)\nUp/Down while grabbing: climb\nX: dash\nC: jump / wall-jump / climb-jump\nEsc: return to menu",
      { y: 128, color: "#b9c0d4", fontSize: "15px" },
    );

    const optionsStartY = this.message !== "" ? 248 : 220;
    if (this.message !== "") {
      addCenteredLabel(this, this.message, {
        y: 208,
        color: "#ffd166",
        fontSize: "22px",
      });
    }

    this.optionLabels = LEVEL_IDS.map((levelId, index) =>
      this.createLevelOption(levelId, index, optionsStartY),
    );
    this.statusLabel = addCenteredLabel(this, "", {
      y: this.scale.height - 56,
      color: "#ffd166",
      fontSize: "14px",
    });
    if (import.meta.env.DEV) this.createCreateButton();
    this.renderSelection();

    const keyboard = keyboardFor(this);
    this.keys = {
      up: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
      down: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
      confirm: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER),
    };
  }

  public override update(): void {
    if (this.creating) {
      return;
    }
    if (Phaser.Input.Keyboard.JustDown(this.keys.up)) {
      this.selectOffset(-1);
    } else if (Phaser.Input.Keyboard.JustDown(this.keys.down)) {
      this.selectOffset(1);
    }

    if (Phaser.Input.Keyboard.JustDown(this.keys.confirm)) {
      if (this.selectedIndex === this.createOptionIndex()) {
        void this.createNewLevel();
        return;
      }
      this.startLevel(LEVEL_IDS[this.selectedIndex] ?? LEVEL_IDS[0]);
    }
  }

  private createOptionIndex(): number {
    return LEVEL_IDS.length;
  }

  private optionCount(): number {
    return LEVEL_IDS.length + Number(import.meta.env.DEV);
  }

  private createLevelOption(
    levelId: LevelId,
    index: number,
    startY: number,
  ): Phaser.GameObjects.Text {
    const column = index % LEVEL_OPTION_COLUMNS;
    const row = Math.floor(index / LEVEL_OPTION_COLUMNS);
    const label = addCenteredLabel(this, `Start ${LEVELS[levelId].title}`, {
      y: startY + row * LEVEL_OPTION_ROW_SPACING,
      fontSize: "18px",
    })
      .setX(
        (this.scale.width * (column + 0.5)) / LEVEL_OPTION_COLUMNS,
      )
      .setInteractive({ useHandCursor: true });

    label.on("pointerover", () => {
      if (this.creating || this.selectedIndex === index) {
        return;
      }
      this.selectedIndex = index;
      this.soundPlayer.play("menuNavigate");
      this.renderSelection();
    });
    label.on("pointerdown", () => {
      if (!this.creating) {
        this.startLevel(levelId);
      }
    });
    return label;
  }

  private createCreateButton(): void {
    const x = this.scale.width / 2;
    const y = this.scale.height - 28;
    this.createButton = this.add
      .rectangle(x, y, CREATE_BUTTON_WIDTH, CREATE_BUTTON_HEIGHT, 0x222936)
      .setStrokeStyle(1, 0x768096)
      .setInteractive({ useHandCursor: true });
    this.createButtonLabel = this.add
      .text(x, y, "Create new level", {
        color: "#f5f7ff",
        fontFamily: "system-ui, sans-serif",
        fontSize: "16px",
      })
      .setOrigin(0.5);

    this.createButton.on("pointerover", () => {
      if (this.creating || this.selectedIndex === this.createOptionIndex()) {
        return;
      }
      this.selectedIndex = this.createOptionIndex();
      this.soundPlayer.play("menuNavigate");
      this.renderSelection();
    });
    this.createButton.on("pointerdown", () => {
      void this.createNewLevel();
    });
  }

  private selectOffset(offset: number): void {
    const optionCount = this.optionCount();
    this.selectedIndex =
      (this.selectedIndex + offset + optionCount) % optionCount;
    this.soundPlayer.play("menuNavigate");
    this.renderSelection();
  }

  private renderSelection(): void {
    this.optionLabels.forEach((label, index) => {
      label.setText(
        `${index === this.selectedIndex ? "▶" : " "} Start ${
          LEVELS[LEVEL_IDS[index] ?? LEVEL_IDS[0]].title
        }`,
      );
      label.setColor(index === this.selectedIndex ? "#ffd166" : "#f5f7ff");
    });
    if (!import.meta.env.DEV) return;
    const createSelected = this.selectedIndex === this.createOptionIndex();
    this.createButton.setStrokeStyle(1, createSelected ? 0xfde68a : 0x768096);
    this.createButtonLabel.setColor(createSelected ? "#ffd166" : "#f5f7ff");
    this.createButtonLabel.setText(
      this.creating ? "Creating…" : "Create new level",
    );
  }

  private startLevel(levelId: LevelId): void {
    this.soundPlayer.play("menuConfirm");
    this.scene.start(GameScene.KEY, { levelId });
  }

  private async createNewLevel(): Promise<void> {
    if (this.creating) {
      return;
    }
    this.creating = true;
    this.soundPlayer.play("menuConfirm");
    this.statusLabel.setText("");
    this.renderSelection();
    rememberPendingEditorLevel(PENDING_EDITOR_LEVEL_NEWEST);
    const result = await createLevelMap();
    if (!this.sys.isActive()) {
      return;
    }
    if (!result.ok) {
      clearPendingEditorLevel();
      this.creating = false;
      this.statusLabel.setText(result.message);
      this.renderSelection();
      return;
    }
    rememberPendingEditorLevel(result.mapUrl);
    window.location.reload();
  }
}
