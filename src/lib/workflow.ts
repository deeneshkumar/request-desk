import { z } from "zod";

export const statuses = ["draft", "submitted", "approved", "rejected", "cancelled"] as const;
export const roles = ["creator", "reviewer"] as const;
export const actions = ["submit", "approve", "reject", "cancel"] as const;
export type Status = (typeof statuses)[number];
export type Role = (typeof roles)[number];
export type Action = (typeof actions)[number];

export const statusLabel: Record<Status, string> = {
  draft: "Draft", submitted: "Submitted", approved: "Approved", rejected: "Rejected", cancelled: "Cancelled",
};

export const draftFields = z.strictObject({
  title: z.string().trim().min(1, "Enter a title.").max(100),
  description: z.string().trim().min(1, "Enter a description.").max(4000),
});
export const intakeFields = z.strictObject({ notes: z.string().trim().min(12).max(6000) });
export const actionFields = z.strictObject({
  action: z.enum(actions),
  version: z.number().int().positive(),
  note: z.string().trim().max(500).optional(),
});
export const sessionFields = z.strictObject({ role: z.enum(roles).optional() });

export interface Activity {
  status: Status;
  role: Role;
  at: string;
  note?: string;
}

export interface RequestItem {
  id: string;
  title: string;
  description: string;
  status: Status;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  activity: Activity[];
}

export class AppError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string) {
    super(message);
  }
}

const rules: Record<Action, { role: Role; from: Status[]; to: Status }> = {
  submit: { role: "creator", from: ["draft"], to: "submitted" },
  approve: { role: "reviewer", from: ["submitted"], to: "approved" },
  reject: { role: "reviewer", from: ["submitted"], to: "rejected" },
  cancel: { role: "creator", from: ["draft", "submitted", "rejected"], to: "cancelled" },
};

export function validateTransition(item: Pick<RequestItem, "status" | "createdBy">, action: Action, role: Role, actorId: string): Status {
  const rule = rules[action];
  if (role !== rule.role || (role === "creator" && actorId !== item.createdBy)) {
    throw new AppError(403, "FORBIDDEN", "This action requires the authorized role and request ownership.");
  }
  if (!rule.from.includes(item.status)) {
    throw new AppError(409, "INVALID_TRANSITION", `You cannot ${action} a request in ${statusLabel[item.status]} status.`);
  }
  return rule.to;
}

export function availableActions(item: RequestItem, role: Role, actorId: string): Action[] {
  return actions.filter((action) => {
    const rule = rules[action];
    return role === rule.role && rule.from.includes(item.status) && (role === "reviewer" || actorId === item.createdBy);
  });
}
