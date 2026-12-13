# Native preview — SDK 58

This is an actual Expo/React Native client, not a wrapper of the website. It supports the existing server's guest room protocol: create/join, presence, queue, chat, reactions and Instagram ready state. Media playback in this preview is external only; it does not report native playback progress or synchronization. The current production web client and its provider adapters remain intact.

- Node >=22.13; in apps/client run npm install, npx expo install --check, npm run typecheck.
- Copy .env.example to .env. Set EXPO_PUBLIC_API_URL to the exact HTTPS origin of the deployed backend (not localhost on a physical phone). Set EXPO_PUBLIC_INVITE_ORIGIN to the public web origin if different.
- Start with npx expo start. Use a compatible Expo Go or a development build; signed device builds and provider tests are separate release gates. Android emulator uses 10.0.2.2 to access the host; physical phones need reachable LAN or HTTPS tunneling. Local cleartext HTTP can be blocked by the OS; prefer HTTPS. If using an alternate origin, explicitly add it to ALLOWED_WEB_ORIGINS on the server (same scheme as PUBLIC_ORIGIN). Do not expose bearer credentials over untrusted HTTP.
- Browser export: npx expo export --platform web. Serve it behind a same-origin reverse proxy with /api/session and /ws forwarded to the existing server. The Coolify production Dockerfile intentionally still serves the tested legacy browser client; swapping it would remove its working provider embeds.
- Expo preview CI exports JavaScript bundles for all platforms, not APK/AAB/IPA binaries. EAS preview/production profiles are starter configuration; com.duolumi.preview is provisional and signing/project ownership is not configured. No store publication.
- Native guest credentials are separate bearer sessions in SecureStore, bound to the configured API origin. They expire after 24h and are lost on backend restart. No durable accounts or refresh rotation yet.

Official compatibility: https://docs.expo.dev/versions/latest/ (SDK 58 / RN 0.88 / React 19.3). TikTok official commands: https://developers.tiktok.com/docs/en/embed-player. YouTube native referer and integrity requirements: https://developers.google.com/youtube/terms/required-minimum-functionality. Native real-player support for TikTok/YouTube/Instagram remains an explicit device verification gate.
