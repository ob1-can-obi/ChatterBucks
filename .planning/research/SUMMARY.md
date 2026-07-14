# Project Research Summary

**Project:** ChatterBucks
**Domain:** Chat-driven, AI-augmented group expense-splitting app (phone-dimension web app first, native iOS/Android fast-follow)
**Researched:** 2026-07-13
**Confidence:** HIGH

## Executive Summary

ChatterBucks sits at the intersection of two well-understood categories — group expense-splitting (Splitwise, Tricount, Settle Up, Splid) and AI-agent-in-chat products — with exactly one close market analog, **HippoSplit**, which proves "chat + AI receipt parsing" is viable but stops well short of ChatterBucks' actual bet. HippoSplit's AI is a parsing/autofill convenience layer invoked to save time; no competitor, including HippoSplit, runs the AI as an always-on, cited, peer-level participant that keeps writing to the ledger unprompted. That gap is the entire competitive thesis, and research across all four tracks (stack, features, architecture, pitfalls) converges cleanly on one shape to build it: a single Expo + Expo Router + React Native Web (TypeScript) codebase talking to a single Supabase backend (Postgres + Auth + Realtime + Storage + Edge Functions), with **Claude Sonnet 5** called through the plain Anthropic Messages API (tool use, not the Agent SDK) from a debounced, per-group background worker — never synchronously inside the chat-send path.

The single highest-leverage finding across the research is a **required correction to a PROJECT.md Key Decision**: Claude's native Citations API is not the mechanism for "jump to source message" grounding (see the callout immediately below). The validated replacement — a required `source_message_ids` field on the `create_expense`/`update_expense` tool schema, checked server-side against the real message context — is simpler, works for receipt photos (which native citations explicitly cannot cite), and produces a stronger anti-hallucination guarantee than the native feature would have. Equally important, and equally architectural: the AI participant must run as an **agentic `tool_choice: "auto"` loop over an incremental, cursor-based window of new messages** — never a full-chat-history reprocess. Full reprocessing both grows cost quadratically with trip length and, because LLM output is not perfectly reproducible even at temperature 0, can silently mutate an expense a human already reviewed and trusted — directly undermining the "AI is just another dude, humans have final say" framing that is this product's core trust proposition.

The build order this research converges on front-loads a small number of foundational data-model decisions — money as integer minor units everywhere, financial rows referencing `group_members.id` (never `users.id`) so placeholder people reconcile with a one-row update, FX rates snapshotted at record time, and an append-only audit-log table written in the same transaction as every mutation — into the very first schema, even though the features that fully exercise them (multi-currency UI, full split flexibility, full presence) ship in later phases. This is deliberate: these four decisions are cheap to build correctly on day one and expensive, sometimes migration-level expensive, to retrofit once real financial history exists. The recommended phase order (Foundation → Chat → Manual Ledger → **Text AI Extraction (the core bet)** → Receipts → Ambiguity/Trust UI → Full Presence → Full Split/FX) exists specifically so that when the core differentiator ships, it's writing into a schema that already anticipates everything that comes after it.

## Correction to PROJECT.md

PROJECT.md's Key Decisions table currently lists:

> **Claude as the LLM** — Rationale: "Multimodal (reads receipt photos) + native citations (grounds each expense to source messages)"

