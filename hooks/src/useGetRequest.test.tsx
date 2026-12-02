// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useGetRequest } from "./useGetRequest";

/**
 * TanStack builds a query's options as `{...clientDefaults, ...options}`, so a
 * key passed as `undefined` overrides the client's default. These tests mount
 * the real hook under a client with app-style defaults and count fetches.
 */

const URL = "https://api.test/items";

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn(async () =>
    new Response(JSON.stringify([{ id: 1 }]), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
  );
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function makeClient(queries: Record<string, unknown> = { staleTime: 30_000 }) {
  return new QueryClient({ defaultOptions: { queries: { retry: false, ...queries } } });
}

function wrapperFor(client: QueryClient) {
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
}

type Options = Parameters<typeof useGetRequest>[1];

/** Mount the hook, wait for it to settle, unmount it — one "visit" to a page. */
async function visit(client: QueryClient, options?: Options, url = URL) {
  const hook = renderHook(() => useGetRequest(url, options), { wrapper: wrapperFor(client) });
  await waitFor(() => expect(hook.result.current.isFetching).toBe(false));
  const result = hook.result.current;
  hook.unmount();
  return result;
}

describe("useGetRequest staleTime", () => {
  it("omitted: the client's default staleTime holds, so a second mount reads the cache", async () => {
    const client = makeClient({ staleTime: 30_000 });
    const first = await visit(client);
    expect(first.data).toEqual([{ id: 1 }]);
    const second = await visit(client);
    expect(second.data).toEqual([{ id: 1 }]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("explicit 0: always stale, so a second mount refetches", async () => {
    const client = makeClient({ staleTime: 30_000 });
    await visit(client, { staleTime: 0 });
    await visit(client, { staleTime: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("explicit value wins over the client's default", async () => {
    const client = makeClient({ staleTime: 0 });
    await visit(client, { staleTime: 60_000 });
    await visit(client, { staleTime: 60_000 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("omitted under a client with no default: TanStack's 0, always stale", async () => {
    const client = makeClient({});
    await visit(client);
    await visit(client);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("useGetRequest enabled", () => {
  it("enabled: false never fetches", async () => {
    const client = makeClient();
    const hook = renderHook(() => useGetRequest(URL, { enabled: false }), {
      wrapper: wrapperFor(client),
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(hook.result.current.fetchStatus).toBe("idle");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("enabled: true fetches even under a client default of false", async () => {
    const client = makeClient({ enabled: false });
    await visit(client, { enabled: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("omitted: a client-level enabled default is left alone", async () => {
    const client = makeClient({ enabled: false });
    const hook = renderHook(() => useGetRequest(URL), { wrapper: wrapperFor(client) });
    await new Promise((r) => setTimeout(r, 20));
    expect(hook.result.current.fetchStatus).toBe("idle");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("omitted under an ordinary client: fetches", async () => {
    const client = makeClient();
    const result = await visit(client);
    expect(result.isSuccess).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("useGetRequest unchanged options", () => {
  it("queryKey defaults to [url]", async () => {
    const client = makeClient();
    await visit(client);
    expect(client.getQueryData([URL])).toEqual([{ id: 1 }]);
  });

  it("an explicit queryKey is the cache key", async () => {
    const client = makeClient();
    await visit(client, { queryKey: ["items", "custom"] });
    expect(client.getQueryData(["items", "custom"])).toEqual([{ id: 1 }]);
    expect(client.getQueryData([URL])).toBeUndefined();
  });

  it("responseType text returns the body as text", async () => {
    fetchMock.mockImplementationOnce(async () => new Response("plain body", { status: 200 }));
    const client = makeClient();
    const result = await visit(client, { responseType: "text" });
    expect(result.data).toBe("plain body");
  });

  it("timeoutMs: default arms an abort signal, null disables it", async () => {
    const client = makeClient({ staleTime: 0 });
    await visit(client);
    const defaultInit = fetchMock.mock.calls[0][1] as RequestInit;
    expect(defaultInit.signal).toBeInstanceOf(AbortSignal);

    await visit(makeClient(), { timeoutMs: null }, `${URL}?no-timeout`);
    const nullInit = fetchMock.mock.calls[1][1] as RequestInit;
    expect(nullInit.signal).toBeUndefined();
  });

  it("fetches the url it was given", async () => {
    const client = makeClient();
    await visit(client);
    expect(fetchMock.mock.calls[0][0]).toBe(URL);
  });
});
