import assert from "node:assert/strict";
import test from "node:test";
import { getStore } from "../src/lib/storage";

test("Supabase inserts accept an empty 201 response", async (context) => {
  const before = { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SECRET_KEY };
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_test";
  context.after(() => {
    if (before.url === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = before.url;
    if (before.key === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = before.key;
  });
  const fetch = context.mock.method(globalThis, "fetch", async (_url: URL, init: RequestInit) => {
    assert.equal(init.method, "POST");
    assert.equal(new Headers(init.headers).get("Prefer"), "return=minimal");
    return new Response(null, { status: 201 });
  });
  await getStore().insert("workspace", []);
  assert.equal(fetch.mock.callCount(), 1);
});
