import type Phaser from "phaser";

export interface CenteredLabelOptions {
  readonly y?: number;
  readonly color?: string;
  readonly fontSize?: string;
}

export function addCenteredLabel(
  scene: Phaser.Scene,
  text: string,
  options: CenteredLabelOptions = {},
): Phaser.GameObjects.Text {
  return scene.add
    .text(scene.scale.width / 2, options.y ?? scene.scale.height / 2, text, {
      color: options.color ?? "#f5f7ff",
      fontFamily: "system-ui, sans-serif",
      fontSize: options.fontSize ?? "48px",
      align: "center",
    })
    .setOrigin(0.5);
}
