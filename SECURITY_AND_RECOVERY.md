# Security, Backup & Disaster Recovery Runbook

**Platform:** `https://www.rishiramthapa.com.np/`  
**Firebase Project:** `plasma-tribute-kf6jr`  
**Firestore Database:** `ai-studio-aaravadhikarigra-2b4204ab-333c-4d9e-9800-a5c113596360`

---

## 1. Billing & Infrastructure Boundaries

This platform currently operates cleanly inside zero-cost static hosting + Firebase Spark limits. Paid Google Cloud capabilities listed below are **NOT** enabled without explicit owner authorization:

- **Free / Active Today ($0/month):**
  - Vercel Hobby Hosting & HTTPS TLS certificates
  - Firebase Authentication (Google Sign-In)
  - Cloud Firestore (within Spark daily quotas)
  - Client-side SHA-256 verified JSON Backup Export & Dry-Run Sandbox Validator (Admin Dashboard)
  - Optional Google Analytics 4 client tag (`VITE_GA4_MEASUREMENT_ID`)
- **Requires Google Cloud Billing (Blaze Plan):**
  - Automated scheduled Firestore exports (`gcloud firestore export` via Cloud Scheduler + Cloud Storage)
  - Cloud Storage backup bucket retention / Object Lock
  - Firebase App Check with reCAPTCHA Enterprise (above free quota)
  - Server-side Cloud Functions for IP-based contact form rate limiting or GA4 Reporting Data API proxy

---

## 2. Production HTTP Headers & CSP (`vercel.json`)

Configured for Vercel production delivery:
- `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()`
- Scoped `Content-Security-Policy` permitting Firebase Auth/Firestore, Google Fonts, Behance CDN, optional reCAPTCHA App Check, and optional GA4 (`frame-ancestors 'none'`, `object-src 'none'`).
- `X-Robots-Tag: noindex, nofollow, noarchive` and `Cache-Control: no-store` on `/admin/*`.

---

## 3. Automated Cloud Backup Procedure (When Blaze Plan Is Authorized)

Once Google Cloud Billing (Blaze) + a $5–$10/month billing budget alert are enabled:

1. **Create a separate dedicated backup bucket (with lifecycle retention):**
   - Region: `asia-south1` or matching `eur3`/`nam5` multi-region
   - Lifecycle rule:
     - Daily exports under `gs://<BACKUP_BUCKET>/daily/`: delete after **30 days**
     - Weekly exports under `gs://<BACKUP_BUCKET>/weekly/`: delete after **90 days**
   - Restrict bucket IAM strictly to the project backup service account + verified owner.
2. **Schedule Automated Daily Exports:**
   ```bash
   gcloud firestore export gs://<BACKUP_BUCKET>/daily/$(date +%Y-%m-%d) \
     --project=plasma-tribute-kf6jr \
     --database="ai-studio-aaravadhikarigra-2b4204ab-333c-4d9e-9800-a5c113596360"
   ```
3. **Never test restoration directly over live production data.** Import scheduled GCS exports into a separate staging Firestore database/project first, verify record counts and media URLs, and only then promote/restore.

---

## 4. Disaster Recovery Plan (Full Outage / Compromise / Rollback)

1. **Application Source Code Recovery:**
   - Clone clean Git repository tag, inspect `git log`, install fresh dependencies (`npm ci`), audit dependencies (`npm audit`), build (`npm run build`), and redeploy to Vercel.
2. **Compromised Credential Response:**
   - Revoke/rotate owner Google account active sessions & verify Google 2-Step Verification.
   - Verify `firestore.rules` `isOwner()` remains locked strictly to the verified owner email.
   - Rotate any configured API keys or `VITE_RECAPTCHA_SITE_KEY` if exposed.
3. **Database Recovery:**
   - Open `/admin/dashboard?tab=security` (or stage a clean Firebase database).
   - Upload the latest off-site SHA-256 verified JSON snapshot under **Sandbox Restoration & Checksum Test**.
   - Confirm `SHA: MATCH` and `PASS` schema validation before typing `RESTORE`.

---

## 5. Google Analytics 4 Setup Guide

1. Create a GA4 property for `rishiramthapa.com.np`.
2. Add `VITE_GA4_MEASUREMENT_ID=G-XXXXXXXXXX` in Vercel Environment Variables and redeploy.
3. Analytics automatically respects `navigator.doNotTrack === '1'`, excludes `/admin/*` paths, avoids PII in page paths, enables `anonymize_ip: true`, and exposes visitor opt-out inside the footer **Privacy Policy & Analytics** dialog.
4. To view historical charts inside `/admin/dashboard?tab=analytics`, either inspect your [Google Analytics console](https://analytics.google.com/) directly or authorize a server-side GA4 Data API proxy with a read-only service account.
