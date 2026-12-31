# Bonewire

A frame-by-frame animation app, built from the plan in the Google Doc.

## Run it
Double-click `index.html`. It opens in Edge or Chrome, with nothing to install.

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
- Settings (☰ menu): autosave, brush defaults, what turns on at start, undo steps and frame picture size
- Drawing swaps for mouths, hands and blinks
- Pictures, a soundtrack, and export to MP4, WebM or PNG

## Keys
- V select, M rig (moves the whole layer or the camera), H hand, mouse wheel zoom, 0 fit
- B brush, E eraser, G paint bucket, L line, R box, C circle
- N new drawing, D duplicate, + and - hold longer or shorter, O onion skin
- A animate changes: moving things makes keyframes
- Space play, comma and period previous and next frame
- Ctrl+Z undo, Ctrl+Y redo, Ctrl+C, Ctrl+X, Ctrl+V, Ctrl+A, Ctrl+S save

## Work on it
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
- `src/zip.js`: packs exported frames into a zip
- `src/lock.js`: the access code screen
- `desktop/main.js`: the window for the Windows program
- `src/app.js`: tools, buttons, playback, saving and export

## Build the Windows installer (needs Node.js)
`npm install`, then `npm run dist`. The installer appears in the `dist` folder.

## Tests (optional, needs Node.js)
`npm test`
