# QA checklist

Tested in this build with headless Chrome (SwiftShader WebGL) via Playwright scripts, at 1280×720 desktop, and 844×390 / 390×844 with emulated touch. **Nothing below has been tested on physical phones, tablets, gamepads, Safari or Firefox yet** — those rows say so.

| Area | Status | Notes |
|---|---|---|
| New game | ✅ Pass | Chapter card → wake sequence → objective |
| Continue | ✅ Pass | Autosave restores chapter, checkpoint, position, world state |
| Chapter progression 1→2→3 | ✅ Pass | Automated full run |
| Chapter transitions & summaries | ✅ Pass | Summary ignores input for 1.5 s so skip-spam can't dismiss it |
| End of current build | ✅ Pass | After Ch3: returns to menu with an honest "next build" notice |
| Movement & collision | ✅ Pass | Wall sliding; crouch blocks standing under low geometry |
| Button: press | ✅ Pass | Delay measured from waking; ORIEL comments on tracked behaviour only |
| Button: long / double / repeated | ✅ Pass | Distinct responses; counted by observer |
| Button: refusal | ✅ Pass | After 150 s without pressing; button goes dead; dead-press lines |
| Puzzle: breaker (success, overload trip, reset) | ✅ Pass | |
| Puzzle: Observation marks (any order) | ✅ Pass | Sealed prediction compared honestly |
| Puzzle: camera loop → Booth 4 | 🟡 Partial | Logic tested; full manual run recommended |
| Puzzle: die lock (correct / wrong / attempts) | ✅ Pass | |
| Puzzle hints | ✅ Pass | Tiered, counted |
| Dialogue & subtitles | ✅ Pass | Skip with Space / click; pauses with the game |
| Choices | ✅ Pass | Keys 1–n, arrows, click/tap |
| Narrative flags / trust | ✅ Pass | Verified in saved state |
| Save / load / slots | ✅ Pass | Manual slots, overwrite confirm, checksum |
| Corrupted save recovery | 🟡 Partial | Checksum + previous-autosave fallback implemented; tested by code review only |
| Storage unavailable | 🟡 Partial | Falls back to memory with a notice; not tested in a real private window |
| Inventory & Archive search | ✅ Pass | |
| Settings persistence | ✅ Pass | localStorage; applies live |
| Key rebinding | ✅ Pass | |
| Touch controls | 🟡 Emulated only | Joystick, look-drag, tap-to-use, buttons |
| Landscape-first (Android) | ⬜ Untested on device | Fullscreen + `orientation.lock('landscape')` on New Game/Continue |
| Portrait fallback (iOS) | 🟡 Emulated only | Handheld layout; no rotate prompt |
| Gamepad | ⬜ Untested on hardware | Standard mapping |
| PWA install | ⬜ Untested on device | Manifest + SW valid in Chrome |
| Offline | 🟡 Partial | SW precache verified to register; offline reload not yet tested end-to-end |
| Safari / Firefox | ⬜ Untested | |
| Performance | 🟡 Partial | Adaptive resolution active; real-device FPS not measured |
| Accessibility | 🟡 Partial | Text/subtitle size, reduced motion, captions, no colour-only puzzles, keyboard navigation of menus |

## Manual test script (10 minutes)
1. New Game → wait without pressing for 2.5 minutes → confirm refusal path.
2. New Game again → press within 40 s → confirm "Within tolerance" in the antechamber.
3. Crouch under the console before pressing → read the note → press → ORIEL references the note.
4. Breaker: try lights + door on together → main trips → solve → choose "Leave them off".
5. Ch2: read the memo in the hub → hold camera 5 → pull Booth 4's release → read roster.
6. Ch2: stand on marks in order C, B, A → ORIEL admits it was wrong.
7. Ch3: read all three roll sources → open Room 07 → take the die → listen to the cassette.
8. Pause → Save to slot 2 → Main menu → Load slot 2.
