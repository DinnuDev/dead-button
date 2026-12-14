# DEAD BUTTON

A psychological sci-fi mystery in first-person 3D. You wake in a sealed research facility with one red button, and a voice thanks you for pressing it.

> **Build status (honest):** this is a phased build. Chapters 1–3 are complete and playable (roughly 35–60 minutes in total, depending on how much you explore). Chapters 4–10 and the four endings are fully designed in `docs/NARRATIVE_BIBLE.md` but **not built yet**; they show as "in development" in Chapter Select, and the game says so when you reach the end of Chapter 3. See `docs/DEV_CHECKLIST.md`.

## Run locally

No build step and no dependencies to install. Serve the folder over HTTP (ES modules and the service worker do not work from `file://`):

```bash
cd dead-button
npx http-server -p 8080 -c-1 .     # or: python3 -m http.server 8080
# open http://localhost:8080
```

To test on a phone on the same network, open `http://<your-computer-ip>:8080`. Service workers and installation need HTTPS everywhere except `localhost`, so for PWA testing on a device use a static host (below) or a tunnel.

## Deploy

Upload the folder as-is to any static host (GitHub Pages, Netlify, Cloudflare Pages, S3 + CloudFront, nginx). Requirements:

- Serve over **HTTPS**.
- `.js` must be served as `text/javascript` (all mainstream hosts do this).
- After changing any file, run `node tools/build-asset-manifest.mjs` so the service worker sees a new version and players get an update notice.
- After changing a level in `data/chapters/`, run `node tools/check-levels.mjs`. It reports any room, door, trigger or interactable the player can't reach (for example, furniture placed in a doorway). Mark rooms that are only meant to be seen, never entered, with `sealed: true`.

### Render

This repo includes `render.yaml`. On Render it deploys as a static site: build command `node tools/build-asset-manifest.mjs`, publish directory `.`. Every push to `main` redeploys.

## Controls

| Action | Keyboard / mouse | Touch | Gamepad |
|---|---|---|---|
| Move | WASD / arrows | Left joystick | Left stick |
| Look | Mouse (click the view to capture the pointer) | Drag on the right side | Right stick |
| Interact / press | E or Enter, or left click while captured | USE button, or tap the right side | A |
| Hold (long press) | Hold E | Hold USE | Hold A |
| Run | Shift (hold) | RUN (toggle) | LT / L3 |
| Crouch | C or Ctrl (toggle) | CROUCH | B |
| Archive | Tab or I | ARCHIVE | Y |
| Hint | H | HINT | X |
| Pause | Esc or P | II | Start |
| Skip a line of dialogue | Space, or click the subtitle | Tap the subtitle | — |

All keyboard bindings can be changed in Settings → Controls.

## Landscape-first on mobile

- When you tap **New Game** or **Continue**, the game requests fullscreen and then `screen.orientation.lock('landscape')` in the same gesture. This works on Android Chrome, Edge and Samsung Internet, and the installed app opens in landscape because the manifest declares it.
- **iOS Safari does not let websites lock orientation or enter fullscreen** (as of iOS 18). There, and anywhere else locking is refused, the game never asks you to rotate. In portrait it keeps a landscape-composed 16:9 view at the top and moves the touch controls into the space below, like a handheld, and the game stays fully playable. Turning the phone sideways gives the full-screen landscape layout.
- Safe-area insets (notches, home indicators) are respected for the HUD and touch controls.

## Browser compatibility

| Browser | Status |
|---|---|
| Chrome / Edge 110+ (desktop, Android) | Supported. Fullscreen and orientation lock work on Android. |
| Firefox 115+ (desktop) | Supported. Orientation lock is not available on desktop (not needed). |
| Safari 16.4+ (macOS) | Supported. |
| Safari iOS 16.4+ | Playable. No orientation lock or fullscreen in the browser (portrait handheld layout instead). "Add to Home Screen" gives a full-screen standalone app. |
| Samsung Internet 20+ | Expected to work like Chrome on Android; not yet tested on a device. |

Requires WebGL (WebGL 2 preferred, WebGL 1 fallback). If WebGL is unavailable the game shows a clear message instead of a blank screen.

## Saves and privacy

Progress is saved to **IndexedDB** on your device: one autosave (plus the previous autosave as a recovery point) and three manual slots. Settings use localStorage. Nothing is sent anywhere. See `PRIVACY.md`.

## Project structure

```
index.html  manifest.json  service-worker.js  asset-manifest.json
src/        core · engine · player · controls · interaction · narrative · puzzles · ui · save · settings · audio · chapters · utils
data/       chapters (level layouts) · documents (all readable text and recording transcripts) · items.js
styles/     base · layout · ui · game · mobile · accessibility
vendor/     three.module.js + three.core.js (r187, MIT)
assets/     icons
docs/       NARRATIVE_BIBLE · GAME_DESIGN · ARCHITECTURE · DEV_CHECKLIST · QA_CHECKLIST
tools/      build-asset-manifest.mjs
```

Architecture notes are in `docs/ARCHITECTURE.md`. Everything you see and hear is generated at runtime (procedural geometry, canvas textures, Web Audio synthesis), so there are no asset files to license or lose.

## Debugging

`window.__game` exposes the running game in the console (state, world, player) for QA.
