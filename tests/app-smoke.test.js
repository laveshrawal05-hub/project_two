import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, writeFile, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

test("the browser app module parses and is wired to the encrypted API client", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const match = html.match(/<script type="module">([\s\S]*?)<\/script>/);
  assert.ok(match, "module script exists");
  assert.match(match[1], /from "\.\/src\/api-client\.js"/);
  assert.match(match[1], /addPrivateSpaceRecord/);
  assert.match(match[1], /redeemPrivateSpaceInvite/);
  assert.match(match[1], /uploadPrivateSpacePhoto/);
  assert.match(match[1], /exportPrivateSpaceArchive/);
  assert.match(match[1], /confirmPairDeletion/);
  assert.match(match[1], /refreshDeleteState/);
  assert.match(match[1], /requestPairDeletion/);
  assert.match(match[1], /photosTab/);
  assert.doesNotMatch(match[1], /localStorage\.setItem/);

  const path = join(tmpdir(), "project-two-app-check-" + process.pid + ".mjs");
  try {
    await writeFile(path, match[1], "utf8");
    const checked = spawnSync(process.execPath, ["--check", path], { encoding: "utf8" });
    assert.equal(checked.status, 0, checked.stderr || checked.stdout);
  } finally {
    await unlink(path).catch(() => {});
  }
});
