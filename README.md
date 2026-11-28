# Pizit

**Pizit** is short for "piece it together": a cozy jigsaw puzzle that runs entirely in your browser. Turn your own photo (or one of the built-in pictures) into real interlocking pieces, turn them the right way up, drag them around, and feel them snap together.

![Pizit home screen](docs/screenshots/home.jpg)

- **Real pieces.** Tabs and sockets, not square tiles. Neighbours share the exact same edge, so the finished picture is seamless.
- **Your photos stay yours.** Everything is processed on your device. There is no server and nothing is uploaded.
- **Feels like a table.** Pieces start scattered and turned. Tap to turn, press and hold to move, drag empty space to pan, pinch or scroll to zoom.
- **Pick up where you left off.** Unfinished puzzles are saved in your browser, and Pizit installs as an app and works offline.

---

## Contents

- [Screenshots](#screenshots)
- [How to play](#how-to-play)
- [Features](#features)
- [Getting started](#getting-started)
- [Deploy to Vercel](#deploy-to-vercel)
- [Does it need a backend?](#does-it-need-a-backend)
- [Project structure](#project-structure)
- [How it works](#how-it-works)
- [Customising](#customising)
- [Browser support](#browser-support)
- [Troubleshooting](#troubleshooting)
- [Roadmap](#roadmap)
- [Credits and licenses](#credits-and-licenses)

---

## Screenshots

| Choose a picture | Set up the puzzle |
| --- | --- |
| ![Preset gallery](docs/screenshots/presets.jpg) | ![Setup screen with crop, difficulty and timer](docs/screenshots/setup.jpg) |
| Upload a photo or pick a built-in illustration. | Crop, choose the number of pieces, and pick a timer. |

| Scattered start | Solving |
| --- | --- |
| ![Pieces scattered and turned around the board](docs/screenshots/play-start.jpg) | ![Half-finished puzzle with the picture preview window open](docs/screenshots/play-progress.jpg) |
| Every piece starts turned away from upright. | The preview window shows the finished picture without covering the board. |

| Pause | Done |
| --- | --- |
| ![Pause dialog](docs/screenshots/pause.jpg) | ![Completion card with time and piece count](docs/screenshots/complete.jpg) |
| The clock stops and your pieces stay put. | The clean picture fades in and shows your time. |

<p align="center">
  <img src="docs/screenshots/mobile.jpg" alt="Pizit on a phone: controls at the top right, zoom bar at the bottom right" width="280">
  <br>
  <em>Phone layout: controls top right, zoom bar bottom right.</em>
</p>

---

## How to play

1. **Choose a picture.** Drop in a JPG, PNG or WebP, or pick one of the built-in illustrations.
2. **Set it up.** Crop or zoom the photo, pick a shape, difficulty and timer, then press **Start puzzle**.
3. **Turn pieces.** Every piece starts turned on one of four sides. **Tap** a piece to turn it a quarter turn clockwise (0° → 90° → 180° → 270° → 0°).
4. **Move pieces.** **Press and hold** a piece for a moment. A ring fills, the piece lifts, and it follows your finger or mouse.
5. **Connect them.** When two neighbours face the same way and are close to their true relative position, they snap together and move as one group. A group that is upright and near its spot on the board locks in place.
6. **Finish.** When the last piece connects, the picture straightens, the clean image fades in, and you get your time.

### Controls

| Action | Mouse | Touch |
| --- | --- | --- |
| Turn a piece (90° clockwise) | Click | Tap |
| Pick up and move a piece | Press and hold, then drag | Press and hold, then drag |
| Pan the table | Drag empty space (or drag before the hold ring fills) | Drag empty space |
| Zoom | Scroll wheel, zoom slider, − / + buttons | Pinch, zoom slider, − / + buttons |
| Fit the whole table | Fit button in the zoom bar | Fit button in the zoom bar |

Dragging a piece before the hold ring completes pans the table instead, so you will not move a piece by accident while scrolling around.

### The controls on screen

- **Top right:** pause, show/hide picture, sound on/off (off by default; on gives a pick-up tick and a chime when a piece lands in the right place), how to play (the **?** button opens the instructions card and stops the clock while open), restart. Home and the puzzle name are on the left, with your progress and time. Hover (or keyboard-focus) any button to see a short note on what it does.
- **Bottom right:** the zoom bar (slider, − and +, current zoom, fit to screen). Zoom runs from 0.6× to 8× of the "whole table" view.
- **Picture window:** the eye button opens a small floating picture of the finished puzzle. Drag its title bar (or use the arrow keys) to move it anywhere. It never sits on the board, so you work from the picture the way you would from a box lid.

---

## Features

| Area | What you get |
| --- | --- |
| **Pieces** | Interlocking tabs and sockets drawn as vector paths. Shared edges, flat borders, tab shape varies per seam. |
| **Rotation** | Every piece starts turned. Tap to turn clockwise in quarter turns. Groups turn as one. Pieces only connect when they face the same way. |
| **Dragging** | Press-and-hold to move, with a lift and shadow. Mouse, touch and pen through the Pointer Events API. |
| **Snapping** | Based on real relative position and orientation, not just distance. Groups merge and keep moving together. |
| **Difficulty** | Easy (about 16 pieces), Medium (about 64), Hard (about 144), or Custom from 9 to 225. The exact grid follows the picture's shape so pieces stay near square. |
| **Pictures** | Upload JPG, PNG or WebP (up to 40 MB), crop to original, square, 4:3 or 3:4, and zoom and move the crop. Four built-in illustrations. |
| **Timer** | No timer, stopwatch, or countdown. A countdown that runs out shows "Time's up" and lets you keep going. Time comes from timestamps, so it stays correct in background tabs and across pauses. |
| **Zoom and pan** | Slider, − / +, pinch, wheel, and drag. Zoom stays in sync between all of them. |
| **Preview** | A movable picture window instead of a ghost image on the board, so the puzzle is as hard as a real one. |
| **Save and resume** | Autosaves to IndexedDB after moves, every 15 seconds, and when you leave the tab. "Continue" restores positions, groups, rotation and time. |
| **PWA** | Installable, works offline after the first visit. |
| **Responsive** | Desktop, tablet and phone layouts, with safe-area padding for notches. |
| **Accessibility** | Labelled controls, keyboard-movable picture window, visible focus, reduced-motion support, dialogs close with Escape. |
| **Privacy** | No accounts, no analytics, no uploads. |

---

## Getting started

You need **Node.js 20.19 or newer** (Node 22 recommended) and npm.

```sh
git clone <your-repo-url> pizit
cd pizit
npm install
npm run dev
```

Open <http://localhost:5173>.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Vite dev server with hot reload. |
| `npm run build` | Type-check, then build the production site into `dist/`. |
| `npm run preview` | Serve the production build locally (this is where the service worker runs). |
| `npm test` | Run the unit tests once (Vitest). |
| `npm run test:watch` | Run the tests in watch mode. |
| `npm run lint` | Lint with Oxlint. |
| `node scripts/gen-presets.mjs` | Regenerate the built-in illustrations in `public/presets/`. |
| `node scripts/gen-icons.mjs` | Regenerate the PWA icons in `public/`. |

### Tech stack

All open source.

| Area | Choice |
| --- | --- |
| App | React 19, Vite, TypeScript |
| UI | [PlopUI](https://plopui.com) (`@plop-ui/react`) and its Sketchpop font |
| Layout | Tailwind CSS v4 (utilities only, no preflight, so it does not fight PlopUI's base styles) |
| State | Zustand |
| Storage | IndexedDB through `idb`, plus `localStorage` for small preferences |
| Offline | `vite-plugin-pwa` (Workbox) |
| Tests | Vitest |

---

## Deploy to Vercel

Pizit is a static site, so deploying is just "build and serve `dist/`". The repo already contains a [`vercel.json`](vercel.json) with the right output folder and caching headers.

### From the dashboard

1. Push the project to GitHub, GitLab or Bitbucket.
2. In Vercel choose **Add New → Project** and import the repo.
3. Check the settings Vercel detects:

   | Setting | Value |
   | --- | --- |
   | Framework preset | Vite |
   | Build command | `npm run build` |
   | Output directory | `dist` |
   | Install command | `npm install` |
   | Environment variables | none |

4. Press **Deploy**. Every push to the main branch redeploys, and every pull request gets a preview URL.

### From the command line

```sh
npm i -g vercel
vercel          # first deploy and project setup (preview)
vercel --prod   # deploy to production
```

### What `vercel.json` does

- Serves `sw.js`, `registerSW.js` and `manifest.webmanifest` with `max-age=0, must-revalidate`, so users pick up a new version on their next visit instead of being stuck on a cached service worker.
- Serves hashed files in `/assets/` with a one-year `immutable` cache, since their names change whenever their content does.
- Adds `X-Content-Type-Options` and `Referrer-Policy` headers.

### After deploying

- Open the site over HTTPS (Vercel does this for you) and check that the browser offers to install it.
- To test offline, load the site once, then turn off your network and reload.
- Custom domain: **Settings → Domains** in the Vercel project. Nothing in the app depends on the domain, because it is built with relative paths (`base: "./"`).

---

## Does it need a backend?

No. Every feature runs in the browser:

| Feature | How |
| --- | --- |
| Upload, crop, resize | `createImageBitmap` and Canvas, on the device |
| Piece shapes, dragging, snapping, completion | `src/engine`, pure TypeScript |
| Timer | `performance.now()` timestamps |
| Save and resume | IndexedDB (image and game state), browser-local |
| Presets | Static files in `public/presets/` |
| Offline and install | Service worker and web manifest |

A backend only becomes useful for accounts, syncing saves between devices, sharing a puzzle by link, multiplayer, or scheduled push reminders. If that happens, a self-hosted open-source option such as Supabase or PocketBase fits. `Puzzle.snapshot()` and `Puzzle.restore()` already produce and read plain JSON for that.

Saves live in one browser on one device. Clearing site data removes them, and they do not follow you to another browser.

---

## Project structure

```
src/
  engine/                  Pure TypeScript puzzle engine, no React
    geometry.ts              seeded tab/blank edges as Bézier curves -> SVG paths, hit-test polygons
    grid.ts                  columns x rows for a piece count and picture shape
    puzzle.ts                groups, rotation, drag, snap, board lock, completion, snapshot/restore
    camera.ts                board <-> screen coordinates, zoom and pan limits
    rng.ts                   small seeded random number generator
    engine.test.ts           geometry, grid, snapping, rotation, camera tests
  render/
    renderer.ts              one <canvas>; each piece is cut once (bevel and shadow sprites)
    input.ts                 Pointer Events: tap to turn, hold to move, pan, pinch, wheel
  image/image.ts           file validation, decoding, crop, downscale (max 1600 px)
  timer/timer.ts           stopwatch and countdown from timestamps
  storage/db.ts            IndexedDB save slot and localStorage preferences
  ui/
    screens/                 Home, Setup, Play
    components/              CropEditor, ZoomControl, PreviewWindow
    icons.tsx                small game icons
  game.ts                  creating, restoring, saving and restarting a game
  store.ts                 Zustand store: screen, picked image, settings, current game
  presets.ts               built-in pictures
  index.css                Tailwind utilities and a few global rules
public/
  presets/                 built-in illustrations (SVG)
  *.png, favicon.svg       app icons
scripts/
  gen-presets.mjs          generates the illustrations
  gen-icons.mjs            renders the PWA icons without dependencies
docs/screenshots/          images used in this README
vercel.json                Vercel output folder and caching headers
```

---

## How it works

```mermaid
flowchart LR
  A[Photo or preset] --> B[Crop and downscale<br/>image.ts]
  B --> C[Cut into pieces<br/>geometry.ts]
  C --> D[Puzzle: groups,<br/>rotation, snapping<br/>puzzle.ts]
  D <--> E[Canvas renderer<br/>renderer.ts]
  F[Pointer input<br/>input.ts] --> D
  D --> G[Autosave to IndexedDB<br/>db.ts]
```

- **Board units.** The engine works in pixels of the working image. A camera maps them to the screen, so snapping behaves the same at every zoom level and screen size.
- **Shared seams.** Each seam between two cells is generated once. One piece uses it forward and its neighbour uses it reversed, so they fit with no gaps. A test checks that all piece areas add up to the board area.
- **Groups.** Every piece belongs to a group with one rigid pose (position and rotation). Two pieces are correctly placed relative to each other exactly when their groups have the same rotation and position, so a snap check only looks at grid neighbours instead of every pair.
- **Rotation.** A tap turns a group one step clockwise around its own centre, then checks for connections, so turning a piece into place can connect it straight away. Rotation is stored as a step count, so saves stay exact.
- **Board lock.** An upright group dropped near its true spot on the board locks in place and can no longer be moved.
- **Rendering.** Each piece is clipped from the picture once into its own sprite with a light and dark bevel, plus a separate blurred shadow sprite. A frame is then just `drawImage` calls for the pieces on screen. This keeps dragging smooth even at 144 or more pieces.
- **Hold to move.** The hold time is `HOLD_MS` in `src/render/input.ts` (180 ms by default).

---

## Customising

- **Piece counts and difficulty:** edit `DIFFICULTIES` in `src/store.ts`. The maximum is `MAX_PIECES` (225) in `src/engine/grid.ts`.
- **Rotation steps:** set `rotation` per difficulty in `src/store.ts`. Supported steps are 0 (off), 45, 90 and 180. Pieces always start away from upright when rotation is on.
- **Hold time and tap sensitivity:** `HOLD_MS` and the movement tolerance in `src/render/input.ts`.
- **Zoom range and step:** `minScale` and `maxScale` in `src/engine/camera.ts`, and `STEP` in `src/ui/components/ZoomControl.tsx`.
- **Working image size:** `WORK_MAX` in `src/image/image.ts`. Larger values look sharper and use more memory.
- **Theme:** the paper surface is set in `src/App.tsx` (`<PlopProvider surface="poster">`). PlopUI also offers `mat`, `notebook`, `kraft` and `riso`.

### Adding your own preset pictures

1. Put the image in `public/presets/` (WebP or JPG up to about 2000 px on the long side is plenty).
2. Add an entry to `PRESETS` in `src/presets.ts`:

   ```ts
   { id: "lake", title: "Mountain lake", group: "Photos", url: `${base}presets/lake.webp`, credit: "Name, source URL, licence" },
   ```

3. Keep a record of where each photo came from and its licence. Unsplash and Pexels photos are free to use, and Wikimedia Commons works for public-domain and CC0 images. Check the licence of anything you add before you publish.

---

## Browser support

Current versions of Chrome, Edge, Firefox and Safari (desktop, Android and iOS). Pizit needs Canvas 2D, Pointer Events, IndexedDB and `createImageBitmap`. Without IndexedDB (some private modes) the puzzle still plays, it just cannot save.

Image formats are limited to what the browser can decode, and Pizit accepts JPG, PNG and WebP. HEIC photos from iPhones are not supported, so export them as JPG first.

---

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `Found another Vite dev process for this project` | An old dev server is still running. Close its terminal (or press Ctrl+C there) and run `npm run dev` again. |
| "That file type isn't supported" | Use a JPG, PNG or WebP. Convert HEIC photos first. |
| "That photo is too big" | The limit is 40 MB. Resize the photo and try again. |
| "Continue" is missing | The save was cleared (site data, private window) or the puzzle was finished. Saves are per browser. |
| A piece will not connect | Check it faces the same way as its neighbour (tap to turn), and that it is next to the piece it actually borders. The picture window can help. |
| An old version shows after deploying | Reload twice. The service worker updates in the background and takes over on the next load. |

---

## Roadmap

Ideas, not promises:

- A piece tray on phones for very large puzzles
- Edge-pieces-first helper
- More sound effects, such as a richer set of snap sounds. A synthesized success chime and finish fanfare (`src/audio.ts`) are already in.
- Share a puzzle as a link (needs a backend)
- Cloud saves and accounts (needs a backend)
- Scheduled reminders for unfinished puzzles (needs push notifications and a backend)

---

## Credits and licenses

- UI components: [PlopUI](https://plopui.com), MIT. Font: Sketchpop, SIL OFL 1.1.
- Built-in illustrations: original artwork generated by `scripts/gen-presets.mjs`.
- App icon: generated by `scripts/gen-icons.mjs`.
- Pizit's own license: not chosen yet. Add a `LICENSE` file before you make the repository public.
