# Decision log: search-report-explainer

Six product decisions behind this tool. Each one lists the problem, the options, the choice and the cost. Metrics are proposed. None has been measured. The tool has no analytics by design, so any measurement needs opt-in user testing.

## 1. Recompute CTR and position from totals

- **Context:** A user wants headline numbers they can trust and forward. Search Console rows each carry their own CTR and position.
- **Options considered:** (a) average the row CTRs and positions; (b) recompute from clicks and impressions.
- **Chosen:** Recompute. Total CTR is total clicks divided by total impressions. Position is weighted by impressions. Duplicate rows are merged the same way.
- **Why:** An average of averages gives a small row the same weight as a large one. The totals would be wrong.
- **Trade-off accepted:** The headline can differ from the number the user sees in Search Console. Zero impressions give "n/a" instead of a number.
- **How we'd measure it (proposed):** Mismatches between tool totals and hand calculations on real exports (target: zero).
- **Evidence:** `totals` in `report.js`. Tests in `test/report.test.js`: `totals: CTR is clicks/impressions of totals, not an average of row CTRs`, `totals: position is impression-weighted`, `totals: zero impressions gives null, never NaN or Infinity`, `parseTable merges duplicate keys with impression-weighted position`.

## 2. Process files in the browser only

- **Context:** The exports are client data. Users may not be allowed to upload it to a third-party tool.
- **Options considered:** (a) a server that parses uploads; (b) Search Console API login; (c) everything in the browser.
- **Chosen:** Everything in the browser, with no dependencies.
- **Why:** There is nothing to host, no sign-in and no data to store. Privacy is easy to explain.
- **Trade-off accepted:** No saved history and no automatic pulls from Search Console. The user must export two files by hand.
- **How we'd measure it (proposed):** Share of test users who say they were comfortable using a real client export.
- **Evidence:** The Privacy section of `README.md`. The Content-Security-Policy in `index.html` (`connect-src 'self'`). `docs/product-notes.md` ("Scope cuts and why": no API login).

## 3. Write the summary with fixed rules, not AI

- **Context:** The summary goes to a client or a boss. A wrong number or an invented reason is costly.
- **Options considered:** (a) have an AI model write the summary; (b) build it from templates and computed values.
- **Chosen:** Templates and computed values. The code makes no AI calls.
- **Why:** The same input always gives the same text. It is testable. It needs no key and sends no data out.
- **Trade-off accepted:** The prose is plainer and repeats a pattern. It cannot explain why something changed.
- **How we'd measure it (proposed):** Share of runs that end in a copy or download, and time to a client-ready summary against the manual process.
- **Evidence:** `summaryText` in `report.js`. Tests `summaryText: defines CTR once, formats numbers`, `summaryText with flat data`, `summaryText when previous clicks are zero gives no percentage and no NaN`, and `formatNumber and formatPct are deterministic` in `test/report.test.js`. The caveats section of the report states what the data cannot show.

## 4. Share one engine between the web page and the command line

- **Context:** Some users want a quick check in the browser. Others want to script a monthly run.
- **Options considered:** (a) separate code for each; (b) one file loaded by both.
- **Chosen:** `report.js` works as a plain browser script and as a Node module. `app.js` and `cli.js` only handle input and output.
- **Why:** Both give the same answer from the same input. Tests cover the engine once.
- **Trade-off accepted:** The engine is written in an older, plain style so that it runs in both places. Browser-only features such as ZIP reading need a fallback in Node.
- **How we'd measure it (proposed):** Differences between web and CLI output on the same files (target: zero).
- **Evidence:** The wrapper at the top of `report.js`. `require('./report.js')` in `cli.js`. `test/cli.test.js`, for example `CLI md, csv and json formats`. The README says the CLI needs Node 18 or later.

## 5. Accept only two separate exports in CSV or ZIP

- **Context:** Search Console offers several export shapes. Reading all of them would add many edge cases.
- **Options considered:** (a) also read Compare-mode files and .xlsx; (b) read only separate CSV or ZIP exports and explain anything else.
- **Chosen:** Two separate exports per site. Compare-mode files and .xlsx are refused with a plain message. Headers are English only. Semicolon files and decimal commas are read.
- **Why:** .xlsx needs a dependency. Compare-mode files use different headers and put both periods in one file.
- **Trade-off accepted:** Users must export twice and save as CSV. Non-English exports are not supported.
- **How we'd measure it (proposed):** Share of runs that hit a file-format error in user testing.
- **Evidence:** README "How to export from Search Console" and "Assumptions and limits". Tests `parseTable explains Compare-mode exports`, `parseTable reads decimal-comma semicolon exports`, `parseTable throws plain-English error on unknown header` and `readZip gives the friendly message for corrupt deflate data` in `test/report.test.js`.

## 6. Use an illustrative CTR curve and label it

- **Context:** Users want to know which pages get fewer clicks than expected. Google does not publish a CTR by position.
- **Options considered:** (a) leave the feature out; (b) use a third-party benchmark; (c) use a simple assumed curve and say so.
- **Chosen:** A simple assumed curve, labelled as an assumption in the report and the README. The user is told to treat "missed clicks" as a rough guide.
- **Why:** The flag is useful. A false claim of precision would not be.
- **Trade-off accepted:** The curve can mislead for branded or very specific queries. Users cannot change it yet.
- **How we'd measure it (proposed):** Share of flagged pages that a user judges worth a closer look in user testing.
- **Evidence:** `EXPECTED_CTR_CURVE` and `CURVE_NOTE` in `report.js`. The first bullet of "Assumptions and limits" in `README.md`. "What I would do next" in `docs/product-notes.md` (let users adjust the curve).
