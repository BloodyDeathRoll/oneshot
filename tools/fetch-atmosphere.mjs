#!/usr/bin/env node
// tools/fetch-atmosphere.mjs — fetch freely-licensed ATMOSPHERE photography.
//
// Policy (PLAN.md §9, decided 2026-09-20, tightened 2026-09-20 after a real
// mistake): a business may use freely-licensed photographs of ITS OWN PLACE.
//
// Two hard lines, both of which have now been crossed once:
//
// 1. **Never presented as the business.** No borrowed room, pool, meal or face.
//    Caught on the first run: a five-star hotel's suite and infinity pool were
//    fetched and deleted before use.
//
// 2. **Never presented as somewhere it is not.** The first build of KA's site
//    carried photographs of Hikkaduwa (33 km away), Weligama (8 km), Thiranagama
//    and Negombo (180 km) on a page about Ahangama, and an Admiralty chart plan
//    of *Weligama Bay* captioned as this coast. Shahar: "Hikkaduwa beach is NOT
//    IN AHANGAMA. Weligama bay IS NOT IN AHANGAMA." He is right, and it is the
//    same class of error as inventing a price. Every entry now carries `place`
//    and `place_ok`, and `tools/check-places.mjs` fails a build that uses an
//    image whose place is not the business's own locality or explicitly
//    place-neutral (open sea, sky, a wave with no landmark).
//
// Sources (proposal 2026-10-midigama-01/002, approved by Shahar 2026-12-09):
//   commons  Wikimedia Commons, which carries real photographs of these villages with a
//            machine-readable licence and a named author. The default.
//   pexels   the Pexels API (--source pexels). Licence: the Pexels License. It obliges a visible
//            link to Pexels and a photographer credit in the page's credit line, and forbids
//            implying endorsement by people shown. The API key is read from PEXELS_API_KEY, else
//            from ~/.oneshot/pexels-key; it is never in git.
//   pixabay  the Pixabay API (--source pixabay; Shahar, 2026-12-10). Licence: the Pixabay Content
//            License (free for commercial use, no credit required; not to be sold as-is, no misleading
//            use, no recognisable trademarks or logos). The key is read from PIXABAY_API_KEY, else from
//            ~/.oneshot/pixabay-key; never in git. A standard key serves photos up to 1280 px
//            (`largeImageURL`; 1920 px and originals need an approved full-access key), so Pixabay
//            photos are taken from 1200 px (the full-bleed floor in the designer's rules) and
//            recorded at the width actually downloaded. Results flagged AI-generated are skipped
//            (generated imagery: still no). Images are downloaded, never hotlinked (the API forbids it).
//   unsplash By hand, NEVER through this tool or its API (the API terms require hotlinking and
//            download notices, which a static build served from a zip cannot honour). The
//            operator saves the file from the website to dossier/<slug>/stock/ and adds an entry
//            to stock/index.json with the fields below and source "unsplash".
// Every new entry records `source` (commons | pexels | pixabay | unsplash), `license_name`, `license_url`,
// `source_url` and `fetched_at`, and carries fields that whoever LOOKS at the file fills in
// (tools/check-places.mjs refuses a use while they are empty):
//   place, place_ok   as above
//   place_evidence    required when place_ok is "local": {"type":"gps","lat":…,"lon":…} (from the
//                     EXIF or the source page), or {"type":"location_and_landmark","location":"…",
//                     "url":"<where the photographer gives it>","match":"<the visible match: the
//                     break, the headland, the road>"}. Without it a file can only be "neutral".
//   people            "none" or "distant": no identifiable person in any new atmosphere photo.
// Entries with no `source`, or the old "Wikimedia Commons" string, predate this and are not
// re-checked for evidence or people.
//
// Licences: CC0, public domain and CC BY are taken for any use. **CC BY-SA is
// taken too, but marked `modify: false`** — share-alike binds adaptations, so
// such a file may be displayed whole with its credit and may not be cropped,
// re-saved, recoloured or fed through a shader. That distinction is what makes
// the genuinely-Ahangama photography usable at all: almost all of it is BY-SA.
//
//   node tools/fetch-atmosphere.mjs <slug> "<query>" [more queries...] [--source commons|pexels|pixabay]
//
// Writes dossier/<slug>/stock/<id>.jpg and maintains dossier/<slug>/stock/index.json
// with the attribution every use of the file must carry.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const UA = 'oneshot/0.1 (site builder for small surf businesses; shaharnaor@outlook.com)';
const PEXELS_API = process.env.ONESHOT_PEXELS_API || 'https://api.pexels.com';   // overridable for the test's local server
const PIXABAY_API = process.env.ONESHOT_PIXABAY_API || 'https://pixabay.com';   // overridable for the test's local server
const PIXABAY_MIN_WIDTH = 1200;     // a standard key's largest photo is 1280 px
const PEXELS_UA = 'oneshot/0.1 (site builder for small surf businesses)';           // a generic client name: nothing personal goes to Pexels
const FREE = new Set(['cc0', 'cc by 1.0', 'cc by 2.0', 'cc by 2.5', 'cc by 3.0', 'cc by 4.0', 'public domain']);
const SHARE_ALIKE = /^cc by-sa /;
const MIN_WIDTH = 1600;

