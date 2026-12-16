# Current verification evidence

- The v9 refactor removes Pi Sych's Plannotator adapter and preserves
  supervisor model status and opt-in completion reassessment. Existing
  feedback files are not changed. The reminder now asks whether the request
  is complete or genuinely blocked within the granted authority.
- `make verify` passed: typecheck, formatting, source budget, 263 tests with
  coverage gates, package dry run, and `git diff --check`. Pi 1.10.0's
  expected no-model warning in isolated integration agents is filtered;
  unrelated stderr remains an error. Biome reported configuration notices.
- `make site` passed. After updating the locked transitive `ws` version,
  a clean `npm ci --ignore-scripts`, a second `make verify`, and
  `npm audit --omit=dev` passed with no reported vulnerabilities.
- The v9 minimum is Pi 1.10.0. With the local coding-agent dependency
  and Pi CLI both at 1.10.0, `make verify` passed (263 tests), as did
  `make site` and `npm audit --omit=dev`. This conservative floor is not
  evidence that every earlier Pi version is incompatible.
- Independent review identified a leftover extension flag and a v8
  migration-guide ambiguity; both were corrected. No live-model test of
  the shortened reminder or live Plannotator integration was performed.
