# PrepVault Admin Panel Security Specification

## 1. Data Invariants
1. **Default-Deny Baseline**: Every unspecified Firestore path denies all reads and writes.
2. **Verified Admin RBAC**: Admin access requires either a verified Firebase Auth token matching the bootstrapped owner email (`nirajsoni9336ns@gmail.com` with `email_verified == true`) OR a trusted document at `/admins/{request.auth.uid}`.
3. **Self-Elevation Prevention**: Non-admin users can never write to `/admins/{adminId}` or modify role flags on `/users/{userId}`.
4. **PII Isolation**: Only the profile owner or a verified admin can read `/users/{userId}` or `/users/{userId}/testResults/{resultId}`. Non-admins cannot `list` `/users`.
5. **Published Content Scoping**: Non-admins can only `get` or `list` documents in `/tests`, `/topics`, `/examSchedules`, and `/announcements` when `isPublished == true` / `isActive == true`.
6. **Parent Integrity for Questions**: Every question created under `/tests/{testId}/questions/{questionId}` must match the parent `testId`, and the parent test document must exist.
7. **Immutable Audit Trail**: `/auditLogs/{logId}` records can only be created and read by verified admins, with `actorUid == request.auth.uid` and `createdAt == request.time`. Updates and deletes are permanently forbidden.
8. **Strict Key Allowlists & Size Bounds**: Every `create` checks `hasAll` and `hasOnly`. Every `update` calls `isValid[Entity](incoming())` and validates `affectedKeys().hasOnly(...)`. Every string and array enforces explicit `.size()` bounds.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Email Admin Spoof**: `auth.token = { email: 'nirajsoni9336ns@gmail.com', email_verified: false }` attempts `list /users` → **PERMISSION_DENIED**.
2. **Self-Admin Promotion**: Regular user attempts `create /admins/{uid}` with `{ role: 'super_admin' }` → **PERMISSION_DENIED**.
3. **Student PII Scraping**: Regular user attempts `list /users` → **PERMISSION_DENIED**.
4. **Cross-User Profile Read**: User A attempts `get /users/{userB}` → **PERMISSION_DENIED**.
5. **Student Creating Mock Test**: Regular user attempts `create /tests/fake-test` → **PERMISSION_DENIED**.
6. **Shadow Ghost Field Injection**: Admin attempts `create /tests/t1` with extra `{ hackedFlag: true }` → **PERMISSION_DENIED**.
7. **Oversized ID Poisoning**: Admin attempts `create /tests/{'a'.repeat(200)}` → **PERMISSION_DENIED**.
8. **Draft Test Leakage**: Regular user attempts `get /tests/draft-1` where `isPublished: false` → **PERMISSION_DENIED**.
9. **Orphaned Question Creation**: Admin attempts `create /tests/nonexistent/questions/q1` → **PERMISSION_DENIED**.
10. **Forged Audit Timestamp**: Admin attempts `create /auditLogs/log1` with client timestamp instead of `request.time` → **PERMISSION_DENIED**.
11. **Audit Log Tampering**: Admin attempts `update` or `delete /auditLogs/log1` → **PERMISSION_DENIED**.
12. **Unbounded Array Injection**: Admin attempts `create /tests/t1` with 50 instruction strings (> 15) → **PERMISSION_DENIED**.
