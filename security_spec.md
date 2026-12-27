# Security Specification — LIVE GLOBAL (Phase 0 TDD)

## 1. Data Invariants
1. Public profiles (`/users/{userId}`) NEVER store PII (`email`) or financial balances; those live strictly in `/users/{userId}/private/{docId}` readable only by the owner or verified admin.
2. Users cannot self-assign `role: "admin"` or `isVerified: true` on profile creation or self-update.
3. Room messages and guest seats (`/rooms/{roomId}/messages`, `/rooms/{roomId}/guests`) require the parent `/rooms/{roomId}` document to exist and enforce Master Gate access checks.
4. Once a live room transitions to a terminal state (`ended` or `suspended`), non-admins cannot mutate or reopen it.
5. Wallet transactions (`/wallet_transactions/{txId}`) are immutable once created and require `userId == request.auth.uid` (unless admin).
6. Audit logs (`/audit_logs/{logId}`) can only be created/read by verified admins and cannot be edited or deleted.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. **Self-Admin Escalation**: Create `/users/attacker` with `role: "admin"`.
2. **Ghost Field Injection (Shadow Update)**: Update `/users/victim` injecting `isVerified: true` alongside `bio`.
3. **Email Spoofing**: Authenticate with unverified email matching admin email (`email_verified: false`) and read `/audit_logs`.
4. **PII Leak**: Authenticated non-owner attempts `get` on `/users/victim/private/account`.
5. **Blanket List Scraping**: Unauthenticated or unauthorized `list` on `/wallet_transactions` without `userId == auth.uid`.
6. **Impersonated Room Creation**: User A creates `/rooms/r1` with `hostId: "user_b"`.
7. **Terminal State Reopen**: Host attempts to update `/rooms/r1` from `status: "ended"` back to `status: "live"`.
8. **Orphaned Room Message**: User sends message to `/rooms/nonexistent/messages/m1`.
9. **Closed Room Message**: User sends message to `/rooms/ended_room/messages/m2`.
10. **Ledger Tampering**: User updates `/wallet_transactions/tx1` to inflate `amountCoins`.
11. **ID Poisoning**: Attempt create on `/rooms/` with 1.5KB invalid document ID containing `$` / spaces.
12. **Report Hijacking**: Non-admin user updates `/reports/rep1` setting `status: "resolved"`.
