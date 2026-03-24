I will design this as a production architecture blueprint with concrete auth/session mechanics, API contracts, PostgreSQL schema, and end-to-end flows (auth and booking) so you can implement directly in React + NestJS with scale and security from day one.**High-Level Architecture**
Build this as a modular monolith first, with clean domain boundaries so it can evolve into microservices later.

1. Frontend: React (Vite) + TailwindCSS v4, TanStack Query for server state, Zustand (or Context) for UI/session state.
2. Backend: NestJS with feature modules (auth, users, devices, bookings, payments, admin).
3. Database: PostgreSQL (primary), Redis (cache, rate-limit counters, short-lived idempotency keys, queue metadata).
4. Async processing: BullMQ (Redis-backed) for notifications, reminders, webhook retries.
5. Infra: Nginx or cloud load balancer in front of stateless NestJS instances; HTTPS everywhere.
6. Observability: structured logs, metrics, tracing, audit logs for admin-sensitive actions.

This gives strong separation of concerns, horizontal scalability, and operational visibility.

**1. Authentication and Authorization**
Use short-lived access tokens and rotating refresh tokens in HttpOnly cookies.

Authentication model:
1. Register with email + password.
2. Hash password with Argon2id (preferred) or bcrypt with strong cost.
3. Login issues:
1. Access token (JWT, short TTL, for API auth).
2. Refresh token (JWT or opaque token, longer TTL, rotation-enabled).
4. Store refresh session in DB with:
1. token identifier (jti)
2. hashed refresh token
3. device/session metadata (ip, user-agent, created_at, expires_at)
4. revoked_at and replaced_by for rotation chain
5. Send tokens as Secure, HttpOnly cookies.
6. Access token validates per request in JwtAuthGuard.
7. Refresh endpoint rotates token:
1. Verifies incoming refresh token against DB hash and session status.
2. Revokes old session row.
3. Creates new session row and new refresh cookie.
4. Detects reuse (stolen token replay) and revokes token family.
8. Logout revokes current refresh session and clears cookies.
9. Role-based authorization via RolesGuard + decorator.

Recommended cookie strategy:
1. access_token cookie: HttpOnly, Secure, SameSite=Lax, Path=/, Max-Age around 10 to 15 minutes.
2. refresh_token cookie: HttpOnly, Secure, SameSite=Strict (or Lax if cross-site flow not needed), Path=/auth/refresh, Max-Age around 7 to 30 days.
3. csrf_token: non-HttpOnly cookie (or API-delivered token) for double-submit CSRF protection on state-changing routes.

Cookies vs localStorage trade-offs:
1. Cookies (HttpOnly):
1. Pros: resistant to token theft via XSS, automatic browser send, simpler SSR compatibility.
2. Cons: CSRF risk if not mitigated, cookie policy tuning required.
2. localStorage:
1. Pros: easy control in JS, no CSRF by default because token is manually attached.
2. Cons: high XSS blast radius (token exfiltration), harder to secure in real-world apps.
3. Production choice: HttpOnly cookies + CSRF controls is generally safer for browser apps.

**2. Onboarding Flow**
Goal: low-friction onboarding with resumability.

Flow:
1. User registers.
2. User is authenticated and redirected to onboarding.
3. Step 1: profile completion (name, phone, location).
4. Step 2: add one or more devices (brand, model, issue category, notes).
5. Step 3: review and finish.
6. If user drops off, resume from saved step.

API endpoints for onboarding:
1. POST /onboarding/start
2. GET /onboarding/state
3. PATCH /onboarding/profile
4. POST /onboarding/devices
5. PATCH /onboarding/devices/:deviceId
6. DELETE /onboarding/devices/:deviceId
7. POST /onboarding/complete

Persistence strategy:
1. users.onboarding_status (not_started, in_progress, completed)
2. users.onboarding_step (integer)
3. draft data in normalized tables (users, devices) as partial but valid records
4. optional onboarding_events table for analytics/drop-off insights

Frontend state strategy:
1. Server state: TanStack Query for onboarding state and device list.
2. UI state: Zustand/Context for current step, temporary input values.
3. Autosave debounced PATCH requests.
4. Recovery: app startup checks GET /onboarding/state and resumes step.

**3. Booking System**
Booking requirements:
1. CRUD bookings.
2. Time-slot selection.
3. Double-booking prevention.
4. Status lifecycle enforcement.

