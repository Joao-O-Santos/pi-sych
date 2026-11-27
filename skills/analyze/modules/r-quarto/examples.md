# R and Quarto examples

## One row per specimen

This invented dataset illustrates a simple question: how does mussel mass
vary with shell length? Each row represents a different mussel. We need both
measurements for the slope, so we count missing values in those two columns
before selecting complete cases.

```r
library(parameters)
library(tidyr)

raw <- data.frame(
  length_mm = c(20, 22, 24, 26, 28, 30, 32, 34, 36),
  mass_g = c(2.0, 2.8, 2.5, 3.5, 3.1, 4.1, 4.0, 5.0, NA)
)
colSums(is.na(raw))
ds <- drop_na(raw, length_mm, mass_g)

m_mass <- lm(mass_g ~ length_mm, data = ds)
parameters(m_mass)
```

A plot of these observations would use `ds` if its purpose were to show the
sample used to fit the line. The caption can say that one mussel was excluded
because its mass was missing. If the data held repeated measurements of the
same mussels, we would revisit the model before reporting the slope.

## A short Quarto exercise

With `ggplot2` and `parameters` installed, save the snippet as a `.qmd` file and render it
with Quarto. The question, plot, model, and interpretation stay together.

````markdown
# How does warming time vary with water volume?

Each row below is a separate run with the same heater and starting
temperature. The values are invented. Look for a straight-line trend
before fitting a line.

```{r}
#| label: fig-warming-time
#| fig-cap: "Warming time for each run, with a fitted line."
#| fig-alt: "Warming time increases roughly linearly with water volume."
library(ggplot2)
library(parameters)

ds <- data.frame(
  volume_ml = c(200, 250, 300, 350, 400, 450, 500, 550),
  time_s = c(34, 38, 49, 52, 61, 69, 75, 84)
)

ggplot(ds, aes(volume_ml, time_s)) +
  geom_point() +
  geom_smooth(method = "lm", formula = y ~ x, se = FALSE) +
  labs(x = "Water volume (mL)", y = "Warming time (s)")
```

```{r}
#| label: warming-fit
#| fig-alt: "Residuals above and below zero across the fitted range."
ds$volume_100ml <- ds$volume_ml / 100
m <- lm(time_s ~ volume_100ml, data = ds)
plot(m, which = 1)
parameters(m)
```

Look for curvature or a change in the spread of the residuals. The
slope and its 95% interval are in seconds per additional 100 mL.
````

For a repeatable project with a data-preparation handoff and saved results,
see the [staged script example](project-example.md).

## Check grouping before fitting

In a tank experiment with several fish per tank, `count(ds, tank, treatment)`
shows both the number of fish per tank and which tanks share a treatment.
Consult the protocol to establish how treatments were assigned. A
nested table of row counts can show how many tank sizes occurred while hiding
which tanks or treatments need attention.

## Fix the figure and its caption together

A Quarto figure changes after cleaning. Identify which rows now enter the
figure and model; rerender the affected report and inspect the labels,
caption, and nearby results for stale sample sizes or claims. A successful
render alone will not catch the old number written in the caption.
