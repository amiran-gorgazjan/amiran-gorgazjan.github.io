import { easiest } from "./audit/progression";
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

const mode = new URLSearchParams(location.search).get("replay");
if (mode === "explorer" || mode === "simplest") {
  const audits = import.meta.glob<import("./audit/trace").Report>(
    "../../playtests/audit/level*.json",
    { import: "default" },
  );
  const loaded = await Promise.all(Object.values(audits).map((load) => load()));
  GameScene.replayFor = (url) => {
    const report = loaded.find(
      (r) => url === "/assets/maps/chapter-1/level" + r.id + ".json",
    );
    const full = report?.runs.filter((r) => r.section === -1) ?? [];
    const log =
      mode === "simplest"
        ? easiest(full)?.route.log
        : full.find((r) => r.label === "Explorer")?.log;
    return log && decode(log);
  };
}
