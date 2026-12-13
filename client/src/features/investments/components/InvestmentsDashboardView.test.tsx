import { useState } from "react";
import { within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithProviders, screen, userEvent } from "../../../test/test-utils";
import InvestmentsDashboardView from "./InvestmentsDashboardView";
import type { InvestmentCapitalDeploymentPoint } from "../investments.selectors";

const createDashboardProps = (onCreateInvestment = vi.fn()) => ({
  investments: [],
  pagination: { page: 1, limit: 20, total: 0, totalPages: 0, hasNextPage: false },
  onPageChange: vi.fn(),
  portfolioGrowthData: [],
  timeSeriesData: [],
  isDrillMode: false,
  onDrillYear: vi.fn(),
  onResetDrill: vi.fn(),
  dashboardKpis: {} as never,
  lifetimePerformance: [],
  contributionSchedule: {
    month: "2026-12",
    scheduled: 0,
    paid: 0,
    balance: 0,
    overpaid: 0,
    quality: "complete" as const,
    arrears: 0,
    overdue: 0,
    upcoming: 0,
    cashNeeded: 0,
    nextMonth: "2027-01",
    nextMonthCashNeeded: 0,
  },
  categoryBreakdown: [],
  categoryPerformanceRows: [],
  categorySubBreakdown: [],
  categoryPerformanceSubRows: [],
  holdingRows: [],
  upcomingContributions: [],
  columns: [],
  search: "",
  onSearchChange: vi.fn(),
  statusFilter: "all",
  onStatusFilterChange: vi.fn(),
  categoryFilter: "all",
  onCategoryFilterChange: vi.fn(),
  categoryOptions: [],
  onResetFilters: vi.fn(),
  onCreateInvestment,
  onRecordContribution: vi.fn(),
  onFocusedAssetIdsChange: vi.fn(),
  formatCurrency: (value: number) => String(value),
});

const createPopulatedDashboardProps = () => ({
  ...createDashboardProps(),
  dashboardKpis: {
    totalInvestments: 1,
    totalContributions: 0,
    totalInvested: 0,
    totalCurrentValue: 0,
    totalReturn: 0,
    returnPercentage: 0,
    totalCurrentValueFromInsuranceSavings: 0,
    upcomingMaturity: 0,
    upcomingMaturityFromInsuranceSavings: 0,
    insuranceCover: 0,
    insuranceCoverProtection: 0,
    insuranceCoverSavings: 0,
    insuranceSavingsContribution: 0,
    protectionExpenseTotal: 0,
  } as never,
  lifetimePerformance: [{
    currency: "INR",
    scope: "recorded_history" as const,
    historyQuality: "partial" as const,
    investmentCount: 1,
    closedInvestmentCount: 0,
    totalContributed: 1000,
    totalReceived: 0,
    currentValue: 1200,
    profitLoss: 200,
    returnPercentage: 20,
    unresolvedInvestmentIds: [],
  }],
});

