'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../report.js');

const H = 'Top queries,Clicks,Impressions,CTR,Position\n';
const approx = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, a + ' != ' + b);
const row = (key, clicks, impressions, position) => ({ key, clicks, impressions, ctr: impressions ? clicks / impressions : null, position });

// ---------- parsing ----------
test('parseCSV strips BOM', () => {
  const r = R.parseCSV('﻿a,b\n1,2\n');
  assert.deepEqual(r, [['a', 'b'], ['1', '2']]);
});
test('parseCSV handles CRLF, lone CR and blank lines', () => {
  assert.deepEqual(R.parseCSV('a,b\r\n\r\n1,2\r\n'), [['a', 'b'], ['1', '2']]);
  assert.deepEqual(R.parseCSV('a,b\r1,2'), [['a', 'b'], ['1', '2']]);
});
test('parseCSV detects tab delimiter', () => {
  assert.deepEqual(R.parseCSV('a\tb\n1\t2'), [['a', 'b'], ['1', '2']]);
});
test('parseCSV detects semicolon delimiter', () => {
  assert.deepEqual(R.parseCSV('a;b\n1;2'), [['a', 'b'], ['1', '2']]);
});
test('parseCSV handles quoted commas, escaped quotes and newlines', () => {
  const r = R.parseCSV('a,b\n"x, y","say ""hi""\nthere"\n');
  assert.equal(r[1][0], 'x, y');
  assert.equal(r[1][1], 'say "hi"\nthere');
});
test('parseCSV: tab table with quoted thousands keeps value intact', () => {
  const r = R.parseCSV('Top queries\tClicks\nfoo\t"1,234"');
  assert.equal(r[1][1], '1,234');
});
test('parseNumber handles thousands, percent, nbsp, empty, dash, garbage', () => {
  assert.equal(R.parseNumber('1,234'), 1234);
  assert.equal(R.parseNumber('3.2%'), 3.2);
  assert.equal(R.parseNumber('3.20 %'), 3.2);
  assert.equal(R.parseNumber('1 234'), 1234);
  assert.equal(R.parseNumber('7.4'), 7.4);
  assert.equal(R.parseNumber(''), null);
  assert.equal(R.parseNumber('-'), null);
  assert.equal(R.parseNumber('abc'), null);
  assert.equal(R.parseNumber('1.2.3'), null);
  assert.equal(R.parseNumber(null), null);
});
test('parseTable reads standard queries export and recomputes CTR from clicks/impressions', () => {
  const t = R.parseTable(H + 'foo,"1,234","10,000",99%,7.4\nbar,0,0,0%,\n');
  assert.equal(t.kind, 'queries');
  assert.equal(t.rows[0].clicks, 1234);
  assert.equal(t.rows[0].impressions, 10000);
  approx(t.rows[0].ctr, 0.1234);
  assert.equal(t.rows[1].ctr, null);
  assert.equal(t.rows[1].position, null);
});
test('parseTable accepts header variants and detects pages', () => {
  const t = R.parseTable('﻿  Landing Page ;CLICKS;impressions;ctr;Average Position\r\n/a;1;10;10%;3\r\n');
  assert.equal(t.kind, 'pages');
  assert.equal(t.rows[0].key, '/a');
  assert.equal(t.rows[0].position, 3);
  assert.equal(R.parseTable('Query\tClicks\tImpressions\nx\t1\t2').kind, 'queries');
  assert.equal(R.parseTable('URL,Clicks,Impressions\nx,1,2').kind, 'pages');
});
test('parseTable throws plain-English error on unknown header', () => {
  assert.throws(() => R.parseTable('Foo,Bar\n1,2'), /recognise the header/);
  assert.throws(() => R.parseTable(''), /No data/);
  assert.throws(() => R.parseTable('Top pages,Clicks,Impressions\n/a,1,2', 'queries'), /pages export/);
});
test('parseTable treats empty and dash values as 0 with ONE aggregated warning', () => {
  const t = R.parseTable(H + 'a,-,10,,1\nb,,-,,2\nc,1,10,,3\n');
  assert.equal(t.rows[0].clicks, 0);
  assert.equal(t.rows[1].impressions, 0);
  assert.equal(t.warnings.filter((w) => /missing clicks or impressions/.test(w)).length, 1);
  assert.match(t.warnings[0], /^2 row/);
});
test('parseTable skips rows with no key and warns', () => {
  const t = R.parseTable(H + ',5,50,10%,3\nfoo,1,10,10%,3\n');
  assert.equal(t.rows.length, 1);
  assert.match(t.warnings.join(' '), /Skipped 1 row/);
});
test('parseTable merges duplicate keys with impression-weighted position', () => {
  const t = R.parseTable(H + 'dup,10,100,10%,2\ndup,30,300,10%,6\n');
  assert.equal(t.rows.length, 1);
  assert.equal(t.rows[0].clicks, 40);
  assert.equal(t.rows[0].impressions, 400);
  approx(t.rows[0].position, (2 * 100 + 6 * 300) / 400);
  assert.match(t.warnings.join(' '), /Merged 1 duplicate/);
});

