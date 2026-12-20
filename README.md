# StackCheck

StackCheck offers 11 free browser tools and [153 engineering guides](guides/index.html) for developers and video creators. The static site targets [GitHub Pages](https://soldierking04d.github.io/dev-creator-tools/). It uses plain HTML, CSS and JavaScript. No package installation, build service, analytics script or API key is required.

## Run locally

Run a loopback server from the project root to preview directory links and clipboard support.

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

Open the loopback address printed by the server with a modern browser. The home page has three tabs and [eight standalone tools](index.html#tools). Browser Back and Forward restore tab selection. The app keeps inputs in page memory. It does not submit forms, use browser storage or send requests for analysis. A hosting provider can log static page requests. Following a store, reference or profile link opens another site. Remove sensitive data before using a shared device or copying results.

With JavaScript enabled, `attribution.js` copies nonempty `utm_source`, `utm_medium`, `utm_campaign`, `utm_content` and `utm_term` values to internal HTML links and StackCheck's Gumroad listings. Existing link defaults fill missing fields. Campaign tags travel in the URLs, so keep them free of personal data. The site does not track purchases.

## Tools and limits

- [Agent Auditor](index.html#agent-auditor) gives equal weight to six heuristic checks. A nonempty file must be below 3,072 UTF-8 bytes. Estimated excess tokens per 50 turns equal `50 × ceil(max(bytes − 3071, 0) / 4)`. Actual costs depend on tokenizer, caching and context reuse. The bundled starter and active context are separate files. Merge them with existing instructions after review.
- [Video Preflight](index.html#video-preflight) checks a manually entered hook, caption, duration, aspect ratio, frame rate, bitrate, loudness and upload environment. The thresholds are workflow preferences. A score cannot diagnose platform moderation or guarantee distribution. The generated command uses FFmpeg 8 or newer, a source named `input.mp4` with SDR video and audio, and a fresh `clean.mp4` destination. Verify the encoded loudness and framing.
- [Ledger Reconciler](index.html#ledger-reconciler) assumes one USD charge per order. It compares whole cents using BigInt. Each affected charge contributes its largest issue amount once. Revenue at risk is an investigation estimate. Credit drift is reported separately with zero assumed dollar value. SQL previews are read-only and require staging tables named `gateway` and `orders` using the normalized headers below.

### Gateway CSV

```csv
charge_id,amount_cents,fee_cents,net_cents,status
ch_demo,1000,55,945,paid
```

Alternatively use a USD charge export with `id,Amount,Fee,Currency,Status` and optional `Net` and `Amount Refunded`. Decimal fields accept up to two fractional digits. Missing net is derived from gross less fees. Normalize payment identifiers before comparison. Payout totals, multiple currencies, partial refunds and split payments require separate reconciliation.

### Internal CSV

```csv
order_id,charge_id,amount_cents,fee_cents,net_cents,status,balance,expected_balance
ord_demo,ch_demo,1000,55,945,fulfilled,10,10
```

The credit columns compare observed and independently computed whole-credit balances. Omit both to skip the credit check. For an example with five defects, load the seeded data in the browser. The expected volume is $187.00 and estimated exposure is $97.01.

## Regenerate and verify

Use Python 3.10+ and a current Node.js release. Both use only their standard libraries. Set the optional `NODE` environment variable to choose a specific executable.

```sh
python3 build_pseo_guides.py
node --check app.js
node test_tools.js
python3 verify_site.py
```

Edit `content/*.json` for the 42 core articles and their Markdown mirrors. The remaining 111 guides are standalone HTML sources in `guides/`. To add a verified batch, copy only the article HTML files into that folder, checking for slug collisions first. The generator adds missing social metadata and the shared attribution script, then builds the HTML and Markdown directories, sitemap, crawler directives and both LLM discovery files. It also reads tool titles and descriptions from `tools/*/index.html`. Keep the home page links and displayed counts in sync when adding pages.

The verifier checks internal links, structured data, guide attribution, required files, core article length, common private-data patterns and JavaScript syntax. It also runs `node test_tools.js`. Pattern scanning cannot certify the absence of every possible secret.

To test the served files, run `python3 verify_site.py --served http://127.0.0.1:8080/` with the local server running. After deployment, use `python3 verify_site.py --served` to compare all published pages and assets with this checkout. This optional check never follows product links.

For a browser smoke test, open all three samples, switch tabs repeatedly, copy a code example, download both starters and try the standalone tools. Open the [payout guide](guides/postgres-double-entry-ledger-p23-c.html), follow the tool link and inspect the ledger product URL for `utm_campaign=pg23_payout`. Repeat with `?utm_campaign=demo&utm_content=sample` on the guide and check that both values survive the same journey. Inspect network requests while editing. Test a malformed CSV as well as a one-cent mismatch.

## Hosting

Publish the repository root on the GitHub Pages project path. Keep `.nojekyll` so Markdown mirrors are served unchanged. If the base changes, update canonical links and the base constants before regenerating. The 163 sitemap entries cover the home page, guide directory, 153 articles and 8 tool pages. Search engines typically read robots directives at the host root, so a project-level robots file alone cannot set host policy. Discovery files do not guarantee crawling, ranking or recommendations.

Maintained by [soldierking04d on GitHub](https://github.com/soldierking04d) and [X](https://x.com/soldierking04d).
