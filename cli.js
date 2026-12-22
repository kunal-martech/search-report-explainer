#!/usr/bin/env node
'use strict';
const fs = require('fs');
const R = require('./report.js');

const HELP = `Usage: node cli.js --current-queries a.csv --previous-queries b.csv [options]

Options:
  --current-queries FILE    Current period Queries CSV
  --previous-queries FILE   Previous period Queries CSV
  --current-pages FILE      Current period Pages CSV
  --previous-pages FILE     Previous period Pages CSV
  --current-zip FILE        Current period Search Console ZIP export
  --previous-zip FILE       Previous period Search Console ZIP export
  --format text|md|csv|json Output format (default: text)
  --out FILE                Write output to a file instead of the screen
  --help                    Show this help

At least one complete pair (queries or pages) is required.`;

const OPTS = ['current-queries', 'previous-queries', 'current-pages', 'previous-pages', 'current-zip', 'previous-zip', 'format', 'out'];

function fail(msg) {
  process.stderr.write('Error: ' + msg + '\n');
  process.exit(1);
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') { out.help = true; continue; }
    if (!a.startsWith('--')) fail('Unexpected argument "' + a + '". Use --help.');
    const name = a.slice(2);
    if (OPTS.indexOf(name) === -1) fail('Unknown option "' + a + '". Use --help.');
    if (i + 1 >= argv.length) fail('Option ' + a + ' needs a value.');
    out[name] = argv[++i];
  }
  return out;
}

function read(file) {
  try { return fs.readFileSync(file); } catch (e) { fail('Cannot read "' + file + '": ' + e.message); }
}

async function zipParts(file) {
  const entries = await R.readZip(read(file));
  const parts = {};
  for (const e of entries) {
    if (/quer/i.test(e.name) && !parts.queries) parts.queries = e.text;
    else if (/page/i.test(e.name) && !parts.pages) parts.pages = e.text;
  }
  return parts;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) { console.log(HELP); return; }
  const format = args.format || 'text';
  if (['text', 'md', 'csv', 'json'].indexOf(format) === -1) fail('--format must be text, md, csv or json.');
  const inputs = {};
  const csv = (k) => (args[k] ? read(args[k]).toString('utf8') : undefined);
  inputs.currentQueries = csv('current-queries');
  inputs.previousQueries = csv('previous-queries');
  inputs.currentPages = csv('current-pages');
  inputs.previousPages = csv('previous-pages');
  if (args['current-zip']) {
    const p = await zipParts(args['current-zip']);
    if (inputs.currentQueries === undefined) inputs.currentQueries = p.queries;
    if (inputs.currentPages === undefined) inputs.currentPages = p.pages;
  }
  if (args['previous-zip']) {
    const p = await zipParts(args['previous-zip']);
    if (inputs.previousQueries === undefined) inputs.previousQueries = p.queries;
    if (inputs.previousPages === undefined) inputs.previousPages = p.pages;
  }
  const report = R.buildReport(inputs);
  let text;
  if (format === 'json') text = JSON.stringify(report, null, 2) + '\n';
  else if (format === 'md') text = R.toMarkdown(report);
  else if (format === 'csv') text = R.toCSV(report);
  else {
    const s = R.summaryText(report);
    text = s.paragraph + '\n\n' + s.bullets.map((b) => '- ' + b).join('\n') + '\n';
    const notes = report.warnings.map((w) => 'Warning: ' + w).concat(report.caveats.map((c) => 'Note: ' + c));
    if (notes.length) text += '\n' + notes.join('\n') + '\n';
  }
  if (args.out) {
    try { fs.writeFileSync(args.out, text); } catch (e) { fail('Cannot write "' + args.out + '": ' + e.message); }
  } else process.stdout.write(text);
}

main().catch((e) => fail(e.message));
