# 003 — Pixabay as an atmosphere source (photographs and video)

**Status:** applied 2026-12-10. Requested by Shahar in session ("There is no key for pexels. Add pixabay as well, we have a key on the tachyon project"). No `custom.md` is touched.
**Run:** 2026-10-il-brand-01 · **Builds on:** proposal 2026-10-midigama-01/002 (applied 2026-12-09, PR #90)

## Why

Proposal 002 added Pexels, but there is no Pexels key on this machine. The tachyon project already holds a Pixabay key, and Pixabay carries both photographs and video.

## Change

- `tools/fetch-atmosphere.mjs --source pixabay`: the Pixabay API, key from `PIXABAY_API_KEY` or `~/.oneshot/pixabay-key`. Files are downloaded (the API forbids permanent hotlinking). Results flagged `isAiGenerated` are skipped.
- `tools/fetch-video.mjs --license stock --source pixabay --stock-license "Pixabay Content License"`, with a direct file URL (`videos.<size>.url` from the API).
- `tools/check-places.mjs`: `pixabay` joins `commons`, `pexels` and `unsplash`; the same `people` and `place_evidence` rules apply.
- PLAN.md §9 amendment of 2026-12-10; creative-director 0.7.0 → 0.7.1 (names Pixabay among the sources); Shahar's run pins 0.7.1.

## Decisions made on the way

- **Photo size.** A standard key serves photos up to 1280 px (`largeImageURL`); 1920 px and originals need an approved full-access key. Shahar chose: Pixabay photos are allowed from 1200 px (the design rule's full-bleed floor) and recorded at the width actually downloaded; Commons and Pexels keep the 1600 px floor. A full-access key would lift this.
- **Licence.** The Pixabay Content License allows commercial use and adapting without credit; it forbids selling a file as-is, misleading use, and recognisable trademarks or logos. The page still carries the neutral credit line with a link to Pixabay. The licence page itself could not be fetched from here (it sits behind a browser check); the terms above are from Pixabay's own summary as returned by search, and only the full licence is binding.
- **Verified live** with the tachyon key: a photo search (1280 px files, 14 downloaded) and one video (`tiny` rendition) through the stock mode; both temporary folders deleted.
