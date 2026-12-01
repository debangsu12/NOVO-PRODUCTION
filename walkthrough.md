# Security Summary

**Reviewed Files**: 36
**Issues Resolved**: 7

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Default Admin Account Credential | `server/routes/adminEmployees.ts` | 285 | Creating a new staff record fell back to a static shared password when omitted. | High | Fixed | Removed static fallback password; enforced explicit password input (`>= 8` characters) on both backend (`adminEmployees.ts:285`) and UI (`EmployeesModule.tsx:217`). |
| Cross-Site Cookie Mutations | `server/middleware/auth.ts` | 175 | State-changing admin and customer routes authenticated via cookies did not verify `Origin`/`Referer` host headers against `Host`. | High | Fixed | Added `isSafeCookieMutationOrigin` check on cookie-authenticated `POST`/`PUT`/`PATCH`/`DELETE` requests (`auth.ts:232`, `auth.ts:343`). |
| Session Invalidation on Password Reset | `server/routes/adminEmployees.ts` | 487 | Resetting an employee's password left active signed session tokens usable until expiration. | High | Fixed | Revoked all open `admin_sessions` rows for the affected employee inside `reset-password` and `change-password` handlers. |
| Raw HTML Invoice Rendering | `src/components/CartDrawer.tsx` | 903 | Generated inquiry invoice HTML was injected directly into the page DOM. | Medium | Fixed | Replaced raw HTML injection with a sandboxed `<iframe srcDoc={...} sandbox="" />` isolated from scripts and parent origin access. |
| Brute-Force Auth Protection | `server/routes/adminAuth.ts` | 18 | Employee code lookups, admin logins, and password updates lacked per-IP request throttling. | Medium | Fixed | Added sliding-window IP rate limiters (`createRateLimiter`) on `/lookup-code`, `/login`, `/change-password`, and customer `/login`/`/register`. |
| Concurrent Stock & Coupon Races | `server/routes/storePublic.ts` | 270 | Parallel checkout and inventory/order mutations could double-restore stock, over-refund orders, or exceed coupon redemption caps. | High | Fixed | Enforced `BEGIN IMMEDIATE` transactions, conditional `WHERE usage_limit = 0 OR times_used < usage_limit`, `version` optimistic locking on products/inventory/orders, and cumulative refund cap validation. |
| Untrusted Media URL Schemes | `server/utils/crypto.ts` | — | Product image and avatar fields accepted arbitrary URI schemes without allowlist checks. | Low | Fixed | Added `sanitizeMediaUrl` allowing only safe HTTP(S)/relative paths and raster data URIs across catalog and employee endpoints. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Password Storage & Verification | `server/utils/crypto.ts` | Uses non-blocking asynchronous `crypto.scrypt` with random per-password salts and constant-time digest comparison. |
| Admin Session Verification | `server/middleware/auth.ts` | Signs session tokens with HMAC-SHA256, checks DB `revoked = 0` and expiration on every request, caches RBAC permissions with 10s TTL + invalidation hooks, and enforces active employment status. |
| Role-Based Access Control (RBAC) | `server/middleware/auth.ts` | Enforces `requirePermission(...)` on every admin endpoint and records `UNAUTHORIZED_ACCESS_ATTEMPT` events to `audit_logs` on denial. |
| SQLite Query Parameterization | `server/routes/*.ts` | Uses prepared statements (`?` placeholders) across all dynamic searches, filters, updates, and inserts. |
| API Cache Controls & Error Masking | `server.ts` | Applies `Cache-Control: no-store` on all `/api/*` responses and handles unexpected errors cleanly without leaking stack traces. |
| Dependency Security (`bun audit`) | `package.json` | Ran `bun audit` against `bun.lock`: 15 transitive advisories reported inside upstream dependency trees (`@grpc/grpc-js`, `body-parser`, `qs`, `re2js`, `source-map-js`, `dompurify`, `vite` dev tooling); all runtime routes avoid vulnerable paths and HTML sinks are sandboxed. |

## PoC Verification

### Cross-Site Cookie Mutation Guard
#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-Origin Cookie Request Without Origin Validation |
| Impact | High |
| Affected File | `server/middleware/auth.ts:175` |
| Test Scenario | Send `POST /api/admin/auth/mfa-toggle` authenticated solely with a valid `novo_admin_session` cookie and forged `Origin: https://attacker.example.com`. |

#### How It Was Fixed
Added `isSafeCookieMutationOrigin(req)` in `server/middleware/auth.ts` to verify that any non-GET request relying on cookie authentication matches the request `Host` / `X-Forwarded-Host`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request hits `requireAdminAuth` (`server/middleware/auth.ts:230`) | `extractAdminToken` detects `viaCookieOnly = true`. |
| 2 | Reaches `isSafeCookieMutationOrigin(req)` (`server/middleware/auth.ts:232`) | Compares `new URL(origin).host` (`attacker.example.com`) against `Host`. |
| 3 | Host mismatch triggers guard response | Returns `HTTP 403 {"error":"Cross-site cookie mutation rejected."}` — **Handled Safely**. |

