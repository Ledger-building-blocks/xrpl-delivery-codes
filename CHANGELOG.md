# Changelog

Every fix here was found by a round of deliberate attacks against the code, run after the previous round's fixes. Holes are listed only after they're fixed, and each fix comes with a test that proves it.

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
