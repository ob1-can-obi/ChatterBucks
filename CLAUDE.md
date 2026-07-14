<!-- GSD:project-start source:PROJECT.md -->
## Project

**ChatterBucks**

ChatterBucks is a group expense-sharing app for trips and shared spending, built around a real-time group chat. Instead of one person later playing accountant in Splitwise or SPLID, people just *talk* about spending in the chat ("I covered the Airbnb," "Sarah got dinner, ~$120, split 4 ways," + a photo of the receipt), and an LLM participates like another member of the group — reading the conversation and continuously producing an accurate, itemized, editable ledger of who paid, who owes whom, and how much. It targets groups who want expense-splitting to be conversational and effortless rather than a manual bookkeeping chore.

**Core Value:** Turn a messy group conversation (text + receipt photos) into a correct, verifiable, editable ledger of who owes whom — automatically, with every AI-derived expense traceable back to the exact chat message it came from. **If everything else fails, the chat → cited, editable ledger must work.**

### Constraints

- **Platform**: Phone-dimension **web app first** (for fast iteration/testing), then package to native iOS + Android — architected so the native build is nearly free rather than a rewrite.
- **AI provider**: Claude — Sonnet 5 default (multimodal for receipt photos; high-res vision tier). Grounding uses **schema-enforced, server-validated citations** (a required `source_message_ids` field on the extraction tool, verified server-side against the real message context) — **not** the native Citations API, which research found is text-only (can't cite receipt images) and incompatible with structured tool output.
- **Trust model**: The AI never has authority — every AI action must be human-overridable and auditable. This is a hard product constraint, not a nice-to-have.
- **Scope discipline**: v1 must land the core (chat → cited, editable ledger) before the heavier subsystems (full real-time presence, multi-currency FX, full split flexibility). Payment links are explicitly a later phase.
<!-- GSD:project-end -->

<!-- GSD:stack-start source:research/STACK.md -->
## Technology Stack

## Recommended Stack at a Glance
## Recommended Stack
### Core Technologies
| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Expo (SDK) | **57** (57.0.4, npm `latest` as of 2026-07-13) | Managed React Native framework — build, native modules, OTA updates, EAS | Confirmed via npm registry `dist-tags.latest` — SDK 57 is Expo's own designated current stable, not a beta. Bundles React Native 0.86 and React 19.2. Only viable way to hit the "near-zero-rewrite to native" constraint without hand-rolling native tooling. **Confidence: HIGH** |
| React Native | 0.86.0 (bundled by Expo 57) | Native UI runtime, shared across iOS/Android/Web | New Architecture (Fabric/TurboModules/JSI) is **mandatory** from SDK 55 onward — the legacy bridge is fully removed, no opt-out. Any third-party native module you add must be New Architecture-compatible; check before adopting. **Confidence: HIGH** |
| React | 19.2.7 | UI library | Ships with RN 0.86/Expo 57. No action needed beyond letting Expo manage the pin. **Confidence: HIGH** |
| Expo Router | 57.0.4 (versioned in lockstep with `expo`) | File-based navigation, works identically on native and web | As of SDK 54–57, Expo Router on web is "production-grade": Metro (not Webpack) now bundles the web target too, so native and web share one bundler and mostly one router config — this is the single biggest reason the web-first-then-native plan is realistic in 2026, vs. the split-bundler setup of a few years ago. Static rendering to HTML is the default, deployable via EAS Hosting. **Confidence: HIGH** |
| TypeScript | **5.9.x** for the project baseline; 7.0.2 is npm's `latest` tag (shipped 2026-07-08) but is 5 days old at time of writing | Type safety across client, Edge Functions, and Claude tool schemas | TS 7.0 ("Project Corsa") is a from-scratch Go-native compiler port shipping real 8–12x build/typecheck speedups — genuinely worth adopting. But it is days old; Metro strips types via Babel (not `tsc`) so the bundler itself is low-risk, but verify `typescript-eslint`, editor tooling, and any `ts-node`-style scripts in your CI before committing. Start on 5.9.x if you want zero first-week friction, or spike TS 7 for a day and adopt it if `expo-doctor`/lint/CI are clean — the migration is expected to be low-friction since Corsa targets compiler-level parity. **Confidence: MEDIUM** (version numbers verified live; ecosystem-catch-up risk is a judgment call, not a documented fact) |
| Supabase (Postgres, Auth, Storage, Realtime, Edge Functions) | Postgres 17 (Supabase's 2026 default; PG14 was deprecated 2026-07-01) · `@supabase/supabase-js` 2.110.3 | Unified backend: relational DB for the ledger/audit trail, auth (email + OAuth), file storage for receipts, realtime pub/sub for chat, serverless functions to call Claude | A ledger with splits, audit history, and settle-up math is fundamentally relational — Postgres with real joins and transactions beats a document store here. One vendor covers DB+Auth+Storage+Realtime+Functions, which matters for a small team's velocity and bill. Realtime ships **dedicated Presence and Broadcast primitives purpose-built for "who's online"/"who's typing"**, not just generic pub-sub. **Confidence: HIGH** |
| `@anthropic-ai/sdk` (TypeScript) | 0.111.0 (npm `latest`, published 2026-07-10) | Official Anthropic client for the Messages API (vision, tool use, citations) | This is the plain Messages API SDK, not the "Claude Agent SDK" (a different package aimed at autonomous multi-step coding-agent loops with file/bash access). ChatterBucks needs bounded calls — read a chat burst + optional receipt photo, emit 0–N tool calls — which is exactly the Messages API's shape; reaching for the Agent SDK here is over-engineering. Still pre-1.0 (0.x), so expect occasional minor-version breaking changes — pin reasonably tightly. **Confidence: HIGH** |
| Claude Sonnet 5 | API ID: `claude-sonnet-5` | Primary model for reading chat + receipt photos and emitting structured expense JSON | Verified current (2026-07-13) via `platform.claude.com`. "Best combination of speed and intelligence," multimodal, 1M-token context, supports strict tool use. Crucially, Sonnet 5 sits in Claude's **high-resolution vision tier** (2576px long edge / 4784 visual tokens) — same tier as Opus 4.8 and Fable 5 — while Haiku 4.5 is capped at the standard tier (1568px/1568 tokens). For dense, multi-line itemized receipts, the higher tier meaningfully reduces the chance of downsampled, unreadable line items. Introductory pricing $2/$10 per MTok through 2026-08-31, then $3/$15. **Confidence: HIGH** |
| Dinero.js | 2.0.2 | Currency-safe monetary arithmetic and formatting | v2 shipped stable in March 2026 (complete rewrite: tree-shakable functions, integer minor-unit storage, compile-time currency mismatch safety). Its `allocate()` function splits an amount across ratios and deterministically assigns leftover pennies — this is the exact primitive "split equally / by shares / by percentage" needs to avoid the classic 1-cent-lost-on-a-3-way-split bug. **Confidence: HIGH** |
### Supporting Libraries
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `zustand` | 5.0.14 | Lightweight client-side state (UI state, ephemeral chat draft state, auth session) | Default for React Native state in 2026 — 1.2KB, no boilerplate. Pair with TanStack Query rather than reaching for Redux Toolkit unless the team exceeds ~10 engineers or needs strict action-log auditability. |
| `@tanstack/react-query` | 5.101.2 | Server-state caching, mutations, pagination (message history, ledger queries) | Use for anything fetched via `supabase-js` that isn't already streamed through a Realtime subscription; feed Realtime events into the Query cache (`queryClient.setQueryData`) to unify both. |
| `@shopify/flash-list` | 2.3.2 | Virtualized list for the chat message feed and expense/ledger lists | Chat apps accumulate thousands of messages; `FlatList` degrades (blank flashes, scroll jank) well before that. FlashList v2 dropped the old `estimatedItemSize` requirement, lowering the adoption cost further. Start with FlashList from day one rather than migrating later. |
| `nativewind` | **4.2.6** (stable) | Tailwind-style utility styling shared across native and web | v5 exists only as a `preview` npm dist-tag (`5.0.0-preview.4`), **not** stable — several web sources claimed v5 was current; the npm registry says otherwise. Use 4.2.6. |
| `zod` | 4.4.3 | Runtime schema validation; single source of truth for expense/tool JSON shapes | Zod v4 ships a native `z.toJSONSchema()` — define your `create_expense`/`update_expense` payload once in Zod, derive both the Claude tool `input_schema` and your server-side runtime validator from it. Don't add the third-party `zod-to-json-schema` package; it doesn't support Zod v4 and is unmaintained as of Nov 2025. |
| `@trigger.dev/sdk` (Trigger.dev) | 4.5.3 | Reliable, debounced background jobs that call Claude | Supabase Edge Functions' native "Background Tasks" (`EdgeRuntime.waitUntil`) have **no documented retry or failure-recovery guarantee** and a hard 400s ceiling even on paid tier — not sufficient on its own for "must not silently drop a Claude call." Trigger.dev is open-source/self-hostable and has first-class **debounce** (with `maxDelay`) — exactly the primitive needed to wait for a pause in a rapid-fire chat burst before invoking the model once, instead of once per message. |
| `expo-image` | 57.0.0 | Optimized image rendering/caching (receipt thumbnails, avatars) | Use instead of RN's core `Image` for caching and performance; version tracks the Expo SDK. |
| `expo-image-picker` | 57.0.2 | Camera/gallery capture for receipt photos, on native **and web** (browser file input) | Full web support matters for the phone-dimension-web-first plan — no platform-specific fork needed for the capture flow. |
| `expo-image-manipulator` | 57.0.2 | Client-side resize/compress/reformat before upload | iOS camera photos are HEIC by default — **Claude's vision endpoint only accepts JPEG/PNG/GIF/WebP**, so convert to JPEG here. Also resize to roughly 1568–2576px long edge (matches Claude's vision resolution tiers) before upload: this cuts Supabase Storage/egress cost, cuts upload latency, and avoids Claude's stricter per-image dimension limit that kicks in above 20 images in one request. |
| `date-fns` | 4.4.0 | Date formatting/arithmetic (message timestamps, trip date ranges, FX-rate-as-of-date) | Lighter and more tree-shakable than Moment/Luxon for RN bundles; use native `Intl` for locale-aware currency/number display instead of a formatting library. |
| `react-native-url-polyfill`, `@react-native-async-storage/async-storage`, `expo-secure-store` | 3.0.0 / 3.1.1 / 57.0.0 | Required plumbing for `supabase-js` session persistence on native | `supabase-js` needs `URL`/`fetch` polyfills and a storage adapter on RN; use `expo-secure-store` for the session token (not plain AsyncStorage) since it's the auth credential. |
| `@sentry/react-native` (with `@sentry/react-native/expo` config plugin) | current | Crash reporting + performance monitoring across native and web | The Expo config plugin auto-wires source-map upload for `eas build`/`expo run`. Verify native init is actually wiring up (a JS-only install gives a false sense of coverage — native crashes need the native layer initialized too). |
### Development Tools
| Tool | Purpose | Notes |
|------|---------|-------|
| EAS Build / EAS Submit / EAS Update | Native builds, app store submission, OTA JS updates | This is the concrete mechanism behind "near-zero-rewrite to native": the same Expo Router codebase that ships to web via EAS Hosting also builds to iOS/Android via `eas build` once you're ready, with no separate native project to maintain. |
| `expo-doctor` | Pre-flight dependency/config sanity check | Run before every SDK upgrade and periodically in CI; catches native-module/Architecture mismatches early. |
| Jest + React Native Testing Library | Unit/component tests | Standard RN testing pair; works unchanged across the native/web targets Expo produces. |
| Maestro | End-to-end testing (chat flow, receipt capture, settle-up) | Current standard for RN E2E — YAML-driven, works against both simulators/emulators and EAS-built binaries; lower maintenance burden than Detox for a small team. |
| ESLint (`eslint-config-expo`) + Prettier | Lint/format | Use Expo's own config as the base rather than hand-rolling. |
## Key Architectural Decisions
### 1. Cross-platform path: Expo + React Native Web holds up in 2026
- `react-native-web` adds roughly 30–40KB gzipped over a bare React DOM bundle, plus the RN component set. Acceptable for an authenticated app (not a marketing/SEO site).
- Some native-only libraries need a `.web.tsx` fallback or don't have one. Concretely for this product: `expo-image-picker` (full web support, verified above), `expo-notifications` (native push vs. web push differ — not core for v1), and any future native-only chat SDK. This is itself an argument for building chat UI on Expo/RN primitives rather than bolting on a chat vendor's native-only kit.
- **Bare React Native (no Expo) + manual RNW wiring** — more low-level control, but loses EAS Build/Submit/Update and Expo's managed native-module ecosystem; higher ongoing maintenance for a small team, for no benefit this project needs.
- **Separate web app (Next.js/Vite) now, React Native app later** — directly violates the "near-zero-rewrite" constraint; two codebases to keep in sync from day one.
- **Flutter (web + mobile from one codebase)** — genuinely single-codebase too, but Dart, not TS/JS; loses the shared-language benefit with a JS-heavy backend/AI layer and forfeits the RN/web JS ecosystem.
- **Capacitor/Ionic (wrap the web app in a native shell)** — also "web first, then native," but ships a WebView-wrapped app rather than a truly native-bridged UI. Weaker feel for gesture-heavy chat/camera flows, historically more App Store scrutiny. Expo/RN's native-bridge approach is the better fit for a chat-and-camera-heavy consumer app.
### 2. Real-time chat backend: Supabase Realtime over Stream/Ably/Pusher
- **Stream Chat** — worth it if you want a polished, pre-built chat UI kit (bubbles, reactions, threads, read receipts, moderation) out of the box and are fine paying for it once you have revenue. It has no unique advantage for the "LLM participant" pattern specifically — you still wire a bot user and your own webhook/event listener into Claude either way; Stream doesn't do that part for you.
- **Ably** — better delivery guarantees (at-least-once, acknowledgments) than Supabase Realtime's Postgres-WAL-based approach if you outgrow "good enough" reliability; adds a second vendor and no DB/Auth bundling.
- Realtime connection scale is a real ceiling to watch: Supabase's own limits table stops at ~1,000 concurrent before requiring a sales conversation. Fine for a startup validating the core loop; revisit if a single group ever needs thousands of simultaneous connections (unlikely for trip-sized groups).
### 3. Backend + database + auth: Supabase over Convex/Firebase/custom
| | Supabase | Convex | Firebase |
|---|---|---|---|
| Data model | Postgres (relational) | Document store, TS-native reactive queries | Firestore (NoSQL) |
| Fit for ledger/audit trail | Strong — joins, transactions, `numeric`/`bigint` columns, triggers | Workable but denormalized; less natural for multi-way joins (expense × splits × people × audit log) | Weakest — denormalization tax grows with split/audit complexity |
| Realtime | Presence + Broadcast + Postgres Changes (WAL-based) | Reactive queries watch the query itself (arguably the most "live" of the three) | Firestore listeners; presence needs the older Realtime Database `onDisconnect` pattern bolted on |
| Auth (email + OAuth incl. Apple) | Built in, mature, RN-tested (Google + Apple Sign-In both documented for Expo) | No built-in auth — pair with Clerk/WorkOS/Better Auth | Built in, very mature, best-in-class native SDKs |
| Expo/RN support | Mature, official quickstart | **Now first-class as of SDK 56** — `npx expo install convex`, EAS CLI can even provision the Convex project | Mature |
| Pricing predictability | Predictable (connections + messages + storage) | Predictable | Per-read/write pricing gets expensive and hard to forecast at chat-app message volumes |
### 4. Claude integration: models, and how citations and structured tool output actually compose
| Model | API ID | Role in ChatterBucks |
|---|---|---|
| Claude Sonnet 5 | `claude-sonnet-5` | Default model for reading chat bursts + receipt photos and emitting expense tool calls. High-resolution vision tier, 1M context, fast, current intro pricing $2/$10 per MTok (through 2026-08-31). |
| Claude Haiku 4.5 | `claude-haiku-4-5` (dated pin: `claude-haiku-4-5-20251001`) | Optional cheap triage pass: "does this message burst plausibly contain an expense?" before paying for a Sonnet call. Standard vision tier (1568px cap) — fine for triage, not the primary extraction step. |
| Claude Opus 4.8 | `claude-opus-4-8` | Optional escalation for a receipt Sonnet 5 fails on (handwritten, heavily creased, non-Latin script) — not needed for v1. |
| Claude Fable 5 / Mythos 5 | `claude-fable-5` / `claude-mythos-5` | **Not recommended for this product.** Anthropic's newest, most capable tier ($10/$50 per MTok, always-on extended thinking, slower latency) — built for long-running autonomous agent workloads and defensive-security use cases. A bounded "extract this receipt + these 5 chat messages into JSON" call gets no accuracy benefit proportional to the cost/latency here. |
- Anthropic's native **Citations** feature grounds Claude's free-text output against documents you pass in (plain text, PDF, or "custom content" — a list of content blocks with no further chunking, which is exactly a "one block per chat message" shape). It returns `cited_text` plus an index pointer (`content_block_location` for custom-content documents), and Anthropic states the citations are guaranteed to be valid pointers into the source — not something a prompt-based "please cite your sources" instruction can promise.
- **Citations and Structured Outputs (`output_config.format` / the deprecated `output_format`) are explicitly documented as incompatible** — enabling both in one request returns a 400 error, because citations require interleaving citation blocks with text, which the strict-JSON-schema mode can't accommodate.
- Citations attach to Claude's **text** content blocks, not to `tool_use` argument JSON. Even where citations and `tools`/`tool_choice` can coexist in the same request (they're not documented as mutually exclusive the way Structured Outputs is), the API doesn't auto-populate a citation-verified pointer inside your tool call's arguments — you'd have to correlate an adjacent cited-text block with a tool call yourself, which is fragile (order-dependent, no formal linkage).
- Supported formats: JPEG, PNG, GIF, WebP — **not HEIC**, so convert iOS captures client-side (`expo-image-manipulator`).
- Max 10MB per base64-encoded image on the direct Claude API; max 8000×8000px, but a stricter per-image dimension limit kicks in above 20 images in one request — resize to ≤2000px long edge if a request might carry many images.
- Images are not retained by Anthropic beyond the request (processed then deleted) — the app, not Claude, is the system of record for the receipt photo, reinforcing that Supabase Storage (not Claude) is where the source image lives permanently.
- Cost is genuinely low: a ~1MP receipt photo costs roughly 1,500 visual tokens on Sonnet 5's high-res tier — well under a cent per receipt at current pricing.
### 5. Receipt image upload + storage: Supabase Storage
### 6. Multi-currency FX
- **Frankfurter** (`frankfurter.dev`) — free, open-source, no API key, no documented rate limit, ECB reference rates, ~30 currencies, historical data back to 1999. Rates update once/day (~16:00 CET). Good enough for "settle this trip's expenses in one chosen currency" — this product needs a defensible daily conversion rate, not trading-grade real-time FX.
- **ExchangeRate-API** — best free tier if you need more currencies or more frequent updates (1,500 requests/month free, no card required, 60-second update cadence on paid tiers). Reach for this if Frankfurter's ~30-currency coverage or once-daily cadence becomes a real product complaint.
- **Avoid Fixer.io** for this stage — its free tier (100 requests) is impractical, and HTTPS is paid-plan-only on some competitors in this space, which is a hard blocker for a browser-based app.
- Implementation note: fetch and cache rates server-side (an Edge Function on a daily cron, or `pg_cron`), store the rate actually used on each converted expense (never re-derive it later) — this is both an accounting-correctness requirement (a settle-up must be reproducible) and a product requirement per the audit-trail feature.
### 7. Money math: integer minor units + Dinero.js + a hand-rolled debt-simplification pass
- **Storage:** every amount in Postgres as an integer count of minor units (cents), never `float`/`double`. Use `bigint` or `numeric(12,0)` columns.
- **Arithmetic/formatting:** Dinero.js v2 (`dinero.js@2.0.2`) on the TypeScript side (client and Edge Functions) — its `allocate()` function is the direct implementation of "split $100.00 three ways without losing a penny," assigning remainder pennies deterministically rather than via ad hoc rounding.
- **Debt simplification** ("who owes whom, minimum transactions"): this is a well-documented, NP-complete optimization problem in the general case (Splitwise's own engineering write-ups describe it as a variant of min-cost-flow solved with a greedy heuristic, not an exact solver). **No actively-maintained, standard npm package exists for this** — the handful on npm are small, low-adoption, unmaintained. Recommendation: implement the greedy heuristic directly (it's ~30 lines):
## Installation
# Scaffold (Expo SDK 57, TypeScript template, Expo Router preinstalled)
# Core cross-platform / navigation
# Supabase client + RN plumbing it needs
# Claude / Anthropic
# Money
# State + data
# Chat/list performance + styling
# Receipts
# Dates
# Background jobs (Trigger.dev — set up as its own project per their CLI)
# Error tracking
# Dev dependencies
## Alternatives Considered
| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|--------------------------|
| Expo + Expo Router + React Native Web | Bare React Native + manual RNW config | You need a native module Expo's config plugin system can't accommodate, and you're willing to own EAS-equivalent build tooling yourself. |
| Supabase (Postgres + Auth + Realtime + Storage) | Convex | Team is more comfortable with TS-native reactive functions than SQL, and is fine adding Clerk/WorkOS/Better Auth as a separate auth provider. Convex's Expo support is now genuinely first-class (SDK 56+). |
| Supabase (Postgres + Auth + Realtime + Storage) | Firebase | Team is already deep in the Google mobile ecosystem and accepts Firestore's per-read/write pricing risk; wants the single most polished native mobile SDK set available. |
| Supabase Realtime | Stream Chat | Budget allows $499+/month once monetized, and you want a pre-built chat UI kit (threads, reactions, moderation) rather than building chat UI on FlashList yourself. |
| Supabase Realtime | Ably | You need stronger delivery guarantees (at-least-once with acks) than Supabase's WAL-based Realtime and are willing to add a second real-time vendor alongside Postgres. |
| Claude Sonnet 5 (`claude-sonnet-5`) | Claude Opus 4.8 | A specific receipt/message case is failing on Sonnet 5 (handwriting, unusual layout) — escalate per-case, don't default to Opus. |
| Claude Sonnet 5 (`claude-sonnet-5`) | Claude Haiku 4.5 | Pre-filtering/triage step ("is this burst expense-relevant at all?") where standard-tier vision resolution and lower cost matter more than extraction fidelity. |
| DIY message-ID grounding in tool schema | Native Citations API | Building a distinct "ask the ledger a question, get a cited prose answer" feature later — a genuinely different request shape than structured expense extraction. |
| Frankfurter (FX rates) | ExchangeRate-API | Need currency coverage beyond ECB's ~30, or more-than-daily rate freshness. |
| Dinero.js v2 | currency.js | Want a smaller (~1KB), simpler chainable API and don't need Dinero's currency-mismatch type safety or its richer allocation semantics. |
| Trigger.dev | Supabase `pgmq` + `pg_cron` + Edge Functions only | Minimizing vendor count matters more than built-in retry/observability/debounce tooling; you're willing to hand-roll a queue on Postgres. |
| Hand-rolled greedy debt simplification | An operations-research/exact min-transaction solver | You have a product reason to guarantee the mathematically minimal transaction count (unlikely to matter for trip-sized groups) and are willing to accept exponential worst-case cost. |
## What NOT to Use
| Avoid | Why | Use Instead |
|-------|-----|--------------|
| Claude Agent SDK for the expense-extraction path | Built for open-ended, autonomous multi-step agent loops (file/bash/MCP access) — wrong shape and unnecessary complexity for a bounded "read context, call a tool" task | Plain Messages API via `@anthropic-ai/sdk` with `tools` + `tool_choice` |
| Claude Fable 5 / Mythos 5 for routine receipt/message extraction | Anthropic's highest tier — 3-5x the cost of Sonnet 5, slower, always-on extended thinking — built for long-horizon agentic/security work with no accuracy payoff for a bounded extraction call | Claude Sonnet 5, escalate to Opus 4.8 only on documented failure cases |
| Native Citations API + Structured Outputs (`output_config.format`) together | Explicitly documented as incompatible by Anthropic — returns a 400 error | Strict tool use (`strict: true`) with a `source_message_ids` schema field for grounding |
| Floats/doubles for any monetary value, anywhere (client, DB, or Claude tool output) | Classic floating-point rounding bugs compound across splits/settlements in a way that directly undermines the product's "correct, verifiable ledger" core value | Integer minor units end-to-end (`bigint`/`numeric(12,0)` in Postgres, Dinero.js in TypeScript) |
| Relying solely on Supabase Edge Functions "Background Tasks" (`EdgeRuntime.waitUntil`) to trigger Claude on every new message | No documented retry/failure-recovery guarantee, hard timeout ceiling (150s free / 400s paid) — a dropped background task silently breaks the "AI keeps the ledger current" promise | Database Webhook → Trigger.dev task (debounced, retried, observable) |
| NativeWind v5 | Only published under the npm `preview` dist-tag as of 2026-07-13 (`5.0.0-preview.4`) — several web sources incorrectly describe it as current/stable | NativeWind 4.2.6 (npm `latest`) |
| HEIC receipt photos sent directly to Claude | Claude's vision endpoint only accepts JPEG/PNG/GIF/WebP — iOS defaults to HEIC | Convert client-side with `expo-image-manipulator` before upload |
| A second API layer (tRPC/GraphQL) in front of Supabase for basic CRUD | Redundant with `supabase-js`'s typed client (generate types via `supabase gen types typescript`) and PostgREST's auto-generated API — adds a maintenance surface with no benefit for a small team | Supabase's typed client directly from the app; reserve Edge Functions for genuinely custom server logic (Claude calls, FX cron, invite emails) |
| Assuming new Supabase tables are API-reachable by default | Since 2026-05-30, new projects default to *not* auto-exposing new tables to the Data API | Explicitly grant Data API access (or route through RLS-scoped views/Edge Functions) as part of each migration |
## Stack Patterns by Variant
- Skip Trigger.dev; use Supabase `pgmq` (Postgres-native queue extension) + `pg_cron` + Edge Functions instead.
- Because it keeps everything inside one Supabase project — fewer accounts/bills/dashboards to operate — at the cost of building your own retry/backoff logic and losing Trigger.dev's built-in debounce primitive (you'd hand-roll the "wait for a pause in the conversation" delay yourself).
- Use Convex instead of Supabase, paired with Clerk (or Better Auth) for email + OAuth (including Apple).
- Because Convex's end-to-end-typed reactive queries reduce a category of realtime plumbing bugs, at the cost of a less natural fit for relational ledger/audit-trail queries and a second vendor for auth.
- Migrate chat transport to Stream Chat, keep Supabase for DB/Auth/Storage/ledger.
- Because Stream's $499+/month buys a materially more polished chat UI kit than hand-building on FlashList — not worth it pre-revenue, plausibly worth it post-revenue.
- Escalate that single case to Claude Opus 4.8 (same tool schema, same code path, different model ID), rather than defaulting every call to Opus.
- Because Opus costs ~2.5x Sonnet 5's input/output price for a benefit that's usually zero on the easy majority of receipts.
## Version Compatibility
| Package A | Compatible With | Notes |
|-----------|-----------------|-------|
| `expo@57.x` | `react-native@0.86.0`, `react@19.2.x`, `expo-router@57.x` | Let `npx expo install` manage these pins; don't hand-pin React Native/React versions independently of the Expo SDK. |
| `expo@55.x`+ | New Architecture only | No legacy-architecture opt-out from SDK 55 onward — verify any native module (chat SDKs, camera libs, payment-link SDKs added later) is New Architecture-compatible before adopting. |
| `zod@4.x` | `@anthropic-ai/sdk` tool `input_schema` | Use Zod's native `z.toJSONSchema()`; do not add `zod-to-json-schema` (unmaintained, no Zod v4 support as of Nov 2025). |
| `typescript@7.x` | Metro/Babel bundling | Low risk — Metro transpiles TS via Babel, not `tsc`, so the bundler itself doesn't gate on compiler version. Verify `typescript-eslint` and any `tsc`-invoking CI/editor tooling before adopting; fall back to `typescript@5.9.x` if anything in that chain hasn't caught up yet. |
| `@supabase/supabase-js@2.x` | Expo/React Native | Requires `react-native-url-polyfill` (import once at app entry) and a storage adapter (`expo-secure-store` for session persistence) — the client isn't RN-ready out of the box. |
| Claude citations (`citations.enabled`) | `output_config.format` / `output_format` (Structured Outputs) | **Incompatible** — using both in one request returns HTTP 400. Use strict tool use instead of Structured Outputs if you also need citations in the same call. |
| `strict: true` tool definitions | Claude Sonnet 5, Haiku 4.5, Opus 4.8 (and later) | Generally available, no beta header required. |
## Sources
- `platform.claude.com/docs/en/about-claude/models/overview` — current model IDs, pricing, vision resolution tiers (fetched 2026-07-13, confidence HIGH)
- `platform.claude.com/docs/en/about-claude/models/model-ids-and-versions` — dateless model ID versioning scheme (fetched 2026-07-13, HIGH)
- `platform.claude.com/docs/en/build-with-claude/citations` — full citations mechanics, document types, structured-outputs incompatibility (fetched 2026-07-13, HIGH)
- `platform.claude.com/docs/en/build-with-claude/structured-outputs` — strict tool use GA status, supported models (fetched 2026-07-13, HIGH)
- `platform.claude.com/docs/en/build-with-claude/vision` — image format/size/resolution limits, cost table (fetched 2026-07-13, HIGH)
- `anthropic.com/engineering/advanced-tool-use` — Tool Search/Programmatic Tool Calling context (beta features, not core to v1) (fetched 2026-07-13, MEDIUM)
- npm registry (`registry.npmjs.org`), live `dist-tags` queries for: `expo`, `react-native`, `react`, `expo-router`, `@supabase/supabase-js`, `@anthropic-ai/sdk`, `zod`, `dinero.js`, `@shopify/flash-list`, `nativewind`, `typescript`, `@tanstack/react-query`, `zustand`, `expo-image`, `expo-image-picker`, `expo-image-manipulator`, `trigger.dev`/`@trigger.dev/sdk`, `react-native-url-polyfill`, `@react-native-async-storage/async-storage`, `expo-secure-store`, `date-fns` — queried directly 2026-07-13, HIGH (authoritative source; used to correct at least one inaccurate WebSearch claim, NativeWind v5)
- `expo.dev/changelog`, Context7 `/expo/expo` — SDK 57/56/55 release dates and highlights (fetched/queried 2026-07-13, HIGH)
- `supabase.com/docs/guides/realtime`, `supabase.com/docs/guides/realtime/pricing`, `supabase.com/docs/guides/realtime/limits` — Presence/Broadcast/Postgres Changes mechanics, connection limits, pricing (WebSearch-sourced, MEDIUM-HIGH, cross-referenced across multiple results)
- `supabase.com/blog/edge-functions-background-tasks-websockets` — Background Tasks reliability limitations (fetched 2026-07-13, HIGH)
- `supabase.com/docs/guides/auth/quickstarts/with-expo-react-native-social-auth` — Expo/RN OAuth (Google/Apple) setup pattern (WebSearch-sourced, MEDIUM-HIGH)
- Splitwise engineering write-ups (Medium: "Algorithm Behind Splitwise's Debt Simplification Feature") and independent debt-simplification analyses — greedy min-cost-flow heuristic description (WebSearch-sourced, MEDIUM, consistent across multiple independent sources)
- `dinerojs.com` / `v2.dinerojs.com` docs — Dinero v2 API, `allocate()` remainder behavior (WebSearch-sourced, MEDIUM-HIGH)
- `frankfurter.dev`, ExchangeRate-API comparison articles — FX API tiers and limits (WebSearch-sourced, MEDIUM, cross-referenced across multiple comparison sources)
- `trigger.dev/changelog/debounced-task-runs` — debounce/`maxDelay` mechanics (WebSearch-sourced, MEDIUM-HIGH)
- Multiple independent WebSearch comparisons for Convex/Supabase/Firebase and Stream/Ably/Pusher pricing — treated as MEDIUM confidence individually, elevated to HIGH where pricing figures agreed across 2+ independent sources
<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->
## Conventions

Conventions not yet established. Will populate as patterns emerge during development.
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->
## Architecture

Architecture not yet mapped. Follow existing patterns found in the codebase.
<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->
## Project Skills

No project skills found. Add skills to any of: `.claude/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`, or `.codex/skills/` with a `SKILL.md` index file.
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->
## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `/gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd-debug` for investigation and bug fixing
- `/gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->



<!-- GSD:profile-start -->
## Developer Profile

> Profile not yet configured. Run `/gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
