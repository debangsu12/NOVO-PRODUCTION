# Security Specification & Adversarial TDD Suite

## 1. Data Invariants
1. **Confidentiality Invariant**: Prospective and existing clients' project inquiries (`/project_inquiries/{inquiryId}`) contain confidential PII (real names, contact email addresses, phone numbers, budgets, and proprietary brief notes). Unauthenticated users or non-owner third parties are strictly blocked from reading, listing, or scraping any inquiry records.
2. **Identity Spoofing Guard**: When an authenticated client syncs or submits an inquiry, `userId` MUST match `request.auth.uid`. A malicious caller cannot spoof another user's UID.
3. **No Blanket Public Reads**: Global queries across all client submissions return `PERMISSION_DENIED` unless filtered specifically to `resource.data.userId == request.auth.uid` or executed by the verified administrator (`t74270967@gmail.com`).
4. **Key Whitelisting (Anti-Shadow Injection)**: Payloads containing unvalidated extra fields or injection tags are rejected on write via `data.keys().hasOnly(...)`.
5. **Denial-of-Wallet & Buffer Overflow Guards**: All string inputs are bounded (`<= 100` chars for names/emails, `<= 2000` chars for details, `<= 20` items for drive file arrays).
6. **Immutable Audit Trail**: Standard users cannot overwrite or delete submitted inquiries. Once an inquiry is recorded, state mutations require administrative authority.
7. **Strict Server Timestamps**: Client-spoofed clock values are rejected (`incoming().createdAt == request.time`).

---

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)

1. **Payload 1 - Public Scraping Attack**:
   Anonymous visitor requests `GET /project_inquiries/client_confidential_123`.
   *Expected: PERMISSION_DENIED (Confidential PII Protected).*

2. **Payload 2 - Cross-User Snooping Attack**:
   User B (`auth.uid: user_b`) calls `GET /project_inquiries/user_a_project_inquiry`.
   *Expected: PERMISSION_DENIED (User A's proprietary brief is isolated).*

3. **Payload 3 - Blanket Collection Harvesting**:
   User B calls `LIST /project_inquiries` without filtering by `userId == user_b`.
   *Expected: PERMISSION_DENIED (Query Enforcer mandates relational ownership).*

4. **Payload 4 - Identity Hijack Attack**:
   User B (`auth.uid: user_b`) submits inquiry with `userId: "user_a"`.
   *Expected: PERMISSION_DENIED (Incoming UID does not match auth token).*

5. **Payload 5 - Shadow Field / Privilege Escalation Injection**:
   Attacker posts inquiry containing `{ "clientName": "Test", ..., "isAdmin": true, "role": "admin" }`.
   *Expected: PERMISSION_DENIED (Strict key whitelisting blocks ghost fields).*

6. **Payload 6 - Buffer Overflow / Denial-of-Wallet String Bomb**:
   Attacker posts inquiry with `details` containing 500,000 characters of junk string.
   *Expected: PERMISSION_DENIED (Exceeds 2000 character maximum).*

7. **Payload 7 - Unbounded Array Exhaustion Bomb**:
   Attacker posts inquiry with `linkedDriveFiles` containing 5,000 file items.
   *Expected: PERMISSION_DENIED (Array size strictly bounded to <= 20).*

8. **Payload 8 - Spoofed Future/Past Timestamp Attack**:
   Attacker posts inquiry with `createdAt: "2020-01-01T00:00:00Z"`.
   *Expected: PERMISSION_DENIED (Temporal integrity enforces request.time).*

9. **Payload 9 - Email Format Spoofing Attack**:
   Attacker posts inquiry with `clientEmail: "not-an-email-address<script>alert(1)</script>"`.
   *Expected: PERMISSION_DENIED (Regex pattern validation fails).*

10. **Payload 10 - Hostile Inquiry Deletion / Sabotage Attack**:
    Attacker attempts `DELETE /project_inquiries/client_confidential_123`.
    *Expected: PERMISSION_DENIED (Deletes restricted exclusively to verified admin).*

11. **Payload 11 - Unauthorized Status Tampering Attack**:
    Client attempts `UPDATE /project_inquiries/client_confidential_123` changing `status: "accepted"`.
    *Expected: PERMISSION_DENIED (Terminal workflow states locked against client mutation).*

12. **Payload 12 - Cross-User Profile Infiltration**:
    User B calls `GET /users/user_a` or `WRITE /users/user_a`.
    *Expected: PERMISSION_DENIED (Private user documents isolated by UID).*

---

## 3. Daily Tasks & Shift Attendance Sync Invariants (`/daily_tasks`, `/employee_attendance`)
1. **Employee & Auth UID Ownership Binding**: Daily task and shift attendance documents must bind `userId == request.auth.uid` on create and keep `userId`, `employeeId`, `attendanceDate`/`taskDate`, and `createdAt` immutable on update.
2. **Email Verification Enforcement**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Strict Field Boundaries & Sizes**:
   - `DailyTask.title`: 1..160 chars; `DailyTask.notes`: <= 500 chars; `taskDate`: `^\d{4}-\d{2}-\d{2}$`; `employeeId`: `^[a-zA-Z0-9_\-]+$` (<= 128 chars).
   - `AttendanceRecord.notes`: <= 2000 chars; `status` in `['present', 'checked_out', 'extended']`; `elapsedSeconds` in `0..86400`.
4. **Action-Based Updates & Timestamp Integrity**: Updates use `affectedKeys().hasOnly(...)` per action and enforce `incoming().updatedAt == request.time`.
5. **No Blanket List Reads**: Queries on `/daily_tasks` and `/employee_attendance` enforce `resource.data.userId == request.auth.uid` (or `isAdmin()`).
