'use strict';
// Times buildReport + summaryText + toMarkdown + toCSV on synthetic data:
// 1000 queries and 1000 pages per period (the Search Console UI export limit).
const R = require('../report.js');
const os = require('os');

let seed = 42;
const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;

function makeCsv(header, prefix, n, offset) {
  const lines = [header];
  for (let i = 0; i < n; i++) {
    const impr = 10 + Math.floor(Math.pow(rnd(), 3) * 20000);
    const clicks = Math.floor(impr * rnd() * 0.15);
    const pos = 1 + rnd() * 40;
    lines.push(`${prefix}${i + offset},"${clicks.toLocaleString('en-US')}","${impr.toLocaleString('en-US')}",${(clicks / impr * 100).toFixed(2)}%,${pos.toFixed(1)}`);
  }
  return lines.join('\n') + '\n';
}

const runs = Number(process.argv[2]) || 20;
const inputs = {
  currentQueries: makeCsv('Top queries,Clicks,Impressions,CTR,Position', 'query ', 1000, 0),
  previousQueries: makeCsv('Top queries,Clicks,Impressions,CTR,Position', 'query ', 1000, 50),
  currentPages: makeCsv('Top pages,Clicks,Impressions,CTR,Position', 'https://www.example.com/p/', 1000, 0),
  previousPages: makeCsv('Top pages,Clicks,Impressions,CTR,Position', 'https://www.example.com/p/', 1000, 50)
};
const times = [];
for (let i = 0; i < runs + 2; i++) {
  const t0 = process.hrtime.bigint();
  const rep = R.buildReport(inputs);
  R.summaryText(rep); R.toMarkdown(rep); R.toCSV(rep);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  if (i >= 2) times.push(ms); // first 2 runs are warm-up
}
times.sort((a, b) => a - b);
const med = times[times.length >> 1];
console.log(JSON.stringify({
  runs: times.length, warmupRunsDiscarded: 2, medianMs: +med.toFixed(2), minMs: +times[0].toFixed(2), maxMs: +times[times.length - 1].toFixed(2),
  node: process.version, arch: os.arch(), cpu: os.cpus()[0].model
}));
