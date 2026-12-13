import { describe, expect, it } from "vitest";
import { renderWithProviders, screen, userEvent, within } from "../../../test/test-utils";
import type { InvestmentWealthGrowthBreakdown } from "../types/investment.types";
import WealthGrowthBreakdownWidget from "./WealthGrowthBreakdownWidget";

const period = (overrides: Partial<InvestmentWealthGrowthBreakdown> = {}): InvestmentWealthGrowthBreakdown => ({
  key: "since-onboarding", label: "Since Onboarding", from: "2026-01-01T23:59:59.999Z", to: "2026-12-13T00:00:00.000Z", currency: "INR",
  openingWealth: 2000000, newlyOnboardedWealth: 0, contributions: 400000, receipts: 100000, currentWealth: 2600000,
  netAdditionalFunding: 300000, periodProfitLoss: 300000, wealthGrowth: 600000, wealthGrowthPercentage: 30,
  fundingPercentage: 50, gainPercentage: 50, estimated: false, historyQuality: "partial", unavailableReasons: [],
  valueSources: { snapshotBackedValue: 2600000, estimatedValue: 0, estimatedCount: 0 }, ...overrides,
});
const formatCurrency = (value: number) => `INR ${value}`;

describe("WealthGrowthBreakdownWidget", () => {
  it("renders the server-provided bridge with signed movements and funding attribution", () => {
    renderWithProviders(<WealthGrowthBreakdownWidget periods={[period()]} formatCurrency={formatCurrency} />);
    const chart = screen.getByRole("img", { name: "Opening-to-current wealth waterfall" });
    expect(chart).toHaveTextContent("Opening Wealth: INR 2000000");
    expect(chart).toHaveTextContent("Additional Contributions: +INR 400000");
    expect(chart).toHaveTextContent("Withdrawals & Receipts: INR -100000");
    expect(chart).toHaveTextContent("Investment P/L: +INR 300000");
    expect(chart).not.toHaveTextContent("Newly Onboarded Wealth");
    expect(screen.getByText("Wealth growth").parentElement).toHaveTextContent("+INR 600000");
    expect(screen.getByText("+30.0%")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "50.0% net funding, 50.0% investment gains" })).toBeInTheDocument();
  });

  it("uses Since Onboarding without a selector and displays newly onboarded wealth separately", () => {
    renderWithProviders(<WealthGrowthBreakdownWidget periods={[period({ key: "2026", label: "FY 2026-27" }), period({
      newlyOnboardedWealth: 500000,
      openingWealth: 1500000, wealthGrowthPercentage: 40,
    })]} formatCurrency={formatCurrency} />);
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.queryByText(/Since Onboarding/)).not.toBeInTheDocument();
    const chart = screen.getByRole("img", { name: "Opening-to-current wealth waterfall" });
    expect(chart).toHaveTextContent("Opening Wealth: INR 1500000");
    expect(chart).toHaveTextContent("Newly Onboarded Wealth: +INR 500000");
    expect(screen.getByText("Wealth growth").parentElement).toHaveTextContent("+INR 600000");
    expect(screen.getByText("+40.0%")).toBeInTheDocument();
  });

  it("shows signed negative performance without a percentage distribution", () => {
    renderWithProviders(<WealthGrowthBreakdownWidget periods={[period({
      currentWealth: 1500000, periodProfitLoss: -800000, wealthGrowth: -500000, wealthGrowthPercentage: -25,
      fundingPercentage: null, gainPercentage: null,
    })]} formatCurrency={formatCurrency} />);
    expect(screen.getByText("Wealth growth").parentElement).toHaveTextContent("INR -500000");
    expect(screen.getByText("-25.0%")).toBeInTheDocument();
    expect(screen.getByText("INR -800000")).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /net funding,.*investment gains/ })).not.toBeInTheDocument();
  });

  it("keeps known amounts visible when endpoint evidence is unavailable", () => {
    renderWithProviders(<WealthGrowthBreakdownWidget periods={[period({
      openingWealth: null, wealthGrowth: null, wealthGrowthPercentage: null, periodProfitLoss: null,
      fundingPercentage: null, gainPercentage: null, unavailableReasons: ["Opening valuation is missing."],
    })]} formatCurrency={formatCurrency} />);
    expect(screen.queryByRole("img", { name: "Opening-to-current wealth waterfall" })).not.toBeInTheDocument();
    expect(screen.getByText("Opening valuation is missing.")).toBeInTheDocument();
    expect(screen.getByText("Additional Contributions").parentElement).toHaveTextContent("+INR 400000");
    expect(screen.getByText("Net additional funding").parentElement).toHaveTextContent("+INR 300000");
  });

  it("keeps valuation and history details in the info tooltip without inventing a zero-opening percentage", async () => {
    const user = userEvent.setup();
    renderWithProviders(<WealthGrowthBreakdownWidget periods={[period({
      openingWealth: 0, currentWealth: 600000, wealthGrowthPercentage: null, estimated: true,
      valueSources: { snapshotBackedValue: 0, estimatedValue: 600000, estimatedCount: 1 },
    })]} formatCurrency={formatCurrency} />);
    expect(screen.getByText("Estimated")).toBeInTheDocument();
    expect(screen.queryByText(/Source of Value/)).not.toBeInTheDocument();
    expect(screen.queryByText(/History: Partial/)).not.toBeInTheDocument();
    expect(screen.getByText("Percentage unavailable")).toBeInTheDocument();
    expect(within(screen.getByText("Estimated investment P/L").parentElement!).getByText("+INR 300000")).toBeInTheDocument();
    await user.hover(screen.getByRole("button", { name: "Wealth Growth Breakdown explanation" }));
    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip).toHaveTextContent("Period: Since Onboarding");
    expect(tooltip).toHaveTextContent("History: Partial");
    expect(tooltip).toHaveTextContent("INR 600000 estimated across 1 closing holdings");
    expect(tooltip).toHaveTextContent("dependent P/L is estimated");
  });

  it("explains missing eligible single-currency history", () => {
    renderWithProviders(<WealthGrowthBreakdownWidget formatCurrency={formatCurrency} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Breakdown unavailable: no eligible single-currency history.");
  });
});