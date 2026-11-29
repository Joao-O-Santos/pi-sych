# Reporting examples

The studies and numbers below are illustrative.

## An association in familiar units

> The model predicts 0.19 g more mass per additional millimetre of shell
> length, *b* = 0.19, *SE* = 0.03, *t*(6) = 6.78, *p* < .001. That
> corresponds to about 1.9 g more mass for mussels with shells 10 mm longer.

This is the slope from the [R example](../r-quarto/examples.md). It compares
different mussels; it does not estimate how much one mussel gains as it grows.

## Practice time and test scores

> For each additional minute of practice, the model predicts a test score
> 0.08 points higher, *b* = 0.08, *SE* = 0.02. In other words, students who
> practised an hour longer are predicted to score 4.8 points higher.

## An interaction worth explaining

Suppose we randomly assigned tanks to four conditions, crossing two water
temperatures with two light levels. Each tank yielded one mean growth rate,
and the analysis uses tanks as replicates.

> Warming increased growth more in bright light than in dim light. The
> estimated effect of warming was 0.8 mm/week in bright light and 0.2 mm/week
> in dim light. The difference between those effects was 0.6 mm/week,
> 95% CI [0.2, 1.0].

The last estimate answers the interaction question directly. It would still
be the right comparison if the separate warming tests both had *p* < .05.

## A Discussion point that adds something

> Warmer tanks lost more water to evaporation. If this increased salinity
> enough to affect growth, the temperature contrast may partly reflect a
> change in salinity. Replacing evaporated water during the experiment would
> help separate the two effects.

Use this explanation only when evaporation is a plausible feature of the
actual design. It gives the reader a concrete alternative and a way to
investigate it.
