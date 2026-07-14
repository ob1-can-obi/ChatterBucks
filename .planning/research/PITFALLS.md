# Pitfalls Research

**Domain:** Chat-driven, LLM-mediated group expense splitting (real-time chat + multimodal AI ledger extraction + money/settlement math)
**Researched:** 2026-07-13
**Confidence:** HIGH (architectural/API claims verified against live Anthropic docs and reproducible engineering sources; a few scale/algorithm details are MEDIUM and flagged inline)

This document assumes the trust model and constraints in `.planning/PROJECT.md`: the AI is "just another dude" with **no authority**, every AI action must be **human-overridable and auditable**, and citations must let a human **jump to the exact source message**. Every pitfall below is evaluated against that bar, not against a generic chat-app or fintech-app bar.

## Critical Pitfalls

### Pitfall 1: Full-conversation reprocessing causes cost blowup *and* non-deterministic ledger drift

**What goes wrong:**
The simplest architecture re-sends the entire chat history (text + every receipt image) to the LLM on every new message so it can "keep the ledger in sync." Two problems compound: (a) cost and latency grow with trip length — reprocessing message 201 means re-reading all 200 prior messages again — and (b) LLM output is **not perfectly reproducible even at temperature 0** (GPU floating-point non-associativity, batching effects, and mixture-of-experts routing all introduce run-to-run variance), and vision-based receipt extraction is explicitly documented as probabilistic across runs on the same image. A full reprocess can therefore silently change an expense a human already reviewed and trusted, with no new chat message explaining why — directly undermining the "AI is just another dude, humans have final say" framing, since now the AI is quietly relitigating settled facts.

**Why it happens:**
"Just feed Claude the whole chat and get JSON back" is the fastest mental model and works fine in a 10-message demo. Nobody notices drift until a real, multi-day trip chat accumulates dozens of messages and several receipts.

**How to avoid:**
Treat AI-derived expenses as an append-only, event-sourced log driven by a message cursor, not a stateless function of full chat history. Process only messages since the last processed cursor. Give the model `create_expense` and `update_expense(expense_id, ...)` tools plus a small window of *recent* existing expenses (id, amount, short description) so it can match a new message to an existing entry instead of regenerating the ledger from scratch. Use Claude's prompt caching on any necessarily-resent stable prefix to cut reprocessing cost (~90% cheaper on cache hits), but remember caching does not fix non-determinism — only cursor-based incremental processing with immutable prior state does. Never let a full-history re-run silently overwrite a human-edited expense; if the AI logic ever needs to revisit an old expense, route it through the same "flag for human" path as any other low-confidence change.

**Warning signs:**
Per-message latency and per-message API cost both rising as a trip chat grows; re-running the same fixed chat transcript twice in a test produces different expense amounts; users reporting "I didn't touch that expense but the amount changed."

**Phase to address:**
Foundation / core AI extraction phase — this is an architectural decision, not a later optimization. Retrofitting incremental processing onto a "reprocess everything" pipeline is effectively a rewrite of the extraction layer.

---

### Pitfall 2: Anthropic's Citations API can't ground receipt photos, and is incompatible with strict structured JSON output — this breaks the core grounding promise unless designed around explicitly

**What goes wrong:**
PROJECT.md's core flow is "chat text/images → LLM with structured/tool output → JSON expenses," and the core value prop requires every AI expense to have a citation that "jumps to the exact chat message(s) it was derived from." Anthropic's native Citations API has two hard constraints that directly collide with this: (1) **"Only text citations are currently supported. Image citations are not yet possible"** — a receipt photo can never be natively cited, full stop, even though receipt-derived expenses are explicitly central to the product ("reads receipt/bill photos... attaches them to the right expense"). (2) Citations **cannot be combined with Claude's strict structured-outputs feature** (`output_config.format`) in the same request — enabling both returns a 400 error, because citation blocks must be interleaved with free text, which conflicts with strict JSON-schema-constrained output. Teams that build the tool-calling/JSON pipeline first and bolt on citations later discover both constraints only after the extraction schema is already load-bearing.

**Why it happens:**
Anthropic's citations feature was built for RAG/document Q&A ("what does this document say"), not for "ground this structured tool call in a specific chat message." The incompatibility is documented but easy to miss when citations and tool-use are prototyped separately, and it's non-obvious that images are excluded until you specifically look for it.

