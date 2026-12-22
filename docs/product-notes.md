# Product notes

## Problem
Search Console gives raw tables. People who report on search performance compare two date ranges by hand each month, then write the explanation themselves. It is slow and the write-up is often inconsistent.

## Target user
Agency account managers and in-house marketers who send monthly search reports to clients or bosses. They are not analysts and want a clear explanation, not another dashboard.

## Jobs to be done
- Tell me what changed between this period and the last, in words I can forward.
- Show me which queries and pages caused the change.
- Point out quick opportunities (almost on page one, low click-through).
- Warn me when the data is not reliable enough to claim something.

## Scope (in)
- Two CSV or ZIP exports (current, previous) for queries and/or pages, or pasted tables.
- Summary text, totals comparison, gainers and losers, new and lost, almost page one, low CTR pages.
- Copy, .md and .csv download. CLI with the same engine.
- Runs fully in the browser, no dependencies.

## Scope cuts and why
- No API login: keeps privacy simple and setup at zero.
- No .xlsx: reading it needs a dependency.
- No charts in v1: the written summary and tables are the core value.
- No multi-site: one site per report keeps the output clear.
- No date, country or device breakdown: the standard export does not provide them together and it would complicate the report.
- English headers only: other languages are untested.

## Success metrics (how they would be measured)
- Time to a client-ready summary, compared with the manual process (timed trial with a few users).
- Share of runs that end in a copy or download (a proxy for "useful"). Not measured today: there is no analytics by design, so this would need opt-in user testing.
- Accuracy: totals and diffs checked against hand calculation on real exports.
- Errors per run: how often users hit a file format problem, collected in user testing.

## Risks and assumptions
- The expected CTR curve is an assumption, not Google data; it may mislead for branded or very specific queries.
- The 1,000-row export cap can make "new" and "lost" misleading.
- Anonymised queries make query totals lower than site totals.
- Assumes users can produce two clean separate exports; Compare-mode exports are not supported.
- ZIP reading depends on browser support for DecompressionStream.

## What I would do next
- Test with real exports from several sites and fix header and format surprises.
- Let users adjust the expected CTR curve.
- Optional charts and a shareable HTML report.
- Support more header languages and .xlsx if a dependency-free route appears.
