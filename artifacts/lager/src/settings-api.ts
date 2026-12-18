export class Failure extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function request<T>(
  route: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
): Promise<T> {
  const form = body instanceof FormData;
  const r = await fetch(import.meta.env.BASE_URL + "api/" + route, {
    method,
    cache: "no-store",
    headers: {
      "X-Inventar": "admin",
      ...(form || body === undefined
        ? {}
        : { "Content-Type": "application/json" }),
    },
    body: form ? body : JSON.stringify(body),
  }).catch(() => {
    throw new Error(
      "Der Inventarserver ist nicht erreichbar. Prüfe die Adresse und versuche es erneut.",
    );
  });
  if (!r.ok)
    throw new Failure(
      r.status,
      (await r.json().catch(() => null))?.error || "Anfrage fehlgeschlagen.",
    );
  if (r.headers.get("content-type")?.includes("application/json"))
    return r.json();
  return (await r.blob()) as T;
}
export function field(form: HTMLFormElement, name: string) {
  return String(new FormData(form).get(name) ?? "");
}
export type Session = {
  setup: boolean;
  token: boolean;
  protected: boolean;
  legacy: boolean;
  unlocked: boolean;
};