**How to avoid:**
Design grounding as two distinct mechanisms from day one:
- **Text-derived expenses:** Represent the relevant chat window as a *custom content document* with exactly one content block per chat message. Citation `content_block_location` indices then map 1:1 to message IDs, giving you a precise, verifiable "jump to the right message" for free. Use classic tool-calling (not the strict `output_config.format` structured-outputs feature) for the JSON write in the same request — tool use and citations are compatible together (Anthropic's own web-search tool combines them).
- **Image-derived expenses:** There is no native citation for images. Instead, deterministically and non-AI-dependently record which message ID(s) carried the image(s) present in the same tool-call turn that produced the expense, set by *your own code*, not asked of the model. Label this differently in the UI from a real citation (e.g., "attached from this photo" vs. a verified "quoted from this message") — never let the model self-report an image's source message in free text as if it were equivalent to a real citation.

**Warning signs:**
A 400 error the moment structured-output mode is enabled alongside document citations; receipt-derived expenses with no working citation button, or one wired to a self-reported (sometimes wrong) message reference; no official Anthropic path found for "citing" an image.

**Phase to address:**
Grounding & citations phase for the UI, but the message-as-document representation and the tool-call schema must be decided during the core AI extraction phase — retrofitting changes the shape of every stored expense record.

---

### Pitfall 3: Confidently-wrong AI expenses (invented amounts, guessed participants) erode trust faster than errors from a human bookkeeper

**What goes wrong:**
The AI states an expense with full visual authority whether it's certain or guessing. Two concrete failure patterns: someone writes "I'll cover the cab, don't worry about it" with no dollar figure ever mentioned — the extractor either invents a plausible-sounding amount or silently drops the expense with no flag telling anyone it happened. Separately, "dinner was on me, split among everyone" is recorded by resolving "everyone" to the full group roster, when only 5 of the group's 8 people actually went to that dinner. Because there's no visual distinction in the ledger between "chat said this explicitly" and "the AI inferred this," users can't calibrate trust per-entry — one bad silent guess erodes confidence in the whole ledger, not just that row (classic automation-bias failure in reverse).

**Why it happens:**
A fully-populated expense (amount, payer, all fields filled) looks more finished and demo-friendly than one with blanks or caveats, so extraction prompts tend to be built (and rewarded in testing) for completeness over honesty about uncertainty.

**How to avoid:**
Every AI-derived *field* needs its own confidence/ambiguity signal, not just the top-level expense. Follow Anthropic's documented hallucination-reduction guidance directly: explicitly allow the model to leave a field like `amount` or `participants` unresolved rather than guessing, and require it to ground each claim in a citation rather than asserting confidently by default. Surface ambiguity as a required, undismissable UI affordance ("AI wasn't sure who was included — tap to confirm") instead of a silent default. Never auto-resolve ambiguity to "everyone in the group" or "split evenly" — these are the two most common wrong defaults and the ones most likely to move real money incorrectly. This is a direct extension of PROJECT.md's existing "flags ambiguity" requirement — it must apply to amount and participants, not just to person-level uncertainty.

**Warning signs:**
Feedback like "the AI made up who was there"; internal eval sets show the model fills every field even on deliberately ambiguous test transcripts; no visual difference between a citation-backed exact amount and an inferred one.

**Phase to address:**
Core AI extraction + grounding phase — ambiguity-flagging must be designed into the tool schema before the first extraction prompt ships, not retrofitted after complaints.

---

### Pitfall 4: Naive money math either doesn't sum splits to the exact total, or debt-simplification invents "who pays whom" pairs that never transacted

**What goes wrong:**
Two distinct correctness bugs commonly ship together under "compute who owes whom." First: splitting $100 three ways as $33.33 × 3 = $99.99, not $100 — a float/rounding bug where the parts don't sum to the whole, and the missing cent has nowhere defined to go, so the ledger can never show "fully settled" even after every displayed transaction is paid. Second: many "minimize transaction count" implementations use a textbook min-cash-flow greedy algorithm that creates new debtor→creditor pairs who never actually shared an expense (e.g., being told to pay someone you've never split anything with, because the algorithm chained your debt through them to reduce the transaction count) — mathematically efficient, but a trust rug-pull in a social product ("why do I owe Kevin? I've never split anything with him").

**Why it happens:**
Money is stored/computed as float/double instead of integer minor units; "minimize transactions" is implemented from a generic graph algorithm without considering that, in a social app, settle-up suggestions are expected to trace back to real shared expenses.

**How to avoid:**
Store and compute every monetary amount as an integer in the currency's minor unit (cents), never float/double. When a split doesn't divide evenly, use the **largest-remainder method**: compute each participant's floored integer share, then distribute the leftover minor units one at a time to the participants with the largest fractional remainder, so shares always sum to exactly the total. Implement this once as a shared utility used by every split type (equal, percentage, shares, exact) rather than reimplementing rounding per split type. Separately, make debt-simplification's scope a deliberate product decision: decide whether it's allowed to introduce transactions between people with no prior direct expense, or must only adjust weights on existing debt edges (third-party analyses describe Splitwise's algorithm as constrained to the latter — treat this as MEDIUM-confidence, not officially confirmed by Splitwise, but useful as a validated pattern to test against). Always let a user expand "why do I owe this?" into the underlying expenses behind any simplified transaction.

**Warning signs:**
Sum of every person's net balance across the group doesn't equal exactly $0.00 (assert this as a test/runtime invariant); the settle-up screen shows a payment between two people with no shared expenses in the ledger; "I paid everyone the app told me to, but it still shows a balance."

**Phase to address:**
Splitting & settle-up phase for the simplification behavior; the integer-cents money model must be established in the foundation/schema phase, since it touches every table that stores an amount.

---

### Pitfall 5: Multi-currency conversion timing/rounding creates a ledger that "should" balance but doesn't

**What goes wrong:**
A group with expenses in USD, EUR, and GBP settling in USD, where FX conversion happens ad hoc (each expense converted at whatever rate was fetched when it happened to be created or edited), makes the settlement-currency total a function of *when* each expense was entered rather than a stable function of the underlying expenses. Re-simplifying debts later (e.g., after one more expense is added) can shift previously-agreed amounts for reasons no user can see, and per-expense rounding compounds the drift.

**Why it happens:**
FX rates are inherently time-varying, and "just convert at the time we see the expense" is the simplest implementation — but it silently makes the group total path-dependent instead of a pure function of the recorded expenses.

**How to avoid:**
Store each expense's original amount/currency immutably, plus the FX rate actually used and when it was fetched, as part of that expense record — never recompute historical conversions with a fresher rate. Run debt-simplification math only in the group's chosen settlement currency, using each expense's already-locked conversion — never mix currencies in the simplification graph. Make the rate source and staleness policy explicit (e.g., daily vs. live) and let users see which rate + timestamp was used per expense, mirroring standard accounting practice of using the spot rate at the transaction date rather than a floating/recalculated one.

**Warning signs:**
Two users see different "you owe" numbers for an unpaid balance at slightly different times with no new expense added; the sum of converted line items doesn't match the displayed group total; "why did the amount I owe change when nothing happened."

**Phase to address:**
Multi-currency phase (explicitly a later, heavier subsystem per PROJECT.md) — but the immutable "original amount + locked conversion" fields must exist in the expense schema from the foundation phase to avoid a breaking migration later.

---

### Pitfall 6: Corrections and re-mentions get mishandled — duplicate expenses, wrong-expense updates, or dropped corrections

