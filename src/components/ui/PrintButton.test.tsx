import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PrintButton } from "./PrintButton";

describe("PrintButton", () => {
  afterEach(() => vi.restoreAllMocks());

  it("prints the page", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    render(<PrintButton />);
    await userEvent.click(screen.getByRole("button", { name: "اطبع" }));
    expect(print).toHaveBeenCalledOnce();
  });

  it("takes a custom label", () => {
    render(<PrintButton label="اطبع الكل" />);
    expect(screen.getByRole("button", { name: "اطبع الكل" })).toBeInTheDocument();
  });
});
