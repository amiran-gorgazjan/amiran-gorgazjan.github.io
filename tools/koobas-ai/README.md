# Koobas AI playtester

From the repository root, install once with `bun install` and `bunx playwright install chromium`. Start Ollama with the desktop app or `ollama serve`. The default model must already be installed.

```sh
ollama pull hf.co/JonathanColetti/Qwen3.8-27B-Uncensored-GGUF:Q4_K_M
bun run koobas-ai
```

Skip the pull if you already have this model. The headed Chromium window starts paused. Closing it ends the controller. The server listens only on loopback. Nothing is built into the public site.

## Playing

- **Step** asks for one keypress. **Start** continues automatically. Help and inventory can take several decisions without advancing a game turn.
- **Pause** and **Stop** both cancel pending inference and allow manual play. Click inside the game to use the keyboard. A keypress already sent will finish. Resume with Start or Step.
- **New game** accepts an optional unsigned 32-bit seed. **Retry seed** replays the same cave. The game starts as the Wanderer. Reloading the dashboard restarts the cave.
- **Settings** controls the decision limit per run (0 means unlimited), extended thinking and automatic fresh runs after death or victory. Defaults are unlimited, thinking off and auto-restart off. At the limit, raise it or start a new game. Step never auto-restarts.
- A repeated-view warning helps spot loops. The controller does not intervene. If inference fails or the screen or notes change during a request, check the message and resume.

## Context and records

Edit [system.md](system.md) to change the instructions for the next decision. Every keypress uses a fresh Ollama chat with instructions, the current notes, up to 20 recent AI keypresses, rendered game text and allowed keys. Each keypress includes its reason, turn and whether the screen changed. NO CHANGE flags possible blocked moves. This history survives pauses, resets on every new run or retry, and uses none of the memory.md allowance. The controller simplifies floor textures and marks unknown cells with `?`. It retains one ring of unknown space around the cropped view and labels sides where visible or remembered floor reaches the crop. It reads the visible interface, including menus, without accessing the simulation. The game itself remembers explored terrain. Ollama can keep the weights resident for 30 minutes after a request.

The model calls `play_turn` with a key, a brief reason and optionally an append, exact edit or replacement of the notes. Invalid responses get one constrained JSON retry. Only a validated choice can trigger a keypress. The dashboard shows the latest prompt and the last 100 decisions.

- `.local/koobas-ai/memory.md` persists across games. Edit or clear it in the dashboard or on disk while paused. The limit is 4,096 UTF-16 code units. Use one controller at a time because they share this file.
- `.local/koobas-ai/runs/<run-id>.jsonl` records each AI decision, including the seed, before and after screens, stats, timing and memory snapshots. Clearing memory leaves these local recordings intact. They are never sent back to the model. Remove old recordings when no longer needed.

Both paths are ignored by Git. Run `bun test tools/koobas-ai` for model and memory tests, and `bun tools/koobas-ai/smoke.ts` for an isolated Chromium test with scripted decisions.
