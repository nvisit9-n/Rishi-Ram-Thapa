import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { generateKeyPairSync } from 'node:crypto';
import { DEFAULT_PUBLIC_MCQS, toPublicMcqQuestion } from '../src/data/knowledgeDefaults';
import { DEFAULT_MCQS } from '../api/_lib/starterMcqs';
import { validateDocumentFile } from '../src/utils/fileHelpers';
import {
  gradeMcqSubmissions,
  parseGradeSubmissions,
  toPublicMcqProjection,
  type ServerMcqAnswerRecord,
} from '../api/_lib/mcqGrading';
import {
  buildRateLimitKey,
  evaluateRateLimitWindow,
  CONTACT_RATE_LIMIT_POLICIES,
  QUIZ_GRADE_RATE_LIMIT_POLICIES,
  type RateLimitRecord,
} from '../api/_lib/rateLimit';
import {
  sanitizeAuditMetadata,
  validateClientAuditPayload,
} from '../api/_lib/auditLog';
import {
  classifyTokenVerificationError,
  extractBearerToken,
  getSupportedSecondFactorClaim,
  inspectBearerAudienceMatch,
  isDecodedTokenNonAnonymous,
  isDecodedTokenOwner,
} from '../api/_lib/auth';
import {
  classifyFirestoreError,
  getAdminApp,
  getAdminFirestore,
  getServerDatabaseIdStatus,
  getServerFirebaseConfigStatus,
} from '../api/_lib/firebaseAdmin';
import {
  BodyParseError,
  extractClientIp,
  hashIdentifier,
  isOriginAllowed,
  parseJsonBody,
  parseSafeJsonObject,
  type ApiRequestLike,
  type VercelNodeResponse,
} from '../api/_lib/http';
import contactHandler, { validateContactSubmissionBody } from '../api/contact';
import adminAuditHandler from '../api/admin/audit';
import adminSecurityStatusHandler from '../api/admin/security-status';
import adminSeedMcqsHandler from '../api/admin/seed-mcqs';
import quizQuestionsHandler from '../api/quiz/questions';
import quizGradeHandler from '../api/quiz/grade';

const FIREBASE_CREDENTIAL_ENV_KEYS = [
  'FIREBASE_SERVICE_ACCOUNT_JSON',
  'FIREBASE_PROJECT_ID',
  'FIREBASE_CLIENT_EMAIL',
  'FIREBASE_PRIVATE_KEY',
  'FIREBASE_DATABASE_ID',
  'GOOGLE_APPLICATION_CREDENTIALS',
  'FIREBASE_USE_ADC',
];

