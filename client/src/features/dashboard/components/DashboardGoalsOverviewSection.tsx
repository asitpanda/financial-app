import Icon from "@mdi/react";
import { Alert, Button, ButtonBase, LinearProgress, Typography } from "@mui/material";
import { SectionCard } from "../../../components/common";
import { getIconPathByKey } from "../../../constants/categoryIcons";
import type { DashboardAnalyticsResponse, DashboardGoalOverviewRow } from "../dashboard.types";
import { alpha, useTheme } from "@mui/material/styles";
import { useCurrencyFormatter } from "../../../utils/currency";
import { useDateFormatter } from "../../../utils/date";

interface DashboardGoalsOverviewSectionProps {
  height?: number;
  overview?: DashboardAnalyticsResponse['widgets']['goalsOverview'];
  onViewAll: () => void;
  onCreateGoal: () => void;
  onEditGoal: (goal: DashboardGoalOverviewRow) => void;
  unavailable?: boolean;
  loading?: boolean;
}

const DEFAULT_GOAL_ICON = "gift";

export default function DashboardGoalsOverviewSection({
  height,
  overview,
  onViewAll,
  onCreateGoal,
  onEditGoal,
  unavailable = false,
  loading = false,
}: DashboardGoalsOverviewSectionProps) {
  const appTheme = useTheme();
  const formatCurrency = useCurrencyFormatter();
  const formatDeadline = useDateFormatter("No target date");

  return (
    <SectionCard
      height={height}
      title="Goals Overview"
      info="Recorded goal progress and target dates. Goal amounts are not separately reserved cash or additional wealth. Missing recorded or target amounts leave progress unavailable. Retirement wealth is monitored separately, not allocated to these goals."
      action={
        <Button
          size="small"
          onClick={onViewAll}
        >
          View All
        </Button>
      }
      empty={!loading && !unavailable && overview?.totalCount === 0}
      emptyState={{
        title: "No goals yet",
        description:
          "Create your first savings goal to track progress, deadlines, and funding momentum.",
        actionLabel: "Create Goal",
        onAction: onCreateGoal,
      }}
    >
      <div className="space-y-2">
        {loading ? <Typography role="status" color="text.secondary">Loading goals...</Typography> : unavailable || !overview ? <Alert severity="error">Goals could not be loaded.</Alert> : null}
        {(loading || unavailable ? [] : overview?.rows ?? []).map((goal) => {
          const goalId = goal.id;
          const target = goal.target;
          const current = goal.current;
          const knownTarget = target != null && Number.isFinite(target);
          const knownCurrent = current != null && Number.isFinite(current);
          const progress = goal.progress;
          const goalColor = appTheme.palette.primary.main;
          const iconPath = getIconPathByKey(goal.icon || DEFAULT_GOAL_ICON);

          return (
              <ButtonBase
              key={goalId}
              type="button"
              onClick={() => onEditGoal(goal)}
              aria-label={`Edit ${goal.name || "goal"}`}
                className="w-full text-left"
                sx={{
                  display: "block",
                  p: 1.25,
                  borderBottom: `1px solid ${appTheme.palette.divider}`,
                  borderRadius: 0.5,
                  color: appTheme.palette.text.primary,
                  textAlign: "left",
                  transition: appTheme.transitions.create(["background-color", "border-color"]),
                  "&:hover": {
                    backgroundColor: appTheme.palette.action.selected,
                  },
                  "&:focus-visible": {
                    outline: `2px solid ${appTheme.palette.primary.main}`,
                    outlineOffset: 2,
                  },
                }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-lg font-semibold"
                    style={{ backgroundColor: alpha(goalColor, 0.12), color: goalColor }}
                  >
                    {iconPath ? (
                      <Icon path={iconPath} size={0.95} color="currentColor" />
                    ) : (
                      <span>•</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold" style={{ color: appTheme.palette.text.primary }}>
                      {goal.name || "Untitled Goal"}
                    </div>
                    <div className="mt-0.5 text-xs" style={{ color: appTheme.palette.text.secondary }}>
                      Target: {formatDeadline(goal.deadline)}
                    </div>
                  </div>
                </div>

                <div className="flex w-full flex-col gap-1">
                  <div className="text-right text-xs font-semibold" style={{ color: appTheme.palette.text.primary }}>
                    {progress == null ? 'Unavailable' : `${progress}%`}
                  </div>
                  {progress != null ? <LinearProgress variant="determinate" value={progress} aria-label={`${goal.name || 'Goal'} progress`} sx={{ height: 4, borderRadius: 0.5, bgcolor: 'action.hover' }} /> : null}
                </div>

                <div className="flex w-full flex-shrink-0 text-right">
                  <Typography variant="caption" color="text.secondary">Recorded: {knownCurrent ? formatCurrency(current) : 'Unavailable'} / Target: {knownTarget ? formatCurrency(target) : 'Unavailable'}</Typography>
                </div>
              </div>
              </ButtonBase>
          );
        })}

        {!loading && !unavailable && overview && overview.totalCount > 0 ? (
          <div
            className="mt-2 flex items-center justify-between rounded-lg border px-4 py-3 text-sm font-semibold"
            style={{
              borderColor: appTheme.palette.divider,
              backgroundColor: appTheme.palette.action.hover,
            }}
          >
            <span style={{ color: appTheme.palette.success.main }}>
              {overview.activeCount} Active Goals
            </span>
            <span style={{ color: appTheme.palette.text.secondary }}>Of {overview.totalCount}</span>
          </div>
        ) : null}
      </div>
    </SectionCard>
  );
}
