import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

export interface ApiRequestLike {
  method?: string;
  url?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  socket?: { remoteAddress?: string };
}

export interface ApiResponseLike {
  statusCode: number;
  setHeader(name: string, value: string | string[]): void;
  end(chunk?: string): void;
}

const DEFAULT_ALLOWED_ORIGINS = new Set([
  'https://www.rishiramthapa.com.np',
  'https://rishiramthapa.com.np',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);

export function getCorrelationId(req: ApiRequestLike): string {
  const header = getSingleHeader(req, 'x-request-id');
  if (header && /^[a-zA-Z0-9_-]{8,64}$/.test(header)) {
    return header;
  }
  return crypto.randomUUID();
}

export function getSingleHeader(req: ApiRequestLike, name: string): string {
  const key = name.toLowerCase();
  const value = req.headers[key] ?? req.headers[name];
  if (Array.isArray(value)) {
    return (value[0] || '').trim();
  }
  return typeof value === 'string' ? value.trim() : '';
}

function getAllowedOrigins(): Set<string> {
  const allowed = new Set(DEFAULT_ALLOWED_ORIGINS);
  const configured = process.env.ALLOWED_ORIGINS || '';
  for (const part of configured.split(',')) {
    const trimmed = part.trim().replace(/\/+$/, '');
    if (/^https?:\/\/[a-zA-Z0-9.:-]+$/.test(trimmed)) {
      allowed.add(trimmed);
    }
  }
  const vercelUrl = (process.env.VERCEL_URL || '').trim();
  if (vercelUrl && /^[a-zA-Z0-9.-]+$/.test(vercelUrl)) {
    allowed.add(`https://${vercelUrl}`);
  }
  return allowed;
}

export function isOriginAllowed(origin: string): boolean {
  if (!origin) return false;
  const normalized = origin.trim().replace(/\/+$/, '');
  if (getAllowedOrigins().has(normalized)) {
    return true;
  }
  // Allow Vercel preview deployments strictly scoped to the project slug
  return /^https:\/\/rishi-ram-thapa(?:-[a-z0-9-]+)?\.vercel\.app$/.test(normalized);
}

export function applySecurityHeaders(
  req: ApiRequestLike,
  res: ApiResponseLike,
  correlationId: string,
  allowedMethods: string[]
): boolean {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader('X-Request-Id', correlationId);
  res.setHeader('Vary', 'Origin');

  const origin = getSingleHeader(req, 'origin');
  if (origin) {
    if (!isOriginAllowed(origin)) {
      return false;
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', allowedMethods.join(', '));
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Firebase-AppCheck, X-Request-Id'
    );
    res.setHeader('Access-Control-Max-Age', '600');
  }
  return true;
}

export function sendJson(
  res: ApiResponseLike,
  statusCode: number,
  payload: Record<string, unknown>
): void {
  res.statusCode = statusCode;
  res.end(JSON.stringify(payload));
}

export function sendMethodNotAllowed(
  res: ApiResponseLike,
  allowedMethods: string[],
  correlationId: string
): void {
  res.setHeader('Allow', allowedMethods.join(', '));
  sendJson(res, 405, {
    ok: false,
    error: 'Method not allowed.',
    requestId: correlationId,
  });
}

export function handleCorsAndMethod(
  req: ApiRequestLike,
  res: ApiResponseLike,
  allowedMethods: string[],
  correlationId: string
): boolean {
  const originOk = applySecurityHeaders(req, res, correlationId, allowedMethods);
  if (!originOk) {
    sendJson(res, 403, {
      ok: false,
      error: 'Request origin is not permitted.',
      requestId: correlationId,
    });
    return false;
  }

  const method = (req.method || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return false;
  }

  if (!allowedMethods.includes(method)) {
    sendMethodNotAllowed(res, allowedMethods, correlationId);
    return false;
  }

  return true;
}

export class BodyParseError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'BodyParseError';
    this.statusCode = statusCode;
  }
}

