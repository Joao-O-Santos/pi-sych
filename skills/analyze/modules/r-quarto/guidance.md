# R and Quarto

## Start with the data and the question

Read comparable scripts and the project's style guide. Follow their analysis
layout, naming, and package choices. For new work without a house style,
use the defaults below.

Before fitting, find out what one row represents, which rows share a unit,
and where the predictors vary. Inspect the few columns and counts that bear
on the question. Use `head()`, `summary()`, `count()`, or `table()` directly
when they answer it. For example, `count(ds, tank, treatment)` shows both
how many observations came from each tank and whether treatment varied
within tanks. Keep checks that let someone understand or rerun a decision;
use assertions when an unattended run needs to stop on invalid input.

## Default script style

- Load the packages used throughout the script once at the start with
  `library()`. Call functions directly in analysis and teaching code; use
  `pkg::fun()` for collisions or when a deliberate local dependency is clearer.
  Install packages separately from analysis and render paths.
- Use `ds` for the main analysis data, `snake_case` for object names, and
  descriptive names for derived data and models. Prepare columns explicitly,
  then write `lm(mass_g ~ length_mm, data = ds)`, with column names in the
  formula. Preserve external names that belong to an input schema.
- Use the native pipe `|>` for a readable sequence of transformations. Use
  `dplyr` and `tidyr` where they simplify the work (for example,
  `drop_na(ds, mass_g, length_mm)` for complete cases on those two columns).
  Use base R for a simple operation when it reads better. Prefer a few direct
  steps to wrappers, nested selection machinery, or duplicated versions of
  the same workflow. Factor out actual repetition or a useful abstraction.
- For scripts that fit models with categorical predictors, set
  `options(contrasts = c("contr.sum", "contr.poly"))` near the top unless
  the project or analysis calls for other coding.
- Use `lm()` for ordinary linear models and `parameters()` from
  `parameters` for readable coefficient tables with confidence intervals.
  For Type III omnibus tests of an ordinary linear model, use
  `Anova(m, type = 3)` from `car`. For repeated measures, use `aov_4()`
  from `afex` for repeated-measures ANOVA or `mixed()` from `afex` when
  the question and design call for a mixed model.
- Use `emmeans` for marginal or conditional means and contrasts. A list
  of formulas can return means, pairwise differences, and simple
  contrasts from one model; report the comparisons that answer the
  question. Use `ggplot2` for plots.
- Use comments to explain analytical choices, units, or pitfalls. In
  teaching, explain the question and what to notice before moving on; put
  optional machinery after the runnable main path.

## Keep analysis and report aligned

Trace the reported comparison to the data preparation, model, contrast and
output that produce it. Use the same sample when comparing nested models.
Keep planned and exploratory work identifiable. Update captions, tables,
figures, and prose from the same analysis; check signs, scales, units,
denominators, and uncertainty against the output.

Run the relevant project checks and render the affected Quarto target. Inspect
the finished output as well as the source. If execution is blocked, preserve
verified results and say which result or render remains unverified.

## Size the workflow to the work

For one teaching question or a small one-off analysis, keep the runnable flow
together: load the data, show the comparison, fit the model, and inspect what
affects interpretation. Quarto can put the question and interpretation around
that code. Split a real project at a useful handoff: for example, prepare one
checked dataset for reuse, then fit the planned model in a separate script. Use
a short explicit runner if the same stages are routinely rerun together.
Document where to run it, what input it expects, and what it writes. Keep
setup and any restricted-data preparation out of the ordinary analysis run.

See the [short examples](examples.md), the
[staged project example](project-example.md), the
[2 × 3 repeated-measures example](factorial-example.md), and the
[reporting route](../reporting/guidance.md).
