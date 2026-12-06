import dayjs, { type Dayjs } from "dayjs";
import { GOAL_PROGRESS_COLORS } from "../../colors";
import type { GoalProgressFilter, GoalRecord } from "./goal.types";

export interface GoalHealth {
  label: "Completed" | "Overdue" | "Due Soon" | "At Risk" | "On Track" | "Not Started";
  tone: "success" | "error" | "warning" | "info" | "default";
}

export interface GoalInsights {
  totalTarget: number;
  totalSaved: number;
  completed: number;
  atRisk: number;
  onTrack: number;
  notStarted: number;
  progressPercent: number;
  upcomingDeadlines: GoalRecord[];
  totalGoals: number;
}

interface GoalFilterInput {
  search: string;
  progressFilter: GoalProgressFilter;
  dateRange: [Dayjs | null, Dayjs | null];
}

const getGoalDeadline = (goal: GoalRecord) =>
  goal.deadline ? dayjs(goal.deadline) : null;

export const getGoalId = (goal: GoalRecord): string =>
  String(goal._id || goal.id || "");

export { formatCurrency } from '../../utils/currency';

export const getProgress = (goal: GoalRecord): number => {
  const target = Number(goal.targetAmount || 0);
  const current = Number(goal.currentAmount || 0);
  if (!target) return 0;
  return Math.max(0, Math.min(100, Math.round((current / target) * 100)));
};

export const getGoalHealth = (goal: GoalRecord): GoalHealth => {
  const progress = getProgress(goal);
  const deadline = getGoalDeadline(goal);
  const today = dayjs().startOf("day");

  if (progress >= 100) {
    return { label: "Completed", tone: "success" };
  }

  if (deadline) {
    const deadlineDay = deadline.startOf("day");
    if (deadlineDay.isBefore(today)) {
      return { label: "Overdue", tone: "error" };
    }
    const daysLeft = deadlineDay.diff(today, "day");
    if (daysLeft <= 7) {
      return { label: "Due Soon", tone: "warning" };
    }

    // Pace-based: compare actual progress to expected progress by elapsed time
    const start = dayjs(goal.startDate || goal.createdAt).startOf("day");
    const totalDays = deadlineDay.diff(start, "day");
    if (totalDays > 0) {
      const elapsedFraction = Math.min(1, today.diff(start, "day") / totalDays);
      const expectedProgress = elapsedFraction * 100;

      if (progress === 0 && elapsedFraction <= 0.1) {
        return { label: "Not Started", tone: "default" };
      }
      if (progress >= expectedProgress) {
        return { label: "On Track", tone: "info" };
      }
      return { label: "At Risk", tone: "warning" };
    }
  }

  // Fallback when no deadline is set — flat threshold only
  if (progress === 0) return { label: "Not Started", tone: "default" };
  if (progress >= 40) return { label: "On Track", tone: "info" };
  return { label: "At Risk", tone: "warning" };
};

export const getGoalProgressBucket = (
  goal: GoalRecord,
): Exclude<GoalProgressFilter, "all"> => {
  const progress = getProgress(goal);
  const health = getGoalHealth(goal);

  if (progress >= 100) return "completed";
  if (health.label === "On Track") return "onTrack";
  if (["At Risk", "Due Soon", "Overdue"].includes(health.label)) {
    return "atRisk";
  }
  return "notStarted";
};

export const matchesGoalProgressFilter = (
  goal: GoalRecord,
  filterKey: GoalProgressFilter,
): boolean => {
  if (filterKey === "all") return true;

  const progress = getProgress(goal);
  const progressBucket = getGoalProgressBucket(goal);

  if (filterKey === "completed") return progress >= 100;
  return progressBucket === filterKey;
};

export const getFilteredGoals = (
  goals: GoalRecord[],
  { search, progressFilter, dateRange }: GoalFilterInput,
): GoalRecord[] => {
  const [from, to] = dateRange;

  return goals.filter((goal: GoalRecord) => {
    const deadlineDate = goal.deadline ? dayjs(goal.deadline) : null;

    if (!matchesGoalProgressFilter(goal, progressFilter)) return false;

    if (from && (!deadlineDate || deadlineDate.isBefore(from.startOf("day")))) {
      return false;
    }

    if (to && (!deadlineDate || deadlineDate.isAfter(to.endOf("day")))) {
      return false;
    }

    const haystack = `${goal.name || ""}`.toLowerCase();
    if (search.trim() && !haystack.includes(search.trim().toLowerCase())) {
      return false;
    }

    return true;
  });
};

