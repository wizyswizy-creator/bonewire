<p align="center"><img src="assets/bonewire-loop.gif" alt="The Bonewire film: a character walks in, jumps, and becomes the Bonewire logo" width="380" /></p>

# Bonewire

**Animation made easy.** A free 2D animation studio for Windows, made by Lucas.

## [⬇ Download Bonewire for Windows](https://github.com/wizyswizy-creator/bonewire/raw/main/download/Bonewire-Setup.exe)

This is the original and the only official download. It is version 0.9.1, about 100 MB, for Windows 10 or 11 (64-bit).

### How to install it
1. Click the download link above and open **Bonewire-Setup.exe**.
2. Windows may say "Windows protected your PC", because Bonewire is new and not signed yet. If you downloaded it from this page, click **More info**, then **Run anyway**.
3. Follow the steps in Setup. It needs no administrator.
4. There are two different codes: Setup asks for a **setup code**, and Bonewire asks for an **access code**. Sorry for all the passwords. Ask for both in [the Discord](https://discord.gg/u6pTvrWpt).

You don't need the green "Code" button. That is only for people who want to work on the program.

![The Bonewire studio](docs/studio.webp)

## What it does
- Frame-by-frame drawing: ink and pencil brushes, shapes, paint bucket, onion skin, holds
- Select parts of a drawing, then move, resize, turn, flip, copy or recolor them
- Rigging: attach layers to each other, set where they turn, and animate them with keyframes
- Camera moves, with layers at different distances
- Effects: blur, glow, shadow, color changes, blend modes and masks
- Speed curves: drag the two handles on the Motion tab to shape how a move eases
- Particles: rain, sparks or smoke made from the layer's drawing (Layer tab)
- Keep size: scales a layer up so it looks the same size at its distance
- Frame pictures: a row of small pictures of every frame above the timeline; click one to go there
- iPad Connect: draw on an iPad with an Apple Pencil over your home Wi-Fi (Windows program only)
- Example animations you can open and take apart (File menu)
- Workspaces, menus and panels you can resize and save
- Arms that bend, saved movements, mouths from a voice, mirror drawing, guides, moods, trails, shadows and a reference board
- Opening film: plays each time it opens; Settings, General turns it off
- New animation: templates, size, FPS, length and background; Project settings changes them later and asks first
- My animations: every animation as a picture, plus older versions you can go back to
- Timing: Set hold for one or many drawings, an exposure sheet, notes, bookmarks, and onion skin up to 10 drawings each way
- Brushes: glitter, crayon, spray, marker, and a brush maker with a test pad
- Pose library, colors that belong to a character, and a color picker
- Make it yours: themes, your own color, letter size, corners, and click sounds you can turn off
- Preview Mode, Shadow Puppet Mode, a flipped view, four themes and optional sound effects
- Beginner and Professional workspaces, and six lessons
- Finish Line: a list of what may still need work, with a check for fast flashes
- Tokens: a balance and redeem codes (Windows program only). Drawing never uses tokens and is never timed
- Settings (☰ menu): autosave, brush defaults, what turns on at start, undo steps and frame picture size
- Drawing swaps for mouths, hands and blinks
- Pictures, a soundtrack, and export to MP4, WebM, GIF or PNG

## Keys
- V select, M rig (moves the whole layer or the camera), H hand, mouse wheel zoom, 0 fit
- B brush, E eraser, G paint bucket, L line, R box, C circle
- N new drawing, D duplicate, + and - hold longer or shorter, O onion skin
- A animate changes: moving things makes keyframes
- I pick a color, X flip the view, K shadow puppet, F Preview Mode, T exposure sheet, [ and ] bookmarks
- Space play, comma and period previous and next frame
- Ctrl+Z undo, Ctrl+Y redo, Ctrl+C, Ctrl+X, Ctrl+V, Ctrl+A, Ctrl+S save

## Work on it
Double-click `index.html` to run it in Edge or Chrome, with nothing to install.

Open this folder in Visual Studio Code. After changing a file, save it and refresh the browser.

- `index.html`, `style.css`: the layout and the look
- `src/model.js`: layers, drawings, holds, keyframes, rig, camera, colors, undo, project files
- `src/math.js`: matrices and speed curves
- `src/fill.js`: the paint bucket, hit testing and moving items
- `src/render.js`: turns the project into pictures
- `src/timeline.js`: the timeline grid
- `src/sound.js`: the soundtrack
- `src/export.js`: video files and picture sequences
- `vendor/`: mp4-muxer and webm-muxer by Vanilagy (MIT license)
- `src/icons.js`: the icons
- `src/intro.js`: the opening film and the Discord screen
- `src/moves.js`, `src/studio.js`, `src/board.js`, `src/panels.js`, `src/about.js`: animation helpers, their panels, the reference board, menus and workspaces, terms
- `docs/`: the website. `download/`: the installer
- `src/ipad.js`, `ipad/`, `desktop/ipad-server.js`: the iPad window, the page the iPad opens, and the local server between them
- `src/tokens.js`, `desktop/tokens.js`: the token screens, and the balance and codes behind them
- `desktop/codes.json`: redeem codes in scrambled form. `tools/make-code.mjs` adds one or turns one off
- `build/`: everything for Setup. `tools/make-loop.py` makes its film, `tools/make-terms.mjs` the terms
- `vendor/qrcode.js`: QR codes by Kazuhiko Arase (MIT license)
- `src/changes.js`: holds, frame rate, canvas size, notes and character colors
- `src/brushes.js`: the textured brushes and brushes people make
- `src/gif.js`: animated GIF files
- `src/library.js`: animations, versions and poses kept on this computer
- `src/ui.js`, `src/setup.js`, `src/home.js`: windows, New animation, Project settings and My animations
- `src/timing.js`, `src/lab.js`, `src/look.js`, `src/lessons.js`: sheet and notes, brush maker and poses, themes and Preview Mode, lessons
- `src/zip.js`: packs exported frames into a zip
- `src/lock.js`: the access code screen
- `desktop/main.js`: the window for the Windows program
- `src/app.js`: tools, buttons, playback, saving and export

## Build the Windows installer (needs Node.js)
`npm install`, then `npm run dist`. The installer appears in the `dist` folder.

## Tests (optional, needs Node.js)
`npm test`

## Before releasing Bonewire to other people
- Set `testVersion` to `false` in `package.json`. The three development test codes then stop working.
- Tokens are counted on the user's own computer. Before selling them, move balances and codes to a server.
- The iPad connection is not encrypted yet, so it is for home networks only.
