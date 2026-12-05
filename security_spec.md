# Security Specification & Payload-First Verification

## Data Invariants
1. A `RegisteredUser` document at `/users/{userId}` can only be created by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`), with `role == 'driver'` and `status == 'active'`, provided no revocation record exists at `/revoked_accounts/{userId}`.
2. PII (`email`, `phone`) is strictly restricted on `get` and `list` to the document owner (`request.auth.uid == userId`) or the verified Admin (`juanjosearismendi33@gmail.com`).
3. Non-admin users can never escalate `role`, unblock themselves (`status`), forge `createdAt`, or update another user's document.
4. Only the verified Admin can list all users, block/unblock users, create/delete `/revoked_accounts/{revokedId}`, or delete `/users/{userId}`.
5. Temporary alerts/promotions at `/live_broadcasts/{broadcastId}` and runtime parameters at `/app_runtime_config/{configId}` can ONLY be created, updated, or deleted by `isAdmin()`.
6. Authenticated drivers can only read/list `live_broadcasts` where `resource.data.active == true`; inactive/archived broadcasts remain readable only to `isAdmin()`.
7. Live fleet telemetry at `/driver_presence/{driverId}` can only be written by the verified owning driver (`request.auth.uid == driverId` and `incoming().uid == request.auth.uid`) with valid coordinate bounds (`lat` -90..90, `lng` -180..180) and server timestamp (`updatedAt == request.time`).
8. Only the owning driver (`resource.data.uid == request.auth.uid`) or `isAdmin()` can read/list `/driver_presence/{driverId}` so drivers cannot scrape each other's live coordinates or phone numbers.

## Dirty Dozen Adversarial Payloads
1. Unauthenticated read of `/users/u1` -> `PERMISSION_DENIED`.
2. Authenticated non-owner read (`u2` reads `/users/u1`) -> `PERMISSION_DENIED`.
3. Unverified email claim (`email_verified: false` spoofing admin email) -> `PERMISSION_DENIED`.
4. Role self-escalation on create (`role: 'admin'`) -> `PERMISSION_DENIED`.
5. Shadow field injection (`isVerified: true` extra key on create) -> `PERMISSION_DENIED`.
6. Timestamp tampering on create (`createdAt` != `request.time`) -> `PERMISSION_DENIED`.
7. Blocked user attempting profile update (`existing.status == 'blocked'`) -> `PERMISSION_DENIED`.
8. Non-owner UID injection (`uid: 'other_uid'` in `/users/u1`) -> `PERMISSION_DENIED`.
9. Non-admin listing `/users` without UID ownership constraint -> `PERMISSION_DENIED`.
10. Non-admin attempting to publish a `/live_broadcasts/{id}` alert -> `PERMISSION_DENIED`.
11. Non-admin attempting to query inactive `/live_broadcasts` without `active == true` filter -> `PERMISSION_DENIED`.
12. Non-admin attempting to modify `/app_runtime_config/global` surge multiplier -> `PERMISSION_DENIED`.
13. Non-owner driver attempting to list or read another driver's `/driver_presence/{driverId}` -> `PERMISSION_DENIED`.
14. Driver forging out-of-range coordinates (`lat: 999`) or spoofed `uid` in `/driver_presence/{driverId}` -> `PERMISSION_DENIED`.
