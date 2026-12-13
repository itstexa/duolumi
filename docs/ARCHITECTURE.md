# Incremental architecture migration

Phase 0: existing Node HTTP/WS server retained; exact browser origin allowlist added and guest bearer session separated. Existing browser clients continue using cookies. Native sessions use a separate endpoint and socket, require a bearer token, reject cookies, and accept no Origin or an explicitly trusted Origin on WS. All allowed web origins use one protocol to avoid weakening Secure cookies. No wildcard CORS.

Phase 1: apps/client is an isolated Expo Router/React Native TypeScript client using the existing authoritative room protocol. The preview implements guest create/join, chat, presence, reactions and queue; it is not yet the production frontend and has no native embedded player.

Phase 2: matching original vector identity, editorial palette and adaptive landing across current web and preview. PNG store icon, onboarding sequences, localization and production brand assets remain unfinished.

No PostgreSQL, social accounts, voice, push, incoming share extension, store signing, actual device test or measured native playback implemented. Keep the current Docker web deployment intact until the new client reaches feature parity. See MOBILE_DEVELOPMENT.md and feasibility.md.
