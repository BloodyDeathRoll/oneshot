// proposal 2026-10-midigama-01/002: fetch-atmosphere --source pexels and fetch-video --license stock,
// run against a local server that stands in for Pexels (ONESHOT_PEXELS_API); nothing leaves the machine.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const ATMOS = resolve('tools/fetch-atmosphere.mjs');
const VIDEO = resolve('tools/fetch-video.mjs');
const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0 && spawnSync('ffprobe', ['-version']).status === 0;

// a real (if tiny and flat) JPEG, padded past the tool's 20 KB "is this an image" floor
const jpeg = () => {
  const dir = mkdtempSync(join(tmpdir(), 'jpg-'));
  const f = join(dir, 'x.jpg');
  const r = spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=1700x900:rate=1', '-frames:v', '1', '-q:v', '2', f]);
  assert.equal(r.status, 0, String(r.stderr));
  const b = readFileSync(f); rmSync(dir, { recursive: true, force: true });
  assert.ok(b.length > 20000);
  return b;
};

function serve(handler) {
  return new Promise((ok) => { const s = http.createServer(handler); s.listen(0, '127.0.0.1', () => ok({ s, port: s.address().port })); });
}
function run(cmd, args, { cwd, env = {} }) {
  return new Promise((ok) => {
    const p = spawn('node', [cmd, ...args], { cwd, env: { ...process.env, ...env } });
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => ok({ code, out, err }));
  });
}

test('pexels photos are stored with the new fields and never with a person to be guessed', { skip: !hasFfmpeg }, async () => {
  const img = jpeg();
  const seen = [];
  const { s, port } = await serve((req, res) => {
    seen.push({ url: req.url, auth: req.headers.authorization, ua: req.headers['user-agent'] });
    if (req.url.startsWith('/v1/search')) {
      res.setHeader('content-type', 'application/json');
      return res.end(JSON.stringify({ photos: [
        { id: 11, width: 1700, height: 900, url: 'https://www.pexels.com/photo/waves-11/', alt: 'Waves at dawn', photographer: 'Ana Gomez', photographer_url: 'https://www.pexels.com/@ana', src: { original: `http://127.0.0.1:${port}/img/11.jpg` } },
        { id: 12, width: 800, height: 600, url: 'https://www.pexels.com/photo/small-12/', alt: 'too small', photographer: 'B', photographer_url: 'https://www.pexels.com/@b', src: { original: `http://127.0.0.1:${port}/img/12.jpg` } },
      ] }));
    }
    res.setHeader('content-type', 'image/jpeg'); res.end(img);
  });
  const cwd = mkdtempSync(join(tmpdir(), 'atmos-'));
  try {
    const r = await run(ATMOS, ['cheeky-monkey', 'midigama surf', '--source', 'pexels'], { cwd, env: { ONESHOT_PEXELS_API: `http://127.0.0.1:${port}`, PEXELS_API_KEY: 'test-key' } });
    assert.equal(r.code, 0, r.err);
    const idx = JSON.parse(readFileSync(join(cwd, 'dossier/cheeky-monkey/stock/index.json'), 'utf8'));
    assert.equal(idx.length, 1);                       // the 800 px one is under MIN_WIDTH
    const e = idx[0];
    assert.equal(e.id, 'stock-001');
    assert.equal(e.source, 'pexels');
    assert.equal(e.license, 'stock-cc');
    assert.equal(e.license_name, 'Pexels License');
    assert.equal(e.license_url, 'https://www.pexels.com/license/');
    assert.equal(e.source_url, 'https://www.pexels.com/photo/waves-11/');
    assert.match(e.credit, /^Photo 11 — Ana Gomez, Pexels License, via Pexels$/);   // not the free-form alt
    assert.equal(e.title, 'Waves at dawn');
    assert.equal(e.description, 'Waves at dawn');
    assert.ok(e.credit_links.some((l) => l.href === 'https://www.pexels.com'));
    for (const k of ['place', 'place_ok', 'place_evidence', 'people']) assert.equal(e[k], null, k);
    assert.ok(existsSync(join(cwd, 'dossier/cheeky-monkey/stock/stock-001.jpg')));
    assert.equal(seen[0].auth, 'test-key');
    for (const x of seen) assert.ok(!/@/.test(x.ua), `the client name sent to Pexels carries no personal detail: ${x.ua}`);
    // a second run does not fetch the same photo again
    await run(ATMOS, ['cheeky-monkey', 'midigama surf', '--source', 'pexels'], { cwd, env: { ONESHOT_PEXELS_API: `http://127.0.0.1:${port}`, PEXELS_API_KEY: 'test-key' } });
    assert.equal(JSON.parse(readFileSync(join(cwd, 'dossier/cheeky-monkey/stock/index.json'), 'utf8')).length, 1);
  } finally { s.close(); rmSync(cwd, { recursive: true, force: true }); }
});

