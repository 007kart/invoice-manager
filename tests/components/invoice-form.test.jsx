// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

// The form's server action isn't needed to test how it behaves in the browser.
vi.mock("@/server/actions/invoices", () => ({ saveInvoice: vi.fn(async () => ({})) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }) => <a href={href} {...rest}>{children}</a> }));

import { InvoiceForm } from "@/components/invoice-form";

const customers = [{ id: "123e4567-e89b-42d3-a456-426614174000", name: "Acme" }];
const defaults = { customerId: "", issueDate: "2026-03-01", dueDate: "2026-03-16", notes: "", items: [] };

function setup(props = {}) {
  return render(<InvoiceForm customers={customers} currency="INR" defaults={defaults} {...props} />);
}

const total = () => screen.getByTestId("form-total");
const submittedItems = (container) => JSON.parse(container.querySelector('input[name="items"]').value);

describe("InvoiceForm", () => {
  it("starts with one empty line and a zero total", () => {
    setup();
    expect(screen.getAllByLabelText(/^Description, line/)).toHaveLength(1);
    expect(total()).toHaveTextContent("₹0.00");
  });

  it("updates the totals as you type, including tax", async () => {
    const user = userEvent.setup();
    setup();
    await user.type(screen.getByLabelText("Description, line 1"), "Design");
    await user.clear(screen.getByLabelText("Quantity, line 1"));
    await user.type(screen.getByLabelText("Quantity, line 1"), "2");
    await user.type(screen.getByLabelText("Unit price, line 1"), "1,500.50");
    await user.clear(screen.getByLabelText("Tax rate percent, line 1"));
    await user.type(screen.getByLabelText("Tax rate percent, line 1"), "18");
    const totals = within(screen.getByRole("group", { name: "Invoice totals" }));
    expect(totals.getByText("₹3,001.00")).toBeInTheDocument(); // subtotal
    expect(totals.getByText("₹540.18")).toBeInTheDocument(); // tax
    expect(total()).toHaveTextContent("₹3,541.18");
  });

  it("adds a line that copies the previous tax rate, and removes lines", async () => {
    const user = userEvent.setup();
    setup();
    await user.clear(screen.getByLabelText("Tax rate percent, line 1"));
    await user.type(screen.getByLabelText("Tax rate percent, line 1"), "12");
    await user.click(screen.getByRole("button", { name: "Add line" }));
    expect(screen.getByLabelText("Tax rate percent, line 2")).toHaveValue("12");
    expect(screen.getByRole("button", { name: "Remove line 1" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Remove line 1" }));
    expect(screen.getAllByLabelText(/^Description, line/)).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Remove line 1" })).toBeDisabled(); // the last line can't go
  });

  it("treats unfinished input as zero instead of breaking", async () => {
    const user = userEvent.setup();
    setup();
    await user.type(screen.getByLabelText("Unit price, line 1"), "12.");
    await user.clear(screen.getByLabelText("Quantity, line 1"));
    expect(total()).toHaveTextContent("₹0.00");
  });

  it("sends the lines to the server action as JSON", async () => {
    const user = userEvent.setup();
    const { container } = setup();
    await user.type(screen.getByLabelText("Description, line 1"), "Hosting");
    await user.type(screen.getByLabelText("Unit price, line 1"), "950");
    expect(submittedItems(container)).toEqual([{ description: "Hosting", quantity: "1", unitPrice: "950", taxRate: "0" }]);
  });

  it("pre-fills lines when editing a draft", () => {
    setup({
      invoiceId: "inv-1",
      defaults: { ...defaults, customerId: customers[0].id, items: [{ description: "Retainer", quantity: "3", unitPrice: "1000.00", taxRate: "18" }] },
    });
    expect(screen.getByLabelText("Description, line 1")).toHaveValue("Retainer");
    expect(total()).toHaveTextContent("₹3,540.00");
    expect(screen.getByRole("button", { name: "Save draft" })).toBeInTheDocument();
    expect(screen.getByLabelText("Customer")).toHaveValue(customers[0].id);
  });
});
