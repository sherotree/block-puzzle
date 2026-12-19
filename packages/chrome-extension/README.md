# Block Puzzle Torture — Chrome extension

Live Demo: https://www.blockpuzzletorture.store/

[![Block Puzzle Torture](https://raw.githubusercontent.com/sherotree/block-puzzle/main/og.png)](https://www.blockpuzzletorture.store/)

English Manifest V3 Chrome extension for **Block Puzzle Torture**. Gameplay, visuals, and save data match the browser game. Clicking the toolbar icon opens (or focuses) the game in a full tab so the WebGL board and drag-and-drop controls are not clipped by a popup.

This folder is ready to load unpacked. No build step is required to play.

## Load unpacked

1. Open Chrome and go to `chrome://extensions`
2. Turn on **Developer mode**
3. Click **Load unpacked**
4. Choose this folder: `packages/chrome-extension`
5. Click the Block Puzzle Torture icon on the toolbar

Chrome opens `index.html` from the extension in a dedicated tab. A second click focuses that tab if it is already open.

The extension declares no host permissions and no extra API permissions. Querying and focusing its own tab does not need the `tabs` permission.

## Package a zip for the Chrome Web Store

From the repository root:

```bash
node tools/build-chrome-extension.cjs --zip
```

Or from this folder:

```bash
npm run zip
```

That re-syncs the extension from the root web game (`index.html`, `bin.js`, `messages.js`, icons) and writes `dist/block-puzzle-torture-chrome.zip`. The zip is gitignored. Upload that file in the Chrome Web Store developer dashboard. Manifest and icons are at the zip root.

To refresh the unpacked files after a change to the web game, without zipping:

```bash
node tools/build-chrome-extension.cjs
```

## Play online

**Live game:** [https://www.blockpuzzletorture.store/](https://www.blockpuzzletorture.store/)
