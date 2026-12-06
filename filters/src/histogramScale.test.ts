import { describe, expect, it } from "vitest";

import { axisTicks, binCounts, isSkewed, makeScale, snapValue } from "./histogramScale";

// The arithmetic under the Add filter dialog's large histogram: where a value
// sits on each axis, what a bar counts, and the round number a drag lands on.

const weight = { min: 0.09, max: 1151 };

describe("makeScale", () => {
  it("places values evenly on a linear axis, clamped to the plot", () => {
    const scale = makeScale("linear", { min: 10, max: 30 });
    expect([10, 15, 30, 99, -5].map(scale.toUnit)).toEqual([0, 0.25, 1, 1, 0]);
    expect(scale.fromUnit(0.5)).toBe(20);
  });

  it("gives each power of ten the same width on a log axis", () => {
    const scale = makeScale("log", { min: 0.1, max: 1000 });
    expect(scale.toUnit(1)).toBeCloseTo(0.25, 10);
    expect(scale.toUnit(10)).toBeCloseTo(0.5, 10);
    expect(scale.fromUnit(0.75)).toBeCloseTo(100, 8);
  });

  it("still stretches the low end of a domain that starts at zero", () => {
    const scale = makeScale("log", { min: 0, max: 1000 });
    expect(scale.toUnit(0)).toBe(0);
    expect(scale.toUnit(1000)).toBeCloseTo(1, 10);
    // 1% of the way along the values is a third of the way across the plot.
    expect(scale.toUnit(10)).toBeGreaterThan(0.3);
    expect(scale.fromUnit(scale.toUnit(37))).toBeCloseTo(37, 8);
  });

  it("falls back to linear for a domain with no width", () => {
    const scale = makeScale("log", { min: 3, max: 3 });
    expect(scale.kind).toBe("linear");
    expect(scale.toUnit(3)).toBe(0);
  });
});

describe("binCounts", () => {
  it("counts the values in each slice of the plot, the top value in the last", () => {
    const scale = makeScale("log", { min: 1, max: 1000 });
    expect(binCounts([1, 2, 5, 20, 50, 500, 1000], scale, 3)).toEqual([3, 2, 2]);
  });
});

describe("isSkewed", () => {
  it("is true when half the values sit at the low end of the span", () => {
    expect(isSkewed([1, 2, 3, 4, 5, 6, 400, 1000], { min: 1, max: 1000 })).toBe(true);
    expect(isSkewed([1, 200, 400, 600, 800, 1000], { min: 1, max: 1000 })).toBe(false);
    expect(isSkewed([5], { min: 5, max: 5 })).toBe(false);
  });
});

describe("snapValue", () => {
  const log = makeScale("log", weight);
  const snap = (value: number) => snapValue(value, log, weight, { bins: 32 });

  it("lands on a round number, finer where the axis is finer", () => {
    expect(snap(1.54)).toBe(1.5);
    expect(snap(26.2)).toBe(25);
    expect(snap(417)).toBe(400);
  });

  it("lands on the domain's own end within half a bar of it", () => {
    expect(snap(0.095)).toBe(0.09);
    expect(snap(1100)).toBe(1151);
  });

  it("stays whole on a whole-number column", () => {
    const domain = { min: 58, max: 92100 };
    const scale = makeScale("log", domain);
    const value = snapValue(71.3, scale, domain, { bins: 32, integer: true });
    expect(Number.isInteger(value)).toBe(true);
  });
});

describe("axisTicks", () => {
  it("labels round steps between the two ends of a linear axis", () => {
    expect(axisTicks(makeScale("linear", weight), weight)).toEqual([0.09, 250, 500, 750, 1000, 1151]);
  });

  it("labels powers of ten on a log axis, dropping one that crowds an end", () => {
    // 1000 would sit on top of 1151.
    expect(axisTicks(makeScale("log", weight), weight)).toEqual([0.09, 1, 10, 100, 1151]);
  });

  it("is the one value of a domain with no width", () => {
    expect(axisTicks(makeScale("linear", { min: 4, max: 4 }), { min: 4, max: 4 })).toEqual([4]);
  });
});
