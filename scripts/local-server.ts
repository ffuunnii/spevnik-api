/**
 * Local stand-in for `vercel dev` (which needs symlink rights on Windows).
 * Runs the handlers in api/ directly: `npm run local` -> http://localhost:3000/api/...
 * Reads .env from the repo root. Not deployed (Vercel only serves api/).
 */
import http from 'node:http';
import type { VercelRequest, VercelResponse } from '@vercel/node';

process.loadEnvFile('.env');
const port = Number(process.env.PORT ?? 3000);

type Handler = (req: VercelRequest, res: VercelResponse) => Promise<unknown>;

const server = http.createServer(async (rawReq, rawRes) => {
  const url = new URL(rawReq.url ?? '/', `http://localhost:${port}`);
  const name = url.pathname.match(/^\/api\/(\w+)$/)?.[1];
  const req = rawReq as VercelRequest;
  const res = rawRes as VercelResponse;
  res.status = (code: number) => {
    res.statusCode = code;
    return res;
  };
  res.json = (data: unknown) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(data));
    return res;
  };

  let handler: Handler;
  try {
    if (!name) throw new Error('not an api path');
    handler = (await import(`../api/${name}.ts`)).default;
  } catch {
    return res.status(404).json({ error: 'Not found' });
  }

  req.query = Object.fromEntries(url.searchParams);
  if (req.headers['content-type']?.includes('application/json')) {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    try {
      req.body = raw ? JSON.parse(raw) : {};
    } catch {
      return res.status(400).json({ error: 'Invalid JSON' });
    }
  }

  const started = Date.now();
  await handler(req, res);
  console.log(`${req.method} ${url.pathname}${url.search} -> ${res.statusCode} (${Date.now() - started} ms)`);
});

server.listen(port, () => console.log(`Local API on http://localhost:${port}/api`));
