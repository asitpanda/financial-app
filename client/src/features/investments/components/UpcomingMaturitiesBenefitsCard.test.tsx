import dayjs from "dayjs";
import { describe, expect, it, vi } from "vitest";
import { renderWithProviders, screen, userEvent } from "../../../test/test-utils";
import type { Investment } from "../types/investment.types";
import UpcomingMaturitiesBenefitsCard from "./UpcomingMaturitiesBenefitsCard";

const investment = (overrides: Partial<Investment> = {}): Investment => ({
  id: "investment-1",
  name: "Secure Future Policy",
  institutionName: "Acme Life",
  totalInvested: 1000,
  currentValue: 1000,
  status: "active",
  accountingTreatment: "INSURANCE_SAVINGS",
  ...overrides,
});

describe("UpcomingMaturitiesBenefitsCard", () => {
  it("renders upcoming totals and selects an investment", async () => {
    const user = userEvent.setup();
    const onSelectInvestment = vi.fn();
    const benefitDate = dayjs().add(2, "day").toISOString();
    const maturityDate = dayjs().add(3, "day").toISOString();
    const laterDate = dayjs().add(45, "day").toISOString();

    renderWithProviders(
      <UpcomingMaturitiesBenefitsCard
        investments={[
          investment({
            maturityDate,
            benefits: [
              {
                id: 1,
                investmentId: "investment-1",
                benefitType: "BONUS",
                amount: 250,
                benefitDate,
                status: "EXPECTED",
              },
            ],
          }),
          investment({
            id: "investment-2",
            name: "Long Term Deposit",
            maturityDate: laterDate,
            totalInvested: 2000,
            currentValue: 2100,
          }),
        ]}
        formatCurrency={(value) => `$${value}`}
        onSelectInvestment={onSelectInvestment}
      />,
    );

    expect(screen.getByText("2 Events Due")).toBeInTheDocument();
    expect(screen.queryByText("$1250")).not.toBeInTheDocument();
    expect(screen.queryByText("$1000")).not.toBeInTheDocument();
    expect(screen.getAllByText("$250").length).toBeGreaterThan(1);
    expect(screen.getAllByText("Amount not recorded").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Secure Future Policy")).toHaveLength(2);
    expect(screen.getByText("Bonus Distribution")).toBeInTheDocument();

    await user.click(screen.getAllByText("Secure Future Policy")[0]);
    expect(onSelectInvestment).toHaveBeenCalledWith(
      "investment-1",
      "Secure Future Policy (Bonus Distribution)",
    );

    await user.click(screen.getByRole("button", { name: "31-90 Days" }));
    expect(screen.getByText("Long Term Deposit")).toBeInTheDocument();
    expect(screen.getByText("1 Event Due")).toBeInTheDocument();
    expect(screen.queryByText("$2100")).not.toBeInTheDocument();
    expect(screen.getAllByText("Amount not recorded").length).toBeGreaterThan(0);
  });

  it("preserves the annual outlook when the near-term window is empty", async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <UpcomingMaturitiesBenefitsCard
        investments={[investment({ maturityDate: dayjs().add(10, "day").toISOString() })]}
        formatCurrency={(value) => `$${value}`}
      />,
    );

    await user.click(screen.getByRole("button", { name: "91-180 Days" }));

    expect(screen.getByText("No items in 180 Days window")).toBeInTheDocument();
    expect(screen.getByText("No maturities or benefits due in the 91–180 day horizon.")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Annual expected maturity and contractual benefit receipts" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "5Y" })).toHaveAttribute("aria-pressed", "true");
  });

  it("changes annual horizons independently and opens matching year records", async () => {
    const user = userEvent.setup();
    const onSelectInvestment = vi.fn();
    const benefitDate = dayjs().add(7, "year").format("YYYY-MM-DD");
    const farDate = dayjs().add(12, "year").format("YYYY-MM-DD");
    renderWithProviders(
      <UpcomingMaturitiesBenefitsCard investments={[investment({
        benefits: [
          { id: 1, investmentId: "investment-1", benefitType: "MONEY_BACK", amount: 500, benefitDate, status: "EXPECTED" },
          { id: 2, investmentId: "investment-1", benefitType: "MATURITY", amount: 900, benefitDate: farDate, status: "EXPECTED" },
        ],
      })]} formatCurrency={(value) => `$${value}`} onSelectInvestment={onSelectInvestment} />,
    );
    expect(screen.getByText("No known future receipts in this outlook.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "31-90 Days" }));
    await user.click(screen.getByRole("button", { name: "10Y" }));
    expect(screen.getByRole("button", { name: "31-90 Days" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("$500")).toBeInTheDocument();
    expect(screen.queryByText("$1400")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: new RegExp(`^${dayjs(benefitDate).year()}:`) }));
    expect(screen.getByText(`${dayjs(benefitDate).year()} Expected Receipts`)).toBeInTheDocument();
    expect(screen.getByText("Benefits: $500")).toBeInTheDocument();
    expect(screen.getByText(dayjs(benefitDate).format("MMMM YYYY"))).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Secure Future Policy/ }));
    expect(onSelectInvestment).toHaveBeenCalledWith("investment-1", "Secure Future Policy (Money Back)");
    await user.click(screen.getByRole("button", { name: "All known" }));
    expect(screen.getByText("$1400")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: new RegExp(`^${dayjs().year()}:`) }));
    expect(screen.getByText("No expected receipts for this year.")).toBeInTheDocument();
  });
});