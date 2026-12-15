import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QuantityField } from "./QuantityField";

function setup(value = 0, max?: number) {
  const onChange = vi.fn();
  render(<QuantityField label="علب" value={value} onChange={onChange} max={max} />);
  return { onChange, input: screen.getByRole("textbox", { name: "علب" }) };
}

describe("QuantityField", () => {
  it("shows zero as empty and other values as is", () => {
    expect(setup(0).input).toHaveValue("");
  });

  it("shows a number", () => {
    expect(setup(250).input).toHaveValue("250");
  });

  it("accepts Arabic digits and drops other characters", () => {
    const { onChange, input } = setup();
    fireEvent.change(input, { target: { value: "١٢a3" } });
    expect(onChange).toHaveBeenLastCalledWith(123);
    fireEvent.change(input, { target: { value: "abc" } });
    expect(onChange).toHaveBeenLastCalledWith(0);
  });

  it("caps at the maximum", () => {
    const { onChange, input } = setup(0, 500);
    fireEvent.change(input, { target: { value: "9999" } });
    expect(onChange).toHaveBeenLastCalledWith(500);
  });
});
