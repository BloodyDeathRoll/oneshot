import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const TOOL = resolve('tools/check-places.mjs');

function run(slug, { stock, content }) {
  const dir = mkdtempSync(join(tmpdir(), 'places-'));
  try {
    mkdirSync(join(dir, 'sites', slug, 'final', 'src', 'tenant'), { recursive: true });
    writeFileSync(join(dir, 'sites', slug, 'final', 'src', 'tenant', 'content.json'), JSON.stringify(content));
    if (stock) {
      mkdirSync(join(dir, 'dossier', slug, 'stock'), { recursive: true });
      writeFileSync(join(dir, 'dossier', slug, 'stock', 'index.json'), JSON.stringify(stock));
    }
    const r = spawnSync('node', [TOOL], { cwd: dir, encoding: 'utf8' });
    return { code: r.status, out: r.stdout };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('a site with no stock file is named as having nothing to check', () => {
  const r = run('lotus-surf-house', { content: {} });
  assert.equal(r.code, 0);
  assert.match(r.out, /No atmosphere images to check: lotus-surf-house/);
});

test('a final site is checked, not only its mockups', () => {
  const stock = [{ id: 'stock-001', credit: 'A. Person, CC BY', place: 'Hikkaduwa', place_ok: 'neutral' }];
  const r = run('lotus-surf-house', { stock, content: { hero: 'stock-001.jpg' } });
  assert.equal(r.code, 1);
  assert.match(r.out, /FAIL {2}lotus-surf-house \/ final/);
  assert.match(r.out, /hikkaduwa/);
});

test('a stock file the final site does not use is not a failure', () => {
  const stock = [{ id: 'stock-001', credit: 'A. Person, CC BY', place: 'Hikkaduwa', place_ok: 'neutral' }];
  assert.equal(run('coconut-surf-inn-guest-house-and-restaurant', { stock, content: {} }).code, 0);
});

// proposal 2026-10-midigama-01/002: new sources, evidence for "local", people, video
const base = { credit: 'A. Person, Pexels License, via Pexels', place: 'Midigama', place_ok: 'local', license_name: 'Pexels License', source: 'pexels', people: 'none' };
const evidence = { type: 'location_and_landmark', location: 'Midigama, Sri Lanka', url: 'https://www.pexels.com/photo/1/', match: 'the reef at Lazy Left' };
const ids = (...n) => ({ hero: n.join(' ') });

test('a local Pexels file without place_evidence is refused, with it it passes', () => {
  const miss = run('cheeky-monkey', { stock: [{ id: 'stock-001', ...base }], content: ids('stock-001.jpg') });
  assert.equal(miss.code, 1);
  assert.match(miss.out, /marked local but place_evidence is missing/);
  const ok = run('cheeky-monkey', { stock: [{ id: 'stock-001', ...base, place_evidence: evidence }], content: ids('stock-001.jpg') });
  assert.equal(ok.code, 0, ok.out);
});

test('gps evidence needs numbers; a landmark needs its url and its visible match', () => {
  for (const place_evidence of [{ type: 'gps', lat: 'north', lon: 80 }, { type: 'location_and_landmark', location: 'x', url: 'nope', match: 'y' }, { type: 'caption' }]) {
    const r = run('cheeky-monkey', { stock: [{ id: 'stock-001', ...base, place_evidence }], content: ids('stock-001.jpg') });
    assert.equal(r.code, 1, JSON.stringify(place_evidence));
  }
  const gps = run('cheeky-monkey', { stock: [{ id: 'stock-001', ...base, place_evidence: { type: 'gps', lat: 5.96, lon: 80.38 } }], content: ids('stock-001.jpg') });
  assert.equal(gps.code, 0, gps.out);
});

test('a neutral new file needs no evidence, but every new file needs people', () => {
  const neutral = { ...base, place: 'open sea', place_ok: 'neutral', credit: 'A. Person, Pexels License, via Pexels' };
  assert.equal(run('cheeky-monkey', { stock: [{ id: 'stock-001', ...neutral }], content: ids('stock-001.jpg') }).code, 0);
  const noPeople = run('cheeky-monkey', { stock: [{ id: 'stock-001', ...neutral, people: null }], content: ids('stock-001.jpg') });
  assert.equal(noPeople.code, 1);
  assert.match(noPeople.out, /people is not set/);
  assert.equal(run('cheeky-monkey', { stock: [{ id: 'stock-001', ...neutral, people: 'crowd' }], content: ids('stock-001.jpg') }).code, 1);
});

test('entries from before (no source, or the old Wikimedia Commons string) are not re-checked', () => {
  const old = { credit: 'Midigama beach — A. Person, CC BY 4.0, via Wikimedia Commons', place: 'Midigama', place_ok: 'local' };
  assert.equal(run('cheeky-monkey', { stock: [{ id: 'stock-001', ...old }, { id: 'stock-002', ...old, source: 'Wikimedia Commons' }], content: ids('stock-001.jpg', 'stock-002.jpg') }).code, 0);
});

test('a stock video needs people and evidence whatever its source, and is never share-alike', () => {
  const video = { ...base, source: undefined, kind: 'video', place_evidence: evidence };
  assert.equal(run('cheeky-monkey', { stock: [{ id: 'stock-001', ...video }], content: ids('stock-001-d1920.mp4') }).code, 0);
  const bare = run('cheeky-monkey', { stock: [{ id: 'stock-001', ...video, people: undefined, place_evidence: undefined }], content: ids('stock-001-d1920.mp4') });
  assert.equal(bare.code, 1);
  assert.match(bare.out, /people is not set/);
  assert.match(bare.out, /place_evidence is missing/);
  const sa = run('cheeky-monkey', { stock: [{ id: 'stock-001', ...video, license_name: 'CC BY-SA 4.0' }], content: ids('stock-001-d1920.mp4') });
  assert.equal(sa.code, 1);
  assert.match(sa.out, /video is excluded/);
});

test('at 4e a stock video is found by its id under dist/video', () => {
  const dir = mkdtempSync(join(tmpdir(), 'places-'));
  try {
    const slug = 'cheeky-monkey';
    mkdirSync(join(dir, 'sites', slug, 'mockups', 'unique', 'dist', 'video'), { recursive: true });
    writeFileSync(join(dir, 'sites', slug, 'mockups', 'unique', 'dist', 'index.html'), '<video src="video/stock-001-d1920.mp4"></video>');
    writeFileSync(join(dir, 'sites', slug, 'mockups', 'unique', 'dist', 'video', 'stock-001-d1920.mp4'), '');
    mkdirSync(join(dir, 'dossier', slug, 'stock'), { recursive: true });
    writeFileSync(join(dir, 'dossier', slug, 'stock', 'index.json'), JSON.stringify([{ id: 'stock-001', ...base, kind: 'video', people: null, place_evidence: evidence }]));
    const r = spawnSync('node', [TOOL], { cwd: dir, encoding: 'utf8' });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /FAIL {2}cheeky-monkey \/ unique/);
    assert.match(r.stdout, /people is not set/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the credit of a new file is checked for another place, a mistyped source is refused, NC and ND never pass', () => {
  const neutral = { ...base, place: 'open sea', place_ok: 'neutral' };
  const alt = run('cheeky-monkey', { stock: [{ id: 'stock-001', ...neutral, credit: 'Surfer at Hikkaduwa — A. Person, Pexels License, via Pexels' }], content: ids('stock-001.jpg') });
  assert.equal(alt.code, 1);
  assert.match(alt.out, /hikkaduwa/);
  const typo = run('cheeky-monkey', { stock: [{ id: 'stock-001', ...neutral, source: 'unsplsh', people: null }], content: ids('stock-001.jpg') });
  assert.equal(typo.code, 1);
  assert.match(typo.out, /source "unsplsh" is not commons, pexels, pixabay or unsplash/);
  for (const license_name of ['CC BY-NC 4.0', 'CC BY-ND 2.0']) {
    const r = run('cheeky-monkey', { stock: [{ id: 'stock-001', ...neutral, license_name }], content: ids('stock-001.jpg') });
    assert.equal(r.code, 1, license_name);
    assert.match(r.out, /NC and ND never/);
  }
});

test('a Pixabay entry is checked like the other new sources', () => {
  const px = { ...base, source: 'pixabay', license_name: 'Pixabay Content License', credit: 'Photo 1 — sasha, Pixabay Content License, via Pixabay' };
  assert.equal(run('cheeky-monkey', { stock: [{ id: 'stock-001', ...px, place_evidence: evidence }], content: ids('stock-001.jpg') }).code, 0);
  const bad = run('cheeky-monkey', { stock: [{ id: 'stock-001', ...px }], content: ids('stock-001.jpg') });
  assert.equal(bad.code, 1);
  assert.match(bad.out, /marked local but place_evidence is missing/);
});
