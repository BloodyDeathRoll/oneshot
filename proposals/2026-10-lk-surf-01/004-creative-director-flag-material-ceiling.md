# 004 — creative-director base.md: flag early when the material cannot beat the bar

**Status:** applied (creative-director 0.6.1 → 0.6.2, dashboard "Fix it", 2026-12-09; orchestrator 0.5.3 → 0.6.0, Shahar in session on the PR #85 review, 2026-12-09: "Add a stop"). No `custom.md` is touched.
**Run:** 2026-10-lk-surf-01

## Evidence

Dashboard: 11 of 21 mockup decisions without a pick; since 0.6.1 (3 Nov), 0 of 2. Verdict shared with the designer.
- ledger.jsonl, 2026-10-20T19:53:10Z: `void` for the-lavish-haven-v2, layday-surf-ahangama-v2, ka-surf-hostel-and-restaurant-v2. Shahar: "Drop the mockups. Dont redo for now"; judged the first runs more interesting.
- ledger.jsonl, 2026-10-20 15:12–15:58: all three `mocked` after 3 rounds, visual 7 to 8; Lavish note: ceiling is the material (79 photos all 1024x768, no video).
- reports/2026-10-lk-surf-01/{the-lavish-haven-v2,ka-surf-hostel-and-restaurant-v2,layday-surf-ahangama-v2}/.

## Finding

These three are one decision, not three: a comparison round on forks of businesses whose pages were already picked and in gold, voided by the human. Proposal 002 (applied as 0.6.1) already made gold/ and the earlier pick an input and the bar. Since 0.6.1 there is no no-pick, so there is no new evidence to justify a bigger rule.

What base.md still allowed: the creative director saw in §2 that photographs were 1024 px and there was no video, wrote three concepts anyway, and said nothing up front that the bar was out of reach. The ceiling surfaced only after three designer rounds.

## Change

**creative-director base.md (patch).** When no concept can honestly beat the picked or gold page, the report's first line starts with `MATERIAL CEILING:`: which page, what the material cannot carry, what would change it. Concepts are still written.

**orchestrator base.md (minor, hard constraint 4j).** The review of PR #85 found that nothing made the orchestrator show that warning before station 4e (Mockups). Now it does: on a `MATERIAL CEILING:` report the `concepted` note carries the line and the business waits for the human's go (a human `concepted → concepted` line) or a `void` before the designer starts. Recorded in `docs/ledger.md`, PLAN.md (§1 human gates, the 4d row) and CLAUDE.md (rule 1, resume step 4). A business without that report runs through as before.

Not addressed here: whether to run comparison rounds on already-picked businesses (a human decision, not an instruction).
