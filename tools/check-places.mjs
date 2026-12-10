#!/usr/bin/env node
// tools/check-places.mjs — a borrowed photograph may not claim to be somewhere
// it is not.
//
// This exists because of a real mistake. KA Surf Hostel is in Ahangama, and the
// first build of its site carried photographs of Hikkaduwa (33 km up the coast),
// Weligama (8 km east), Thiranagama and Negombo (180 km), plus an Admiralty
// chart plan titled WELIGAMA BAY, all presented as this coast. Shahar:
// "Hikkaduwa beach is NOT IN AHANGAMA. Weligama bay IS NOT IN AHANGAMA."
//
// It is the same class of error as inventing a price: a checkable claim about
// the business that is not true. So it is checked, not remembered.
//
// Every atmosphere image must declare, in dossier/<slug>/stock/index.json:
//   place     — where it was actually taken, in words
//   place_ok  — "local"   the business's own locality, or
//               "neutral" open sea, sky, or a detail with no landmark AND no
//                         other place named in its title or credit
//
// A build fails if an image a mockup or the final site uses has place_ok unset, or is "neutral"
// while its title or credit names a place that is not the locality.
//
// Proposal 2026-10-midigama-01/002 (approved 2026-12-09) adds, for an entry whose `source` is
// pexels, pixabay, unsplash or commons, and for every stock VIDEO (`kind: "video"`):
//   people          "none" or "distant" — no identifiable person in new atmosphere
//   place_evidence  required when place_ok is "local" — a locality name in the credit is no longer
//                   enough: {"type":"gps","lat":n,"lon":n}, or {"type":"location_and_landmark",
//                   "location","url","match"} (where the photographer says it, and the visible match)
// A video is never share-alike. Entries from before (no `source`, or the old "Wikimedia Commons"
// string) are not re-checked for these, so builds that already passed stay valid.
//
// Which images a mockup uses: its photos.json when it has one (an Astro project,
// station 4g and every mockup before designer 0.3.0). A 4e mockup is one HTML
// file with no photos.json, so there the stock ids are found in dist/index.html
// and in the filenames under dist/img/. Share-alike at 4e: a CC BY-SA id
// anywhere inside an inline <script> of dist/index.html fails, because a script
// is how a photograph becomes shader or canvas input, and that is an adaptation.
//
//   node tools/check-places.mjs [slug ...]

import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const only = process.argv.slice(2).filter((a) => !a.startsWith('-'));

/* The locality each run's businesses actually sit in, and the places near
   enough on this coast to read as the same stretch. Everything else is a
   different place and may not be shown as this one. */
const LOCALITY = {
  'ka-surf-hostel-and-restaurant': { town: 'Ahangama', near: ['ahangama', 'kabalana', 'welhengoda', 'goviyapana'] },
  'layday-surf-ahangama':          { town: 'Ahangama', near: ['ahangama', 'kabalana', 'welhengoda', 'warnagiri'] },
  'the-lavish-haven':              { town: 'Ahangama', near: ['ahangama', 'kabalana', 'piyadigama'] },
  'cheeky-monkey':                 { town: 'Midigama', near: ['midigama', 'kumbalgama'] },
  'lotus-surf-house':              { town: 'Midigama', near: ['midigama', 'kumbalgama'] },
  'coconut-surf-inn-guest-house-and-restaurant': { town: 'Gurubebila', near: ['gurubebila', 'midigama'] },
};
/* Named places on this coast that are NOT the locality. Seen in a title or a
   credit on a page about somewhere else, each one is a false claim. */
const ELSEWHERE = ['hikkaduwa', 'thiranagama', 'weligama', 'welligama', 'mirissa', 'midigama',
                   'galle', 'unawatuna', 'negombo', 'bentota', 'koggala', 'tangalle',
                   'hambantota', 'colombo', 'arugam', 'trincomalee', 'jaffna'];

