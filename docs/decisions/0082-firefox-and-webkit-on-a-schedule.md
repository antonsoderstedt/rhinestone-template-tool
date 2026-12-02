# ADR 0082: Firefox and WebKit end-to-end tests on a schedule

**Status:** accepted and built (2026-12-02) · Plan phase 4 (browser coverage in CI)

## Decision

`playwright.config.ts` has three projects: `chromium`, `firefox` and `webkit`. `npm run test:e2e` runs `--project=chromium`, so every pull request is exactly as before. `.github/workflows/cross-browser.yml` runs the whole suite in Firefox and WebKit every Monday at 05:00 UTC and on request (`workflow_dispatch`), as a matrix with `fail-fast: false`, and keeps the report for 7 days.

- **Not on every pull request.** The suite takes about 6 minutes in Chromium; two more browsers would more than double the wait for a change that, almost always, behaves the same in all three.
- **Advisory (`continue-on-error`).** Safari-class WebKit on a Linux runner has no GPU and different font rendering; the first runs will show what is real. `continue-on-error` was removed on 2026-12-03 after two green runs on both browsers; if the weekly run turns flaky it can be put back.
- The 3D (WebGL) tests set the software renderer through `--use-angle=swiftshader`, which is a Chromium flag; Firefox and WebKit get no launch flags and may need their own handling if the Papercraft test fails there.

## Not verified

The workflow has not run yet. Its first scheduled or manual run is the proof; read the report, fix what is a real browser difference, and record the result in the plan.
