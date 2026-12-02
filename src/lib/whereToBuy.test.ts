import { describe, expect, it } from "vitest";
import { buyInfo } from "./whereToBuy";
import type { TraderOffersFile } from "./traderOffers";

const file: TraderOffersFile = {
  levels: {},
  currency: {},
  cash: [["p", "a", 3, 300, "RUB", "q1", 5], ["s", "a", 1, 10, "USD", null, 0], ["p", "b", 1, 5, "RUB", null, 0]],
  barters: [["sk", "a", 2, 1, [], null, 0], ["sk", "c", 4, 1, [], null, 0], ["p", "c", 1, 1, [], null, 0]],
};

describe("buyInfo", () => {
  it("trie les achats par niveau et ignore les autres objets", () => {
    expect(buyInfo(file, "a").cash.map((o) => [o.trader, o.level, o.task, o.limit])).toEqual([["s", 1, null, 0], ["p", 3, "q1", 5]]);
    expect(buyInfo(file, "a").barter).toEqual([{ trader: "sk", level: 2, task: null }]);
  });
  it("barter seul et objet absent", () => {
    expect(buyInfo(file, "c").cash).toEqual([]);
    expect(buyInfo(file, "c").barter.map((o) => o.level)).toEqual([1, 4]);
    expect(buyInfo(file, "zz")).toEqual({ cash: [], barter: [] });
  });
});
