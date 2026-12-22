# Block Puzzle Torture

Live Demo: https://www.blockpuzzletorture.store/

[![Block Puzzle Torture](https://raw.githubusercontent.com/sherotree/block-puzzle/main/og.png)](https://www.blockpuzzletorture.store/)

**[Play Block Puzzle Torture online](https://www.blockpuzzletorture.store/)** — a free browser block puzzle game. No download, no account.

Block Puzzle Torture is a 3D packing puzzle you play in the browser. Drag blocks onto the board, leave no gaps, cut pieces that will not fit, and clear the leftovers. Original mode uses the bin. Friendly mode keeps the same puzzles, cuts with sparkles, and sends leftovers onto a train.

## Play online

**Live game:** [https://www.blockpuzzletorture.store/](https://www.blockpuzzletorture.store/)

Open that link on a phone, tablet, or desktop. Progress is saved on the device.

## Gameplay

- Fill every cell on the board. Extra blocks do not stay on the tray.
- Drag a block onto a cell, tap a cell to move it, or tap outside the board to take it off.
- Some levels give a limited number of scissor cuts. Draw a line across a block to split it; a cut cannot be undone.
- Unused blocks go in the bin. In Friendly mode they board a train, and the level clears only after every leftover is aboard.
- Choose **Original** or **Friendly** on the title screen. Each mode keeps its own progress. Sound and visual style stay shared.
- Hint highlights a useful cut, placement, or removal for the current layout.
- Undo reverses the last placement. Restart, pause, mute, and replay earlier levels are in the header and pause menu.
- Choose **Classic** or **Current** visual style on the title screen (and later in pause).
- From level 20, you can climb into the bin for a rescue puzzle: fill a damaged board with as many original blocks as you can. Pieces cut from the same block still count as one. Friendly mode uses the same rescue rules, boards the train, and plays the rescue in the carriage.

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

The zero-dependency cores live under [`packages/`](packages). They extract the game’s pure logic (geometry, exact-cover solver, seeded generator, compact codec, headless state) with no renderer and no runtime dependencies.

- TypeScript [`packages/ts`](packages/ts) — npm [`block-puzzle-torture`](https://www.npmjs.com/package/block-puzzle-torture), JSR [`@sherotree/block-puzzle-torture`](https://jsr.io/@sherotree/block-puzzle-torture)
- Python [`packages/python`](packages/python) — PyPI `block-puzzle-torture` (import `block_puzzle_torture`)
- Rust [`packages/rust`](packages/rust) — crates.io `block-puzzle-torture` (Rust crate `block_puzzle_torture`)
- Chrome extension [`packages/chrome-extension`](packages/chrome-extension) — Manifest V3 unpacked load, English only
- Xiaohongshu MiniTool [`packages/xhs-minitool`](packages/xhs-minitool) — Simplified Chinese (`zh-CN`) only, 方块拼图折磨

```bash
npm install block-puzzle-torture
```

```bash
deno add jsr:@sherotree/block-puzzle-torture
```

```bash
pip install block-puzzle-torture
```

```toml
[dependencies]
block-puzzle-torture = "0.1.0"
```

See [`packages/ts/README.md`](packages/ts/README.md), [`packages/python/README.md`](packages/python/README.md), and [`packages/rust/README.md`](packages/rust/README.md) for the APIs.

## MCP Server

Live Demo: https://www.blockpuzzletorture.store/

[![Block Puzzle Torture](https://raw.githubusercontent.com/sherotree/block-puzzle/main/og.png)](https://www.blockpuzzletorture.store/)

Stdio [MCP](https://modelcontextprotocol.io) server wrapping the TypeScript core. npm [`block-puzzle-torture-mcp`](https://www.npmjs.com/package/block-puzzle-torture-mcp); official registry name `io.github.sherotree/block-puzzle-torture`.

```bash
npx -y block-puzzle-torture-mcp
```

Tools: `generate_level`, `solve_puzzle`, `get_hint`, `cut_piece`, `bin_level_codec`, `inspect_level`. Source and client snippets: [`packages/mcp/README.md`](packages/mcp/README.md).

## Agent Skill

[![skills.sh](https://skills.sh/b/sherotree/block-puzzle)](https://skills.sh/sherotree/block-puzzle)

Coding agents can load a skill that teaches the `block-puzzle-torture` APIs (TypeScript, Python, and Rust): generate solvable levels, run exact-cover solving and hints, cut pieces, serialize compact codes, and drive the headless `Game` state machine.

Install every skill in this repository:

```bash
npx skills add sherotree/block-puzzle
```

Install only this skill:

```bash
npx skills add sherotree/block-puzzle --skill block-puzzle-torture
```

Skill page: [https://skills.sh/sherotree/block-puzzle/block-puzzle-torture](https://skills.sh/sherotree/block-puzzle/block-puzzle-torture)

Source: [`skills/block-puzzle-torture/SKILL.md`](skills/block-puzzle-torture/SKILL.md)

## Chrome extension

Load [`packages/chrome-extension`](packages/chrome-extension) unpacked in `chrome://extensions` (Developer mode). The toolbar icon opens the game in a full tab. See [`packages/chrome-extension/README.md`](packages/chrome-extension/README.md) to package a Chrome Web Store `.zip`.

## Xiaohongshu MiniTool

[`packages/xhs-minitool`](packages/xhs-minitool) is a Simplified Chinese-only package of the game for 小红书小工具. From the repository root:

```bash
node tools/build-xhs-minitool.cjs --zip
```

Upload `packages/xhs-minitool/dist/block-puzzle-torture-xhs.zip` at [https://creator.xiaohongshu.com/new/red-app](https://creator.xiaohongshu.com/new/red-app). No extra permissions are required. See [`packages/xhs-minitool/README.md`](packages/xhs-minitool/README.md).

## Credits

Piano samples: [Salamander Grand Piano V3](https://github.com/alexanderholm/SalamanderGrandPiano) (Alexander Holm, CC BY 3.0).