// ---------- maths ----------
test('totals: CTR is clicks/impressions of totals, not an average of row CTRs', () => {
  const rows = [row('a', 1, 10, 1), row('b', 90, 1000, 2)];
  const t = R.totals(rows);
  approx(t.ctr, 91 / 1010);
  assert.notEqual(t.ctr, (0.1 + 0.09) / 2);
});
test('totals: position is impression-weighted', () => {
  const t = R.totals([row('a', 0, 100, 1), row('b', 0, 300, 5)]);
  approx(t.position, (100 + 1500) / 400);
});
test('totals: zero impressions gives null, never NaN or Infinity', () => {
  const t = R.totals([row('a', 0, 0, 3)]);
  assert.equal(t.ctr, null);
  assert.equal(t.position, null);
  assert.deepEqual(R.totals([]), { clicks: 0, impressions: 0, ctr: null, position: null });
});
test('compareTotals: previous 0 gives pct null; position improvement sign', () => {
  const c = R.compareTotals({ clicks: 10, impressions: 100, ctr: 0.1, position: 4 }, { clicks: 0, impressions: 50, ctr: 0, position: 6 });
  assert.equal(c.clicks.pct, null);
  assert.equal(c.clicks.change, 10);
  approx(c.impressions.pct, 1);
  approx(c.ctr.changePts, 10);
  assert.equal(c.position.change, -2);
  assert.equal(c.position.improved, true);
});
test('compareTotals: null input gives null change', () => {
  const c = R.compareTotals({ clicks: 0, impressions: 0, ctr: null, position: null }, { clicks: 5, impressions: 10, ctr: 0.5, position: 2 });
  assert.equal(c.ctr.changePts, null);
  assert.equal(c.position.change, null);
  assert.equal(c.position.improved, null);
});
test('expectedCtr buckets', () => {
  assert.equal(R.expectedCtr(1), 0.28);
  assert.equal(R.expectedCtr(0.4), 0.28);
  assert.equal(R.expectedCtr(2.6), 0.10);
  assert.equal(R.expectedCtr(10), 0.018);
  assert.equal(R.expectedCtr(11), 0.01);
  assert.equal(R.expectedCtr(20), 0.01);
  assert.equal(R.expectedCtr(20.4), 0.01);
  assert.equal(R.expectedCtr(21), 0.005);
  assert.equal(R.expectedCtr(null), null);
  assert.equal(R.expectedCtr(NaN), null);
  assert.match(R.CURVE_NOTE, /assumption/);
  assert.equal(R.EXPECTED_CTR_CURVE.length, 11);
});

// ---------- diff / movers ----------
test('diffRows marks new, lost and both', () => {
  const d = R.diffRows([row('a', 5, 50, 2), row('n', 3, 30, 4)], [row('a', 2, 40, 3), row('l', 7, 70, 5)]);
  const by = Object.fromEntries(d.map((x) => [x.key, x]));
  assert.equal(by.a.status, 'both');
  assert.equal(by.a.clickChange, 3);
  assert.equal(by.a.positionChange, -1);
  assert.equal(by.n.status, 'new');
  assert.equal(by.n.previous, null);
  assert.equal(by.l.status, 'lost');
  assert.equal(by.l.clickChange, -7);
});
test('topMovers breaks ties deterministically and excludes zero changes', () => {
  const diff = [
    { key: 'b', clickChange: 5, imprChange: 10 },
    { key: 'a', clickChange: 5, imprChange: 10 },
    { key: 'c', clickChange: 5, imprChange: -50 },
    { key: 'z', clickChange: 0, imprChange: 999 },
    { key: 'l1', clickChange: -3, imprChange: 1 },
    { key: 'l2', clickChange: -9, imprChange: 1 }
  ];
  const m = R.topMovers(diff, 10);
  assert.deepEqual(m.gainers.map((x) => x.key), ['c', 'a', 'b']);
  assert.deepEqual(m.losers.map((x) => x.key), ['l2', 'l1']);
  assert.deepEqual(R.topMovers(diff.slice().reverse(), 10).gainers.map((x) => x.key), ['c', 'a', 'b']);
  assert.equal(R.topMovers(diff, 1).gainers.length, 1);
});
test('newAndLost sorts by clicks, impressions, then key', () => {
  const d = R.diffRows(
    [row('b', 5, 50, 1), row('a', 5, 50, 1), row('c', 9, 10, 1), row('d', 5, 90, 1)],
    [row('x', 1, 5, 1), row('y', 4, 5, 1)]
  );
  const r = R.newAndLost(d);
  assert.deepEqual(r.newItems.map((x) => x.key), ['c', 'd', 'a', 'b']);
  assert.deepEqual(r.lostItems.map((x) => x.key), ['y', 'x']);
});

