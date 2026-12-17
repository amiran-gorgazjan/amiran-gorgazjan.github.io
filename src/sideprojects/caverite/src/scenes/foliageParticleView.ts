import Phaser from "phaser";

import type { FoliageParticle } from "@/game/foliageParticles";
import { OVERLAY_TILE_DEPTH } from "@/levels";

export interface FoliageParticleView {
  readonly graphics: Phaser.GameObjects.Graphics;
}

export function createFoliageParticleView(scene: Phaser.Scene): FoliageParticleView {
  return {
    graphics: scene.add.graphics().setDepth(OVERLAY_TILE_DEPTH + 1),
  };
}

export function syncFoliageParticleView(
  view: FoliageParticleView,
  particles: readonly FoliageParticle[],
): void {
  const { graphics } = view;
  graphics.clear();
  for (const particle of particles) {
    graphics.fillStyle(particle.color, 1 - particle.age / particle.lifetime);
    graphics.fillRect(Math.floor(particle.x), Math.floor(particle.y), 1, 1);
  }
}