describe("InvestmentsDashboardView", () => {
  it("opens monthly capital additions with holding details and the matching total, and closes without losing the chart", async () => {
    const user = userEvent.setup();
    const props = createPopulatedDashboardProps();
    renderWithProviders(
      <InvestmentsDashboardView
        {...props}
        investments={[{ id: 1, name: "Index Fund" } as never]}
        isDrillMode
        timeSeriesData={[{
          label: "Dec 2026",
          invested: 150,
          capitalAdditions: [
            { eventId: 1, investmentId: "1", investmentName: "Index Fund", eventDate: "2026-12-01T00:00:00.000Z", type: "CONTRIBUTION", amount: 100 },
            { eventId: 2, investmentId: "2", investmentName: "Savings Policy", eventDate: "2026-12-02T00:00:00.000Z", type: "PREMIUM", amount: 50 },
          ],
        }]}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Dec 2026: 150 gross capital added; view capital additions/ }));
    const list = screen.getByRole("list", { name: "Capital additions for Dec 2026" });
    expect(within(list).getByText("Index Fund")).toBeInTheDocument();
    expect(within(list).getByText("Savings Policy")).toBeInTheDocument();
    expect(within(list).getByText(/Contribution/)).toBeInTheDocument();
    expect(within(list).getByText(/Premium/)).toBeInTheDocument();
    expect(within(list).getByText("100")).toBeInTheDocument();
    expect(within(list).getByText("50")).toBeInTheDocument();
    expect(screen.getByText("Total capital added").parentElement).toHaveTextContent("150");
    expect(props.onDrillYear).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Close drawer" }));
    expect(await screen.findByRole("group", { name: "Monthly gross capital deployment chart" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Back to years" }));
    expect(props.onResetDrill).toHaveBeenCalledOnce();
  });

  it.each([
    { capitalAdditions: [] as NonNullable<InvestmentCapitalDeploymentPoint["capitalAdditions"]>, message: "No recorded capital additions for this month." },
    { capitalAdditions: undefined, message: "Capital addition details are unavailable for this period." },
  ])("distinguishes empty capital additions from unavailable details: $message", async ({ capitalAdditions, message }) => {
    const user = userEvent.setup();
    renderWithProviders(
      <InvestmentsDashboardView
        {...createPopulatedDashboardProps()}
        investments={[{ id: 1, name: "Index Fund" } as never]}
        isDrillMode
        timeSeriesData={[{ label: "Dec 2026", invested: 0, capitalAdditions }]}
      />,
    );

    const bar = screen.getByRole("button", { name: /Dec 2026: 0 gross capital added; view capital additions/ });
    bar.focus();
    await user.keyboard("{Enter}");
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.getByText("Total capital added").parentElement).toHaveTextContent("0");
  });

  it("keeps annual capital bars drilling into months rather than opening additions", async () => {
    const user = userEvent.setup();
    const props = createPopulatedDashboardProps();
    renderWithProviders(
      <InvestmentsDashboardView
        {...props}
        investments={[{ id: 1, name: "Index Fund" } as never]}
        timeSeriesData={[{ label: "FY 2026-27", invested: 100 }]}
      />,
    );

    await user.click(screen.getByRole("button", { name: /FY 2026-27: 100 gross capital added; view months/ }));
    expect(props.onDrillYear).toHaveBeenCalledWith("FY 2026-27");
    expect(screen.queryByText("Capital Added")).not.toBeInTheDocument();
  });

  it.each([
    { state: { analyticsLoading: true }, message: "Loading capital additions..." },
    { state: { analyticsError: "Capital history could not be refreshed" }, message: "Capital history could not be refreshed" },
  ])("hides stale capital details during a failed or pending refresh: $message", async ({ state, message }) => {
    const user = userEvent.setup();
    const props = {
      ...createPopulatedDashboardProps(),
      investments: [{ id: 1, name: "Index Fund" } as never],
      isDrillMode: true,
      timeSeriesData: [{
        label: "Dec 2026",
        invested: 100,
        capitalAdditions: [{ eventId: 1, investmentId: "1", investmentName: "Recorded Holding", eventDate: "2026-12-01T00:00:00.000Z", type: "CONTRIBUTION" as const, amount: 100 }],
      }],
    };
    const { rerender } = renderWithProviders(<InvestmentsDashboardView {...props} />);

    await user.click(screen.getByRole("button", { name: /Dec 2026: 100 gross capital added; view capital additions/ }));
    expect(screen.getByText("Recorded Holding")).toBeInTheDocument();
    rerender(<InvestmentsDashboardView {...props} {...state} />);
    expect(screen.getAllByText(message).length).toBeGreaterThan(0);
    expect(screen.queryByText("Recorded Holding")).not.toBeInTheDocument();
    expect(screen.getByText("Total capital added").parentElement).toHaveTextContent("Unavailable");
  });

  it("shows the empty dashboard state and starts investment setup", async () => {
    const user = userEvent.setup();
    const onCreateInvestment = vi.fn();

    renderWithProviders(
      <InvestmentsDashboardView {...createDashboardProps(onCreateInvestment)} />,
    );

    expect(screen.getByText("No investments added yet")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add Investment" }));
    expect(onCreateInvestment).toHaveBeenCalledTimes(1);
  });

  it("shows analytics errors instead of stale portfolio widgets", () => {
    renderWithProviders(
      <InvestmentsDashboardView
        {...createDashboardProps()}
        investments={[{ id: "investment-1", name: "Index Fund" } as never]}
        analyticsError="Portfolio analytics are unavailable"
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Portfolio analytics are unavailable");
    expect(screen.queryByText("Portfolio Value")).not.toBeInTheDocument();
  });

  it("shows the analytics loading state", () => {
    renderWithProviders(
      <InvestmentsDashboardView
        {...createDashboardProps()}
        investments={[{ id: "investment-1", name: "Index Fund" } as never]}
        analyticsLoading
      />,
    );

    expect(screen.getByText("Loading portfolio analytics...")).toBeInTheDocument();
    expect(screen.queryByText("Portfolio Value")).not.toBeInTheDocument();
  });

  it.each([
    { ids: [1], message: "1 holding has unknown lifetime performance" },
    { ids: [1, 2], message: "2 holdings have unknown lifetime performance" },
  ])("explains unavailable overall performance in its info tooltip: $message", async ({ ids, message }) => {
    const user = userEvent.setup();
    const props = createPopulatedDashboardProps();
    renderWithProviders(
      <InvestmentsDashboardView
        {...props}
        investments={[{ id: "investment-1", name: "Index Fund" } as never]}
        lifetimePerformance={[{
          ...props.lifetimePerformance[0],
          profitLoss: null,
          returnPercentage: null,
          unresolvedInvestmentIds: ids,
        }]}
      />,
    );

    expect(screen.getAllByText("Unavailable").length).toBeGreaterThan(0);
    expect(screen.queryByText(message, { exact: false })).not.toBeInTheDocument();
    await user.hover(screen.getByRole("button", { name: "Overall P/L explanation" }));
    expect(await screen.findByRole("tooltip")).toHaveTextContent(message);
  });

  it("shows the simple return percentage while keeping history and calculation details in the KPI info tooltip", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <InvestmentsDashboardView
        {...createPopulatedDashboardProps()}
        investments={[{ id: "investment-1", name: "Index Fund" } as never]}
      />,
    );

    expect(screen.queryByText(/Recorded history is partial/)).not.toBeInTheDocument();
    expect(screen.getByText("(+20.0%)")).toBeInTheDocument();
    await user.hover(screen.getByRole("button", { name: "Overall P/L explanation" }));
    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip).toHaveTextContent("Recorded history is partial");
    expect(tooltip).toHaveTextContent("Simple return: +20.0%");
    expect(tooltip).toHaveTextContent("not annualized");
  });

  it.each([
    { profitLoss: 200, returnPercentage: 20, percentageLabel: "(+20.0%)" },
    { profitLoss: -200, returnPercentage: -20, percentageLabel: "(-20.0%)" },
    { profitLoss: 0, returnPercentage: 0, percentageLabel: "(+0.0%)" },
    { profitLoss: 200, returnPercentage: null, percentageLabel: null },
  ])("displays the recorded P/L and its available simple return: $percentageLabel", ({ profitLoss, returnPercentage, percentageLabel }) => {
    const props = createPopulatedDashboardProps();
    renderWithProviders(<InvestmentsDashboardView
      {...props}
      lifetimePerformance={[{ ...props.lifetimePerformance[0], profitLoss, returnPercentage }]}
    />);
    const card = screen.getByText("Overall P/L").closest(".MuiPaper-root")!;
    expect(card).toHaveTextContent(`${profitLoss >= 0 ? "+" : ""}${profitLoss}`);
    if (percentageLabel) expect(within(card).getByText(percentageLabel)).toBeInTheDocument();
    else expect(within(card).queryByText(/\(.*%\)/)).not.toBeInTheDocument();
  });

  it("passes the wealth bridge into the bottom-row widget while keeping lifetime KPIs separate", async () => {
    const user = userEvent.setup();
    const props = createPopulatedDashboardProps();
    renderWithProviders(<InvestmentsDashboardView
      {...props}
      investments={[{ id: 1, name: "Savings policy" } as never]}
      lifetimePerformance={[{ ...props.lifetimePerformance[0], totalContributed: 180, totalReceived: 10, currentValue: 170, profitLoss: 0, returnPercentage: 0, unresolvedInvestmentIds: [] }]}
      wealthGrowthBreakdown={[{
        key: "since-onboarding", label: "Since Onboarding", from: "2026-01-01", to: "2026-12-13", currency: "INR",
        openingWealth: 100, newlyOnboardedWealth: 0, contributions: 80, receipts: 10, currentWealth: 170,
        netAdditionalFunding: 70, periodProfitLoss: 0, wealthGrowth: 70, wealthGrowthPercentage: 70,
        fundingPercentage: 100, gainPercentage: 0, estimated: true, historyQuality: "partial", unavailableReasons: [],
        valueSources: { snapshotBackedValue: 0, estimatedValue: 170, estimatedCount: 1 },
      }]}
    />);

    expect(screen.getByText("Portfolio Value")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Opening-to-current wealth waterfall" })).toHaveTextContent("Current Wealth: 170");
    expect(screen.getByText("Wealth growth").parentElement).toHaveTextContent("+70");
    expect(screen.getByText("+70.0%")).toBeInTheDocument();
    expect(screen.getByText("Net additional funding").parentElement).toHaveTextContent("+70");
    await user.hover(screen.getByRole("button", { name: "Portfolio Value explanation" }));
    expect(await screen.findByRole("tooltip")).toHaveTextContent("not market or guaranteed surrender values");
  });

  it("renders the reorganized portfolio widgets without retired cards", () => {
    renderWithProviders(
      <InvestmentsDashboardView
        {...createPopulatedDashboardProps()}
        investments={[{ id: "investment-1", name: "Index Fund" } as never]}
      />,
    );

    expect(screen.getByText("Portfolio Value")).toBeInTheDocument();
    expect(screen.getByText("Total Invested")).toBeInTheDocument();
    expect(screen.getByText("Total Received")).toBeInTheDocument();
    expect(screen.getByText("Overall P/L")).toBeInTheDocument();
    expect(screen.getByText("Investment Assets")).toBeInTheDocument();
    expect(screen.getByText("Asset Type Performance")).toBeInTheDocument();
    expect(screen.getByText("Capital Deployment")).toBeInTheDocument();
    expect(screen.getByText("Wealth Growth Breakdown")).toBeInTheDocument();
    expect(screen.getByText(/Breakdown unavailable: no eligible single-currency history/)).toBeInTheDocument();
    expect(screen.getByText("Maturity & Benefit Outlook")).toBeInTheDocument();
    for (const title of [
      "Portfolio Growth",
      "Upcoming Contributions & Premiums",
      "Investment Assets",
      "Asset Type Performance",
      "Insurance Position",
      "Capital Deployment",
      "Wealth Growth Breakdown",
      "Maturity & Benefit Outlook",
    ]) {
      expect(screen.getByText(title).closest(".MuiPaper-root")).toHaveStyle({ height: "480px" });
    }
    expect(screen.getByText("Portfolio Value").closest(".MuiPaper-root")).not.toHaveStyle({ height: "480px" });
    expect(screen.queryByText("Source of Value")).not.toBeInTheDocument();
    expect(screen.queryByText("Allocation Mix")).not.toBeInTheDocument();
    expect(screen.queryByText("Top Holdings by Current Value")).not.toBeInTheDocument();
    expect(screen.queryByText("Recently Added")).not.toBeInTheDocument();
  });

  it.each([
    {
      label: "loading",
      state: { benefitsLoading: true },
      message: "Loading upcoming benefits...",
    },
    {
      label: "error",
      state: { benefitsError: true },
      message: "Failed to load upcoming benefits.",
    },
  ])(
    "shows the upcoming benefits $label state without hiding portfolio widgets",
    ({ state, message }) => {
      renderWithProviders(
        <InvestmentsDashboardView
          {...createPopulatedDashboardProps()}
          investments={[{ id: "investment-1", name: "Index Fund" } as never]}
          {...state}
        />,
      );

      expect(screen.getByText(message)).toBeInTheDocument();
      expect(screen.getByText("Maturity & Benefit Outlook").closest(".MuiPaper-root")).toHaveStyle({ height: "480px" });
      expect(screen.getByText("Portfolio Value")).toBeInTheDocument();
    },
  );

  it("opens itemized next-month and current payments directly from their cash-needed amounts", async () => {
    const user = userEvent.setup();
    const props = createPopulatedDashboardProps();
    renderWithProviders(
      <InvestmentsDashboardView
        {...props}
        investments={[{ id: 1, name: "Monthly Fund", status: "active" } as never]}
        contributionSchedule={{
          ...props.contributionSchedule,
          scheduled: 550,
          paid: 150,
          balance: 400,
          cashNeeded: 400,
          nextMonthCashNeeded: 200,
          pendingPayments: [{ investmentId: 1, planId: 7, dueDate: "2026-12-15", amount: 100 }],
          currentPayments: [
            { investmentId: 1, planId: 7, dueDate: "2026-12-01", amount: 50, paidAmount: 50, remainingAmount: 0 },
            { investmentId: 1, planId: 7, dueDate: "2026-12-08", amount: 400, paidAmount: 100, remainingAmount: 300 },
            { investmentId: 1, planId: 7, dueDate: "2026-12-15", amount: 100, paidAmount: 0, remainingAmount: 100 },
          ],
          nextMonthPayments: [
            { investmentId: 1, planId: 7, dueDate: "2027-01-15", amount: 75 },
            { investmentId: 1, planId: 7, dueDate: "2027-01-22", amount: 125 },
          ],
        }}
      />,
    );

    await user.click(screen.getByRole("button", { name: /View next month contributions and premiums/ }));
    const nextMonthList = screen.getByRole("list", { name: "Payments for Jan 2027" });
    expect(within(nextMonthList).getAllByRole("listitem")).toHaveLength(2);
    expect(within(nextMonthList).getAllByText("Monthly Fund")).toHaveLength(2);
    expect(within(nextMonthList).getByText("75")).toBeInTheDocument();
    expect(within(nextMonthList).getByText("125")).toBeInTheDocument();
    expect(within(nextMonthList).queryByText("100")).not.toBeInTheDocument();
    expect(screen.getByText("Scheduled Payments")).toBeInTheDocument();
    expect(screen.queryByText(/This month remaining:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Total cash needed:/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Close drawer" }));
    await user.click(await screen.findByRole("button", { name: /View payments for December 2026/ }));
    const currentMonthList = screen.getByRole("list", { name: "Payments for December 2026" });
    const currentMonthRows = within(currentMonthList).getAllByRole("listitem");
    expect(currentMonthRows).toHaveLength(3);
    expect(within(currentMonthRows[0]).getByText("Part-paid")).toBeInTheDocument();
    expect(within(currentMonthRows[1]).getByText("Pending")).toBeInTheDocument();
    expect(within(currentMonthRows[2]).getByText("Paid")).toBeInTheDocument();
    expect(within(currentMonthList).getByText("100")).toBeInTheDocument();
    expect(within(currentMonthList).getByText("Paid")).toBeInTheDocument();
    expect(within(currentMonthList).getByText("Part-paid")).toBeInTheDocument();
    expect(within(currentMonthList).getByText("Pending")).toBeInTheDocument();
    expect(within(currentMonthList).getByText("Paid: 100 · Remaining: 300")).toBeInTheDocument();
  });

  it("keeps paid history accessible when current cash needed is zero", async () => {
    const user = userEvent.setup();
    const props = createPopulatedDashboardProps();
    renderWithProviders(
      <InvestmentsDashboardView
        {...props}
        investments={[{ id: 1, name: "Monthly Fund", status: "active" } as never]}
        contributionSchedule={{
          ...props.contributionSchedule,
          scheduled: 250,
          paid: 250,
          pendingPayments: [],
          currentPayments: [
            { investmentId: 1, planId: 7, dueDate: "2026-12-01", amount: 250, paidAmount: 250, remainingAmount: 0 },
          ],
        }}
      />,
    );

    const currentMonthButton = screen.getByRole("button", { name: /View payments for December 2026/ });
    expect(currentMonthButton).toBeEnabled();
    expect(currentMonthButton).toHaveTextContent("0");
    await user.click(currentMonthButton);
    expect(screen.getByText("All scheduled payments are paid.")).toBeInTheDocument();
    const payments = screen.getByRole("list", { name: "Payments for December 2026" });
    expect(within(payments).getByText("Monthly Fund")).toBeInTheDocument();
    expect(within(payments).getByText("Paid")).toBeInTheDocument();
    expect(within(payments).getByText("Paid: 250 · Remaining: 0")).toBeInTheDocument();
  });

  it("shows an empty next-month list when no unpaid payments remain", async () => {
    const user = userEvent.setup();
    const props = createPopulatedDashboardProps();
    renderWithProviders(
      <InvestmentsDashboardView
        {...props}
        investments={[{ id: 1, name: "Monthly Fund", status: "active" } as never]}
        contributionSchedule={{ ...props.contributionSchedule, nextMonthPayments: [] }}
      />,
    );

    await user.click(screen.getByRole("button", { name: /View next month contributions and premiums/ }));
    expect(screen.getByText("No unpaid contributions or premiums for Jan 2027.")).toBeInTheDocument();
  });

  it.each([1, 2])("routes an upcoming contribution with %i pending payments and shows a count only when grouped", async (pendingPaymentCount) => {
    const user = userEvent.setup();
    const onRecordContribution = vi.fn();
    const onFocusedAssetIdsChange = vi.fn();
    const scrollIntoViewDescriptor = Object.getOwnPropertyDescriptor(
      Element.prototype,
      "scrollIntoView",
    );
    const scrollIntoView = vi.fn();
    Object.defineProperty(Element.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoView,
    });
    const plan = {
      id: "plan-1",
      status: "active",
      amount: 250,
      cadenceUnit: "month",
      cadenceInterval: 1,
      nextDueDate: "2026-11-10",
    };
    const investment = {
      id: "investment-1",
      name: "Index Fund",
      status: "active",
      totalInvested: 1000,
      currentValue: 1200,
      startDate: "2025-01-01",
      createdAt: "2026-01-01",
      institution: "Example Brokerage",
      assetType: "ETF",
      assetCategory: "EQUITY",
      currency: "INR",
      activeContributionPlan: plan,
    };
    const contribution = {
      ...investment,
      dueDaysUntil: 0,
      dueLabel: "Due today",
      dueTone: "error",
      treatmentLabel: "Investment",
      treatmentBadgeTone: "primary",
    };

    const DashboardWithFocusState = () => {
      const [focusedAssetIds, setFocusedAssetIds] = useState<
        Array<string | number> | null
      >(null);

      return (
        <InvestmentsDashboardView
          {...createDashboardProps()}
          investments={[investment as never]}
          pagination={{ page: 1, limit: 20, total: 1, totalPages: 1, hasNextPage: false }}
          dashboardKpis={{
            totalInvestments: 1,
            totalContributions: 1000,
            totalInvested: 1000,
            totalCurrentValue: 1200,
            totalReturn: 200,
            returnPercentage: 20,
            totalCurrentValueFromInsuranceSavings: 0,
            upcomingMaturity: 0,
            upcomingMaturityFromInsuranceSavings: 0,
            insuranceCover: 0,
            insuranceCoverProtection: 0,
            insuranceCoverSavings: 0,
            insuranceSavingsContribution: 0,
            protectionExpenseTotal: 0,
          }}
          lifetimePerformance={createPopulatedDashboardProps().lifetimePerformance}
          contributionSchedule={{
            month: "2026-12",
            scheduled: 500,
            paid: 200,
            balance: 300,
            overpaid: 0,
            quality: "complete",
            arrears: 100,
            overdue: 100,
            upcoming: 200,
            cashNeeded: 400,
            nextMonth: "2027-01",
            nextMonthCashNeeded: 750,
            pendingPayments: pendingPaymentCount === 1 ? [
              { investmentId: investment.id, planId: plan.id, dueDate: '2026-12-10', amount: 400 },
            ] : [
              { investmentId: investment.id, planId: plan.id, dueDate: '2026-11-10', amount: 100 },
              { investmentId: investment.id, planId: plan.id, dueDate: '2026-12-10', amount: 300 },
            ],
          }}
          upcomingContributions={[contribution as never]}
          onRecordContribution={onRecordContribution}
          focusedAssetIds={focusedAssetIds}
          onFocusedAssetIdsChange={(ids) => {
            onFocusedAssetIdsChange(ids);
            setFocusedAssetIds(ids);
          }}
          columns={[{ field: "name", headerName: "Investment" }]}
        />
      );
    };

    renderWithProviders(<DashboardWithFocusState />);

    expect(
      screen.getByRole("img", {
        name: "Payments for December 2026: 600 scheduled including arrears, 200 paid, 200 overdue, 200 upcoming",
      }),
    ).toBeInTheDocument();
    const progressBar = screen.getByRole("img", {
      name: "Payments for December 2026: 600 scheduled including arrears, 200 paid, 200 overdue, 200 upcoming",
    });
    expect(parseFloat((progressBar.children[0] as HTMLElement).style.width)).toBeCloseTo(100 / 3);
    expect(screen.getByText("750")).toBeInTheDocument();
    expect(screen.getByText("Next Month Cash Needed")).toBeInTheDocument();
    expect(screen.getByText("Arrears")).toBeInTheDocument();
    expect(screen.getAllByText("400")).toHaveLength(2);
    if (pendingPaymentCount > 1) {
      expect(screen.getByText("2 pending payments")).toBeInTheDocument();
    } else {
      expect(screen.queryByText(/pending payments?/i)).not.toBeInTheDocument();
    }
    expect(screen.queryByText(/per payment/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Contribute" }));

    expect(onRecordContribution).toHaveBeenCalledWith(contribution, plan);

    await user.click(screen.getByText("Due today"));
    expect(onFocusedAssetIdsChange).toHaveBeenCalledWith([investment.id]);
    expect(screen.getByRole("button", { name: "Show All" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Show All" }));

    expect(onFocusedAssetIdsChange).toHaveBeenLastCalledWith(null);
    expect(screen.queryByRole("button", { name: "Show All" })).not.toBeInTheDocument();
    expect(scrollIntoView).toHaveBeenCalled();

    if (scrollIntoViewDescriptor) {
      Object.defineProperty(Element.prototype, "scrollIntoView", scrollIntoViewDescriptor);
    } else {
      Reflect.deleteProperty(Element.prototype, "scrollIntoView");
    }
  });
});