// ---------- opportunity lists ----------
test('almostPageOne bounds: 8 and 20 inclusive, 7.9 and 20.1 excluded', () => {
  const rows = [row('p7.9', 1, 1000, 7.9), row('p8', 1, 1000, 8), row('p20', 1, 1000, 20), row('p20.1', 1, 1000, 20.1), row('null', 1, 1000, null)];
  const r = R.almostPageOne(rows, { minImpressions: 0 });
  assert.deepEqual(r.map((x) => x.key).sort(), ['p20', 'p8']);
});
test('almostPageOne default minImpressions is max(100, p75) and sorts by impressions then key', () => {
  const rows = [];
  for (let i = 0; i < 8; i++) rows.push(row('r' + i, 1, (i + 1) * 10, 10)); // impressions 10..80, p75 = 60 -> floor 100
  rows.push(row('big-b', 1, 500, 12), row('big-a', 1, 500, 12), row('huge', 1, 900, 9));
  const r = R.almostPageOne(rows);
  assert.deepEqual(r.map((x) => x.key), ['huge', 'big-a', 'big-b']);
});
test('lowCtrPages flags low CTR vs curve and computes missedClicks', () => {
  const rows = [row('weak', 10, 10000, 3), row('fine', 1000, 10000, 3), row('far', 1, 10000, 25), row('tiny', 0, 50, 2), row('a', 5, 1000, 5), row('b', 5, 1000, 5)];
  const r = R.lowCtrPages(rows, { minImpressions: 100 });
  assert.equal(r[0].key, 'weak');
  assert.equal(r[0].expectedCtr, 0.10);
  assert.equal(r[0].missedClicks, 990);
  assert.ok(!r.some((x) => x.key === 'far' || x.key === 'tiny' || x.key === 'fine'));
  assert.deepEqual(r.slice(1).map((x) => x.key), ['a', 'b']);
});

// ---------- buildReport ----------
const cq = H + 'a,10,100,10%,3\nb,0,50,0%,9\nnew1,5,80,6%,4\n';
const pq = H + 'a,5,100,5%,4\nb,3,60,5%,9\nlost1,9,90,10%,2\n';
const cp = 'Top pages,Clicks,Impressions,CTR,Position\n/x,20,1000,2%,5\n';
const pp = 'Top pages,Clicks,Impressions,CTR,Position\n/x,10,800,1.25%,6\n';

test('buildReport with only a queries pair', () => {
  const r = R.buildReport({ currentQueries: cq, previousQueries: pq });
  assert.equal(r.totalsSource, 'queries');
  assert.equal(r.pages, null);
  assert.equal(r.queries.newItems[0].key, 'new1');
  assert.equal(r.queries.lostItems[0].key, 'lost1');
  assert.equal(r.totals.clicks.current, 15);
  assert.ok(r.caveats.length >= 3);
});
test('buildReport with only a pages pair', () => {
  const r = R.buildReport({ currentPages: cp, previousPages: pp });
  assert.equal(r.totalsSource, 'pages');
  assert.equal(r.queries, null);
  assert.equal(r.totals.clicks.change, 10);
});
test('buildReport with both pairs uses pages totals and accepts parsed tables', () => {
  const r = R.buildReport({ currentQueries: R.parseTable(cq), previousQueries: pq, currentPages: cp, previousPages: pp });
  assert.equal(r.totalsSource, 'pages');
  assert.equal(r.totals.clicks.current, 20);
  assert.ok(r.queries && r.pages);
});
test('buildReport throws when no complete pair', () => {
  assert.throws(() => R.buildReport({}), /at least one complete pair/);
  assert.throws(() => R.buildReport({ currentQueries: cq, previousPages: pp }), /at least one complete pair/);
});
test('buildReport warns when a pair is incomplete but another is complete', () => {
  const r = R.buildReport({ currentQueries: cq, previousQueries: pq, currentPages: cp });
  assert.equal(r.pages, null);
  assert.ok(r.warnings.some((w) => /pages/.test(w)));
});

