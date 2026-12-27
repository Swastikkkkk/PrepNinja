import { API_BASE } from "./config";

/** Fetch JSON from the API, turning any failure into an Error whose message a person can read. */
export async function api<T>(path: string, body?: unknown, init: RequestInit = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`${API_BASE}${path}`, body === undefined ? init
      : body instanceof FormData ? { method: "POST", body, ...init }
      : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), ...init });
  } catch {
    throw new Error("Couldn't reach the server. Check your connection and try again.");
  }
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new Error(data?.error || "Something went wrong on the server. Try again in a minute.");
  return data as T;
}

export const TOPICS = [
  "arrays", "strings", "linked-lists", "stacks", "queues", "hash-tables", "trees", "heaps", "graphs", "sorting",
  "searching", "recursion", "backtracking", "greedy", "dynamic-programming", "bit-manipulation",
];
export const nice = (t: string) => t.replace(/[-_]/g, " ").replace(/^\w/, (c) => c.toUpperCase());
export const clock = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s)) % 60).padStart(2, "0")}`;

export type Attempt = {
  attemptId: string; sessionId: string; questionId: string; questionText?: string; uploadedAt?: string; transcript?: string;
  scoring?: { total?: number; fluency?: number; correctness?: number; grammar?: number; stammering?: number; content?: number; notes?: string };
};
