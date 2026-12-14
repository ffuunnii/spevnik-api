import type { VercelRequest, VercelResponse } from '@vercel/node';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type Method = 'GET' | 'POST';
type Handler = (req: VercelRequest, res: VercelResponse) => Promise<unknown>;

/** Comma separated list, e.g. "https://spevnik.sbb.sk,http://localhost:5173". Empty = allow any origin. */
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

/**
 * Wraps a handler with CORS, method checking and uniform JSON error handling.
 */
export function route(methods: Method[], fn: Handler) {
  return async (req: VercelRequest, res: VercelResponse) => {
    const origin = req.headers.origin;
    if (origin && (allowedOrigins.length === 0 || allowedOrigins.includes(origin))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', [...methods, 'OPTIONS'].join(', '));
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');

    if (req.method === 'OPTIONS') return res.status(204).end();
    if (!methods.includes(req.method as Method)) {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
      await fn(req, res);
    } catch (err) {
      if (err instanceof HttpError) {
        return res.status(err.status).json({ error: err.message });
      }
      console.error(err);
      return res.status(500).json({ error: 'Server error' });
    }
  };
}

/** Reads `req.query[name]` as a single string. */
export function queryParam(req: VercelRequest, name: string): string | undefined {
  const value = req.query[name];
  return typeof value === 'string' ? value : undefined;
}

export function requireInt(value: unknown, field: string): number {
  const n = typeof value === 'string' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isInteger(n)) {
    throw new HttpError(400, `Field "${field}" must be an integer`);
  }
  return n;
}

export function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new HttpError(400, `Field "${field}" is required`);
  }
  return value.trim();
}

export function optionalInt(value: unknown, field: string): number | null {
  if (value === undefined || value === null || value === '') return null;
  return requireInt(value, field);
}

export function body(req: VercelRequest): Record<string, unknown> {
  return req.body && typeof req.body === 'object' ? req.body : {};
}
