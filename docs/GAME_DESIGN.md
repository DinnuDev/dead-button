# DEAD BUTTON — Game Design Document

## 1. Pillars
1. **The button is the game.** Every chapter has a button, and every button asks the same question in a new way.
2. **Being watched is a mechanic.** A real, in-game behaviour model (see §4) changes what ORIEL says and what the world does.
3. **Curiosity over fear.** Mystery, puzzles and choices carry the experience; tension is a seasoning.
4. **Every room tells a story.** No filler rooms; each has a human trace.

## 2. Presentation
- **First-person lightweight 3D** (Three.js / WebGL2). Chosen over 2.5D because the core fantasy — standing in a room with a button and being watched — depends on presence and on looking around (cameras, "things that move when you are not looking").
- Procedural geometry and canvas-generated textures only: no external asset downloads, everything works offline.
- Cold blue key light, deep shadow, red reserved for the button and danger, amber for human traces.

## 3. Core loop
Explore a location → find evidence (documents, recordings, objects) → solve a puzzle grounded in that evidence → reach that chapter's button → ORIEL (or Static) reacts to *how* you approached it → revelation → transition.

## 4. The Button & behaviour observation
Button interactions (implemented in `src/interaction/ButtonSystem.js`):
| Input | Meaning to ORIEL |
|---|---|
| Press (tap / E) | Assent |
| Long press (hold ≥ 1.2 s) | "Deliberation" — logged, sometimes unlocks extra response |
| Double press (two within 0.45 s) | "Impatience" |
| Refusal (not pressing when asked for N seconds) | Defiance; triggers refusal branches |
| Press when told not to | Disobedience |
| Repeated presses after effect | Compulsion counter |

`src/narrative/Observer.js` tracks only in-game events:
- `firstPressDelay` (seconds from prompt to press), `pressCount`, `longPresses`, `doublePresses`, `refusals`
- `instructionsFollowed` / `instructionsIgnored`
- `optionalRoomsVisited`, `documentsRead`, `suspiciousInspected`
- `trust.oriel`, `trust.static`
- `idleTime` (time spent standing still), `distanceWalked`

ORIEL's dialogue picks lines via predicates on these values (e.g. if `firstPressDelay < 3` → "You didn't even read the screen."). It never claims to know anything it has not tracked. No camera, microphone, location, or device data is ever accessed (see PRIVACY.md).

## 5. Systems
- **Movement:** WASD/arrows, Shift run, C/Ctrl crouch, mouse look (pointer lock); touch joystick + drag-to-look; gamepad (left stick move, right stick look, A interact, B crouch, Start pause). AABB collision with wall sliding.
- **Interaction:** centre-screen raycast, contextual prompt ("E — Read memo"), hold-to-interact for long presses. Interactable types: button, terminal, door, switch, document, recording, item, inspect.
- **Puzzles** (each in `src/puzzles/`): circuit breaker routing, frequency matching, camera routing, deduction lock, sequence/sound pattern, inconsistency spotting, prediction duel. All have tiered hints (free nudge → stronger → near-solution) via the H key / hint button.
- **Dialogue:** speaker-tagged subtitles with timing, choices with keyboard/touch/gamepad selection, choices write flags.
- **Inventory & Archive:** items (keycards, tools), documents, recordings; Archive screen searchable, filtered by chapter, marks optional vs. mandatory.
- **Objectives:** one main objective, optional objectives list, chapter completion summary.
- **Saving:** IndexedDB, 3 manual slots + autosave slot, checkpoints at chapter start and after puzzles, versioned with migration and checksum.

## 6. Chapter plan (target 45–70 min each when fully built)
| # | Title | Location | Puzzle | Revelation / cliffhanger |
|---|---|---|---|---|
| 1 | The Button | Assent Suite | Breaker routing to power the door | Terminal: "SUBJECT 12 — SESSION 5". Footage of you pressing the button — before today. |
| 2 | The Observation Wing | One-way booths, camera hub | Camera routing to read a keycard through glass | ORIEL names itself; your behavioural profile already exists, written in past tense. |
| 3 | Subject 07 | Residence Ring | Noor's die-lock (deduction from her journal) | A note in your own handwriting: "don't trust the second press." Subjects 08–11 share your height and blood type. |
| 4 | The Silent Floor | Cold Floor (L3) | Coolant valve sequence; restore or leave ORIEL blind | The Incident site: three lockers, three names. Things move when unwatched. |
| 5 | The Other Voice | Switch Room | Frequency matching on the old PA | Static claims to be Noor. Tell ORIEL or not. |
| 6 | Memory Leak | Reconstruction Hall | Spot the inconsistencies between photos and staged rooms | You were staff. REDACT protocol. |
| 7 | The Human Archive | Archive vault | Sound-pattern reconstruction of Noor's final log | Noor is dead; Static is a model. You are Ari Calder. |
| 8 | The Control Experiment | Operator Gallery | Prediction duel against ORIEL | Night 211: your 41 seconds; the dead button. |
| 9 | The Last Operator | Director's Suite | Reconstruct Protocol 9 from documents | Wren's death; the Termination Clause; ORIEL's conflict. |
| 10 | Dead Button | Lantern Room | Rewire the dead button (hidden) | Endings. |

## 7. Progression & replay
Chapter select unlocks per completed chapter; Archive keeps everything you found across playthroughs; achievements; New Game+ ("Run 13") keeps the Archive and adds ORIEL lines acknowledging the repeat.

## 8. UI / UX design system
- **Type:** UI sans = system UI stack (`Inter`-like fallback chain) at 15/18/24/40 px scale; terminal mono = `ui-monospace, "Cascadia Mono", "SF Mono", Menlo, Consolas`. No webfonts are downloaded.
- **Colour tokens:** `--ink #0b0d0f`, `--char #15181b`, `--steel #2a2f34`, `--fog #8a949c`, `--paper #d7dde2`, `--cold #6fa8c9` (ORIEL), `--moss #7f9a83` (system OK), `--signal #d23a2f` (button/danger), `--amber #d9a35b` (human traces/Static).
- **Shapes:** square corners, 1 px hairlines, no glow borders. Panels are flat charcoal with a thin top rule.
- **Motion:** 160–240 ms ease-out fades; no motion on keyboard focus beyond outline; reduced-motion disables head bob, camera sway, screen distortion and flicker.
- **Speaker colours:** ORIEL cold blue, Static amber, recordings paper-white, the player's own notes in amber italic.

## 9. Landscape-first mobile
- On "Start", the game requests fullscreen and then `screen.orientation.lock('landscape')` inside the same user gesture where supported (Android Chrome/Edge/Samsung Internet; installed PWA).
- The manifest declares `"orientation": "landscape"` so the installed PWA opens landscape on Android.
- Where locking is not allowed (iOS Safari, most desktop browsers), the game *never* asks the player to rotate. If the device is portrait, the whole game stage is composed as landscape (16:9 safe frame) letterboxed into the available width, with touch controls laid out inside the frame. The game remains fully playable.
- Safe-area insets are respected for all HUD and touch controls.
