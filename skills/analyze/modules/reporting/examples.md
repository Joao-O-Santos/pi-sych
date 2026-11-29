# Reporting examples

The studies and numbers below are illustrative.

## An association in familiar units

> Mussels with shells 10 mm longer are estimated to be 1.9 g heavier
> on average. The slope per millimetre was *b* = 0.19, *SE* = 0.03,
> *t*(6) = 6.78, *p* < .001.

This is the slope from the [R example](../r-quarto/examples.md). It compares
different mussels; it does not estimate how much one mussel gains as it grows.

## From minutes to hours

Suppose sleep was recorded in minutes and a linear model estimates a
reaction-time slope of −0.08 ms per minute (*SE* = 0.02). Multiply both by
60 to report the slope per hour, or fit the same model with
`sleep_h <- sleep_min / 60` as the predictor scale.

> People who slept an hour longer are estimated to respond 4.8 ms faster
> on average, *b* = −4.8, *SE* = 1.2.

Apply the same conversion to interval endpoints, if reported. The test
of a zero slope is unchanged.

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
