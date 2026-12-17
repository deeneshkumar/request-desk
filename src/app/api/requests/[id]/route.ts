import { z } from "zod";
import { parseBody, respond } from "@/lib/http";
import { getRequest, transitionRequest } from "@/lib/requests";
import { requireSession } from "@/lib/session";
import { actionFields } from "@/lib/workflow";

type Context = { params: Promise<{ id: string }> };

export function GET(_request: Request, { params }: Context) {
  return respond(async () => getRequest(await requireSession(), z.uuid().parse((await params).id)));
}

export function PATCH(request: Request, { params }: Context) {
  return respond(async () => {
    const session = await requireSession();
    const id = z.uuid().parse((await params).id);
    return transitionRequest(session, id, await parseBody(request, actionFields));
  });
}