**What goes wrong:**
Conversational correction/repair is a well-studied hard problem for dialogue systems in general: models frequently fail to recognize a new utterance as a repair of a prior claim rather than a new fact, especially when phrased indirectly ("no wait," "my bad, it was actually...") or several messages later. In ChatterBucks specifically: (a) "Actually it was $50 not $40" can create a second $50 expense (double-counting) instead of updating the original, or match the wrong candidate when there are multiple similar recent expenses ("the $40 tacos" vs. "the $40 Uber"); (b) ordinary re-mentions of the same real event by different people ("I got dinner" from the payer, then later "thanks for dinner, it was like $120" from someone else) can be extracted as two separate expenses instead of recognized as the same one.

**Why it happens:**
Extraction is often built as a per-message classifier ("does this message describe an expense?"), which has no built-in concept of reference resolution back to an already-created ledger entry.

**How to avoid:**
Give the model an explicit `update_expense` tool distinct from `create_expense`, plus a short list of candidate recent expenses (id, amount, description) in context, and require it to either pick a specific existing `expense_id` or explicitly flag "possible correction/duplicate, unsure which expense — please confirm" rather than guessing among ambiguous candidates. Log every correction as a diff on the same expense (old value → new value) in the audit trail instead of a silent overwrite, and surface a lightweight in-chat confirmation ("Updated: tacos $40 → $50") so the change is visible and one-tap undoable.

**Warning signs:**
Duplicate expenses with near-identical descriptions and close dollar amounts on the same day; users manually deleting AI-created duplicates; the audit trail showing "created" where the raw chat clearly shows a correction of an existing entry.

**Phase to address:**
Core AI extraction phase — the create-vs-update tool distinction and candidate-matching context are foundational to the extraction schema, not an add-on.

---

### Pitfall 7: Sarcasm, jokes, and hypotheticals get extracted as real expenses

**What goes wrong:**
Group trip chats are full of non-literal money-mentioning statements: "lol I should just charge you guys $1000 for driving," "if we'd gone to the other place it would've been $200 cheaper," "remind me NOT to pay for everyone again 😅." General sarcasm-detection research on LLMs shows meaningful misclassification rates in both directions — sometimes taking non-literal statements at face value (creating fake expenses) and sometimes flagging literal statements as non-literal (missing real ones) — and this is documented to get harder, not easier, in short, punctuation-light, emoji-heavy messages typical of real group texting. Critically, a joke or hypothetical expense will still *cite real text*, since the citation is accurate about where the words came from — citation alone does not catch this failure mode, it just makes the wrong expense look more credible.

**Why it happens:**
Extraction prompts are typically tuned and tested against clean examples ("I paid $120 for dinner, split 4 ways") during development, not against the joking, hypothetical, sarcastic register that dominates real group trip chats.

**How to avoid:**
Explicitly instruct the extraction tool to only record an expense when the message describes a transaction that has already happened — not a hypothetical, joke, suggestion, or future plan — and give it an explicit "not an expense" outcome so it isn't forced through the expense tool on every money-mentioning message. Build a test/eval set from real, messy trip-chat transcripts (not clean synthetic examples) that specifically include sarcasm, jokes, and hypotheticals, and track false-positive expense creation as a first-class eval metric alongside extraction accuracy — this is a case where PROJECT.md's "flags ambiguity" requirement should extend to "flags whether this was a real transaction at all."

**Warning signs:**
Eval set shows expenses created from messages tagged joke/hypothetical in test transcripts; users deleting AI-created expenses that were obviously not real transactions; extraction precision (not just recall) falling as chat tone gets more casual later in a trip.

**Phase to address:**
Core AI extraction phase, with dedicated eval/test-set work before and after initial launch — primarily a prompt/eval problem that should be iterated continuously with real transcripts, not a one-time architecture decision.

---

### Pitfall 8: Real-time sync — AI writes and human edits race on the same expense with no conflict detection

**What goes wrong:**
A human opens an expense to fix the split at the same moment a new chat message triggers the AI to update that same expense (e.g., a correction posted in chat while someone else is mid-edit in the ledger UI). Without a concurrency-conflict mechanism, whichever write lands last in the database silently wins and the other is discarded with no notification — especially damaging when the discarded write is the human's, since that directly contradicts PROJECT.md's "AI never has authority" constraint.

**Why it happens:**
Optimistic UI updates (needed for a responsive, WhatsApp-grade chat feel) are usually implemented as "write, then trust it," with no version check, because it's the fastest path to a working demo and conflicts are rare with 1-2 simultaneous testers.

**How to avoid:**
Give every ledger row a version counter (or use `updated_at` as an optimistic-lock token). Every write — AI or human — must include the version it read, and the database write must fail/reject if the version has since changed, rather than blindly overwriting (the standard "conditional UPDATE ... WHERE version = X" pattern; zero rows affected signals a conflict). On conflict, never auto-resolve: surface both versions to the human ("You edited this to $50, the AI also updated it to $55 from a new message — which is right?") and require an explicit choice. Treat AI writes as lower priority than an in-flight human edit — if a human has an expense open, suppress AI auto-updates to that specific row until the edit session ends.

**Warning signs:**
Bug reports of "I fixed something and it reverted"; any `UPDATE` statement in code review with no `WHERE version = ...` (or equivalent) clause; user edits disappearing seconds after a new chat message arrives.

**Phase to address:**
Ledger/expenses phase, in tandem with the real-time chat infrastructure phase — must exist before both AI and human write paths target the same rows in production.

---

### Pitfall 9: Mobile OSes kill the WebSocket in the background, and naive reconnect logic silently misses events

