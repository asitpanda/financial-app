// @ts-nocheck
import { z } from "zod";
import dayjs from "dayjs";
import { GoalTrackingMode } from './goal.types';
const DEFAULT_GOAL_ICON = "gift";

export const goalSchema = z.object({
  name: z.string().trim().min(1, "Goal name is required"),
  category: z.string().trim().min(1, "Goal category is required"),
  description: z.string().max(240, "Description must be 240 characters or less"),
  icon: z.string().optional(),
  trackingMode: z.nativeEnum(GoalTrackingMode).default(GoalTrackingMode.SAVINGS),
  openingAmount: z.coerce.number().min(0, 'Opening progress cannot be negative').default(0),
  targetAmount: z.coerce.number().gt(0, "Target amount must be greater than 0"),
  currentAmount: z
    .preprocess(
      (value) => (value === "" || value === null || value === undefined ? undefined : Number(value)),
      z.number().min(0, "Current amount cannot be negative").optional()
    ),
  deadline: z
    .unknown()
    .optional()
    .nullable()
    .refine((value) => !value || dayjs(value).isValid(), "Invalid deadline"),
});

export const createDefaultGoalForm = () => ({
  name: "",
  category: "",
  description: "",
  icon: DEFAULT_GOAL_ICON,
  targetAmount: "",
  currentAmount: "",
  openingAmount: "",
  trackingMode: GoalTrackingMode.SAVINGS,
  deadline: null,
});

export const toGoalFormState = (goal) => {
  if (!goal) return createDefaultGoalForm();
  return {
    name: goal.name || "",
    category: goal.category || goal.categoryLabelSnapshot || "",
    description: goal.description || "",
    icon: goal.icon || DEFAULT_GOAL_ICON,
    targetAmount: goal.targetAmount ?? "",
    currentAmount: "",
    openingAmount: goal.openingAmount ?? 0,
    trackingMode: goal.trackingMode ?? GoalTrackingMode.SAVINGS,
    deadline: goal.deadline ? dayjs(goal.deadline) : null,
  };
};

export const validateGoalSavePayload = (payload) => {
  goalSchema.parse({
    name: payload?.name ?? "",
    category: payload?.category ?? "",
    description: payload?.description ?? "",
    icon: payload?.icon,
    targetAmount: payload?.targetAmount ?? 0,
    currentAmount: payload?.currentAmount ?? 0,
    openingAmount: payload?.openingAmount ?? payload?.currentAmount ?? 0,
    trackingMode: payload?.trackingMode ?? GoalTrackingMode.SAVINGS,
    deadline: payload?.deadline ?? null,
  });
};
