'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.join(__dirname, '..');
const cli = path.join(root, 'cli.js');
const s = (f) => path.join(root, 'samples', f);
const base = ['--current-queries', s('current-Queries.csv'), '--previous-queries', s('previous-Queries.csv'), '--current-pages', s('current-Pages.csv'), '--previous-pages', s('previous-Pages.csv')];
const run = (args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });

test('CLI text format on samples', () => {
  const r = run(base);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Click-through rate \(CTR\)/);
  assert.match(r.stdout, /^- /m);
});
test('CLI md, csv and json formats', () => {
  assert.match(run([...base, '--format', 'md']).stdout, /## Summary/);
  assert.match(run([...base, '--format', 'csv']).stdout, /^section,key,/);
  const j = JSON.parse(run([...base, '--format', 'json']).stdout);
  assert.equal(j.totalsSource, 'pages');
});
test('CLI --out writes a file', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sre-')), 'out.md');
  const r = run([...base, '--format', 'md', '--out', f]);
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '');
  assert.match(fs.readFileSync(f, 'utf8'), /# Search performance report/);
});
test('CLI --help exits 0', () => {
  const r = run(['--help']);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /Usage/);
});
test('CLI errors exit 1 with a message', () => {
  const none = run([]);
  assert.equal(none.status, 1);
  assert.match(none.stderr, /at least one complete pair/);
  const missing = run(['--current-queries', '/nonexistent.csv', '--previous-queries', '/nonexistent2.csv']);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /Cannot read/);
  assert.equal(run(['--bogus', 'x']).status, 1);
  assert.equal(run([...base, '--format', 'xml']).status, 1);
});
test('CLI reads stored ZIP exports', () => {
  // Build minimal stored ZIPs containing the sample queries.
  function zipOf(name, text) {
    const nameB = Buffer.from(name), data = Buffer.from(text);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4);
    lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nameB.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(nameB.length, 28);
    const local = Buffer.concat([lh, nameB, data]);
    const cd = Buffer.concat([ch, nameB]);
    const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(1, 8); e.writeUInt16LE(1, 10);
    e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(local.length, 16);
    return Buffer.concat([local, cd, e]);
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sre-'));
  const a = path.join(dir, 'a.zip'), b = path.join(dir, 'b.zip');
  fs.writeFileSync(a, zipOf('Queries.csv', fs.readFileSync(s('current-Queries.csv'), 'utf8')));
  fs.writeFileSync(b, zipOf('Queries.csv', fs.readFileSync(s('previous-Queries.csv'), 'utf8')));
  const r = run(['--current-zip', a, '--previous-zip', b, '--format', 'json']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).totalsSource, 'queries');
});
