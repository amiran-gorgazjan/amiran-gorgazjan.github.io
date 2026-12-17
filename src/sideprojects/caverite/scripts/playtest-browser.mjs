import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";

// Run the actual scene update loop without waiting for display refresh.
// Only this test server exposes the Phaser instance.
const server = await createServer({
  server: { host: "127.0.0.1", port: 0, hmr: false },
  plugins: [
    {
      name: "test-game-handle",
      transform(source, id) {
        if (id.endsWith("/src/main.ts"))
          return source + "\nwindow.testGame = game;";
      },
    },
  ],
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(server.resolvedUrls.local[0] + "?replay");
  await page.waitForFunction(() =>
    window.testGame?.scene?.isActive("MenuScene"),
  );
  const expected = Array.from({ length: 20 }, (_, i) => {
    const report = JSON.parse(
      readFileSync(`playtests/chapter-1/level${i + 1}.json`, "utf8"),
    );
    return [i + 1, report.log.frames];
  });
  const result = await page.evaluate(
    (limit) => {
      const game = window.testGame;
      game.loop.sleep();
      const menu = game.scene.getScene("MenuScene");
      menu.startLevel(1);
      const completed = [];
      let time = performance.now();
      for (let i = 0; i < limit; i++) {
        game.headlessStep((time += 1000 / 60), 1000 / 60);
        if (game.scene.isActive("GameScene")) {
          const scene = game.scene.getScene("GameScene");
          if (!scene.replay) throw Error("Missing replay for " + scene.levelId);
          if (scene.transitioning)
            completed.push([scene.levelId, scene.replayFrame]);
        } else if (i > 1 && game.scene.isActive("MenuScene")) {
          return { completed, message: menu.message };
        }
      }
      throw Error("Replay exceeded its tick budget");
    },
    expected.reduce((sum, [, frames]) => sum + frames, 100),
  );
  assert.deepEqual(errors, []);
  assert.equal(result.message, "Chapter 1 complete!");
  assert.deepEqual(result.completed, expected);
  console.log("All 20 recordings cleared GameScene on their recorded frames.");
} finally {
  await browser?.close();
  await server.close();
}
