You already have a playable PoC (5 levels, wall climb/grab/stamina, menu, Tiled maps). For [itch.io](http://itch.io), prioritize **shipping a complete browser page** over more mechanics.

## Must haves

1. **Production build + [itch.io](http://itch.io) packaging**

   - `basevite` config that works when hosted under an itch path (or as a zip of `dist/`)

   - Verify `npm run build` + open the built game locally; fix any broken asset paths

2. **Game identity**

   - Real title, short itch page blurb, controls list that matches the game

   - Cover image + at least one screenshot/GIF (itch converts poorly without visuals)

3. **Complete loop**

   - Clear win/end state after level 5 (not “back to menu with a message” that still feels unfinished)

   - Pause / Esc → menu that doesn’t feel like a crash

   - Death/respawn (fall off map, pit death) — currently easy to soft-fail without a proper restart

4. **Feel polish on what you already have**

   - Death → respawn at checkpoint/spawn

   - Goal feedback (sound or visual) so progression is obvious

   - One pass of level QA: every level completable without softlocks; stamina/walls fair

5. **Input & accessibility basics**

   - Remappable or at least documented controls on the itch page

   - Focus the canvas on click so keyboard works without weird browser focus issues

   - Don’t require a console open; no debug overlays in the release build

6. **Legal / itch hygiene**

   - Credits (Phaser, fonts, tiles if any non-original art/audio)

   - License note if you ship open source; “inspired by Celeste” wording (don’t imply official)

## Nice to haves

1. **Juice** — particles, screen shake, better jump/land/wall-grab feedback  

2. **Audio** — jump/land/goal SFX + short music loop (huge perceived quality bump)  

3. **Art pass** — player sprite animation, nicer tileset, parallax background  

4. **Meta progression** — level select unlocks, best times, collectibles  

5. **More mechanics** — dash polish, ladders/doors, springs, moving platforms

6. **Mobile/touch** — optional; itch browser games can be desktop-first  

7. **Save** — localStorage for unlocked levels / options  

8. **Options menu** — volume, fullscreen, mute  

9. **More levels** — only after the loop and packaging feel solid  

10. **Gamepad support**

## Suggested order before upload

| Priority | Item |

|---|---|

| 1 | itch build + asset paths |

| 2 | death/respawn + solid end-of-game |

| 3 | page assets (cover, screenshots, description) |

| 4 | one QA pass on all 5 levels |

| 5 | SFX (even minimal) if time allows |

| 6 | everything else as polish after first public page |

**Bar for “ready to try [itch.io](http://itch.io)”:** someone can open the page, finish all levels without stuck states, understand controls from the page, and see a clear ending — even if art/audio are still placeholder.

If you want, next we can turn this into a short implementation checklist and start with packaging + death/respawn.