test('pexels without a key stops and says where the key goes; unsplash is refused', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'atmos-'));
  try {
    const noKey = await run(ATMOS, ['cheeky-monkey', 'q', '--source', 'pexels'], { cwd, env: { PEXELS_API_KEY: '', HOME: cwd } });
    assert.equal(noKey.code, 2);
    assert.match(noKey.err, /No Pexels API key/);
    const un = await run(ATMOS, ['cheeky-monkey', 'q', '--source', 'unsplash'], { cwd });
    assert.equal(un.code, 2);
    assert.match(un.err, /Unsplash is never fetched by this tool/);
  } finally { rmSync(cwd, { recursive: true, force: true }); }
});

test('a stock video goes to stock/, not assets/, and is refused under the wrong licence', { skip: !hasFfmpeg }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'clip-'));
  const clip = join(dir, 'clip.mp4');
  const mk = spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=24', '-t', '2', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', clip]);
  assert.equal(mk.status, 0, String(mk.stderr));
  const bytes = readFileSync(clip);
  const { s, port } = await serve((req, res) => { res.setHeader('content-type', 'video/mp4'); res.end(bytes); });
  const cwd = mkdtempSync(join(tmpdir(), 'vid-'));
  mkdirSync(join(cwd, 'dossier/cheeky-monkey/stock'), { recursive: true });
  writeFileSync(join(cwd, 'dossier/cheeky-monkey/stock/index.json'), JSON.stringify([{ id: 'stock-001', source: 'pexels' }]));
  const url = `http://127.0.0.1:${port}/clip.mp4`;
  const common = ['cheeky-monkey', url, '--license', 'stock', '--source', 'pexels', '--page-url', 'https://www.pexels.com/video/waves-9/', '--author', 'Ana Gomez', '--no-webm'];
  try {
    for (const bad of ['CC BY-SA 4.0', 'CC BY-NC 4.0', 'CC BY-ND 2.0']) {
      const r = await run(VIDEO, [...common, '--stock-license', bad], { cwd });
      assert.equal(r.code, 2, bad);
      assert.match(r.err, /never BY-SA, NC or ND/);
    }
    const page = await run(VIDEO, ['cheeky-monkey', 'https://www.pexels.com/video/waves-9/', '--license', 'stock', '--source', 'pexels', '--page-url', 'x', '--author', 'A', '--stock-license', 'Pexels License'], { cwd });
    assert.equal(page.code, 2);
    assert.match(page.err, /direct video file URL/);

    const r = await run(VIDEO, [...common, '--stock-license', 'Pexels License', '--title', 'Waves'], { cwd });
    assert.equal(r.code, 0, r.err + r.out);
    const idx = JSON.parse(readFileSync(join(cwd, 'dossier/cheeky-monkey/stock/index.json'), 'utf8'));
    assert.equal(idx.length, 2);                              // the photo entry is kept
    const e = idx.find((x) => x.kind === 'video');
    assert.equal(e.id, 'stock-002');                          // numbered on from stock-001
    assert.equal(e.source, 'pexels');
    assert.equal(e.license_name, 'Pexels License');
    assert.equal(e.file, 'stock/video/stock-002-source.mp4');
    for (const k of ['place', 'place_ok', 'place_evidence', 'people']) assert.equal(e[k], null, k);
    assert.ok(e.renditions.length >= 1 && e.renditions.every((x) => x.file.startsWith('stock/video/stock-002-')));
    assert.ok(e.poster.file.startsWith('stock/video/stock-002-'));
    assert.ok(existsSync(join(cwd, 'dossier/cheeky-monkey', e.file)));
    assert.ok(!existsSync(join(cwd, 'dossier/cheeky-monkey/assets')), 'nothing is written to assets/ for atmosphere');
    // the same page again reuses the entry instead of adding one, and keeps what was filled in
    const again = await run(VIDEO, [...common, '--stock-license', 'Pexels License', '--people', 'none', '--place-ok', 'neutral', '--place', 'open sea'], { cwd });
    assert.equal(again.code, 0, again.err);
    const idx2 = JSON.parse(readFileSync(join(cwd, 'dossier/cheeky-monkey/stock/index.json'), 'utf8'));
    assert.equal(idx2.length, 2);
    assert.equal(idx2.find((x) => x.kind === 'video').people, 'none');
  } finally { s.close(); rmSync(cwd, { recursive: true, force: true }); rmSync(dir, { recursive: true, force: true }); }
});

