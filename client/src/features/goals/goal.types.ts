export enum GoalTrackingMode {
  SAVINGS = 'SAVINGS',
  PURCHASE = 'PURCHASE',
}

export const GOAL_TRACKING_MODE_OPTIONS = [
  { value: GoalTrackingMode.SAVINGS, label: 'Savings' },
  { value: GoalTrackingMode.PURCHASE, label: 'Purchase' },
];

export interface Goal {
  id: string;
  name: string;
  category?: string;
  categoryId?: string | null;
  categoryLabelSnapshot?: string;
  description?: string;
  icon?: string;
  targetAmount: number;
  currentAmount: number;
  openingAmount?: number;
  trackingMode?: GoalTrackingMode;
  startDate?: string;
  deadline?: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateGoalDto {
  name: string;
  categoryId: number;
  categoryLabelSnapshot: string;
  description?: string;
  icon?: string;
  targetAmount: number;
  currentAmount?: number;
  openingAmount?: number;
  trackingMode?: GoalTrackingMode;
  deadline?: string;
}

export interface UpdateGoalDto extends Partial<CreateGoalDto> {}

export interface GoalRecord extends Goal {
  _id?: string;
}

export interface GoalSavePayload {
  name?: string;
  category?: string;
  categoryId?: string | number | null;
  description?: string;
  icon?: string;
  targetAmount?: number;
  currentAmount?: number;
  openingAmount?: number;
  trackingMode?: GoalTrackingMode;
  deadline?: Date | string;
}

export type GoalProgressFilter =
  | "all"
  | "completed"
  | "onTrack"
  | "atRisk"
  | "notStarted";