**What goes wrong:**
iOS (and, less aggressively, other mobile contexts) suspends or terminates WebSocket connections within seconds of an app backgrounding — a long-documented, still-open pain point across the React Native ecosystem. A user who glances away mid-trip and comes back expects the chat and ledger to just be caught up (WhatsApp-grade, per PROJECT.md), but a naive implementation reconnects the socket and resumes *live* streaming without reconciling what happened while disconnected — so messages, receipt uploads, or AI ledger updates that occurred while backgrounded can be silently missed.

**Why it happens:**
Reconnection logic is typically implemented as "reconnect and resume live updates," which works in a foreground demo but doesn't address the gap of events missed while disconnected.

**How to avoid:**
Never treat the WebSocket as the source of truth for state — treat it as a live-update notification layered on top of a pull-based resync. On every reconnect (foreground, network change, app resume), fetch anything newer than the last known server-assigned sequence number/cursor *before* resuming live updates, so gaps close deterministically. Use server-assigned monotonic sequence numbers for both chat messages and ledger events — never rely on client timestamps or wall-clock ordering, since clock skew across clients/servers causes ordering anomalies that confuse users independent of the background/foreground issue.

**Warning signs:**
Users reporting messages or expenses "just appearing" on reopen instead of updating live; a manual test (background the app 60+ seconds, have another user post a receipt, foreground it) failing to show the update without a manual refresh.

**Phase to address:**
Real-time chat infrastructure phase for the resync mechanism; explicitly re-verify during the native (Expo) packaging phase, since background termination is materially more aggressive on native iOS than in a mobile browser tab.

---

### Pitfall 10: Web-first code that silently doesn't translate to native, turning "nearly free" native packaging into a rewrite

**What goes wrong:**
PROJECT.md's stated bet is that Expo/React Native Web lets the phone-dimension web app become native "with near-zero rewrite." Several categories of web-first code don't carry over: (a) camera/file capture — an HTML `<input type="file" capture>` or `getUserMedia()` flow for receipt photos has no native equivalent and must become `expo-image-picker`/`expo-camera`, which use native OS permission prompts and native camera UI instead of a browser file picker; (b) push notifications are architecturally separate systems — `expo-notifications` explicitly does **not** support web notifications, so "new message"/"AI updated the ledger" alerts need an entirely separate web-push/service-worker implementation on web that native doesn't use, and vice versa; (c) gesture/animation libraries like `react-native-gesture-handler` have documented reduced functionality on web (e.g., the native gesture can't block `ScrollView` scrolling on web); (d) any raw DOM element (`<div>`, `<p>`, plain CSS) used as a shortcut renders on web but not at all on native.

**Why it happens:**
It's easier to reach for the fastest web-native primitive when a cross-platform one would take marginally longer, and nothing fails until someone actually builds and runs the native target.

**How to avoid:**
Use cross-platform Expo modules (`expo-image-picker`, `expo-camera`, `expo-notifications` for native + a deliberate separate web-push plan) from the first receipt-upload and notification features, even though the web-only path is marginally faster initially. Add a lint/code-review check that flags raw DOM elements, `window.`/`document.` references, or web-only APIs outside `.web.tsx`-suffixed platform-specific files. Get a bare Expo dev-client build running on a real device early (by the end of the core-chat phase, not deferred to a dedicated "native phase") so platform gaps surface while they're still cheap to fix.

**Warning signs:**
Any `<input>`, `<div>`, `document.querySelector`, or CSS-in-JS gradient/shadow outside a `.web.tsx` file; `expo-notifications` calls with no corresponding web-push implementation; no native dev-client build attempted until late in the project.

**Phase to address:**
Verified continuously starting in the core chat/UI phase, not deferred entirely to a native phase — PROJECT.md's "nearly free" native bet only holds if divergence is caught early.

---

### Pitfall 11: Receipt/vision extraction cost and reliability compound with careless architecture

**What goes wrong:**
Two related problems. **Cost:** Claude bills images by visual tokens roughly proportional to pixel area; a full-resolution phone photo (often 3000×4000px+) sent unresized costs meaningfully more than necessary, and if the same receipt is re-sent on every subsequent turn (see Pitfall 1) rather than processed once, it's paid for repeatedly. Prompt caching can offset this, but current-generation models require **4,096 tokens minimum per cache checkpoint** — a single receipt image alone is often below that, so caching can silently no-op (`cache_read_input_tokens: 0`, no error) unless bundled with enough surrounding content. **Reliability:** real-world receipts are frequently crumpled, unevenly faded (thermal paper degrades non-uniformly), photographed at an angle with shadows or glare, contain handwritten tips, or represent split-tender/foreign-currency purchases — all documented failure modes that push line-item extraction accuracy well below the ~90%+ benchmarks reported on clean scanned documents.

**Why it happens:**
Development and demos use a handful of clean, well-lit test receipts; both cost and accuracy degrade under real trip conditions (bar tabs, rideshare app screenshots, blurry photos taken while walking) not represented in early testing.

**How to avoid:**
Resize/compress receipt images client-side before upload — Anthropic effectively resizes internally anyway, so pre-resizing the longest edge to roughly 1568px avoids wasted upload bandwidth and cost without losing model-visible fidelity. Never re-send a processed receipt image in a later API call: extract structured line items once, persist them, and reference the stored structured data (plus a link to the original image for human review) afterward. Explicitly test against a deliberately messy receipt set (crumpled, thermal-faded, angled/glare, handwritten tip, foreign currency, multiple receipts in one photo) before launch, and always show the human the original photo next to the extracted line items so a bad extraction is easy to catch.

**Warning signs:**
Per-receipt API cost noticeably above the token-cost formula's prediction (missing client-side resize); `cache_read_input_tokens: 0` on requests expected to hit cache; extraction accuracy dropping sharply on real user receipts vs. internal test receipts; no UI path to see the original photo next to the AI's extracted items.

**Phase to address:**
Receipt/vision extraction phase for the pipeline; the client-side resize step belongs in the core chat/image-sharing phase, since images are shared in chat before any AI processing exists.

---

### Pitfall 12: Non-users "added by name" get financial records they never consented to and can't see or correct

