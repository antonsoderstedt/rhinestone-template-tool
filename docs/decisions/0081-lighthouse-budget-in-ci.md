# ADR 0081: Lighthouse budget in CI (advisory)

**Status:** accepted and built (2026-12-02) · Plan item 3.8

## Decision

A workflow of its own (`.github/workflows/lighthouse.yml`) starts the real build on the real Worker (`scripts/deploy-private.sh --dev`, as the browser tests do), runs Lighthouse 12 on `/rhinestone/` with the Playwright Chromium, and `scripts/lighthouse-check.mjs` compares the report with a budget: accessibility >= 90, best practices >= 90, cumulative layout shift <= 0.1, total blocking time <= 800 ms. The report is kept for 7 days.

- **Separate workflow, `continue-on-error`.** A Lighthouse run is noisier than a unit test; it must never hide or break the result of `validate` and `e2e`. It shows on every pull request as advisory. Remove `continue-on-error` once the numbers have been stable for a few weeks.
- **Budget in a script, not Lighthouse's own budget file,** so the numbers are in one readable place and the check itself is unit-testable by feeding it a report.

## Not verified

The workflow has only run in CI, not on the owner's machine (no Lighthouse or Chromium installed there). The first run decides whether the numbers in the budget are realistic; adjust them from the kept report, and say so in the progress log.