const args = process.argv.slice(2);
let source = 'commons';
const si = args.indexOf('--source');
if (si >= 0) { source = args[si + 1]; args.splice(si, 2); }
const [slug, ...queries] = args;
if (!slug || !queries.length || !['commons', 'pexels', 'pixabay'].includes(source)) {
  console.error('usage: fetch-atmosphere.mjs <slug> "<query>" [more queries...] [--source commons|pexels|pixabay]');
  console.error('Unsplash is never fetched by this tool: save the file by hand and add the entry (see the header).');
  process.exit(2);
}

const strip = (s) => (s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const api = async (params) => {
  const u = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ format: 'json', ...params });
  const r = await fetch(u, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(`commons ${r.status}`);
  return r.json();
};

const outDir = path.join('dossier', slug, 'stock');
fs.mkdirSync(outDir, { recursive: true });
const indexFile = path.join(outDir, 'index.json');
const index = fs.existsSync(indexFile) ? JSON.parse(fs.readFileSync(indexFile, 'utf8')) : [];
const have = new Set(index.map((i) => i.source_url));

/* Number on from the highest id issued, not from the count: entries are deleted after the look
   (last lines of this file), and a count would re-issue an id that is still in use. */
let n = Math.max(0, ...index.map((i) => Number(/^stock-(\d+)$/.exec(i.id)?.[1] ?? 0)));
const pexelsKey = () => process.env.PEXELS_API_KEY
  || (fs.existsSync(path.join(os.homedir(), '.oneshot', 'pexels-key')) ? fs.readFileSync(path.join(os.homedir(), '.oneshot', 'pexels-key'), 'utf8').trim() : '');

async function fetchPexels() {
  if (index.length >= 24) { console.log(`The index already holds ${index.length} entries (the cap is 24): nothing fetched. Delete the ones that failed the look first.`); return; }
  const key = pexelsKey();
  if (!key) { console.error('No Pexels API key: set PEXELS_API_KEY or put it in ~/.oneshot/pexels-key (never in git).'); process.exit(2); }
  for (const q of queries) {
    const r = await fetch(`${PEXELS_API}/v1/search?` + new URLSearchParams({ query: q, per_page: '30', orientation: 'landscape' }),
      { headers: { Authorization: key, 'User-Agent': PEXELS_UA } });
    if (!r.ok) throw new Error(`pexels ${r.status} ${r.statusText}`);
    const d = await r.json();
    for (const p of [...(d.photos ?? [])].sort((a, b) => b.width - a.width)) {
      if (p.width < MIN_WIDTH) continue;
      const pageUrl = p.url;
      if (have.has(pageUrl)) continue;
      // the original is kept on purpose: it is the source file, like a Commons original; the build optimises it
      let res, buf;
      try { res = await fetch(p.src.original, { headers: { 'User-Agent': PEXELS_UA, Accept: 'image/*' } }); buf = Buffer.from(await res.arrayBuffer()); }
      catch (e) { console.log(`  skipped pexels ${p.id} — ${e.message}`); continue; }
      const jpeg = buf[0] === 0xff && buf[1] === 0xd8, png = buf[0] === 0x89 && buf[1] === 0x50;
      if (!res.ok || !(jpeg || png) || buf.length <= 20000) { console.log(`  skipped pexels ${p.id} — the file was not served as an image`); continue; }
      const id = `stock-${String(++n).padStart(3, '0')}`;
      const file = `stock/${id}.${png ? 'png' : 'jpg'}`;   // the extension follows the bytes
      fs.writeFileSync(path.join('dossier', slug, file), buf);
      const title = p.alt || `Pexels photo ${p.id}`;
      const entry = {
        id, file, title,
        width: p.width, height: p.height, bytes: buf.length,
        license: 'stock-cc',
        modify: true,                       // the Pexels License allows adapting the file
        place: null, place_ok: null, place_evidence: null, people: null,
        license_name: 'Pexels License',
        license_url: 'https://www.pexels.com/license/',
        author: p.photographer,
        author_url: p.photographer_url,
        source: 'pexels',
        source_url: pageUrl,
        fetched_at: new Date().toISOString(),
        query: q,
        /* the exact string every page using this file must show, with a visible link to Pexels */
        credit: `Photo ${p.id} — ${p.photographer}, Pexels License, via Pexels`,   // neutral: the free-form alt text never reaches the page
        credit_links: [{ text: p.photographer, href: p.photographer_url }, { text: 'Pexels', href: 'https://www.pexels.com' }],
        use: 'ATMOSPHERE ONLY. Never presented as the business, and never presented as a place it is not. The page shows the credit with a visible link to Pexels. No implied endorsement by any person shown. Set place, place_ok, place_evidence and people after looking at it; "local" needs evidence.',
        description: p.alt ?? null,         // the source's own words, for whoever looks at the file
      };
      index.push(entry); have.add(pageUrl);
      fs.writeFileSync(indexFile, JSON.stringify(index, null, 1));
      console.log(`${id}  ${String(p.width).padStart(5)}x${p.height}  Pexels       may adapt   ${title.slice(0, 46)}`);
      await new Promise((ok) => setTimeout(ok, 400));
      if (index.length >= 24) { console.log('Reached the cap of 24 entries; stopping.'); return; }
    }
  }
}