Status lifecycle:
1. pending
2. confirmed
3. in_progress
4. completed
5. cancelled

Allowed transitions should be enforced in service logic (state machine-like guard).

Booking endpoints:
1. POST /bookings
2. GET /bookings (customer-scoped) and GET /admin/bookings (admin view with filters)
3. GET /bookings/:id
4. PATCH /bookings/:id
5. DELETE /bookings/:id (or soft-cancel in production)
6. POST /bookings/:id/confirm
7. POST /bookings/:id/start
8. POST /bookings/:id/complete
9. POST /bookings/:id/cancel
10. GET /availability?date=...&deviceType=...&location=...

Double-booking prevention:
1. Use a unique constraint for active bookings per slot and technician/store.
2. Wrap create flow in DB transaction.
3. Prefer DB as source of truth: if constraint violation occurs, return conflict.
4. Optional: use PostgreSQL exclusion constraint on time ranges for overlap prevention.

Concurrency handling:
1. Rely on strong DB constraints first.
2. Use transaction isolation and row locking where needed.
3. Handle race by catching unique violation and returning 409 Conflict.
4. For high throughput, pre-generate slots and lock selected slot row with SELECT FOR UPDATE.

Idempotency for booking creation:
1. Require Idempotency-Key header on POST /bookings.
2. Store key + request hash + response in Redis or DB with TTL.
3. Replay same key returns original successful response.
4. Different payload with same key returns 409 error.

Validation:
1. Frontend: schema validation (Zod or Yup) before submission.
2. Backend: DTO + class-validator + class-transformer.
3. Server re-validates everything regardless of frontend checks.

**4. Protected Routes (Frontend + Backend)**
Frontend protection:
1. Route guard checks auth state (isAuthenticated + roles).
2. On app boot, call /auth/me.
3. If access token expired, auto-call /auth/refresh and retry.
4. If refresh fails, redirect to login and preserve intended route.

Backend protection:
1. JwtAuthGuard verifies access JWT.
2. RolesGuard enforces role metadata.
3. Global exception filter normalizes 401/403/419-like session-expired responses.
4. Interceptor can attach request correlation ID and user context.

Login to protected-page flow:
1. User logs in successfully.
2. Cookies set by backend.
3. User opens protected page.
4. Frontend requests protected API.
5. Backend validates access token.
6. If valid, returns data.
7. If expired, frontend calls refresh endpoint.
8. Backend rotates refresh token and issues new access token.
9. Original request retries.
10. If refresh invalid, session is cleared and user redirected to login.

**5. PostgreSQL Schema Design**
Core tables and key fields:

users
1. id UUID PK
2. email CITEXT UNIQUE NOT NULL
3. password_hash TEXT NOT NULL
4. role user_role_enum NOT NULL DEFAULT customer
5. full_name TEXT
6. phone TEXT
7. onboarding_status onboarding_status_enum
8. onboarding_step SMALLINT
9. is_active BOOLEAN DEFAULT true
10. created_at TIMESTAMPTZ
11. updated_at TIMESTAMPTZ

devices
1. id UUID PK
2. user_id UUID FK users(id) ON DELETE CASCADE
3. brand TEXT NOT NULL
4. model TEXT NOT NULL
5. imei TEXT NULL
6. issue_type TEXT NOT NULL
7. notes TEXT
8. created_at TIMESTAMPTZ
9. updated_at TIMESTAMPTZ

bookings
1. id UUID PK
2. user_id UUID FK users(id)
3. device_id UUID FK devices(id)
4. store_id UUID FK stores(id) optional if multi-branch
5. technician_id UUID FK users(id) nullable until assigned
6. start_time TIMESTAMPTZ NOT NULL
7. end_time TIMESTAMPTZ NOT NULL
8. status booking_status_enum NOT NULL DEFAULT pending
9. issue_summary TEXT NOT NULL
10. estimated_price NUMERIC(10,2)
11. currency CHAR(3)
12. version INT NOT NULL DEFAULT 1 (optimistic locking)
13. created_at TIMESTAMPTZ
14. updated_at TIMESTAMPTZ
15. cancelled_at TIMESTAMPTZ nullable

