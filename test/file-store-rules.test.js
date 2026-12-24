// SPDX-License-Identifier: Apache-2.0
/* The on-disk store's own rules, one test each. An outside review (Dec 24, 2026) switched checks off one at a time, and
   this file's rules were the ones this add-on's tests didn't notice: the owner-only folder, the one-record-per-call
   limit, the no-removal rule, the record-name check, and the stale-lock timeout. "BLOCKED" is good. */
import { mkdtempSync, rmSync, chmodSync, writeFileSync, readdirSync, renameSync, symlinkSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withPallets, withCodes } from "../blocks/file-store.js";
import { issueCode, checkCode, createStore } from "../blocks/recipient-codes.js";
import { registerPallet, scan, resolveHold } from "../blocks/pallet-codes.js";
const results = [], controls = [];
function attack(a, n, fn) { let v; try { v = fn() ? "GOT THROUGH" : "BLOCKED"; } catch (e) { v = "GOT THROUGH"; console.log("   crashed: " + e.message); } results.push(v); console.log(`${v === "BLOCKED" ? "✓ BLOCKED    " : "✗ GOT THROUGH"}  [${a}] ${n}`); }
function control(n, fn) { let ok = false; try { ok = !!fn(); } catch (e) { console.log("   why: " + e.message); } controls.push(ok); console.log(`${ok ? "✓ WORKS      " : "✗ BROKEN     "}  [honest] ${n}`); }
const root = mkdtempSync(join(tmpdir(), "store-rules-")); let n = 0;
const fresh = () => join(root, "s" + n++);
const refused = (fn, re) => { try { fn(); return false; } catch (e) { return re.test(e.message) || re.test(String(e.code)); } };
const add = (dir, code) => withPallets(dir, reg => registerPallet(reg, { code, destination: "site" }, { verify: () => true }));
try {
  attack("folder", "A relative path (it would land wherever the program happens to be running)", () => !refused(() => add("relative/store", "A"), /use an absolute path/));
  attack("folder", "A folder other users can read", () => { const d = fresh(); mkdirSync(d, { mode: 0o755 }); chmodSync(d, 0o755); return !refused(() => add(d, "A"), /expected an owner-only directory/); });
  attack("folder", "A folder the group can write to", () => { const d = fresh(); mkdirSync(d, { mode: 0o770 }); chmodSync(d, 0o770); return !refused(() => add(d, "A"), /expected an owner-only directory/); });
  attack("folder", "A file where the folder should be", () => { const d = fresh(); writeFileSync(d, "x", { mode: 0o600 }); return !refused(() => add(d, "A"), /expected an owner-only directory/); });
  attack("folder", "A link pointing at somebody else's folder", () => { const real = fresh(), link = fresh(); mkdirSync(real, { mode: 0o700 }); symlinkSync(real, link); return !refused(() => add(link, "A"), /expected an owner-only directory/); });
  attack("records", "A record filed under a number instead of text", () => { const d = fresh(); return !refused(() => withPallets(d, reg => { reg.set(7, { x: 1 }); }), /expected a nonempty string ID/); });
  attack("records", "A record filed under an empty name", () => { const d = fresh(); return !refused(() => withPallets(d, reg => { reg.set("", { x: 1 }); }), /expected a nonempty string ID/); });
  attack("records", "A record file renamed on disk to stand in for another pallet", () => { const d = fresh(); add(d, "A"); const f = readdirSync(d).find(x => x.startsWith("pallet-")); renameSync(join(d, f), join(d, "pallet-" + "0".repeat(64) + ".json"));
    return !refused(() => withPallets(d, () => {}), /unexpected record name/); });
  attack("records", "An operation that finishes later (so the lock is gone before it writes)", () => { const d = fresh(); return !refused(() => withPallets(d, async reg => { reg.set("A", { x: 1 }); }), /use a synchronous operation/); });
  attack("records", "A pallet's record deleted", () => { const d = fresh(); add(d, "A"); return !(refused(() => withPallets(d, reg => { reg.delete("A"); }), /cannot remove records/) && withPallets(d, reg => reg.has("A"))); });
  attack("records", "The whole register cleared", () => { const d = fresh(); add(d, "A"); return !refused(() => withPallets(d, reg => { reg.clear(); }), /cannot remove records/); });
  attack("records", "Two pallets changed in one call (half of it could be lost in a crash)", () => { const d = fresh(); add(d, "A"); add(d, "B");
    return !(refused(() => withPallets(d, reg => { reg.get("A").x = 1; reg.get("B").x = 1; }), /change only one record per call/) && withPallets(d, reg => reg.get("A").x === undefined && reg.get("B").x === undefined)); });
  attack("records", "A change that was refused is written anyway", () => { const d = fresh(); add(d, "A"); try { withPallets(d, reg => { reg.get("A").droppedAt = "thief's yard"; reg.set("B", {}); }); } catch (_) {} return withPallets(d, reg => reg.get("A").droppedAt !== null || reg.has("B")); });
  attack("lock", "A lock left behind by a crashed program: the next call waits for ever, or barges through", () => { const d = fresh(); add(d, "A"); writeFileSync(join(d, ".pallet.lock"), "", { mode: 0o600 });
    const real = Date.now; let calls = 0; Date.now = () => real() + (calls++ ? 11000 : 0);   // the wait is 10 seconds; skip ahead instead of sleeping
    try { return !refused(() => withPallets(d, reg => { reg.get("A").x = 1; }), /EEXIST/); } finally { Date.now = real; } });
  attack("lock", "A failed call leaves its lock behind and blocks the store", () => { const d = fresh(); add(d, "A"); try { withPallets(d, () => { throw new Error("boom"); }); } catch (_) {} return readdirSync(d).some(f => f.endsWith(".lock")) || !withPallets(d, reg => reg.has("A")); });
  control("A broken-seal hold and the person's decision both survive a restart", () => { const d = fresh(); const T = Date.parse("2026-12-01T12:00:00Z");
    add(d, "P"); withPallets(d, reg => scan(reg, "P", "pickup", { site: "depot", time: T, seal: "broken" }));
    const held = withPallets(d, reg => scan(reg, "P", "drop", { site: "site", time: T + 3600e3 })); withPallets(d, reg => resolveHold(reg, "P", { accept: true, by: "office" }));
    const done = withPallets(d, reg => scan(reg, "P", "drop", { site: "site", time: T + 3600e3 })); return held.reason === "held_for_review" && done.ok === true && withPallets(d, reg => reg.get("P").decisions[0].by === "office"); });
  control('A code issued for delivery 123 is kept on disk and checked later as "123"', () => { const d = fresh(), T = Date.parse("2026-12-01T12:00:00Z");
    const c = withCodes(d, createStore, s => issueCode(s, 123, { to: "+1 555 0100", site: "site", nowMs: T })); return withCodes(d, createStore, s => checkCode(s, "123", c.code, { nowMs: T + 60e3 })).ok === true && readdirSync(d).filter(f => f.startsWith("code-")).length === 1; });
  attack("crash", "A half-finished update left behind by a crash: every later change to that record fails with a bare system error that names nothing", () => { const d = fresh(); add(d, "A");
    const f = readdirSync(d).find(x => x.startsWith("pallet-") && x.endsWith(".json")); writeFileSync(join(d, f + ".pending"), "{}", { mode: 0o600 });
    return !refused(() => withPallets(d, reg => { reg.get("A").x = 1; }), /unfinished update of this record was left behind by a crash: pallet-[0-9a-f]+\.json\.pending/); });
} finally { rmSync(root, { recursive: true, force: true }); }
const t = results.filter(v => v !== "BLOCKED").length, b = controls.filter(x => !x).length;
console.log(`\n${results.length} store-rule attacks: ${results.length - t} blocked, ${t} got through · ${controls.length} honest checks: ${controls.length - b} work`);
process.exit(t || b ? 1 : 0);
