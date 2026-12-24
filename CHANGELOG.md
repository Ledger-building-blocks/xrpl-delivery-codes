# Changelog

Every fix here was found by a round of deliberate attacks against the code, run after the previous round's fixes. Holes are listed only after they're fixed, and each fix comes with a test that proves it.

## Round 84 (December 2026): the first outside review by a second AI

A second AI (not the one that wrote this code) was given the add-on cold and asked to break it. It read the code, wrote its own attacks, ran them, and then switched checks off one at a time to see whether the tests noticed. Several attacks got through, and many single checks could be switched off without any test in this add-on noticing. All of that is fixed here, and each fix is a test that fails on the old code. This entry covers what could be read from the review's summary; its full report may add more.

**Delivery codes (recipient codes and pallet codes)**

- **Times given as text.** A code's lifetime or issue time passed as text got through the range checks ("1000" > 0 is true) and was then joined to the time instead of added, so the expiry landed thousands of years out and the 72-hour limit stopped applying. Times must now be real numbers, and "expired" is written so that anything that isn't a real time is expired.
- **Delivery 123 and delivery "123" were two keys**, so one delivery could hold two live codes. The id is now one text key.
- **A broken seal was flagged and then forgotten.** After a broken-seal pickup the drop went through as delivered, and a broken-seal drop was recorded as the pallet's one drop-off. A broken seal now puts the pallet on hold until a person decides (`resolveHold`). **This changes behaviour.**

Every check in this add-on's own code now has a test that notices if it is switched off (re-run after the fixes: all noticed, apart from ones that give the same answer either way). The shared sending code also refuses a fee that isn't a plain whole number of drops.

**Delivery codes (from the full report)**

- **The check never asked where the handover was happening**, so every confirmation was counted at the site the code was issued for. Pass `{ site }` to `checkCode`: a code issued for another site is refused (without using up a try) and shows up in `flags` as `code_tried_at_wrong_site`.
- The file store now says which file to look at when a crash left a half-finished update behind (it used to fail with a bare system error).
- Noted, not changed: the pallet payload doesn't contain the supplier's name. The supplier is bound by the key: your `verify(payload, signature, supplier)` must use its third argument to choose the key it checks against.

## Packaging: the README's test counts now check themselves

- `npm test` now runs `scripts/run-tests.mjs`, which runs every test file, counts the attacks blocked and the honest-use checks that ran, and fails if the README states different numbers. An outside reviewer found several READMEs had fallen behind the tests; with this, a README that is off fails the build.
- README counts corrected to what the tests run. `package.json` has a description and homepage.

## Round 80 (December 2026): an error is only a claim

A second outside review said that retry decisions leaned on the wording of error messages. Followed up, that turned into a way to pay twice with an honest server. 15 attacks; 13 got through before the fix.

| What was tried | Got through before the fix | What blocks it now |
|---|---|---|
| A payment lands in the very last ledger it was allowed in; the xrpl library, which doesn't look the transaction up at that point, reports it as expired; read as never applied, it is sent again | Yes | After any error, the validated ledger is asked about the exact transaction. Found there, that result is the answer |
| An error worded like a refusal (`tefPAST_SEQ`, `tefALREADY`, a local `tel` code) while the transaction is validated or can still be relayed | Yes | Wording alone no longer decides anything: only "not on the ledger and past its last ledger" or a malformed (`tem`) transaction counts as never applied |
| A vague message containing "temporarily" read as a `tem` refusal (the old check ignored upper and lower case) | Yes | The code must be the exact upper-case result code |
| A payout's proof freed for a second payment, or a gift-split batch marked safe to re-send one by one, on wording alone | Yes | The proof stays claimed, and the fallback stays off, unless the ledger shows the first transaction can never apply |

Also in this round, from the same review: the READMEs of Proof Escrow, Delivery Codes and Donor Cards now say plainly which records live in memory and have to be saved by the application.

## Round 76 (December 2026): the build and publish setup