auth_sessions
1. id UUID PK
2. user_id UUID FK users(id) ON DELETE CASCADE
3. refresh_jti UUID UNIQUE NOT NULL
4. refresh_token_hash TEXT NOT NULL
5. token_family_id UUID NOT NULL
6. replaced_by_session_id UUID nullable
7. user_agent TEXT
8. ip INET
9. expires_at TIMESTAMPTZ NOT NULL
10. revoked_at TIMESTAMPTZ nullable
11. created_at TIMESTAMPTZ

idempotency_keys
1. id UUID PK
2. user_id UUID FK users(id)
3. key TEXT NOT NULL
4. request_hash TEXT NOT NULL
5. response_status INT
6. response_body JSONB
7. expires_at TIMESTAMPTZ
8. created_at TIMESTAMPTZ
9. UNIQUE(user_id, key)

payments (future-ready)
1. id UUID PK
2. booking_id UUID FK bookings(id)
3. provider TEXT (mpesa)
4. merchant_request_id TEXT UNIQUE
5. checkout_request_id TEXT UNIQUE
6. amount NUMERIC(10,2)
7. status payment_status_enum (initiated, pending, success, failed, cancelled)
8. external_reference TEXT
9. callback_payload JSONB
10. created_at TIMESTAMPTZ
11. updated_at TIMESTAMPTZ

Indexes and constraints:
1. users(email) unique index.
2. bookings(user_id, created_at desc) index.
3. bookings(status, start_time) index.
4. bookings(technician_id, start_time) index.
5. Partial unique index for active slot uniqueness:
1. unique(technician_id, start_time, end_time) where status in (pending, confirmed, in_progress)
6. auth_sessions(user_id, revoked_at, expires_at) index.
7. payments(booking_id), payments(checkout_request_id) indexes.
8. CHECK end_time > start_time.
9. FK constraints for referential integrity.
10. Use soft delete only where audit/business needs justify it.

**6. API Design in NestJS**
Scalable module layout:
1. src/common: guards, interceptors, filters, decorators, pipes, constants.
2. src/config: env validation, typed config.
3. src/database: prisma/typeorm setup, migrations.
4. src/modules/auth
5. src/modules/users
6. src/modules/devices
7. src/modules/bookings
8. src/modules/payments
9. src/modules/admin
10. src/modules/health

Within each module:
1. controller: HTTP layer and request mapping only.
2. service: business rules and orchestration.
3. repository/data access: SQL/ORM queries and transactions.
4. dto: input/output contracts and validation.
5. entities/models: persistence structures.
6. tests: unit and integration per module.

Separation of concerns:
1. Controllers should not contain core business logic.
2. Services enforce workflows, state transitions, permissions.
3. Repositories isolate persistence details for testability and migration flexibility.

**7. Frontend Architecture (React + Vite + TailwindCSS v4)**
Recommended structure:
1. src/app: app shell, router, providers.
2. src/features/auth
3. src/features/onboarding
4. src/features/devices
5. src/features/bookings
6. src/features/admin
7. src/components: shared UI components.
8. src/lib: api client, query client, utils.
9. src/hooks: reusable hooks.
10. src/styles: Tailwind theme tokens and global styles.

State separation:
1. Server state: TanStack Query (caching, retries, stale times, invalidation).
2. UI/client state: Zustand (modals, stepper state, filters, local drafts).
3. Forms: React Hook Form + Zod for type-safe validation.

API integration:
1. Central API client with credentials included for cookie auth.
2. Response interceptors handle 401, trigger refresh once, then retry.
3. Avoid storing JWT in JS-accessible storage.

Reusability:
1. Domain components per feature.
2. Shared primitives (buttons, inputs, dialogs, tables) in components.
3. Keep feature hooks near feature domain to avoid global coupling.

**8. Security Design**
Threats and mitigations:

SQL Injection:
1. Use ORM/query builder parameterization.
2. No raw dynamic SQL without strict binding.

XSS:
1. React escaping by default.
2. Sanitize rich text input if ever supported.
3. Strong CSP headers; avoid dangerous inline scripts.

CSRF:
1. SameSite cookies + CSRF token (double-submit or synchronizer token).
2. Validate origin/referer on sensitive routes.

Auth brute-force:
1. Rate limit login/register/refresh endpoints (IP + email key).
2. Temporary lockouts and captcha after repeated failures.

Token theft/replay:
1. HttpOnly cookies.
2. Refresh rotation + reuse detection.
3. Session revocation and token family invalidation.