const pixabayKey = () => process.env.PIXABAY_API_KEY
  || (fs.existsSync(path.join(os.homedir(), '.oneshot', 'pixabay-key')) ? fs.readFileSync(path.join(os.homedir(), '.oneshot', 'pixabay-key'), 'utf8').trim() : '');

async function fetchPixabay() {
  if (index.length >= 24) { console.log(`The index already holds ${index.length} entries (the cap is 24): nothing fetched. Delete the ones that failed the look first.`); return; }
  const key = pixabayKey();
  if (!key) { console.error('No Pixabay API key: set PIXABAY_API_KEY or put it in ~/.oneshot/pixabay-key (never in git).'); process.exit(2); }
  for (const q of queries) {
    const r = await fetch(`${PIXABAY_API}/api/?` + new URLSearchParams({ key, q, image_type: 'photo', orientation: 'horizontal', min_width: String(PIXABAY_MIN_WIDTH), per_page: '30', safesearch: 'true' }),
      { headers: { 'User-Agent': PEXELS_UA } });
    if (!r.ok) { console.error(`pixabay ${r.status} ${r.statusText}${r.status === 429 ? ' (rate limit: 100 requests a minute; wait and retry)' : ''}`); continue; }
    const d = await r.json();
    for (const h of d.hits ?? []) {
      if (h.isAiGenerated) { console.log(`  skipped pixabay ${h.id} — flagged AI-generated`); continue; }
      const pageUrl = h.pageURL;
      if (have.has(pageUrl) || !h.largeImageURL) continue;
      // largeImageURL is scaled to at most 1280 px on its longer side; record the width we really get
      const scale = Math.min(1, 1280 / Math.max(h.imageWidth, h.imageHeight));
      const width = Math.round(h.imageWidth * scale), height = Math.round(h.imageHeight * scale);
      if (width < PIXABAY_MIN_WIDTH) continue;
      let res, buf;
      try { res = await fetch(h.largeImageURL, { headers: { 'User-Agent': PEXELS_UA, Accept: 'image/*' } }); buf = Buffer.from(await res.arrayBuffer()); }
      catch (e) { console.log(`  skipped pixabay ${h.id} — ${e.message}`); continue; }
      const jpeg = buf[0] === 0xff && buf[1] === 0xd8, png = buf[0] === 0x89 && buf[1] === 0x50;
      if (!res.ok || !(jpeg || png) || buf.length <= 20000) { console.log(`  skipped pixabay ${h.id} — the file was not served as an image`); continue; }
      const id = `stock-${String(++n).padStart(3, '0')}`;
      const file = `stock/${id}.${png ? 'png' : 'jpg'}`;
      fs.writeFileSync(path.join('dossier', slug, file), buf);
      const authorUrl = h.userURL || `https://pixabay.com/users/${h.user}-${h.user_id}/`;
      const entry = {
        id, file, title: h.tags || `Pixabay photo ${h.id}`,
        width, height, bytes: buf.length,
        license: 'stock-cc',
        modify: true,                       // the Pixabay Content License allows adapting the file
        place: null, place_ok: null, place_evidence: null, people: null,
        license_name: 'Pixabay Content License',
        license_url: 'https://pixabay.com/service/license-summary/',
        author: h.user, author_url: authorUrl,
        source: 'pixabay', source_url: pageUrl,
        fetched_at: new Date().toISOString(),
        query: q,
        credit: `Photo ${h.id} — ${h.user}, Pixabay Content License, via Pixabay`,   // neutral: the free-form tags never reach the page
        credit_links: [{ text: h.user, href: authorUrl }, { text: 'Pixabay', href: 'https://pixabay.com' }],
        use: 'ATMOSPHERE ONLY. Never presented as the business, and never presented as a place it is not. No recognisable trademark or logo, no identifiable person. Set place, place_ok, place_evidence and people after looking at it; "local" needs evidence. The file is at most 1280 px: above the 1200 px full-bleed floor, but upscaled on a wide screen, so prefer it inset.',
        description: h.tags ?? null,
      };
      index.push(entry); have.add(pageUrl);
      fs.writeFileSync(indexFile, JSON.stringify(index, null, 1));
      console.log(`${id}  ${String(width).padStart(5)}x${height}  Pixabay      may adapt   ${entry.title.slice(0, 46)}`);
      await new Promise((ok) => setTimeout(ok, 400));
      if (index.length >= 24) { console.log('Reached the cap of 24 entries; stopping.'); return; }
    }
  }
}

