# 004 — designer base.md: run funnel.mjs before hand-off, and no unknown-licence video as the hero

**Status:** applied (designer 0.7.1 → 0.8.0, dashboard "Fix it", 2026-12-09). No `custom.md` is touched.
**Run:** 2026-10-midigama-01

## Evidence

Dashboard, designer: 11 of 21 mockup decisions without a pick (shared with the creative director); 3 of 11 critic rounds sent back for its own work.
- No pick: the three `-v2` forks of 2026-10-lk-surf-01 (ledger 2026-10-20, "Drop the mockups"). Already handled by proposal 2026-10-lk-surf-01/003 (designer 0.7.1: gold bar, blocking conflict below 8) and 004 (creative-director 0.6.2 and orchestrator 0.6.0 stop before the designer). Since 0.7.1: 0 of 2.
- the-lavish-haven (2026-09-23): alt text contradicted the photo. Fixed by 0.7.1 (alt written from the photograph).
- cheeky-monkey round 1 (ledger 2026-11-03, `reports/2026-10-midigama-01/cheeky-monkey.md`): hard fail, `funnel.json` primary and hero action `tel` (header phone icon first in DOM) against recommended `engine`. The critic: "Nothing in the designer prompt tells it that funnel.mjs reads the first terminal action in DOM order."
- cheeky-monkey round 2 (ledger 2026-11-04): hard fail, hero footage vid-001 licence `unknown` (third-party YouTube upload), against the image policy (PLAN.md §9). Alon waived it for the preview; the critic noted the rule has no designer-side check.

## What in base.md lets this happen

1. Hand-off check 2 tests the CTA target only, never the action class `tools/funnel.mjs` measures, so the designer first sees the hard fail from the critic.
2. Hard constraint 2 states the image policy for photographs only. Nothing says to read a video's `license` before it leads the first screen, and check 7 pushes the designer to use the video.

## Change applied (agents/designer/base.md, 0.8.0)

- Hand-off check 2: run `funnel.mjs` on the page (4e: the mockup's `dist/index.html`; 4g: the served final site), compare the primary action class (the hero's when `recommended.booking_flow` is set, as `rubric.md` dimension 3) with `recommended.primary_action`, fix the DOM order before hand-off.
- Hard constraint 2: video licence rule; only `business-owned` leads (`schemas/dossier.md`), unknown or third-party licence is not the hero without a human waiver, reported as a blocking conflict; a human's choice is carried out and the waiver recorded.
