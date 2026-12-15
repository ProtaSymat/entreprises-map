import { describe, expect, it } from "vitest";
import { createStore } from "./cache";

describe("createStore", () => {
  it("garde une valeur jusqu'à expiration", async () => {
    let t = 0;
    const store = createStore<number>("pages", 1000, () => t);
    await store.set("a", 1);
    expect(await store.get("a")).toBe(1);
    t = 999;
    expect(await store.get("a")).toBe(1);
    t = 1000;
    expect(await store.get("a")).toBeUndefined();
  });

  it("se vide", async () => {
    const store = createStore<string>("pages", 1000);
    await store.set("k", "v");
    await store.clear();
    expect(await store.get("k")).toBeUndefined();
  });
});