test('a Pexels file served as PNG is saved as .png, not as a .jpg that is not one', { skip: !hasFfmpeg }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'png-'));
  const f = join(dir, 'x.png');
  assert.equal(spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=1700x900:rate=1', '-frames:v', '1', f]).status, 0);
  const png = readFileSync(f); rmSync(dir, { recursive: true, force: true });
  const { s, port } = await serve((req, res) => {
    if (req.url.startsWith('/v1/search')) {
      res.setHeader('content-type', 'application/json');
      return res.end(JSON.stringify({ photos: [{ id: 21, width: 1700, height: 900, url: 'https://www.pexels.com/photo/p-21/', alt: 'Sea', photographer: 'C', photographer_url: 'https://www.pexels.com/@c', src: { original: `http://127.0.0.1:${port}/21.png` } }] }));
    }
    res.setHeader('content-type', 'image/png'); res.end(png);
  });
  const cwd = mkdtempSync(join(tmpdir(), 'atmos-'));
  try {
    const r = await run(ATMOS, ['cheeky-monkey', 'sea', '--source', 'pexels'], { cwd, env: { ONESHOT_PEXELS_API: `http://127.0.0.1:${port}`, PEXELS_API_KEY: 'k' } });
    assert.equal(r.code, 0, r.err);
    const e = JSON.parse(readFileSync(join(cwd, 'dossier/cheeky-monkey/stock/index.json'), 'utf8'))[0];
    assert.equal(e.file, 'stock/stock-001.png');
    assert.ok(existsSync(join(cwd, 'dossier/cheeky-monkey', e.file)));
  } finally { s.close(); rmSync(cwd, { recursive: true, force: true }); }
});