// ---------- text output ----------
test('summaryText: defines CTR once, formats numbers', () => {
  const r = R.buildReport({
    currentQueries: H + 'a,"1,500","20,000",7.5%,5\n',
    previousQueries: H + 'a,"1,000","20,000",5%,6\n'
  });
  const s = R.summaryText(r);
  assert.match(s.paragraph, /rose 50\.0%/);
  assert.match(s.paragraph, /1,000 to 1,500/);
  assert.equal((s.paragraph.match(/Click-through rate \(CTR\)/g) || []).length, 1);
  assert.match(s.paragraph, /Average position improved from 6\.0 to 5\.0/);
  assert.ok(s.bullets.length > 0);
  assert.ok(!/NaN|Infinity|undefined|null/.test(s.paragraph + s.bullets.join(' ')));
});
test('summaryText with flat data', () => {
  const t = H + 'a,10,100,10%,3\n';
  const s = R.summaryText(R.buildReport({ currentQueries: t, previousQueries: t }));
  assert.match(s.paragraph, /stayed flat at 10/);
  assert.match(s.paragraph, /unchanged/);
  assert.ok(s.bullets.some((b) => /No query changed/.test(b)));
});
test('summaryText with empty data says not enough data', () => {
  const t = H + 'a,0,0,0%,\n';
  const s = R.summaryText(R.buildReport({ currentQueries: t, previousQueries: t }));
  assert.match(s.paragraph, /not enough data/i);
});
test('summaryText when previous clicks are zero gives no percentage and no NaN', () => {
  const s = R.summaryText(R.buildReport({ currentQueries: H + 'a,5,50,10%,3\n', previousQueries: H + 'a,0,50,0%,3\n' }));
  assert.match(s.paragraph, /previous figure was zero/);
  assert.ok(!/NaN|Infinity/.test(s.paragraph));
});
test('toMarkdown contains expected sections and escapes pipes', () => {
  const r = R.buildReport({ currentQueries: H + '"a|b",10,100,10%,3\n', previousQueries: H + '"a|b",5,100,5%,3\n', currentPages: cp, previousPages: pp });
  const md = R.toMarkdown(r);
  for (const h of ['## Summary', '## Totals', '## Queries', '### Top gainers', '## Pages', '### Low click-through rate', '## Notes and caveats']) {
    assert.ok(md.includes(h), 'missing ' + h);
  }
  assert.ok(md.includes('a\\|b'));
  assert.ok(!md.includes('| a|b |'));
});
test('toCSV has header, CRLF, quoting and a formula injection guard', () => {
  const r = R.buildReport({ currentQueries: H + '"=SUM(A1)",10,100,10%,3\n"x,y",5,50,10%,3\n', previousQueries: H + '"=SUM(A1)",5,100,5%,3\n"x,y",1,50,2%,3\n' });
  const csv = R.toCSV(r);
  const lines = csv.split('\r\n');
  assert.equal(lines[0], 'section,key,current_clicks,previous_clicks,click_change,current_impressions,previous_impressions,current_ctr,previous_ctr,current_position,previous_position,expected_ctr');
  assert.ok(csv.includes("'=SUM(A1)"));
  assert.ok(!/,=SUM/.test(csv));
  assert.ok(csv.includes('"x,y"'));
  assert.ok(lines[1].startsWith('totals,queries,'));
});

// ---------- zip ----------
function crc32(buf) {
  let c, crc = 0xFFFFFFFF;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xFF;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
async function deflateRaw(u8) {
  const s = new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
async function buildZip(files) { // files: [{name, text, method}]
  const enc = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const raw = enc.encode(f.text);
    const data = f.method === 8 ? await deflateRaw(raw) : raw;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0, 6); lh.writeUInt16LE(f.method, 8);
    lh.writeUInt32LE(crc32(raw), 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(raw.length, 22);
    lh.writeUInt16LE(name.length, 26);
    chunks.push(lh, Buffer.from(name), Buffer.from(data));
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(f.method, 10);
    ch.writeUInt32LE(crc32(raw), 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(raw.length, 24);
    ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(offset, 42);
    central.push(ch, Buffer.from(name));
    offset += 30 + name.length + data.length;
  }
  const cd = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(files.length, 8); eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...chunks, cd, eocd]));
}

