# block-puzzle-torture-mcp

Live Demo: https://www.blockpuzzletorture.store/

[![Block Puzzle Torture](https://raw.githubusercontent.com/sherotree/block-puzzle/main/og.png)](https://www.blockpuzzletorture.store/)

Stdio [MCP](https://modelcontextprotocol.io) server for **Block Puzzle Torture**. It wraps the published [`block-puzzle-torture@0.1.0`](https://www.npmjs.com/package/block-puzzle-torture) TypeScript core: seeded level generation, non-rotatable exact-cover solving, next-step hints, one-seam guillotine cuts, and the compact bin-rescue codec.

Play the game these tools describe: [https://www.blockpuzzletorture.store/](https://www.blockpuzzletorture.store/).

Registry name: `io.github.sherotree/block-puzzle-torture`  
npm package: `block-puzzle-torture-mcp`

This process speaks JSON-RPC on **stdout**. Diagnostic logs, if any, go to **stderr**.

## Install / run

```bash
npx -y block-puzzle-torture-mcp
```

Or install globally:

```bash
npm install -g block-puzzle-torture-mcp
block-puzzle-torture-mcp
```

Node 18+. No API keys. All tools are read-only and deterministic.

## Tools

| Tool | Wraps (`block-puzzle-torture@0.1.0`) | What it does |
| --- | --- | --- |
| `generate_level` | `puzzleForLevel`, `levelSpec`, `generatePuzzle`, `withCuts` | Deterministic solvable level for a 1-based `level`, or `tier`+`seed`. Optional ASCII board. |
| `solve_puzzle` | `solverUnit`, `solveTiling`, `countSolutions`, `verifyPlan` | Exact-cover solve of a level, a compact `binLine`, or `n`+`pieces`. Bounded solution count for bin rounds. |
| `get_hint` | `Game.hint`, `nextHint`, `gameFromPuzzle`, `gameFromRound` | Next place / cut / remove (or stuck / unknown) for a level, bin line, or board snapshot. |
| `cut_piece` | `cutOptions`, `partsFor`, `splitBySeam` | List or apply a guillotine seam (`v` between columns `k-1`/`k`, `h` between rows). |
| `bin_level_codec` | `encodeRound`, `decodeRound`, `encodeShape`, `shapeFrom` | Encode/decode compact `BIN_ROUNDS_RAW` lines and `wh`+base-36 shapes. |
| `inspect_level` | `levelSpec`, `puzzleForLevel`, `gameFromPuzzle`, `decodeRound` | Spec, piece stats, headless `Game` snapshot, and current hint. |

Every tool returns JSON text (and `structuredContent` when the client supports it). Annotations: `readOnlyHint`, `idempotentHint`, `openWorldHint: false`.

Pieces never rotate. Classic `solveTiling` returns **one** concrete covering; `countSolutions` (bin-rescue) is bounded (default cap 2).

## Quick start — Cursor

Add to `.cursor/mcp.json` (project) or `~/.cursor/mcp.json` (user):

```json
{
  "mcpServers": {
    "block-puzzle-torture": {
      "command": "npx",
      "args": ["-y", "block-puzzle-torture-mcp"]
    }
  }
}
```

## Quick start — Claude Desktop

Edit `claude_desktop_config.json` (macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "block-puzzle-torture": {
      "command": "npx",
      "args": ["-y", "block-puzzle-torture-mcp"]
    }
  }
}
```

Windsurf, Codex, and other stdio MCP clients use the same command: `npx -y block-puzzle-torture-mcp`.

## Example calls

Generate level 1 with an ASCII preview:

```json
{
  "name": "generate_level",
  "arguments": { "level": 1, "ascii": true }
}
```

Solve that level:

```json
{
  "name": "solve_puzzle",
  "arguments": { "level": 1 }
}
```

Decode a compact bin-rescue line (same format as `BIN_ROUNDS_RAW` in `bin.js`):

```json
{
  "name": "bin_level_codec",
  "arguments": {
    "action": "decode",
    "line": "6.45b.8cjwy.nsnhn.0.7|231p.6.7.w03|32v.6.1.w00|23t.6.5.w41|137.6.0.w53|2317.6.3.w12|321j.6.6.d|14f.6.8.w30|332m.6.4.d|227.6.a.w34|22b.6.b.d"
  }
}
```

## License

MIT © 2026 Sherotree
