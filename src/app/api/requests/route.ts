import { parseBody, respond } from "@/lib/http";
import { createRequest, listRequests } from "@/lib/requests";
import { requireSession } from "@/lib/session";
import { draftFields } from "@/lib/workflow";

export function GET() {
  return respond(async () => listRequests(await requireSession()));
}

export function POST(request: Request) {
  return respond(async () => {
    const session = await requireSession();
    return createRequest(session, await parseBody(request, draftFields));
  }, 201);
}
