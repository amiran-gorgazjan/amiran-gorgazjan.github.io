import { GameScene } from "@/scenes/GameScene";
import { decode, type Recording } from "./recording";

// Loaded only by the Vite development entry point with ?replay.
const reports = import.meta.glob<{ log: Recording }>(
  "../../playtests/chapter-1/level*.json",
  {
    eager: true,
    import: "default",
  },
);

GameScene.replayFor = (mapUrl) => {
  const report = reports[mapUrl.replace("/assets/maps/", "../../playtests/")];
  return report && decode(report.log);
};
