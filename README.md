# Duolumi

Watch together. Laugh together. Be together.

A first runnable social-watch foundation, not a production-ready release. No screen capture, video relay or media downloads. Each browser loads the provider directly.

## Run

Node.js 22 or newer:

    npm install
    npm run check
    npm test
    npx playwright install chromium
    npm run test:e2e
    npm start

Open http://localhost:3000 in two independent browser profiles. Enter a guest name, create a Duo room, share the invite URL, add a public video. Use the room controls rather than the provider's local controls to synchronize play/pause/seek. The guest cookie identifies a browser for 24 hours; separate tabs share the identity.

Docker: copy .env.example to .env, set PUBLIC_ORIGIN to the exact browser-facing origin, and run docker compose up --build. On Coolify use the Dockerfile, port 3000, PUBLIC_ORIGIN=https://your-domain and a TLS reverse proxy with WebSocket upgrade support. Health/readiness endpoints are /healthz and /readyz. For the local Coolify mapping 18750:3000, set PUBLIC_ORIGIN=http://localhost:18750 and ALLOWED_WEB_ORIGINS=http://127.0.0.1:18750 (or reverse the two). Both must be exact origins with the same scheme. Keep production origins HTTPS and use WSS. Native guest clients use POST /api/native/session and /ws/native with Authorization: Bearer <token>; never put tokens in URLs. Native guest sessions are in memory and expire after 24 hours; this is not yet persistent account authentication. Run exactly one replica: rooms, guest sessions and queue history are intentionally in memory and are lost on restart.

## Architecture

Single Node HTTP/WebSocket process, modular room state, URL parser, shared sync reducer, and provider-specific browser adapters. Native browser UI with no build step. Room mutations are server-authoritative; stale playback revisions are rejected. Clock RTT sampling and bounded seek correction are implemented. Invite-only rooms use random 144-bit codes. Guest cookies are HttpOnly, SameSite=Strict, Secure on HTTPS; WebSocket upgrades require exact origin and a valid session. Canonical URL parsing never makes server-side requests. TikTok short-link resolution uses bounded allowlisted redirects and pinned public IPv4 DNS results. Basic payload, connection, rate and memory bounds are included. No account login, passwords, tracking or third-party credentials.

## Provider status

See docs/feasibility.md for evidence and manual checks. TikTok and YouTube controls use documented interfaces; Instagram is an experimental public embed with manual playback, per-video ready acknowledgments and external fallback. No claim of real device verification or measured synchronization accuracy.

## Scope and limitations

- Implemented: invite-only Duo or 12-person rooms, guest identity, host/everyone modes, queue add/remove/reorder/play-now/next/previous, synchronized room controls, chat, emoji reactions, presence, reconnect and host migration, responsive dark UI.
- Not implemented: persistent accounts, PostgreSQL/Redis, public/friends rooms, moderation, vote/turn modes, voice, collections, share sheet/PWA, light theme, real device/provider E2E, load tests and distributed scaling.
- Room invite links are bearer secrets; anyone with a link can join while capacity allows. No revocation or moderation yet. Do not use for sensitive or public production traffic.
- Local provider controls remain available; they do not send room-wide commands. Use the room controls for authoritative changes. Browser autoplay restrictions can require interaction on each client.
- Integration tests exercise the actual WebSocket server; Playwright tests exercise two browser contexts with a simulated TikTok iframe, not real provider playback. The 250–500 ms target remains unmeasured. See the feasibility checklist before release.
