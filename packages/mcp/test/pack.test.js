import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const pkgRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("npm pack --dry-run ships dist, README, LICENSE, server.json", () => {
  const raw = execFileSync("npm", ["pack", "--dry-run", "--json"], {
    cwd: pkgRoot,
    encoding: "utf8",
    env: { ...process.env, npm_config_loglevel: "error" },
  });
  const parsed = JSON.parse(raw);
  const info = Array.isArray(parsed) ? parsed[0] : parsed;
  const files = (info.files ?? []).map((f) => (typeof f === "string" ? f : f.path));
  const joined = files.join("\n");
  assert.ok(files.some((f) => f === "package.json" || f.endsWith("/package.json") || f === "package.json"));
  assert.ok(files.some((f) => /README\.md$/.test(f)), joined);
  assert.ok(files.some((f) => /LICENSE$/.test(f)), joined);
  assert.ok(files.some((f) => /server\.json$/.test(f)), joined);
  assert.ok(files.some((f) => /dist\/index\.js$/.test(f)), joined);
  assert.ok(!files.some((f) => /(^|\/)src\//.test(f)), "src/ must not be packed");
  assert.ok(!files.some((f) => /(^|\/)test\//.test(f)), "test/ must not be packed");
  const indexJs = path.join(pkgRoot, "dist", "index.js");
  const head = fs.readFileSync(indexJs, "utf8").split("\n")[0];
  assert.equal(head, "#!/usr/bin/env node");
});
