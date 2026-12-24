# Search Report Explainer

Turn two Google Search Console exports into a plain-English summary you can send to a client or your boss.

## The problem

Search Console shows numbers, not explanations. Every month you compare two date ranges by hand and work out what went up, what went down and what to do next. This tool does that comparison for you and writes it up in plain English.

Live demo: https://kunal-martech.github.io/search-report-explainer/

![Search Report Explainer showing sample results](docs/screenshot.png)

*Sample data. Runs entirely in your browser.*

## How to export from Search Console

1. Open Search Console and go to Performance, then Search results.
2. Set the date range to the current period (for example last month).
3. Click Export, then Download CSV. You get a ZIP file containing Queries.csv, Pages.csv and others.
4. Change the date range to the previous period and export again.

Please use two separate exports. Do not use the Compare tab: it puts both periods in one file with different headers, which this tool does not read.

## How to use

1. Open the live demo (or `index.html` from a local server).
2. Add the current period ZIP (or CSV files) on the left and the previous period on the right. You can also paste tables instead.
3. Click Explain my report. No data? Click Try sample data.
4. Copy the summary, or download the report as .md or .csv.

## What the report contains

- A short summary paragraph and bullet points, ready to send.
- Headline totals: clicks, impressions, click-through rate (CTR) and average position, compared with the previous period.
- Biggest gaining and losing queries and pages.
- New and lost queries and pages.
- Queries sitting at positions 8 to 20 with high impressions (almost on page one).
- Pages that get fewer clicks than expected for their position.
- Caveats and data warnings.

## Assumptions and limits

- The expected CTR curve is an illustrative assumption, not Google data. Use "missed clicks" as a rough guide only.
- Search Console exports are capped at 1,000 rows. A "new" or "lost" item may simply have crossed that limit rather than truly appeared or disappeared.
- Query totals understate site totals, because Google hides anonymised queries. Headline totals use pages when you provide them, otherwise queries.
- .xlsx is not supported. Export CSV.
- English column headers only.

## Command line

```
node cli.js --current-queries a.csv --previous-queries b.csv \
  [--current-pages c.csv --previous-pages d.csv] \
  [--current-zip x.zip --previous-zip y.zip] \
  [--format text|md|csv|json] [--out file]
```

Run `node cli.js --help` for details. Needs Node 18 or later. No dependencies. ZIP input relies on the built-in `deflate-raw` decompressor, which older Node versions lack; if you see an "Unzip the file" message, unzip first and pass the CSV files.

## Tests and performance

```
npm test
```

Tests: 51 automated tests (built-in Node test runner, no dependencies). They cover file parsing quirks, the maths (including zero impressions and ties), the report sections, the downloads and the command line. 

Performance: building a full report from 1,000 queries and 1,000 pages per period (the Search Console export limit) took a median of 5.5 to 7.7 ms across several 20-run benchmarks (`node scripts/bench.js`, Node 25.9, Apple M1). Speed on your machine will differ.

## Privacy

Your data is processed in your browser and never uploaded. No analytics, no cookies.

Product decisions and trade-offs: [docs/decisions.md](docs/decisions.md).

## Licence

MIT. See LICENSE.

Built with AI coding assistance.