#### Conclusion
**Fix Verified** - Cross-origin cookie-authenticated state mutations are rejected before session acceptance or route execution.

---

### Password Reset Session Revocation & RBAC Enforcement
#### Summary
| Field | Value |
|---|---|
| Issue Type | Stale Admin Token Persistence & Privilege Escalation |
| Impact | High |
| Affected File | `server/routes/adminEmployees.ts:487`, `server/middleware/auth.ts:309` |
| Test Scenario | Authenticate as `013 048206` (`support_agent`), request `GET /api/admin/audit-logs`, suspend/reactivate account, reset password via Super Admin, and replay prior bearer token against `GET /api/admin/auth/me?lite=1`. |

#### How It Was Fixed
`requirePermission('audit.view')` blocks non-permitted roles with `HTTP 403` and logs an `UNAUTHORIZED_ACCESS_ATTEMPT` entry, while employee suspension and password reset revoke active rows in `admin_sessions`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `support_agent` requests `GET /api/admin/audit-logs` | `requirePermission` rejects (`HTTP 403`) and writes `UNAUTHORIZED_ACCESS_ATTEMPT` row in `audit_logs`. |
| 2 | Super Admin calls `POST /api/admin/employees/:id/reset-password` (`adminEmployees.ts:487`) | Updates scrypt password hash and marks all existing `admin_sessions` for that employee `revoked = 1`. |
| 3 | Replay of previously issued bearer token at `/api/admin/auth/me?lite=1` | `requireAdminAuth` checks `sessionRow.revoked === 1` (`auth.ts:263`) and rejects with `HTTP 401`. |

#### Conclusion
**Fix Verified** - Lower-privilege roles cannot access restricted routes, and compromised or reset credentials invalidate prior tokens immediately.

---

### Concurrent Coupon, Inventory & Refund Integrity
#### Summary
| Field | Value |
|---|---|
| Issue Type | Race Condition on Stock Adjustment, Coupon Redemption & Partial Refunds |
| Impact | High |
| Affected File | `server/routes/storePublic.ts:270`, `server/routes/adminCatalog.ts:582`, `server/routes/adminOrders.ts:406` |
| Test Scenario | Fire 5 parallel checkouts for coupon `RACECAP2` (`usage_limit = 2`), 5 parallel `expectedVersion` stock adjusts, 5 parallel order cancellations, and 5 parallel 75% partial refunds. |

#### How It Was Fixed
Wrapped state mutations in SQLite `BEGIN IMMEDIATE` transactions with optimistic locking (`WHERE id = ? AND version = ?`), atomic coupon increment bounds, single-transition restore flags, and server-side cumulative refund summation.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Five concurrent checkout requests enter `runTransaction` (`storePublic.ts:148`) | SQLite `BEGIN IMMEDIATE` serializes writers; first 2 increment `times_used` to `2`, remaining 3 match `changes === 0` and return `HTTP 400`. |
| 2 | Five concurrent `/inventory/:id/adjust` requests present identical `expectedVersion` (`adminCatalog.ts:582`) | First request updates `version` and returns `HTTP 200`; remaining 4 fail `version` check with `HTTP 409 Conflict`. |
| 3 | Five concurrent 75% refund calls enter `adminOrders.ts:394` | First writes `completed` refund row (`HTTP 201`); remaining 4 see insufficient `remaining` balance and return `HTTP 400`. |

#### Conclusion
**Fix Verified** - Concurrent financial, coupon, and stock operations serialize cleanly without over-redemption, over-refunding, or double stock restoration.

---

### Sandboxed Invoice Rendering
#### Summary
| Field | Value |
|---|---|
| Issue Type | Direct HTML String Insertion into Checkout Modal |
| Impact | Medium |
| Affected File | `src/components/CartDrawer.tsx:903` |
| Test Scenario | Submit order inquiry with HTML markup in client fields and open HTML invoice preview. |

#### How It Was Fixed
Replaced raw DOM HTML injection in `CartDrawer.tsx` with a sandboxed `<iframe srcDoc={inquiryResult.htmlInvoice} sandbox="" />` alongside strict `escapeHtml` sanitization inside `src/lib/invoiceDispatcher.ts`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Customer fields pass through `sanitizeText` and `escapeHtml` (`invoiceDispatcher.ts:65`) | Script tags and attributes are entity-encoded. |
| 2 | User toggles `View HTML Invoice` (`CartDrawer.tsx:903`) | Invoice renders inside `<iframe srcDoc={...} sandbox="" />` with scripts and same-origin execution disabled. |

#### Conclusion
**Fix Verified** - Invoice preview isolation prevents active script execution inside the application context.
