import { GAME_PLAYER_CONFIG } from "@/game/playerConfig";
import normalizeWheel from "normalize-wheel-es";
import Phaser from "phaser";

import {
  applySoundCue,
  createPhaserMusicPlayer,
  createPhaserSoundPlayer,
  createSpeedLoopSyncState,
  soundCueForPlayerEvent,
  syncSpeedLoopVolumes,
  type MusicPlayer,
  type SoundPlayer,
  type SpeedLoopSyncState,
} from "@/audio";
import {
  changeEditorBrushSize,
  clickEditorEnemy,
  clickEditorManhole,
  clickEditorSpring,
  createLevelEditor,
  dragEditorEnemyRoute,
  dragEditorObject,
  dragEditorRouteVertex,
  dragEditorSelection,
  dragEditorSelectionMove,
  endEditorStroke,
  getEditorHoverPreview,
  isBrushableEditorTool,
  isLevelRedoHotkey,
  isLevelSaveHotkey,
  isLevelUndoHotkey,
  markEditorSaved,
  paintEditorWorld,
  redoEditor,
  saveLevelMap,
  selectEditorTool,
  selectionDragBounds,
  serializeEditorMap,
  toggleLevelEditor,
  undoEditor,
  EDITOR_PALETTE,
  type LevelEditorState,
} from "@/editor";
import {
  accumulateEditorBrushWheelStep,
  INITIAL_EDITOR_BRUSH_WHEEL_STATE,
  type EditorBrushWheelState,
} from "@/editor/editorBrushWheel";
import {
  listMapObjects,
  mapObjectDisplayRect,
  routeVertexWorldPositions,
} from "@/editor/objects";
import {
  activeCrumbleSolids,
  createCrumblePlatformStates,
  resetCrumblePlatformStates,
  updateCrumblePlatformStates,
  type CrumblePlatformState,
} from "@/game/crumblePlatforms";
import {
  addEnemyShots,
  createEnemyBulletSystemState,
  updateEnemyBullets,
  type EnemyBulletSystemState,
} from "@/game/enemyBullets";
import {
  resetEnemyStates,
  updateEnemies,
  type EnemyState,
} from "@/game/enemies";
import {
  evaluateEnemyVisions,
  type ReusableEnemyVisions,
} from "@/game/enemyVision";
import {
  collectLeafFoliageEmitters,
  createFoliageParticleSystemState,
  emitLeafOccupancyParticles,
  updateFoliageParticles,
  type FoliageParticleEmitter,
  type FoliageParticleSystemState,
} from "@/game/foliageParticles";
import {
  collectGrassTufts,
  reconcileGrassLeanStates,
  updateGrassLeanStates,
  type GrassTuft,
  type GrassTuftState,
} from "@/game/grassLean";
import {
  createKeyDoorState,
  keyDoorSolid,
  respawnKeyDoor,
  updateKeyDoor,
  type KeyDoorState,
} from "@/game/keyDoor";
import {
  createSpringStates,
  resetSpringStates,
  updateSprings,
  type SpringState,
} from "@/game/springs";
import {
  createManholeCoverStates,
  manholeCoverSolids,
  resetManholeCoverStates,
  updateManholeCoverStates,
  type ManholeCoverState,
} from "@/game/manholeCovers";
import {
  EDITOR_TILES_KEY,
  GOLDEN_KEY_TEXTURE_KEY,
  isLevelId,
  LEVEL_IDS,
  LEVELS,
  LOCKED_DOOR_TEXTURE_KEY,
  nextLevelId,
  TILESET_KEY,
  type LevelId,
} from "@/game/levels";
import {
  advancePlayerAnimationState,
  createPlayerAnimationState,
  selectPlayerAnimation,
  triggerPlayerHurt,
  type PlayerAnimationState,
} from "@/player/playerAnimation";
import {
  addTilemapDisplay,
  cachedTiledData,
  replaceCachedTiledData,
  syncEditedTilemapDisplay,
  TILESET_COSMETIC_VARIANTS,
  type LevelData,
  type TilemapDisplay,
  type Vec2,
} from "@/levels";
import {
  checkStamina,
  createPlayerInput,
  createPlayerState,
  createTailState,
  isTired,
  tailAnchorForStance,
  tailAnchorSolids,
  updatePlayer,
  updatePlayerFly,
  updateTailState,
  type PlayerInput,
  type PlayerState,
  type TailState,
} from "@/player";
import { rectsOverlap, type Solid } from "@/physics";
import {
  createPlayerCompositeView,
  syncPlayerCompositeView,
  type PlayerCompositeView,
} from "@/scenes/playerCompositeView";
import {
  createPlayerLeavesEyesView,
  syncPlayerLeavesEyesView,
  type PlayerLeavesEyesView,
} from "@/scenes/playerLeavesView";
import {
  createCrumblePlatformViews,
  destroyCrumblePlatformViews,
  syncCrumblePlatformViews,
  type CrumblePlatformView,
} from "@/scenes/crumblePlatformView";
import {
  createEnemyBulletView,
  type EnemyBulletView,
} from "@/scenes/enemyBulletView";
import { syncEnemyCombatViews } from "@/scenes/enemyCombatView";
import {
  createEnemyViews,
  destroyEnemyViews,
  enemyViewWorldObjects,
  type EnemyView,
} from "@/scenes/enemyView";
import {
  addInnerStrokedCircle,
  addInnerStrokedRectangle,
  type InnerStrokedShape,
} from "@/scenes/innerStrokedShape";
import {
  createKeyDoorViews,
  destroyKeyDoorViews,
  syncKeyDoorViews,
  type KeyDoorView,
} from "@/scenes/keyDoorView";
import {
  createFoliageParticleView,
  syncFoliageParticleView,
  type FoliageParticleView,
} from "@/scenes/foliageParticleView";
import {
  createGrassLeanView,
  destroyGrassLeanView,
  syncGrassLeanView,
  type GrassLeanView,
} from "@/scenes/grassLeanView";
import {
  LEVEL_BOUNDS_OUTLINE_DEPTH,
  syncLevelBoundsOutline,
} from "@/scenes/levelBoundsOutline";
import { createLevelEditorView, type LevelEditorView } from "@/scenes/levelEditorView";
import { MenuScene } from "@/scenes/MenuScene";
import {
  applyPlayerAnimation,
  createPlayerSpriteView,
  type PlayerSpriteView,
} from "@/scenes/playerSpriteView";
import {
  createSpringViews,
  destroySpringViews,
  syncSpringViews,
  type SpringView,
} from "@/scenes/springView";
import {
  createManholeCoverViews,
  destroyManholeCoverViews,
  syncManholeCoverViews,
  type ManholeCoverView,
} from "@/scenes/manholeCoverView";
import { addEveningGodRays } from "@/scenes/eveningGodRays";
import { addEveningParallax } from "@/scenes/eveningParallax";

export interface GameSceneData {
  readonly levelId?: LevelId;
  readonly startInEditor?: boolean;
}

const STAMINA_BAR_WIDTH = 78;
const STAMINA_BAR_HEIGHT = 4;
const PLAYER_COLOR = 0xff6b8a;
const PLAYER_OUTLINE_COLOR = 0xffd4dd;
const TIRED_FLASH_COLOR = 0xff0000;
/** Hitbox outlines are a debug aid; sprites deliberately overflow them. */
const HITBOX_DEBUG_ALPHA = 0.35;
const TIRED_FLASH_INTERVAL = 0.05;
const CHECKPOINT_COLOR = 0x7dd3fc;
const CHECKPOINT_ACTIVE_COLOR = 0xfde68a;
// Celeste shakes the camera for 0.2 seconds when a normal dash begins.
const DASH_CAMERA_SHAKE_DURATION_MS = 200;
const DASH_CAMERA_SHAKE_INTENSITY = 0.002;
const DOOR_CAMERA_SHAKE_DURATION_MS = 160;
const DOOR_CAMERA_SHAKE_INTENSITY = 0.0015;
const SPRING_CAMERA_SHAKE_DURATION_MS = 120;
const SPRING_CAMERA_SHAKE_INTENSITY = 0.001;
const SUPER_SPRING_CAMERA_SHAKE_DURATION_MS = 200;
const SUPER_SPRING_CAMERA_SHAKE_INTENSITY = 0.0025;
const PLAY_CAMERA_FOLLOW_LERP = 0.12;
const PLAY_CAMERA_ZOOM = 2;
const RESPAWN_CONTROL_LOCK_SECONDS = 0.6;
const LOCKED_PLAYER_INPUT: Readonly<PlayerInput> = {
  moveX: 0,
  moveY: 0,
  climbHeld: false,
  dashPressed: false,
  jumpPressed: false,
};

const EDITOR_TOOL_KEY_CODES = [
  Phaser.Input.Keyboard.KeyCodes.ONE,
  Phaser.Input.Keyboard.KeyCodes.TWO,
  Phaser.Input.Keyboard.KeyCodes.THREE,
  Phaser.Input.Keyboard.KeyCodes.FOUR,
  Phaser.Input.Keyboard.KeyCodes.FIVE,
  Phaser.Input.Keyboard.KeyCodes.SIX,
  Phaser.Input.Keyboard.KeyCodes.SEVEN,
  Phaser.Input.Keyboard.KeyCodes.EIGHT,
  Phaser.Input.Keyboard.KeyCodes.NINE,
  Phaser.Input.Keyboard.KeyCodes.ZERO,
] as const;

