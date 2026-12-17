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

const ROWS = 10;
const pages: LevelId[][] = [];
for (const id of LEVEL_IDS) {
  const page = pages.at(-1);
  if (!page || page.length >= ROWS * 2 || LEVELS[page[0]!].chapter !== LEVELS[id].chapter) {
    pages.push([id]);
  } else {
    page.push(id);
  }
}
const CREATE_BUTTON_WIDTH = 180;
const CREATE_BUTTON_HEIGHT = 28;

export interface MenuSceneData {
  readonly levelId?: LevelId;
  readonly message?: string;
}

interface MenuKeys {
  readonly left: Phaser.Input.Keyboard.Key;
  readonly right: Phaser.Input.Keyboard.Key;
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
  private page = 0;
  private heading!: Phaser.GameObjects.Text;
  private get ids(): LevelId[] {
    return pages[this.page]!;
  }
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
    const id = data.levelId ?? LEVEL_IDS[0];
    this.page = pages.findIndex((ids) => ids.includes(id));
    this.selectedIndex = this.ids.indexOf(id);
    this.creating = false;
  }

  public create(): void {
    this.soundPlayer = createPhaserSoundPlayer(this.sound);
    // Safety net: any path into the menu leaves gameplay BGM behind.
    createPhaserMusicPlayer(this.sound).stop();
    this.cameras.main.setBackgroundColor("#10131a");
    addCenteredLabel(this, "Caverite", { y: 32, fontSize: "32px" });
    this.heading = addCenteredLabel(this, "", { y: 83, fontSize: "22px", color: "#98ddc4" });
    for (const direction of [-1, 1]) {
      addCenteredLabel(this, direction < 0 ? "◀" : "▶", { y: 83, fontSize: "22px" })
        .setX(this.scale.width / 2 + direction * 212)
        .setInteractive({ useHandCursor: true })
        .on("pointerdown", () => this.changePage(direction));
    }
    addCenteredLabel(this, "← →  Chapter      ↑ ↓  Level      Enter  Play      Esc  Menu", {
      y: 447, fontSize: "15px", color: "#b9c0d4",
    });
    this.optionLabels = [];
    this.showPage();
    this.statusLabel = addCenteredLabel(this, this.message, {
      y: this.scale.height - 56,
      color: "#ffd166",
      fontSize: "14px",
    });
    if (import.meta.env.DEV) this.createCreateButton();
    this.renderSelection();

    const keyboard = keyboardFor(this);
    this.keys = {
      left: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
      right: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
      up: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
      down: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
      confirm: keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER),
    };
  }

  public override update(): void {
    if (this.creating) {
      return;
    }
    if (Phaser.Input.Keyboard.JustDown(this.keys.left)) {
      this.changePage(-1);
    } else if (Phaser.Input.Keyboard.JustDown(this.keys.right)) {
      this.changePage(1);
    } else if (Phaser.Input.Keyboard.JustDown(this.keys.up)) {
      this.selectOffset(-1);
    } else if (Phaser.Input.Keyboard.JustDown(this.keys.down)) {
      this.selectOffset(1);
    }

    if (Phaser.Input.Keyboard.JustDown(this.keys.confirm)) {
      if (this.selectedIndex === this.createOptionIndex()) {
        void this.createNewLevel();
        return;
      }
      this.startLevel(this.ids[this.selectedIndex] ?? LEVEL_IDS[0]);
    }
  }

  private createOptionIndex(): number {
    return this.ids.length;
  }

  private optionCount(): number {
    return this.ids.length + Number(import.meta.env.DEV);
  }

  private changePage(offset: number): void {
    if (this.creating) return;
    this.statusLabel.setText("");
    this.page = (this.page + offset + pages.length) % pages.length;
    this.selectedIndex = 0;
    this.soundPlayer.play("menuNavigate");
    this.showPage();
    this.renderSelection();
  }

  private showPage(): void {
    const chapter = LEVELS[this.ids[0]!].chapter;
    const subtitle = chapter === 1 ? "The Timber Line" : "Test Grounds";
    this.heading.setText(`Chapter ${chapter}   /   ${subtitle}`);
    for (const label of this.optionLabels) label.destroy();
    this.optionLabels = this.ids.map((id, index) => this.createLevelOption(id, index));
  }

  private createLevelOption(levelId: LevelId, index: number): Phaser.GameObjects.Text {
    const column = Math.floor(index / ROWS);
    const label = addCenteredLabel(this, "", {
      y: 132 + (index % ROWS) * 31,
      fontSize: "18px",
    })
      .setOrigin(0, 0.5)
      .setX(this.ids.length <= ROWS ? 410 : 148 + column * 370)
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
      const selected = index === this.selectedIndex;
      label.setText(`${selected ? "▶" : " "}  ${LEVELS[this.ids[index]!].label}`);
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
