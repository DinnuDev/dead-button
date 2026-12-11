# DEAD BUTTON — Technical Architecture

## Decisions (brief)
- **Vanilla ES modules + Three.js (vendored, r187).** No build step: the folder is deployable as-is to any static host. Three.js is vendored in `/vendor` so the PWA works offline and nothing depends on a CDN.
- **Logic/render separation.** Gameplay state (flags, observer, inventory, objectives, puzzles, saves) never touches Three.js. The `World` owns all Three.js objects; chapters describe levels as data and scripts talk to the world through a small context API (`ctx`).
- **Narrative as data.** Dialogue, documents and level layouts live in `/data`. Chapter logic (`/src/chapters`) only wires events → dialogue keys → flags.
- **Procedural assets.** Textures are drawn into canvases at load (`src/engine/Textures.js`); geometry is built from primitives with shared geometries/materials (reuse = fewer GPU uploads). Audio is synthesised with Web Audio (`src/audio/AudioEngine.js`) — no audio files to download or license.
- **Event bus.** Systems communicate through `core/EventBus.js` (`interact`, `flag`, `objective`, `item`, `dialogue:end`, `save`…), so UI can be swapped without touching game logic.

## Module map
```
index.html            shell: stage, UI layers, touch deck
service-worker.js     versioned precache + runtime cache
manifest.json         PWA manifest (landscape, standalone)
src/main.js           bootstrap, error boundary
src/core/             Game (state machine + loop), EventBus, Layout (landscape-first stage)
src/engine/           Renderer (adaptive resolution), Textures, Materials, LevelBuilder, World (doors, lights, anim)
src/player/           Player (FPS controller, AABB collision, crouch, run, bob)
src/controls/         Input (keyboard/mouse/touch/gamepad, rebinding)
src/interaction/      Interaction (raycast + prompts + hold), ButtonSystem (press/long/double/refusal)
src/narrative/        Flags, Observer, Dialogue, ChapterManager
src/puzzles/          PuzzleHost + one module per puzzle type
src/inventory/        Inventory (items, documents, recordings)
src/ui/               Menu, HUD, DialogueUI, TerminalUI, ArchiveUI, SettingsUI, PauseUI, Toasts, Endings
src/save/             SaveSystem (IndexedDB, slots, versioning, checksum, fallback)
src/settings/         Settings (localStorage, defaults, apply)
src/audio/            AudioEngine (procedural ambience, SFX, intercom voice texture)
src/chapters/         chNN.js — chapter scripts
data/                 chapters/ (layouts), dialogue/, documents/
```

## Save format (v2)
`{ version, slot, savedAt, chapter, checkpoint, flags, observer, trust, inventory, objectives, puzzles, endings, achievements, playTime, checksum }`
- Checksum: FNV-1a over the JSON body; mismatch → mark corrupt, offer the previous autosave (two rotating autosave records kept).
- Migration: `migrations[version]` functions upgrade older saves step by step.
- Storage unavailable (private mode, quota): falls back to in-memory with a visible "Saves unavailable" notice.

## Performance
- Pixel ratio capped by quality preset (Low 0.75 / Medium 1 / High min(devicePixelRatio, 2)); adaptive resolution lowers scale when frame time > 22 ms for 2 s.
- Shadows only on High. Max 6 dynamic point lights per chapter; the rest is baked as emissive surfaces.
- Shared geometries & materials; render loop pauses when the tab is hidden; audio context suspended.
- Only the current chapter's level is built; previous level is disposed (geometry/material/texture `dispose()`).