**What goes wrong:**
PROJECT.md explicitly allows "adding people by name who may not have accounts yet." This mirrors the well-documented "shadow profile" pattern (e.g., contact-upload features at large platforms) where a service holds data about a person who never signed up, never agreed to terms, and has no way to see, correct, or delete it — except here the data is materially more sensitive: specific dollar amounts owed, tied to a name, because someone else typed it into a group chat. If that person later joins with a real account, merging their pre-existing "ghost" record requires careful identity matching — get it wrong and you either merge a stranger's debts into the wrong account or fail to merge and leave a duplicated/orphaned ghost record.

**Why it happens:**
"Add by name" is the fastest onboarding UX (no friction waiting for an invite acceptance before a trip chat can start), so it's easy to ship without also building the named person's visibility/correction/deletion rights alongside it.

**How to avoid:**
Model a "named but not yet joined" person as a real, first-class (if minimal) identity record with its own audit trail from day one — not a free-text string on expenses — so the later "claim this identity" merge is tractable instead of a data-migration problem. When the named person joins, show them (and let them dispute/correct) every expense already attributed to them before those balances become official, rather than silently inheriting unconfirmed debts. Minimize what's collected about a non-user (name + which expenses reference them; no contact-matching against phone/email beyond what's needed to deliver the invite). Provide a documented deletion/correction path reachable by any group admin, since the named person can't log in to request it themselves.

**Warning signs:**
No data-model distinction between "real user" and "name typed into an invite field"; no defined flow for what happens to a ghost record's history when the real person signs up; no privacy review conducted before allowing dollar amounts to be attached to a name with no consent from that name.

