# A small, repeatable R project

A greenhouse team measures seedling height at planting and again a week
later. The planned comparison is mean growth in shaded versus open trays.
Each row below represents one independently assigned tray; its heights are
already tray means in millimetres. All data are invented. A flagged tray
had a measurement problem and is excluded under the planned rule.

Run `Rscript analysis/run.R` from the project root. Save the blocks under
the paths shown, with `car`, `emmeans`, and `parameters` installed.
Preparation writes one checked dataset that a plot or report can reuse. Analysis reads it and saves
the planned estimate. Keep the raw input separate from both outputs.

`data/trays.csv`:

```csv
tray,condition,start_mm,week_mm,usable
1,open,21,31,TRUE
2,open,20,34,TRUE
3,open,22,34,TRUE
4,open,21,36,TRUE
5,shade,20,28,TRUE
6,shade,22,34,TRUE
7,shade,21,32,TRUE
8,shade,19,28,TRUE
9,shade,21,,FALSE
```

`analysis/prepare.R`:

```r
raw <- read.csv("data/trays.csv")
stopifnot(
  all(c("tray", "condition", "start_mm", "week_mm", "usable") %in% names(raw)),
  !anyNA(raw$tray),
  !anyDuplicated(raw$tray),
  is.logical(raw$usable),
  !anyNA(raw$usable)
)

# Show what the quality rule removes in each arm.
print(with(raw, table(condition, usable, useNA = "ifany")))
ds <- subset(raw, usable, select = c(tray, condition, start_mm, week_mm))
stopifnot(
  setequal(ds$condition, c("open", "shade")),
  all(table(ds$condition) >= 2),
  all(is.finite(ds$start_mm)),
  all(is.finite(ds$week_mm))
)
ds$growth_mm <- ds$week_mm - ds$start_mm
write.csv(ds, "results/tray-growth.csv", row.names = FALSE)
```

`analysis/estimate.R`:

```r
library(car)
library(emmeans)
library(parameters)

options(contrasts = c("contr.sum", "contr.poly"))

ds <- read.csv("results/tray-growth.csv")
ds$condition <- factor(ds$condition, levels = c("open", "shade"))

m <- lm(growth_mm ~ condition, data = ds)
print(parameters(m))
print(Anova(m, type = 3))

means <- emmeans(m, ~ condition)
comparison <- pairs(means, reverse = TRUE)  # shade minus open
ci <- summary(comparison, infer = c(TRUE, FALSE))
result <- data.frame(
  contrast = ci$contrast,
  estimate_mm = ci$estimate,
  lower_95_mm = ci$lower.CL,
  upper_95_mm = ci$upper.CL,
  n_trays = nobs(m)
)
write.csv(result, "results/growth-contrast.csv", row.names = FALSE)
```

`analysis/run.R`:

```r
dir.create("results", showWarnings = FALSE)
source("analysis/prepare.R", local = new.env())
source("analysis/estimate.R", local = new.env())
```

The coefficient table summarizes the fit, and the Type III table tests the
condition term. The saved result includes a confidence interval for the
planned directional comparison, which the default pairwise table does not
show.

The runner lists the stages in order. The separate environments let the
analysis depend on the prepared CSV rather than objects left by preparation.
Use the outputs only after a successful run. A report can read the result
CSV instead of refitting the model. Keep exploratory models out of the
planned runner so the same command continues to produce the planned result.
For one question with no intermediate output to reuse, keep the steps in
one file, as in the [short Quarto exercise](examples.md#a-short-quarto-exercise).
