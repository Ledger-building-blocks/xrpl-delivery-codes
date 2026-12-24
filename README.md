# XRPL Delivery Codes

[![tests](https://github.com/Ledger-building-blocks/xrpl-delivery-codes/actions/workflows/test.yml/badge.svg)](https://github.com/Ledger-building-blocks/xrpl-delivery-codes/actions/workflows/test.yml)

> **Status: Testnet only. Not audited.** These blocks have been attacked on purpose, many times, and every hole found was fixed and written up in the changelog. That is not a security audit, and no outside auditor has reviewed this code yet. Don't put real money through it.

Proof that the right goods reached the right people, without asking drivers or recipients to know anything about crypto.

## Why this exists

The largest aid-fraud cases weren't hacks. They were real shipments that ended up in the wrong places, and rosters of people who were never served. A photo alone can't catch that. This add-on checks the two things a fraudster would have to fake: the pallet (a supplier-signed code that works once, on the right route) and the recipient (a one-time code only they received).

## What's inside

| File | What it does |
|---|---|
| `blocks/pallet-codes.js` | Single-use, supplier-signed pallet codes, including where each pallet must end up. Flags unknown codes, a second pickup or drop-off, a drop-off at the wrong place or too soon after pickup, a phone clock that disagrees with the server, and broken seals. A broken seal puts the pallet on hold until a person decides (`resolveHold`). |
| `blocks/recipient-codes.js` | The server side of the recipient's one-time code: 5 tries then locked, one use, one delivery, expiry, and a keyed tag for the on-ledger proof. Flags made-up rosters: one phone collecting for many families, a device confirming faster than real handovers allow, one person at several sites in a day, and sudden spikes at a site. |

Both are pure logic with no dependencies: keep them on your own server.

## Quick start

```js
import * as rc from "./blocks/recipient-codes.js";

const store = rc.createStore({ secret: process.env.CODES_SECRET });   // 64 random hex characters, kept outside the database
const { code } = rc.issueCode(store, "DLV-1042", { to: phone, site: "Eastside pantry" });   // only a keyed tag of the phone is stored
// text `code` to the recipient; the driver types what the recipient reads out:
const r = rc.checkCode(store, "DLV-1042", typed, { by: driverDeviceId, site: "Eastside pantry" });   // site: where the device is; a code issued for another site is refused
console.log(rc.flags(store));   // anything that looks fabricated, for a person to review
```

## What you have to supply

`createStore()` and `createRegistry()` keep their records in memory. Nothing is written to disk for you.

- **Save the store and the registry yourself** (a database or a file) and load them again on start-up. A program that restarts with an empty store forgets which codes were issued, used or locked out, so a used code would be accepted again.
- **One writer at a time.** Two programs working from separate copies can each accept the same code once.

## How it's been tested

`npm test`: **151 attacks, all blocked**, and 25 honest checks. The full suite adds random-input stress tests, special-name tricks and timing tests on huge inputs, among others:

- Code guessing and reused codes.
- Shipments diverted to the wrong place.
- QR stickers swapped onto pallets.
- Phone clocks set ahead.
- Fabricated recipient rosters.

## Where this can go next

- NFC/RFID chips in tamper-evident seals.
- Offline-first driver apps.
- Privacy-preserving recipient checks.
- Reputation scores for suppliers built from delivery history.

## Part of XRPL Building Blocks

This add-on is one piece of [XRPL Building Blocks](https://github.com/Ledger-building-blocks/xrpl-building-blocks), open tools for putting real-world money flows on the XRP Ledger so anyone can follow a dollar. That repository has every add-on together, the full attack suite, a live Testnet demo, a Testnet test page and the threat model. The watchdog that reads the ledger for warning signs is [Ledger Watch](https://github.com/Ledger-watch/ledger-watch).

**Status:** this is the core, not the finished building. It's tested hard but not yet audited by an outside firm. Use it on Testnet first. Ideas, issues and forks are welcome.

## How this was built

This project was built with AI assistance: the code, tests and attack rounds were written with Anthropic's Claude, directed and reviewed by the maintainer. Every claim in this README is backed by a test you can run yourself with `npm test`. That's the point: you shouldn't have to trust who wrote it, only what the tests show.

## License

Apache-2.0. See `LICENSE`.

### Local persistence

Use the synchronous adapters in `blocks/file-store.js` on one POSIX host. Supply an absolute directory under a private, trusted parent. Each call may update a single string-keyed JSON record. Do network work separately. Creation uses exclusive open, updates use a synced temporary file and rename. Operations serialize and scan this small registry. After a crash, stop all writers and reconcile any lock, incomplete record or pending file before resuming. Keep backups. This adapter stores sensitive records in plaintext.
Use `withCodes(dir, () => createStore({ secret }), store => issueCode(store, id, details))` and `withPallets(dir, reg => registerPallet(reg, details, options))`. Pass the same externally stored secret on every call. Confirmations and lockouts live with their delivery.
