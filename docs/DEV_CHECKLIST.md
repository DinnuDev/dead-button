# Development checklist

Legend: ✅ implemented and tested · 🟡 implemented, partially tested / needs device testing · ⬜ not started

## Phase 1 — Design
- ✅ Narrative bible (world, timeline, characters, mysteries, branching, four endings) — `docs/NARRATIVE_BIBLE.md`
- ✅ Game design document (pillars, loop, button grammar, observer, systems, chapter plan, UI design system) — `docs/GAME_DESIGN.md`
- ✅ Technical architecture — `docs/ARCHITECTURE.md`

## Phase 2 — Playable foundation
- ✅ Bootstrap, error boundary, WebGL-unavailable message
- ✅ Three.js renderer, quality presets, adaptive resolution, tab-hidden pause
- ✅ Data-driven level builder (rooms, walls with door/window gaps, doors, props, lights, triggers)
- ✅ Procedural textures and materials (no external assets)
- ✅ First-person controller: walk, run, crouch, look, AABB collision with sliding, head bob
- ✅ Interaction system: centre raycast, prompts, occlusion, button grammar (press / long / double)
- ✅ Main menu with 3D background
- ✅ Landscape-first layout (fullscreen + orientation lock attempt; portrait handheld layout)
- ✅ Audio engine: procedural ambience per area, button signature, SFX, voice textures, captions

## Phase 3 — Core systems
- ✅ Dialogue (speaker styles, conditional lines, side effects, skip, game-time pacing)
- ✅ Choices (keyboard 1–n / arrows, mouse, touch, gamepad; optional timeout)
- ✅ Narrative flags, trust axes, choice log
- ✅ Behaviour observer (press delay, presses, long/double, refusals, compliance, curiosity, distance, hints, predictions beaten)
- ✅ Inventory, documents, recordings, searchable Archive (per run + across runs)
- ✅ Objectives (main + optional) and hints (H key / HINT button / puzzle hints)
- ✅ Save system: IndexedDB, autosave + recovery copy, 3 manual slots, checksum, migrations, memory fallback
- ✅ Checkpoints with world restoration from flags
- ✅ Settings (audio, video, controls + rebinding, accessibility, data)
- 🟡 Touch controls (tested with emulated touch in Chrome; needs real-device pass)
- 🟡 Gamepad (standard mapping implemented; not tested with hardware)

## Phase 4 — Campaign
- ✅ Chapter 1 — The Button (breaker puzzle, refusal path, hidden note, session log)
- ✅ Chapter 2 — The Observation Wing (three-mark observation puzzle, camera-loop infiltration, Booth 4, sealed prediction check)
- ✅ Chapter 3 — Subject 07 (die-lock deduction, Noor's room, Room 12, intake board, first Static fragment)
- ⬜ Chapter 4 — The Silent Floor (coolant valve sequence; restore or leave ORIEL blind; things move when unwatched)
- ⬜ Chapter 5 — The Other Voice (frequency matching; Static; tell ORIEL or keep secret)
- ⬜ Chapter 6 — Memory Leak (photo-vs-room inconsistency puzzle)
- ⬜ Chapter 7 — The Human Archive (sound-pattern reconstruction; Noor's real last recording)
- ⬜ Chapter 8 — The Control Experiment (prediction duel vs ORIEL)
- ⬜ Chapter 9 — The Last Operator (reconstruct Protocol 9 from documents)
- ⬜ Chapter 10 — Dead Button (final chamber; rewire the dead button)

## Phase 5 — Endings & replay
- ✅ Chapter select (unlocks per completed chapter; replay does not overwrite the campaign autosave)
- ✅ Achievements framework (5 achievements live in chapters 1–3)
- ✅ New Game+ hooks (run number increments, `ngplus` flag) — content that uses it arrives with later chapters
- ⬜ Endings: The Exit, The Operator, The Shutdown, The Last Press

## Phase 6 — Polish
- 🟡 Lighting/atmosphere pass done for chapters 1–3; more prop variety planned
- ⬜ Animated proxies (currently rigid poses that reposition)

## Phase 7 — Delivery
- ✅ PWA manifest, icons (incl. maskable), versioned service worker, offline status in menu
- ✅ README, PRIVACY, QA checklist
- 🟡 Cross-browser device testing (see QA_CHECKLIST.md)

## Next exact tasks
1. Build Chapter 4 (`data/chapters/ch04.js`, `src/chapters/ch04.js`, `data/documents/ch04.js`, `src/puzzles/ValvePuzzle.js`), register it in `src/chapters/index.js` (`playable: true`, add loader) and run `node tools/build-asset-manifest.mjs`.
2. Add the "watched object" mechanic used in Ch2's proxy as a reusable helper for Ch4.
3. Continue chapters 5–10 in order, then the four endings and their epilogues.
