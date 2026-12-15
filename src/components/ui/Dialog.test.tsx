import { beforeAll, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Dialog } from "./Dialog";

// jsdom ما فيه showModal/close
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
    // المتصفح بيبعت close بعدين (task)، مش جوا close()
    setTimeout(() => this.dispatchEvent(new Event("close")), 0);
  };
});

describe("Dialog", () => {
  it("opens and closes with the open prop without calling onClose", async () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Dialog open onClose={onClose} title="تأكيد">
        <p>محتوى</p>
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog", { name: "تأكيد" }) as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(screen.getByRole("heading", { name: "تأكيد" })).toBeInTheDocument();
    rerender(
      <Dialog open={false} onClose={onClose} title="تأكيد">
        <p>محتوى</p>
      </Dialog>,
    );
    expect(dialog.open).toBe(false);
    await act(() => new Promise((r) => setTimeout(r, 5)));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("calls onClose when the browser closes it (Esc)", () => {
    const onClose = vi.fn();
    render(
      <Dialog open onClose={onClose} title="تأكيد">
        x
      </Dialog>,
    );
    fireEvent(screen.getByRole("dialog"), new Event("close"));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("closes itself when unmounted", () => {
    const close = vi.spyOn(HTMLDialogElement.prototype, "close");
    const { unmount } = render(
      <Dialog open onClose={() => {}} title="تأكيد">
        x
      </Dialog>,
    );
    unmount();
    expect(close).toHaveBeenCalled();
  });
});
