import Phaser from "phaser";

import type { KeyDoorState } from "@/game/keyDoor";
import type { KeyDoorData } from "@/levels";

const KEY_SIZE = 16;
const DOOR_TEXTURE_WIDTH = 16;
const DOOR_TEXTURE_HEIGHT = 48;
const DOOR_TOP_FRAME = "top";
const DOOR_BOTTOM_FRAME = "bottom";
const GOLD_GLOW_COLOR = 0xffd86b;

function ensureDoorHalfFrames(scene: Phaser.Scene, textureKey: string): void {
  const texture = scene.textures.get(textureKey);
  if (texture.has(DOOR_TOP_FRAME)) {
    return;
  }

  const halfTextureHeight = DOOR_TEXTURE_HEIGHT / 2;
  texture.add(DOOR_TOP_FRAME, 0, 0, 0, DOOR_TEXTURE_WIDTH, halfTextureHeight);
  texture.add(
    DOOR_BOTTOM_FRAME,
    0,
    0,
    halfTextureHeight,
    DOOR_TEXTURE_WIDTH,
    halfTextureHeight,
  );
}

export interface KeyDoorView {
  readonly keyGlow: Phaser.GameObjects.Arc;
  readonly key: Phaser.GameObjects.Image;
  readonly doorTop: Phaser.GameObjects.Image;
  readonly doorBottom: Phaser.GameObjects.Image;
}

function createDoorHalf(
  scene: Phaser.Scene,
  definition: KeyDoorData,
  textureKey: string,
  bottom: boolean,
): Phaser.GameObjects.Image {
  return scene.add
    .image(
      definition.door.x,
      definition.door.y + (bottom ? definition.door.height / 2 : 0),
      textureKey,
      bottom ? DOOR_BOTTOM_FRAME : DOOR_TOP_FRAME,
    )
    .setOrigin(0)
    .setScale(
      definition.door.width / DOOR_TEXTURE_WIDTH,
      definition.door.height / DOOR_TEXTURE_HEIGHT,
    )
    .setDepth(3);
}

export function createKeyDoorViews(
  scene: Phaser.Scene,
  definitions: readonly KeyDoorData[],
  states: readonly KeyDoorState[],
  keyTexture: string,
  doorTexture: string,
): readonly KeyDoorView[] {
  ensureDoorHalfFrames(scene, doorTexture);
  const views = definitions.map((definition) => ({
    keyGlow: scene.add
      .circle(definition.key.x, definition.key.y, 8, GOLD_GLOW_COLOR, 0.18)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(3),
    key: scene.add
      .image(definition.key.x, definition.key.y, keyTexture)
      .setDisplaySize(KEY_SIZE, KEY_SIZE)
      .setDepth(4),
    doorTop: createDoorHalf(scene, definition, doorTexture, false),
    doorBottom: createDoorHalf(scene, definition, doorTexture, true),
  }));

  syncKeyDoorViews(views, definitions, states);
  return views;
}

export function destroyKeyDoorViews(views: readonly KeyDoorView[]): void {
  for (const view of views) {
    view.keyGlow.destroy();
    view.key.destroy();
    view.doorTop.destroy();
    view.doorBottom.destroy();
  }
}

function openingEase(progress: number): number {
  return 1 - Math.pow(1 - progress, 3);
}

function doorShake(state: KeyDoorState): number {
  if (state.phase !== "opening" || state.doorOpenProgress >= 0.45) {
    return 0;
  }
  const strength = 1 - state.doorOpenProgress / 0.45;
  return Math.round(Math.sin(state.phaseElapsed * 95) * 2 * strength);
}

export function syncKeyDoorViews(
  views: readonly KeyDoorView[],
  definitions: readonly KeyDoorData[],
  states: readonly KeyDoorState[],
): void {
  for (let index = 0; index < states.length; index += 1) {
    const state = states[index];
    const definition = definitions[index];
    const view = views[index];
    if (state === undefined || definition === undefined || view === undefined) {
      continue;
    }

    const keyVisible = state.phase !== "opening" && state.phase !== "open";
    const idleBob = state.phase === "idle" ? Math.sin(state.age * 4) * 2 : 0;
    const keyPulse =
      state.phase === "unlocking"
        ? 1 + Math.sin(state.phaseElapsed * 36) * 0.12
        : 1 + Math.sin(state.age * 5) * 0.04;
    const keyAngle =
      state.phase === "unlocking"
        ? state.phaseElapsed * 1_080
        : state.phase === "following"
          ? Math.sin(state.age * 3) * 12
          : Math.sin(state.age * 2) * 5;
    view.key
      .setPosition(state.keyPosition.x, state.keyPosition.y + idleBob)
      .setAngle(keyAngle)
      .setScale(keyPulse)
      .setVisible(keyVisible);
    view.keyGlow
      .setPosition(state.keyPosition.x, state.keyPosition.y + idleBob)
      .setScale(keyPulse + 0.12)
      .setAlpha(0.14 + (Math.sin(state.age * 7) + 1) * 0.06)
      .setVisible(keyVisible);

    const openingProgress =
      state.phase === "open" ? 1 : state.doorOpenProgress;
    const split = openingEase(openingProgress) * definition.door.height * 0.55;
    const alpha = 1 - openingProgress * openingProgress;
    const shake = doorShake(state);
    const doorVisible = state.phase !== "open";
    view.doorTop
      .setPosition(definition.door.x + shake, definition.door.y - split)
      .setAlpha(alpha)
      .setVisible(doorVisible);
    view.doorBottom
      .setPosition(
        definition.door.x - shake,
        definition.door.y + definition.door.height / 2 + split,
      )
      .setAlpha(alpha)
      .setVisible(doorVisible);

    if (state.phase === "opening" && openingProgress < 0.25) {
      view.doorTop.setTint(0xffe495);
      view.doorBottom.setTint(0xffe495);
    } else {
      view.doorTop.clearTint();
      view.doorBottom.clearTint();
    }
  }
}
