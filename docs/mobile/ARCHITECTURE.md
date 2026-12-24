# Mobile app: scope and architecture (EP-1301)

Status: proposed. The owner has not yet approved the scope below.

## Scope
- Two surfaces only in the first release: review (approve or request change on an asset, with the same gates as the web app) and notifications.
- Creation, workflow building and analytics stay on the web. Mobile reads and decides; it does not author.
- No direct provider calls from the device. All generation and publishing runs on the server.

## Architecture
- The mobile client talks only to the existing API routes. No separate mobile backend.
- Authentication uses the same session model as the web app, with short-lived access tokens and rotating refresh tokens (see apps/api/src/mobile/auth.ts).
- Push notifications go through the notification delivery path (EP-0310), with a device registration table that the owner must approve before rollout.
- In-app purchases are verified on the server against the store (see apps/api/src/mobile/iap.ts). The device never grants entitlements itself.
- Offline: review decisions are queued and sent when online, and a queued decision is refused if the asset version changed (version-bound approvals, EP-0308).

## Decisions the owner must make
1. Native (Swift and Kotlin) or cross-platform shell.
2. Whether push tokens are stored per device or per user.
3. Store accounts and the verifier credentials (needed for EP-1303 and for release).
4. Whether provider names appear in the mobile review screen (same rule as EP-0615).

## Non-goals for this release
Video editing, asset upload from the device, agent chat.