Research (STACK.md §4, ARCHITECTURE.md "Central Finding," PITFALLS.md #2) confirms Claude is still the right model choice, but the **native-citations rationale is factually wrong and must be corrected before this reaches the roadmap.** Verified directly against `platform.claude.com/docs/en/build-with-claude/citations` (HIGH confidence, official docs):

1. **Citations are text-only.** "Image citations are not yet possible" — and receipt photos are half of ChatterBucks' grounding requirement. A citation mechanism that can't point at a receipt photo doesn't meet the product need.
2. **Citations attach to Claude's free-text prose output, not to `tool_use` argument JSON.** ChatterBucks needs structured, machine-parseable expense JSON produced via tool calling — a fundamentally different output shape than what native citations are built to annotate.
3. **Citations are explicitly incompatible with Structured Outputs** (`output_config.format`) — enabling both in the same request returns an HTTP 400 error, per Anthropic's own docs.

**Corrected rationale for the roadmap and for PROJECT.md's next update:** *"Multimodal (reads receipt photos) + schema-enforced, server-validated citations — a required `source_message_ids` field on the expense tool schema, checked server-side against the real message context sent to the model. This works for both text and image sources, composes cleanly with structured tool output, and gives a verifiable (not self-reported) grounding guarantee."* This should be logged as a Key Decision update at the next `/gsd-transition`, and it reshapes how the "AI participant" and "Grounding via citations" phases are scoped (see Phase 4 below).

## Key Findings

### Recommended Stack

One codebase, one backend, one model family. Expo SDK 57 + Expo Router + React Native Web is verified HIGH confidence as production-viable for "web now, native later with near-zero rewrite" — as of SDK 54–57, Metro (not Webpack) bundles the web target too, so native and web share one bundler and mostly one router config, which is the concrete, dated (2026) reason this plan is realistic today rather than aspirational. Supabase (Postgres 17 + Auth + Realtime + Storage + Edge Functions) is the backend: a ledger with splits, audit history, and settle-up math is fundamentally relational, Supabase Realtime ships purpose-built Presence/Broadcast/Postgres-Changes primitives (not generic pub-sub pressed into chat duty), and one vendor bill matters for a small team. Claude Sonnet 5 (`claude-sonnet-5`) is the default extraction model — it sits in Claude's high-resolution vision tier (2576px/4784 tokens, same tier as Opus 4.8), which meaningfully reduces downsampling risk on dense itemized receipts — called via the plain `@anthropic-ai/sdk` Messages API with `tools`/`tool_choice`, explicitly **not** the Claude Agent SDK (a different package for open-ended autonomous coding-agent loops, the wrong shape for a bounded "read a chat burst, call 0-2 tools" task).

**Core technologies:**
- **Expo SDK 57 / Expo Router / React Native Web** (TypeScript): cross-platform client — the concrete mechanism behind "nearly-free native," HIGH confidence.
- **Supabase** (Postgres 17, Auth, Realtime, Storage, Edge Functions): unified relational backend — fits the ledger/audit trail better than a document store, bundles auth including required Apple Sign-In, HIGH confidence.
- **Claude Sonnet 5 via `@anthropic-ai/sdk`** (Messages API, tool use, `tool_choice: "auto"`): reads chat + receipt photos, emits expense tool calls — high-res vision tier, 1M context, HIGH confidence. Haiku 4.5 as an optional cheap triage pass; Opus 4.8 as a per-case escalation only; Claude Fable/Mythos 5 explicitly not recommended (built for long-horizon agentic work, no accuracy payoff for bounded extraction).
- **Dinero.js v2 + integer minor units**: currency-safe split math — `allocate()` is the direct implementation of "split $100 three ways without losing a penny," HIGH confidence.
- **Trigger.dev**: debounced, retried background trigger for the AI worker — Supabase Edge Functions' native background tasks have no documented retry guarantee and a hard timeout ceiling, not sufficient on their own for "must not silently drop a Claude call," HIGH confidence.
- **Supporting:** Zustand + TanStack Query (client/server state), FlashList (chat/ledger virtualized lists), NativeWind 4.2.6 — not the v5 preview tag, Zod v4 (`z.toJSONSchema()` derives the Claude tool schema and the server-side validator from one source of truth), Frankfurter (free daily FX rates, ExchangeRate-API as the upgrade path).

Full version table, installation commands, and rejected alternatives: `.planning/research/STACK.md`.

### Expected Features

Benchmarked against Splitwise, Tricount, Settle Up, Splid, and HippoSplit. The classic four converge tightly on a shared table-stakes set; HippoSplit is the only product that overlaps with ChatterBucks' AI angle at all, and its own materials confirm it computes balances server-side and treats AI as autofill, not a participant — with no described citation/grounding mechanism, ambiguity-flagging behavior, or full audit trail.

**Must have (table stakes) — missing any of these makes ChatterBucks feel broken relative to the category:**
- Account creation/sign-in, create group/trip + invite, name-only/placeholder members (with a designed-in claim/merge path — Splitwise's un-mergeable ghost accounts are a known, years-old user complaint to explicitly avoid)
- Manual add/edit/delete expense with all four split types (equal, shares/nights, exact, percentage), person exclusion, multiple payers
- Balances/"who owes whom" view, separate from the expense list, with always-on debt simplification scoped per-group (Splitwise itself built and then rejected cross-group netting — validates ChatterBucks' per-group Ledger structure)
- Record settle-up (mark paid, no processing), multi-currency entry with one group settle-up currency and FX conversion
- Real-time group chat with image/link sharing — table stakes *for ChatterBucks specifically* since chat is the primary input surface, competitive bar is WhatsApp/iMessage
- Presence and typing indicators (explicit PROJECT.md requirement)

**Should have (differentiators — where ChatterBucks actually competes, none of the four classic competitors attempt any of this):**
- LLM as a continuous, autonomous group participant — not a slash-command or "scan" button (the core bet)
- Chat text → structured, itemized expense extraction; multimodal receipt-photo reading tied into the live chat stream (not a separate "scan receipt" flow)
- Citation grounding / "jump to source message" — the single most technically novel piece of the product
- Ambiguity flagging + AI chat presence (confirmation/clarifying messages posted back into the thread)
- Full field-level change history/audit trail — a direct, validated gap against Splitwise (which shows only the most recent edit as a comment)
- One shared ledger, two equally-first-class authors (manual + AI), with a visibly enforced "AI has no unilateral authority" trust model

**Defer:**
- *Post-launch (v1.x, once the ledger itself is trusted):* prefilled Venmo/PayPal.me/Cash App settle-up deep links, expense categories, search/filter, payment reminders.
- *Later (v2+, different surface or needs demand validation):* native iOS/Android build (architected to be cheap now, not built now), CSV/PDF export, recurring expenses, cross-group friend balances, personal budgeting/analytics, full offline-first support.
- *Anti-features (explicitly rejected, matches PROJECT.md Out of Scope):* in-app payment processing, Apple Pay/Zelle one-click links (no public API exists), cross-group debt netting, camera-only receipt capture, AI auto-finalizing a settlement without human sign-off.

Full dependency graph, prioritization matrix, and competitor-by-competitor table: `.planning/research/FEATURES.md`.

### Architecture Approach

The system is a thin request/response API plus Postgres for durable state, a purely ephemeral realtime layer on top (never a source of truth), and a standalone, event-triggered background worker for the AI loop — never a route Claude is called from synchronously. The one rule the whole trust model depends on: **a single shared domain-mutation layer** (`createExpense`/`updateExpense`/`deleteExpense`) is the only path either a human (via the API) or the AI (via tool calls) can use to touch expense data, enforced as an import-graph constraint, not a convention. This is what makes "humans can override/delete anything the AI proposed" trivially true instead of something reimplemented per pathway.

**Major components:**
1. **Group/Membership** — owns the roster including people with no account yet, via a nullable `user_id` + `display_name` + lifecycle `status` on `group_members` (not on `users`).
2. **Message + attachment store** — durable, permanently-ID'd chat transcript; this is the "citation currency" everything else points back into.
3. **LLM-extraction pipeline ("AI participant")** — standalone debounced worker, per-group locked, running an agentic `tool_choice: "auto"` loop (`create_expense` / `update_expense` / `flag_ambiguity` / optional `lookup_expense`), applying results through the shared domain layer in one transaction.
4. **Expense/ledger domain model** — the single write path for `expenses` / `expense_payments` (supports multi-payer without a schema change) / `expense_shares`.
5. **Citation/link store** — a plain `expense_citations` join table (`expense_id`, `message_id`, `attachment_id`), replacing the native Citations API entirely.
6. **FX + settle-up computation** — FX rate snapshotted at write time from a daily-cron-populated `fx_rates` table; balances are *not* a stored table, computed on read from payments/shares, then run through a greedy debt-simplification pass.

Full system diagram, data-model sketch, project-structure layout, and all 6 named architectural patterns (debounced trigger, shared domain layer, agentic tool loop, schema-enforced citations, audit-log-not-event-sourcing, `group_members` indirection): `.planning/research/ARCHITECTURE.md`.

### Critical Pitfalls

Top 5 (of 14 documented), selected for being schema/architecture-defining — i.e., the ones that must shape the *first* implementation, not be patched in later:

1. **Full-conversation reprocessing → cost blowup and non-deterministic ledger drift.** Re-sending the whole chat history on every message grows cost with trip length and can silently change an already-trusted expense (LLM output isn't perfectly reproducible even at temperature 0). Avoid: cursor-based incremental processing only — process messages since the last cursor, give the model a short window of recent existing expenses to match against, never a stateless full-history function.
2. **Native Citations API can't ground receipt images and conflicts with structured output** (see the correction above). Avoid: `source_message_ids` as a required, server-validated tool-schema field; label image-derived references differently in the UI from a verified text citation.
3. **Confidently-wrong AI expenses erode trust faster than a human bookkeeper's errors.** An extractor that always fills every field (invented amounts, "everyone" silently resolved to the full roster) looks more finished but is more dangerous. Avoid: let the model leave a field genuinely unresolved rather than guessing; never auto-resolve ambiguity to "everyone" or "split evenly" — the two most common wrong defaults.
4. **Naive money math either doesn't sum to the total, or debt-simplification invents payer pairs that never transacted.** Avoid: integer minor units everywhere + the largest-remainder method as one shared utility across every split type (never float/double, anywhere); treat "can simplification introduce a novel pairing between people who never split anything" as a deliberate product decision, not a default of whatever graph algorithm gets used.
5. **AI writes and human edits race on the same expense with no conflict detection**, and last-write-wins silently drops whichever write lands second — directly violating "AI never has authority" the moment it happens to be the human's edit that's discarded. Avoid: optimistic-lock/version column on every ledger row, conditional `UPDATE ... WHERE version = X`, surface a conflict prompt rather than auto-resolving.

Two more worth flagging by name because they gate the extraction schema itself: **corrections/duplicates** (give the model an explicit `update_expense` tool + candidate recent expenses, never let "actually it was $50" become a second expense) and **sarcasm/hypotheticals** ("lol I should charge you $1000" must not become a real expense — needs an explicit "not an expense" tool outcome and a messy-real-transcript eval set, since citation alone doesn't catch this — a joke still cites real text accurately).

Full list of all 14 pitfalls (including multi-currency timing, background-WebSocket resync, web→native parity gaps, non-user privacy/shadow-profile risk, and presence/typing cost liabilities), technical-debt table, security mistakes, and the pitfall-to-phase mapping: `.planning/research/PITFALLS.md`.

## Implications for Roadmap

### Foundational schema decisions (must land in Phase 1, regardless of when their full features ship)

Four decisions are cheap now and expensive — sometimes migration-expensive — later. Bake them into the very first schema even though the phases that fully exercise them come much later:

- **Financial rows reference `group_members.id`, never `users.id`.** `group_members.user_id` is nullable. A placeholder person joining later is a single-row `UPDATE group_members SET user_id = ?` — every historical `expense_shares` row they were part of is instantly, correctly theirs, with zero migration across financial tables. Getting this wrong reproduces Splitwise's long-standing un-mergeable "dummy user" complaint.
- **Integer minor units (cents) everywhere money is stored, end to end** — Postgres `bigint`/`numeric(12,0)`, Dinero.js on the TypeScript side, largest-remainder split math as one shared utility.
- **`expenses` reserves `amount_original`/`currency_original`/`amount_group_currency`/`fx_rate_used`/`fx_rate_date` columns from day one**, even though multi-currency logic doesn't ship until Phase 8 — this is the difference between "fetch/convert/UI work later" and "breaking migration on live money rows later."
- **Append-only `expense_history` table, written in the same transaction as any expense mutation**, from the first expense CRUD write — not a bolt-on. This is the audit trail requirement, the safety net for every recovery strategy in PITFALLS.md, and the thing that makes "who/what/when changed" trivially true.
- **Stable, permanent `message_id` on every chat message from the first message ever stored** — citation grounding depends on messages being individually addressable from day one; retrofitting this onto an ephemeral or loosely-ID'd stream means migrating history.

### Phase 1: Foundation — Auth, Groups & Membership + Money-Safe Schema Bedrock
**Rationale:** Nothing else has a foreign key to point at until "who is in this group" exists. This is also the cheapest possible moment to lock in the `group_members` indirection, integer-amount column types, and reserved-but-unused FX/audit columns described above.
**Delivers:** Account creation/sign-in (incl. required Apple Sign-In), create trip/group + invite, name-only/placeholder members modeled as first-class identity records (not free-text strings), fast onboarding flow, DB schema skeleton with the foundational decisions above already in place.
**Addresses:** Accounts & onboarding, create group/invite, add members without accounts (table stakes).
**Avoids:** Pitfall 12 (non-user "added by name" privacy — model as first-class identity with an audit trail and a documented removal/correction path from the start, since the named person can't log in to request it themselves).
**Uses:** Supabase Auth.

### Phase 2: Chat Substrate
**Rationale:** Citation grounding requires stable, individually addressable message IDs from day one. Full presence/typing is deliberately deferred to Phase 7 per the durable/ephemeral architectural split, so this phase ships a minimal live-subscribe without blocking on realtime polish.
**Delivers:** `messages`/`attachments` tables, basic real-time send/receive, image and link sharing in chat.
**Addresses:** Real-time group chat, image & link sharing (table stakes).
**Avoids:** Anti-Pattern 2 (never block message-send on a Claude round-trip — chat send is a fast Postgres write + broadcast, fully decoupled from AI availability, so chat works identically whether the AI worker is healthy or down).
**Uses:** Supabase Realtime (Postgres Changes for durable data).

### Phase 3: Manual Expense & Ledger Domain Layer
**Rationale:** Build before the AI pipeline, not after — the AI worker's tool calls will be programmatic callers of this exact domain layer, so it needs to exist first, and it's independently valuable/testable/demoable without the LLM loop solved yet. Ship a minimal split capability here (equal + exact-amount override); defer percentage/shares/exclusions to Phase 8.
**Delivers:** Expense CRUD, `expense_payments` (multi-payer) + `expense_shares` tables, on-read balance computation, a basic greedy debt-simplification net-out (self-contained, no AI/FX dependency — no reason to stretch it into its own late phase), record-settlement.
**Addresses:** Manual expense CRUD, multiple payers, balances/ledger view, debt simplification (basic), record settle-up (table stakes).
**Avoids:** Pitfall 4 (money math) — integer cents + largest-remainder from day one; establish zero-sum and exact-split-sum invariants as automated tests now, before an AI writer exists to complicate debugging.
**Uses:** Dinero.js `allocate()`.

### Phase 4: AI Extraction Core (text) — Agentic Loop + Update-Not-Duplicate + Schema-Enforced Citations
**Rationale:** PROJECT.md is explicit: if everything else fails, this must work — the single most important phase in the roadmap. `create_expense` and `update_expense` must ship together, not `create_expense` alone, because duplicate-expense bugs directly undermine the core trust proposition. This is also where the PROJECT.md citations correction lands.
**Delivers:** Per-group debounced trigger (~6-10s quiet period, ~30-45s max-wait cap) → agentic `tool_choice: "auto"` loop against Claude Sonnet 5 with `create_expense`/`update_expense`/`flag_ambiguity` tools, each `strict: true` with a required `source_message_ids` field → server-side validation that cited IDs exist in the sent context → single-transaction apply through the Phase 3 domain layer → `expense_citations` join table → working "jump to source message" UI.
**Addresses:** Chat→ledger AI extraction, citation grounding — the core differentiators, and the corrected implementation of PROJECT.md's "grounding via citations" requirement.
**Avoids:** Pitfall 1 (full reprocessing/drift — cursor-based only), Pitfall 2 (native Citations mismatch), Pitfall 6 (corrections/duplicates — explicit `update_expense` + candidate-matching context), Pitfall 7 (sarcasm/hypotheticals — explicit "not an expense" outcome + messy-transcript eval set), Anti-Pattern 6 (never trust self-reported citations without server-side existence validation).
**Uses:** Claude Sonnet 5, `@anthropic-ai/sdk`, Trigger.dev debounce, Zod-derived tool schemas.

### Phase 5: Receipt Image Pipeline (multimodal)
**Rationale:** Layers directly onto Phase 4's existing tool/citation plumbing — an image message is just another citable message with an attachment; no new architecture, just a new content-block type in the Claude call.
**Delivers:** Client-side HEIC→JPEG conversion + resize (~1568-2000px long edge) before upload, Supabase Storage with RLS, server-side fetch-and-base64 before the vision call, itemized line-item extraction resolving to the existing "exact amounts" split type (not a new split type), image-derived expenses labeled distinctly from a verified text citation.
**Addresses:** Multimodal receipt-photo reading, itemized receipt splitting (differentiators).
**Avoids:** Pitfall 11 (vision cost/reliability — resize once, never re-send the raw image on later turns, test against a deliberately messy receipt set: crumpled, thermal-faded, angled, handwritten, foreign-currency); Pitfall 2's image-citation gap specifically (programmatic, non-AI, code-set message-reference tracking).
**Uses:** `expo-image-manipulator`, `expo-image-picker`, Supabase Storage.

### Phase 6: Ambiguity Flagging, AI Chat Presence & Write-Conflict Safety
**Rationale:** Needs Phase 4's "sees current ledger state" + `update_expense` machinery to be meaningful — this is polish on the proven core loop, not a prerequisite for it. Also the natural point to add optimistic-locking, since this is where AI writes and active human edits will first realistically race.
**Delivers:** `flag_ambiguity`/`ask_clarifying_question` tool posting real, AI-attributed chat messages; "AI-proposed/unconfirmed" UI badges with one-tap undo directly on the expense card and inline in chat; version/optimistic-lock column on ledger rows with an explicit conflict-resolution prompt (never last-write-wins).
**Addresses:** Ambiguity flagging, AI chat presence, human override, visible trust model (differentiators) — the structural implementation of "AI never has authority," not just prose.
**Avoids:** Pitfall 3 (confidently-wrong AI), Pitfall 8 (AI/human write races), Pitfall 13 (trust erosion via miscalibrated over/under-flagging — calibrate against real override-rate data, not a one-time gut-feel threshold).

### Phase 7: Full Real-Time Presence & Typing ("WhatsApp-grade")
**Rationale:** Purely additive per the durable/ephemeral split established in Phase 2 — presence/typing never touches durable storage, so it's architecturally safe to defer and bolt on without touching how messages/expenses are stored or read.
**Delivers:** Presence (who's online) + Broadcast (typing, throttled/debounced) channels, an "AI is thinking" indicator as its own presence state with a realistic multi-second timeout distinct from human typing, stale-state heartbeat/cleanup.
**Addresses:** Presence & typing indicators (table stakes, explicitly sequenced late per PROJECT.md's own scope-discipline constraint).
**Avoids:** Pitfall 14 (presence/typing cost & staleness liabilities — debounce, timeout-based cleanup, size for real concurrency of a 6-10 person active trip group, not a demo of 2 testers).
**Uses:** Supabase Presence/Broadcast.

### Phase 8: Full Split Flexibility & Multi-Currency FX (+ debt-simplification refinement)
**Rationale:** Both explicitly named in PROJECT.md as "heavier subsystems" to land after the core. Because Phase 1 already reserved the relevant schema columns, this phase is fetching/conversion/UI logic work, not a breaking migration on live money rows.
**Delivers:** Percentage and shares/nights split types, per-person exclusion toggles, `fx_rates` table populated by a daily cron (Frankfurter default), per-expense currency capture + immutable conversion snapshot at record time, settlement-currency selection per group, debt-simplification re-run strictly within the resolved settlement currency.
**Addresses:** Full split types, multi-currency + FX (table stakes, explicit PROJECT.md Active scope).
**Avoids:** Pitfall 5 (multi-currency timing/rounding — snapshot immutably at record time, never recompute historical conversions with a fresher rate, never mix currencies in the simplification graph); revisit the debt-simplification "novel pairing" question from Pitfall 4 as an explicit product decision now that real multi-currency data exists.
**Uses:** Frankfurter (FX), Dinero.js.

### Phase Ordering Rationale

- Every phase before Phase 4 is deliberately "boring and manual" — FEATURES.md is explicit that manual expense CRUD is a hard prerequisite for the AI differentiators, not a separate track: every AI-derived expense is only as expressive as the underlying schema already allows.
- Schema decisions that are expensive to retrofit (`group_members` indirection, integer-cents columns, stable message IDs, the append-only audit table) are pulled forward into Phases 1-3 even though the features that fully exercise them (multi-currency UI, full split flexibility, full audit UI) don't ship until Phases 4 and 8 — cheap now, expensive later, per both FEATURES.md's dependency notes and ARCHITECTURE.md's build order.
- Phase 4 (text-only AI extraction with citations) is sequenced before Phase 5 (receipt images) deliberately: receipt reading "layers directly onto Phase 4's existing tool/citation plumbing," so solving grounding for text once makes solving it for images nearly free.
- Presence/typing (Phase 7) and full split/multi-currency (Phase 8) are sequenced last because they are structurally additive/non-blocking — this directly mirrors PROJECT.md's own constraint ("core before full real-time presence, multi-currency FX, full split flexibility"), not just honoring it in spirit.
- Debt-simplification is deliberately not its own phase: its basic form is a small, self-contained, non-AI-dependent algorithm that ships alongside Phase 3, with a currency-aware refinement folded into Phase 8 once FX is trustworthy.

### Research Flags

Needs deeper research during planning (`/gsd-research-phase`):
- **Phase 4 (AI Extraction Core):** The single most novel piece of the product. The schema-enforced-citation pattern and debounce tuning are original synthesis, not an official Anthropic recipe (MEDIUM confidence in STACK.md/ARCHITECTURE.md) — prototype and validate before treating it as load-bearing for the whole trust model. Also needs a dedicated eval-set-building effort (sarcasm/hypotheticals, correction handling) that starts here and continues post-launch.
- **Phase 5 (Receipt Pipeline):** Real-world receipt reliability (crumpled, thermal-faded, angled, handwritten, foreign-currency) and prompt-caching threshold interactions (4,096-token minimum per cache checkpoint) are documented pitfalls, not solved problems — build the messy-receipt eval set here.
- **Phase 6 (Ambiguity Flagging):** Confidence-threshold calibration is inherently empirical, not a one-time design decision — plan the override-rate feedback loop as part of this phase's scope, not as an afterthought.
- **Phase 8 (Multi-Currency + Split Flexibility):** FX vendor integration specifics and the debt-simplification "allowed pairings" product decision (can simplification introduce a payment between people who never shared an expense?) both benefit from a focused pass before implementation.

Standard patterns (well-documented, skip research-phase):
- **Phase 1 (Foundation):** Supabase Auth quickstart is mature and documented; only Apple Sign-In's hard App Store requirement needs explicit verification.
- **Phase 2 (Chat Substrate, basic) and Phase 7 (Full Presence):** Supabase Realtime's Presence/Broadcast/Postgres-Changes primitives are purpose-built and documented; re-verify background-WebSocket resync (Pitfall 9) specifically when the native build is attempted, since termination is materially more aggressive on native iOS than a mobile browser tab.
- **Phase 3 (Manual Ledger):** Splitwise-style CRUD and greedy debt-simplification are well-documented, converging patterns across independent sources.

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | Core picks (Expo 57, Supabase, Claude Sonnet 5, Dinero.js) verified against live official docs and live npm registry dist-tags on the research date — strong enough to catch at least one inaccurate web claim (NativeWind v5 is preview-only, not stable). MEDIUM pockets: TypeScript 7 ecosystem-catch-up risk (days-old release), and the citations/tool-use grounding pattern is original synthesis, not an official recipe. |
| Features | HIGH on table stakes and debt-simplification behavior (converges across 4+ competitors and official docs/blogs). MEDIUM on differentiator feasibility specifics and some competitor detail, which is partly aggregator-sourced rather than each competitor's own primary documentation. |
| Architecture | HIGH on Claude API mechanics (official docs directly refute the PROJECT.md native-citations assumption). MEDIUM-HIGH on the domain data model (converging, well-established precedent, not officially documented by any single vendor since this is a novel product shape). MEDIUM on exact vendor picks (deliberately deferred to STACK.md by design). |
| Pitfalls | HIGH on architectural/API claims (verified against live Anthropic docs and reproducible engineering sources). MEDIUM on a few scale/algorithm specifics — e.g., Splitwise's debt-simplification "no new edges" constraint is third-party analysis, not Splitwise's own engineering documentation. |

**Overall confidence:** HIGH — unusually well-verified for a pre-build research pass. All four researchers independently reached for live official docs and live npm registry queries rather than relying on training-data recall, and every MEDIUM-confidence pocket is a judgment call the researchers flagged explicitly, not an unexamined gap.

### Gaps to Address

- **TypeScript 5.9 vs 7.0:** TS 7.0 ("Project Corsa") shipped 5 days before this research and offers real 8-12x build speedups, but ecosystem tooling (`typescript-eslint`, CI, editor integration) may not have caught up yet. Spike TS 7 for a day during Phase 1 setup; fall back to 5.9.x if `expo-doctor`/lint/CI show friction.
- **Schema-enforced citation pattern is unvalidated as a recipe** (it's a synthesis of verified primitives, not an Anthropic-documented pattern). Prototype it directly and confirm it holds up under real, messy chat transcripts before Phase 4 is considered "done," not just "built."
- **Debt-simplification's "no new pairing" constraint** is inherited from third-party analysis of Splitwise's algorithm (MEDIUM confidence, not officially confirmed). Treat "should simplification ever suggest a payment between people who never shared an expense" as an explicit ChatterBucks product decision to make in Phase 3/8 planning, not an assumption to inherit silently.
- **Ambiguity-flagging thresholds cannot be resolved by research alone.** They require a real-transcript eval set pre-launch and an override-rate monitoring loop post-launch (Pitfall 13, Pitfall 7) — plan this as ongoing product work, not a one-time Phase 6 deliverable.
- **Supabase Realtime's connection ceiling (~1,000 concurrent before a sales conversation)** is unlikely to bind at MVP scale but is worth a standing awareness note if group/user growth outpaces expectations.
- **Web→native parity gaps** (camera/file capture, push notifications, `react-native-gesture-handler` limitations on web) are documented in general but not yet exercised against this specific codebase. Mitigate with an early native dev-client build during/after Phase 2, not deferred to a dedicated "native phase" at the end.
- **Some FEATURES.md competitor detail is aggregator-sourced** rather than each competitor's own primary documentation. Low risk — the directional conclusions (table-stakes convergence, HippoSplit's autofill-not-participant framing) are corroborated across multiple independent sources — but worth a quick spot-check if a specific competitor claim ever becomes roadmap-load-bearing.

## Sources

### Primary (HIGH confidence)
- `platform.claude.com` official docs (models overview, citations, structured-outputs, vision, extended-thinking) — fetched 2026-07-13, used to establish and verify the PROJECT.md citations correction
- npm registry live `dist-tags` queries (`expo`, `react-native`, `@supabase/supabase-js`, `@anthropic-ai/sdk`, `zod`, `dinero.js`, `nativewind`, `typescript`, and others) — queried live 2026-07-13, authoritative version ground-truth
- `supabase.com/docs` (Realtime, Auth, Edge Functions background tasks, Data API exposure defaults)
- Splitwise official blog/help docs (debt-simplification setting, Venmo settle-up history, audit-trail/ghost-user user-feedback threads)
- Competitor official sites: Splitwise, Tricount, Settle Up, Splid, HippoSplit

### Secondary (MEDIUM confidence)
- Third-party Splitwise engineering/algorithm analyses (Medium, dev.to) — debt-simplification heuristic description and the "no new edges" constraint
- Dinero.js, Frankfurter, ExchangeRate-API, Trigger.dev vendor docs and independent comparison articles
- Academic sources on LLM non-determinism and sarcasm detection (arXiv) — underpins Pitfalls 1 and 7
- Human-in-the-loop trust research (Velt, MindStudio, AnyReach) — underpins Pitfall 13
- Single third-party source on Expo/RNW 2026 capabilities (reactnativerelay.com), cross-checked against Expo's own changelog

### Tertiary (LOW confidence, flagged for validation)
- Shadow-profile/non-user-data literature applied by analogy (not domain-specific to expense-splitting) — underpins Pitfall 12's framing, worth a light privacy-specific review before "add by name" ships broadly

Full source lists with individual confidence ratings: `.planning/research/STACK.md`, `.planning/research/FEATURES.md`, `.planning/research/ARCHITECTURE.md`, `.planning/research/PITFALLS.md`.

---
*Research completed: 2026-07-13*
*Ready for roadmap: yes*
