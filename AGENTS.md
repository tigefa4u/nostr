# Project notes

`tigefa-notes` / "catatan" is a single-owner Nostr microblog: React 19 + MUI 7 + Vite 7 SPA served by a Cloudflare Worker, with D1 as the event store and a Durable Object as the Nostr relay coordinator. Read the codebase docs when behavior matters: `README.md`, `docs/Relay.md`, `docs/Blossom.md`, `docs/Localization.md`.

## Commands

- `npm test` — parser tests plus source-archive smoke test via Node test runner (`tests/*.test.ts`).
- `npm run check` — TypeScript only (`tsc --noEmit`).
- `npm run build` — regenerate `public/notes.zip` then Vite build into `dist/`.
- `npm run dev` — `npm run build && wrangler dev` (local Worker, local D1, no R2 binding).
- `npx wrangler deploy --env production` — production config (R2 `MEDIA`, custom domain). `npm run deploy` calls `wrangler deploy` without `--env production`, so don't assume it uses the production block.
- `npm run archive` builds `public/notes.zip` from the source tree via `scripts/make-archive.mjs`; `npm run build` runs it automatically before Vite, and the generated zip is gitignored.

## Code map

- `src/worker/index.ts` — Worker entry: routing, NIP-05, API endpoints (`/api/health|meta|dashboard|rates|preview|export`), Blossom handlers, D1 schema/seeding, NIP-11 document.
- `src/worker/relay.ts` — `NostrRelay` Durable Object: WebSocket auth/REQ/EVENT/COUNT/CLOSE, filters, broadcasting, internal `/__stats`.
- `src/worker/admins.ts` — `APP_ADMIN_NPUBS` parsing (npub/hex, whitespace/comma), caching, `DEFAULT_ADMIN_NPUBS`.
- `src/worker/seed.ts` — deterministic seed key and demo event/profile statements.
- `src/worker/schema.ts` — idempotent D1 DDL and D1 query helpers (no migration files).
- `src/worker/nostr.ts` — event hashing/signing/verification, filter matching, kind semantics.
- `src/shared/types.ts` — shared event/API/media types and validation limits.
- `src/lib/nostrClient.tsx` — login (nsec in localStorage or NIP-07), admin allowlist check, publish kind 1 with NIP-42 AUTH, kind 10002/10063 discovery, Blossom upload signing.
- `src/lib/nostrData.ts` — all feed/thread/profile reads over WebSocket REQ; like/unlike/bookmark writes.
- `src/lib/focus.ts` — local OR-topic filtering from kind 0 metadata focus.
- `src/localization/` — `LocalizationContext.tsx`, `types.ts`, `messages/*` (`id.ts` + `en.ts` per domain).
- `src/views/` — Home, Explore, Saved, NoteDetail, Profile, Archive, Dashboard. Routing is in `src/lib/router.tsx` and `src/App.tsx`.
- `docs/nips/` — read-only NIP reference submodule.

## Invariants and pitfalls

- **Read path is Nostr over WebSocket**, not REST feeds. The client sends REQ to same-origin `/relay` (alias `/nostr`) for notes/interactions, and also reads kind 0 profile metadata (app profile and note authors) from the public relays in `src/shared/relays.ts` (same list as NIP-05, signature-verified, 5-minute cache). Global kind 0 takes precedence for display; local relay and env remain fallbacks. Only metadata/dashboard/rates/link-preview/archive use `/api/*`.
- **Writes are admin-only.** The relay accepts EVENT only after NIP-42 AUTH (kind 22242, ±600s `created_at`, matching challenge/relay URL) and requires the event pubkey to be in `APP_ADMIN_NPUBS`. `auth_required` in NIP-11 is still `false`; don't "fix" it by assuming open writes.
- **Seed/demo author ≠ default admin.** Demo notes and the demo author kind 0 are signed by `getSeedPubkey()` (derived from SHA-256 of the hardcoded `tigefa-notes-seed-key`; npub `npub1h9uejw344sdtf2thpmpa3hs3rnxpdl8v9tjqvd78hwhqhk8nr6js75p2w7`). Default `APP_ADMIN_NPUBS` is `npub1mazv30wv7ps559ldtcucjghjxfu8wmma2xfy22dl4y5zcaxehe8qjpgyh3` (`df44c8bd...`). NIP-05, `/api/meta` profile fallback, and NIP-11 use the first admin pubkey; admin-authored events use the admin pubkey. `/.well-known/nostr.json` must stay byte-compatible with `https://tigefa.dev/.well-known/nostr.json` (names `sugeng`/`tigefa`/`_` and the same external relay list). The seed secret is public/hardcoded, so never add the seed pubkey to the admin allowlist.
- **Schema/seed timing:** D1 DDL runs idempotently on API/Blossom requests (`ensureDatabase`) and relay WebSocket upgrades (`ensureSchema`). Demo seeding runs only through `ensureDatabase` when kind-1 count is 0 — hitting the relay alone does not seed; `/api/health` or `/api/meta` does.
- **Single Durable Object:** all WebSocket connections use `idFromName('main')`. Event data lives in D1 (`nostr_events`, `nostr_tags`), not DO storage; DO state is connection/subscription metadata stored in WebSocket attachments.
- **Blossom is content-addressed and admin-authenticated:** uploads are `PUT /blossom/upload` with BUD-11 kind 24242 (`t` includes `upload`, `x` = SHA-256, optional matching `server`, future `expiration`, `created_at <= now+300`). Preview has no R2, so blobs fall back to D1 `media_blobs` base64 (`blossom/<sha256>`); production uses R2 `MEDIA` with streamed reads and range GETs. Uploads are max 10 MB and sniffed as JPEG/PNG/WebP/GIF/AVIF/MP4; notes attach max 4 media via NIP-92 `imeta`, rendering images in a grid/lightbox and MP4 inline with the branded `VideoPlayer` (custom play/pause, seek, mute, fullscreen controls and catatan watermark).
- **Localization:** all new UI copy goes into both the `id` and `en` objects of the relevant catalog under `src/localization/messages/`; `en` is typed against the `id` keys. Default language is `id`; persisted in `localStorage` as `catatan.language`. Known gaps: client error defaults (`api.ts`, `nostrClient.tsx`, `nostrData.ts`, `useFeed.ts`), worker/API/NIP-11 errors, and export text are Indonesian-only.
- **Routes and storage keys keep Indonesian names** (e.g. `/jelajah`, `/disimpan`, `/arsip`, `catatan.theme`, `catatan.nostr.session`) regardless of UI language. Don't rename them for i18n.
- **Security-sensitive client state:** nsec mode stores the private key in localStorage (`catatan.nostr.session`). Don't add logging of session material.
- **Docs reflect current gaps:** test coverage is limited to parser tests and the source-archive smoke test (`npm test`); Blossom has no list/mirror/UI-delete flow; relay has no write federation/NIP-65, no read auth, and no profile-edit UI (clients only read kind 0 metadata from the public NIP-05 relay list).

Keep docs and AGENTS in sync when changing relay limits, NIP support, Blossom auth/storage, or localization coverage.
