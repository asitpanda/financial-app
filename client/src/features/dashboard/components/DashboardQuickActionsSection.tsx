import { SectionCard } from "../../../components/common";
import { Box, Button } from "@mui/material";
import Icon from "@mdi/react";
import { mdiCashPlus, mdiFlagOutline, mdiTagOutline, mdiBriefcaseOutline } from "@mdi/js";
import type { CategoryRecord } from "../../categories/categories.types";
import type { GoalRecord } from "../../goals/goal.types";
import type { DashboardPageData } from "../dashboard.types";

interface DashboardQuickActionsSectionProps {
  height?: number;
  categories: CategoryRecord[];
  goals: GoalRecord[];
  transactions: DashboardPageData["transactions"];
  investments: DashboardPageData["investments"];
  onAddTransaction: () => void;
  onAddGoal: () => void;
  onAddCategory: () => void;
  onAddInvestment: () => void;
}

export default function DashboardQuickActionsSection({
  height,
  onAddTransaction,
  onAddGoal,
  onAddCategory,
  onAddInvestment,
}: DashboardQuickActionsSectionProps) {
  const actions = [
    { label: "Add Transaction", icon: mdiCashPlus, onClick: onAddTransaction },
    { label: "Add Goal", icon: mdiFlagOutline, onClick: onAddGoal },
    { label: "Add Category", icon: mdiTagOutline, onClick: onAddCategory },
    { label: "Add Investment", icon: mdiBriefcaseOutline, onClick: onAddInvestment },
  ];

  return (
    <SectionCard height={height}
      title="Quick Actions"
      info="Create transactions, goals, categories and investments using the existing forms. Investment creation retains its financial-account prerequisite."
    >
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 1, pt: 1 }}>
        {actions.map((action) => (
          <Button
            key={action.label}
            variant="outlined"
            fullWidth
            onClick={action.onClick}
            startIcon={<Icon path={action.icon} size={0.85} aria-hidden="true" />}
            sx={{ minHeight: 44, justifyContent: "flex-start", textAlign: "left", whiteSpace: "normal", overflowWrap: "anywhere" }}
          >
            {action.label}
          </Button>
        ))}
      </Box>
    </SectionCard>
  );
}
