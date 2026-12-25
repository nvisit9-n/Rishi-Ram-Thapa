/**
 * Idempotent migration script: splits legacy `mcqs` documents into:
 *   - `mcq_public/{id}`  (question/options/topic/difficulty/referenceLabel/status — NO answer keys)
 *   - `mcq_answers/{id}` (correctIndex/explanation/referenceLabel/status — owner/server-only)
 *
 * Legacy `mcqs/{id}` documents are NEVER deleted by this script so rollback is instant.
 *
 * Usage (Staging first!):
 *   FIREBASE_PROJECT_ID=rishi-portfolio-staging \
 *   FIREBASE_DATABASE_ID="(default)" \
 *   GOOGLE_APPLICATION_CREDENTIALS=/path/to/staging-sa.json \
 *     npx tsx scripts/migrate-mcqs-split.ts            # DRY RUN (default, 0 writes)
 *
 *   ... npx tsx scripts/migrate-mcqs-split.ts --apply  # Apply idempotent split writes
 *   ... npx tsx scripts/migrate-mcqs-split.ts --verify # Verify counts & answer parity
 */
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminFirestore, getServerDatabaseId } from '../api/_lib/firebaseAdmin.js';

const args = new Set(process.argv.slice(2));
const apply = args.has('--apply');
const verifyOnly = args.has('--verify');
const allowProduction = args.has('--allow-production-explicit');