let fails = 0, checked = 0;
const noStock = [];
const FINAL = 'final';
const NEW_SOURCES = new Set(['pexels', 'pixabay', 'unsplash', 'commons']);
const LEGACY_SOURCE = 'wikimedia commons';   // what the tool wrote before proposal 002
const isUrl = (u) => typeof u === 'string' && /^https?:\/\/\S+$/.test(u);
const filled = (v) => typeof v === 'string' && v.trim() !== '';
/** Why a place_evidence value is not accepted, or null when it is. */
function evidenceProblem(e) {
  if (!e || typeof e !== 'object') return 'place_evidence is missing';
  if (e.type === 'gps') return Number.isFinite(e.lat) && Number.isFinite(e.lon) && Math.abs(e.lat) <= 90 && Math.abs(e.lon) <= 180 ? null : 'place_evidence gps needs numeric lat and lon';
  if (e.type === 'location_and_landmark') return filled(e.location) && isUrl(e.url) && filled(e.match) ? null : 'place_evidence location_and_landmark needs location, a url where the photographer gives it, and match (the visible landmark)';
  return 'place_evidence.type must be gps or location_and_landmark';
}
const has = (text, id) => new RegExp(id.replace(/[^\w-]/g, '\\$&') + '(?!\\d)').test(text);
for (const slug of fs.readdirSync(path.join(root, 'sites')).sort()) {
  if (only.length && !only.includes(slug)) continue;
  const mdir = path.join(root, 'sites', slug, 'mockups');
  const fdir = path.join(root, 'sites', slug, 'final');
  if (!fs.existsSync(mdir) && !fs.existsSync(fdir)) continue;
  const stockFile = path.join(root, 'dossier', slug, 'stock', 'index.json');
  if (!fs.existsSync(stockFile)) { noStock.push(slug); continue; }
  const stock = new Map(JSON.parse(fs.readFileSync(stockFile, 'utf8')).map((s) => [s.id, s]));
  // a fork (<slug>-v2, <slug>-<variant>) is the same business in the same place
  const loc = LOCALITY[slug] ?? LOCALITY[Object.keys(LOCALITY).find((k) => slug.startsWith(k + '-'))];
  if (!loc) { console.log(`FAIL  ${slug}: no locality recorded in tools/check-places.mjs`); fails++; continue; }

  const variants = fs.existsSync(mdir) ? fs.readdirSync(mdir) : [];
  for (const v of fs.existsSync(fdir) ? [...variants, FINAL] : variants) {
    const pf = path.join(mdir, v, 'photos.json');
    const page = path.join(mdir, v, 'dist', 'index.html');
    let uses;
    if (v === FINAL) {
      // The built site: its content, schema gaps and photo list say which stock files it carries.
      const text = ['src/tenant/content.json', 'src/gaps/gaps.json', 'photos.json']
        .map((f) => path.join(fdir, f)).filter((f) => fs.existsSync(f)).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
      uses = [...stock.keys()].filter((id) => has(text, id)).map((id) => ({ id, shader: false, fromPage: true }));
    } else if (fs.existsSync(pf)) uses = JSON.parse(fs.readFileSync(pf, 'utf8'));
    else if (fs.existsSync(page)) {
      const html = fs.readFileSync(page, 'utf8');
      const scripts = [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join('\n');
      // a stock video's files are named by its stock id under dist/video/ (002), a photograph's under dist/img/
      const names = ['img', 'video'].map((d) => path.join(mdir, v, 'dist', d))
        .filter((d) => fs.existsSync(d)).map((d) => fs.readdirSync(d).join('\n')).join('\n');
      uses = [...stock.keys()].filter((id) => has(html, id) || has(names, id))
        .map((id) => ({ id, shader: has(scripts, id), fromPage: true }));
    } else continue;
    const problems = [], warnings = [];
    for (const w of uses) {
      const s = stock.get(w.id);
      if (!s) continue;                                   // the business's own photograph
      checked++;
      /* What matters is what a visitor sees and what we assert: the credit line
         and the recorded place. An archival file can be called anything on
         Commons; that is provenance, not a claim, so it is warned about rather
         than failed. */
      const hay = `${s.credit ?? ''} ${s.place ?? ''}`.toLowerCase();
      const titleHay = (s.title ?? '').toLowerCase();
      if (!s.place_ok) { problems.push(`${w.id}: place_ok is not set — nobody has said where this was taken`); continue; }
      if (!['local', 'neutral'].includes(s.place_ok)) { problems.push(`${w.id}: place_ok is "${s.place_ok}", expected local or neutral`); continue; }
      if (s.place_ok === 'local' && !loc.near.some((n) => hay.includes(n))) {
        problems.push(`${w.id}: marked local but nothing in its title, credit or place names ${loc.town}`);
      }
      const wrong = ELSEWHERE.filter((e) => hay.includes(e) && !loc.near.includes(e));
      if (wrong.length) {
        problems.push(`${w.id}: names ${wrong.join(', ')} — that is not ${loc.town}. "${(s.title ?? '').slice(0, 48)}"`);
      }
      const titleWrong = ELSEWHERE.filter((e) => titleHay.includes(e) && !loc.near.includes(e) && !hay.includes(e));
      if (titleWrong.length) warnings.push(`${w.id}: the source file is called "${(s.title ?? '').slice(0, 46)}", which names ${titleWrong.join(', ')}. The displayed credit does not, so this is provenance rather than a claim — but check the picture is not of ${titleWrong[0]}.`);
      if (!s.credit) problems.push(`${w.id}: no credit string`);
      const src = String(s.source ?? '').trim().toLowerCase();
      if (src && !NEW_SOURCES.has(src) && src !== LEGACY_SOURCE) problems.push(`${w.id}: source "${s.source}" is not commons, pexels, pixabay or unsplash — a typo would skip the people and evidence checks`);
      if (s.kind === 'video' || NEW_SOURCES.has(src)) {
        if (/\b(NC|ND)\b/i.test(s.license_name ?? '')) problems.push(`${w.id}: ${s.license_name} is not allowed (NC and ND never)`);
        if (!['none', 'distant'].includes(s.people)) problems.push(`${w.id}: people is ${s.people ? `"${s.people}"` : 'not set'}, expected none or distant — new atmosphere shows no identifiable person`);
        if (s.place_ok === 'local') { const ep = evidenceProblem(s.place_evidence); if (ep) problems.push(`${w.id}: marked local but ${ep}; without evidence a file can only be neutral`); }
        if (s.kind === 'video' && /BY-SA/i.test(s.license_name ?? '')) problems.push(`${w.id}: ${s.license_name} video is excluded — a web hero is transcoded and cropped, which share-alike forbids`);
      }
      const shareAlike = s.modify === false || /BY-SA/i.test(s.license_name ?? '');
      if (shareAlike && w.shader) problems.push(`${w.id}: ${s.license_name} is share-alike, so it may be shown but not adapted; it ${w.fromPage ? 'appears inside an inline <script> of dist/index.html' : 'is marked as shader input'}`);
    }
    if (warnings.length) { console.log(`\nWARN  ${slug} / ${v}`); for (const w of warnings) console.log('      ' + w); }
    if (problems.length) {
      fails++; console.log(`\nFAIL  ${slug} / ${v}`);
      for (const p of problems) console.log('      ' + p);
    }
  }
}
if (noStock.length) console.log(`\nNo atmosphere images to check: ${noStock.join(', ')}`);
console.log(`\n${checked} borrowed image use(s) checked · ${fails} failing page(s)`);
process.exit(fails ? 1 : 0);
