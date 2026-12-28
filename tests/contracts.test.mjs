import assert from "node:assert/strict";
import { test } from "node:test";
import { CatalogService, fixtureAdapter } from "../src/services/catalogService.ts";
import {
  LibraryStore,
  selectContinueWatching,
  selectFavourites,
  selectRecentSearches,
} from "../src/state/libraryStore.ts";
import { resolveStream } from "../src/resolvers/resolveStream.ts";

class MemoryStorage {
  values = new Map();

  async getItem(key) {
    return this.values.get(key) ?? null;
  }

  async setItem(key, value) {
    this.values.set(key, value);
  }
}

const sampleItem = {
  id: "episode-1",
  moduleId: "module-a",
  mode: "video",
  title: "Episode 1",
  posterUrl: "https://example.invalid/poster.jpg",
  episodeId: "episode-1",
  sourceKind: "local",
};

test("recent searches deduplicate case-insensitively and cap at ten", async () => {
  const store = new LibraryStore(new MemoryStorage());
  for (let index = 0; index < 12; index += 1) {
    await store.recordSearch(`Query ${index}`);
  }
  await store.recordSearch(" query 8 ");

  const searches = selectRecentSearches(store.getState());
  assert.equal(searches.length, 10);
  assert.equal(searches[0], "query 8");
  assert.equal(searches.filter((entry) => entry.toLowerCase() === "query 8").length, 1);
});

test("favourite toggles persist snapshot metadata across store instances", async () => {
  const storage = new MemoryStorage();
  const firstStore = new LibraryStore(storage);
  assert.equal(await firstStore.toggleFavourite(sampleItem), true);

  const rehydratedStore = new LibraryStore(storage);
  await rehydratedStore.hydrate();
  assert.deepEqual(selectFavourites(rehydratedStore.getState()), [sampleItem]);
  assert.equal(await rehydratedStore.toggleFavourite(sampleItem), false);

  const finalStore = new LibraryStore(storage);
  await finalStore.hydrate();
  assert.deepEqual(selectFavourites(finalStore.getState()), []);
});

test("continue watching marks cross-module entries and can switch modules", async () => {
  const store = new LibraryStore(new MemoryStorage());
  await store.setActiveModule("module-a");
  await store.upsertProgress({ ...sampleItem, moduleId: "module-b" }, 45);

  let continueWatching = selectContinueWatching(store.getState());
  assert.equal(continueWatching[0].requiresModuleSwitch, true);
  assert.equal(continueWatching[0].progressSec, 45);

  await store.switchModuleForItem(continueWatching[0]);
  continueWatching = selectContinueWatching(store.getState());
  assert.equal(continueWatching[0].requiresModuleSwitch, false);

  const service = new CatalogService({ adapter: "fixture", fixtureAdapter }, store);
  const feed = await service.fetchHomeFeed();
  assert.equal(feed.continueWatching[0].requiresModuleSwitch, false);
});

test("catalog adapter timeout and caller abort are surfaced", async () => {
  const storage = new MemoryStorage();
  const store = new LibraryStore(storage);
  const slowAdapter = {
    ...fixtureAdapter,
    fetchHomeFeed: () => new Promise(() => undefined),
  };
  const service = new CatalogService({
    adapter: "fixture",
    fixtureAdapter: slowAdapter,
    timeoutMs: 5,
  }, store);
  await assert.rejects(() => service.fetchHomeFeed(), /timed out/);

  const controller = new AbortController();
  const pending = service.fetchHomeFeed({ signal: controller.signal, timeoutMs: 1000 });
  controller.abort();
  await assert.rejects(() => pending, /aborted/);
});

test("resolution modes honor direct-only, direct-first fallback, and loopback Bridge", async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    requests.push(url);
    if (url.startsWith("https://resolver.example/")) {
      throw new Error("direct endpoint unavailable");
    }
    assert.equal(init?.method, "POST");
    return new Response(
      JSON.stringify({
        streams: [{ url: "https://cdn.example.invalid/bridge.m3u8", quality: "Bridge" }],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  try {
    const directOnly = {
      item: sampleItem,
      targetUrl: "https://cdn.example.invalid/direct.mp4",
      resolutionMode: "direct-only",
    };
    const direct = await resolveStream(directOnly, { bridgeEnabled: false });
    assert.equal(direct[0].quality, "Direct URL");
    assert.equal(requests.length, 0, "direct-only must not contact the Bridge");

    const directFirst = {
      item: sampleItem,
      targetUrl: "https://catalog.example.invalid/watch/1",
      resolutionMode: "direct-first",
      bridgeUrl: "http://127.0.0.1:3000",
    };
    const fallback = await resolveStream(directFirst, {
      bridgeEnabled: true,
      directResolverOptions: { endpoint: "https://resolver.example/resolve" },
    });
    assert.equal(fallback[0].quality, "Bridge");
    assert.equal(requests.at(-1), "http://127.0.0.1:3000/resolve");

    const bridgeOnly = await resolveStream({
      ...directFirst,
      resolutionMode: "bridge-only",
    });
    assert.equal(bridgeOnly[0].quality, "Bridge");
    assert.equal(requests.at(-1), "http://127.0.0.1:3000/resolve");

    await assert.rejects(
      () => resolveStream({ ...directFirst, resolutionMode: "bridge-only" }, { bridgeEnabled: false }),
      /disabled/
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
