# Security Specification — ФК «Славия-Мозырь» Portal CMS

## 1. Access Control Model & Data Invariants

- **Default-Deny**: Root match `/databases/{database}/documents/{document=**}` denies all reads and writes by default.
- **Bootstrapped Admin**: `feschaaa@gmail.com` (with `email_verified == true`) is the primary bootstrapped administrator. Additional administrators are stored in `/admins/{adminUid}` with `role == 'admin'`.
- **Public Content Collections** (read-only for visitors, full CRUD for verified admins):
  - `/players/{playerId}`: Roster records + compressed portrait data URLs (`<= 450,000` chars).
  - `/news/{articleId}`: Club news articles + optional compressed cover photo (`<= 450,000` chars).
  - `/matchCenter/nextMatch`: Single featured next match preview & countdown metadata.
  - `/matchCenter/standings`: Single Belarusian Premier League standings document (up to 24 rows, up to 8 grounding source links).
  - `/fixtures/{fixtureId}`: Club calendar fixtures and match results.
  - `/storeKits/{kitId}`: 3D ring store catalog items + transparent PNG data URLs (`<= 450,000` chars).
  - `/partners/{partnerId}`: Official club sponsors and league partners.
  - `/siteConfig/{configId}`: Only `shopInfo`, `socials`, or `clubContacts` documents.
- **PII-Isolated Collections**:
  - `/admins/{adminUid}`: Admin emails and UIDs. `get` allowed for `isAdmin()` or the signed-in user reading their own doc (`request.auth.uid == adminUid`). `list`, `create`, `delete` restricted to `isAdmin()`. `update` denied (delete and recreate to rotate).
  - `/storeOrders/{orderId}`: Contains customer name and phone/Telegram contact. `get` and `list` strictly restricted to `isAdmin()` or the order owner (`resource.data.userId == request.auth.uid`). `create` allowed for any verified signed-in user with `incoming.userId == request.auth.uid`, `status == 'new'`, `createdAt == request.time`, `updatedAt == request.time`. `update` allowed for admins changing only `status` & `updatedAt`, or owners cancelling their own `new` order. `delete` restricted to `isAdmin()`.
- **Timestamp & Shape Integrity**:
  - All `createdAt` / `updatedAt` fields must equal `request.time` via Firestore `serverTimestamp()`.
  - Every document validates `keys().hasOnly(...)` and `keys().hasAll(...)` plus field types, enums, string length caps, and array length caps.

## 2. Adversarial Red-Team Cases ("Dirty Dozen")

1. **Unauthenticated Write**: Anonymous user attempts `setDoc(/players/p1, ...)` → DENIED (`isAdmin()` false).
2. **Self-Privilege Escalation**: Non-admin authenticated user attempts `setDoc(/admins/{ownUid}, { role: 'admin', ... })` → DENIED (`create` requires existing `isAdmin()`).
3. **PII Harvesting (`storeOrders`)**: Non-admin user attempts `getDocs(/storeOrders)` without `where('userId', '==', uid)` or attempts `getDoc(/storeOrders/otherUserOrder)` → DENIED (`resource.data.userId == request.auth.uid` fails).
4. **PII Harvesting (`admins`)**: Non-admin user attempts `getDocs(/admins)` → DENIED (`list` requires `isAdmin()`).
5. **Cross-User Order Spoofing**: Signed-in user A creates `/storeOrders/ord1` with `userId: 'userB'` → DENIED (`incoming.userId == request.auth.uid`).
6. **Order Status Tampering on Create**: Signed-in user creates `/storeOrders/ord1` with `status: 'completed'` → DENIED (`incoming.status == 'new'`).
7. **Immutable Field Overwrite on Order Update**: User updates their own order to change `totalByn: 0` or `userId` → DENIED (action-based update locks all fields except `status` and `updatedAt`).
8. **Payload Bloat / DoS**: Admin or user submits a `photoSrc` of 900,000 bytes or `paragraphs` with 500 elements → DENIED (`size() <= 450000`, `paragraphs.size() <= 20`).
9. **XSS Scheme Injection**: Admin submits `websiteUrl: "javascript:alert(1)"` or `imageSrc: "javascript:..."` → DENIED (URL regex enforces `https?://` and image regex allows only `https?://`, `/...`, or `data:image/(png|jpeg|jpg|webp);base64,...`).
10. **Timestamp Spoofing**: Client sends `updatedAt: new Date(2099, 0, 1)` instead of `serverTimestamp()` → DENIED (`updatedAt == request.time`).
11. **Arbitrary Field Injection**: Write includes undocumented key `isSuperAdmin: true` → DENIED (`keys().hasOnly(...)`).
12. **Path Traversal / Arbitrary Config ID**: Admin writes `/siteConfig/evilDoc` or `/matchCenter/unknownDoc` → DENIED (explicit document ID allowlist).
