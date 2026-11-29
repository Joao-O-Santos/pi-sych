# A 2 × 3 repeated-measures example

Start with a prepared `data/attempts.csv` with one row per timed attempt:
`id` identifies the participant, `A` is their assigned instruction format
(two levels), `B` is the cue condition (`plain`, `marked`, or `guided`),
and `seconds` is the outcome. Each participant uses one format and
completes multiple attempts per cue. Check for missing participant–cue
combinations before fitting the ANOVA to participant-by-cue means.

```r
library(afex)
library(dplyr)
library(emmeans)
library(tidyr)

options(contrasts = c("contr.sum", "contr.poly"))

ds <- read.csv("data/attempts.csv")
ds |>
  count(id, B) |>
  complete(id, B = c("plain", "marked", "guided"), fill = list(n = 0)) |>
  filter(n == 0)

m <- aov_4(seconds ~ A * B + (B | id), data = ds,
           type = 3, fun_aggregate = mean)
m

emm <- list(~ A, pairwise ~ B, pairwise ~ A | B, pairwise ~ B | A) |>
  emmeans(object = m, specs = _)
emm
```

| Specification | What it returns |
| --- | --- |
| `~ A` | Means for the two instruction formats, averaged over cue conditions. |
| `pairwise ~ B` | Means for the three cue conditions, averaged over instruction formats, and the three pairwise differences. |
| `pairwise ~ A \| B` | Means for both instruction formats and their difference at each cue condition. |
| `pairwise ~ B \| A` | Means for the three cue conditions and their pairwise differences within each instruction format. |

The means tables include confidence intervals by default. Marginal means
answer an average-over-conditions question; use the conditional means and
comparisons to show how the pattern changes across
conditions. To test whether one simple contrast differs from another,
estimate that difference of contrasts directly. When reporting several
comparisons, define the family and adjustment deliberately; the conditional
output is grouped by condition, which need not match the intended family.

For the trial-level alternative, replace the ANOVA fit with the following,
then use the same `emmeans()` call with the new model:

```r
m <- mixed(seconds ~ A * B + (B | id), data = ds, type = 3, method = "S")
m
```

The model allows participant-specific cue effects and retains variability
among attempts. Choose the random effects from the design. Leave fit
warnings visible and investigate any convergence or singularity warning
before interpreting the model.