test('pixabay photos: real width recorded, AI-generated and too-small ones skipped, neutral credit, no personal client name', { skip: !hasFfmpeg }, async () => {
  const img = jpeg();
  const seen = [];
  const { s, port } = await serve((req, res) => {
    seen.push({ url: req.url, ua: req.headers['user-agent'] });
    if (req.url.startsWith('/api/')) {
      res.setHeader('content-type', 'application/json');
      const hit = (id, extra = {}) => ({ id, pageURL: `https://pixabay.com/photos/x-${id}/`, tags: 'surfer, waves', largeImageURL: `http://127.0.0.1:${port}/get/${id}_1280.jpg`, imageWidth: 5000, imageHeight: 3300, user: 'sasha', user_id: 7, userURL: 'https://pixabay.com/users/7/', isAiGenerated: false, ...extra });
      return res.end(JSON.stringify({ hits: [hit(1), hit(2, { isAiGenerated: true }), hit(3, { imageWidth: 900, imageHeight: 600 }), hit(4, { imageWidth: 3000, imageHeight: 4000 })] }));
    }
    res.setHeader('content-type', 'image/jpeg'); res.end(img);
  });
  const cwd = mkdtempSync(join(tmpdir(), 'pix-'));
  try {
    const r = await run(ATMOS, ['cheeky-monkey', 'surf', '--source', 'pixabay'], { cwd, env: { ONESHOT_PIXABAY_API: `http://127.0.0.1:${port}`, PIXABAY_API_KEY: 'pk', HOME: cwd } });
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /skipped pixabay 2 — flagged AI-generated/);
    const idx = JSON.parse(readFileSync(join(cwd, 'dossier/cheeky-monkey/stock/index.json'), 'utf8'));
    assert.equal(idx.length, 1);                       // 2 is AI-generated, 3 is under 1200 px, 4 is portrait and 960 px wide after scaling
    const e = idx[0];
    assert.equal(e.source, 'pixabay');
    assert.equal(e.width, 1280);                       // the downloaded width, not the 5000 px original
    assert.equal(e.license_name, 'Pixabay Content License');
    assert.match(e.credit, /^Photo 1 — sasha, Pixabay Content License, via Pixabay$/);
    for (const k of ['place', 'place_ok', 'place_evidence', 'people']) assert.equal(e[k], null, k);
    assert.ok(!/@/.test(seen[0].ua));
    const noKey = await run(ATMOS, ['cheeky-monkey', 'surf', '--source', 'pixabay'], { cwd, env: { PIXABAY_API_KEY: '', HOME: cwd } });
    assert.equal(noKey.code, 2);
    assert.match(noKey.err, /No Pixabay API key/);
  } finally { s.close(); rmSync(cwd, { recursive: true, force: true }); }
});

test('a Pixabay stock video is accepted under its own licence name', { skip: !hasFfmpeg }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'clip-'));
  const clip = join(dir, 'clip.mp4');
  assert.equal(spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=24', '-t', '2', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', clip]).status, 0);
  const bytes = readFileSync(clip);
  const { s, port } = await serve((req, res) => { res.setHeader('content-type', 'video/mp4'); res.end(bytes); });
  const cwd = mkdtempSync(join(tmpdir(), 'vid-'));
  try {
    const r = await run(VIDEO, ['cheeky-monkey', `http://127.0.0.1:${port}/339840_tiny.mp4`, '--license', 'stock', '--source', 'pixabay', '--stock-license', 'Pixabay Content License', '--page-url', 'https://pixabay.com/videos/id-339840/', '--author', 'TonyDias7', '--no-webm'], { cwd });
    assert.equal(r.code, 0, r.err + r.out);
    const e = JSON.parse(readFileSync(join(cwd, 'dossier/cheeky-monkey/stock/index.json'), 'utf8')).find((x) => x.kind === 'video');
    assert.equal(e.source, 'pixabay');
    assert.equal(e.license_url, 'https://pixabay.com/service/license-summary/');
    assert.equal(e.credit, 'Video — TonyDias7, Pixabay Content License, via Pixabay');
    assert.ok(e.credit_links.some((l) => l.href === 'https://pixabay.com'));
  } finally { s.close(); rmSync(cwd, { recursive: true, force: true }); rmSync(dir, { recursive: true, force: true }); }
});

test('a stock video\'s licence name must belong to its source', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'vid-'));
  try {
    for (const [source, lic] of [['pixabay', 'Pexels License'], ['pexels', 'Pixabay Content License'], ['commons', 'Pexels License']]) {
      const r = await run(VIDEO, ['cheeky-monkey', 'http://127.0.0.1:1/x.mp4', '--license', 'stock', '--source', source, '--stock-license', lic, '--page-url', 'https://x.test/', '--author', 'A'], { cwd });
      assert.equal(r.code, 2, `${source} / ${lic}`);
      assert.match(r.err, /does not belong to --source/);
    }
  } finally { rmSync(cwd, { recursive: true, force: true }); }
});
