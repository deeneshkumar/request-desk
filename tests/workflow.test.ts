import assert from "node:assert/strict";
import test from "node:test";
import { actionFields, actions, AppError, draftFields, roles, statuses, validateTransition, type Action, type Role, type Status } from "../src/lib/workflow";
import { createRequest, getRequest, transitionRequest } from "../src/lib/requests";
import { startSession } from "../src/lib/session";

const expected: Partial<Record<`${Role}:${Status}:${Action}`, Status>> = {
  "creator:draft:submit": "submitted",
  "creator:draft:cancel": "cancelled",
  "creator:submitted:cancel": "cancelled",
  "creator:rejected:cancel": "cancelled",
  "reviewer:submitted:approve": "approved",
  "reviewer:submitted:reject": "rejected",
};

test("the full role, status and action matrix matches the workflow", () => {
  for (const role of roles) for (const status of statuses) for (const action of actions) {
    const destination = expected[`${role}:${status}:${action}`];
    const transition = () => validateTransition({ status, createdBy: "owner" }, action, role, "owner");
    if (destination) assert.equal(transition(), destination);
    else assert.throws(transition, AppError);
  }
});

test("creators cannot mutate a request they do not own", () => {
  assert.throws(() => validateTransition({ status: "draft", createdBy: "owner" }, "submit", "creator", "other"), { status: 403 });
});

test("draft and action bodies reject blanks, extras, and invalid versions", () => {
  assert.equal(draftFields.safeParse({ title: "  ", description: "Valid" }).success, false);
  assert.equal(draftFields.safeParse({ title: "Valid", description: "Valid", status: "approved" }).success, false);
  assert.equal(actionFields.safeParse({ action: "submit", version: 0 }).success, false);
  assert.deepEqual(draftFields.parse({ title: "  Valid  ", description: "Valid" }), { title: "Valid", description: "Valid" });
});

test("competing review actions commit only one status change and activity event", async () => {
  const creator = startSession();
  const reviewer = { ...creator, role: "reviewer" as const };
  const draft = await createRequest(creator, { title: "New request", description: "Request details" });
  const submitted = await transitionRequest(creator, draft.id, { action: "submit", version: draft.version });
  const results = await Promise.allSettled([
    transitionRequest(reviewer, draft.id, { action: "approve", version: submitted.version }),
    transitionRequest(reviewer, draft.id, { action: "reject", version: submitted.version }),
  ]);
  assert.equal(results.filter(({ status }) => status === "fulfilled").length, 1);
  const rejected = results.find((result) => result.status === "rejected");
  assert.equal(rejected?.reason.status, 409);
  const result = await getRequest(creator, draft.id);
  assert.equal(result.activity.length, 3);
  assert.equal(result.version, 3);
});

test("requests cannot be read across demo workspaces", async () => {
  const creator = startSession();
  const draft = await createRequest(creator, { title: "Private request", description: "Workspace data" });
  await assert.rejects(getRequest(startSession(), draft.id), { status: 404 });
});
