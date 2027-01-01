import crypto from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { verifyOptionalAppCheck } from './_lib/auth.js';
import { classifyFirestoreError, getAdminFirestore } from './_lib/firebaseAdmin.js';
import {
  BodyParseError,
  extractClientIp,
  getCorrelationId,
  handleCorsAndMethod,
  hashIdentifier,
  logServerEvent,
  parseJsonBody,
  sanitizePlainText,
  sendJson,
  type ApiRequestLike,
  type VercelNodeResponse,
} from './_lib/http.js';
import {
  buildRateLimitKey,
  CONTACT_RATE_LIMIT_POLICIES,
  createFirestoreRateLimitStore,
} from './_lib/rateLimit.js';

const ALLOWED_METHODS = ['POST', 'OPTIONS'];
const CONTACT_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONTACT_DEDUP_COLLECTION = 'contact_dedup';
const DEDUP_WINDOW_MS = 10 * 60 * 1000; // 10 minutes duplicate suppression
const HONEYPOT_FIELD = 'contact_aux_x9k2';

export interface ValidatedContactSubmission {
  senderName: string;
  senderEmail: string;
  subject: string;
  inquiryType: string;
  message: string;
}

export function validateContactSubmissionBody(body: Record<string, unknown>): {
  ok: boolean;
  honeypotTriggered?: boolean;
  data?: ValidatedContactSubmission;
  error?: string;
} {
  const honeypot = typeof body[HONEYPOT_FIELD] === 'string' ? body[HONEYPOT_FIELD].trim() : '';
  if (honeypot.length > 0) {
    return { ok: false, honeypotTriggered: true };
  }

  const senderName = sanitizePlainText(body.senderName, 120);
  const senderEmail = sanitizePlainText(body.senderEmail, 180).toLowerCase();
  const subject = sanitizePlainText(body.subject, 200);
  const inquiryType =
    sanitizePlainText(body.inquiryType || 'General Professional Message', 80) ||
    'General Professional Message';
  const message = sanitizePlainText(body.message, 4000);

  if (senderName.length < 1 || senderName.length > 120) {
    return { ok: false, error: 'Please enter your name (1 to 120 characters).' };
  }
  if (senderEmail.length < 3 || senderEmail.length > 180 || !CONTACT_EMAIL_RE.test(senderEmail)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (subject.length < 1 || subject.length > 200) {
    return { ok: false, error: 'Please enter a subject (1 to 200 characters).' };
  }
  if (inquiryType.length < 1 || inquiryType.length > 80) {
    return { ok: false, error: 'Please choose a valid inquiry category.' };
  }
  if (message.length < 5 || message.length > 4000) {
    return { ok: false, error: 'Please enter a message between 5 and 4000 characters.' };
  }

  return {
    ok: true,
    data: {
      senderName,
      senderEmail,
      subject,
      inquiryType,
      message,
    },
  };
}

export default async function handler(
  req: ApiRequestLike & Partial<IncomingMessage>,
  res: VercelNodeResponse
): Promise<void> {
  const requestId = getCorrelationId(req);
  if (!handleCorsAndMethod(req, res, ALLOWED_METHODS, requestId)) {
    return;
  }

  const db = getAdminFirestore();
  if (!db) {
    sendJson(res, 503, {
      ok: false,
      error: 'The contact service is temporarily unable to accept new submissions. Please try again later.',
      code: 'SERVER_CONFIG_UNAVAILABLE',
      requestId,
    });
    return;
  }

  const appCheck = await verifyOptionalAppCheck(req);
  if (!appCheck.ok) {
    sendJson(res, 403, {
      ok: false,
      error: appCheck.error || 'Request verification failed.',
      requestId,
    });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await parseJsonBody(req, 16_384);
  } catch (err) {
    const status = err instanceof BodyParseError ? err.statusCode : 400;
    sendJson(res, status, {
      ok: false,
      error: err instanceof BodyParseError ? err.message : 'Invalid request payload.',
      requestId,
    });
    return;
  }

  const validation = validateContactSubmissionBody(body);
  if (validation.honeypotTriggered) {
    logServerEvent('warn', 'contact_honeypot_triggered', { requestId });
    sendJson(res, 400, {
      ok: false,
      error: 'Unable to process this submission. Please refresh the page and try again.',
      requestId,
    });
    return;
  }

  if (!validation.ok || !validation.data) {
    sendJson(res, 400, {
      ok: false,
      error: validation.error || 'Please check your form details and try again.',
      requestId,
    });
    return;
  }

  const nowMs = Date.now();
  const ip = extractClientIp(req);
  const limiter = createFirestoreRateLimitStore(db);

  try {
    const ipBurst = await limiter.consume(
      buildRateLimitKey(CONTACT_RATE_LIMIT_POLICIES.ipBurst.scope, ip),
      CONTACT_RATE_LIMIT_POLICIES.ipBurst,
      nowMs
    );
    if (!ipBurst.allowed) {
      res.setHeader('Retry-After', String(ipBurst.retryAfterSeconds));
      sendJson(res, 429, {
        ok: false,
        error: `Please wait ${ipBurst.retryAfterSeconds} seconds before sending another message.`,
        retryAfterSeconds: ipBurst.retryAfterSeconds,
        requestId,
      });
      return;
    }

    const [ipHourly, emailHourly] = await Promise.all([
      limiter.consume(
        buildRateLimitKey(CONTACT_RATE_LIMIT_POLICIES.ipHourly.scope, ip),
        CONTACT_RATE_LIMIT_POLICIES.ipHourly,
        nowMs
      ),
      limiter.consume(
        buildRateLimitKey(CONTACT_RATE_LIMIT_POLICIES.emailHourly.scope, validation.data.senderEmail),
        CONTACT_RATE_LIMIT_POLICIES.emailHourly,
        nowMs
      ),
    ]);

    if (!ipHourly.allowed || !emailHourly.allowed) {
      const retryAfter = Math.max(ipHourly.retryAfterSeconds, emailHourly.retryAfterSeconds);
      res.setHeader('Retry-After', String(retryAfter));
      sendJson(res, 429, {
        ok: false,
        error: 'Hourly inquiry limit reached. Please wait a bit before sending another message.',
        retryAfterSeconds: retryAfter,
        requestId,
      });
      return;
    }
  } catch (err) {
    const diag = classifyFirestoreError(err);
    logServerEvent('error', 'contact_ratelimit_failed', {
      requestId,
      errorCode: diag.errorCode,
      errorCategory: diag.errorCategory,
      databaseMode: diag.databaseMode,
    });
    sendJson(res, 503, {
      ok: false,
      error: 'The contact service is temporarily busy. Please try again in a few minutes.',
      requestId,
    });
    return;
  }

  // Duplicate submission suppression (HMAC hash of email + subject + message)
  const dedupDigest = hashIdentifier(
    'contact_dedup',
    `${validation.data.senderEmail}|${validation.data.subject}|${validation.data.message}`
  ).slice(0, 48);
  const dedupRef = db.collection(CONTACT_DEDUP_COLLECTION).doc(`dedup_${dedupDigest}`);
  const id = `msg-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 12)}`;
  const messageRef = db.collection('contact_messages').doc(id);

  try {
    const isDuplicate = await db.runTransaction(async (tx) => {
      const dedupSnap = await tx.get(dedupRef);
      if (dedupSnap.exists) {
        const raw = dedupSnap.data() as Record<string, unknown>;
        if (typeof raw.expiresAtMs === 'number' && raw.expiresAtMs > nowMs) {
          return true;
        }
      }

      tx.set(dedupRef, {
        expiresAtMs: nowMs + DEDUP_WINDOW_MS,
        expiresAt: Timestamp.fromMillis(nowMs + DEDUP_WINDOW_MS),
        updatedAt: FieldValue.serverTimestamp(),
      });
      tx.set(messageRef, {
        id,
        senderName: validation.data!.senderName,
        senderEmail: validation.data!.senderEmail,
        subject: validation.data!.subject,
        inquiryType: validation.data!.inquiryType,
        message: validation.data!.message,
        isRead: false,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return false;
    });

    if (isDuplicate) {
      logServerEvent('info', 'contact_duplicate_suppressed', {
        requestId,
        appCheckVerified: appCheck.verified,
      });
      sendJson(res, 409, {
        ok: false,
        error: 'This exact message was already received recently. Please avoid duplicate submissions.',
        requestId,
      });
      return;
    }

    logServerEvent('info', 'contact_message_accepted', {
      requestId,
      appCheckVerified: appCheck.verified,
      inquiryLength: validation.data.message.length,
    });

    sendJson(res, 201, {
      ok: true,
      id,
      requestId,
    });
  } catch (err) {
    const diag = classifyFirestoreError(err);
    logServerEvent('error', 'contact_message_write_failed', {
      requestId,
      errorCode: diag.errorCode,
      errorCategory: diag.errorCategory,
      databaseMode: diag.databaseMode,
    });
    sendJson(res, 500, {
      ok: false,
      error: 'Unable to send your message right now. Please try again shortly.',
      requestId,
    });
  }
}
