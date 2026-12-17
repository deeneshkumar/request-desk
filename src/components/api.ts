export class ClientError extends Error {
  constructor(message: string, public status: number, public fields: Record<string, string>) {
    super(message);
  }
}

export async function api<T>(url: string, method = "GET", input?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    cache: "no-store",
    ...(input === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) }),
  });
  const result = await response.json();
  if (!response.ok) {
    throw new ClientError(result.error?.message ?? "The request could not be completed.", response.status,
      Object.fromEntries((result.error?.fields ?? []).map(({ field, message }: { field: string; message: string }) => [field, message])));
  }
  return result.data as T;
}

export function errorMessage(error: unknown) {
  return error instanceof ClientError ? error.message : "Could not reach the workspace. Try again.";
}
