// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, statSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withPallets, withCodes } from "../blocks/file-store.js";
import { issueCode, checkCode, createStore } from "../blocks/recipient-codes.js";
import { registerPallet, scan } from "../blocks/pallet-codes.js";
function insert(file) {
  try {
    withPallets(file, reg => registerPallet(reg, {code:"demo", destination:"site"}, {verify:()=>true}));
    return true;
  } catch(e) { if (!/duplicate pallet/.test(e.message)) throw e; return false; }
}

if (process.argv[2]) {
  if (process.argv[3] === "code") {
    try {
      withCodes(process.argv[2], createStore, store =>
        issueCode(store, "race", { to: "sample", site: "site" }));
    } catch (error) {
      if (!/already has a code/.test(error.message)) throw error;
      process.exitCode = 2;
    }
  } else process.exitCode = insert(process.argv[2]) ? 0 : 2;
} else {
  const dir = mkdtempSync(join(tmpdir(),"store-"));
  const file = join(dir,"records");
  try {
    const run = (kind = "pallet") => new Promise((resolve,reject) => {
      spawn(process.execPath,[process.argv[1],file,kind],{stdio:"inherit"}).on("error",reject).on("exit",resolve);
    });
    assert.deepEqual((await Promise.all([run(),run()])).sort(),[0,2]);
    assert.equal(await run(),2);
    assert.deepEqual((await Promise.all([run("code"),run("code")])).sort(),[0,2]);
    assert.equal(await run("code"),2);
    assert.ok(withPallets(file, r=>scan(r,"demo","pickup",{site:"origin",time:100})).ok);
    assert.ok(withPallets(file, r=>scan(r,"demo","drop",{site:"site",time:900000})).ok);
    const issue = () => withCodes(file,createStore,s=>issueCode(s,"demo",{to:"sample",site:"site"}));
    const {code} = issue();
    assert.throws(issue,/already/);
    const use = () => withCodes(file,createStore,s=>checkCode(s,"demo",code));
    assert.ok(use().ok);
    assert.equal(use().ok,false);
    for (const offset of [-1, 0, 1]) {
      const id = "boundary-" + offset;
      const issued = withCodes(file, createStore, store =>
        issueCode(store, id, { to:"sample", site:"site", nowMs:1000, ttlMs:100 }));
      const answer = withCodes(file, createStore, store =>
        checkCode(store, id, issued.code, { nowMs:issued.expiresMs + offset }));
      assert.equal(answer.ok, offset <= 0);
    }
    assert.equal(withCodes(file, createStore, store => store.confirmed.length), 3);
    assert.equal(statSync(file).mode & 0o777, 0o700);
    const names = readdirSync(file);
    assert.equal(names.length, 6);
    for (const name of names) assert.equal(statSync(join(file,name)).mode & 0o777, 0o600);
    console.log("one writer accepted, duplicate and restart refused");
  } finally { rmSync(dir,{recursive:true,force:true}); }
}
