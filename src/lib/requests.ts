import { randomUUID } from "node:crypto";
import { actorId, type Session } from "./session";
import { getStore } from "./storage";
import { AppError, validateTransition, type Action, type Activity, type RequestItem } from "./workflow";

const samples: { title: string; description: string; path: Activity["status"][] }[] = [
  { title: "Design system audit", description: "Review the component library for inconsistent spacing, inaccessible contrast, and outdated patterns before the next release.", path: ["draft", "submitted"] },
  { title: "Customer research incentives", description: "Approve gift cards for five participants in the upcoming customer onboarding interviews.", path: ["draft", "submitted"] },
  { title: "Onboarding email refresh", description: "Update the welcome sequence to match the current product and the revised onboarding checklist.", path: ["draft"] },
  { title: "Reporting dashboard access", description: "Grant the customer success team access to the weekly reporting dashboard for the pilot.", path: ["draft", "submitted", "approved"] },
  { title: "Q1 workshop budget", description: "Reserve a room and cover materials for a half-day cross-functional planning workshop.", path: ["draft", "submitted", "rejected"] },
  { title: "Team knowledge base migration", description: "Move the operations playbook and templates into the shared knowledge base.", path: ["draft", "submitted", "approved"] },
];

export async function seedWorkspace(session: Session) {
  const now = Date.now();
  const items = samples.map(({ title, description, path }, index): RequestItem => {
    const createdAt = now - (index + 1) * 86400000;
    const activity = path.map((status, step): Activity => ({
      status,
      role: status === "approved" || status === "rejected" ? "reviewer" : "creator",
      at: new Date(createdAt + step * 3600000).toISOString(),
      ...(status === "rejected" ? { note: "Please include a cost breakdown before proposing the workshop again." } : {}),
    }));
    return {
      id: randomUUID(), title, description,
      status: path[path.length - 1], createdBy: actorId({ ...session, role: "creator" }),
      createdAt: activity[0].at, updatedAt: activity[activity.length - 1].at, version: path.length, activity,
    };
  });
  await getStore().insert(session.workspace, items);
  return items;
}

export function listRequests(session: Session) {
  return getStore().list(session.workspace);
}

export async function getRequest(session: Session, id: string) {
  const item = await getStore().get(session.workspace, id);
  if (!item) throw new AppError(404, "NOT_FOUND", "This request could not be found in your workspace.");
  return item;
}

export function requireCreator(session: Session) {
  if (session.role !== "creator") throw new AppError(403, "FORBIDDEN", "Only Creators can prepare a new request.");
}

export async function createRequest(session: Session, fields: Pick<RequestItem, "title" | "description">) {
  requireCreator(session);
  const at = new Date().toISOString();
  const item: RequestItem = {
    ...fields, id: randomUUID(), status: "draft", createdBy: actorId(session), createdAt: at, updatedAt: at,
    version: 1, activity: [{ status: "draft", role: "creator", at }],
  };
  await getStore().insert(session.workspace, [item]);
  return item;
}

export async function transitionRequest(session: Session, id: string, input: { action: Action; version: number; note?: string }) {
  const item = await getRequest(session, id);
  const status = validateTransition(item, input.action, session.role, actorId(session));
  const conflict = new AppError(409, "VERSION_CONFLICT", "This request changed. Refresh the details and try again.");
  if (item.version !== input.version) throw conflict;
  const at = new Date().toISOString();
  const event: Activity = { status, role: session.role, at, ...(input.note ? { note: input.note } : {}) };
  const updated = { ...item, status, updatedAt: at, version: item.version + 1, activity: [...item.activity, event] };
  if (!await getStore().update(session.workspace, updated, input.version)) throw conflict;
  return updated;
}
