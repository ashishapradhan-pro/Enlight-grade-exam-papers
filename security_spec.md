# Security Specification — Enlight grade exam papers

## 1. Data Invariants
1. **Default Deny**: All reads and writes are denied unless explicitly matched under `/users/{userId}` or `/users/{userId}/sessions/{sessionId}`.
2. **PII Isolation**: User profiles (`/users/{userId}`) contain email addresses and are strictly restricted to `isOwner(userId)` (`request.auth.uid == userId`). Blanket `list` on `/users` is forbidden.
3. **Verified Identity**: All create/update operations require `request.auth.token.email_verified == true`.
4. **Master Gate & Ownership**: Every session under `/users/{userId}/sessions/{sessionId}` requires the parent `/users/{userId}` document to exist on create/update, `ownerId == userId == request.auth.uid`, and `allow list` explicitly evaluates `resource.data.ownerId == request.auth.uid`.
5. **Immutability & Server Timestamps**: `uid`, `ownerId`, and `createdAt` cannot change after creation. `createdAt` and `updatedAt` must equal `request.time`.
6. **Strict Keys & Bounds**: Every string field enforces `.size()` limits, `results` list enforces `.size() <= 100`, document IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars), and shadow fields are rejected via `hasOnly(...)` and `affectedKeys().hasOnly(...)`.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. Unauthenticated read on `/users/u1` -> PERMISSION_DENIED
2. Cross-user read on `/users/u2` as `u1` -> PERMISSION_DENIED
3. List query on `/users` as signed-in user -> PERMISSION_DENIED
4. Unverified email (`email_verified: false`) writing `/users/u1` -> PERMISSION_DENIED
5. Identity spoofing: `u1` writing `/users/u1` with `{ uid: "u2" }` -> PERMISSION_DENIED
6. Shadow field: `u1` creating `/users/u1` with `{ isAdmin: true }` -> PERMISSION_DENIED
7. Forged timestamp: `u1` creating session with client `createdAt` != `request.time` -> PERMISSION_DENIED
8. Orphan session: `u1` creating `/users/u1/sessions/s1` when parent `/users/u1` does not exist -> PERMISSION_DENIED
9. Cross-user session list: `u1` querying `/users/u2/sessions` -> PERMISSION_DENIED
10. ID poisoning: `u1` creating `/users/u1/sessions/<200-char id>` -> PERMISSION_DENIED
11. Immutable field update: `u1` updating session `ownerId` or `createdAt` -> PERMISSION_DENIED
12. Value poisoning: `u1` updating session `averagePct` to `999` or `strictness` to `"invalid"` -> PERMISSION_DENIED
