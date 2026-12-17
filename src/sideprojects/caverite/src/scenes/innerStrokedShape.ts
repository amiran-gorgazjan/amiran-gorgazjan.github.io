import type Phaser from "phaser";

/** Pixel thickness of the inner outline on character hitbox visuals. */
export const INNER_STROKE_WIDTH = 1;

export function innerFillSize(outerSize: number): number {
  return Math.max(0, outerSize - INNER_STROKE_WIDTH * 2);
}

export function innerFillRadius(outerRadius: number): number {
  return Math.max(0, outerRadius - INNER_STROKE_WIDTH);
}

export interface InnerStrokedShape {
  readonly container: Phaser.GameObjects.Container;
  setPosition(x: number, y: number): this;
  setFillStyle(color: number): this;
  setDisplaySize(width: number, height: number): this;
  setVisible(visible: boolean): this;
  setDepth(value: number): this;
  destroy(): void;
}

function createInnerStrokedShape(
  container: Phaser.GameObjects.Container,
  fill: Phaser.GameObjects.Shape,
  resize: (width: number, height: number) => void,
): InnerStrokedShape {
  const view: InnerStrokedShape = {
    container,
    setPosition(x, y) {
      container.setPosition(x, y);
      return view;
    },
    setFillStyle(color) {
      fill.setFillStyle(color);
      return view;
    },
    setDisplaySize(width, height) {
      resize(width, height);
      return view;
    },
    setVisible(visible) {
      container.setVisible(visible);
      return view;
    },
    setDepth(value) {
      container.setDepth(value);
      return view;
    },
    destroy() {
      container.destroy(true);
    },
  };
  return view;
}

/** Filled rectangle whose 1px outline sits entirely inside `width` × `height`. */
export function addInnerStrokedRectangle(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  fillColor: number,
  strokeColor: number,
): InnerStrokedShape {
  const outline = scene.add.rectangle(0, 0, width, height, strokeColor);
  const fill = scene.add.rectangle(
    0,
    0,
    innerFillSize(width),
    innerFillSize(height),
    fillColor,
  );
  return createInnerStrokedShape(
    scene.add.container(x, y, [outline, fill]),
    fill,
    (nextWidth, nextHeight) => {
      outline.setScale(1).setSize(nextWidth, nextHeight);
      fill
        .setScale(1)
        .setSize(innerFillSize(nextWidth), innerFillSize(nextHeight));
    },
  );
}

/** Filled circle whose 1px outline sits entirely inside `radius`. */
export function addInnerStrokedCircle(
  scene: Phaser.Scene,
  x: number,
  y: number,
  radius: number,
  fillColor: number,
  strokeColor: number,
): InnerStrokedShape {
  const outline = scene.add.circle(0, 0, radius, strokeColor);
  const fill = scene.add.circle(0, 0, innerFillRadius(radius), fillColor);
  return createInnerStrokedShape(
    scene.add.container(x, y, [outline, fill]),
    fill,
    (nextWidth, nextHeight) => {
      const nextRadius = Math.min(nextWidth, nextHeight) / 2;
      outline.setScale(1).setRadius(nextRadius);
      fill.setScale(1).setRadius(innerFillRadius(nextRadius));
    },
  );
}
