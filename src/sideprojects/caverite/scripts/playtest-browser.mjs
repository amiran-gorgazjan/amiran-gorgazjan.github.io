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
  const reports = Array.from({ length: 20 }, (_, i) =>
    JSON.parse(readFileSync(`playtests/audit/level${i + 1}.json`, "utf8")),
  );
  for (const mode of ["speedrunner", "simplest", "explorer"]) {
    await page.goto(server.resolvedUrls.local[0] + "?replay=" + mode);
    await page.waitForFunction(() =>
      window.testGame?.scene?.isActive("MenuScene"),
    );
    const expected = Array.from({ length: 20 }, (_, i) => {
      const report = JSON.parse(
        readFileSync(`playtests/chapter-1/level${i + 1}.json`, "utf8"),
      );
      const full = reports[i].runs.filter((r) => r.section === -1 && r.log);
      const route =
        mode === "speedrunner"
          ? report
          : mode === "simplest"
            ? full.sort((a, b) => a.complexity.score - b.complexity.score)[0]
            : full.find((r) => r.label === "Explorer");
      return [i + 1, route.log.frames];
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
            if (!scene.replay)
              throw Error("Missing replay for " + scene.levelId);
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
    console.log(mode, "cleared all 20 levels on the recorded frames.");
  }

  // Re-enter each map to reconstruct the actual door state at contact.
  // Run the real scene update and respawn code. Suppress only transitions
  // to the next scene so we can inspect the last frame of every recovery.
  const tested = await page.evaluate(async (reports) => {
    const game = window.testGame;
    const { decode } = await import("/src/agent/recording.ts");
    const { rectsOverlap } = await import("/src/physics/index.ts");
    game.scene.stop("MenuScene");
    let time = 0,
      total = 0;
    for (const { id, runs } of reports) {
      let prefix = 0;
      for (const leg of runs.filter((r) => r.label === "Recovery")) {
        const i = leg.section - 1;
        prefix += runs.find((r) => r.label === "Explorer" && r.section === i)
          .log.frames;
        game.scene.start("GameScene", { levelId: id });
        const scene = game.scene.getScene("GameScene");
        const advance = (n) => {
          for (let j = 0; j < n; j++)
            scene.update((time += 1000 / 60), 1000 / 60);
        };
        const fail = (message) => {
          throw Error("Level " + id + ", CP " + (i + 1) + " " + message);
        };
        const start = scene.scene.start;
        const finish = scene.finishLevel;
        scene.scene.start = () => fail("unexpected transition or death");
        scene.finishLevel = () => {
          scene.transitioning = true;
        };
        advance(prefix);
        if (scene.activeCheckpointIndex !== i) fail("missed activation");
        scene.respawnPlayer();
        const idle = {
          moveX: 0,
          moveY: 0,
          jumpPressed: false,
          dashPressed: false,
          climbHeld: false,
        };
        scene.replay = [...Array(leg.lock).fill(idle), ...decode(leg.log)];
        scene.replayFrame = 0;
        advance(leg.lock);
        if (scene.respawnControlLockRemaining > 0)
          fail("control lock still active");
        advance(leg.log.frames);
        const target = scene.level.checkpoints[i + 1] ?? scene.level.goal;
        if (!rectsOverlap(scene.playerState.bounds, target))
          fail("missed recovery target");
        if (
          i + 1 < scene.level.checkpoints.length &&
          scene.activeCheckpointIndex !== i + 1
        )
          fail("did not save next marker");
        scene.scene.start = start;
        scene.finishLevel = finish;
        game.scene.stop("GameScene");
        total++;
      }
    }
    return total;
  }, reports);
  assert.equal(
    tested,
    reports.reduce((n, r) => n + r.design.sections.length - 1, 0),
  );
  assert.deepEqual(errors, []);
  console.log(tested, "checkpoints activated and recovered in GameScene.");
  await page.goto(server.resolvedUrls.local[0] + "audit.html#4");
  await page.waitForSelector("#runs button.active");
  await page.selectOption("#section", "1");
  await page.getByRole("button", { name: /^Recovery/ }).click();
  await page.click("#play");
  await page.waitForFunction(
    () => Number(document.querySelector("#frame").value) > 2,
  );
  await page.locator("#levels button").last().click();
  await page.waitForSelector("#sections button:nth-child(8)");
  for (const [section] of reports[19].design.sections.entries()) {
    await page.locator("#sections button").nth(section).click();
    const lows = reports[19].runs
      .filter((r) => r.section === section && r.log)
      .map((r) => r.complexity.score);
    assert.equal(
      Number(
        await page
          .locator("#metrics tr:first-child td:nth-child(2)")
          .textContent(),
      ),
      Math.min(...lows),
    );
    assert.equal(await page.inputValue("#section"), String(section));
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
