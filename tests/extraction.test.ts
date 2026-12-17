import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { extractDraft, extractionSource } from "../src/lib/extraction";

const notes = "Replace two worn keyboards. The estimated cost is $80.";

function useProvider(context: TestContext, reply: unknown, name = "GEMINI_API_KEY", failFirst = false) {
  const previous = process.env[name];
  process.env[name] = "test-key";
  context.after(() => {
    if (previous === undefined) delete process.env[name];
    else process.env[name] = previous;
  });

  return context.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/interactions");
    const body = JSON.parse(String(init.body));
    assert.equal(body.input, notes);
    assert.equal(body.store, false);
    assert.equal(body.response_format.mime_type, "application/json");
    assert.deepEqual(body.response_format.schema.required, ["title", "description"]);
    assert.equal(body.response_format.schema.additionalProperties, false);
    if (failFirst) {
      failFirst = false;
      return new Response(null, { status: 503 });
    }
    return Response.json({
      steps: [{ type: "model_output", content: [{ type: "text", text: JSON.stringify(reply) }] }],
    });
  });
}

test("the provider receives a strict schema and only returns validated draft fields", async (context) => {
  const fields = { title: "Replacement keyboards", description: notes };
  const provider = useProvider(context, fields);
  assert.deepEqual(await extractDraft(notes), { fields, source: "gemini" });
  assert.equal(provider.mock.callCount(), 1);
});

test("malformed provider fields fail without supplying editable workflow values", async (context) => {
  useProvider(context, { title: "Replacement keyboards", description: notes, status: "approved" });
  await assert.rejects(extractDraft(notes), { status: 502, code: "EXTRACTION_FAILED" });
});

test("the deployed Gemini key alias enables extraction", async (context) => {
  const fields = { title: "Replacement keyboards", description: notes };
  useProvider(context, fields, "Gemini_API_Key");
  assert.equal(extractionSource(), "gemini");
  assert.deepEqual(await extractDraft(notes), { fields, source: "gemini" });
});

test("a temporarily unavailable provider is retried once", async (context) => {
  const fields = { title: "Replacement keyboards", description: notes };
  const provider = useProvider(context, fields, "GEMINI_API_KEY", true);
  assert.deepEqual(await extractDraft(notes), { fields, source: "gemini" });
  assert.equal(provider.mock.callCount(), 2);
});