function withFirebaseCredentialEnv(values: Record<string, string>, run: () => void): void {
  const previous = new Map(
    FIREBASE_CREDENTIAL_ENV_KEYS.map((key) => [key, process.env[key]])
  );
  for (const key of FIREBASE_CREDENTIAL_ENV_KEYS) delete process.env[key];
  Object.assign(process.env, values);
  try {
    run();
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

function assert(cond: unknown, msg: string): void {
  if (!cond) {
    throw new Error(`Assertion failed: ${msg}`);
  }
}

function buildMinimalZipFile(name: string, entryNames: string[]): File {
  const chunks: number[] = [];
  const cdEntries: { nameBytes: number[]; localOffset: number }[] = [];

  for (const entryName of entryNames) {
    const localOffset = chunks.length;
    const nameBytes = Array.from(new TextEncoder().encode(entryName));
    chunks.push(
      0x50, 0x4b, 0x03, 0x04,
      0x14, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      nameBytes.length & 0xff, (nameBytes.length >> 8) & 0xff,
      0x00, 0x00,
      ...nameBytes
    );
    cdEntries.push({ nameBytes, localOffset });
  }

  const cdOffset = chunks.length;
  for (const entry of cdEntries) {
    const nLen = entry.nameBytes.length;
    const off = entry.localOffset;
    chunks.push(
      0x50, 0x4b, 0x01, 0x02,
      0x14, 0x00, 0x14, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      nLen & 0xff, (nLen >> 8) & 0xff,
      0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      off & 0xff, (off >> 8) & 0xff, (off >> 16) & 0xff, (off >> 24) & 0xff,
      ...entry.nameBytes
    );
  }
  const cdSize = chunks.length - cdOffset;
  const count = cdEntries.length;
  chunks.push(
    0x50, 0x4b, 0x05, 0x06,
    0x00, 0x00, 0x00, 0x00,
    count & 0xff, (count >> 8) & 0xff,
    count & 0xff, (count >> 8) & 0xff,
    cdSize & 0xff, (cdSize >> 8) & 0xff, (cdSize >> 16) & 0xff, (cdSize >> 24) & 0xff,
    cdOffset & 0xff, (cdOffset >> 8) & 0xff, (cdOffset >> 16) & 0xff, (cdOffset >> 24) & 0xff,
    0x00, 0x00
  );

  return new File([new Uint8Array(chunks)], name, {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

function buildCustomZipFile(
  name: string,
  entries: { name: string; flags?: number; compressed?: number; uncompressed?: number }[],
  mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
): File {
  const chunks: number[] = [];
  const cdEntries: {
    nameBytes: number[];
    localOffset: number;
    flags: number;
    compressed: number;
    uncompressed: number;
  }[] = [];

  for (const entry of entries) {
    const localOffset = chunks.length;
    const nameBytes = Array.from(new TextEncoder().encode(entry.name));
    chunks.push(
      0x50, 0x4b, 0x03, 0x04,
      0x14, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      nameBytes.length & 0xff, (nameBytes.length >> 8) & 0xff,
      0x00, 0x00,
      ...nameBytes
    );
    cdEntries.push({
      nameBytes,
      localOffset,
      flags: entry.flags ?? 0,
      compressed: entry.compressed ?? 100,
      uncompressed: entry.uncompressed ?? 200,
    });
  }

  const cdOffset = chunks.length;
  for (const entry of cdEntries) {
    const nLen = entry.nameBytes.length;
    const off = entry.localOffset;
    const f = entry.flags;
    const c = entry.compressed;
    const u = entry.uncompressed;
    chunks.push(
      0x50, 0x4b, 0x01, 0x02,
      0x14, 0x00, 0x14, 0x00,
      f & 0xff, (f >> 8) & 0xff,
      0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00,
      c & 0xff, (c >> 8) & 0xff, (c >> 16) & 0xff, (c >> 24) & 0xff,
      u & 0xff, (u >> 8) & 0xff, (u >> 16) & 0xff, (u >> 24) & 0xff,
      nLen & 0xff, (nLen >> 8) & 0xff,
      0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      off & 0xff, (off >> 8) & 0xff, (off >> 16) & 0xff, (off >> 24) & 0xff,
      ...entry.nameBytes
    );
  }
  const cdSize = chunks.length - cdOffset;
  const count = cdEntries.length;
  chunks.push(
    0x50, 0x4b, 0x05, 0x06,
    0x00, 0x00, 0x00, 0x00,
    count & 0xff, (count >> 8) & 0xff,
    count & 0xff, (count >> 8) & 0xff,
    cdSize & 0xff, (cdSize >> 8) & 0xff, (cdSize >> 16) & 0xff, (cdSize >> 24) & 0xff,
    cdOffset & 0xff, (cdOffset >> 8) & 0xff, (cdOffset >> 16) & 0xff, (cdOffset >> 24) & 0xff,
    0x00, 0x00
  );

  return new File([new Uint8Array(chunks)], name, { type: mimeType });
}

function createMockRes(): {
  res: VercelNodeResponse;
  getStatus: () => number;
  getBody: () => Record<string, unknown>;
  getHeaders: () => Map<string, string | string[]>;
} {
  let status = 200;
  let rawBody = '';
  const headers = new Map<string, string | string[]>();
  const mock = {
    get statusCode() {
      return status;
    },
    set statusCode(code: number) {
      status = code;
    },
    setHeader(name: string, value: string | string[]) {
      headers.set(name.toLowerCase(), value);
    },
    end(chunk?: string) {
      if (chunk) rawBody += chunk;
    },
  };
  return {
    res: mock as unknown as VercelNodeResponse,
    getStatus: () => status,
    getBody: () => (rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : {}),
    getHeaders: () => headers,
  };
}

function buildLegacyDocFile(name: string, includeWordStream: boolean): File {
  const bytes = new Uint8Array(512);
  bytes.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1], 0);
  if (includeWordStream) {
    bytes.set(
      [
        0x57, 0x00, 0x6f, 0x00, 0x72, 0x00, 0x64, 0x00,
        0x44, 0x00, 0x6f, 0x00, 0x63, 0x00, 0x75, 0x00,
        0x6d, 0x00, 0x65, 0x00, 0x6e, 0x00, 0x74, 0x00,
      ],
      128
    );
  }
  return new File([bytes], name, { type: 'application/msword' });
}

async function run(): Promise<void> {
  let passed = 0;
  const test = async (name: string, fn: () => Promise<void> | void) => {
    await fn();
    passed++;
    console.log(`PASS [${passed}]: ${name}`);
  };

  await test('MCQ public projection strips correctIndex and explanation completely', () => {
    const sample = DEFAULT_MCQS[0];
    const clientProjected = toPublicMcqQuestion(sample) as unknown as Record<string, unknown>;
    assert(!('correctIndex' in clientProjected), 'client projection omits correctIndex');
    assert(!('explanation' in clientProjected), 'client projection omits explanation');

    const serverProjected = toPublicMcqProjection(
      sample as unknown as Record<string, unknown>,
      sample.id
    ) as unknown as Record<string, unknown>;
    assert(serverProjected !== null, 'server projection succeeds for published question');
    assert(!('correctIndex' in serverProjected), 'server projection omits correctIndex');
    assert(!('explanation' in serverProjected), 'server projection omits explanation');

    const draftProjected = toPublicMcqProjection(
      { ...(sample as unknown as Record<string, unknown>), status: 'draft' },
      sample.id
    );
    assert(draftProjected === null, 'draft MCQ never projected publicly');
  });

  await test('Server MCQ grading validates submissions and computes authoritative score', () => {
    const badRange = parseGradeSubmissions({ questionId: 'mcq-1', selectedIndex: 4 });
    assert(!badRange.ok, 'rejects out-of-range option index');

    const badFloat = parseGradeSubmissions({ questionId: 'mcq-1', selectedIndex: 1.5 });
    assert(!badFloat.ok, 'rejects non-integer option index');

    const duplicate = parseGradeSubmissions({
      answers: [
        { questionId: 'mcq-1', selectedIndex: 0 },
        { questionId: 'mcq-1', selectedIndex: 1 },
      ],
    });
    assert(!duplicate.ok, 'rejects duplicate questionId');

    const valid = parseGradeSubmissions({
      answers: [
        { questionId: DEFAULT_MCQS[0].id, selectedIndex: DEFAULT_MCQS[0].correctIndex },
        { questionId: DEFAULT_MCQS[1].id, selectedIndex: (DEFAULT_MCQS[1].correctIndex + 1) % 4 },
      ],
    });
    assert(valid.ok && valid.submissions.length === 2, 'accepts valid batch submission');

    const answerMap = new Map<string, ServerMcqAnswerRecord>(
      DEFAULT_MCQS.map((q) => [
        q.id,
        {
          id: q.id,
          correctIndex: q.correctIndex,
          explanation: q.explanation,
          referenceLabel: q.referenceLabel,
          status: q.status,
        },
      ])
    );

    const graded = gradeMcqSubmissions(valid.submissions, answerMap);
    assert(graded.ok && graded.summary !== undefined, 'grading succeeds');
    assert(graded.summary!.score === 1 && graded.summary!.total === 2, 'accurate 1/2 score');
    assert(graded.summary!.accuracyPct === 50, 'accurate 50%');
    assert(graded.summary!.results[0].correct === true, 'first answer marked correct');
    assert(graded.summary!.results[1].correct === false, 'second answer marked incorrect');
    assert(graded.summary!.results[0].explanation.length > 0, 'explanation returned only after grading');

    const missing = gradeMcqSubmissions([{ questionId: 'mcq-missing', selectedIndex: 0 }], answerMap);
    assert(!missing.ok && missing.missingIds?.includes('mcq-missing'), 'missing question rejected');
  });

  await test('Rate-limit HMAC honors the configured Vercel compatibility secret', () => {
    const previousHmac = process.env.RATE_LIMIT_HMAC_SECRET;
    const previousAlias = process.env.RATE_LIMIT_HASH_SECRET;
    const previousFirebaseKey = process.env.FIREBASE_PRIVATE_KEY;
    try {
      delete process.env.RATE_LIMIT_HMAC_SECRET;
      delete process.env.FIREBASE_PRIVATE_KEY;
      process.env.RATE_LIMIT_HASH_SECRET = 'test-secret-one';
      const first = hashIdentifier('contact', 'User@Example.com');
      process.env.RATE_LIMIT_HASH_SECRET = 'test-secret-two';
      const second = hashIdentifier('contact', 'User@Example.com');
      assert(first !== second, 'changing RATE_LIMIT_HASH_SECRET changes the HMAC digest');
      assert(!first.includes('User@Example.com'), 'HMAC digest never contains the raw identifier');
    } finally {
      if (previousHmac === undefined) delete process.env.RATE_LIMIT_HMAC_SECRET;
      else process.env.RATE_LIMIT_HMAC_SECRET = previousHmac;
      if (previousAlias === undefined) delete process.env.RATE_LIMIT_HASH_SECRET;
      else process.env.RATE_LIMIT_HASH_SECRET = previousAlias;
      if (previousFirebaseKey === undefined) delete process.env.FIREBASE_PRIVATE_KEY;
      else process.env.FIREBASE_PRIVATE_KEY = previousFirebaseKey;
    }
  });

  await test('Shared rate limiter enforces burst, hourly limits, and window reset with hashed keys', () => {
    const keyA = buildRateLimitKey('contact_ip_hour', '203.0.113.10');
    const keyB = buildRateLimitKey('contact_ip_hour', '203.0.113.10');
    assert(keyA === keyB, 'rate limit key is deterministic');
    assert(!keyA.includes('203.0.113.10'), 'raw IP is never stored in key');

    const t0 = 1_700_000_000_000;
    const policy = CONTACT_RATE_LIMIT_POLICIES.ipHourly; // 5 / hour
    let record: RateLimitRecord | null = null;
    for (let i = 0; i < 5; i++) {
      const step = evaluateRateLimitWindow(record, policy, t0 + i * 1000);
      assert(step.result.allowed === true, `request ${i + 1} allowed`);
      record = step.nextRecord;
    }

    const blocked = evaluateRateLimitWindow(record, policy, t0 + 10_000);
    assert(!blocked.result.allowed && blocked.result.retryAfterSeconds > 0, '6th request blocked with retryAfter');

    const afterReset = evaluateRateLimitWindow(record, policy, t0 + policy.windowMs + 1);
    assert(afterReset.result.allowed && afterReset.result.remaining === 4, 'window resets cleanly after expiry');
  });

  await test('Contact API validation blocks honeypot, bad emails, short messages, and control chars', () => {
    const bot = validateContactSubmissionBody({
      senderName: 'Bot',
      senderEmail: 'bot@example.com',
      subject: 'Spam',
      inquiryType: 'General',
      message: 'Buy links now!',
      contact_aux_x9k2: 'http://spam.example',
    });
    assert(!bot.ok && bot.honeypotTriggered === true, 'honeypot blocks automated submission');

    const badEmail = validateContactSubmissionBody({
      senderName: 'User',
      senderEmail: 'not-valid',
      subject: 'Hi',
      message: 'Hello world',
    });
    assert(!badEmail.ok, 'invalid email rejected');

    const ok = validateContactSubmissionBody({
      senderName: '  Rishi\u0000 Thapa  ',
      senderEmail: 'USER@Example.com',
      subject: 'Branding Brief',
      inquiryType: 'Graphic Design / Branding Commission',
      message: 'Interested in collaborating on an editorial report.',
    });
    assert(ok.ok && ok.data !== undefined, 'valid submission passes');
    assert(ok.data!.senderName === 'Rishi Thapa', 'control chars stripped');
    assert(ok.data!.senderEmail === 'user@example.com', 'email normalized');
  });

  await test('Audit log validator enforces allowlist and redacts secret-bearing metadata keys', () => {
    const badAction = validateClientAuditPayload({
      action: 'drop_database',
      target: 'prod',
      status: 'PASS',
    });
    assert(!badAction.ok, 'unknown audit action rejected');

    const good = validateClientAuditPayload({
      action: 'database_backup_downloaded',
      target: '20 records · 12 KB',
      status: 'PASS',
      metadata: {
        totalRecords: 20,
        idToken: 'SECRET_SHOULD_DROP',
        apiKey: 'SECRET_SHOULD_DROP',
        safeNote: 'ok',
      },
    });
    assert(good.ok && good.metadata !== undefined, 'allowlisted audit action accepted');
    assert(!('idToken' in good.metadata!), 'idToken stripped from audit metadata');
    assert(!('apiKey' in good.metadata!), 'apiKey stripped from audit metadata');
    assert(good.metadata!.totalRecords === 20, 'safe numeric metadata retained');

    const directRedacted = sanitizeAuditMetadata({ password: 'abc', sessionCookie: 'xyz', count: 3 });
    assert(Object.keys(directRedacted).length === 1 && directRedacted.count === 3, 'secret keys dropped');
  });

  await test('Owner auth check requires verified email, exact email, and matching UID when configured', () => {
    assert(
      !isDecodedTokenOwner(
        { uid: 'u1', email: 'nvisit9@gmail.com', email_verified: false },
        'nvisit9@gmail.com',
        'u1'
      ),
      'unverified email rejected'
    );
    assert(
      !isDecodedTokenOwner(
        { uid: 'u1', email: 'attacker@gmail.com', email_verified: true },
        'nvisit9@gmail.com',
        'u1'
      ),
      'non-owner email rejected'
    );
    assert(
      !isDecodedTokenOwner(
        { uid: 'u-other', email: 'nvisit9@gmail.com', email_verified: true },
        'nvisit9@gmail.com',
        'u-expected'
      ),
      'mismatched UID rejected when FIREBASE_OWNER_UID set'
    );
    assert(
      isDecodedTokenOwner(
        { uid: 'u-expected', email: 'nvisit9@gmail.com', email_verified: true },
        'nvisit9@gmail.com',
        'u-expected'
      ),
      'verified matching owner accepted'
    );
  });

  await test('Admin MFA accepts only TOTP second-factor claims', () => {
    assert(getSupportedSecondFactorClaim({ sign_in_second_factor: 'phone' }) === null, 'phone MFA rejected for owner/admin access');
    assert(getSupportedSecondFactorClaim({ sign_in_second_factor: 'totp' }) === 'totp', 'TOTP MFA accepted');
    assert(getSupportedSecondFactorClaim({ sign_in_second_factor: 'password' }) === null, 'primary factor is not MFA');
    assert(getSupportedSecondFactorClaim({ sign_in_second_factor: 'sms' }) === null, 'unsupported factor rejected');
    assert(getSupportedSecondFactorClaim({}) === null, 'missing MFA claim rejected');
    assert(getSupportedSecondFactorClaim(null) === null, 'missing Firebase claim object rejected');
  });

  await test('Quiz identity accepts authenticated providers and rejects anonymous or malformed tokens', () => {
    assert(
      isDecodedTokenNonAnonymous({ uid: 'student-1', firebase: { sign_in_provider: 'password' } }),
      'password account accepted'
    );
    assert(
      isDecodedTokenNonAnonymous({ uid: 'student-2', firebase: { sign_in_provider: 'google.com' } }),
      'federated account accepted'
    );
    assert(
      !isDecodedTokenNonAnonymous({ uid: 'anonymous-1', firebase: { sign_in_provider: 'anonymous' } }),
      'anonymous account rejected'
    );
    assert(
      !isDecodedTokenNonAnonymous({ uid: 'missing-provider', firebase: {} }),
      'missing sign-in provider rejected'
    );
    assert(
      !isDecodedTokenNonAnonymous({ uid: '', firebase: { sign_in_provider: 'password' } }),
      'missing UID rejected'
    );
  });

  await test('HTTP CORS allowlist and safe JSON parser reject untrusted origins and prototype pollution', () => {
    assert(isOriginAllowed('https://www.rishiramthapa.com.np'), 'production origin allowed');
    assert(isOriginAllowed('https://rishi-ram-thapa-abc123.vercel.app'), 'scoped vercel preview allowed');
    assert(!isOriginAllowed('https://evil.example.com'), 'arbitrary origin rejected');
    assert(!isOriginAllowed('https://rishi-ram-thapa.evil.com'), 'lookalike origin rejected');

    let caughtProto = false;
    try {
      parseSafeJsonObject('{"__proto__":{"admin":true}}');
    } catch (err) {
      caughtProto = err instanceof BodyParseError;
    }
    assert(caughtProto, '__proto__ payload rejected');

    let caughtUnicode = false;
    try {
      parseSafeJsonObject('{"\\u005f_proto__":{"admin":true}}');
    } catch (err) {
      caughtUnicode = err instanceof BodyParseError;
    }
    assert(caughtUnicode, 'unicode-escaped prototype key rejected');
  });

  await test('Hardened validateDocumentFile rejects fake DOCX, non-Word DOC, and late scripts in TXT', async () => {
    const fakeDocx = buildMinimalZipFile('notes.docx', ['evil.txt']);
    assert(!(await validateDocumentFile(fakeDocx)).valid, 'generic ZIP masquerading as DOCX rejected');

    const validDocx = buildMinimalZipFile('notes.docx', ['[Content_Types].xml', 'word/document.xml']);
    assert((await validateDocumentFile(validDocx)).valid, 'valid Word OOXML DOCX accepted');

    const fakeDoc = buildLegacyDocFile('notes.doc', false);
    assert(!(await validateDocumentFile(fakeDoc)).valid, 'non-Word OLE2 DOC rejected');

    const validDoc = buildLegacyDocFile('notes.doc', true);
    assert((await validateDocumentFile(validDoc)).valid, 'valid Word OLE2 DOC accepted');

    const lateScriptTxt = new File(
      [`${'Valid study notes line.\n'.repeat(300)}<script>alert(1)</script>`],
      'notes.txt',
      { type: 'text/plain' }
    );
    assert(!(await validateDocumentFile(lateScriptTxt)).valid, 'late <script> beyond 4096 bytes rejected');

    const nulTxt = new File([new Uint8Array([0x48, 0x69, 0x00, 0x21])], 'notes.txt', {
      type: 'text/plain',
    });
    assert(!(await validateDocumentFile(nulTxt)).valid, 'NUL byte in TXT rejected');

    const cleanTxt = new File(['नेपाल राष्ट्र बैंक अध्ययन नोट\nClean text.\n'], 'notes.txt', {
      type: 'text/plain',
    });
    assert((await validateDocumentFile(cleanTxt)).valid, 'valid UTF-8 TXT accepted');
  });

  await test('Starter public MCQs contain zero answer keys and cannot be forged via client audit allowlist', () => {
    assert(DEFAULT_PUBLIC_MCQS.length === DEFAULT_MCQS.length, 'public and server starter MCQ counts match');
    for (let i = 0; i < DEFAULT_PUBLIC_MCQS.length; i++) {
      const pub = DEFAULT_PUBLIC_MCQS[i] as unknown as Record<string, unknown>;
      assert(pub.id === DEFAULT_MCQS[i].id, 'starter MCQ ID parity maintained');
      assert(!('correctIndex' in pub), 'starter public MCQ omits correctIndex');
      assert(!('explanation' in pub), 'starter public MCQ omits explanation');
    }
    const forgedSeed = validateClientAuditPayload({
      action: 'mcq_starter_seeded',
      target: 'mcq_public',
      status: 'PASS',
    });
    assert(!forgedSeed.ok, 'server-only mcq_starter_seeded action rejected from client audit API');
  });

  await test('Hardened validateDocumentFile blocks MIME mismatch, encrypted DOCX, zip-slip, and zip bombs', async () => {
    const mismatch = buildCustomZipFile(
      'notes.docx',
      [{ name: '[Content_Types].xml' }, { name: 'word/document.xml' }],
      'text/plain'
    );
    assert(!(await validateDocumentFile(mismatch)).valid, 'MIME/extension mismatch rejected');

    const encrypted = buildCustomZipFile('secret.docx', [
      { name: '[Content_Types].xml', flags: 0x0001 },
      { name: 'word/document.xml' },
    ]);
    assert(!(await validateDocumentFile(encrypted)).valid, 'encrypted DOCX entry rejected');

    const zipSlip = buildCustomZipFile('slip.docx', [
      { name: '[Content_Types].xml' },
      { name: 'word/document.xml' },
      { name: '../evil.xml' },
    ]);
    assert(!(await validateDocumentFile(zipSlip)).valid, 'zip-slip path rejected');

    const ratioBomb = buildCustomZipFile('bomb.docx', [
      { name: '[Content_Types].xml', compressed: 100, uncompressed: 500_000 },
      { name: 'word/document.xml' },
    ]);
    assert(!(await validateDocumentFile(ratioBomb)).valid, 'high compression ratio zip bomb rejected');
  });

  await test('Contact API handler enforces CORS, HTTP methods, body limits, content type, and fail-closed 503', async () => {
    const badOrigin = createMockRes();
    await contactHandler(
      { method: 'POST', headers: { origin: 'https://evil.example.com' } },
      badOrigin.res
    );
    assert(badOrigin.getStatus() === 403, 'unauthorized origin returns 403');
    assert(
      badOrigin.getHeaders().get('cache-control') === 'no-store, max-age=0',
      'no-store cache header applied'
    );

    const badMethod = createMockRes();
    await contactHandler(
      { method: 'GET', headers: { origin: 'https://www.rishiramthapa.com.np' } },
      badMethod.res
    );
    assert(badMethod.getStatus() === 405, 'GET on contact API returns 405');

    const unconfigured = createMockRes();
    await contactHandler(
      { method: 'POST', headers: { origin: 'https://www.rishiramthapa.com.np' } },
      unconfigured.res
    );
    assert(unconfigured.getStatus() === 503, 'unconfigured Admin SDK fails closed with 503');

    let caughtOversized = false;
    try {
      await parseJsonBody(
        {
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ message: 'x'.repeat(20_000) }),
        } as ApiRequestLike,
        16_384
      );
    } catch (err) {
      caughtOversized = err instanceof BodyParseError && err.statusCode === 413;
    }
    assert(caughtOversized, 'oversized JSON body returns 413');

    let caughtMime = false;
    try {
      await parseJsonBody(
        {
          headers: { 'content-type': 'text/plain' },
          body: '{"a":1}',
        } as ApiRequestLike,
        16_384
      );
    } catch (err) {
      caughtMime = err instanceof BodyParseError && err.statusCode === 415;
    }
    assert(caughtMime, 'non-JSON content-type returns 415');
  });

  await test('Admin-only API endpoints reject unauthenticated requests and untrusted origins', async () => {
    const handlers = [
      { name: 'audit GET', fn: adminAuditHandler, method: 'GET' },
      { name: 'audit POST', fn: adminAuditHandler, method: 'POST' },
      { name: 'audit DELETE', fn: adminAuditHandler, method: 'DELETE' },
      { name: 'security-status GET', fn: adminSecurityStatusHandler, method: 'GET' },
      { name: 'seed-mcqs POST', fn: adminSeedMcqsHandler, method: 'POST' },
    ];
    for (const item of handlers) {
      const mock = createMockRes();
      await item.fn(
        { method: item.method, headers: { origin: 'https://www.rishiramthapa.com.np' } },
        mock.res
      );
      const status = mock.getStatus();
      assert(
        item.method === 'DELETE' ? status === 405 : status === 401 || status === 503,
        `${item.name} denied cleanly (got ${status})`
      );
    }
  });

  await test('extractClientIp resists spoofed X-Forwarded-For and prefers trusted edge headers', () => {
    assert(
      extractClientIp({
        headers: {
          'x-vercel-forwarded-for': '203.0.113.10',
          'x-forwarded-for': '1.2.3.4, 5.6.7.8',
        },
      }) === '203.0.113.10',
      'prefers x-vercel-forwarded-for over x-forwarded-for'
    );
    assert(
      extractClientIp({
        headers: {
          'x-real-ip': '198.51.100.7',
          'x-forwarded-for': '1.2.3.4',
        },
      }) === '198.51.100.7',
      'prefers x-real-ip over x-forwarded-for'
    );
    assert(
      extractClientIp({
        headers: {
          'x-forwarded-for': 'spoofed-value, 1.2.3.4, 203.0.113.99',
        },
      }) === '203.0.113.99',
      'uses rightmost valid IP from x-forwarded-for'
    );
    assert(
      extractClientIp({
        headers: { 'x-real-ip': 'not-an-ip;drop' },
        socket: { remoteAddress: '127.0.0.1' },
      }) === '127.0.0.1',
      'rejects malformed IP header and falls back safely'
    );
  });

  await test('Quiz grading rejects missing authentication before accessing answer storage', async () => {
    const mock = createMockRes();
    await quizGradeHandler(
      {
        method: 'POST',
        headers: { origin: 'https://www.rishiramthapa.com.np' },
        body: { answers: [{ questionId: 'sample-question', selectedIndex: 0 }] },
      },
      mock.res
    );
    assert(mock.getStatus() === 401, 'missing bearer token rejected with 401');
    assert(mock.getBody().ok === false, 'unauthenticated response never contains grading results');
    assert(!Array.isArray(mock.getBody().results), 'answer key results are not returned to anonymous callers');
  });

  await test('Quiz API endpoints enforce CORS, HTTP methods, and fail-closed 503', async () => {
    const cases = [
      { name: 'questions bad origin', fn: quizQuestionsHandler, method: 'GET', origin: 'https://evil.example.com', expected: 403 },
      { name: 'questions POST', fn: quizQuestionsHandler, method: 'POST', origin: 'https://www.rishiramthapa.com.np', expected: 405 },
      { name: 'questions unconfigured', fn: quizQuestionsHandler, method: 'GET', origin: 'https://www.rishiramthapa.com.np', expected: 503 },
      { name: 'grade bad origin', fn: quizGradeHandler, method: 'POST', origin: 'https://evil.example.com', expected: 403 },
      { name: 'grade GET', fn: quizGradeHandler, method: 'GET', origin: 'https://www.rishiramthapa.com.np', expected: 405 },
      { name: 'grade requires authentication before config lookup', fn: quizGradeHandler, method: 'POST', origin: 'https://www.rishiramthapa.com.np', expected: 401 },
    ];
    for (const c of cases) {
      const mock = createMockRes();
      await c.fn({ method: c.method, headers: { origin: c.origin } }, mock.res);
      assert(mock.getStatus() === c.expected, `${c.name} returned ${mock.getStatus()} (expected ${c.expected})`);
    }
  });

  const generatedKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey
    .export({ format: 'pem', type: 'pkcs8' })
    .toString();
  const account = {
    project_id: 'security-test-project',
    client_email: 'firebase-adminsdk-test@example.iam.gserviceaccount.com',
    private_key: generatedKey,
  };

  await test('Firebase Admin accepts escaped and actual PEM newlines', () => {
    withFirebaseCredentialEnv(
      {
        FIREBASE_PROJECT_ID: 'security-test-project',
        FIREBASE_CLIENT_EMAIL: account.client_email,
        FIREBASE_PRIVATE_KEY: generatedKey.replace(/\n/g, '\\n'),
      },
      () => {
        assert(
          getServerFirebaseConfigStatus().credentialSource === 'service_account_env',
          'escaped newline service-account key validates'
        );
      }
    );
    withFirebaseCredentialEnv(
      {
        FIREBASE_PROJECT_ID: 'security-test-project',
        FIREBASE_CLIENT_EMAIL: account.client_email,
        FIREBASE_PRIVATE_KEY: generatedKey,
        FIREBASE_DATABASE_ID: 'secondary-db',
      },
      () => {
        const status = getServerFirebaseConfigStatus();
        assert(status.credentialSource === 'service_account_env', 'actual PEM newlines validate');
        assert(status.databaseId === 'secondary-db', 'configured database ID is preserved');
      }
    );
  });

  await test('Firebase Admin validates service-account JSON in both newline formats', () => {
    for (const privateKey of [
      generatedKey,
      generatedKey.replace(/\n/g, '\\n'),
    ]) {
      withFirebaseCredentialEnv(
        { FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({ ...account, private_key: privateKey }) },
        () => {
          const status = getServerFirebaseConfigStatus();
          assert(status.configured, 'valid service-account JSON is accepted');
          assert(status.credentialSource === 'service_account_json', 'JSON credential source is reported');
          assert(status.projectIdPresent, 'project ID is detected');
        }
      );
    }
  });

  await test('Firebase Admin rejects conflicting configured and credential project IDs', () => {
    withFirebaseCredentialEnv(
      {
        FIREBASE_PROJECT_ID: 'different-project',
        FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify(account),
      },
      () => {
        const status = getServerFirebaseConfigStatus();
        assert(!status.configured, 'mismatched project ID is rejected');
        assert(status.credentialSource === 'none', 'invalid credential source is not exposed');
      }
    );
  });

  await test('Firebase Admin fails closed for missing, malformed, or incomplete credentials', () => {
    withFirebaseCredentialEnv({}, () => {
      const status = getServerFirebaseConfigStatus();
      assert(!status.configured && status.credentialSource === 'none', 'missing credentials are unconfigured');
      assert(getAdminApp() === null, 'missing credentials do not initialize an app');
    });
    withFirebaseCredentialEnv(
      {
        FIREBASE_SERVICE_ACCOUNT_JSON: '{"private_key":"PRIVATE_KEY_SENTINEL"',
        FIREBASE_PROJECT_ID: 'security-test-project',
        FIREBASE_CLIENT_EMAIL: account.client_email,
        FIREBASE_PRIVATE_KEY: generatedKey,
      },
      () => {
        assert(
          !getServerFirebaseConfigStatus().configured,
          'malformed JSON does not fall back to separate credentials'
        );
      }
    );
    withFirebaseCredentialEnv(
      {
        FIREBASE_PROJECT_ID: 'security-test-project',
        FIREBASE_CLIENT_EMAIL: account.client_email,
        FIREBASE_PRIVATE_KEY: 'not-a-private-key',
      },
      () => {
        assert(!getServerFirebaseConfigStatus().configured, 'invalid PEM is rejected');
      }
    );
    withFirebaseCredentialEnv(
      {
        FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({
          project_id: account.project_id,
          private_key: generatedKey,
        }),
      },
      () => {
        assert(!getServerFirebaseConfigStatus().configured, 'missing client email is rejected');
      }
    );
  });

  await test('Firebase Admin configuration status never exposes service-account secrets', () => {
    const secretMarker = 'PRIVATE_KEY_SENTINEL_DO_NOT_LEAK';
    withFirebaseCredentialEnv(
      {
        FIREBASE_SERVICE_ACCOUNT_JSON: `{"private_key":"${secretMarker}"}`,
      },
      () => {
        const statusText = JSON.stringify(getServerFirebaseConfigStatus());
        assert(!statusText.includes(secretMarker), 'credential status omits secret material');
        assert(getAdminApp() === null, 'invalid credentials do not initialize an app');
      }
    );
  });

  await test('Firebase Admin initialization reuses the same app instance', () => {
    withFirebaseCredentialEnv(
      { FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify(account) },
      () => {
        const first = getAdminApp();
        const second = getAdminApp();
        assert(first !== null, 'valid credentials initialize Firebase Admin');
        assert(first === second, 'subsequent calls reuse the initialized app');
      }
    );
  });

  await test('extractBearerToken rejects whitespace/non-JWT garbage and accepts valid 3-segment JWT', () => {
    const validJwt = 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJhdWQiOiJyaXNoaS1wb3J0Zm9saW8tc3RhZ2luZyJ9.c2lnbmF0dXJlMTIzNDU2Nzg';
    assert(
      extractBearerToken({ headers: { authorization: `Bearer ${validJwt}` } }) === validJwt,
      'valid 3-segment base64url JWT accepted'
    );
    assert(
      extractBearerToken({ headers: { authorization: `Bearer ${validJwt} extra` } }) === '',
      'trailing whitespace/extra token rejected'
    );
    assert(
      extractBearerToken({ headers: { authorization: 'Bearer not-a-jwt-token-at-all-123456' } }) === '',
      'non-JWT bearer string rejected before verifyIdToken'
    );
    assert(
      extractBearerToken({ headers: { authorization: `Basic ${validJwt}` } }) === '',
      'non-Bearer scheme rejected'
    );
  });

  await test('classifyTokenVerificationError & inspectBearerAudienceMatch diagnose auth/argument-error safely', () => {
    const audErr = {
      code: 'auth/argument-error',
      name: 'FirebaseAuthError',
      message: 'Firebase ID token has incorrect "aud" (audience) claim. Expected "proj-a" but got "proj-b".',
    };
    const audDiag = classifyTokenVerificationError(audErr);
    assert(audDiag.failureCategory === 'project_audience_mismatch', 'detects aud mismatch');
    assert(!JSON.stringify(audDiag).includes('proj-a') && !JSON.stringify(audDiag).includes('proj-b'), 'never leaks project IDs');

    const issDiag = classifyTokenVerificationError({
      code: 'auth/argument-error',
      message: 'Firebase ID token has incorrect "iss" (issuer) claim.',
    });
    assert(issDiag.failureCategory === 'project_issuer_mismatch', 'detects iss mismatch');

    const kidDiag = classifyTokenVerificationError({
      code: 'auth/argument-error',
      message: 'Firebase ID token has no "kid" claim.',
    });
    assert(kidDiag.failureCategory === 'wrong_token_type_or_missing_kid', 'detects missing kid/custom token');

    const revokedDiag = classifyTokenVerificationError({ code: 'auth/id-token-revoked' });
    assert(revokedDiag.failureCategory === 'token_revoked', 'detects revoked token');

    const expiredDiag = classifyTokenVerificationError({ code: 'auth/id-token-expired' });
    assert(expiredDiag.failureCategory === 'token_expired', 'detects expired token');

    const h = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'k1' })).toString('base64url');
    const pMatch = Buffer.from(JSON.stringify({ aud: 'rishi-portfolio-staging' })).toString('base64url');
    assert(
      inspectBearerAudienceMatch(`${h}.${pMatch}.sig12345678`, 'rishi-portfolio-staging') === 'match',
      'audience match detected'
    );
    assert(
      inspectBearerAudienceMatch(`${h}.${pMatch}.sig12345678`, 'plasma-tribute-kf6jr') === 'mismatch',
      'audience mismatch detected without leaking claim value'
    );
    assert(
      inspectBearerAudienceMatch('garbage-token', 'rishi-portfolio-staging') === 'malformed',
      'malformed token reported safely'
    );
  });

  await test('Database ID validation rejects bare "default" and classifyFirestoreError diagnoses 5 NOT_FOUND', () => {
    const prevDb = process.env.FIREBASE_DATABASE_ID;
    try {
      delete process.env.FIREBASE_DATABASE_ID;
      assert(getServerDatabaseIdStatus().valid === true && getServerDatabaseIdStatus().mode === 'default', 'unset DB resolves to (default)');

      process.env.FIREBASE_DATABASE_ID = '(default)';
      assert(getServerDatabaseIdStatus().valid === true && getServerDatabaseIdStatus().mode === 'default', '(default) valid');

      process.env.FIREBASE_DATABASE_ID = 'default';
      assert(getServerDatabaseIdStatus().valid === false && getServerDatabaseIdStatus().mode === 'invalid', 'bare "default" rejected');
      assert(getServerFirebaseConfigStatus().databaseIdValid === false, 'reports databaseIdValid=false even when credentials missing');

      withFirebaseCredentialEnv(
        { FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify(account) },
        () => {
          process.env.FIREBASE_DATABASE_ID = 'default';
          const status = getServerFirebaseConfigStatus();
          assert(status.credentialIssue === 'invalid_database_id', 'reports invalid_database_id issue when credentials valid');
          assert(status.configured === false && status.databaseIdValid === false, 'marks server config unconfigured on invalid DB ID');
          assert(getAdminFirestore() === null, 'getAdminFirestore fails closed on invalid database ID');
        }
      );

      process.env.FIREBASE_DATABASE_ID = 'abc';
      assert(getServerDatabaseIdStatus().valid === false, '3-character database ID rejected');

      process.env.FIREBASE_DATABASE_ID = 'abcd';
      assert(getServerDatabaseIdStatus().valid === true, '4-character database ID accepted');

      process.env.FIREBASE_DATABASE_ID = 'a' + 'b'.repeat(61) + '1';
      assert(getServerDatabaseIdStatus().valid === true, '63-character database ID accepted');

      process.env.FIREBASE_DATABASE_ID = 'a' + 'b'.repeat(62) + '1';
      assert(getServerDatabaseIdStatus().valid === false, '64-character database ID rejected');

      process.env.FIREBASE_DATABASE_ID = 'staging-db-01';
      assert(getServerDatabaseIdStatus().valid === true && getServerDatabaseIdStatus().mode === 'named', 'valid named DB accepted');

      const notFound = classifyFirestoreError({ code: 5, message: '5 NOT_FOUND: Database projects/secret/databases/x does not exist' });
      assert(notFound.errorCategory === 'database_not_found', 'classifies gRPC 5 NOT_FOUND');
      assert(!JSON.stringify(notFound).includes('secret'), 'never leaks project path in Firestore diagnostics');

      assert(classifyFirestoreError({ code: 7 }).errorCategory === 'permission_denied', 'classifies 7 PERMISSION_DENIED');
      assert(classifyFirestoreError({ code: 16 }).errorCategory === 'unauthenticated', 'classifies 16 UNAUTHENTICATED');
      assert(classifyFirestoreError({ code: 14 }).errorCategory === 'unavailable', 'classifies 14 UNAVAILABLE');
      assert(classifyFirestoreError({ code: 8 }).errorCategory === 'resource_exhausted', 'classifies 8 RESOURCE_EXHAUSTED');
      assert(classifyFirestoreError({ code: 'secret/path' }).errorCode === 'unknown', 'rejects arbitrary error-code strings');
      assert(classifyFirestoreError({ code: 99 }).errorCode === 'unknown', 'rejects out-of-range gRPC codes');
      assert(classifyFirestoreError({ code: 5.5 }).errorCode === 'unknown', 'rejects fractional gRPC codes');
    } finally {
      if (prevDb === undefined) delete process.env.FIREBASE_DATABASE_ID;
      else process.env.FIREBASE_DATABASE_ID = prevDb;
    }
  });

  await test('Quiz grading defines both IP and per-UID rate-limit policies', () => {
    assert(QUIZ_GRADE_RATE_LIMIT_POLICIES.ipMinute.maxRequests > 0, 'IP minute limit set');
    assert(QUIZ_GRADE_RATE_LIMIT_POLICIES.ipHourly.maxRequests > 0, 'IP hourly limit set');
    assert(QUIZ_GRADE_RATE_LIMIT_POLICIES.uidMinute.maxRequests > 0, 'UID minute limit set');
    assert(QUIZ_GRADE_RATE_LIMIT_POLICIES.uidHourly.maxRequests > 0, 'UID hourly limit set');
    assert(
      QUIZ_GRADE_RATE_LIMIT_POLICIES.uidMinute.scope !== QUIZ_GRADE_RATE_LIMIT_POLICIES.ipMinute.scope,
      'UID and IP scopes are distinct'
    );
  });

  await test('firebase-admin & jwks-rsa load under CJS without require(esm) and api/tsconfig typeRoots resolves @types/node', () => {
    const probe = `
      const crypto = require('node:crypto');
      require('firebase-admin/app');
      require('firebase-admin/auth');
      require('firebase-admin/firestore');
      require('firebase-admin/app-check');
      const jwksRsa = require('jwks-rsa');
      const { retrieveSigningKeys } = require('jwks-rsa/src/utils.js');
      const jose = require(require.resolve('jose', { paths: [require.resolve('jwks-rsa')] }));
      if (typeof jwksRsa !== 'function') throw new Error('jwks-rsa export invalid');
      (async () => {
        const rsa = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
        const ec = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
        const keys = await retrieveSigningKeys([
          { ...rsa.publicKey.export({ format: 'jwk' }), kid: 'rsa-test', use: 'sig', alg: 'RS256' },
          { ...ec.publicKey.export({ format: 'jwk' }), kid: 'ec-test', use: 'sig', alg: 'ES256' },
        ]);
        if (keys.length !== 2 || !keys.every((k) => k.getPublicKey().includes('BEGIN PUBLIC KEY'))) {
          throw new Error('retrieveSigningKeys failed to export PEM keys');
        }
        const h = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'rsa-test' })).toString('base64url');
        const p = Buffer.from(JSON.stringify({ sub: 'u1' })).toString('base64url');
        const decoded = jose.decodeJwt(h + '.' + p + '.sig');
        if (decoded.sub !== 'u1') throw new Error('decodeJwt failed');
      })().catch((e) => { console.error(e); process.exit(1); });
    `;
    execFileSync(process.execPath, ['--no-experimental-require-module', '-e', probe], {
      cwd: process.cwd(),
      stdio: 'pipe',
    });

    const apiTsconfig = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'api/tsconfig.json'), 'utf8')
    );
    const roots = apiTsconfig.compilerOptions?.typeRoots || [];
    assert(
      roots.some((r) => fs.existsSync(path.resolve(process.cwd(), 'api', r, 'node/package.json'))),
      'api/tsconfig.json typeRoots resolves @types/node'
    );
  });

  console.log(`\nALL SECURITY REMEDIATION TESTS PASSED: ${passed}/${passed}`);
}

void run().catch((err) => {
  console.error(err);
  process.exit(1);
});