export async function parseJsonBody(
  req: ApiRequestLike & Partial<IncomingMessage>,
  maxBytes = 16_384
): Promise<Record<string, unknown>> {
  const contentType = getSingleHeader(req, 'content-type').toLowerCase();
  if (contentType && !contentType.includes('application/json')) {
    throw new BodyParseError('Content-Type must be application/json.', 415);
  }

  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > maxBytes) {
        throw new BodyParseError('Request body exceeds maximum allowed size.', 413);
      }
      return parseSafeJsonObject(req.body);
    }
    if (typeof req.body === 'object' && req.body !== null && !Array.isArray(req.body)) {
      const serialized = JSON.stringify(req.body);
      if (Buffer.byteLength(serialized, 'utf8') > maxBytes) {
        throw new BodyParseError('Request body exceeds maximum allowed size.', 413);
      }
      assertNoDangerousKeys(req.body);
      return req.body as Record<string, unknown>;
    }
    throw new BodyParseError('Invalid JSON object payload.', 400);
  }

  if (typeof req.on !== 'function') {
    return {};
  }

  const chunks: Buffer[] = [];
  let total = 0;

  await new Promise<void>((resolve, reject) => {
    req.on!('data', (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, 'utf8');
      total += buf.length;
      if (total > maxBytes) {
        reject(new BodyParseError('Request body exceeds maximum allowed size.', 413));
        req.destroy?.();
        return;
      }
      chunks.push(buf);
    });
    req.on!('end', () => resolve());
    req.on!('error', () => reject(new BodyParseError('Unable to read request body.', 400)));
  });

  if (total === 0) {
    return {};
  }

  const text = Buffer.concat(chunks).toString('utf8');
  return parseSafeJsonObject(text);
}

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function assertNoDangerousKeys(value: unknown, depth = 0): void {
  if (depth > 8) {
    throw new BodyParseError('Request payload nesting depth exceeded.', 400);
  }
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const item of value) {
      assertNoDangerousKeys(item, depth + 1);
    }
    return;
  }
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (DANGEROUS_KEYS.has(key)) {
      throw new BodyParseError('Invalid property name in payload.', 400);
    }
    assertNoDangerousKeys((value as Record<string, unknown>)[key], depth + 1);
  }
}

export function parseSafeJsonObject(raw: string): Record<string, unknown> {
  if (!raw.trim()) return {};
  if (/\\u00(?:5f|6f|72|70|63)/i.test(raw)) {
    throw new BodyParseError('Disallowed escaped key sequence in payload.', 400);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new BodyParseError('Malformed JSON payload.', 400);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new BodyParseError('JSON payload must be an object.', 400);
  }
  assertNoDangerousKeys(parsed);
  return parsed as Record<string, unknown>;
}

export function sanitizePlainText(raw: unknown, maxLength: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

const SAFE_IP_RE = /^[0-9a-fA-F:.]{2,64}$/;

export function extractClientIp(req: ApiRequestLike): string {
  // Prefer platform-injected single-value edge headers over client-modifiable XFF chains.
  const vercelForwarded = getSingleHeader(req, 'x-vercel-forwarded-for');
  if (vercelForwarded) {
    const candidate = vercelForwarded.split(',').pop()?.trim() || '';
    if (SAFE_IP_RE.test(candidate)) return candidate;
  }
  const realIp = getSingleHeader(req, 'x-real-ip');
  if (realIp && SAFE_IP_RE.test(realIp)) {
    return realIp;
  }
  const xff = getSingleHeader(req, 'x-forwarded-for');
  if (xff) {
    // Use the rightmost valid entry appended by the trusted proxy rather than the
    // leftmost client-supplied value, which attackers can spoof to evade rate limits.
    const parts = xff.split(',').map((p) => p.trim()).filter((p) => SAFE_IP_RE.test(p));
    if (parts.length > 0) {
      return parts[parts.length - 1];
    }
  }
  const socketIp = (req.socket?.remoteAddress || '').trim();
  return SAFE_IP_RE.test(socketIp) ? socketIp : 'unknown';
}

/**
 * Generates an HMAC-SHA256 digest so raw IPs, emails, or message bodies are never
 * stored inside rate-limit or deduplication keys.
 */
export function hashIdentifier(scope: string, value: string): string {
  // RATE_LIMIT_HASH_SECRET is retained as a compatibility alias for the
  // existing Vercel environment configuration. Prefer the explicit HMAC name.
  const secret =
    process.env.RATE_LIMIT_HMAC_SECRET ||
    process.env.RATE_LIMIT_HASH_SECRET ||
    process.env.FIREBASE_PRIVATE_KEY ||
    '';
  const normalized = `${scope}:${value.toLowerCase().trim()}`;
  if (secret) {
    return crypto.createHmac('sha256', secret).update(normalized).digest('hex');
  }
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

export function getQueryParam(req: ApiRequestLike, name: string): string {
  if (!req.url) return '';
  try {
    const parsed = new URL(req.url, 'http://localhost');
    return (parsed.searchParams.get(name) || '').trim();
  } catch {
    return '';
  }
}

export function logServerEvent(
  level: 'info' | 'warn' | 'error',
  event: string,
  details: Record<string, string | number | boolean | undefined>
): void {
  const entry = {
    ts: new Date().toISOString(),
    level,
    event,
    ...details,
  };
  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.info(line);
  }
}

export type VercelNodeResponse = ServerResponse & ApiResponseLike;