const GAMEPLAY_KEY_CODES = {
  left: Phaser.Input.Keyboard.KeyCodes.LEFT,
  right: Phaser.Input.Keyboard.KeyCodes.RIGHT,
  up: Phaser.Input.Keyboard.KeyCodes.UP,
  down: Phaser.Input.Keyboard.KeyCodes.DOWN,
  flyLeft: Phaser.Input.Keyboard.KeyCodes.A,
  flyRight: Phaser.Input.Keyboard.KeyCodes.D,
  flyUp: Phaser.Input.Keyboard.KeyCodes.W,
  flyDown: Phaser.Input.Keyboard.KeyCodes.S,
  climb: Phaser.Input.Keyboard.KeyCodes.Z,
  dash: Phaser.Input.Keyboard.KeyCodes.X,
  jump: Phaser.Input.Keyboard.KeyCodes.C,
  hitbox: Phaser.Input.Keyboard.KeyCodes.H,
  escape: Phaser.Input.Keyboard.KeyCodes.ESC,
} as const;

interface GameplayKeys {
  readonly left: Phaser.Input.Keyboard.Key;
  readonly right: Phaser.Input.Keyboard.Key;
  readonly up: Phaser.Input.Keyboard.Key;
  readonly down: Phaser.Input.Keyboard.Key;
  readonly flyLeft: Phaser.Input.Keyboard.Key;
  readonly flyRight: Phaser.Input.Keyboard.Key;
  readonly flyUp: Phaser.Input.Keyboard.Key;
  readonly flyDown: Phaser.Input.Keyboard.Key;
  readonly climb: Phaser.Input.Keyboard.Key;
  readonly dash: Phaser.Input.Keyboard.Key;
  readonly jump: Phaser.Input.Keyboard.Key;
  readonly hitbox: Phaser.Input.Keyboard.Key;
  readonly escape: Phaser.Input.Keyboard.Key;
}

function createGameplayKeys(scene: Phaser.Scene): GameplayKeys {
  const keyboard = scene.input.keyboard;
  if (keyboard === null) {
    throw new Error("Keyboard input is unavailable");
  }

  const key = (keyCode: number): Phaser.Input.Keyboard.Key =>
    keyboard.addKey(keyCode);
  return {
    left: key(GAMEPLAY_KEY_CODES.left),
    right: key(GAMEPLAY_KEY_CODES.right),
    up: key(GAMEPLAY_KEY_CODES.up),
    down: key(GAMEPLAY_KEY_CODES.down),
    flyLeft: key(GAMEPLAY_KEY_CODES.flyLeft),
    flyRight: key(GAMEPLAY_KEY_CODES.flyRight),
    flyUp: key(GAMEPLAY_KEY_CODES.flyUp),
    flyDown: key(GAMEPLAY_KEY_CODES.flyDown),
    climb: key(GAMEPLAY_KEY_CODES.climb),
    dash: key(GAMEPLAY_KEY_CODES.dash),
    jump: key(GAMEPLAY_KEY_CODES.jump),
    hitbox: key(GAMEPLAY_KEY_CODES.hitbox),
    escape: key(GAMEPLAY_KEY_CODES.escape),
  };
}

function readPlayerInput(keys: GameplayKeys): PlayerInput {
  return createPlayerInput({
    moveLeftHeld: keys.left.isDown,
    moveRightHeld: keys.right.isDown,
    moveUpHeld: keys.up.isDown,
    moveDownHeld: keys.down.isDown,
    climbHeld: keys.climb.isDown,
    jumpPressed: Phaser.Input.Keyboard.JustDown(keys.jump),
    dashPressed: Phaser.Input.Keyboard.JustDown(keys.dash),
  });
}

function readEditorFlyInput(keys: GameplayKeys): PlayerInput {
  return createPlayerInput({
    moveLeftHeld: keys.flyLeft.isDown,
    moveRightHeld: keys.flyRight.isDown,
    moveUpHeld: keys.flyUp.isDown,
    moveDownHeld: keys.flyDown.isDown,
    climbHeld: false,
    jumpPressed: false,
    dashPressed: false,
  });
}

function entityLayoutKey(level: LevelData): string {
  return JSON.stringify({
    spawn: level.spawn,
    goal: level.goal,
    checkpoints: level.checkpoints,
    keyDoors: level.keyDoors,
    enemies: level.enemies,
    springs: level.springs,
    manholeCovers: level.manholeCovers,
  });
}

function crumbleLayoutKey(platforms: LevelData["crumblePlatforms"]): string {
  return JSON.stringify(
    platforms.map((platform) =>
      platform.tiles.map((tile) => [tile.x, tile.y, tile.width, tile.height]),
    ),
  );
}

function editorCycleModifierHeld(pointer: Phaser.Input.Pointer): boolean {
  const event = pointer.event;
  if (event === undefined || event === null) {
    return false;
  }
  const metaKey = "metaKey" in event && event.metaKey === true;
  const ctrlKey = "ctrlKey" in event && event.ctrlKey === true;
  return metaKey || ctrlKey;
}

function editorAdditiveModifierHeld(
  pointer: Phaser.Input.Pointer,
  shiftKey?: Phaser.Input.Keyboard.Key,
): boolean {
  if (shiftKey?.isDown === true) {
    return true;
  }
  const event = pointer.event as (PointerEvent & { shiftKey?: unknown }) | undefined | null;
  return event !== undefined && event !== null && event.shiftKey === true;
}

export class GameScene extends Phaser.Scene {
  public static readonly KEY = "GameScene";

  private levelId: LevelId = LEVEL_IDS[0];
  private startInEditor = false;
  private level!: LevelData;
  private editor!: LevelEditorState;
  private tilemapDisplay!: TilemapDisplay;
  private uiCamera!: Phaser.Cameras.Scene2D.Camera;
  private editorView!: LevelEditorView;
  private levelBoundsOutline!: Phaser.GameObjects.Graphics;
  private enemyRouteOverlay!: Phaser.GameObjects.Graphics;
  private editorSelectionOverlay!: Phaser.GameObjects.Graphics;
  private editorPreviewOverlay!: Phaser.GameObjects.Graphics;
  private editorPreviewTileImages: Phaser.GameObjects.Image[] = [];
  private editorToolKeys: Phaser.Input.Keyboard.Key[] = [];
  private editorShiftKey: Phaser.Input.Keyboard.Key | null = null;
  private editorBrushWheel: EditorBrushWheelState =
    INITIAL_EDITOR_BRUSH_WHEEL_STATE;
  private suppressWorldPaint = false;
  private savingLevel = false;
  private pendingSave = false;
  private playerState!: PlayerState;
  private playerAnimation: PlayerAnimationState = createPlayerAnimationState();
  private tailState: TailState = createTailState();
  private playerDisplay!: Phaser.GameObjects.Container;
  private playerSpriteView!: PlayerSpriteView;
  private playerCompositeView!: PlayerCompositeView;
  private playerLeavesEyesView!: PlayerLeavesEyesView;
  private standingHitboxDisplay!: InnerStrokedShape;
  private rollingHitboxDisplay!: InnerStrokedShape;
  private hitboxDebug = false;
  private keys!: GameplayKeys;
  private soundPlayer!: SoundPlayer;
  private musicPlayer!: MusicPlayer;
  private staminaBarFill!: Phaser.GameObjects.Rectangle;
  private staminaLabel!: Phaser.GameObjects.Text;
  public static replayFor?: (url: string) => readonly PlayerInput[] | undefined;
  private replay: readonly PlayerInput[] | undefined;
  private replayFrame = 0;
  private signUntil = 0;
  private signPrompt!: Phaser.GameObjects.Text;
  private checkpointDisplays: Phaser.GameObjects.Rectangle[] = [];
  private spawnDisplay!: Phaser.GameObjects.Rectangle;
  private goalDisplay!: Phaser.GameObjects.Rectangle;
  private crumbleStates: readonly CrumblePlatformState[] = [];
  private crumbleViews: readonly CrumblePlatformView[] = [];
  private grassLeanStates: readonly GrassTuftState[] = [];
  private grassLeanView: GrassLeanView | null = null;
  private grassTufts: readonly GrassTuft[] = [];
  private foliageParticleEmitters: readonly FoliageParticleEmitter[] = [];
  private foliageParticles: FoliageParticleSystemState =
    createFoliageParticleSystemState();
  private foliageParticleView!: FoliageParticleView;
  private enemyStates: readonly EnemyState[] = [];
  private enemyViews: readonly EnemyView[] = [];
  private enemyBullets: EnemyBulletSystemState = createEnemyBulletSystemState();
  private enemyBulletView!: EnemyBulletView;
  private keyDoorStates: readonly KeyDoorState[] = [];
  private keyDoorViews: readonly KeyDoorView[] = [];
  private springStates: readonly SpringState[] = [];
  private springViews: readonly SpringView[] = [];
  private manholeStates: readonly ManholeCoverState[] = [];
  private manholeViews: readonly ManholeCoverView[] = [];
  private respawnPoint!: Vec2;
  private activeCheckpointIndex = -1;
  private transitioning = false;
  private respawnControlLockRemaining = 0;
  private tiredFlashOn = false;
  private tiredFlashTimer = 0;
  private speedLoopSync: SpeedLoopSyncState = createSpeedLoopSyncState();

