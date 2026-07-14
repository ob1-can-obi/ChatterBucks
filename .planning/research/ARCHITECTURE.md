# Architecture Research

**Domain:** Chat-driven group expense-splitting app with an LLM participant ("ChatterBucks")
**Researched:** 2026-07-13
**Confidence:** HIGH on Claude API mechanics (official docs); MEDIUM-HIGH on domain data model / patterns (converging, well-established precedent); MEDIUM on exact vendor picks (deliberately left to STACK.md — this doc argues for a *shape* of stack, not a specific vendor)

## Central Finding (reshapes a "Pending" decision in PROJECT.md)

PROJECT.md lists *"Claude as the LLM ... native citations support fits the 'jump to source message' grounding requirement"* as a Pending decision. Research shows this needs a correction before it reaches the roadmap:

**Anthropic's native Citations API is not the mechanism to use for "jump to source chat message."** It is built for RAG-style Q&A: you hand Claude "documents" (chunked text), it writes a **prose** answer, and citations are attached to **text blocks** of that prose answer. Three hard facts rule it out for our use case:

1. **Citations are text-only.** "Only text citations are currently supported. Image citations are not yet possible" — and receipt photos are half of our grounding requirement. A citation mechanism that can't point at a receipt photo doesn't meet the product need. (HIGH confidence — [official docs](https://platform.claude.com/docs/en/build-with-claude/citations))
2. **Citations attach to free-text output, not tool calls.** Our core need is structured, machine-parseable expense JSON (amount, payer, split), produced reliably via tool use. Native citations are a property of `text` content blocks Claude writes when *answering in prose*; there's no documented pattern for attaching a native citation to a `tool_use` block's arguments. (HIGH confidence, official docs)
3. **Citations are explicitly incompatible with Structured Outputs** ("If you enable citations on any user-provided document ... and also include the `output_config.format` parameter ... the API returns a 400 error") — Anthropic's own docs confirm citations and strict-schema JSON output don't mix. (HIGH confidence, official docs)

**What to build instead (validated pattern, used broadly in production LLM extraction pipelines):** *prompted, schema-enforced, server-validated citations.* Give every chat message a stable, permanent `message_id`. Include those IDs inline in the context sent to Claude. Make `source_message_ids: string[]` a **required field on the extraction tool's schema** (not a native citations feature — just a normal tool argument). After the tool call returns, **validate server-side that every returned ID actually exists in the message set you sent** — reject or flag anything that doesn't. This is simpler, works with vision (photo messages get IDs like any other message), composes cleanly with tool use, and gives you a *stronger* anti-hallucination guarantee than the native feature would, because the check is under your control, not the model's.

This single finding restructures the "AI participant" component significantly (see below) and should flow into STACK.md/FEATURES.md as: **Claude's fit for this project is multimodal tool-use, not the Citations API.**

## Standard Architecture

### System Overview

```
┌────────────────────────────────────────────────────────────────────────┐
│                     CLIENT (Expo / React Native Web)                    │
│     Chat screen   │   Expenses screen   │   Ledger screen   │  Group/   │
│                    │                     │                   │  Invite  │
└─────────┬───────────────────────────────────────────┬────────────────--┘
          │ REST/RPC (CRUD, auth-gated)     WebSocket  │ (live updates)
          ▼                                            ▼
┌───────────────────────────────┐   ┌──────────────────────────────────┐
│   APP / API LAYER               │   │   REALTIME LAYER                 │
│   thin request/response backend │   │   Postgres change-feed +         │
│   - auth-gated CRUD              │◄──┤   Broadcast (typing) + Presence  │
│   - group / invite management   │   │   one channel per group          │
│   - manual expense edit path    │   │   (ephemeral — nothing here is   │
└───────────────┬──────────────--┘   │    a source of truth)            │
                 │ writes (ONE shared └──────────────┬────────────────--┘
                 │ domain/validation layer)          │ reads (CDC / triggers)
                 ▼                                    │
┌────────────────────────────────────────────────────────────────────────┐
│                    POSTGRES  (system of record)                         │
│  users · groups · group_members (incl. placeholders) · messages ·       │
│  attachments · expenses · expense_payments · expense_shares ·           │
│  expense_citations · expense_history · processing_runs · fx_rates ·     │
│  settlements                                                            │
└─────────┬──────────────────────────────────────┬────────────────────--┘
          │ new-message event (webhook/trigger)   │ image bytes
          ▼                                        ▼
┌───────────────────────────────┐    ┌───────────────────────────────────┐
│  AI EXTRACTION WORKER          │    │  BLOB STORAGE (receipts/images)    │
│  debounced, one queue/lock     │◄───┤  client uploads here directly;     │
│  per group                     │    │  worker fetches bytes for vision   │
│  - gathers new msgs + recent   │    │  input                             │
│    ledger context (bounded)    │    └───────────────────────────────────┘
│  - calls Claude: tools, auto   │
│    tool_choice, agentic loop   │
│  - validates + writes via the  │───────► same domain/validation layer
│    SAME domain layer, 1 txn    │         (Postgres) as manual edits
│  - posts confirmations /       │
│    clarifying Qs back to chat  │───────► messages table (sender='ai')
└───────────────┬────────────────┘
                 │ HTTPS (text + image content blocks, tool_choice=auto)
                 ▼
┌────────────────────────────────────────────────────────────────────────┐
│                         CLAUDE API (Anthropic)                          │
│      multimodal (text + receipt photos) + tool calling                 │
│      NOT the native Citations API — see "Central Finding" above         │
└────────────────────────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component | Responsibility | Typical Implementation |
|-----------|----------------|-------------------------|
| Auth/Accounts | Identity, sign-up/sign-in, sessions, password reset | Managed auth provider (e.g. Supabase Auth / Clerk / Auth.js) — public product needs real flows, don't roll your own |
| Group/Membership | Owns the roster of who's "in" a group's financial world, including people with no account yet | `group_members` table with **nullable `user_id`** + `display_name` + lifecycle `status` (`invited` / `joined` / `placeholder`) — see data model below |
| Real-time chat service | Fans out new messages, typing, presence to connected clients live. Owns **no data** — it's a propagation layer over Postgres | Postgres logical-replication change feed + a lightweight ephemeral broadcast/presence channel (e.g. Supabase Realtime), one channel per group |
| Message + attachment store | Durable system of record for the chat transcript; every row gets a permanent, stable ID the moment it's inserted | `messages` + `attachments` tables in Postgres. This is the "citation currency" — everything else points back into it |
| LLM-extraction pipeline ("AI participant") | Watches for new messages per group, debounces, builds bounded context, runs an agentic tool-calling loop against Claude, validates + applies results | Standalone background worker/service, event-triggered (DB webhook or polling a `pending` flag), **not** a request/response API route |
| Expense/ledger domain model | The one and only place expense data is created/mutated — called by both the manual-edit API and the AI worker | `expenses`, `expense_payments`, `expense_shares` tables + a shared service-layer function (`createExpense`, `updateExpense`, `deleteExpense`) that both callers use |
| Citation/link store | Many-to-many join between an expense and the message(s)/attachment(s) it was derived from | `expense_citations(expense_id, message_id, attachment_id NULLABLE)` — a plain join table, not the native Citations API |
| Receipt-image pipeline | Client uploads a photo to blob storage; worker fetches the bytes and passes them to Claude as an image content block alongside surrounding chat text | Blob storage (Supabase Storage/S3-compatible) + server-side fetch-and-base64 before calling Claude (no separate OCR step — Claude vision reads the receipt directly) |
| FX/multi-currency | Snapshots an FX rate onto each expense at write time; never re-converts live on read | `fx_rates` table populated by a daily cron fetch from an FX provider; conversion happens once, at record time |
| Settle-up computation | Pure function over `expense_payments`/`expense_shares`: nets pairwise balances, then runs a greedy debt-simplification pass to minimize transaction count | Computed on read (or cheaply materialized) — no dedicated service needed at this scale |

## Data Model Sketch

Consolidated view of the entities referenced throughout this document — illustrative column sketch to inform migrations, not a final schema.

```
groups
  id, name, settlement_currency (char3), created_by, created_at

group_members            — the per-group identity everything financial points at (Pattern 6)
  id, group_id, user_id NULLABLE (FK users), display_name,
  status [invited|joined|placeholder], contact/invite_token NULLABLE, created_at

users                     — auth-owned
  id, email, ...auth-provider fields

messages                  — the citation substrate; stable id from the moment of insert
  id, group_id, sender_member_id NULLABLE (FK group_members),
  sender_type [human|ai|system], body, created_at, seq

attachments
  id, message_id (FK messages), kind [image|link], storage_path, mime_type

expenses                  — CURRENT state only; history lives separately (Pattern 5)
  id, group_id, description,
  currency_original (char3), amount_original,
  amount_group_currency, fx_rate_used, fx_rate_date,
  split_type [equal|shares|exact|percentage],
  status [confirmed|needs_review], created_by [human|ai],
  created_at, updated_at

expense_payments          — who actually paid, how much (supports >1 payer, no schema change needed)
  id, expense_id (FK), member_id (FK group_members), amount_paid

expense_shares            — who owes how much of this expense
  id, expense_id (FK), member_id (FK group_members), amount_owed,
  share_units NULLABLE (for shares/nights split type), excluded (bool)

expense_citations         — "jump to source message" (Pattern 4, replaces native Citations API)
  id, expense_id (FK), message_id (FK messages), attachment_id NULLABLE (FK attachments)

expense_history           — audit trail, written in the same txn as any expense mutation (Pattern 5)
  id, expense_id (FK), changed_by [user_id or 'ai'], change_type [create|update|delete],
  diff (jsonb), processing_run_id NULLABLE, created_at

processing_runs           — the AI worker's own operational/debug log (not the idempotency mechanism)
  id, group_id, cursor_start_message_id, cursor_end_message_id, status,
  model, tool_calls_json, started_at, completed_at

fx_rates
  id, date, base_currency, quote_currency, rate, fetched_at

settlements                — a human marking "I paid Sarah $40" (distinct from the computed
  id, group_id, from_member_id (FK), to_member_id (FK),   suggestion below, which is derived/
  amount, currency, recorded_at                            ephemeral, never stored)
```

**Balances/ledger is deliberately not a stored table.** It's `SUM(amount_paid) − SUM(amount_owed)` per `member_id`, aggregated across `expense_payments`/`expense_shares` and netted against recorded `settlements` — computed on read (see Settle-up computation, and Pattern/flow detail below). Materialize it later only if profiling shows a real need; treating it as a synced/cached table from day one is unnecessary complexity at this product's scale.

**Why `expense_payments` is separate from `expense_shares`:** a single `paid_by_member_id` column on `expenses` looks simpler but can't represent two people jointly covering a bill without a schema change later. Splitting "who paid" from "who owes" into two join tables costs nothing extra for the common one-payer case (exactly one `expense_payments` row) and avoids a migration if/when multi-payer expenses come up.

## Recommended Project Structure

```
chatterbucks/
├── app/                          # Expo Router — file-based routes, web+native from one tree
│   ├── (auth)/                   # sign-up / sign-in
│   ├── (group)/[groupId]/
│   │   ├── chat.tsx              # chat screen (subscribes to realtime channel)
│   │   ├── expenses.tsx          # expense list/manual edit
│   │   └── ledger.tsx            # who-owes-whom + settle-up + citation buttons
│   └── api/                      # Expo API routes (+api.ts) — thin, request/response only
│       ├── groups/
│       ├── messages/
│       └── expenses/             # calls into packages/domain, never duplicates its logic
├── packages/
│   ├── domain/                   # THE single write path for money data
│   │   ├── expenses.ts           # createExpense / updateExpense / deleteExpense (+ audit log, same txn)
│   │   ├── splits.ts             # equal / shares / percentage / exact-amount calculators
│   │   ├── settleUp.ts           # balance netting + debt-simplification algorithm
│   │   └── fx.ts                 # currency conversion helper (record-time snapshot only)
│   ├── db/                       # schema, migrations, typed query layer
│   └── ui/                       # shared RN components (web + native)
├── workers/
│   └── ai-extraction/            # standalone, deployed independently of the request/response API
│       ├── trigger.ts            # listens for new-message events; per-group debounce + lock
│       ├── context.ts            # builds bounded prompt context (new msgs + recent ledger state)
│       ├── tools.ts              # tool schemas: create_expense / update_expense / flag_ambiguity / ...
│       └── run.ts                # calls Claude (tool_choice=auto), validates, applies via packages/domain in 1 txn
└── infra/                        # migrations, FX-rate cron, storage bucket config
```

### Structure Rationale

- **`packages/domain/` is imported by both `app/api/` and `workers/ai-extraction/`.** This makes "one write path, one validation layer, one audit trail regardless of actor" a structural fact (an import-graph constraint), not just a convention someone can accidentally violate.
- **`workers/ai-extraction/` is not a route.** It's event-triggered background work with its own lifecycle (debounce timers, per-group locks, retries), deployed and scaled independently from the client-facing API. Treating it as "just another API endpoint" is a common mistake — see Anti-Patterns.
- **Expo Router API routes (`+api.ts`) are appropriate for the client-facing CRUD surface** because they share TypeScript types with the client in the same codebase (per Expo's 2026 guidance), which matters a lot for a small team building web-first-then-native. They are not appropriate for the debounced AI loop, which has no natural "request" to respond to.

## Architectural Patterns

### Pattern 1: Debounced, per-group coalesced trigger for the AI loop

**What:** Every new message insert refreshes a per-group "pending extraction" timer instead of triggering an immediate LLM call. The run fires after a quiet period (e.g., ~6–10s of no new messages), with a max-wait cap (e.g., ~30–45s) so a long, chatty burst can't starve extraction indefinitely. A photo message can shorten the debounce window since images are a strong "expense" signal, but should still wait briefly for a caption.

**When to use:** Any time an agent needs to react to a *conversation*, not a single message — batching avoids redundant/conflicting extractions when 3 messages (text, photo, text) land in the same breath, and avoids paying for an LLM call on every "lol" or "ok."

**Trade-offs:** Adds a small worst-case latency (users see the ledger update a few seconds after they finish typing, not instantly). This is the right trade for correctness and cost; a manual "reprocess" trigger (explicit user action, or "@ai recheck") covers the rare case where someone wants an immediate re-scan.

**Example (conceptual):**
```typescript
// on message insert:
await extendDebounce(groupId, { quietMs: 8000, maxWaitMs: 40000, hasImage });

// worker, per group, single-flight:
async function tick(groupId: string) {
  if (await isLocked(groupId)) return;       // one run in flight per group, no races
  if (!(await debounceElapsed(groupId))) return;
  await withLock(groupId, () => runExtraction(groupId));
}
```

### Pattern 2: One shared domain-mutation layer, two callers

**What:** `packages/domain/expenses.ts` exposes `createExpense`, `updateExpense`, `deleteExpense`. Both the manual-edit API route and the AI worker's tool-call handlers call these functions — never write to the `expenses`/`expense_shares` tables directly from either caller.

**When to use:** Any system where the same entity can be mutated by more than one actor/pathway (here: a human via the UI, and the AI via tool calls). This guarantees identical validation, identical audit-log writes, identical balance-recalculation triggers, regardless of who/what made the change — which is also what makes "humans can override/delete anything the AI proposed" (a hard product constraint) trivially true rather than something you have to re-implement per pathway.

**Trade-offs:** Requires discipline in code review (a PR that writes to `expenses` outside this module is a smell), but the alternative — AI and human edit paths silently diverging — is a much worse failure mode for a money app.

### Pattern 3: Agentic tool_choice="auto" loop, not a single forced extraction call

**What:** Give Claude a small toolset — `create_expense`, `update_expense(expense_id, ...)`, `flag_ambiguity` / `ask_clarifying_question`, and (optionally) a read-only `lookup_expense(criteria)` for pulling older ledger context on demand — and run with `tool_choice: "auto"`, letting Claude call zero, one, or several tools in a turn (or none at all, if nothing expense-relevant happened). Apply `strict: true` on each tool's schema so whichever tool *is* called gets guaranteed-valid arguments.

**When to use:** Whenever the task isn't "always extract exactly one record" but "look at what changed and decide what, if anything, to do about it" — which is exactly the AI-participant task (a batch of messages might contain 0, 1, or 3 expenses, and might correct something said 20 minutes ago rather than describe something new).

**Trade-offs:** Verified from Anthropic's own docs: **forced tool_choice (`"any"` or a named tool) is explicitly incompatible with extended thinking** ("thinking isn't compatible with ... forced tool use"). Since our task benefits from Claude reasoning about ambiguous group-chat context before deciding how to act, `tool_choice: "auto"` (which *does* support extended/interleaved thinking) is the correct choice architecturally — not just a nice-to-have. A single forced-tool "always extract one JSON blob" call, which is the common recommendation for simple extraction tasks, is the wrong shape for this specific multi-outcome, context-dependent task.

### Pattern 4: Prompted, schema-enforced, server-validated citations (replaces native Citations API)

**What:** See "Central Finding" above. Every message gets a stable ID; IDs are visible to Claude in its context; `source_message_ids` is a required tool-argument field; server-side code rejects/flags any tool call whose cited IDs weren't actually in the context window sent to the model.

**When to use:** Any grounding requirement where the source material includes non-text content (here: receipt photos) and/or where the model's output needs to be structured data rather than prose — i.e., whenever the native Citations API's text-only, prose-only design doesn't fit.

**Trade-offs:** You lose the native feature's "guaranteed valid pointer" property (which comes from the API parsing its own citation format) and must implement the validation yourself. This is a small amount of code (existence check on a foreign key, basically) in exchange for supporting images and structured output — a clearly worthwhile trade here.

### Pattern 5: Audit-log table alongside mutable current-state, not full event sourcing

**What:** `expenses`/`expense_shares` hold current values (fast, simple to query and join for ledger math). A separate append-only `expense_history` table records every mutation (`expense_id`, `changed_by` [`user_id` or `'ai'`], `change_type`, `diff` as JSON, `processing_run_id` if AI-originated, `created_at`), written in the **same transaction** as the state change, inside the shared domain layer from Pattern 2.

**When to use:** When you need "who/what/when changed" (an explicit requirement here) but don't need to reconstruct arbitrary past system state by replaying events, and don't need the operational complexity (projections, replay tooling, eventual consistency) that full event sourcing brings.

**Trade-offs:** If a future requirement needs true point-in-time system reconstruction (e.g., "show me the ledger exactly as it looked at 3pm Tuesday"), the audit-log table supports it well enough for a consumer app's needs (replay the diffs) without committing to event sourcing as the *primary* storage model, which would be over-engineering for this project's actual scale and requirements. Treat full event sourcing as an anti-pattern here (see below) — it solves a problem this product doesn't have yet.

### Pattern 6: Indirection through per-group membership identity, not global user identity

**What:** `expense_payments` and `expense_shares` reference `group_members.id`, never `users.id` directly. `group_members.user_id` is nullable and is populated (a) immediately for people who already have accounts, (b) later, when an invited person signs up, or (c) possibly never, for a placeholder/named person who's added purely to reconcile a split ("Sarah covered it, Tom and Priya were in on the split" where Priya has no account).

**When to use:** Any product where "the people in a financial ledger" and "the people with login credentials" are not the same set — explicitly required here ("adding people by name who may not have accounts yet").

**Trade-offs:** This is the difference between a trivial reconciliation flow and a painful one. Because every historical `expense_shares` row points at a `group_members.id` that never changes, "claiming" a placeholder later is a single-row update (`UPDATE group_members SET user_id = ? WHERE id = ?`) — every past expense the placeholder was part of automatically now belongs to the real account, with zero data migration across financial tables. Modeling this the naive way (FK straight to `users.id`, nullable, and trying to "merge" records later) creates exactly the kind of migration Splitwise users have complained about for years (their "dummy user" feature is web-only and doesn't merge cleanly into real accounts) — worth designing around from day one.

## Data Flow

### Key Data Flows

**1. The AI-participant extraction loop (the core value loop)**

```
new chat message(s) inserted (text and/or photo)
    │
    ▼
per-group debounce timer refreshed  (Pattern 1)
    │  (quiet period elapses, or max-wait cap hit)
    ▼
worker acquires per-group lock  →  builds bounded context:
    - unprocessed messages since last cursor, tagged with stable message_id
    - a short window of recent prior messages for continuity
    - "recently touched" ledger entries (expenses created/updated in-window),
      each carrying its own expense_id and prior citations
    - group roster (member ids + display names, incl. placeholders)
    │
    ▼
Claude call: tool_choice="auto", tools = [create_expense, update_expense,
    flag_ambiguity/ask_clarifying_question, lookup_expense(optional)],
    text + image content blocks (receipt photos passed as base64, fetched
    server-side from blob storage — not the native Citations API)
    │
    ▼
Claude decides, per new signal in the batch:
    - "this is new"      → create_expense(..., source_message_ids=[...])
    - "this corrects/updates something already in the ledger it can see"
                          → update_expense(expense_id, ..., source_message_ids=[...])
    - "this is unclear"  → flag_ambiguity(...) / ask_clarifying_question(...)
    - "nothing relevant" → no tool call at all
    │
    ▼
worker validates EVERY tool call server-side:
    - do the cited message_ids exist in the context actually sent?  (reject if not)
    - does the cited expense_id (for updates) belong to this group?
    - do amounts/shares pass sanity checks?
    │
    ▼
ONE DATABASE TRANSACTION:
    - apply via packages/domain/expenses.ts (same path manual edits use)
    - write expense_history row(s)
    - write expense_citations row(s)
    - advance the group's processed-message cursor
    - record a processing_runs row (audit/debug log of the whole run)
    │  (all-or-nothing: a crash before commit means nothing happened;
    │   retry re-runs the whole thing from the same cursor — no partial state)
    ▼
if a clarifying question was raised → AI posts a real chat message (attributed
    to the AI participant) so a human reply becomes input to the NEXT run
if an expense was created/updated   → domain layer emits a system "expense
    card" event into the chat feed automatically (not a model tool call —
    this always fires, can't be forgotten/skipped by the model)
    │
    ▼
realtime layer broadcasts the changes → clients update chat + ledger live
```

This directly answers the "actually it was $50" correction case: because the worker always shows Claude the *current* state of recently-touched expenses (with their IDs) before asking it to act, and gives it `update_expense` as a first-class tool, a correction naturally becomes an update call against the existing `expense_id` rather than a second `create_expense` call. The single-transaction-per-run design (Pattern 2 + the idempotency reasoning below) is what makes retries safe.

**On idempotency specifically:** most published guidance on "idempotent LLM agent writes" exists because agents typically call *external, non-transactional* APIs (send an email, call Salesforce) where a retry can't be wrapped in a rollback. That literature's answer is stable, non-LLM-derived idempotency keys plus a processed-events ledger. **This project doesn't have that problem for the money-writing part** — every side effect of a run is our own Postgres write, so real ACID transactions are available and sufficient: wrap the whole run (tool calls → validation → domain writes → audit log → cursor advance) in one transaction. A crash or timeout mid-run rolls back cleanly; retrying the run from the same cursor cannot produce partial duplicates, because nothing partial was ever committed. The `processing_runs` table exists for observability/debugging ("why did the AI do this"), not as the idempotency mechanism itself.

**2. Multi-currency data flow**

```
expense recorded (human types "$50" or AI reads "$50" off a receipt / message)
    │
    ▼
capture: amount_original, currency_original  (whatever was actually said/shown)
    │
    ▼
look up today's rate: currency_original → group.settlement_currency
    from fx_rates (populated by a daily scheduled fetch — never a live call
    on the write path)
    │
    ▼
snapshot onto the expense row at write time (never recomputed later):
    amount_group_currency, fx_rate_used, fx_rate_date
    │
    ▼
ALL downstream reads (ledger balances, settle-up computation, expense list
    totals) use amount_group_currency ONLY — never re-converts live
```

This mirrors standard multi-currency accounting practice: capture the spot rate at transaction time and post in both currencies for traceability, rather than letting balances float with a live rate. For a consumer group-expense ledger, using a *live* rate at read time would mean "who owes whom" visibly changes every time someone opens the app without any new expense being added — confusing and untrustworthy. Locking the rate at record time keeps the ledger stable and reproducible; a live rate only matters again if/when actual payment settlement (deep links, out of scope for v1) is built. **Edge case worth flagging, not solving now:** changing a group's `settlement_currency` after expenses exist requires recomputing `amount_group_currency` for every historical row — treat this as a deferred/edge-case feature, not a v1 concern (also consistent with PROJECT.md explicitly deferring multi-currency FX past the core).

**3. Real-time propagation**

Two structurally different kinds of "live" data, and they should not share a mechanism:

- **Durable data (messages, expenses, ledger changes):** written to Postgres first (source of truth), then fanned out to subscribed clients via a change feed (e.g., Postgres logical replication → a realtime service). A client that reconnects after being offline can always recover full correct state from Postgres; the realtime layer is purely a low-latency notification path on top, never the only place data lives.
- **Ephemeral signals (typing indicators, presence/online status):** never written to Postgres at all — pure pub/sub broadcast, throttled (e.g., ~3s) to avoid flooding the channel, with a client-side timeout to auto-clear a stale "typing…" state. Persisting this would be pure waste (nobody needs to know who was typing yesterday) and adds needless DB load.

This split directly supports the "land the cited, editable ledger before full presence" build-order constraint: you can ship (1) with a minimal/no realtime layer at all (poll or a bare-bones subscribe) and add (2) — typing indicators, live presence — as a pure addition later without touching how messages/expenses are stored or how the AI worker reads them, because (2) never touched durable storage in the first place.

## Recommended Build Order

Dependency-driven, matching PROJECT.md's explicit constraint ("core — chat → cited, editable ledger — before full presence, multi-currency FX, full split flexibility"):

1. **Auth + Group/Membership skeleton.** Nothing else has a foreign key to point at until "who is in this group" exists — including placeholder/named members and the `group_members`-not-`users` indirection (Pattern 6), which is much cheaper to build correctly now than to retrofit after expense data exists.
2. **Message store + basic chat UI.** Text messages first; persistence and stable `message_id`s are the prerequisite for citations later. Realtime can start minimal (basic live subscribe is fine — typing/presence come later, per the flow above).
3. **Manual expense/ledger CRUD** (Splitwise-style: add/edit/delete, `expense_payments`/`expense_shares`, balance computation, a *basic* settle-up net-out). Build this **before** the AI pipeline, not after — the AI worker's tool calls are just programmatic callers of this same domain layer (Pattern 2), so the domain layer needs to exist first, and it's independently valuable/testable/demoable without solving the LLM loop yet. Ship with a minimal split capability here (equal split + exact-amount override); defer percentage/shares/exclusions to step 8.
4. **The core differentiator: text-only LLM extraction.** Debounced trigger (Pattern 1) → agentic tool loop (Pattern 3) → writes through the domain layer from step 3 → citations captured and validated (Pattern 4) → ledger UI gets its citation "jump to source message" button. Build `create_expense` **and** `update_expense` together here, not `create_expense` alone — duplicate-expense bugs would directly undermine the product's core trust proposition, so dedup-by-update isn't a "phase 2 hardening" item, it's part of the MVP. This is the single most important phase — PROJECT.md is explicit that if everything else fails, this must work.
5. **Receipt-image pipeline.** Layers directly onto step 4's existing tool/citation plumbing — an image message is just another citable message with an attachment; no new architecture, just a new content-block type in the Claude call.
6. **Ambiguity flagging + AI-authored clarifying questions in chat.** Needs step 4's "sees current ledger state" + `update_expense` machinery to be meaningful; polish layer on the proven core loop, not a prerequisite for it.
7. **Full real-time presence + typing indicators ("WhatsApp-grade").** Purely additive per the real-time propagation split above — deferred per PROJECT.md, and architecturally safe to defer because it never touches durable storage.
8. **Full split flexibility** (percentages, shares/nights, per-person exclusions) and **multi-currency FX** (fx_rates table, per-expense currency capture/conversion, settlement-currency selection). Both explicitly named in PROJECT.md as "heavier subsystems" to land after the core. Reserve the relevant columns in the schema from day one (cheap) even though the fetching/conversion/UI logic ships here (not cheap to retrofit into existing money rows later).
9. **Debt-simplification refinement** for settle-up (the greedy min-transaction algorithm) can actually ride along with step 3's basic net-out — it's a well-understood, self-contained ~100-line algorithm with no AI/FX dependency, so there's little reason to stretch it into its own late phase unless the roadmap wants to sequence it separately for scope-cutting reasons.

## Scaling Considerations

| Scale | Architecture Adjustments |
|-------|---------------------------|
| 0–1k users | Single Postgres instance; on-demand settle-up computation; debounce worker as one lightweight process/cron; Claude calls made synchronously within each debounce tick. This is v1 — everything monolithic and cheap. |
| 1k–100k users | Still comfortably a single well-indexed Postgres for this workload shape. Add: connection pooling, move the AI worker to a proper queue so one very chatty group can't starve others (per-group lock from Pattern 1 already prevents *correctness* issues; a queue prevents *fairness/throughput* issues at this scale), prompt caching on the stable parts of every Claude call (system prompt, group roster) to control per-run cost as message volume grows, CDN for receipt images, monitoring on the worker specifically (stuck runs, error rates — this is the component most likely to silently degrade). |
| 100k+ users | Consider sharding/partitioning by `group_id` if a single Postgres becomes IOPS/connection-bound (unlikely to be write-volume-bound for this workload shape first). If using Postgres-logical-replication-based realtime, watch replication-slot/connection limits under many concurrent per-group channels — that's a more likely first bottleneck than the database itself; a dedicated pub/sub service is the standard escape hatch. Horizontally scale the AI worker pool with a proper distributed lock/queue (the in-process per-group lock from Pattern 1 needs to become a real distributed lock at this point). |

### Scaling Priorities

1. **First likely bottleneck:** either (a) realtime fan-out / replication-slot limits if many groups are simultaneously active, or (b) Claude API cost/latency if debounce windows are tuned too aggressively across many concurrently-active groups. Both are tuning problems, not rewrite triggers.
2. **Second likely bottleneck:** AI worker throughput/fairness once one group's extraction volume can starve another's — solved by moving from an in-process lock to a real queue, which doesn't require touching the domain layer or data model at all.

## Anti-Patterns

### Anti-Pattern 1: Two divergent write paths for expenses

**What people do:** Implement "AI creates an expense" and "human edits an expense" as two separate code paths (e.g., the AI worker writes to `expenses` directly while the API route goes through a service layer, or vice versa).
**Why it's wrong:** Validation, audit-log writes, and balance-recalculation logic drift apart over time. Worse, it directly undermines the hard trust constraint ("humans can override/delete anything the AI proposed") — if the two paths don't share logic, "override" behavior has to be reimplemented and can silently diverge from what the AI path assumes.
**Instead:** Pattern 2 — one domain module, two callers, enforced by the import graph (see Recommended Project Structure).

### Anti-Pattern 2: Calling Claude synchronously in the "send message" request path

**What people do:** Block the message-send API call on a round-trip to Claude, so the chat itself feels laggy or breaks entirely if the LLM call is slow/down.
**Why it's wrong:** Couples chat availability (a core, always-must-work feature) to AI availability (a secondary, best-effort feature). It also defeats the point of debouncing/batching — every message pays LLM latency individually.
**Instead:** Message send is a simple, fast Postgres write + realtime broadcast. AI processing is fully decoupled, event-triggered, debounced (Pattern 1) — chat works identically whether the AI worker is healthy, slow, or temporarily down.

### Anti-Pattern 3: Using the native Citations API for structured expense extraction

**What people do:** See "Claude has native citations" in the model card / marketing and reach for `document` blocks + `citations.enabled=true` to satisfy the "jump to source message" requirement.
**Why it's wrong:** Text-only (can't cite receipt photos), attaches to prose text blocks not tool-call arguments, and is explicitly incompatible with structured-output JSON. See "Central Finding" above.
**Instead:** Pattern 4 — message IDs as ordinary tool-schema fields, validated server-side.

### Anti-Pattern 4: Re-deriving FX rates live on every ledger read

**What people do:** Fetch a live exchange rate whenever the ledger/balance screen is rendered, "for accuracy."
**Why it's wrong:** Balances visibly shift with no new expense added, which reads as a bug to users and makes the ledger non-reproducible/non-auditable (the same balance query gives different answers minutes apart).
**Instead:** Snapshot the rate once, at record time (multi-currency data flow above); all reads use the stored converted amount.

### Anti-Pattern 5: Full event sourcing for the ledger from day one

**What people do:** Reach for event sourcing because "it's a financial ledger" and event sourcing sounds correct-by-construction for finance.
**Why it's wrong:** Adds real operational complexity (projections, replay tooling, eventual consistency) for a requirement ("full change history / audit trail") that a much simpler pattern already satisfies. This is solving a problem ("reconstruct arbitrary historical system state via replay") the product doesn't actually have yet.
**Instead:** Pattern 5 — mutable current-state table + an audit-log table written in the same transaction.

### Anti-Pattern 6: Trusting the model's self-reported citations without validation

**What people do:** Take `source_message_ids` from a tool call at face value and store it directly.
**Why it's wrong:** Directly defeats the stated purpose of citations ("grounds the model's output ... reducing hallucination"). An unvalidated self-reported citation provides zero actual grounding guarantee.
**Instead:** Server-side existence check against the actual message set sent to the model for that run, every time (Pattern 4).

## Integration Points

### External Services

| Service | Integration Pattern | Notes |
|---------|----------------------|-------|
| Claude API (Anthropic) | Server-side only (never client-side — protects the API key and keeps extraction behavior consistent regardless of which client triggered it); multimodal message content (text + image blocks); `tools` + `tool_choice: "auto"`; **not** the Citations API | Fetch receipt images server-side and pass as base64 rather than URL — receipts are private data, and base64 avoids depending on Claude successfully fetching a signed URL from your storage (documented trade-off: URL "reduces request size but requires the image to be hosted somewhere Claude can fetch it" — base64 is "more practical ... when handling private ... files") |
| FX rate provider | Daily scheduled fetch (cron) into `fx_rates`; never called on the hot write/read path | Vendor choice is a STACK.md concern; the architectural point is "cached snapshot, not live call" |
| Blob storage | Client uploads receipt photos directly (pre-signed upload); worker reads them back server-side for the Claude call | Same store can back both "message attachment display" and "LLM vision input" — no separate pipeline needed |
| Realtime/pub-sub provider | Change feed over the `messages`/`expenses` tables for durable data; separate ephemeral broadcast/presence channel for typing/online status | Vendor choice is a STACK.md concern; the architectural point is the durable/ephemeral split above |
| Payment deep links (Venmo/PayPal.me/Cash App) | Out of scope for v1 per PROJECT.md — when built, this is simple prefilled-URL construction (recipient + amount + note), no OAuth/API key needed | Confirmed by PROJECT.md's own research: no public one-tap link API exists for Apple Pay/Zelle, so this integration only ever needs to target the three link-based rails |

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|----------------|-------|
| Chat UI ↔ Message store | API route (send) + realtime subscribe (receive) | Client never talks to Claude directly |
| AI worker ↔ Message store | Direct read (own DB context, not through the client-facing API) | Worker also **writes** here when posting confirmations/questions back into chat |
| AI worker ↔ Expense/ledger domain | Calls the same `packages/domain` functions the manual-edit API calls (Pattern 2) | This is the boundary the whole trust model depends on — keep it a hard rule |
| Ledger UI ↔ Citation store | Read-only query (`expense_citations` by `expense_id`) to power "jump to source message" | Simple join table lookup, not a special subsystem |
| Settle-up computation ↔ Expense/ledger domain | Pure read/derived — no writes, can be recomputed anytime from `expense_payments`/`expense_shares` | Safe to compute on-demand at this scale; materialize later only if profiling shows a need |

## Sources

- [Citations — Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/citations) — HIGH confidence; official docs; used for the Central Finding (text-only citations, incompatibility with structured outputs, citation response format, custom-content document mechanics)
- [Structured outputs — Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs) — HIGH confidence; official docs; clarifies `output_config.format` (JSON outputs) vs classic tool use vs `strict: true` per-tool as three distinct mechanisms
- [Extended thinking — Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/extended-thinking) — HIGH confidence; official docs; source for "forced tool_choice is incompatible with extended thinking" (used to justify `tool_choice: "auto"` for the agentic loop)
- [Vision — Claude API Docs](https://platform.claude.com/docs/en/build-with-claude/vision) — HIGH confidence; official docs; base64 vs URL image source trade-offs
- Extracting structured JSON using Claude and tool use — [Claude Cookbook](https://platform.claude.com/cookbook/tool-use-extracting-structured-json) — MEDIUM-HIGH; official cookbook; general tool-use extraction best practice (schema design, validation layering)
- Firebase vs Supabase Realtime comparison — [Ably](https://ably.com/compare/firebase-vs-supabase) — MEDIUM; vendor-adjacent but consistent with independent sources on Postgres-CDC-based realtime characteristics and when to graduate to a dedicated provider
- [Presence — Supabase Docs](https://supabase.com/docs/guides/realtime/presence) and related Realtime deep-dive posts — MEDIUM-HIGH; official docs + community write-ups converge on the Broadcast (ephemeral, throttled) vs Presence (tracked join/leave) split used in the real-time propagation flow
- Splitwise database schema write-ups (multiple independent sources: [GitHub](https://github.com/meetgoti07/SplitWise-System-Design/blob/main/Docs/database-schema.md), [Medium](https://medium.com/@sakshamnegi.dev/database-schema-design-of-splitwise-application-8fabea9bb28a)) — MEDIUM; converging community consensus on relational expense/split/balance modeling, not official Splitwise documentation
- Debt-simplification / settle-up algorithm write-ups (multiple independent sources, e.g. [Medium: "Algorithm Behind Splitwise's Debt Simplification Feature"](https://medium.com/@mithunmk93/algorithm-behind-splitwises-debt-simplification-feature-8ac485e97688), [Harvard thesis on zero-sum set packing](https://dash.harvard.edu/bitstream/handle/1/38811480/YAO-SENIORTHESIS-2017.pdf)) — MEDIUM; converging on greedy min-cash-flow as the practical (near-optimal, linear-time) approach vs. NP-complete true optimum
- Splitwise "dummy users" (placeholder members without accounts) — [Splitwise feedback/helpdesk forum](https://feedback.splitwise.com/forums/162446-general/suggestions/6336816-add-the-ability-to-add-guests) — MEDIUM; direct product precedent (and its known limitation — web-only, no clean merge flow) validating Pattern 6's motivation
- Idempotent LLM agent writes — [Airbyte: Designing Idempotent Write Operations for Business Agents](https://airbyte.com/blog/designing-idempotent-write-operations), [dev.to: Make Your Agent's API Calls Idempotent Before You Need To](https://dev.to/mukundakatta/make-your-agents-api-calls-idempotent-before-you-need-to-2994) — MEDIUM; general pattern literature, used here specifically to identify *why* this project's case is simpler than the general problem (transactional own-DB writes vs. external non-transactional APIs)
- Audit log vs. event sourcing trade-offs — [Artium.AI: Event Sourcing — When Is It Right to Use?](https://artium.ai/insights/event-sourcing-when-is-it-right-to-use), [dev.to: Audit Log Paradigms](https://dev.to/akkaraponph/comprehensive-research-audit-log-paradigms-gopostgresqlgorm-design-patterns-1jmm) — MEDIUM; converging community/practitioner consensus on when audit-log-alongside-state is sufficient vs. when true event sourcing earns its complexity
- Multi-currency accounting (spot-rate-at-transaction-time, post in both currencies) — [Modern Treasury](https://www.moderntreasury.com/journal/announcing-multi-currency-support-for-ledgers), [NetSuite Multi-Currency Accounting Guide](https://www.netsuite.com/portal/resource/articles/accounting/multi-currency-accounting.shtml) — MEDIUM-HIGH; standard, well-established accounting practice, adapted here (no FX gain/loss GL accounts needed — this is a peer-ledger, not corporate books)
- Expo Router API routes / shared-codebase architecture in 2026 — [reactnativerelay.com: React Native Web + Expo Guide (2026)](https://reactnativerelay.com/article/react-native-web-expo-cross-platform-2026) — MEDIUM; single third-party source on current Expo capabilities, consistent with Expo's own stated direction; recommend STACK.md independently confirm exact SDK version capabilities before committing

---
*Architecture research for: chat-driven group expense-splitting app with an LLM participant*
*Researched: 2026-07-13*