The code can be perfect and still be poisoned on its way to users (the April 2025 xrpl.js package backdoor is exactly this). The setup was already right, but nothing checked it, so 7 kinds of tampering would have gone unnoticed. A new check (`test/attacks76.test.js`, also in every add-on repository) now runs with every test and fails on any of them:

- a dependency not pinned to one exact version, or an install script in package.json;
- a lockfile entry without an integrity hash, or downloaded from anywhere but the npm registry;
- a test workflow that isn't read-only, uses secrets, runs on `pull_request_target`, installs with scripts on, keeps the checkout token, or uses a third-party action.

Also this round: every repository now runs its full test suite automatically on each push (read-only), and GitHub's dependency alerts, secret scanning with push protection and private vulnerability reporting are on.

## Round 70 (December 2026): unscrambling contacts and IDs

5 attacks on the privacy of the people these tools serve; all 5 got through before the fix and are blocked now (`test/attacks70.test.js`).

- **Phone numbers.** A recipient's contact was kept exactly as given. If that was the phone number, or a plain hash of it, a leaked database would reveal every recipient's phone (there are only about 10 billion US numbers, so a plain hash can be reversed by trying them all). The store now keeps only a tag keyed with its secret, whatever it's given. `contactTag(store, phone)` gives the same tag, to look up a flagged contact.
- **The key next to the data.** Saving the store as JSON also saved its secret. The secret is now hidden from `JSON.stringify`; keep it in an environment variable or key vault and pass it back with `createStore({ secret })`.
- **Weak secrets.** A patterned store secret or donor-ID salt like "aaaa…" was accepted. Both must now be long and varied.

**Upgrading:** keep the store's secret outside your database and pass it to `createStore({ secret })` after a restart.

## Round 64 (December 2026): recipient codes, second pass

5 ways to hide a made-up roster; all 5 got through before the fix and are blocked now (`test/attacks64.test.js`).

- **One site, many spellings.** Writing one pantry as "Eastside Pantry", "eastside  pantry" or with an invisible character split its volume so no spelling spiked. The same trick on a contact's hash hid one person collecting many deliveries. Sites and contacts are now compared in one form. This also fixes a false alarm: one person at one site, spelled two ways, no longer looks like two sites.
- **Brand-new site, huge first day.** With no normal day to compare against, a new site could claim any volume (the Feeding Our Future pattern). Sites with under 3 days of history are now held to a fixed cap.
- **A new device for every handover.** Reporting a fresh device id each time hid an impossible pace. The hourly limit now also applies per site.
- **Blank roster entries.** Codes with a blank site or contact are refused.

## Round 63 (December 2026): pallet codes, second pass

7 ways to fake or hide a delivery; all 7 got through before the fix and are blocked now (`test/attacks63.test.js`).

- **No site, no check.** A pickup with no site, or a drop-off whose site was just spaces, skipped the "dropped back where it was picked up" check. Both scans now need a real site.
- **Invisible characters.** A zero-width space, a direction mark or a soft hyphen made "Depot" and "De​pot" look like different places, and let two pallet codes that print identically both be registered (one pallet, two stickers, two deliveries). Invisible characters are now removed before anything is compared.
- **Wrong kind of scan.** Any scan that wasn't a pickup was treated as a drop-off. Now only pickup and drop-off count.
- **Tampered before the trip.** A seal already cut at pickup went unnoticed. The pallet is now tracked but held for review.

## 0.1.0 — first release (December 2026)

The core of this add-on (pallet-codes, recipient-codes), after 61 rounds of attacks on the whole collection.

- Every round (what was tried, how much got through before the fix, and what now blocks it) is in [`docs/threat-model.md`](docs/threat-model.md), under "Attacks we ran, and what we fixed".
- This repository's own tests (`npm test`) are the rounds that target these blocks; the full suite (613 attacks, all blocked, plus 137 honest-use checks) is in [xrpl-building-blocks](https://github.com/Ledger-building-blocks/xrpl-building-blocks).

Future rounds are added at the top of this file.
