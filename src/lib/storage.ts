import { AppError, type RequestItem } from "./workflow";

interface Store {
  list(workspace: string): Promise<RequestItem[]>;
  get(workspace: string, id: string): Promise<RequestItem | undefined>;
  insert(workspace: string, items: RequestItem[]): Promise<void>;
  update(workspace: string, item: RequestItem, expectedVersion: number): Promise<boolean>;
}

const localState = globalThis as typeof globalThis & { requestDeskItems?: Map<string, RequestItem> };
const records = (localState.requestDeskItems ??= new Map());

const memory: Store = {
  async list(workspace) {
    return [...records.entries()].filter(([key]) => key.startsWith(`${workspace}/`)).map(([, item]) => item)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
  },
  async get(workspace, id) { return records.get(`${workspace}/${id}`); },
  async insert(workspace, items) {
    for (const item of items) records.set(`${workspace}/${item.id}`, item);
  },
  async update(workspace, item, expectedVersion) {
    const key = `${workspace}/${item.id}`;
    if (records.get(key)?.version !== expectedVersion) return false;
    records.set(key, item);
    return true;
  },
};

function supabase(project: string, key: string): Store {
  async function query<T>(params: Record<string, string>, method = "GET", body?: unknown, prefer?: string): Promise<T> {
    const url = new URL("/rest/v1/workflow_requests", project);
    url.search = new URLSearchParams(params).toString();
    const headers = new Headers({ apikey: key });
    if (!key.startsWith("sb_secret_")) headers.set("Authorization", `Bearer ${key}`);
    if (body !== undefined) headers.set("Content-Type", "application/json");
    if (prefer) headers.set("Prefer", prefer);
    try {
      const response = await fetch(url, { method, headers, body: JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error(`PostgREST returned ${response.status}`);
      if (response.status === 204 || prefer === "return=minimal") return undefined as T;
      return await response.json() as T;
    } catch {
      throw new AppError(503, "STORAGE_UNAVAILABLE", "The request store is temporarily unavailable.");
    }
  }

  function row(workspace: string, item: RequestItem) {
    return { workspace_id: workspace, id: item.id, status: item.status, version: item.version, created_at: item.createdAt, item };
  }

  return {
    async list(workspace) {
      const result: RequestItem[] = [];
      for (let offset = 0; ; offset += 200) {
        const rows = await query<{ item: RequestItem }[]>({
          workspace_id: `eq.${workspace}`, select: "item", order: "created_at.desc,id.desc", limit: "200", offset: String(offset),
        });
        result.push(...rows.map(({ item }) => item));
        if (rows.length < 200) return result;
      }
    },
    async get(workspace, id) {
      const rows = await query<{ item: RequestItem }[]>({ workspace_id: `eq.${workspace}`, id: `eq.${id}`, select: "item" });
      return rows[0]?.item;
    },
    async insert(workspace, items) {
      await query({}, "POST", items.map((item) => row(workspace, item)), "return=minimal");
    },
    async update(workspace, item, expectedVersion) {
      const rows = await query<{ id: string }[]>({
        workspace_id: `eq.${workspace}`, id: `eq.${item.id}`, version: `eq.${expectedVersion}`, select: "id",
      }, "PATCH", row(workspace, item), "return=representation");
      return rows.length === 1;
    },
  };
}

export function getStore(): Store {
  const project = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (project && key) return supabase(project, key);
  if (project || key || process.env.VERCEL) {
    throw new AppError(503, "STORAGE_CONFIGURATION", "Configure both Supabase environment variables to open the workspace.");
  }
  return memory;
}
