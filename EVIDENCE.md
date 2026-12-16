# Current verification evidence

- The v9.0.1 patch returns an unavailable proposal count when SYNC is
  unavailable instead of reporting an unchecked zero. Unit and integration
  tests cover missing and malformed manifests, checked counts, and read
  errors. Structured consumers must handle `pendingPromotions: null`.
- An independent LLM review identified the compatibility consequence of
  this correction and a Git snapshot fallback qualification; both are
  recorded in the changelog and public documentation.
- `make verify` passed: typecheck, formatting, source budget, 265 tests with
  coverage gates, package dry run, and `git diff --check`. Biome reported
  two warnings. `make site` and `npm audit --omit=dev` also passed; the audit
  reported no vulnerabilities.
- Pi 1.10.0 is the v9 minimum. No live-model test of completion
  reassessment was performed. Plannotator is independently maintained;
  its upstream plan-mode README is not modified by this patch.
