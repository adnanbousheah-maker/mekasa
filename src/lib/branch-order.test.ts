import { describe, expect, it } from "vitest";
import { branchRank } from "./branch-order";

describe("branchRank", () => {
  it("puts Sweifieh, Dabouq, Jubeiha in that order and unknown branches last", () => {
    const names = ["الجبيهة", "فرع جديد", "دابوق", "الصويفية"];
    expect([...names].sort((a, b) => branchRank(a) - branchRank(b))).toEqual([
      "الصويفية",
      "دابوق",
      "الجبيهة",
      "فرع جديد",
    ]);
  });
});