test('readZip round-trip with stored and deflate entries', async () => {
  const zip = await buildZip([
    { name: 'Queries.csv', text: H + 'café,1,2,50%,1\n', method: 8 },
    { name: 'Pages.csv', text: 'Top pages,Clicks,Impressions,CTR,Position\n/a,1,2,50%,1\n', method: 0 },
    { name: 'Dates.csv', text: 'Date,Clicks\n2026-01-01,1\n', method: 8 },
    { name: 'readme.pdf', text: 'ignored', method: 0 }
  ]);
  const out = await R.readZip(zip);
  assert.deepEqual(out.map((o) => o.name), ['Queries.csv', 'Pages.csv', 'Dates.csv']);
  assert.ok(out[0].text.includes('café'));
  assert.equal(R.parseTable(out[1].text).kind, 'pages');
  // ArrayBuffer input also works
  const ab = zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength);
  assert.equal((await R.readZip(ab)).length, 3);
});
test('readZip throws a friendly error for non-zip input', async () => {
  await assert.rejects(() => R.readZip(new Uint8Array(100)), /Unzip the file/);
});

test('formatNumber and formatPct are deterministic', () => {
  assert.equal(R.formatNumber(1234567), '1,234,567');
  assert.equal(R.formatNumber(-1234), '-1,234');
  assert.equal(R.formatNumber(7.456, 1), '7.5');
  assert.equal(R.formatNumber(null), 'n/a');
  assert.equal(R.formatPct(0.0321), '3.2%');
  assert.equal(R.formatPct(-0.00001), '0.0%');
  assert.equal(R.formatPct(null), 'n/a');
});
test('no source file contains the banned word', () => {
  const fs = require('fs');
  const banned = ['S', 'E', 'O'].join('');
  for (const f of ['report.js', 'cli.js']) assert.ok(!new RegExp(banned, 'i').test(fs.readFileSync(require('path').join(__dirname, '..', f), 'utf8')));
});

// ---------- review fixes ----------
test('parseTable reads decimal-comma semicolon exports', () => {
  const t = R.parseTable('Top queries;Clicks;Impressions;CTR;Position\nabc;1.234;10.000;"12,3%";"3,2"\ndef;5;200;2,5%;8,5\n');
  assert.equal(t.rows[0].clicks, 1234);
  assert.equal(t.rows[0].impressions, 10000);
  approx(t.rows[0].position, 3.2);
  approx(t.rows[1].position, 8.5);
  assert.ok(t.warnings.some(w => /decimal mark/.test(w)));
});

test('parseTable keeps English thousands separators when no decimal comma is present', () => {
  const t = R.parseTable(H + 'abc,"1,234","10,000",12.3%,3.2\n');
  assert.equal(t.rows[0].clicks, 1234);
  assert.equal(t.rows[0].impressions, 10000);
  assert.deepEqual(t.warnings, []);
});

test('parseTable warns on a header-only export', () => {
  const t = R.parseTable(H);
  assert.equal(t.rows.length, 0);
  assert.ok(t.warnings.some(w => /no data rows/.test(w)));
});

test('parseTable explains Compare-mode exports', () => {
  assert.throws(() => R.parseTable('Top queries,Last 3 months Clicks,Previous 3 months Clicks,Clicks Difference\nabc,1,2,-1\n'), /Compare-mode/);
});

test('readZip gives the friendly message for corrupt deflate data', async () => {
  // Minimal ZIP: one deflate entry whose data is garbage.
  const name = Buffer.from('Queries.csv');
  const data = Buffer.from([0xff, 0xff, 0xff, 0xff]);
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8);
  local.writeUInt32LE(data.length, 18); local.writeUInt32LE(100, 22); local.writeUInt16LE(name.length, 26);
  const cd = Buffer.alloc(46); cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(8, 10);
  cd.writeUInt32LE(data.length, 20); cd.writeUInt32LE(100, 24); cd.writeUInt16LE(name.length, 28); cd.writeUInt32LE(0, 42);
  const cdOff = local.length + name.length + data.length;
  const eocd = Buffer.alloc(22); eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(1, 8); eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cd.length + name.length, 12); eocd.writeUInt32LE(cdOff, 16);
  const zip = Buffer.concat([local, name, data, cd, name, eocd]);
  await assert.rejects(() => R.readZip(new Uint8Array(zip)), /Unzip the file/);
});
