# Security Specification — Rishi Ram Thapa Portfolio

## 1. Data Invariants
1. **Single Verified Owner Write Authority**: Only an authenticated Firebase user with `request.auth.token.email == 'nvisit9@gmail.com'` AND `request.auth.token.email_verified == true` may `create`, `update`, or `delete` documents in `portfolio_site` or `portfolio_media`.
2. **Public Read-Only Portfolio Viewing**: Unauthenticated visitors and non-owner signed-in users may only perform single-document `get` reads on `portfolio_site/main` and `portfolio_media/{mediaId}` (no `list` queries allowed to prevent collection enumeration).
3. **Strict Schema & Key Whitelisting**: Every write requires exact field whitelists (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update) and strict type/length bounds on all strings, maps, and arrays.
4. **Immutable Ownership & Temporal Integrity**: `ownerUid` must equal `request.auth.uid`, `createdAt` must equal `request.time` on create and remain unchanged on update, and `updatedAt` must equal `request.time` on every write.
5. **Path Variable & Payload Size Hardening**: Every document ID path variable must pass `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars), and media `dataUrl` strings are bounded to `<= 900,000` bytes.

## 2. The "Dirty Dozen" Attack Payloads (All Must Result in PERMISSION_DENIED)
1. **Unauthenticated Write to `portfolio_site/main`**: Anonymous visitor sends `setDoc` to update `name` or `theme` -> DENIED (`isOwner()` fails).
2. **Non-Owner Google Account Write**: Authenticated verified user `attacker@gmail.com` attempts `updateDoc` on `portfolio_site/main` -> DENIED (`email != 'nvisit9@gmail.com'`).
3. **Unverified Owner Email Spoof**: User with `email: 'nvisit9@gmail.com'` and `email_verified: false` attempts write -> DENIED (`email_verified == true` fails).
4. **Ghost / Shadow Field Injection**: Owner-level payload includes extra key `{ "isAdminBypass": true }` -> DENIED (`keys().hasOnly(...)` and `affectedKeys().hasOnly(...)` reject ghost fields).
5. **Owner UID Spoofing**: Payload sets `ownerUid` to a different UID than `request.auth.uid` -> DENIED (`data.ownerUid == request.auth.uid` fails).
6. **Client Timestamp Forgery**: Payload sets `updatedAt` to a past/future Date instead of `request.time` -> DENIED (`incoming().updatedAt == request.time` fails).
7. **Immutable `createdAt` Tampering**: Update attempts to modify `createdAt` -> DENIED (`incoming().createdAt == existing().createdAt` fails).
8. **Arbitrary Document Creation in `portfolio_site`**: Attempt to write `portfolio_site/malicious_doc` instead of `main` -> DENIED (`siteId == 'main'` fails).
9. **Path Variable Poisoning**: Attempt to get/write `portfolio_media/` with invalid characters or >128 char ID -> DENIED (`isValidId(mediaId)` fails).
10. **Oversized Denial-of-Wallet Media Payload**: Upload `dataUrl` exceeding 900,000 chars -> DENIED (`data.dataUrl.size() <= 900000` fails).
11. **Array Type/Size Poisoning**: Inject >40 projects or non-map element `[123]` in `projects` -> DENIED (`data.projects.size() <= 40` and `[0] is map` fail).
12. **Collection Scraping (`list` query)**: Any user runs `getDocs(collection(db, 'portfolio_site'))` or `getDocs(collection(db, 'portfolio_media'))` -> DENIED (`allow list: if false` and catch-all deny).
