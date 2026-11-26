import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

const root = process.cwd();
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

function storeCollections(): string[] {
  const types = read("lib/db/types.ts");
  const start = types.indexOf("export type DatabaseStore");
  const block = types.slice(start, types.indexOf("};", start));
  return [...block.matchAll(/^\s+(\w+)\??:/gm)].map((m) => m[1]);
}

test("every store collection has a mirror table", () => {
  const script = read("scripts/generate-relational-mirror.mjs");
  const mirrored = [...script.matchAll(/^\s+\["(\w+)", "(\w+)", "(\w+)", \[/gm)].map((m) => m[1]);
  const missing = storeCollections().filter((key) => !mirrored.includes(key));
  assert.deepEqual(missing, [], "add these collections to scripts/generate-relational-mirror.mjs");
});

test("the committed migration matches the generator", () => {
  const generated = execFileSync(process.execPath, [path.join(root, "scripts/generate-relational-mirror.mjs")], {
    encoding: "utf8",
  });
  assert.equal(read("supabase/migrations/20261126130000_relational_mirror.sql"), generated, "regenerate the migration");
});

test("the mirror cannot block a save and stays off the Data API", () => {
  const sql = read("supabase/migrations/20261126130000_relational_mirror.sql");
  assert.match(sql, /exception when others then\s+insert into fweta_data\.sync_log/);
  assert.match(sql, /revoke all on schema fweta_data from anon, authenticated/);
  assert.doesNotMatch(sql, /grant [^;]* to (anon|authenticated)/);
});
