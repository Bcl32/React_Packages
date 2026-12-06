// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { RangeHistogram } from "./RangeHistogram";
import type { ModelAttribute, NumberRange } from "./types";

// The large histogram as a control: sweep a range, move an edge, click a bar.
// jsdom lays nothing out, so the plot is given a box 170 px wide; with one bar
// per whole number from 1 to 17 that is 10 px a bar, bar n spanning
// (n - 1) * 10 to n * 10.

beforeAll(() => {
  // jsdom has no PointerEvent, and without one a pointer event carries no
  // position. A MouseEvent has everything the plot reads.
  const view = window as unknown as { PointerEvent?: unknown };
  view.PointerEvent ??= window.MouseEvent;
});

afterEach(cleanup);

const attr = { name: "units", title: "Units", type: "number", integer: true } as ModelAttribute;
const domain = { min: 1, max: 17 };
const units = [1, 1, 1, 2, 2, 3, 3, 3, 3, 5, 7, 7, 9, 12, 17];

let latest: NumberRange;

function Harness({ start = domain, values = units, wide = false }: { start?: NumberRange; values?: number[]; wide?: boolean }) {
  const [value, setValue] = React.useState(start);
  latest = value;
  return (
    <RangeHistogram
      values={values}
      domain={wide ? { min: 0.09, max: 1151 } : domain}
      value={value}
      onChange={setValue}
      attr={wide ? ({ name: "weight", type: "number" } as ModelAttribute) : attr}
      label="Units"
    />
  );
}

function plot(): HTMLElement {
  const el = document.querySelector("[data-range-histogram] .touch-none") as HTMLElement;
  el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 170, height: 144, right: 170, bottom: 144, x: 0, y: 0, toJSON: () => ({}) });
  return el;
}

const press = (el: HTMLElement, x: number) => fireEvent.pointerDown(el, { clientX: x, button: 0, pointerId: 1 });
const move = (el: HTMLElement, x: number) => fireEvent.pointerMove(el, { clientX: x, pointerId: 1 });
const release = (el: HTMLElement, x: number) => fireEvent.pointerUp(el, { clientX: x, pointerId: 1 });
const kept = () =>
  Array.from(document.querySelectorAll('[data-bar][data-kept="true"]')).map((bar) => Number((bar as HTMLElement).dataset.bar) + 1);

describe("RangeHistogram", () => {
  it("draws one bar per whole number, all kept while nothing is chosen", () => {
    render(<Harness />);
    expect(document.querySelectorAll("[data-bar]").length).toBe(17);
    expect(kept().length).toBe(17);
    // A short whole-number column has no use for a log axis.
    expect(screen.queryByRole("group", { name: "Axis scale" })).toBeNull();
  });

  it("selects the bars a drag sweeps across, in either direction", () => {
    render(<Harness />);
    const el = plot();
    press(el, 25);
    move(el, 45);
    move(el, 65);
    release(el, 65);
    expect(latest).toEqual({ min: 3, max: 7 });
    expect(kept()).toEqual([3, 4, 5, 6, 7]);

    press(el, 115);
    move(el, 85);
    release(el, 85);
    expect(latest).toEqual({ min: 9, max: 12 });
  });

  it("moves one edge when the press lands on it", () => {
    render(<Harness start={{ min: 3, max: 7 }} />);
    const el = plot();
    // The end edge is the right side of bar 7, at 70 px.
    press(el, 72);
    move(el, 93); // nearest bar edge: 90 px, the right side of bar 9
    release(el, 93);
    expect(latest).toEqual({ min: 3, max: 9 });

    // The start edge, at 20 px, dragged to the plot's start: no lower limit.
    press(el, 21);
    move(el, 2);
    release(el, 2);
    expect(latest).toEqual({ min: 1, max: 9 });
  });

  it("takes a click as that bar's range, and a second click as clearing it", () => {
    render(<Harness />);
    const el = plot();
    press(el, 45);
    release(el, 45);
    expect(latest).toEqual({ min: 5, max: 5 });
    // On a one-bar range every press is near an edge; unmoved, it is still a click.
    press(el, 45);
    release(el, 45);
    expect(latest).toEqual(domain);
  });

  it("clears with its button", () => {
    render(<Harness start={{ min: 3, max: 7 }} />);
    fireEvent.click(screen.getByRole("button", { name: "Clear range" }));
    expect(latest).toEqual(domain);
    expect(screen.queryByRole("button", { name: "Clear range" })).toBeNull();
  });

  it("steps an edge one bar per arrow key, and to the end with Home and End", () => {
    render(<Harness start={{ min: 3, max: 7 }} />);
    const end = screen.getByRole("slider", { name: "Units range end" });
    fireEvent.keyDown(end, { key: "ArrowRight" });
    expect(latest).toEqual({ min: 3, max: 8 });
    fireEvent.keyDown(end, { key: "End" });
    expect(latest).toEqual({ min: 3, max: 17 });

    const start = screen.getByRole("slider", { name: "Units range start" });
    fireEvent.keyDown(start, { key: "ArrowLeft" });
    expect(latest).toEqual({ min: 2, max: 17 });
    expect(start.getAttribute("aria-valuenow")).toBe("2");
  });

  it("opens a long-tailed column on a log axis, with the choice of a linear one", () => {
    const weights = [0.09, 0.5, 1, 2, 3, 4, 5, 6, 8, 12, 20, 45, 300, 1151];
    render(<Harness wide values={weights} start={{ min: 0.09, max: 1151 }} />);
    expect(screen.getByRole("button", { name: "Log" }).getAttribute("aria-pressed")).toBe("true");
    const el = plot();
    // 30% to 60% of the way across a log axis from 0.09 to 1151.
    press(el, 51);
    move(el, 80);
    move(el, 102);
    release(el, 102);
    expect(latest).toEqual({ min: 1.5, max: 25 });

    fireEvent.click(screen.getByRole("button", { name: "Linear" }));
    expect(screen.getByRole("button", { name: "Linear" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("draws nothing for a column with one value", () => {
    const { container } = render(
      <RangeHistogram values={[4, 4, 4]} domain={{ min: 4, max: 4 }} value={{ min: 4, max: 4 }} onChange={() => {}} label="Units" />,
    );
    expect(container.firstChild).toBeNull();
  });
});
