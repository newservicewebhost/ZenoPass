# ZenoPass Firestore Security Specification

## 1. Data Invariants
1. A `UserProfile` document at `/users/{userId}` can only be read by its owner or an administrator, and users cannot escalate their own `accountStatus` to bypass suspension or grant admin privileges.
2. An `AdminRole` document at `/admins/{adminId}` can only be created, updated, or deleted by an existing verified administrator.
3. A `VpnServer` document at `/servers/{serverId}` is publicly readable as a non-PII catalog, while mutations are strictly limited to administrators.
4. An `IssueReport` document at `/issueReports/{reportId}` must bind `userId == request.auth.uid`, initialize `status == 'open'` and `adminResponse == ''`, and prevent non-admins from mutating `status` or `adminResponse` or modifying resolved tickets.
5. A `SpeedLog` document at `/speedLogs/{logId}` is immutable after creation and scoped strictly to its owner (`userId == request.auth.uid`) or an administrator.
6. A `UsernameClaim` document at `/usernames/{username}` allows single-document availability lookup (`get`) while blocking `list` enumeration, and may only be created by a verified user claiming `uid == request.auth.uid` and deleted only by that owner or an admin.
7. An `AffiliateConfig` document at `/affiliateConfig/settings` can only be written by verified admins; `/affiliatePartners/{uid}` and `/referrals/{id}` creations are blocked when `programEnabled == false` and strictly enforce `status == 'approved'` (only when `approvalMode == 'automatic'`) or `status == 'pending'` (when `approvalMode == 'manual'`), preventing users from self-approving referrals or payouts.
8. All `createdAt` and `updatedAt` timestamps must equal `request.time`.
9. A `UserDevice` document at `/devices/{deviceId}` can only be created, listed, modified, or deleted by its verified owner (`userId == request.auth.uid`) or an administrator, preventing cross-account device hijacking.
10. A `PromoCoupon` document at `/promoCoupons/{code}` permits exact single-document `get` lookup by code while blocking non-admin `list` enumeration, and non-admins may only atomically increment `usedCount` by `+1` within `maxUses` without altering discount rate or active status.
11. A `UserNotification` document at `/notifications/{notificationId}` restricts reads/lists strictly to `userId == request.auth.uid` or admins, and owners may only toggle the `read` state.
12. An `AdminAuditLog` document at `/adminAuditLogs/{logId}` is append-only by verified admins (`adminUid == request.auth.uid`, `createdAt == request.time`) and immutable (`update: false, delete: false`).

## 2. Adversarial ("Dirty Dozen") Payloads Blocked by Rules
1. Unauthenticated `get` / `list` on `/users/user_1` -> `PERMISSION_DENIED`
2. Unverified email spoof (`email: "newservicewebhost@gmail.com", email_verified: false`) writing to `/servers/de-fra` -> `PERMISSION_DENIED`
3. Privilege escalation: User creating `/admins/{uid}` for themselves -> `PERMISSION_DENIED`
4. Shadow field injection: User creating `/users/{uid}` with extra field `isAdmin: true` -> `PERMISSION_DENIED`
5. Cross-user PII read: User A reading `/users/{userB}` -> `PERMISSION_DENIED`
6. Cross-user report spoofing: User A creating `/issueReports/{id}` with `userId: "userB"` -> `PERMISSION_DENIED`
7. State shortcutting: User creating `/issueReports/{id}` with `status: "resolved"` -> `PERMISSION_DENIED`
8. Terminal state tampering: User updating an already `resolved` `/issueReports/{id}` -> `PERMISSION_DENIED`
9. Admin response forgery: Non-admin user updating `adminResponse` on `/issueReports/{id}` -> `PERMISSION_DENIED`
10. ID poisoning: Creating `/issueReports/<1500-char string>` -> `PERMISSION_DENIED`
11. Timestamp forgery: Creating `/speedLogs/{id}` with backdated `createdAt` (`!= request.time`) -> `PERMISSION_DENIED`
12. Blanket list scraping: Non-admin listing `/issueReports` without `where('userId', '==', uid)` -> `PERMISSION_DENIED`
