---
name: code
description: Design, implement, test, automate, integrate, maintain, and release software, including CLI and developer tooling.
---

# Code

Accepted behavior and project constraints override generic best practice. If a
local constraint merely differs from generic best practice, do not override it;
change it only when a stronger concern or demonstrated defect justifies the
exception. Understand the real flow before choosing a change. Implement the smallest
complete solution; prefer deletion, direct reuse, standard-library, platform,
and established project mechanisms before new machinery. Diagnose defects at
the demonstrated shared boundary rather than patching one visible symptom.

A new public API, dependency, migration, release, security boundary,
irreversible effect, or other consequential choice not implied by the
task scope still requires owner judgment.

These are strong but defeasible preferences. Security, accessibility, data
integrity, compatibility, cohesive implementation, anticipated user error, and
graceful degradation can justify another choice. Run checks that bear on
the change, report their results, and mention a gap when it affects reliance
on the result. Select the smallest applicable route.

## Task routes

| Task | Route |
| --- | --- |
| design or simplify components | [architecture](modules/architecture/guidance.md) |
| behavior-changing implementation | [testing](modules/testing/guidance.md) |
| history or collaboration | [Git](modules/git/guidance.md) |
| package or release work | [npm](modules/npm/guidance.md) |
| web application implementation | [web](modules/web/guidance.md) |
| small R script or Quarto workflow | [R and Quarto](../analyze/modules/r-quarto/guidance.md) |
