# Block Puzzle Torture

Live Demo: https://www.blockpuzzletorture.store/

[![Block Puzzle Torture](https://raw.githubusercontent.com/sherotree/block-puzzle/main/og.png)](https://www.blockpuzzletorture.store/)

**[Play Block Puzzle Torture online](https://www.blockpuzzletorture.store/)** — a free browser block puzzle game. No download, no account.

Block Puzzle Torture is a 3D packing puzzle you play in the browser. Drag blocks onto the board, leave no gaps, cut pieces that will not fit, and throw the leftovers in the bin.

## Play online

**Live game:** [https://www.blockpuzzletorture.store/](https://www.blockpuzzletorture.store/)

Open that link on a phone, tablet, or desktop. Progress is saved on the device.

## Gameplay

- Fill every cell on the board. Extra blocks do not stay on the tray.
- Drag a block onto a cell, tap a cell to move it, or tap outside the board to take it off.
- Some levels give a limited number of scissor cuts. Draw a line across a block to split it; a cut cannot be undone.
- Unused blocks go in the bin.
- Hint highlights a useful cut, placement, or removal for the current layout.
- Undo reverses the last placement. Restart, pause, mute, and replay earlier levels are in the header and pause menu.
- Choose **Classic** or **Current** visual style on the title screen (and later in pause).
- From level 20, you can climb into the bin for a rescue puzzle: fill a damaged board with as many original blocks as you can. Pieces cut from the same block still count as one.

Levels are generated in the client. Cleared boards stack as a tower; the bin keeps what you throw away.

## Run locally

This is a static site. Serve the folder over HTTP, then open `index.html`.

```bash
python3 -m http.server 8080
```

Visit `http://localhost:8080/`.

Opening the file directly (`file://`) also works for the main board. The bin stage is loaded from `bin.js` and is more reliable over HTTP.

## Library

Live Demo: https://www.blockpuzzletorture.store/

The zero-dependency TypeScript core lives in [`packages/ts`](packages/ts). It extracts the game’s pure logic (geometry, exact-cover solver, seeded generator, compact codec, headless state) with no renderer and no runtime dependencies.

- npm: [`block-puzzle-torture`](https://www.npmjs.com/package/block-puzzle-torture)
- JSR: [`@sherotree/block-puzzle-torture`](https://jsr.io/@sherotree/block-puzzle-torture)

Python (`packages/python`, PyPI `block-puzzle-torture`) and Rust (`packages/rust`, crates.io `block-puzzle-torture`) ports are planned.

```bash
npm install block-puzzle-torture
```

```bash
deno add jsr:@sherotree/block-puzzle-torture
```

See [`packages/ts/README.md`](packages/ts/README.md) for the API.

## Credits

Piano samples: [Salamander Grand Piano V3](https://github.com/alexanderholm/SalamanderGrandPiano) (Alexander Holm, CC BY 3.0).
