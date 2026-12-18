# Current verification evidence

- The project skill packages an on-demand Node search for authorized Pi
  session history. It searches raw user/assistant text and bounded neighbours,
  not active context; results may be superseded, edited away, or from another
  branch. Date filters apply to matches, not neighbouring context.
- Two independent workers designed black-box tests from the intended behaviour
  without reading the implementation. A separate read-only LLM review found no
  concrete actionable issues. Controlled fixtures and five local sessions
  exercised recall and date boundaries; no existing conversations were added
  to Git.
- `make verify` passed: 292 tests, coverage gates, typecheck, formatting,
  source budget, package dry run, and `git diff --check`; Biome reported two
  existing warnings. `make site` and `npm audit --omit=dev` passed; the audit
  reported no vulnerabilities.
- A packed tarball ran the search on a controlled fixture. An isolated Pi run
  advertised the packaged project skill's description and path. This checks
  discovery, not whether an agent will choose the skill in a realistic task.
- The v9.0.1 patch returns an unavailable proposal count when SYNC is
  unavailable instead of reporting an unchecked zero; structured consumers
  must handle `pendingPromotions: null`. Pi 1.10.0 is the v9 minimum.