  public constructor() {
    super(GameScene.KEY);
  }

  public init(data: GameSceneData = {}): void {
    this.levelId = isLevelId(data.levelId) ? data.levelId : LEVEL_IDS[0];
    this.startInEditor = data.startInEditor === true;
    this.transitioning = false;
    this.respawnControlLockRemaining = 0;
  }

  public create(): void {
    const definition = LEVELS[this.levelId];
    this.replay = import.meta.env.DEV && !this.startInEditor
      ? GameScene.replayFor?.(definition.mapUrl) : undefined;
    this.replayFrame = 0;
    this.editor = createLevelEditor(
      cachedTiledData(this, definition.mapKey),
      definition.mapUrl,
    );
    if (this.startInEditor) {
      this.editor = toggleLevelEditor(this.editor);
    }
    this.level = this.editor.level;
    this.tilemapDisplay = addTilemapDisplay(this, {
      mapKey: definition.mapKey,
      textureKey: TILESET_KEY,
    });
    addEveningParallax(this, PLAY_CAMERA_ZOOM);
    this.bindCrumblePlatforms();
    this.bindGrassLean();
    this.keyDoorStates = this.level.keyDoors.map(createKeyDoorState);
    this.keyDoorViews = createKeyDoorViews(
      this,
      this.level.keyDoors,
      this.keyDoorStates,
      GOLDEN_KEY_TEXTURE_KEY,
      LOCKED_DOOR_TEXTURE_KEY,
    );
    this.springStates = createSpringStates(this.level.springs);
    this.springViews = createSpringViews(this, this.springStates);
    this.manholeStates = createManholeCoverStates(this.level.manholeCovers);
    this.manholeViews = createManholeCoverViews(this, this.manholeStates);
    this.enemyStates = resetEnemyStates(this.level.enemies);
    this.enemyBullets = createEnemyBulletSystemState();
    this.soundPlayer = createPhaserSoundPlayer(this.sound);
    this.musicPlayer = createPhaserMusicPlayer(this.sound);
    this.musicPlayer.play(definition.musicId);

    this.goalDisplay = this.add
      .rectangle(
        this.level.goal.x,
        this.level.goal.y,
        this.level.goal.width,
        this.level.goal.height,
        0x6ee7b7,
        0.45,
      )
      .setOrigin(0)
      .setStrokeStyle(1, 0xd8fff0);

    this.spawnDisplay = this.add
      .rectangle(
        this.level.spawn.x,
        this.level.spawn.y,
        GAME_PLAYER_CONFIG.width,
        GAME_PLAYER_CONFIG.height,
        PLAYER_COLOR,
        0.22,
      )
      .setOrigin(0)
      .setStrokeStyle(1, PLAYER_OUTLINE_COLOR)
      .setVisible(this.editor.enabled);

    this.levelBoundsOutline = this.add
      .graphics()
      .setDepth(LEVEL_BOUNDS_OUTLINE_DEPTH);
    syncLevelBoundsOutline(this.levelBoundsOutline, this.level, this.editor.enabled);
    this.enemyRouteOverlay = this.add.graphics().setDepth(7);
    this.syncEnemyRouteOverlay();
    this.editorSelectionOverlay = this.add.graphics().setDepth(8);
    this.syncSelectionOverlay();
    this.editorPreviewOverlay = this.add.graphics().setDepth(9);
    this.editorPreviewTileImages = [];
    for (let index = 0; index < 36; index += 1) {
      const image = this.add
        .image(-1000, -1000, EDITOR_TILES_KEY, 0)
        .setAlpha(0.5)
        .setVisible(false)
        .setDepth(10);
      this.editorPreviewTileImages.push(image);
    }
    this.syncEditorPreview();

    this.checkpointDisplays = this.level.checkpoints.map((checkpoint) =>
      this.add
        .rectangle(
          checkpoint.x + checkpoint.width / 2,
          checkpoint.y + checkpoint.height / 2,
          checkpoint.width,
          checkpoint.height,
          CHECKPOINT_COLOR,
          0.35,
        )
        .setStrokeStyle(1, 0xbae6fd),
    );

    this.respawnPoint = { ...this.level.spawn };
    this.activeCheckpointIndex = -1;
    this.playerState = createPlayerState(this.respawnPoint, GAME_PLAYER_CONFIG);
    this.enemyViews = createEnemyViews(
      this,
      this.enemyStates,
      evaluateEnemyVisions(
        this.enemyStates,
        this.playerState.bounds,
        this.currentBlockingSolids(),
      ),
    );
    this.enemyBulletView = createEnemyBulletView(this);
    this.foliageParticles = createFoliageParticleSystemState();
    this.foliageParticleView = createFoliageParticleView(this);
    const { bounds } = this.playerState;
    this.standingHitboxDisplay = addInnerStrokedRectangle(
      this,
      0,
      0,
      bounds.width,
      bounds.height,
      PLAYER_COLOR,
      PLAYER_OUTLINE_COLOR,
    );
    this.standingHitboxDisplay.container.setAlpha(HITBOX_DEBUG_ALPHA);
    this.rollingHitboxDisplay = addInnerStrokedCircle(
      this,
      0,
      0,
      GAME_PLAYER_CONFIG.width / 2,
      PLAYER_COLOR,
      PLAYER_OUTLINE_COLOR,
    ).setVisible(false);
    this.rollingHitboxDisplay.container.setAlpha(HITBOX_DEBUG_ALPHA);
    this.playerAnimation = createPlayerAnimationState();
    this.tailState = createTailState();
    this.playerSpriteView = createPlayerSpriteView(this);
    // Hidden timing source: Phaser anims keep driving its `frame` while the
    // composite owns the one visible silhouette (tail + body, outlined once).
    this.playerSpriteView.sprite.setVisible(false);
    this.playerCompositeView = createPlayerCompositeView(this);
    this.playerLeavesEyesView = createPlayerLeavesEyesView(this);
    this.playerDisplay = this.add.container(
      bounds.x + bounds.width / 2,
      bounds.y + bounds.height / 2,
      // Hitbox outlines sit above the sprite so the debug view stays legible
      // over poses that overflow the collision box.
      [
        this.playerCompositeView.sprite,
        this.playerLeavesEyesView.graphics,
        this.standingHitboxDisplay.container,
        this.rollingHitboxDisplay.container,
      ],
    );

    this.keys = createGameplayKeys(this);
    const keyboard = this.input.keyboard;
    if (keyboard === null) {
      throw new Error("Keyboard input is unavailable");
    }
    this.editorToolKeys = EDITOR_TOOL_KEY_CODES.map((keyCode) =>
      keyboard.addKey(keyCode),
    );
    this.editorShiftKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);
    this.input.mouse?.disableContextMenu();
    const canvas = this.game.canvas;
    const onContextMenu = (event: Event): void => {
      event.preventDefault();
    };
    canvas.addEventListener("contextmenu", onContextMenu);
    const onEditorKeyDown = (event: KeyboardEvent): void => {
      if (isLevelSaveHotkey(event)) {
        event.preventDefault();
        void this.saveEditedLevel();
        return;
      }
      if (!this.editor.enabled) {
        return;
      }
      if (isLevelUndoHotkey(event)) {
        event.preventDefault();
        this.suppressWorldPaint = true;
        this.setEditor(undoEditor(this.editor));
        return;
      }
      if (isLevelRedoHotkey(event)) {
        event.preventDefault();
        this.suppressWorldPaint = true;
        this.setEditor(redoEditor(this.editor));
      }
    };
    window.addEventListener("keydown", onEditorKeyDown, true);
    const onEditorWheel = (
      pointer: Phaser.Input.Pointer,
      _gameObjects: unknown,
      _deltaX: number,
      deltaY: number,
    ): void => {
      if (!this.editor.enabled) {
        return;
      }
      if (!isBrushableEditorTool(this.editor.selectedToolId)) {
        return;
      }
      if (this.pointerOverEditorHud(pointer)) {
        return;
      }
      // Normalize across browsers/OS (pixels vs. lines vs. pages) and read
      // the native event: Phaser only forwards raw deltaX/deltaY, which loses
      // the deltaMode normalize-wheel needs. Magic Mouse/trackpads emit many
      // tiny events plus momentum, so pixels are accumulated into at most one
      // brush step per gesture chunk (see editorBrushWheel).
      const nativeEvent = pointer.event as unknown;
      const pixelY =
        typeof nativeEvent === "object" &&
        nativeEvent !== null &&
        "deltaY" in nativeEvent
          ? normalizeWheel(nativeEvent as WheelEvent).pixelY
          : normalizeWheel({ deltaY } as WheelEvent).pixelY;
      const now =
        typeof nativeEvent === "object" &&
        nativeEvent !== null &&
        "timeStamp" in nativeEvent &&
        typeof (nativeEvent as { timeStamp?: unknown }).timeStamp === "number"
          ? ((nativeEvent as { timeStamp: number }).timeStamp as number)
          : this.time.now;
      const { state, step } = accumulateEditorBrushWheelStep(
        this.editorBrushWheel,
        pixelY,
        now,
      );
      this.editorBrushWheel = state;
      if (step === 0) {
        return;
      }
      // Scroll up grows the brush, scroll down shrinks it (1×1 … 6×6).
      this.setEditor(changeEditorBrushSize(this.editor, step));
    };
    this.input.on("wheel", onEditorWheel);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener("keydown", onEditorKeyDown, true);
      canvas.removeEventListener("contextmenu", onContextMenu);
      this.input.off("wheel", onEditorWheel);
    });
    this.signUntil = 0;
    this.signPrompt = this.add
      .text(this.scale.width / 2, 16, "", {
        padding: { x: 14, y: 6 },
        backgroundColor: "#10131aee",
        color: "#f5f7ff",
        fontFamily: "system-ui, sans-serif",
        fontSize: "17px",
        align: "center",
      })
      .setScrollFactor(0)
      .setOrigin(0.5, 0)
      .setVisible(false)
      .setDepth(5);
    const hudObjects = this.createHud(definition.title);
    this.configureCameras([...hudObjects, this.signPrompt]);
  }

  public override update(_time: number, delta: number): void {
    if (Phaser.Input.Keyboard.JustDown(this.keys.escape)) {
      this.stopSpeedLoops();
      this.musicPlayer.stop();
      this.scene.start(MenuScene.KEY, { levelId: this.levelId });
      return;
    }
    if (Phaser.Input.Keyboard.JustDown(this.keys.hitbox)) {
      this.hitboxDebug = !this.hitboxDebug;
    }
    if (this.transitioning) {
      return;
    }

    this.updateLevelEditor();
    this.syncEditorPreview();

    const editing = this.editor.enabled;
    if (editing) this.replay = undefined;
    const dt = this.replay ? 1 / 60 : Math.min(delta / 1000, 0.05);
    const controlsLocked = this.respawnControlLockRemaining > 0;
    const gameplayInput = this.replay
      ? this.replay[this.replayFrame++]
      : controlsLocked ? LOCKED_PLAYER_INPUT : readPlayerInput(this.keys);
    if (!gameplayInput) {
      this.scene.start(MenuScene.KEY, { levelId: this.levelId, message: "Replay ended before the goal" });
      return;
    }
    // Dash-start frames have not yet set dashDirection, so predict the
    // vertical intent (dash y == sign(moveY)) to let the dash phase through.
    const dashVerticalIntent =
      !editing && gameplayInput.dashPressed && gameplayInput.moveY !== 0;
    const solids = this.currentSolids(dashVerticalIntent);
    const blockingSolids = this.currentBlockingSolids(dashVerticalIntent);
    this.respawnControlLockRemaining = Math.max(
      0,
      this.respawnControlLockRemaining - dt,
    );
    const previousPlayer = this.playerState;
    const { state, events, wallJumpContact } = editing
      ? updatePlayerFly(
          this.playerState,
          dt,
          readEditorFlyInput(this.keys),
          GAME_PLAYER_CONFIG,
        )
      : updatePlayer(
          this.playerState,
          dt,
          gameplayInput,
          solids,
          GAME_PLAYER_CONFIG,
          this.level.iceBlocks,
          this.level.leafTiles,
        );
    let activeState = state;
    if (!editing && this.springStates.length > 0) {
      const springUpdate = updateSprings(
        this.springStates,
        dt,
        activeState,
        solids,
        GAME_PLAYER_CONFIG,
      );
      this.springStates = springUpdate.states;
      activeState = springUpdate.player;
      for (const springEvent of springUpdate.events) {
        this.soundPlayer.play(springEvent.super ? "superSpring" : "spring");
        // The bounce breaks wall-slide / ice-glide / free-fall outside the
        // player simulation, so cut their loops here (stop no-ops when idle).
        this.soundPlayer.stop("wallSlide");
        this.soundPlayer.stop("iceGlide");
        this.soundPlayer.stop("airWind");
        this.speedLoopSync.airWindFadeElapsed = 0;
        if (springEvent.super) {
          this.cameras.main.shake(
            SUPER_SPRING_CAMERA_SHAKE_DURATION_MS,
            SUPER_SPRING_CAMERA_SHAKE_INTENSITY,
          );
        } else {
          this.cameras.main.shake(
            SPRING_CAMERA_SHAKE_DURATION_MS,
            SPRING_CAMERA_SHAKE_INTENSITY,
          );
        }
      }
    } else if (editing) {
      syncSpringViews(this.springViews, this.springStates);
    } else {
      const springUpdate = updateSprings(
        this.springStates,
        dt,
        activeState,
        solids,
        GAME_PLAYER_CONFIG,
      );
      this.springStates = springUpdate.states;
    }
    this.playerState = activeState;
    const bouncedState = activeState;
    syncSpringViews(this.springViews, this.springStates);
    if (!editing && this.manholeStates.length > 0) {
      const manholeUpdate = updateManholeCoverStates(
        this.manholeStates,
        dt,
        bouncedState,
      );
      this.manholeStates = manholeUpdate.states;
      if (manholeUpdate.events.length > 0) {
        this.soundPlayer.play("doorOpen");
      }
    }
    syncManholeCoverViews(this.manholeViews, this.manholeStates);
    // Cosmetic only: the tail streams behind velocity with verlet inertia, so
    // a sudden stop swings it forward before lift curls it back up. Body
    // colliders keep it out of the head and torso, and nearby world solids
    // (converted to anchor space) keep it out of tiles.
    this.tailState = updateTailState(this.tailState, dt, {
      velocityX: bouncedState.velocity.x,
      velocityY: bouncedState.velocity.y,
      facing: bouncedState.facing,
      anchor: tailAnchorForStance(bouncedState.rolling || bouncedState.crouching || bouncedState.inLeaves),
      grounded: bouncedState.grounded,
      crouched: bouncedState.rolling || bouncedState.crouching || bouncedState.inLeaves,
      solids: tailAnchorSolids(bouncedState.bounds, bouncedState.facing, solids),
    });
    const perceptionEnemyStates = this.enemyStates;
    const enemyVisions = evaluateEnemyVisions(
      perceptionEnemyStates,
      bouncedState.bounds,
      blockingSolids,
    );
    const playerCenter = {
      x: bouncedState.bounds.x + bouncedState.bounds.width / 2,
      y: bouncedState.bounds.y + bouncedState.bounds.height / 2,
    };
    const enemyUpdate = updateEnemies(
      perceptionEnemyStates,
      this.level.enemies,
      dt,
      blockingSolids,
      enemyVisions.map((vision) => ({
        visiblePlayerPosition: vision.seesPlayer ? playerCenter : null,
      })),
    );
    this.enemyStates = enemyUpdate.states;
    const bulletUpdate = updateEnemyBullets(
      this.enemyBullets,
      dt,
      blockingSolids,
      bouncedState.bounds,
      { x: 0, y: 0, width: this.level.width, height: this.level.height },
    );
    this.enemyBullets = addEnemyShots(bulletUpdate.state, enemyUpdate.shots);
    for (const event of events) {
      applySoundCue(this.soundPlayer, soundCueForPlayerEvent(event));
      if (event === "dash") {
        this.cameras.main.shake(
          DASH_CAMERA_SHAKE_DURATION_MS,
          DASH_CAMERA_SHAKE_INTENSITY,
        );
      }
    }
    this.updateKeyDoors(dt, bouncedState.bounds);
    const crumbleUpdate = updateCrumblePlatformStates(
      this.crumbleStates,
      dt,
      {
        bounds: bouncedState.bounds,
        climbDirection: bouncedState.climbDirection,
        ...(wallJumpContact === undefined ? {} : { wallJumpContact }),
      },
    );
    this.crumbleStates = crumbleUpdate.states;
    for (const event of crumbleUpdate.events) {
      if (event.type === "trigger") {
        this.soundPlayer.play("crumble");
      } else if (event.type === "respawn") {
        this.soundPlayer.play("crumbleReturn");
      }
    }
    if (this.crumbleStates.some((crumble) => crumble.phase === "shaking")) {
      this.soundPlayer.start("crumbleRumble");
    } else {
      this.soundPlayer.stop("crumbleRumble");
    }
    syncCrumblePlatformViews(this.crumbleViews, this.crumbleStates);
    this.grassLeanStates = updateGrassLeanStates(this.grassLeanStates, dt, {
      bounds: bouncedState.bounds,
      velocity: bouncedState.velocity,
      grounded: bouncedState.grounded,
    });
    if (this.grassLeanView !== null) {
      syncGrassLeanView(
        this.grassLeanView,
        this.tilemapDisplay,
        this.grassLeanStates,
      );
    }
    this.foliageParticles = emitLeafOccupancyParticles(
      updateFoliageParticles(
        this.foliageParticles,
        dt,
        { bounds: bouncedState.bounds, velocity: bouncedState.velocity },
        this.foliageParticleEmitters,
      ),
      previousPlayer,
      bouncedState,
    );
    syncFoliageParticleView(
      this.foliageParticleView,
      this.foliageParticles.particles,
    );
    this.syncEnemyCombatViews({
      states: perceptionEnemyStates,
      playerBounds: bouncedState.bounds,
      occluders: solids,
      visions: enemyVisions,
    });
    syncSpeedLoopVolumes(this.soundPlayer, bouncedState, {
      dt,
      maximumFallSpeed: GAME_PLAYER_CONFIG.maximumFallSpeed,
      fade: this.speedLoopSync,
    });
    this.playerAnimation = advancePlayerAnimationState(
      this.playerAnimation,
      bouncedState,
      dt,
    );
    this.updateTiredFlash(dt);
    this.syncPlayerDisplay();
    this.syncStaminaHud();
    this.syncSignPrompt();
    this.updateCheckpoints();

    if (editing) {
      return;
    }
    if (rectsOverlap(this.playerState.bounds, this.level.goal)) {
      this.finishLevel();
    } else if (bulletUpdate.hitPlayer || this.shouldRespawn()) {
      if (this.replay) {
        this.scene.start(MenuScene.KEY, { levelId: this.levelId, message: `Replay failed on frame ${this.replayFrame - 1}` });
        return;
      }
      this.respawnPlayer();
    }
  }

  private shouldRespawn(): boolean {
    if (this.playerState.bounds.y > this.level.height + 64) {
      return true;
    }

    return (
      this.level.spikes.some((spike) =>
        rectsOverlap(this.playerState.bounds, spike),
      ) ||
      this.enemyStates.some((enemy) =>
        rectsOverlap(this.playerState.bounds, enemy.bounds),
      )
    );
  }

  private respawnPlayer(): void {
    this.stopSpeedLoops();
    this.soundPlayer.play("death");
    this.playerState = createPlayerState(this.respawnPoint, GAME_PLAYER_CONFIG);
    this.tailState = createTailState(this.playerState.facing);
    // Kickback has no simulation state yet, so the recoil pose plays over the
    // start of the respawn lock, where the player already cannot move.
    this.playerAnimation = triggerPlayerHurt(createPlayerAnimationState());
    this.respawnControlLockRemaining = RESPAWN_CONTROL_LOCK_SECONDS;
    this.crumbleStates = resetCrumblePlatformStates(this.crumbleStates);
    syncCrumblePlatformViews(this.crumbleViews, this.crumbleStates);
    this.springStates = resetSpringStates(this.springStates);
    syncSpringViews(this.springViews, this.springStates);
    this.manholeStates = resetManholeCoverStates(this.manholeStates);
    syncManholeCoverViews(this.manholeViews, this.manholeStates);
    this.enemyStates = resetEnemyStates(this.level.enemies);
    this.enemyBullets = createEnemyBulletSystemState();
    this.foliageParticles = createFoliageParticleSystemState();
    syncFoliageParticleView(
      this.foliageParticleView,
      this.foliageParticles.particles,
    );
    this.keyDoorStates = this.keyDoorStates.map((keyDoor, index) =>
      this.level.keyDoors[index] === undefined
        ? keyDoor
        : respawnKeyDoor(keyDoor, this.level.keyDoors[index]),
    );
    syncKeyDoorViews(this.keyDoorViews, this.level.keyDoors, this.keyDoorStates);
    this.syncEnemyCombatViews();
    this.syncPlayerDisplay();
    this.syncStaminaHud();
  }

  private stopSpeedLoops(): void {
    this.soundPlayer.stop("iceGlide");
    this.soundPlayer.stop("wallSlide");
    this.soundPlayer.stop("airWind");
    this.soundPlayer.stop("crumbleRumble");
    this.speedLoopSync.airWindFadeElapsed = 0;
  }

  private currentSolids(dashVerticalIntent = false): readonly Solid[] {
    const manhole =
      this.level.manholeCovers.length === 0
        ? []
        : dashVerticalIntent &&
            this.playerState.dashAvailable &&
            this.playerState.dashTimeRemaining <= 0
          ? []
          : manholeCoverSolids(this.level.manholeCovers, this.playerState);
    return [
      ...this.level.solids,
      ...activeCrumbleSolids(this.crumbleStates),
      ...this.keyDoorStates.flatMap((keyDoor, index) => {
        const definition = this.level.keyDoors[index];
        if (definition === undefined) {
          return [];
        }
        const solid = keyDoorSolid(keyDoor, definition);
        return solid === undefined ? [] : [solid];
      }),
      ...manhole,
    ];
  }

  /** Terrain the player cannot occupy, plus tree leaves (enemies, bullets, vision). */
  private currentBlockingSolids(dashVerticalIntent = false): readonly Solid[] {
    return [...this.currentSolids(dashVerticalIntent), ...this.level.leafTiles];
  }

  private syncEnemyCombatViews(reusableVisions?: ReusableEnemyVisions): void {
    syncEnemyCombatViews({
      enemyViews: this.enemyViews,
      enemyStates: this.enemyStates,
      playerBounds: this.playerState.bounds,
      solids: this.currentBlockingSolids(),
      bulletView: this.enemyBulletView,
      bullets: this.enemyBullets.bullets,
      ...(reusableVisions === undefined ? {} : { reusableVisions }),
    });
  }

  private updateKeyDoors(dt: number, playerBounds: PlayerState["bounds"]): void {
    this.keyDoorStates = this.keyDoorStates.map((keyDoor, index) => {
      const definition = this.level.keyDoors[index];
      if (definition === undefined) {
        return keyDoor;
      }
      const update = updateKeyDoor(keyDoor, definition, dt, playerBounds);
      for (const event of update.events) {
        if (event === "keyCollected") {
          this.soundPlayer.play("keyCollect");
        } else if (event === "keyInserted") {
          this.soundPlayer.play("keyUnlock");
          this.soundPlayer.play("doorOpen");
          this.cameras.main.shake(
            DOOR_CAMERA_SHAKE_DURATION_MS,
            DOOR_CAMERA_SHAKE_INTENSITY,
          );
        }
      }
      return update.state;
    });
    syncKeyDoorViews(this.keyDoorViews, this.level.keyDoors, this.keyDoorStates);
  }

  private updateCheckpoints(): void {
    for (let index = 0; index < this.level.checkpoints.length; index += 1) {
      const checkpoint = this.level.checkpoints[index];
      if (checkpoint === undefined) {
        continue;
      }
      if (!rectsOverlap(this.playerState.bounds, checkpoint)) {
        continue;
      }

      this.respawnPoint = { ...checkpoint.respawn };
      if (this.activeCheckpointIndex !== index) {
        this.activeCheckpointIndex = index;
        this.soundPlayer.play("checkpoint");
        this.syncCheckpointDisplays();
      }
    }
  }

  private syncCheckpointDisplays(): void {
    if (this.checkpointDisplays.length !== this.level.checkpoints.length) {
      for (const display of this.checkpointDisplays) {
        display.destroy();
      }
      this.checkpointDisplays = this.level.checkpoints.map((checkpoint) =>
        this.add
          .rectangle(
            checkpoint.x + checkpoint.width / 2,
            checkpoint.y + checkpoint.height / 2,
            checkpoint.width,
            checkpoint.height,
            CHECKPOINT_COLOR,
            0.35,
          )
          .setStrokeStyle(1, 0xbae6fd),
      );
      this.ignoreWorldObjects(this.checkpointDisplays);
    }
    for (let index = 0; index < this.checkpointDisplays.length; index += 1) {
      const display = this.checkpointDisplays[index];
      const checkpoint = this.level.checkpoints[index];
      if (display === undefined || checkpoint === undefined) {
        continue;
      }
      const active = index === this.activeCheckpointIndex;
      display
        .setPosition(
          checkpoint.x + checkpoint.width / 2,
          checkpoint.y + checkpoint.height / 2,
        )
        .setSize(checkpoint.width, checkpoint.height)
        .setFillStyle(active ? CHECKPOINT_ACTIVE_COLOR : CHECKPOINT_COLOR, 0.35)
        .setStrokeStyle(1, active ? 0xfef3c7 : 0xbae6fd);
    }
  }

  private configureCameras(
    hudObjects: Phaser.GameObjects.GameObject[],
  ): void {
    const camera = this.cameras.main;
    camera.setBackgroundColor("#10131a");
    camera.setZoom(PLAY_CAMERA_ZOOM);
    camera.startFollow(
      this.playerDisplay,
      true,
      PLAY_CAMERA_FOLLOW_LERP,
      PLAY_CAMERA_FOLLOW_LERP,
    );
    camera.roundPixels = true;
    this.syncCameraFollowMode();
    camera.ignore(hudObjects);
    addEveningGodRays(this, camera);

    const { width, height } = this.scale;
    this.uiCamera = this.cameras.add(0, 0, width, height);
    this.uiCamera.setScroll(0, 0);

    const hudSet = new Set(hudObjects);
    this.children.each((child) => {
      if (!hudSet.has(child)) {
        this.uiCamera.ignore(child);
      }
    });
  }

  private createHud(title: string): Phaser.GameObjects.GameObject[] {
    const levelTitle = this.add
      .text(8, 8, `${this.replay ? "REPLAY  •  " : ""}${title}  •  Esc: menu`, {
        color: "#f5f7ff",
        fontFamily: "system-ui, sans-serif",
        fontSize: "9px",
      })
      .setScrollFactor(0)
      .setDepth(10);

    this.staminaLabel = this.add
      .text(8, 22, "", {
        color: "#f5f7ff",
        fontFamily: "system-ui, sans-serif",
        fontSize: "9px",
      })
      .setScrollFactor(0)
      .setDepth(10);

    const staminaBarBg = this.add
      .rectangle(8, 34, STAMINA_BAR_WIDTH + 2, STAMINA_BAR_HEIGHT + 2, 0x222936)
      .setOrigin(0)
      .setStrokeStyle(1, 0x768096)
      .setScrollFactor(0)
      .setDepth(10);
    this.staminaBarFill = this.add
      .rectangle(9, 35, STAMINA_BAR_WIDTH, STAMINA_BAR_HEIGHT, 0x6ee7b7)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(11);

    this.syncStaminaHud();

    this.editorView = createLevelEditorView(this, this.editor, {
      onToggle: () => {
        this.suppressWorldPaint = true;
        this.setEditor(toggleLevelEditor(this.editor));
      },
      onSelectTool: (toolId) => {
        this.suppressWorldPaint = true;
        this.setEditor(selectEditorTool(this.editor, toolId));
      },
    });

    return [
      levelTitle,
      this.staminaLabel,
      staminaBarBg,
      this.staminaBarFill,
      ...this.editorView.objects,
    ];
  }

  private updateLevelEditor(): void {
    const pointer = this.input.activePointer;
    if (!pointer.isDown) {
      this.suppressWorldPaint = false;
      this.setEditor(endEditorStroke(this.editor));
    }

    for (let index = 0; index < this.editorToolKeys.length; index += 1) {
      const key = this.editorToolKeys[index];
      const tool = EDITOR_PALETTE[index];
      if (
        !this.editor.enabled ||
        key === undefined ||
        tool === undefined ||
        !Phaser.Input.Keyboard.JustDown(key)
      ) {
        continue;
      }
      this.setEditor(selectEditorTool(this.editor, tool.id));
    }

    const overHud = this.pointerOverEditorHud(pointer);
    if (
      !this.editor.enabled ||
      this.suppressWorldPaint ||
      overHud ||
      (!pointer.leftButtonDown() && !pointer.rightButtonDown())
    ) {
      if (this.editor.enabled && overHud) {
        this.setEditor(endEditorStroke(this.editor));
      }
      return;
    }

    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    if (this.editor.selectedToolId === "cursor") {
      if (pointer.leftButtonDown()) {
        const additive = editorAdditiveModifierHeld(pointer, this.editorShiftKey ?? undefined);
        if (this.editor.routeDrag !== null) {
          this.setEditor(dragEditorRouteVertex(this.editor, world.x, world.y));
        } else if (this.editor.selectionMove !== null) {
          this.setEditor(dragEditorSelectionMove(this.editor, world.x, world.y));
        } else if (this.editor.objectDrag?.kind === "move") {
          this.setEditor(dragEditorObject(this.editor, world.x, world.y));
        } else if (this.editor.selectionDrag !== null) {
          this.setEditor(dragEditorSelection(this.editor, world.x, world.y, additive));
        } else if (additive) {
          // Shift forces a marquee even when the press starts on an object.
          this.setEditor(dragEditorSelection(this.editor, world.x, world.y, true));
        } else {
          const selectionMoved = dragEditorSelectionMove(this.editor, world.x, world.y);
          if (selectionMoved.selectionMove !== null) {
            // Press started on the selection: drag the whole group.
            this.setEditor(selectionMoved);
          } else {
            const vertexed = dragEditorRouteVertex(this.editor, world.x, world.y);
            if (vertexed !== this.editor) {
              this.setEditor(vertexed);
            } else {
              const moved = dragEditorObject(this.editor, world.x, world.y);
              if (moved.objectDrag?.kind === "move") {
                this.setEditor(moved);
              } else {
                // Empty press (objectDrag miss): fall through to a marquee,
                // which clears the transient miss and starts a selection box.
                this.setEditor(dragEditorSelection(moved, world.x, world.y, false));
              }
            }
          }
        }
      }
      return;
    }
    if (this.editor.selectedToolId === "spring") {
      this.setEditor(
        clickEditorSpring(
          this.editor,
          world.x,
          world.y,
          pointer.rightButtonDown(),
          pointer.leftButtonDown() && editorCycleModifierHeld(pointer),
        ),
      );
      return;
    }
    if (this.editor.selectedToolId === "manhole") {
      if (pointer.leftButtonDown() || pointer.rightButtonDown()) {
        this.setEditor(
          clickEditorManhole(
            this.editor,
            world.x,
            world.y,
            pointer.rightButtonDown(),
          ),
        );
      }
      return;
    }
    if (this.editor.selectedToolId === "enemy") {
      if (pointer.rightButtonDown()) {
        this.setEditor(clickEditorEnemy(this.editor, world.x, world.y, true));
        return;
      }
      if (pointer.leftButtonDown()) {
        if (this.editor.routeDrag !== null) {
          this.setEditor(
            this.editor.routeDrag.kind === "route"
              ? dragEditorEnemyRoute(this.editor, world.x, world.y)
              : dragEditorRouteVertex(this.editor, world.x, world.y),
          );
          return;
        }
        if (editorCycleModifierHeld(pointer)) {
          this.setEditor(dragEditorEnemyRoute(this.editor, world.x, world.y));
          return;
        }
        const vertexed = dragEditorRouteVertex(this.editor, world.x, world.y);
        this.setEditor(
          vertexed === this.editor
            ? clickEditorEnemy(this.editor, world.x, world.y, false)
            : vertexed,
        );
      }
      return;
    }

    this.setEditor(
      paintEditorWorld(
        this.editor,
        world.x,
        world.y,
        pointer.rightButtonDown(),
        pointer.leftButtonDown() && editorCycleModifierHeld(pointer),
      ),
    );
  }

  private setEditor(next: LevelEditorState): void {
    if (next === this.editor) {
      return;
    }
    const previousEnabled = this.editor.enabled;
    const previousLevel = this.editor.level;
    const previousRouteDrag = this.editor.routeDrag;
    this.editor = next;
    this.editorView.sync(next);
    syncLevelBoundsOutline(this.levelBoundsOutline, next.level, next.enabled);
    if (next.level !== previousLevel) {
      this.rebuildEditedLevel();
    } else if (
      next.routeDrag !== previousRouteDrag ||
      next.enabled !== previousEnabled
    ) {
      this.syncEnemyRouteOverlay();
    }
    this.syncSelectionOverlay();
    this.syncEditorPreview();
    this.applyEditorOriginDelta(next.originDelta, next.level.tileSize);
    if (next.enabled !== previousEnabled) {
      this.syncCameraFollowMode();
      this.spawnDisplay.setVisible(next.enabled);
    }
  }

  private applyEditorOriginDelta(
    delta: { readonly x: number; readonly y: number },
    tileSize: number,
  ): void {
    if (delta.x === 0 && delta.y === 0) {
      return;
    }
    const dx = delta.x * tileSize;
    const dy = delta.y * tileSize;
    this.playerState = {
      ...this.playerState,
      bounds: {
        ...this.playerState.bounds,
        x: this.playerState.bounds.x + dx,
        y: this.playerState.bounds.y + dy,
      },
    };
    this.enemyBullets = {
      ...this.enemyBullets,
      bullets: this.enemyBullets.bullets.map((bullet) => ({
        ...bullet,
        bounds: {
          ...bullet.bounds,
          x: bullet.bounds.x + dx,
          y: bullet.bounds.y + dy,
        },
      })),
    };
    this.foliageParticles = {
      ...this.foliageParticles,
      particles: this.foliageParticles.particles.map((particle) => ({
        ...particle,
        x: particle.x + dx,
        y: particle.y + dy,
      })),
    };
  }

  private syncCameraFollowMode(): void {
    const camera = this.cameras.main;
    if (this.editor.enabled) {
      camera.useBounds = false;
      camera.setLerp(1, 1);
      camera.centerOn(this.playerDisplay.x, this.playerDisplay.y);
      return;
    }
    camera.setBounds(0, 0, this.level.width, this.level.height);
    camera.setLerp(PLAY_CAMERA_FOLLOW_LERP, PLAY_CAMERA_FOLLOW_LERP);
  }

  private pointerOverEditorHud(pointer: Phaser.Input.Pointer): boolean {
    if (pointer.x <= 220 && pointer.y <= 52) {
      return true;
    }
    return this.editorView.blocksPointer(pointer);
  }

  private rebuildEditedLevel(): void {
    const previousCrumbleLayout = crumbleLayoutKey(this.level.crumblePlatforms);
    const previousEntities = entityLayoutKey(this.level);
    this.level = this.editor.level;
    this.tilemapDisplay = syncEditedTilemapDisplay(this.tilemapDisplay, this.level, {
      visualTiles: this.editor.visualTiles,
      caveBackdropTiles: this.editor.caveBackdropTiles,
      foregroundTiles: this.editor.foregroundTiles,
      overlayTiles: this.editor.overlayTiles,
      outsideLeafTiles: this.editor.outsideLeafTiles,
    });
    this.tilemapDisplay.layer.forEachTile((tile) => {
      tile.visible = true;
    });
    destroyCrumblePlatformViews(this.crumbleViews);
    const groupingChanged =
      previousCrumbleLayout !== crumbleLayoutKey(this.level.crumblePlatforms);
    if (groupingChanged) {
      this.crumbleStates = createCrumblePlatformStates(
        this.level.crumblePlatforms,
      );
    }
    this.crumbleViews = createCrumblePlatformViews(
      this,
      this.tilemapDisplay,
      this.crumbleStates,
      EDITOR_TILES_KEY,
    );
    for (const view of this.crumbleViews) {
      this.uiCamera.ignore([...view.tiles]);
      this.uiCamera.ignore([...view.outlines]);
    }
    this.bindGrassLean();
    if (this.grassLeanView !== null) {
      this.uiCamera.ignore([...this.grassLeanView.ropes]);
    }
    if (previousEntities !== entityLayoutKey(this.level)) {
      this.syncEditedEntities();
    }
  }

  private syncEditedEntities(): void {
    this.spawnDisplay
      .setPosition(this.level.spawn.x, this.level.spawn.y)
      .setVisible(this.editor.enabled);
    this.goalDisplay
      .setPosition(this.level.goal.x, this.level.goal.y)
      .setSize(this.level.goal.width, this.level.goal.height);
    this.syncCheckpointDisplays();
    if (this.activeCheckpointIndex < 0) {
      this.respawnPoint = { ...this.level.spawn };
    } else {
      const checkpoint = this.level.checkpoints[this.activeCheckpointIndex];
      if (checkpoint !== undefined) {
        this.respawnPoint = { ...checkpoint.respawn };
      }
    }

    if (this.keyDoorViews.length === this.level.keyDoors.length) {
      this.keyDoorStates = this.level.keyDoors.map(createKeyDoorState);
      syncKeyDoorViews(this.keyDoorViews, this.level.keyDoors, this.keyDoorStates);
    } else {
      destroyKeyDoorViews(this.keyDoorViews);
      this.keyDoorStates = this.level.keyDoors.map(createKeyDoorState);
      this.keyDoorViews = createKeyDoorViews(
        this,
        this.level.keyDoors,
        this.keyDoorStates,
        GOLDEN_KEY_TEXTURE_KEY,
        LOCKED_DOOR_TEXTURE_KEY,
      );
      this.ignoreWorldObjects(
        this.keyDoorViews.flatMap((view) => [
          view.keyGlow,
          view.key,
          view.doorTop,
          view.doorBottom,
        ]),
      );
    }

    if (this.enemyViews.length === this.level.enemies.length) {
      this.enemyStates = resetEnemyStates(this.level.enemies);
      this.syncEnemyCombatViews();
    } else {
      destroyEnemyViews(this.enemyViews);
      this.enemyStates = resetEnemyStates(this.level.enemies);
      this.enemyViews = createEnemyViews(
        this,
        this.enemyStates,
        evaluateEnemyVisions(
          this.enemyStates,
          this.playerState.bounds,
          this.currentBlockingSolids(),
        ),
      );
      this.ignoreWorldObjects(enemyViewWorldObjects(this.enemyViews));
    }

    if (this.springViews.length === this.level.springs.length) {
      this.springStates = createSpringStates(this.level.springs);
      syncSpringViews(this.springViews, this.springStates);
    } else {
      destroySpringViews(this.springViews);
      this.springStates = createSpringStates(this.level.springs);
      this.springViews = createSpringViews(this, this.springStates);
      this.ignoreWorldObjects(
        this.springViews.map((view) => view.graphics),
      );
    }

    if (this.manholeViews.length === this.level.manholeCovers.length) {
      this.manholeStates = createManholeCoverStates(this.level.manholeCovers);
      syncManholeCoverViews(this.manholeViews, this.manholeStates);
    } else {
      destroyManholeCoverViews(this.manholeViews);
      this.manholeStates = createManholeCoverStates(this.level.manholeCovers);
      this.manholeViews = createManholeCoverViews(this, this.manholeStates);
      this.ignoreWorldObjects(
        this.manholeViews.map((view) => view.container),
      );
    }
    this.syncEnemyRouteOverlay();
  }

  private syncEnemyRouteOverlay(): void {
    if (this.enemyRouteOverlay === undefined) {
      return;
    }
    const overlay = this.enemyRouteOverlay;
    overlay.clear();
    if (!this.editor.enabled) {
      return;
    }
    for (const enemy of this.level.enemies) {
      const waypoints = enemy.waypoints;
      if (waypoints.length < 2) {
        continue;
      }
      const first = waypoints[0];
      if (first === undefined) {
        continue;
      }
      overlay.lineStyle(2, 0xfde68a, 0.9);
      overlay.beginPath();
      overlay.moveTo(first.x, first.y);
      for (let index = 1; index < waypoints.length; index += 1) {
        const point = waypoints[index];
        if (point !== undefined) {
          overlay.lineTo(point.x, point.y);
        }
      }
      overlay.strokePath();
      waypoints.forEach((point, index) => {
        const isTip = index === 0 || index === waypoints.length - 1;
        overlay.fillStyle(0xfde68a, 1);
        overlay.fillCircle(point.x, point.y, isTip ? 5 : 3);
        overlay.lineStyle(1, 0x1a1d27, 1);
        overlay.strokeCircle(point.x, point.y, isTip ? 5 : 3);
      });
    }
  }

  private syncSelectionOverlay(): void {
    if (this.editorSelectionOverlay === undefined) {
      return;
    }
    const overlay = this.editorSelectionOverlay;
    overlay.clear();
    if (!this.editor.enabled) {
      return;
    }
    const tileSize = this.editor.level.tileSize;
    const selection = this.editor.selection;
    if (selection.tiles.length > 0) {
      overlay.fillStyle(0x7dd3fc, 0.22);
      overlay.lineStyle(1, 0x7dd3fc, 0.95);
      for (const cell of selection.tiles) {
        overlay.fillRect(cell.x * tileSize, cell.y * tileSize, tileSize, tileSize);
        overlay.strokeRect(cell.x * tileSize, cell.y * tileSize, tileSize, tileSize);
      }
    }
    if (selection.objectIds.length > 0) {
      const objects = listMapObjects(this.editor.document);
      const selected = new Set(selection.objectIds);
      for (const object of objects) {
        if (!selected.has(object.id)) {
          continue;
        }
        if (object.polyline !== null && object.polyline.length > 0) {
          const positions = routeVertexWorldPositions(object);
          const first = positions[0];
          if (first === undefined) {
            continue;
          }
          overlay.lineStyle(3, 0x7dd3fc, 0.95);
          overlay.beginPath();
          overlay.moveTo(first.x, first.y);
          for (let index = 1; index < positions.length; index += 1) {
            const point = positions[index];
            if (point !== undefined) {
              overlay.lineTo(point.x, point.y);
            }
          }
          overlay.strokePath();
          for (const point of positions) {
            overlay.fillStyle(0x7dd3fc, 1);
            overlay.fillCircle(point.x, point.y, 4);
            overlay.lineStyle(1, 0x1a1d27, 1);
            overlay.strokeCircle(point.x, point.y, 4);
          }
          continue;
        }
        const display = mapObjectDisplayRect(object);
        overlay.fillStyle(0x7dd3fc, 0.22);
        overlay.fillRect(display.x, display.y, display.width, display.height);
        overlay.lineStyle(1, 0x7dd3fc, 0.95);
        overlay.strokeRect(display.x, display.y, display.width, display.height);
      }
    }
    const marquee = selectionDragBounds(this.editor);
    if (marquee !== null) {
      const width = marquee.right - marquee.left;
      const height = marquee.bottom - marquee.top;
      if (width > 0.5 && height > 0.5) {
        const additive = this.editor.selectionDrag?.additive === true;
        overlay.fillStyle(0x7dd3fc, additive ? 0.1 : 0.15);
        overlay.fillRect(marquee.left, marquee.top, width, height);
        overlay.lineStyle(1, 0x7dd3fc, 1);
        overlay.strokeRect(marquee.left, marquee.top, width, height);
      }
    }
  }

  private syncEditorPreview(): void {
    if (this.editorPreviewOverlay === undefined) {
      return;
    }
    const overlay = this.editorPreviewOverlay;
    overlay.clear();
    for (const image of this.editorPreviewTileImages) {
      image.setVisible(false);
    }
    if (!this.editor.enabled) {
      return;
    }
    const pointer = this.input.activePointer;
    if (pointer === undefined) {
      return;
    }
    if (this.pointerOverEditorHud(pointer)) {
      return;
    }
    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const preview = getEditorHoverPreview(this.editor, world.x, world.y);
    if (preview.kind === "none") {
      return;
    }
    const tileSize = this.editor.level.tileSize;
    if (preview.kind === "tiles") {
      preview.cells.forEach((cell, index) => {
        const image = this.editorPreviewTileImages[index];
        if (image === undefined) {
          return;
        }
        image
          .setTexture(EDITOR_TILES_KEY, Math.max(0, cell.gid - 1))
          .setPosition(
            cell.x * tileSize + tileSize / 2,
            cell.y * tileSize + tileSize / 2,
          )
          .setDisplaySize(tileSize, tileSize)
          .setVisible(true);
      });
      overlay.fillStyle(0xffffff, 0.12);
      for (const cell of preview.cells) {
        overlay.fillRect(
          cell.x * tileSize,
          cell.y * tileSize,
          tileSize,
          tileSize,
        );
      }
      if (preview.cells.length > 0) {
        const minX = Math.min(...preview.cells.map((cell) => cell.x));
        const minY = Math.min(...preview.cells.map((cell) => cell.y));
        const maxX = Math.max(...preview.cells.map((cell) => cell.x));
        const maxY = Math.max(...preview.cells.map((cell) => cell.y));
        overlay.lineStyle(1, 0xffffff, 0.9);
        overlay.strokeRect(
          minX * tileSize,
          minY * tileSize,
          (maxX - minX + 1) * tileSize,
          (maxY - minY + 1) * tileSize,
        );
      }
      return;
    }
    if (preview.kind === "spring") {
      overlay.fillStyle(0xc89a5e, 0.5);
      overlay.fillRect(preview.x, preview.y, preview.width, preview.height);
      overlay.lineStyle(1, 0xffffff, 0.9);
      overlay.strokeRect(preview.x, preview.y, preview.width, preview.height);
      return;
    }
    if (preview.kind === "manhole") {
      overlay.fillStyle(0x9aa6bd, 0.5);
      overlay.fillRect(preview.x, preview.y, preview.width, preview.height);
      overlay.lineStyle(1, 0xffffff, 0.9);
      overlay.strokeRect(preview.x, preview.y, preview.width, preview.height);
      return;
    }
    overlay.fillStyle(0xef4444, 0.5);
    overlay.fillRect(preview.x, preview.y, preview.width, preview.height);
    overlay.lineStyle(1, 0xffffff, 0.9);
    overlay.strokeRect(preview.x, preview.y, preview.width, preview.height);
    overlay.lineStyle(2, 0xfde68a, 0.9);
    overlay.lineBetween(
      preview.routeFromX,
      preview.routeFromY,
      preview.routeToX,
      preview.routeToY,
    );
    overlay.fillStyle(0xfde68a, 0.9);
    overlay.fillCircle(preview.routeFromX, preview.routeFromY, 3);
    overlay.fillCircle(preview.routeToX, preview.routeToY, 4);
  }

  private ignoreWorldObjects(objects: readonly Phaser.GameObjects.GameObject[]): void {
    this.uiCamera.ignore([...objects]);
  }

  private bindCrumblePlatforms(): void {
    this.crumbleStates = createCrumblePlatformStates(this.level.crumblePlatforms);
    this.crumbleViews = createCrumblePlatformViews(
      this,
      this.tilemapDisplay,
      this.crumbleStates,
      EDITOR_TILES_KEY,
    );
  }

  private collectLevelGrassTufts(): readonly GrassTuft[] {
    return collectGrassTufts({
      data: this.tilemapDisplay.foregroundTiles,
      width: this.tilemapDisplay.width,
      height: this.level.tileLayer.height,
      tileSize: this.level.tileSize,
      firstGid: this.tilemapDisplay.firstGid,
      baseTileCount: TILESET_COSMETIC_VARIANTS.baseTileCount,
    });
  }

  private bindGrassLean(): void {
    if (this.grassLeanView !== null) {
      destroyGrassLeanView(this.grassLeanView);
    }
    this.grassTufts = this.collectLevelGrassTufts();
    this.foliageParticleEmitters = [
      ...this.grassTufts,
      ...collectLeafFoliageEmitters({
        data: this.level.tileLayer.data,
        width: this.level.tileLayer.width,
        height: this.level.tileLayer.height,
        tileSize: this.level.tileSize,
      }),
    ];
    this.grassLeanStates = reconcileGrassLeanStates(
      this.grassLeanStates,
      this.grassTufts,
    );
    this.grassLeanView = createGrassLeanView(
      this,
      this.tilemapDisplay,
      this.grassLeanStates,
      EDITOR_TILES_KEY,
    );
  }

  private async saveEditedLevel(): Promise<void> {
    if (this.savingLevel) {
      this.pendingSave = true;
      return;
    }
    if (!this.editor.dirty) {
      this.editorView.setSaveStatus("No changes");
      return;
    }

    this.savingLevel = true;
    this.editorView.setSaveStatus("Saving…");
    const documentAtSave = this.editor.document;
    const mapKey = LEVELS[this.levelId].mapKey;
    const result = await saveLevelMap({
      mapUrl: this.editor.mapUrl,
      json: serializeEditorMap(this.editor),
    });
    this.savingLevel = false;
    if (result.ok) {
      replaceCachedTiledData(this, mapKey, documentAtSave);
    }
    if (this.sys.isActive()) {
      if (!result.ok) {
        this.editorView.setSaveStatus(result.message);
      } else if (this.editor.document === documentAtSave) {
        this.editor = markEditorSaved(this.editor);
        this.editorView.setSaveStatus("Saved");
      } else {
        this.editorView.setSaveStatus("Saved earlier edits");
      }
    }
    if (this.pendingSave) {
      this.pendingSave = false;
      if (this.sys.isActive() && this.editor.dirty) {
        void this.saveEditedLevel();
      }
    }
  }

  private syncStaminaHud(): void {
    const maximumStamina = GAME_PLAYER_CONFIG.maximumStamina;
    const displayedStamina = checkStamina(
      this.playerState,
      GAME_PLAYER_CONFIG,
    );
    const ratio = Phaser.Math.Clamp(displayedStamina / maximumStamina, 0, 1);
    const color = isTired(this.playerState, GAME_PLAYER_CONFIG)
      ? 0xff6b6b
      : 0x6ee7b7;

    this.staminaLabel.setText(
      `Dash: ${
        this.playerState.dashTimeRemaining > 0
          ? "Dashing"
          : this.playerState.dashAvailable
            ? "Ready"
            : "Spent"
      }  •  Stamina: ${Math.ceil(displayedStamina)} / ${maximumStamina}`,
    );
    this.staminaBarFill
      .setDisplaySize(STAMINA_BAR_WIDTH * ratio, STAMINA_BAR_HEIGHT)
      .setFillStyle(color);
  }

  private updateTiredFlash(dt: number): void {
    if (!isTired(this.playerState, GAME_PLAYER_CONFIG)) {
      this.tiredFlashOn = false;
      this.tiredFlashTimer = 0;
      return;
    }

    this.tiredFlashTimer += dt;
    while (this.tiredFlashTimer >= TIRED_FLASH_INTERVAL) {
      this.tiredFlashTimer -= TIRED_FLASH_INTERVAL;
      this.tiredFlashOn = !this.tiredFlashOn;
    }
  }

  private syncPlayerDisplay(): void {
    const { bounds, rolling, inLeaves, facing } = this.playerState;
    this.playerDisplay.setPosition(
      bounds.x + bounds.width / 2,
      bounds.y + bounds.height / 2,
    );

    syncPlayerLeavesEyesView(this.playerLeavesEyesView, inLeaves, facing);
    this.playerCompositeView.sprite.setVisible(!inLeaves);
    if (inLeaves) {
      this.standingHitboxDisplay
        .setDisplaySize(bounds.width, bounds.height)
        .setVisible(this.hitboxDebug);
      this.rollingHitboxDisplay.setVisible(false);
      return;
    }

    const selection = selectPlayerAnimation(
      this.playerAnimation,
      this.playerState,
      GAME_PLAYER_CONFIG,
    );
    applyPlayerAnimation(this.playerSpriteView, selection, bounds.height);
    // The rolling ball tucks everything in; the tail would break its circle.
    syncPlayerCompositeView(
      this,
      this.playerCompositeView,
      this.playerSpriteView.sprite,
      this.tailState,
      {
        flipX: selection.flipX,
        flipY: selection.flipY,
        tailVisible: !rolling,
      },
      bounds.height,
    );
    if (this.tiredFlashOn) {
      this.playerCompositeView.sprite.setTintFill(TIRED_FLASH_COLOR);
    } else {
      this.playerCompositeView.sprite.clearTint();
    }

    this.standingHitboxDisplay
      .setDisplaySize(bounds.width, bounds.height)
      .setVisible(this.hitboxDebug && !rolling);
    this.rollingHitboxDisplay
      .setDisplaySize(bounds.width, bounds.height)
      .setVisible(this.hitboxDebug && rolling);
  }

  private syncSignPrompt(): void {
    const overlapping = this.level.signs.find((sign) =>
      rectsOverlap(this.playerState.bounds, sign),
    );

    if (overlapping) {
      this.signPrompt.setText(overlapping.text);
      this.signUntil = this.time.now + 2500;
    }
    this.signPrompt.setVisible(this.time.now < this.signUntil);
  }

  private finishLevel(): void {
    this.transitioning = true;
    this.stopSpeedLoops();
    const next = nextLevelId(this.levelId);
    if (next === undefined) {
      this.musicPlayer.stop();
      this.soundPlayer.play("win");
      this.scene.start(MenuScene.KEY, { message: `Chapter ${LEVELS[this.levelId].chapter} complete!`, levelId: this.levelId });
      return;
    }
    this.soundPlayer.play("levelComplete");
    // Keep BGM running across same-theme level transitions.
    this.scene.start(GameScene.KEY, { levelId: next });
  }
}
