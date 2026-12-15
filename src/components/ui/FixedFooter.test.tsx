import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { FixedFooter } from "./FixedFooter";

describe("FixedFooter", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reserves space as tall as the footer and follows its size", () => {
    let callback: () => void = () => {};
    const disconnect = vi.fn();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(cb: () => void) {
          callback = cb;
        }
        observe() {}
        disconnect = disconnect;
      },
    );
    const { container, unmount } = render(
      <FixedFooter>
        <button type="button">أكّد</button>
      </FixedFooter>,
    );
    expect(screen.getByRole("button", { name: "أكّد" })).toBeInTheDocument();
    const spacer = container.firstElementChild as HTMLElement;
    expect(spacer.style.height).toBe("192px");
    const footer = spacer.nextElementSibling as HTMLElement;
    Object.defineProperty(footer, "offsetHeight", { value: 100 });
    act(() => callback());
    expect(spacer.style.height).toBe("116px");
    unmount();
    expect(disconnect).toHaveBeenCalled();
  });
});
