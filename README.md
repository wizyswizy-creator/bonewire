# Bonewire

A frame-by-frame animation app, built from the plan in the Google Doc.

## Run it
Double-click `index.html`. It opens in Edge or Chrome, with nothing to install.

## Keys
- B brush, E eraser, G paint bucket, O onion skin
- N new drawing, D duplicate, + and - hold longer or shorter
- Space play, comma and period previous and next frame
- Ctrl+Z undo, Ctrl+Y redo, Ctrl+S save

## Work on it
Open this folder in Visual Studio Code. After changing a file, save it and refresh the browser.

- `index.html`, `style.css`: the layout and the look
- `src/model.js`: layers, drawings, holds, colors, undo, project files
- `src/fill.js`: the paint bucket
- `src/render.js`: turns the project into pictures
- `src/timeline.js`: the timeline grid
- `src/zip.js`: packs exported frames into a zip
- `src/lock.js`: the access code screen
- `desktop/main.js`: the window for the Windows program
- `src/app.js`: tools, buttons, playback, saving and export

## Build the Windows installer (needs Node.js)
`npm install`, then `npm run dist`. The installer appears in the `dist` folder.

## Tests (optional, needs Node.js)
`npm test`
