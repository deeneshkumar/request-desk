import { extractionSource } from "@/lib/extraction";
import { parseBody, respond } from "@/lib/http";
import { listRequests, seedWorkspace } from "@/lib/requests";
import { actorId, readSession, startSession, writeSession } from "@/lib/session";
import { sessionFields } from "@/lib/workflow";

export function POST(request: Request) {
  return respond(async () => {
    const { role } = await parseBody(request, sessionFields);
    const existing = await readSession();
    const session = existing ? { ...existing, role: role ?? existing.role } : startSession(role);
    const requests = existing ? await listRequests(session) : await seedWorkspace(session);
    if (!existing || role) await writeSession(session);
    return { role: session.role, actorId: actorId(session), requests, extraction: extractionSource() };
  });
}
