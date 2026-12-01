import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Pagination } from "./Pagination";

describe("Pagination", () => {
  it("no renderiza nada si total <= 1", () => {
    const { container } = render(
      <Pagination current={1} total={1} onChange={() => {}} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("llama onChange con la página correcta", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Pagination current={2} total={5} onChange={onChange} />);

    await user.click(screen.getByRole("button", { name: /ir a la página 4/i }));
    expect(onChange).toHaveBeenCalledWith(4);

    await user.click(screen.getByRole("button", { name: /página anterior/i }));
    expect(onChange).toHaveBeenCalledWith(1);
  });

  it("deshabilita prev en la página 1 y next en la última", () => {
    const { rerender } = render(
      <Pagination current={1} total={3} onChange={() => {}} />,
    );
    expect(screen.getByRole("button", { name: /página anterior/i })).toBeDisabled();

    rerender(<Pagination current={3} total={3} onChange={() => {}} />);
    expect(screen.getByRole("button", { name: /página siguiente/i })).toBeDisabled();
  });
});