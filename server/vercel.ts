// Vercel function entry: all /api/* requests arrive here. Bundled by scripts/vercel-build.mjs.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createHandler } from './index.ts';

process.env.TZ = process.env.NUTRIORA_TZ ?? 'Asia/Kolkata'; // "today" and "7 am" mean Indian time
const app = createHandler({ serverless: true, production: true, devMail: false });

export default function handler(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://x');
  const path = url.searchParams.get('__path'); // the rewrite passes the original path here
  if (path !== null) { url.searchParams.delete('__path'); req.url = `/api/${path}${url.search}`; }
  return app.handle(req, res);
}
