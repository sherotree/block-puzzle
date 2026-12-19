import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { SAMPLE_BIN_LINE } from "../dist/tools.js";

const root = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(root, "..");
const bin = path.join(pkgRoot, "dist", "index.js");

const EXPECTED_TOOLS = [
  "generate_level",
  "solve_puzzle",
  "get_hint",
  "cut_piece",
  "bin_level_codec",
  "inspect_level",
];

function parseTool(result) {
  assert.ok(Array.isArray(result.content));
  const text = result.content.find((c) => c.type === "text");
  assert.ok(text, "tool result has text content");
  const data = JSON.parse(text.text);
  if (result.structuredContent) {
    assert.equal(result.structuredContent.ok, data.ok);
  }
  return data;
}

test("dist/index.js has a node shebang and is executable", () => {
  const first = fs.readFileSync(bin, "utf8").split("\n")[0];
  assert.equal(first, "#!/usr/bin/env node");
  const mode = fs.statSync(bin).mode;
  assert.ok(mode & 0o111, `expected executable bit, mode=${mode.toString(8)}`);
});

test("stdio MCP initialize, tools/list, and every tool call", async (t) => {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [bin],
    cwd: pkgRoot,
    stderr: "inherit",
    env: { ...process.env, NODE_NO_WARNINGS: "1" },
  });
  const client = new Client({ name: "block-puzzle-torture-mcp-test", version: "0.1.0" });
  await client.connect(transport);
  t.after(async () => {
    await client.close();
  });

  const listed = await client.listTools();
  const names = listed.tools.map((tool) => tool.name).sort();
  assert.deepEqual(names, [...EXPECTED_TOOLS].sort());
  for (const tool of listed.tools) {
    assert.ok(tool.description && tool.description.length > 20, `${tool.name} needs a description`);
    assert.ok(tool.inputSchema, `${tool.name} needs inputSchema`);
    if (tool.annotations) {
      assert.equal(tool.annotations.readOnlyHint, true);
      assert.equal(tool.annotations.idempotentHint, true);
      assert.equal(tool.annotations.openWorldHint, false);
    }
  }

  const generated = parseTool(await client.callTool({
    name: "generate_level",
    arguments: { level: 1, ascii: true },
  }));
  assert.equal(generated.ok, true);
  assert.equal(generated.n, 4);
  assert.equal(generated.cuts, 0);

  const solved = parseTool(await client.callTool({
    name: "solve_puzzle",
    arguments: { level: 1 },
  }));
  assert.equal(solved.ok, true);
  assert.equal(solved.solvable, true);

  const hint = parseTool(await client.callTool({
    name: "get_hint",
    arguments: { level: 1 },
  }));
  assert.equal(hint.ok, true);
  assert.ok(hint.hint);

  const cut = parseTool(await client.callTool({
    name: "cut_piece",
    arguments: { cells: [[0, 0], [1, 0], [0, 1], [1, 1]], seam: { axis: "v", k: 1 } },
  }));
  assert.equal(cut.ok, true);
  assert.equal(cut.valid, true);
  assert.equal(cut.parts.length, 2);

  const decoded = parseTool(await client.callTool({
    name: "bin_level_codec",
    arguments: { action: "decode", line: SAMPLE_BIN_LINE },
  }));
  assert.equal(decoded.ok, true);
  assert.equal(decoded.puzzle.n, 6);
  assert.equal(decoded.planValid, true);

  const inspected = parseTool(await client.callTool({
    name: "inspect_level",
    arguments: { level: 1 },
  }));
  assert.equal(inspected.ok, true);
  assert.equal(inspected.spec.L, 1);
  assert.ok(inspected.game.pieces.length >= 1);
});

test("stdio server writes no non-protocol bytes before initialize", async () => {
  const child = spawn(process.execPath, [bin], {
    cwd: pkgRoot,
    env: { ...process.env, NODE_NO_WARNINGS: "1" },
    stdio: ["pipe", "pipe", "pipe"],
  });
  const stdout = [];
  const stderr = [];
  child.stdout.on("data", (chunk) => stdout.push(chunk));
  child.stderr.on("data", (chunk) => stderr.push(chunk));
  await new Promise((resolve) => setTimeout(resolve, 250));
  assert.equal(Buffer.concat(stdout).length, 0, `unexpected stdout: ${Buffer.concat(stdout)}`);
  child.stdin.end();
  await new Promise((resolve, reject) => {
    child.on("close", resolve);
    child.on("error", reject);
  });
});