**Phase to address:**
Accounts/groups/onboarding phase (explicitly in PROJECT.md's v1 scope) — the identity model must support this distinction before any expense data references non-users.

---

### Pitfall 13: Trust erodes through an accumulation of small, unflagged AI mistakes, not one dramatic failure

**What goes wrong:**
Human-in-the-loop research consistently shows trust fails gradually: users start double-checking everything after enough small silent misses, at which point the AI's core value (not having to manually reconcile the ledger) is gone. Two opposing failure modes compound this: **automation bias** (once a user has seen the AI be right repeatedly, they stop verifying and rubber-stamp its output, so the eventual wrong entry does real financial damage before anyone catches it), and **alert fatigue** (if the AI over-flags routine, unambiguous expenses "just to be safe," users learn to ignore all flags, including the ones that matter).

**Why it happens:**
Both failure modes stem from not deliberately calibrating how often and how visibly the AI asks for confirmation — under-flagging trains blind trust, over-flagging trains flag-blindness, and it's easy to land on either extreme without tuning against real usage data.

**How to avoid:**
Calibrate flagging thresholds empirically against a real-transcript eval set, not gut feel, and revisit post-launch using actual override/correction rates as a feedback signal — if a category of AI expense is corrected often but rarely flagged, the threshold is miscalibrated. Make every AI action reversible in one tap directly from the chat message or ledger (not buried in settings) so the cost of occasional error stays low even as trust builds. Never make high-confidence entries look unquestionable — they should stay citation-backed and editable so the habit of "I could check this" is always available even if users stop routinely exercising it. Reserve explicit confirmation checkpoints for the highest-stakes cases (large or ambiguous amounts) while letting well-grounded, low-stakes entries (an exact amount matching a clearly itemized receipt) proceed without friction.

**Warning signs:**
Override/edit rate on AI-created expenses trending up rather than down over time; feedback like "I don't trust the number anymore, I check everything"; flag-dismiss time trending toward near-zero (a proxy for flags being ignored rather than read).

**Phase to address:**
Ongoing across the AI extraction and grounding phases, with explicit revisit after initial launch using real override-rate data — a metric to monitor, not a one-time design decision.

---

### Pitfall 14: Presence/typing indicators and the AI's "thinking" state, built naively, become a cost and UX liability

**What goes wrong:**
"WhatsApp-grade" presence and typing (an explicit PROJECT.md requirement) are commonly implemented by broadcasting on every keystroke and connection-state change — fine at small scale, but a real bottleneck as groups grow (managed realtime tiers commonly cap free/low concurrent-connection counts in the low hundreds before requiring an upgrade or self-hosting), and presence state is well-known to "go stale" (stuck "online"/"typing" after an abrupt disconnect) without an explicit heartbeat/timeout. Separately, an AI participant that shows "typing…" while processing (a nice touch for the "just another dude" framing) needs its own timeout/cleanup: AI latency — especially with a receipt image in the request — can run several seconds, long enough for a naive indicator to either linger well past the actual response or, worse, never appear at all, making the app look unresponsive during vision processing.

**Why it happens:**
Presence/typing feels like a small feature and gets the simplest possible broadcast-everything implementation, revisited only after real usage reveals staleness or scale problems.

**How to avoid:**
Debounce typing broadcasts (send "started typing" once, suppress further events for a few seconds, and clear client-side on a timeout if no update arrives). Design and test the "AI is thinking" state as its own presence state with a realistic multi-second timeout distinct from a human's typing indicator, so users get accurate feedback during genuinely slower vision calls instead of a dead-looking UI. Separate high-frequency ephemeral events (typing, presence) from durable events (messages, ledger updates) at the architecture level so a burst of typing events can never delay delivery of an actual ledger update, and choose the realtime provider/tier with the group's real expected concurrency in mind (a 6-10 person active trip group is normal usage, not an edge case).

**Warning signs:**
Group members shown "online"/"typing" long after closing the app; no visible feedback in chat while a receipt photo is being processed (users re-sending or assuming the app is broken); connection counts approaching the realtime provider's documented concurrency ceiling during ordinary trip usage.

**Phase to address:**
Real-time chat infrastructure phase for the general mechanism; explicitly extend and test for the AI's "thinking" state during the AI extraction phase once real vision latency is measurable.

---

## Technical Debt Patterns

Shortcuts that seem reasonable but create long-term problems.

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|-----------------|------------------|
| Storing money as float/`Number` instead of integer minor units | Faster to prototype, matches naive mental model | Rounding drift, splits that don't sum to the total, a painful migration once real balances and tests depend on already-wrong values | Never — the correct pattern costs about the same to build on day one |
| Full chat-history reprocessing instead of cursor-based incremental extraction | Simplest architecture: one call = one ledger sync | Quadratic cost growth, non-deterministic drift on old (possibly human-verified) expenses | Only for a throwaway spike with a hard-coded short transcript; never past the first real trip |
| Self-reported "which message this came from" in the model's free text instead of programmatically tracked source | Faster than wiring true citations/message-document mapping | Unverified/occasionally-hallucinated citations, defeating the "grounding reduces hallucination" goal in PROJECT.md | Only as a placeholder clearly marked "unverified" in the UI; must be replaced before shipping the citation button as a trust feature |
| Last-write-wins on ledger edits (no version/optimistic lock) | Simpler write path, faster to ship editing | Silent loss of human edits when AI and human writes race — directly violates "AI never has authority" | Never, once both AI writes and human edits exist in the same environment (i.e., not acceptable even in MVP once both write paths are live) |
| Ad hoc FX rate fetched per-expense with no logging of the rate/timestamp used | Fast to implement, "just call a currency API" | Debt-simplification math becomes irreproducible/unexplainable later; balances appear to shift for no visible reason | Acceptable only while multi-currency is entirely out of scope; mandatory once a second currency exists |

## Integration Gotchas

Common mistakes when connecting to external services.

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|-------------------|
| Anthropic Citations API | Enabling citations + strict structured outputs (`output_config.format`) together (400 error); assuming receipt images are citable | Use tool-calling (not strict structured outputs) alongside document-block citations for text; build a separate, programmatic (non-AI) message-reference mechanism for image-derived expenses |
| Anthropic prompt caching | Assuming a single receipt image or short message caches automatically | Confirm content crosses the model's minimum cacheable-token threshold (4,096 tokens on current-generation models); verify `cache_read_input_tokens` isn't silently `0` |
| Realtime provider (Supabase Realtime / Pusher / Ably-style) | Using database change-feed subscriptions for high-frequency ephemeral events like typing/presence | Use a lightweight broadcast/presence channel for ephemeral events; reserve durable change-feed subscriptions for actual message/ledger persistence; know the provider's concurrent-connection ceiling before real group usage |
| Expo push notifications | Assuming `expo-notifications` covers web the same as native | `expo-notifications` explicitly does not support web notifications — build a separate web-push (service worker) implementation for the web-first launch |
| Currency/FX rate API | Fetching a "live" rate per request with no persistence of which rate was actually used | Persist the rate + timestamp on the expense record at conversion time; treat it as an immutable accounting spot-rate, never recomputed after the fact |

## Performance Traps

Patterns that work at small scale but fail as usage grows.

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|-----------------|
| Full chat history sent as LLM context on every turn | Rising latency and cost per message as a trip chat grows | Cursor-based incremental processing; prompt caching for any necessarily-resent stable prefix | Noticeable by roughly 100-200 messages into one trip's chat — a normal multi-day group trip easily exceeds this |
| Broadcasting typing/presence on every keystroke/state change | Realtime provider connection/message-rate limits hit during ordinary multi-person usage | Debounce typing events (send once, suppress for a few seconds) | A 6-10 person active group chat (ordinary trip size) with no debounce |
| Re-sending full-resolution receipt photos on every related AI call | Vision token costs far above the theoretical per-image cost; slow uploads on mobile data | Client-side resize before upload (~1568px long edge) once; store extracted structured data; never re-send the raw image for reprocessing | Immediately on any trip with more than a couple of receipts, worse if combined with Pitfall 1 |
| Debt simplification recomputed via full max-flow replay of *all* historical expenses on every new expense | Settle-up screen latency grows with total historical expense count, not just current unsettled balances | Recompute only from current net balances (O(people)), not by replaying full expense history through the flow algorithm each time | Long-running groups with large expense histories (e.g., a semester-long roommate group using a "trip" tool) |

## Security Mistakes

Domain-specific security issues beyond general web security.

| Mistake | Risk | Prevention |
|---------|------|------------|
| Treating receipt photos and chat messages as low-sensitivity "app content" | Receipts and chat text routinely contain partial card numbers, addresses, and other people's financial situations — a breach here is a financial-privacy incident, not a UX bug | Apply the same access-control rigor to chat/receipt storage as to the ledger itself; never make receipt images reachable via guessable/unauthenticated URLs |
| No correction/removal path for non-users added by name | A name + dollar amounts owed is real personal data about someone who never consented; basic fairness (and GDPR/CCPA-style expectations) extends to them even without an account | Build and document a correction/removal path for ghost/non-user records, reachable by any group admin, before "add by name" ships broadly |
| Forwarding full conversation history (including unrelated private asides) to the LLM by default | Group chat often contains sensitive tangents unrelated to expenses; sending all of it to a third-party model API expands what's "in scope" for a breach or legal request well beyond financial data | Scope what's sent to the model as tightly as reasonable for extraction; be explicit in the privacy policy about what's sent to Claude and Anthropic's applicable data-retention terms (e.g., Zero Data Retention eligibility noted in Anthropic's citations documentation) |
| Long-lived or unauthenticated group invite links / unverified "add by name" claim flow | Ledger data (who owes whom, how much) becomes exposed to anyone who can join via a leaked link or an impersonated name-claim | Require explicit verification before a claimed identity gains access to historical balances; avoid long-lived unauthenticated invite links for a financial-data product |

## UX Pitfalls

Common user experience mistakes in this domain.

| Pitfall | User Impact | Better Approach |
|---------|-------------|-------------------|
| AI edits look identical to human edits in the ledger | Users can't tell what to double-check and can't build calibrated trust | Visually and structurally distinguish AI-originated vs. human-originated entries/edits, always with actor + timestamp in the audit trail |
| Undo not immediately reachable from where a mistake is seen | Users abandon a wrong AI expense instead of fixing it, leaving the ledger wrong | Put edit/undo directly on the expense card and inline in chat (e.g., "not right? tap to fix" next to the AI's message), not three taps deep in settings |
| Citation button doesn't visually distinguish "verified quote" from "AI's best guess at source" | Users extend full trust to unverified reasoning because it looks identical to a real citation | Different visual treatment for text-grounded (real citation) vs. image-attached (tracked but not span-verified) vs. AI-inferred-with-no-source expenses |
| Settle-up suggests a payment to someone the user doesn't remember owing | Feels arbitrary/untrustworthy even when mathematically correct | Always let users expand "why do I owe this" into the underlying expenses; consider constraining simplification to not invent novel pairings (Pitfall 4) |
| Flagging too much or too little ambiguity | Alert fatigue (over-flagging) or false confidence (under-flagging) — see Pitfall 13 | Calibrate against real override-rate data post-launch, not a threshold picked once and left alone |

## "Looks Done But Isn't" Checklist

Things that appear complete but are missing critical pieces.

- [ ] **AI expense extraction:** Often missing explicit correction handling — verify a real multi-message correction ("actually it was $50 not $40, my bad") updates the existing expense rather than duplicating it
- [ ] **Citations:** Often missing the receipt-photo case entirely — verify the citation affordance on an image-derived expense does something meaningful, not just on text-derived ones
- [ ] **Split math:** Often missing an exact-sum guarantee — verify with a non-evenly-divisible total (e.g., $100 split 3 ways) that shares sum to exactly $100.00, not $99.99 or $100.01
- [ ] **Settle-up/debt simplification:** Often missing a zero-sum invariant check — verify every person's net balance across the group sums to exactly zero after any change
- [ ] **Multi-currency:** Often missing rate/timestamp persistence — verify each cross-currency expense stores the exact rate and moment used, not just the converted amount
- [ ] **Audit trail:** Often missing "who" for AI-originated changes — verify every ledger change record distinguishes an AI actor from a human actor and references the triggering chat message
- [ ] **Real-time reconnect:** Often missing gap-fill on reconnect — verify backgrounding the app, having another user post a message/receipt, then foregrounding it shows the update without a manual pull-to-refresh
- [ ] **Web→native parity:** Often missing until the native build is actually attempted — verify camera/image-picker, push notifications, and any gesture-heavy UI on a real native dev-client build early, not only during a dedicated "native phase"
- [ ] **Non-user ("added by name") records:** Often missing a claim/merge flow — verify what happens end-to-end when a named-but-not-joined person signs up and should inherit their existing expense history

## Recovery Strategies

When pitfalls occur despite prevention, how to recover.

| Pitfall | Recovery Cost | Recovery Steps |
|---------|----------------|------------------|
| Money stored as float instead of integer cents | HIGH | Migrate to integer-cent amounts derived from stored floats (accepting that some historical rounding error may be unrecoverable exactly), switch all arithmetic to integer/BigInt, retroactively add zero-sum and exact-split-sum invariant checks before trusting historical data |
| Full-history reprocessing architecture already shipped | HIGH | Introduce a processed-message cursor; freeze all pre-cutover AI expenses as immutable "legacy" and route only new messages through the incremental path — do not "fix" old expenses via another full reprocess, which repeats the same non-determinism problem |
| Citations wired only for text, image citations assumed "coming later" | MEDIUM | Build the programmatic (non-AI) message-reference tracking for image-derived expenses as a parallel, explicitly-different UI affordance — this never depended on Anthropic shipping image citations |
| Debt simplification introduces confusing novel pairings | LOW–MEDIUM | Add a "why do I owe this" expansion UI without necessarily changing the algorithm immediately; if needed, constrain the algorithm to existing debt edges only as a follow-up (an algorithm change, not a data migration) |
| Last-write-wins already shipped and caused a lost human edit | MEDIUM | Add version/optimistic-lock columns going forward; for the specific incident, restore from the audit trail — this is precisely why PROJECT.md's audit-trail requirement is non-negotiable, it's the safety net for every other recovery path here |

## Pitfall-to-Phase Mapping

How roadmap phases should address these pitfalls.

| Pitfall | Prevention Phase | Verification |
|---------|-------------------|----------------|
| 1. Full reprocessing → cost blowup + drift | Foundation / core AI extraction phase | Re-running a fixed test transcript twice produces identical expense output; per-message API cost stays flat (not growing) as trip length increases |
| 2. Citations can't ground images / conflict with structured output | Core AI extraction phase (schema) + Grounding & citations phase (UI) | Citation button works and jumps to the correct message for a text-derived expense; an image-derived expense has a clearly-labeled (non-native) source reference instead of a broken or fake citation |
| 3. Confidently-wrong amounts/participants | Core AI extraction + grounding phase | Ambiguous test transcripts (missing amount, unclear participant list) produce flagged/unresolved fields, not invented values |
| 4. Split rounding + debt-simplification novel pairings | Foundation phase (money model) + Splitting & settle-up phase (algorithm) | Automated test asserts splits always sum to the exact total and group net balances always sum to zero; manual review of whether simplification ever proposes payments between people with no shared expense |
| 5. Multi-currency conversion timing | Foundation phase (schema) + Multi-currency phase (logic) | Re-fetching a settled group's balances a day later (with no new expenses) produces identical numbers; each cross-currency expense shows a persisted rate + timestamp |
| 6. Corrections/duplicates mishandled | Core AI extraction phase | Scripted correction message ("actually it was $50 not $40") updates the existing expense in the audit trail, not a new one |
| 7. Sarcasm/hypotheticals extracted as real | Core AI extraction phase (eval-driven) | Eval set of joke/hypothetical messages produces zero false-positive expenses |
| 8. AI/human write conflicts | Ledger phase + real-time chat infrastructure phase | Concurrent-edit test (human editing while a triggering chat message arrives) surfaces a conflict prompt instead of silently dropping one write |
| 9. Background WebSocket termination | Real-time chat infrastructure phase; re-verify in native packaging phase | Background 60+ seconds, have another user post an update, foreground — update appears without manual refresh |
| 10. Web-only code that breaks native | Continuous from core chat/UI phase; hard gate before native packaging phase | Bare native dev-client build runs core flows (chat, image upload, notifications) with no missing-module errors |
| 11. Receipt vision cost/reliability | Core chat/image phase (resize) + Receipt/vision extraction phase (pipeline + eval) | Uploaded image sizes are capped/resized client-side; extraction eval set includes crumpled/faded/angled/handwritten receipts with tracked accuracy |
| 12. Non-user "added by name" privacy | Accounts/groups/onboarding phase | Data model has a distinct non-user identity type with an audit trail and a documented removal/correction path |
| 13. Gradual trust erosion | Ongoing, monitored post-launch | Override/correction-rate dashboard reviewed on a recurring cadence, not just at initial launch |
| 14. Presence/typing/AI-thinking-state liabilities | Real-time chat infrastructure phase; extend in AI extraction phase | Typing indicators clear after a bounded timeout; "AI is thinking" indicator appears and clears correctly around real (multi-second) vision-call latency |

## Sources

**Anthropic official documentation (HIGH confidence, fetched directly):**
- [Citations - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/citations) — citation granularity, document types, image-citation exclusion, structured-outputs incompatibility, token cost, caching behavior
- [Reduce hallucinations - Claude Platform Docs](https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations) — official mitigation techniques (allow "I don't know," direct-quote grounding, citation verification)
- [Introducing Citations on the Anthropic API | Claude](https://claude.com/blog/introducing-citations-api)
- [Vision - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/vision) — image token cost formula
- [Prompt caching - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) — minimum cacheable tokens per model tier
- Anthropic `claude-code` GitHub issues on image size/dimension limits (8MB / 8000px, resize guidance) — corroborated across multiple independent issue reports

**Money/settlement correctness:**
- [Algorithm Behind Splitwise's Debt Simplification Feature | Medium](https://medium.com/@mithunmk93/algorithm-behind-splitwises-debt-simplification-feature-8ac485e97688) — MEDIUM confidence (third-party analysis, not Splitwise's own engineering docs); "no new edges" constraint
- [Debt simplification - Terbium](https://terbium.io/2020/09/debt-simplification/) — min-cost-flow framing, NP-completeness
- [Why You Should Never Use Floating Point for Money](https://sergiolema.dev/2026/06/01/why-you-should-never-use-floating-point-for-money/)
- [How to Handle Monetary Values in JavaScript | frontstuff](https://frontstuff.io/how-to-handle-monetary-values-in-javascript)
- [Store and retrieve precise monetary values in JavaScript with Dinero.js - LogRocket](https://blog.logrocket.com/store-retrieve-precise-monetary-values-javascript-dinero-js/)
- [Largest remainder method - Wikipedia](https://en.wikipedia.org/wiki/Largest_remainder_method)
- Deloitte DART / PwC viewpoint — foreign-currency spot-rate accounting conventions (ASC 830 framing)

**LLM extraction reliability & non-determinism:**
- [Non-Determinism of "Deterministic" LLM Settings (arXiv 2408.04667)](https://arxiv.org/html/2408.04667v5) — temperature-0 non-reproducibility
- [Why Temperature=0 Doesn't Guarantee Determinism in LLMs](https://mbrenndoerfer.com/writing/why-llms-are-not-deterministic)
- [SarcasmBench: Towards Evaluating LLMs on Sarcasm Understanding (arXiv 2408.11319)](https://arxiv.org/html/2408.11319v1)
- [An analysis of dialogue repair in virtual assistants - PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC11586770/)
- Veryfi — "Understanding LLM AI Hallucinations in Data Extraction Models" (probabilistic OCR output across runs)

**Real-time sync / Expo / React Native Web:**
- [Realtime | Supabase Docs](https://supabase.com/docs/guides/realtime) and [Realtime - Presence | Supabase Features](https://supabase.com/features/realtime-presence) — MEDIUM confidence for specific tier/connection-count numbers (vendor blog-sourced, subject to change)
- [Designing chat architecture for reliable message ordering at scale - Ably](https://ably.com/blog/chat-architecture-reliable-message-ordering)
- `facebook/react-native` GitHub issues #26731, #11795 — WebSocket termination in background on iOS
- [Handle platform differences - Expo Documentation](https://docs.expo.dev/tutorial/platform-differences/)
- [Using push notifications - Expo Documentation](https://docs.expo.dev/guides/using-push-notifications-services/) — web notifications not supported by `expo-notifications`
- [Native gesture | React Native Gesture Handler](https://docs.swmansion.com/react-native-gesture-handler/docs/gestures/use-native-gesture/) — web scroll-blocking limitation

**Trust / privacy:**
- [What is Human-in-the-Loop in Agentic AI](https://blog.anyreach.ai/what-is-human-in-the-loop-in-agentic-ai-building-trust-through-reliable-fallback/) and related human-in-the-loop sources — automation bias, trust erosion patterns
- [Shadow profile - Wikipedia](https://en.wikipedia.org/wiki/Shadow_profile) and [Issue Brief: Shadow Profiling and User Control](https://digitalwatchdog.org/wp-content/uploads/2021/05/IDAC-Shadow-Profiling-Report-FINAL.pdf) — non-user data collection precedent

---
*Pitfalls research for: chat-driven, LLM-mediated group expense splitting (ChatterBucks)*
*Researched: 2026-07-13*
