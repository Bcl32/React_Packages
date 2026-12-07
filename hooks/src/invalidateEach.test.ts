import { describe, expect, it } from "vitest";
import { QueryClient, QueryObserver } from "@tanstack/react-query";

import { invalidateEach, invalidateEachExcept, putRowInCachedLists } from "./_invalidateEach";

function seeded(...keys: string[]) {
  const client = new QueryClient();
  for (const key of keys) client.setQueryData([key], { items: [] });
  const stale = (key: string) => client.getQueryState([key])?.isInvalidated ?? false;
  return { client, stale };
}

describe("invalidateEach", () => {
  it("refreshes every listed url, not a prefix made of all of them", () => {
    const { client, stale } = seeded("expenses/", "bills/", "projects/");
    invalidateEach(client, ["expenses/", "bills/"]);
    expect(stale("expenses/")).toBe(true);
    expect(stale("bills/")).toBe(true);
    expect(stale("projects/")).toBe(false);
  });

  it("a single url behaves exactly as before", () => {
    const { client, stale } = seeded("expenses/", "projects/");
    invalidateEach(client, ["expenses/"]);
    expect(stale("expenses/")).toBe(true);
    expect(stale("projects/")).toBe(false);
  });

  it("an empty list still refreshes everything", () => {
    const { client, stale } = seeded("expenses/", "projects/");
    invalidateEach(client, []);
    expect(stale("expenses/")).toBe(true);
    expect(stale("projects/")).toBe(true);
  });
});

describe("putRowInCachedLists", () => {
  const answer = { id: "b", name: "Bracket v2", weight: 12, mesh: "heavy" };

  it("writes the answer into each list that holds the row, in the held row's own shape", () => {
    const client = new QueryClient();
    client.setQueryData(["parts/"], { items: [{ id: "a", name: "A" }, { id: "b", name: "Bracket", weight: 10, in_sets: 3 }] });
    client.setQueryData(["parts/names"], [{ id: "b", name: "Bracket" }]);
    client.setQueryData(["parts/b"], { id: "b", name: "Bracket" });
    client.setQueryData(["projects/"], { items: [{ id: "p", name: "Shelf" }] });

    const written = putRowInCachedLists(client, ["parts/", "parts/names", "parts/b", "projects/", "never-read/"], answer);

    expect(written).toEqual(["parts/", "parts/names"]);
    // Fields the list computes and the answer lacks are kept; fields only the answer has are not added.
    expect(client.getQueryData(["parts/"])).toEqual({
      items: [{ id: "a", name: "A" }, { id: "b", name: "Bracket v2", weight: 12, in_sets: 3 }],
    });
    expect(client.getQueryData(["parts/names"])).toEqual([{ id: "b", name: "Bracket v2" }]);
    expect(client.getQueryData(["parts/b"])).toEqual({ id: "b", name: "Bracket" });
  });

  it("leaves a server-filtered list to be re-read", () => {
    const client = new QueryClient();
    client.setQueryData(["parts/?status=draft"], { items: [{ id: "b", name: "Bracket" }] });
    expect(putRowInCachedLists(client, ["parts/?status=draft"], answer)).toEqual([]);
    expect(client.getQueryData(["parts/?status=draft"])).toEqual({ items: [{ id: "b", name: "Bracket" }] });
  });

  it("writes nothing for an answer that is not a row", () => {
    const client = new QueryClient();
    client.setQueryData(["parts/"], { items: [{ id: "b", name: "Bracket" }] });
    expect(putRowInCachedLists(client, ["parts/"], { updated: 3 })).toEqual([]);
    expect(putRowInCachedLists(client, ["parts/"], null)).toEqual([]);
  });
});

describe("invalidateEachExcept", () => {
  it("marks the written reads stale and the rest too, and nothing else", () => {
    const { client, stale } = seeded("parts/", "parts/tags", "projects/");
    invalidateEachExcept(client, ["parts/", "parts/tags"], ["parts/"]);
    expect(stale("parts/")).toBe(true);
    expect(stale("parts/tags")).toBe(true);
    expect(stale("projects/")).toBe(false);
  });

  it("does not re-read a mounted read that was written, and does re-read the others", async () => {
    const client = new QueryClient();
    const fetched: string[] = [];
    const observe = (key: string) => {
      const observer = new QueryObserver(client, {
        queryKey: [key],
        queryFn: async () => { fetched.push(key); return { items: [] }; },
        staleTime: Infinity,
      });
      return observer.subscribe(() => {});
    };
    const stop = [observe("parts/"), observe("parts/tags")];
    await client.refetchQueries();
    fetched.length = 0;

    invalidateEachExcept(client, ["parts/", "parts/tags"], ["parts/"]);
    await new Promise((r) => setTimeout(r, 0));

    expect(fetched).toEqual(["parts/tags"]);
    expect(client.getQueryState(["parts/"])?.isInvalidated).toBe(true);
    stop.forEach((off) => off());
  });

  it("with nothing written it is invalidateEach", () => {
    const { client, stale } = seeded("expenses/", "projects/");
    invalidateEachExcept(client, [], []);
    expect(stale("expenses/")).toBe(true);
    expect(stale("projects/")).toBe(true);
  });

  it("an empty list still means everything but what was written", async () => {
    const { client, stale } = seeded("expenses/", "projects/");
    invalidateEachExcept(client, [], ["expenses/"]);
    expect(stale("expenses/")).toBe(true);
    expect(stale("projects/")).toBe(true);
  });
});