if (source === 'pexels') await fetchPexels();
else if (source === 'pixabay') await fetchPixabay();
else for (const q of queries) {
  const d = await api({ action: 'query', generator: 'search', gsrsearch: q, gsrnamespace: '6',
                        gsrlimit: '20', prop: 'imageinfo', iiprop: 'url|size|extmetadata' });
  const pages = Object.values(d?.query?.pages ?? {});
  for (const p of pages.sort((a, b) => b.imageinfo[0].width - a.imageinfo[0].width)) {
    const ii = p.imageinfo[0], em = ii.extmetadata ?? {};
    const licence = strip(em.LicenseShortName?.value).toLowerCase();
    if (ii.width < MIN_WIDTH) continue;
    const free = FREE.has(licence);
    const shareAlike = SHARE_ALIKE.test(licence);
    if (!free && !shareAlike) continue;                   // no NC, no ND, nothing unclear
    if (have.has(ii.descriptionurl)) continue;
    if (!/\.(jpe?g|png)$/i.test(ii.url.split('?')[0])) continue;

    /* Commons rate-limits, and a throttled request answers with an HTML error
       page, not an image. Check the bytes, not the status line. */
    let buf = null;
    for (let attempt = 0; attempt < 3 && !buf; attempt++) {
      if (attempt) await new Promise((r) => setTimeout(r, 1500 * attempt));
      const res = await fetch(ii.url, { headers: { 'User-Agent': UA, Accept: 'image/*' } });
      const b = Buffer.from(await res.arrayBuffer());
      const jpeg = b[0] === 0xff && b[1] === 0xd8;
      const png = b[0] === 0x89 && b[1] === 0x50;
      if ((jpeg || png) && b.length > 20000) buf = b;
    }
    if (!buf) { console.log(`  skipped ${p.title.slice(5, 50)} — Commons would not serve the file`); continue; }

    const id = `stock-${String(++n).padStart(3, '0')}`;
    const file = `stock/${id}.jpg`;
    fs.writeFileSync(path.join('dossier', slug, file), buf);
    await new Promise((r) => setTimeout(r, 400));   // be a good citizen

    const author = strip(em.Artist?.value) || 'unknown';
    const entry = {
      id, file,
      title: p.title.replace(/^File:/, ''),
      width: ii.width, height: ii.height, bytes: buf.length,
      license: 'stock-cc',
      /* share-alike may be shown, not adapted */
      modify: free,
      /* filled in by whoever looks at the picture; the build refuses an image
         with place_ok unset */
      place: null,
      place_ok: null,
      place_evidence: null,   // required when place_ok is "local" (header)
      people: null,           // "none" | "distant", written after looking at the file
      license_name: strip(em.LicenseShortName?.value),
      license_url: strip(em.LicenseUrl?.value) || null,
      author,
      source: 'commons',
      source_url: ii.descriptionurl,
      fetched_at: new Date().toISOString(),
      query: q,
      /* the exact string every page using this file must show */
      credit: `${p.title.replace(/^File:/, '').replace(/\.[a-z]+$/i, '')} — ${author}, ${strip(em.LicenseShortName?.value)}, via Wikimedia Commons`,
      use: 'ATMOSPHERE ONLY. Never presented as the business, and never presented as a place it is not. Set place to where it actually was taken and place_ok to "local" or "neutral" after looking at it.',
      description: null,   // filled in by whoever looks at it
    };
    index.push(entry); have.add(ii.descriptionurl);
    fs.writeFileSync(indexFile, JSON.stringify(index, null, 1));   // a later Commons error must not lose this record
    console.log(`${id}  ${String(ii.width).padStart(5)}x${ii.height}  ${entry.license_name.padEnd(12)}  ${free ? 'may adapt ' : 'show only '}  ${entry.title.slice(0, 46)}`);
    if (index.length >= 24) break;
  }
  if (index.length >= 24) break;
}

fs.writeFileSync(indexFile, JSON.stringify(index, null, 1));
console.log(`\n${index.length} atmosphere image(s) in ${outDir}.`);
console.log('Now LOOK at every one, set its "place", "place_ok" and "people" (and "place_evidence" for a');
console.log('"local" one), and delete anything that is not this business\'s own locality or genuinely');
console.log('place-neutral, or that shows an identifiable person. Filenames lie.');