Transport and headers:
1. HTTPS only, HSTS enabled.
2. Helmet security headers.
3. Secure cookie flags.
4. CORS restricted to trusted frontend origin(s).

Input validation/sanitization:
1. DTO validation globally with whitelist and forbidNonWhitelisted.
2. Normalize email/phone formats.
3. Reject oversized payloads.

Operational security:
1. Secrets in vault/environment, never in code.
2. Audit logs for role changes and booking status changes.
3. Dependency scanning and regular patching.

**9. Scalability and Performance**
Horizontal scaling:
1. Keep NestJS stateless (no in-memory sessions).
2. Store session/token metadata in PostgreSQL/Redis.
3. Run multiple instances behind load balancer.

Database scaling:
1. Start with vertical scaling + proper indexing.
2. Add read replicas for heavy read workloads (availability search, dashboards).
3. Use connection pooling and query observability.

Caching:
1. Redis cache for:
1. availability responses
2. frequently accessed reference data (device models, issue categories)
3. rate-limit counters
4. idempotency keys
2. Use cache invalidation on booking updates.

Bottlenecks and mitigations:
1. Auth refresh storm: apply jittered refresh and backoff.
2. Booking slot contention: DB constraints + transactional slot locking.
3. Slow queries: indexing + query plans + pagination.
4. Webhook spikes: queue callbacks and process asynchronously.

When to move to microservices:
1. Separate services when team scale and domain complexity justify it.
2. Likely first split: payments/webhooks and notifications.
3. Keep strong contracts and outbox/event patterns before splitting.

**10. Future M-Pesa Integration**
Design now for future payments without coupling core booking flow.

STK Push flow:
1. Customer confirms booking and chooses pay.
2. Backend creates payment row with status initiated.
3. Backend calls M-Pesa STK Push API with unique reference/idempotency key.
4. Payment status moves to pending.
5. M-Pesa callback arrives asynchronously.
6. Verify callback authenticity and correlation identifiers.
7. Update payment row idempotently to success or failed.
8. Trigger booking status update if payment required for confirmation.

Callback security:
1. Validate source and signatures per provider guidance.
2. Use strict schema validation for callback payload.
3. Never trust callback blindly; verify against expected amount/reference.

Idempotent payment processing:
1. Unique constraints on merchant_request_id and checkout_request_id.
2. If callback repeats, return success without double state transition.
3. Maintain immutable payment event log for auditability.

**11. Deliverables Summary**
System architecture:
1. React SPA + NestJS modular backend + PostgreSQL + Redis + queue workers + load balancer + observability stack.

API endpoint list with responsibilities:
1. Auth: register, login, refresh, logout, me, revoke-session.
2. Onboarding: start, state, profile patch, device add/update/delete, complete.
3. Devices: CRUD user devices.
4. Bookings: CRUD, availability, status transition actions.
5. Admin: booking management, user role management, reporting.
6. Payments (future): initiate STK push, get status, callback endpoint.

Authentication flow diagram (step-by-step):
1. Register/Login.
2. Issue access and refresh cookies.
3. Access protected endpoint with access token.
4. On expiry, call refresh endpoint.
5. Rotate refresh token and issue new access token.
6. Revoke sessions on logout or token reuse.
7. Enforce RBAC on protected resources.

Booking flow diagram (step-by-step):
1. User selects device and slot.
2. Frontend submits create booking with Idempotency-Key.
3. Backend validates DTO and permissions.
4. Transaction checks slot and inserts booking.
5. DB uniqueness prevents concurrent double-booking.
6. Booking created as pending.
7. Admin/technician confirms and progresses status through allowed transitions.
8. User sees real-time status updates (polling/WebSocket optional).

Key trade-offs and decisions:
1. Modular monolith first vs microservices now:
1. Chosen modular monolith for faster delivery and simpler ops.
2. Cookies vs localStorage:
1. Chosen HttpOnly cookies for better XSS resilience, plus CSRF controls.
3. DB constraints vs app-only locking:
1. Chosen DB-enforced constraints as final guard against race conditions.
4. Immediate payment coupling:
1. Keep payment as decoupled module to avoid blocking booking core launch.

If you want, I can produce a concrete implementation blueprint next: exact NestJS module skeleton, DTO examples, SQL migrations, and frontend route/state map for the first production milestone.