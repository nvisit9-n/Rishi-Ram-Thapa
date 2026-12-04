# Security Summary

**Reviewed Files**: 26
**Issues Resolved**: 5

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Active Web File Uploads | `src/utils/fileHelpers.ts` | 58 | Uploaded image, CV, and resource files were accepted by browser picker hints without inspecting MIME headers, file extensions, or binary signatures, allowing `.svg` or disguised HTML/script files to enter media storage. | High | Fixed | Added `validateImageFile` and `validateDocumentFile` with strict extension/MIME allowlists, active web extension blocking (`.svg`, `.html`, `.js`), size ceilings, and binary magic-byte header checks across all upload controls. |
| Resource Download Data URIs | `src/utils/resourceDownload.ts` | 9 | Study resource preview and download helpers did not block `data:image/svg+xml` data URIs on download anchors or preview classification. | Medium | Fixed | Restricted `getSafeDownloadHref` and `getResourcePreviewKind` to safe raster/document data URIs (`application/pdf`, `text/plain`, `image/png`, `image/jpeg`, `image/webp`) and validated `http`/`https` links via `getSafeExternalUrl`. |
| Email Link Injection | `src/utils/url.ts` | 45 | Dynamic `mailto:` links built from contact form inquiries or settings could pass unvalidated newline or control characters into mail client parameters. | Medium | Fixed | Added `getSafeMailtoUrl`, which rejects emails containing CR/LF or control characters (`returns '#'` on invalid input) and URL-encodes sanitized subjects. |
| Contact Form Abuse | `src/pages/ContactPage.tsx` | 298 | The public Firestore-backed contact form lacked an automated bot trap and submission rate guard, exposing it to automated spam bursts. | Medium | Fixed | Added an off-screen honeypot field (`companyWebsite`), client-side cooldown/hourly rate limiting (`checkContactThrottle`), and control-character stripping (`sanitizePlainText`). |
| Missing HTTP Security Headers | `vercel.json` | 2 | Production static delivery lacked strict CSP, clickjacking protection, referrer controls, HSTS preload, and admin route noindex headers. | Medium | Fixed | Configured `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, scoped `Content-Security-Policy`, and `/admin/*` `X-Robots-Tag: noindex, nofollow, noarchive` + `Cache-Control: no-store`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Firestore Access & RBAC | `firestore.rules` | Enforces default-deny catch-all (`allow read, write: if false`), verified owner email lock (`isOwner()`), `status == 'published'` visibility filters on public collections, field allowlists, and owner-only PII reads on `contact_messages`. |
| Client Secret Exposure | `src/firebase.ts` | Uses only Firebase Web SDK public routing config and optional `VITE_RECAPTCHA_SITE_KEY` / `VITE_GA4_MEASUREMENT_ID`; private owner credentials and server secrets are absent from client bundles. |
| External URL Rendering | `src/utils/url.ts` | `getSafeExternalUrl` restricts clickable links across portfolio, learning pages, social icons, and CMS writes strictly to `http://` and `https://`, blocking `javascript:`, `data:`, and `//` protocol-relative URLs. |
| Backup Integrity | `src/utils/backupRecovery.ts` | Exports compute a SHA-256 hex digest over canonical serialized snapshot data, and the dry-run validator verifies checksum match plus schema constraints before any restore action is permitted. |
| Privacy-First Analytics | `src/utils/analytics.ts` | Excludes `/admin/*` paths, strips query strings, respects `navigator.doNotTrack`, enforces `anonymize_ip: true`, and honors visitor opt-out consent persisted in browser storage. |

---

## PoC Verification

### 1. SVG & Spoofed File Upload Rejection

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unrestricted Active File Upload |
| Impact | High |
| Affected File | `src/utils/fileHelpers.ts:58` |
| Test Scenario | Uploading a synthetic `<svg onload="alert(1)">` file or an HTML script file renamed to `payload.png` / `fake.pdf` |

#### How It Was Fixed
`validateImageFile` and `validateDocumentFile` enforce extension and MIME allowlists, reject `.svg`/`.html`/`.js` files immediately, and read the first 16 bytes of each file (`readMagicBytes`) to verify authentic PNG, JPEG, WebP, PDF, DOC, or DOCX headers before any Data URL conversion occurs.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | File input on `ImageEditorModal.tsx:117`, `ContentStudioModal.tsx:124`, or `UtilityModals.tsx:52` receives the selected `File` object | Enters upload handler |
| 2 | Calls `validateImageFile` (`src/utils/fileHelpers.ts:62`) or `validateDocumentFile` (`src/utils/fileHelpers.ts:118`) | Detects `image/svg+xml` or `.svg`/`.html` extension, or mismatch against PNG/JPEG/WEBP/`%PDF-` magic bytes |
| 3 | Returns `{ valid: false, error: '...' }` and aborts `readFileAsDataUrl` / `processUploadedImage` | **Blocked Safely** |

#### Conclusion
**Fix Verified** - Neither executable SVG files nor disguised HTML payloads can enter image compression or Firestore media storage.

---

### 2. Mailto Header Injection & Unsafe Link Filtering

#### Summary
| Field | Value |
|---|---|
| Issue Type | URI Scheme & Mail Header Injection |
| Impact | Medium |
| Affected File | `src/utils/url.ts:45` |
| Test Scenario | `getSafeMailtoUrl("evil@test.com\r\nBcc:victim@test.com", "Hi\r\nCc:x")` and `getSafeExternalUrl("javascript:alert(1)")` |

#### How It Was Fixed
`getSafeMailtoUrl` checks the email string for CR/LF and ASCII control characters and rejects malformed addresses with `'#'`, while `getSafeExternalUrl` rejects non-`http`/`https` schemes and control characters before anchor binding.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Email or external link reaches `ContactPage.tsx:174`, `AdminDashboardPage.tsx:1829`, or `cmsSync.ts:359` | Enters URI helper |
| 2 | `getSafeMailtoUrl` (`src/utils/url.ts:47`) tests `/[\r\n\u0000-\u001F\u007F]/`; `getSafeExternalUrl` (`src/utils/url.ts:10`) extracts protocol scheme | Detects `\r\n` control characters or `javascript:` scheme |
| 3 | Returns `'#'` for rejected `mailto:` targets and `''` for unsafe external URLs | **Handled Safely** |

#### Conclusion
**Fix Verified** - Injected mail headers and scriptable URI schemes cannot render into clickable links or persisted CMS records.

---

### 3. Contact Form Bot Trap & Rate Throttling

#### Summary
| Field | Value |
|---|---|
| Issue Type | Automated Contact Spam Submission |
| Impact | Medium |
| Affected File | `src/pages/ContactPage.tsx:102` |
| Test Scenario | Repeated consecutive inquiry submissions within 45 seconds or automated filling of the hidden `companyWebsite` input |

#### How It Was Fixed
Added an off-screen honeypot input (`#c-company-website`, `ContactPage.tsx:298`) paired with `checkContactThrottle` (`securityGuards.ts:16`, enforcing a 45-second cooldown and 5/hour cap) and `sanitizePlainText` control-character stripping before Firestore `create` calls.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Visitor or bot triggers contact submission in `ContactPage.tsx:85` | Enters `handleSubmit` |
| 2 | Evaluates honeypot emptiness (`companyWebsite.trim().length > 0`) and `checkContactThrottle()` (`ContactPage.tsx:102`) | Rejects bot-filled submissions silently or halts rapid bursts with cooldown notice |
| 3 | Reaches `submitContactInquiry` (`cmsSync.ts:695`) only after throttling passes and `sanitizePlainText` strips control characters | **Handled Safely** |

#### Conclusion
**Fix Verified** - Automated honeypot fills and rapid client-side submission loops are intercepted before touching Firestore.

---

### 4. Production HTTP Headers, CSP & Admin Crawling Protection

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Browser Security & Indexing Headers |
| Impact | Medium |
| Affected File | `vercel.json:2` |
| Test Scenario | Requesting `/` or `/admin/dashboard` from static hosting without frame restrictions or crawler exclusion headers |

#### How It Was Fixed
Configured explicit security headers in `vercel.json` covering HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, scoped `Content-Security-Policy` (`frame-ancestors 'none'`, `object-src 'none'`), and `X-Robots-Tag: noindex, nofollow, noarchive` + `Cache-Control: no-store` for `/admin/(.*)`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Browser or crawler requests production route from Vercel edge (`vercel.json:3` / `vercel.json:33`) | Matches header rule |
| 2 | Edge attaches security headers (`vercel.json:5-29`) and admin noindex/no-store headers (`vercel.json:35-43`) | Enforces CSP, framing block, and crawler exclusion |
| 3 | Browsers block unallowlisted scripts/frames and search crawlers skip `/admin/*` | **Protected at Edge** |

#### Conclusion
**Fix Verified** - Production static responses enforce framing, script-origin, transport, and admin non-indexing policies cleanly (verified via valid JSON configuration; live header inspection pending production Vercel deployment).
