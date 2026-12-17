import Phaser from "phaser";

import { gameConfig } from "@/game/config";

const game = new Phaser.Game(gameConfig);

window.addEventListener("message", (event) => {
  if (event.source !== window.parent || event.origin !== location.origin) return;
  if (event.data === "desktop:minimize") game.pause();
  if (event.data === "desktop:restore") game.resume();
});
