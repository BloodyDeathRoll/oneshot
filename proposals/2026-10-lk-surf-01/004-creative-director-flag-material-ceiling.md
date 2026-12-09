# 004 — creative-director base.md: flag early when the material cannot beat the bar

**Status:** applied (creative-director 0.6.1 → 0.6.2, dashboard "Fix it", 2026-12-09). No `custom.md` is touched.
**Run:** 2026-10-lk-surf-01

## Evidence

Dashboard: 11 of 21 mockup decisions without a pick; since 0.6.1 (3 Nov), 0 of 2. Verdict shared with the designer.
- ledger.jsonl, 2026-10-20T19:53:10Z: `void` for the-lavish-haven-v2, layday-surf-ahangama-v2, ka-surf-hostel-and-restaurant-v2. Shahar: "Drop the mockups. Dont redo for now"; judged the first runs more interesting.
- ledger.jsonl, 2026-10-20 15:12–15:58: all three `mocked` after 3 rounds, visual 7 to 8; Lavish note: ceiling is the material (79 photos all 1024x768, no video).
- reports/2026-10-lk-surf-01/{the-lavish-haven-v2,ka-surf-hostel-and-restaurant-v2,layday-surf-ahangama-v2}/.

## Finding

These three are one decision, not three: a comparison round on forks of businesses whose pages were already picked and in gold, voided by the human. Proposal 002 (applied as 0.6.1) already made gold/ and the earlier pick an input and the bar. Since 0.6.1 there is no no-pick, so there is no new evidence to justify a bigger rule.

What base.md still allowed: the creative director saw in §2 that photographs were 1024 px and there was no video, wrote three concepts anyway, and said nothing up front that the bar was out of reach. The ceiling surfaced only after three designer rounds.

## Change (base.md, patch)

The Report section now opens with a warning when no concept can honestly beat the picked or gold page: which page, what the material cannot carry, what would change it. The orchestrator shows it to the human before 4e. Concepts are still written.

Not addressed here: whether to run comparison rounds on already-picked businesses (a human decision, not an instruction).
