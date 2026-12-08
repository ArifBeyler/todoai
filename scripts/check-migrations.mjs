#!/usr/bin/env node
// Guards the hand-numbered migration order (see supabase/README.md).
//  * every migration is YYYYMMDD_snake_case.sql with a unique, valid date prefix;
//  * every SQL test starts with the prefix of an existing migration;
//  * with --since <git-ref>, a migration added after that ref must sort after
//    every migration that already existed there (no inserting into history).
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";

const MIGRATIONS = "supabase/migrations";
const TESTS = "supabase/tests";
const NAME = /^(\d{8})_[a-z0-9_]+\.sql$/;
const errors = [];

const validDate = (p) => {
  const d = new Date(`${p.slice(0, 4)}-${p.slice(4, 6)}-${p.slice(6, 8)}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10).replaceAll("-", "") === p;
};

const migrations = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort();
const prefixes = new Map();
for (const file of migrations) {
  const m = NAME.exec(file);
  if (!m) { errors.push(`${MIGRATIONS}/${file}: name must be YYYYMMDD_snake_case.sql`); continue; }
  if (!validDate(m[1])) errors.push(`${MIGRATIONS}/${file}: ${m[1]} is not a date`);
  if (prefixes.has(m[1])) errors.push(`${MIGRATIONS}/${file}: prefix ${m[1]} also used by ${prefixes.get(m[1])}`);
  prefixes.set(m[1], file);
}

for (const file of readdirSync(TESTS).filter((f) => f.endsWith(".sql"))) {
  const m = NAME.exec(file);
  if (!m || !prefixes.has(m[1])) errors.push(`${TESTS}/${file}: no migration with prefix ${m ? m[1] : "?"}`);
}

const since = process.argv.indexOf("--since");
if (since !== -1 && process.argv[since + 1]) {
  const ref = process.argv[since + 1];
  let before = [];
  try {
    before = execFileSync("git", ["ls-tree", "--name-only", `${ref}:${MIGRATIONS}`], { encoding: "utf8" })
      .split("\n").filter((f) => f.endsWith(".sql"));
  } catch {
    console.log(`check-migrations: ${ref} has no ${MIGRATIONS}; order check skipped`);
  }
  const last = before.sort().at(-1);
  if (last) {
    for (const file of migrations) {
      if (!before.includes(file) && file <= last) errors.push(`${MIGRATIONS}/${file}: added after ${ref} but sorts before ${last}`);
    }
  }
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`check-migrations: ${migrations.length} migrations, order and names OK`);
