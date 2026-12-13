# Provider feasibility — initial evidence

Official references reviewed:

- https://developers.tiktok.com/docs/en/embed-player
- https://developers.tiktok.com/docs/en/embed-videos
- https://developers.google.com/youtube/iframe_api_reference
- https://developers.facebook.com/docs/graph-api/reference/instagram-oembed/

| Capability | TikTok | YouTube | Instagram |
|---|---|---|---|
| Public embedded content | documented player | documented IFrame | public embed, experimental in this app |
| Play/pause/seek | documented postMessage | documented API | not implemented; no verified official API |
| Time/duration/ended | documented events | documented API | unavailable |
| Autoplay | browser-dependent | browser-dependent | manual |
| Actual browser/device run | pending | pending | pending |
| Measured drift | pending | pending | not applicable |

TikTok accepts canonical video URLs and allowlisted short share links. Short link resolution is bounded, validates every redirect and pins public IPv4 DNS results; tests use simulated redirect responses. Live resolution still needs a manual check. YouTube supports watch, shorts and youtu.be links. Instagram uses the public embed path, not private endpoints; if the post cannot be embedded, open the canonical provider URL. The Meta oEmbed API itself is not integrated. No scraping, file proxy, account credentials or access bypass.

## Manual release gate

1. Serve Duolumi over HTTPS with exact PUBLIC_ORIGIN. Use separate devices/profiles and a publicly embeddable video of each provider.
2. Verify ready, play, pause, seek, ended, autoplay rejection and unavailable content for TikTok and YouTube. Repeat after changing media ten times. Check that the old iframe cannot influence the room.
3. Measure both players' reported positions after initial join, seek and reconnection under normal and throttled networks; record actual P50/P95 drift. The initial goal is 250–500 ms, not guaranteed.
4. Verify Instagram shows the same post on both clients; each manually starts it. Confirm clear external fallback for private/removed/blocked content and that it does not block other providers.
5. Test iOS Safari, Android Chrome, desktop Chrome/Firefox/Safari/Edge, mobile keyboard, safe areas and 320–3840px layout.
6. Exercise invitation abuse, reconnect after grace period, host migration, malformed events, flood, slow consumers, room expiry and sustained viewing.
7. Add durable session/account and room persistence, moderation, invite revocation and distributed rate limits before opening a public beta.

The Node integration suite and Playwright simulated-player suite are distinct from this manual provider gate. No measured browser results are recorded yet.

## Native preview status

| Provider | Desktop browser adapter | Native preview | Real iOS/Android evidence |
|---|---|---|---|
| TikTok | documented sync commands | external link only | pending |
| YouTube | documented sync commands | external link only | pending |
| Instagram | manual Together Mode | external link and shared ready state | pending |

YouTube requires API client identification via Referer or equivalent; error 153 indicates missing identification. Android WebView media integrity is a separate device constraint. See https://developers.google.com/youtube/terms/required-minimum-functionality. No native sync claim until real devices pass the gate.
