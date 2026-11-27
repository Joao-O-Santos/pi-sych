# A 2 × 3 repeated-measures example

In this invented study, each participant uses either paper or on-screen
instructions (`A`). Each completes three timed attempts under each of three
cue conditions (`B`). The ANOVA uses the mean time for each participant in
each cue condition. A trial-level mixed model is an alternative when the
trial-level variation matters to the analysis.

```r
library(afex)
library(emmeans)

options(contrasts = c("contr.sum", "contr.poly"))
set.seed(19)

n <- 48
id <- factor(seq_len(n))
cues <- c("plain", "marked", "guided")
ds <- expand.grid(trial = 1:3, B = factor(cues, levels = cues), id = id)
ds$A <- factor(rep(c("paper", "screen"), each = n / 2)[as.integer(ds$id)],
               levels = c("paper", "screen"))
participant <- rnorm(n, sd = 5)
participant_cue <- rnorm(n * length(cues), sd = 3)
ds$seconds <- 40 - 4 * (ds$B == "guided") +
  3 * (ds$A == "screen" & ds$B == "plain") +
  participant[ds$id] + participant_cue[interaction(ds$id, ds$B)] +
  rnorm(nrow(ds), sd = 2)

m <- aov_4(seconds ~ A * B + (B | id), data = ds,
           type = 3, fun_aggregate = mean)
m

emm <- list(~ A, pairwise ~ B, pairwise ~ A | B, pairwise ~ B | A) |>
  emmeans(object = m, specs = _)
confint(emm[["pairwise differences of A | B"]])
```

| Specification | What it returns |
| --- | --- |
| `~ A` | Means for the two instruction formats, averaged over cue conditions. |
| `pairwise ~ B` | Means for the three cue conditions, averaged over instruction formats, and the three pairwise differences. |
| `pairwise ~ A \| B` | Means for both instruction formats and their difference at each cue condition. |
| `pairwise ~ B \| A` | Means for the three cue conditions and their pairwise differences within each instruction format. |

Marginal means answer an average-over-conditions question; use the
conditional means and comparisons to show how the pattern changes across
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
among attempts. Choose the random effects from the design and check the fit
before interpreting its tests or intervals.