export const getTableGoals = (
  filteredGoals: GoalRecord[],
  tableProgressFilter: GoalProgressFilter,
): GoalRecord[] => {
  return filteredGoals.filter((goal: GoalRecord) =>
    matchesGoalProgressFilter(goal, tableProgressFilter),
  );
};

export const getGoalRows = (tableGoals: GoalRecord[]) => {
  return tableGoals.map((goal: GoalRecord) => {
    const goalId = getGoalId(goal);
    const target = Number(goal.targetAmount || 0);
    const current = Number(goal.currentAmount || 0);
    const progress = getProgress(goal);

    return {
      id: goalId,
      goal,
      name: goal.name || "Untitled Goal",
      targetAmount: target,
      currentAmount: current,
      progress,
      deadline: goal.deadline ? new Date(goal.deadline) : null,
    };
  });
};

export const getGoalInsights = (filteredGoals: GoalRecord[]): GoalInsights => {
  const totalTarget = filteredGoals.reduce(
    (sum, goal) => sum + Number(goal.targetAmount || 0),
    0,
  );
  const totalSaved = filteredGoals.reduce(
    (sum, goal) => sum + Number(goal.currentAmount || 0),
    0,
  );
  const completed = filteredGoals.filter(
    (goal) => getGoalProgressBucket(goal) === "completed",
  ).length;
  const atRisk = filteredGoals.filter(
    (goal) => getGoalProgressBucket(goal) === "atRisk",
  ).length;
  const onTrack = filteredGoals.filter(
    (goal) => getGoalProgressBucket(goal) === "onTrack",
  ).length;
  const notStarted = filteredGoals.filter(
    (goal) => getGoalProgressBucket(goal) === "notStarted",
  ).length;
  const progressPercent = totalTarget
    ? Math.round((totalSaved / totalTarget) * 100)
    : 0;

  const upcomingDeadlines = [...filteredGoals]
    .filter((goal) => goal.deadline)
    .sort(
      (a, b) =>
        new Date(String(a.deadline)).getTime() -
        new Date(String(b.deadline)).getTime(),
    )
    .slice(0, 5);

  return {
    totalTarget,
    totalSaved,
    completed,
    atRisk,
    onTrack,
    notStarted,
    progressPercent,
    upcomingDeadlines,
    totalGoals: filteredGoals.length,
  };
};

export const getGoalProgressChart = (
  filteredGoals: GoalRecord[],
  totalGoals: number,
  segmentColors: Record<keyof typeof GOAL_PROGRESS_COLORS, string> = GOAL_PROGRESS_COLORS,
) => {
  const goalsBySegment = {
    completed: filteredGoals.filter(
      (goal) => getGoalProgressBucket(goal) === "completed",
    ),
    onTrack: filteredGoals.filter(
      (goal) => getGoalProgressBucket(goal) === "onTrack",
    ),
    atRisk: filteredGoals.filter(
      (goal) => getGoalProgressBucket(goal) === "atRisk",
    ),
    notStarted: filteredGoals.filter(
      (goal) => getGoalProgressBucket(goal) === "notStarted",
    ),
  };

  const segments = [
    { key: "completed", label: "Completed", color: segmentColors.completed },
    { key: "onTrack", label: "On Track", color: segmentColors.onTrack },
    { key: "atRisk", label: "At Risk", color: segmentColors.atRisk },
    { key: "notStarted", label: "Not Started", color: segmentColors.notStarted },
  ].map((segment) => ({
    ...segment,
    count: goalsBySegment[segment.key as keyof typeof goalsBySegment].length,
    totalValue: goalsBySegment[
      segment.key as keyof typeof goalsBySegment
    ].reduce((sum, goal) => sum + Number(goal.targetAmount || 0), 0),
  }));

  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return {
    segments: segments.map((segment) => {
      const fraction = totalGoals ? segment.count / totalGoals : 0;
      const dash = fraction * circumference;
      const result = {
        ...segment,
        fraction,
        dash,
        gap: circumference - dash,
        offset,
      };

      offset += dash;
      return result;
    }),
    circumference,
  };
};
