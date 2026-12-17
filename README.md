# Request Desk

Request Desk lets Creators draft and submit internal requests and lets Reviewers resolve the submitted queue. Each request carries a timestamped activity history. Creators can paste notes, extract structured draft fields, review the result, and save it as a draft.

[Open the live app](https://request-desk-ebon.vercel.app) · [Watch the walkthrough](https://github.com/deeneshkumar/request-desk/releases)

## Run locally

Use Node.js 20.9 or newer.

```bash
npm ci
npm run dev
```

Open `http://localhost:3000`. A new browser receives an isolated demo workspace with six sample requests. The Creator and Reviewer controls let you try both roles in the same workspace. Local mode uses process memory and simple text extraction, so it runs without external infrastructure. Restarting the server clears local data.

```bash
npm test
npm run typecheck
npm run build
```

## Deploy on Vercel

1. Create a Supabase project and apply `supabase/migrations/202612170001_workflow_requests.sql` using the SQL Editor or Supabase CLI. Keep the Data API enabled for `public`.
2. Import this repository into Vercel as a Next.js project and use a supported Node.js release. Configure the production variables below under **Settings → Environment Variables**. Redeploy after changing them. [Vercel deployment guide](https://vercel.com/docs/projects/deploy-from-cli)
3. Open the production URL in a fresh browser session. Create a draft, extract a suggestion from the example notes, submit the draft, and approve it as Reviewer. Reload to confirm the persisted status and activity.

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL` | Supabase project URL. The Vercel integration can also provide this as `NEXT_PUBLIC_SUPABASE_URL`. |
| `SUPABASE_SECRET_KEY` | Server-only Supabase secret key. The legacy `SUPABASE_SERVICE_ROLE_KEY` also works. |
| `SESSION_SECRET` | At least 32 characters. Required on Vercel. Generate with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. |
| `GEMINI_API_KEY` | Server-only Gemini API key. The application also accepts `Gemini_API_Key`. Without a key the UI identifies extraction as a local preview. |
| `GEMINI_MODEL` | Optional model override. Defaults to `gemini-3.5-flash-lite`. Use a model that supports structured outputs through the Interactions API. |

Local environment variables can be set in `.env.local` using `.env.example` as a template. Keep secret values out of Git and browser code. [Supabase Data API](https://supabase.com/docs/guides/api) · [Gemini structured output](https://aistudio.google.com/docs/structured-output)

## Architecture

- App Router route handlers parse input and map errors to HTTP responses. The application service delegates role, ownership, and transition rules to `src/lib/workflow.ts`.
- An HttpOnly signed session identifies the demo role and workspace. Both roles can read workspace requests. Only a Creator can create a draft and only its owner can submit or cancel it. The Reviewer can approve or reject a submitted request. The workspace role switch is an explicit demo feature. An organization deployment would replace it with authenticated users and administratively assigned roles.
- Supabase PostgREST queries are scoped to the session workspace. The migration enables RLS and removes access for browser-facing roles. The storage implementation uses a version-conditional update so a status change and its activity event commit together. A competing action receives a 409.
- Gemini uses a JSON schema derived from the same Zod draft schema that validates API input. The server validates the returned text again. Extracting notes produces a suggestion without creating a record or changing any status. Each suggestion requires a separate save action.
- The PRD allows cancellation before approval. This implementation allows it from Draft, Submitted, or Rejected. Approved and Cancelled are final. Rejected is final for review actions.

| Action | Actor | From | To |
| --- | --- | --- | --- |
| Create | Creator | — | Draft |
| Submit | Creator and owner | Draft | Submitted |
| Approve | Reviewer | Submitted | Approved |
| Reject | Reviewer | Submitted | Rejected |
| Cancel | Creator and owner | Draft, Submitted, Rejected | Cancelled |

## API

| Endpoint | Body or purpose |
| --- | --- |
| `POST /api/session` | `{}` opens the workspace. `{"role":"reviewer"}` switches the demo role. Keep the returned session cookie. |
| `GET /api/requests` | List requests in the current workspace. |
| `POST /api/requests` | `{ "title": "…", "description": "…" }` creates a draft and returns 201. |
| `GET /api/requests/:id` | Read one request and its activity history. |
| `PATCH /api/requests/:id` | `{ "action": "submit", "version": 1 }` applies a workflow action. An optional `note` is recorded in activity. |
| `POST /api/extract` | `{ "notes": "…" }` returns `fields` and `source`. |

Success responses contain `{ "data": ... }`. Errors contain `error.code` and `error.message`. Validation errors include `error.fields`. Common statuses are 400 for malformed JSON, 401 for a missing session, 403 for forbidden actions, 404 for a request outside the workspace or a missing request, 409 for conflicts or invalid transitions, and 422 for invalid fields.
