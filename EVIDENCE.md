# Current verification evidence

- The project skill packages an on-demand Node search for authorized Pi
  session history. It searches raw user/assistant text and bounded neighbours,
  not active context; results may be superseded, edited away, or from another
  branch. Date filters apply to matches, not neighbouring context.
- Two independent workers designed black-box tests from the intended behaviour
  without reading the implementation. Read-only LLM reviews found no
  outstanding concrete issues; a release review identified the missing default
  role in guidance, which was corrected. Controlled fixtures and five local sessions
  exercised recall and date boundaries; no existing conversations were added
  to Git.
- `make verify` passed: 292 tests, coverage gates, typecheck, formatting,
  source budget, package dry run, and `git diff --check`; Biome reported two
  existing warnings. `make site` and `npm audit --omit=dev` passed; the audit
  reported no vulnerabilities.
- A packed tarball ran the search on a controlled fixture. In one isolated
  live Pi task, the agent selected the packaged project skill, searched a
  controlled coding conversation, and identified the later correction with
  message citations. This single successful task is not a broad behavioral
  evaluation.
- The v9.0.1 patch returns an unavailable proposal count when SYNC is
  unavailable instead of reporting an unchecked zero; structured consumers
  must handle `pendingPromotions: null`. Pi 1.10.0 is the v9 minimum.
