import { extractDraft } from "@/lib/extraction";
import { parseBody, respond } from "@/lib/http";
import { requireCreator } from "@/lib/requests";
import { requireSession } from "@/lib/session";
import { intakeFields } from "@/lib/workflow";

export function POST(request: Request) {
  return respond(async () => {
    requireCreator(await requireSession());
    const { notes } = await parseBody(request, intakeFields);
    return extractDraft(notes);
  });
}
