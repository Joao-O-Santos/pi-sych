# A small, repeatable R project

Do seedlings grow more in shaded or open trays? Start with
`data/trays.csv`: one row per independently assigned tray, with `tray`,
`condition` (`open` or `shade`), tray mean heights `start_mm` and
`week_mm`, and a logical `usable` flag from the planned quality check.
Run `Rscript analysis/run.R` from the project root.

`analysis/prepare.R`:

```r
ds <- read.csv("data/trays.csv")
print(with(ds, table(condition, usable)))
ds <- subset(ds, usable)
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
result <- summary(comparison, infer = c(TRUE, FALSE))
write.csv(result, "results/growth-contrast.csv", row.names = FALSE)
```

`analysis/run.R`:

```r
dir.create("results", showWarnings = FALSE)
source("analysis/prepare.R", local = new.env())
source("analysis/estimate.R", local = new.env())
```

A plot can read the prepared data; a report can read the saved contrast
and its interval without refitting the model. For one question with no
reusable intermediate output, keep the steps together, as in the
[short Quarto exercise](examples.md#a-short-quarto-exercise).
