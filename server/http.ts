import type { IncomingMessage, ServerResponse } from 'node:http';

export class HttpError extends Error { constructor(public status: number, public code: string, message: string) { super(message); } }
export interface Ctx { req: IncomingMessage; res: ServerResponse; url: URL; params: Record<string, string>; ip: string; userId?: string }
export type Handler = (c: Ctx) => Promise<void> | void;

export function send(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}
export async function readBody(req: IncomingMessage, limit = 1_000_000): Promise<Buffer> {
  const chunks: Buffer[] = []; let size = 0;
  for await (const c of req) { size += (c as Buffer).length; if (size > limit) throw new HttpError(413, 'too_large', 'That request is too large.'); chunks.push(c as Buffer); }
  return Buffer.concat(chunks);
}
export async function readJson(req: IncomingMessage, limit = 1_000_000): Promise<any> {
  const raw = (await readBody(req, limit)).toString('utf8');
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { throw new HttpError(400, 'bad_json', 'Could not read that request.'); }
}
export function parseCookies(h: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (h ?? '').split(';')) { const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); }
  return out;
}

/** Fixed-window limiter, in memory. */
export class Limiter {
  private hits = new Map<string, number[]>();
  constructor(private max: number, private windowMs: number) {}
  check(key: string): boolean {
    const now = Date.now(); const arr = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (arr.length >= this.max) { this.hits.set(key, arr); return false; }
    arr.push(now); this.hits.set(key, arr); return true;
  }
}