async function main(): Promise<void> {
  const projectId = (process.env.FIREBASE_PROJECT_ID || '').trim();
  const databaseId = getServerDatabaseId();

  if (!projectId) {
    console.error('ABORT: Set FIREBASE_PROJECT_ID explicitly (never runs against an implicit project).');
    process.exit(1);
  }
  if (projectId === 'plasma-tribute-kf6jr' && !allowProduction) {
    console.error(
      'ABORT: Refusing to run against Production project (plasma-tribute-kf6jr) without --allow-production-explicit.'
    );
    process.exit(1);
  }

  const db = getAdminFirestore();
  if (!db) {
    console.error(
      'ABORT: Server Firebase Admin credentials are not configured (set FIREBASE_SERVICE_ACCOUNT_JSON, individual env vars, or GOOGLE_APPLICATION_CREDENTIALS).'
    );
    process.exit(1);
  }

  if (projectId === 'rishi-portfolio-staging' && databaseId !== '(default)') {
    console.warn(`WARNING: Staging project normally uses database "(default)", got "${databaseId}".`);
  }

  console.log(`Target project : ${projectId}`);
  console.log(`Target database: ${databaseId}`);
  console.log(`Mode           : ${verifyOnly ? 'VERIFY ONLY' : apply ? 'APPLY WRITES' : 'DRY RUN (0 writes)'}`);

  const legacySnap = await db.collection('mcqs').get();
  console.log(`Legacy mcqs found: ${legacySnap.size}`);

  if (verifyOnly) {
    const [publicSnap, answerSnap] = await Promise.all([
      db.collection('mcq_public').get(),
      db.collection('mcq_answers').get(),
    ]);
    const publicById = new Map(publicSnap.docs.map((d) => [d.id, d.data()]));
    const answerById = new Map(answerSnap.docs.map((d) => [d.id, d.data()]));
    let mismatches = 0;

    for (const docSnap of legacySnap.docs) {
      const legacy = docSnap.data();
      const pub = publicById.get(docSnap.id);
      const ans = answerById.get(docSnap.id);
      if (!pub || !ans) {
        console.error(`MISSING split doc for ${docSnap.id}: public=${Boolean(pub)} answer=${Boolean(ans)}`);
        mismatches++;
        continue;
      }
      if ('correctIndex' in pub || 'explanation' in pub) {
        console.error(`LEAK DETECTED in mcq_public/${docSnap.id}: contains answer key fields!`);
        mismatches++;
      }
      if (ans.correctIndex !== legacy.correctIndex || ans.explanation !== legacy.explanation) {
        console.error(`PARITY MISMATCH in mcq_answers/${docSnap.id}`);
        mismatches++;
      }
    }

    // Verify ALL split documents, not only those referenced by legacy MCQs.
    // This catches stale/orphaned records that could otherwise hide a partial migration.
    for (const [pubId, pubData] of publicById.entries()) {
      if ('correctIndex' in pubData || 'explanation' in pubData) {
        console.error(`LEAK DETECTED in mcq_public/${pubId}: contains answer key fields!`);
        mismatches++;
      }
      if (!answerById.has(pubId)) {
        console.error(`ORPHAN mcq_public/${pubId}: missing matching mcq_answers doc`);
        mismatches++;
      }
      if (!legacySnap.docs.some((legacyDoc) => legacyDoc.id === pubId)) {
        console.error(`ORPHAN mcq_public/${pubId}: missing matching legacy mcqs doc`);
        mismatches++;
      }
    }

    for (const answerId of answerById.keys()) {
      if (!publicById.has(answerId)) {
        console.error(`ORPHAN mcq_answers/${answerId}: missing matching mcq_public doc`);
        mismatches++;
      }
      if (!legacySnap.docs.some((legacyDoc) => legacyDoc.id === answerId)) {
        console.error(`ORPHAN mcq_answers/${answerId}: missing matching legacy mcqs doc`);
        mismatches++;
      }
    }

    console.log(
      `Verification complete: legacy=${legacySnap.size}, mcq_public=${publicSnap.size}, mcq_answers=${answerSnap.size}, mismatches=${mismatches}`
    );
    process.exit(mismatches === 0 ? 0 : 1);
  }

  let planned = 0;
  let skippedInvalid = 0;
  let batch = db.batch();
  let batchOps = 0;

  for (const docSnap of legacySnap.docs) {
    const raw = docSnap.data() as Record<string, unknown>;
    const id = docSnap.id;
    const ownerUid = typeof raw.ownerUid === 'string' ? raw.ownerUid : '';
    const options = Array.isArray(raw.options) ? raw.options : [];
    const optionsValid =
      options.length === 4 &&
      options.every((o) => typeof o === 'string' && o.trim().length >= 1 && o.length <= 300);
    const difficultyValid =
      raw.difficulty === 'basic' ||
      raw.difficulty === 'intermediate' ||
      raw.difficulty === 'exam_level';
    const valid =
      Boolean(ownerUid) &&
      typeof raw.question === 'string' &&
      raw.question.trim().length >= 5 &&
      optionsValid &&
      difficultyValid &&
      typeof raw.correctIndex === 'number' &&
      Number.isInteger(raw.correctIndex) &&
      raw.correctIndex >= 0 &&
      raw.correctIndex <= 3 &&
      (raw.status === 'draft' || raw.status === 'published');

    if (!valid) {
      console.warn(`SKIP invalid legacy MCQ doc: ${id}`);
      skippedInvalid++;
      continue;
    }

    planned++;
    if (!apply) {
      continue;
    }

    const publicRef = db.collection('mcq_public').doc(id);
    const answerRef = db.collection('mcq_answers').doc(id);
    const createdAt = raw.createdAt || FieldValue.serverTimestamp();

    batch.set(
      publicRef,
      {
        id,
        ownerUid,
        topic: String(raw.topic || 'NRB & Monetary Policy').slice(0, 100),
        difficulty: raw.difficulty,
        question: String(raw.question).slice(0, 1000),
        options: options.map((o) => String(o).slice(0, 300)).slice(0, 4),
        referenceLabel: String(raw.referenceLabel || '').slice(0, 200),
        status: raw.status,
        createdAt,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: false }
    );
    batch.set(
      answerRef,
      {
        id,
        ownerUid,
        correctIndex: raw.correctIndex,
        explanation: String(raw.explanation || '').slice(0, 2000),
        referenceLabel: String(raw.referenceLabel || '').slice(0, 200),
        status: raw.status,
        createdAt,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: false }
    );
    batchOps += 2;

    if (batchOps >= 400) {
      await batch.commit();
      batch = db.batch();
      batchOps = 0;
    }
  }

  if (apply && batchOps > 0) {
    await batch.commit();
  }

  console.log(
    `Done. planned=${planned}, skippedInvalid=${skippedInvalid}, wrote=${apply ? planned * 2 : 0}.`
  );
  if (!apply) {
    console.log('Dry-run only. Re-run with --apply to write split docs, then --verify to check parity.');
  }
}

void main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
