# Security Specification & Invariants (Multi-Collection CMS)

## 1. Core Data Invariants
1. **Owner-Only CMS Authority**: Only a signed-in user with verified email `nvisit9@gmail.com` (`email_verified == true`) may create, update, or delete `portfolio_site/main`, `portfolio_media`, `projects`, `articles`, `loksewa_notes`, `nrb_notes`, `resources`, or `mcqs`.
2. **Draft & Scheduled Content Isolation**: Public `get` and `list` queries on `articles`, `loksewa_notes`, `nrb_notes`, `resources`, and `mcqs` strictly enforce `resource.data.status == 'published'` unless the caller satisfies `isOwner()`.
3. **Contact Message PII Isolation**: Public visitors may only `create` validated inquiries under `contact_messages/{messageId}` with `isRead == false`. Reading, listing, marking read, and deleting inquiries are strictly locked to `isOwner()`.
4. **Immutable Ownership & Timestamps**: All CMS records enforce `ownerUid == request.auth.uid` on creation, `createdAt == request.time`, `updatedAt == request.time`, and lock `ownerUid` and `createdAt` across all updates.
5. **Document Boundary & ID Poisoning Protection**: Every document ID matches `^[a-zA-Z0-9_-]{1,128}$`, every string enforces explicit max lengths, and arrays enforce bounded `.size()` caps to stay well beneath Firestore's 1 MB document ceiling.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated write to `portfolio_site/main`.
2. Unverified email spoof (`email == 'nvisit9@gmail.com'`, `email_verified: false`) writing to `articles/{id}`.
3. Non-owner authenticated user attempting `list` or `get` on `contact_messages`.
4. Public `list` query against `articles` without `status == 'published'` filter (or trying to fetch `status: 'draft'`).
5. Shadow field injection (`isAdmin: true` or `extraField: 'x'`) on `create` or `update` of `projects`.
6. Owner UID spoofing (`ownerUid: 'someone-else'`) on `loksewa_notes` creation.
7. Oversized `dataUrl` (> 900 KB) written to `portfolio_media`.
8. Invalid `contact_messages` creation with `isRead: true` pre-marked or malformed email string.
9. Updating `createdAt` or mutating `ownerUid` on an existing `nrb_notes` record.
10. Document ID poisoning (`id` > 128 chars or containing `/` / `$`) on `mcqs/{mcqId}`.
11. `options` array with != 4 items or out-of-bounds `correctIndex` (e.g. `5`) on `mcqs`.
12. Modifying sender email/message body on `contact_messages` update instead of only `['isRead', 'updatedAt']`.
