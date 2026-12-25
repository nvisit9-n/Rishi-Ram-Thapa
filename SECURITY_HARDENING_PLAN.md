# Security Hardening Plan

**Scope:** `security-hardening-audit` branch only. This document records verified risks and the safe implementation order. It does not claim that the risks below are fixed.

## Safety boundaries

- Do not change `main`, Production deployments, Production Firestore rules, or Production Firebase configuration as part of this work.
- Use the separate staging Firebase project and Vercel Preview deployments for implementation and verification.
- Do not enable Google Cloud Billing, Blaze, paid Redis, paid Vercel products, or any other paid service without the site owner's explicit approval.
- Never enforce App Check or MFA in Production until the owner has completed setup and a rollback path has been tested.

## Verified findings

| Priority | Finding | Current impact | Required remediation |
|---|---|---|---|
| Critical | Public MCQ documents include `correctIndex` and `explanation` while Production rules permit public reads of published MCQs. | Quiz answers can be extracted from the browser/network; hiding them in the UI does not protect them. | Split public question/options documents from private answer/explanation documents. Update quiz scoring, CMS create/edit/delete, import/export, and data migration together. Test against staging rules and real existing records before any Production migration. |
| High | Contact form throttling is stored in browser `localStorage`. | A visitor can bypass it by clearing storage, using another browser/device, or calling Firestore directly. | Keep client throttle only as a UX convenience. Add trusted server-side rate limiting with shared persistence, request validation, abuse controls, and monitoring. Do not use in-memory function state as a distributed limiter. |
| High | App Check initialization is conditional on a site key, and the checked-in fallback site key is empty. | This code path does not initialize App Check unless the deployment provides a valid key. Console registration/enforcement state still requires manual verification. | Register the correct web app/provider/key, configure Preview first, verify token metrics and legitimate traffic, then enable enforcement in a controlled sequence. Never assume App Check alone prevents all abuse. |
| High | Admin login allows navigation after Google owner verification even when no MFA factor is enrolled. | MFA is reported as a warning, not enforced. | Enroll and test the owner's second factor and recovery route first. Only then add an explicit server-enforced MFA requirement. Do not lock out the owner during setup. |
| Medium | Admin audit entries are stored in browser `localStorage`. | Entries are local to one browser and can be changed or deleted by that browser; they are not authoritative audit evidence. | Move audit events to trusted server-side persistence with authenticated actor verification, append-only writes, timestamps, and restricted reads. |
| High | Production and staging Firestore rules differ for MCQs. | Staging owner-only MCQ reads do not match the current public quiz read path; copying those rules to Production would break quiz functionality. | Resolve through the MCQ data-model migration. Keep separate project/database configuration explicit and test all public and owner flows before promotion. |

## Implementation sequence

### Phase 1 — no paid infrastructure changes

1. Preserve the existing branch and create a staging-only implementation.
2. Map every MCQ read/write path in the public Quiz, Admin CMS, bulk import/export, backup/restore, and Firestore rules.
3. Design a backward-compatible migration:
   - Public collection: question text, options, topic, difficulty, publication status, and non-sensitive metadata only.
   - Private collection: correct answer, explanation, and any answer-only metadata.
   - Owner-only rules for private answer documents.
   - Public quiz flow must not download private answer documents.
   - Validate answer checking without sending the correct answer to unauthenticated clients before the user submits.
4. Add tests for unauthenticated reads, non-owner reads, owner CRUD, published/draft visibility, and quiz grading.
5. Improve admin security-posture messaging so missing MFA/App Check is never described as a pass. Do not hard-block admin access until MFA enrollment is confirmed.
6. Keep client-side contact throttling explicitly documented as best-effort only; it is not a security boundary.
7. Run TypeScript checks, API TypeScript checks, production build, Firestore Rules tests/emulator tests, and Preview smoke tests.

### Phase 2 — infrastructure decision required

1. Select an affordable trusted server-side rate-limit store/provider. Confirm current free quotas, limits, data region, retention, and billing terms before connecting anything.
2. Implement a server-side contact endpoint with strict schema validation, size limits, abuse controls, and shared rate limiting.
3. Move admin audit writes behind a trusted server boundary. Never put Admin SDK credentials or service-account secrets in client code.
4. Verify Firebase App Check registration and enforcement state in Firebase Console. Enable enforcement only after Preview validation and production traffic review.
5. Configure Identity Platform/MFA only after confirming account capability, enrollment, recovery, and billing implications.

### Phase 3 — release gates

- No Production rules, data migration, environment variables, or deployment changes until staging tests pass and the owner explicitly approves the release.
- Back up data and test restore into a separate staging database before any migration.
- Confirm the exact Firestore database ID before every rules or data operation.
- Verify anonymous quiz access, answer secrecy, owner CMS access, contact delivery, and admin recovery after deployment.
- Monitor logs and App Check metrics after release; retain a rollback plan.

## Acceptance criteria

- Anonymous users can retrieve only public MCQ question/options data; they cannot retrieve answer keys or explanations.
- Quiz grading remains correct without exposing the answer before submission.
- Contact abuse controls are enforced by a trusted shared server-side limiter, not only browser storage.
- Admin access policy accurately reflects MFA enrollment and enforces MFA only after recovery is proven.
- Security audit records are server-side and append-only.
- Staging and Production rules are intentionally aligned with the deployed data model.
- TypeScript, API type checks, build, rules tests, migration tests, and Preview smoke tests pass.

## Current status

**No application security fix is claimed by this plan.** The branch is an isolated audit workspace. The critical MCQ issue requires coordinated data-model, application, rules, and migration changes; changing Firestore rules alone is unsafe because it would break the current public quiz read path.

## Latest verification update

- Branch: `security-hardening-audit` (isolated from `main`).
- Latest verified commit: `6f3fa8e3a9d0ba6f1649e2055fe93b8603a972d3`.
- GitHub Actions on this exact commit: **Quality and Security Gates — success**; **CodeQL Security Analysis — success**.
- Vercel Preview for this exact commit: **READY** at https://rishi-ram-thapa-8jm9t3628-banking-tayari-nepal.vercel.app.
- These checks verify build/type/dependency/static-analysis gates only. They do **not** prove MCQ answer secrecy, rate limiting, MFA enforcement, App Check enforcement, or server-side audit persistence.

## Remaining implementation blockers (verified)

The repository currently has no trusted shared rate-limit provider configured and no server-side Firebase Admin credentials/service boundary available to this work session. Firebase Console state, staging Firestore data, App Check registration, and MFA enrollment/recovery cannot be verified or changed through the connected GitHub/Vercel access. Therefore:
- Do not claim the MCQ split/migration or Firestore rules remediation is complete.
- Do not deploy an in-memory-only rate limiter as if it were distributed protection.
- Do not create a client-side "private answer" collection; client Firestore access is not a trusted boundary.
- Do not hard-enforce MFA or App Check before owner enrollment, recovery, and legitimate-traffic validation.
- Do not write an audit log from the browser and label it immutable.

The next safe implementation requires a trusted server-side persistence/auth boundary and access to the staging Firebase project/database. Until those exist, keep the identified controls visibly marked as warnings and keep Production unchanged.
