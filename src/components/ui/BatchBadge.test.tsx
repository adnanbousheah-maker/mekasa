import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { BatchBadge } from "./BatchBadge";

describe("BatchBadge", () => {
  it("shows the day number for short-lived products", () => {
    render(<BatchBadge productionDate="2026-12-15" shelfLifeDays={7} />);
    expect(screen.queryByLabelText(/^تاريخ/)).toBeNull();
  });

  it("shows the date for long-lived products", () => {
    render(<BatchBadge productionDate="2026-12-15" shelfLifeDays={30} size="sm" />);
    expect(screen.getByLabelText(/^تاريخ/)).toHaveTextContent("15/12");
  });

  it("marks frozen batches", () => {
    render(<BatchBadge productionDate="2026-12-15" shelfLifeDays={7} frozen />);
    expect(screen.getByLabelText("مفرّز 15/12")).toHaveTextContent("❄");
  });
});
