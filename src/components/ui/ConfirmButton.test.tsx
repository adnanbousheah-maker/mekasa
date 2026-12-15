import { beforeAll, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfirmButton } from "./ConfirmButton";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

function setup(action: () => Promise<{ status: string; message?: string }>) {
  render(
    <ConfirmButton label="احذف الطلب" title="متأكد؟" confirmLabel="أيوا، احذفه" action={action}>
      الطلب رح ينحذف
    </ConfirmButton>,
  );
  return screen.getByRole("dialog", { hidden: true }) as HTMLDialogElement;
}

describe("ConfirmButton", () => {
  it("opens the dialog and closes it on success", async () => {
    const action = vi.fn().mockResolvedValue({ status: "ok" });
    const dialog = setup(action);
    expect(dialog.open).toBe(false);
    await userEvent.click(screen.getByRole("button", { name: "احذف الطلب" }));
    expect(dialog.open).toBe(true);
    expect(screen.getByText("الطلب رح ينحذف")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "أيوا، احذفه" }));
    expect(action).toHaveBeenCalledOnce();
    await waitFor(() => expect(dialog.open).toBe(false));
  });

  it("shows the error inside the dialog and keeps it open", async () => {
    const dialog = setup(vi.fn().mockResolvedValue({ status: "error", message: "الطلب طلع" }));
    await userEvent.click(screen.getByRole("button", { name: "احذف الطلب" }));
    await userEvent.click(screen.getByRole("button", { name: "أيوا، احذفه" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("الطلب طلع");
    expect(dialog.open).toBe(true);
  });

  it("goes back without running the action", async () => {
    const action = vi.fn();
    const dialog = setup(action);
    await userEvent.click(screen.getByRole("button", { name: "احذف الطلب" }));
    await userEvent.click(screen.getByRole("button", { name: "رجوع" }));
    expect(dialog.open).toBe(false);
    expect(action).not.toHaveBeenCalled();
  });
});
