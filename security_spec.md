# Roamline Firestore Security Specification

## 1. Data Invariants
1. **PII Isolation**: Private user records (`/users/{userId}`) containing `email` and `gpsPrecision` are readable and writable strictly by the owner (`request.auth.uid == userId`).
2. **Opt-In Discovery**: Public profiles (`/publicProfiles/{userId}`) can only be listed when `resource.data.sharingGps == true`, and only created/updated by the profile owner with bounded string sizes and <= 8 hobbies.
3. **Participant-Scoped Friendships & Chats**: Friendships (`/friendships/{friendshipId}`) and chats (`/chats/{chatId}`) require `request.auth.uid in resource.data.participantIds` for reads/lists and enforce `participantIds.size() == 2`.
4. **Master Gate for Messages**: Messages under `/chats/{chatId}/messages/{messageId}` fetch the parent `/chats/{chatId}` document to confirm `request.auth.uid` is a current participant before allowing reads or creates.
5. **Immutable Ownership & Server Timestamps**: `uid`, `authorId`, `senderId`, `requesterId`, and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must strictly equal `request.time`.
6. **Verified Identity**: All write operations require `request.auth != null && request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **PII Cross-Read**: User B attempts `get(/users/userA)` -> DENIED (owner-only).
2. **Identity Spoofing on Moment**: User A creates `/moments/m1` with `authorId: "userB"` -> DENIED (`incoming().authorId == request.auth.uid`).
3. **Shadow Field Injection**: User A creates `/publicProfiles/userA` with extra ghost field `isAdmin: true` -> DENIED (`keys().hasOnly(...)`).
4. **ID Poisoning**: User A writes to `/moments/invalid$id..with..chars` -> DENIED (`isValidId(momentId)`).
5. **Unbounded Array Bomb**: User A writes 25 items into `publicProfiles.hobbies` -> DENIED (`hobbies.size() <= 8`).
6. **String Overflow (Denial of Wallet)**: User A writes a 5000-character `caption` on `/moments/m1` -> DENIED (`caption.size() <= 240`).
7. **Timestamp Forgery**: User A creates `/moments/m1` with a backdated client timestamp instead of `request.time` -> DENIED (`createdAt == request.time`).
8. **Immutable Field Tampering**: User A updates `/publicProfiles/userA` and changes `createdAt` or `uid` -> DENIED (`affectedKeys().hasOnly(...)` + immutability check).
9. **Unauthorized Chat Eavesdropping**: User C (not in `participantIds`) reads `/chats/chatAB/messages/msg1` -> DENIED (Master Gate parent lookup).
10. **Non-Participant Message Injection**: User C creates a message in `/chats/chatAB/messages/msg2` -> DENIED (Master Gate parent lookup).
11. **Terminal State Rollback on Friendship**: User A reverts an `'accepted'` friendship back to `'pending'` -> DENIED (terminal state lock).
12. **Blanket List Scraping of Ghost Profiles**: User B lists `/publicProfiles` without filtering `sharingGps == true` -> DENIED (`resource.data.sharingGps == true`).
