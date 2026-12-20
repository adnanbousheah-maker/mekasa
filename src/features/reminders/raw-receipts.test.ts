import { describe, expect, it } from "vitest";
import { rawDiffBody, rawReceiptDiffs } from "./raw-receipts";

describe("raw receipt differences", () => {
  const milk = { name: "حليب سائل", baseUnit: "لتر", sent: 48, received: 36 };
  const cocoa = { name: "كاكاو", baseUnit: "كيلو", sent: 2, received: 2 };
  const notYet = { name: "طحين", baseUnit: "كيلو", sent: 25, received: null };

  it("keeps only lines where what arrived is not what was sent", () => {
    expect(rawReceiptDiffs([milk, cocoa, notYet])).toEqual([milk]);
    expect(rawReceiptDiffs([{ ...cocoa, received: 2.5 }])).toHaveLength(1);
  });

  it("says what was sent and what arrived", () => {
    expect(rawDiffBody("دابوق", [milk])).toBe(
      "فرع دابوق استلم مواد خام بفرق. حليب سائل: طلع 48 لتر ووصل 36 لتر.",
    );
  });
});
