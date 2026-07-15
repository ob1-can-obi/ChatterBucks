# Requirements: ChatterBucks

**Defined:** 2026-07-13
**Core Value:** Turn a messy group conversation (text + receipt photos) into a correct, verifiable, editable ledger of who owes whom — automatically, with every AI-derived expense traceable back to the exact chat message it came from.

## v1 Requirements

Requirements for the initial release. Each maps to a roadmap phase.

### Authentication & Accounts

- [x] **AUTH-01**: User can sign up with email and password
- [x] **AUTH-02**: User can sign in and stay signed in across sessions and page refreshes
- [x] **AUTH-03**: User can reset a forgotten password via email link
- [x] **AUTH-04**: User can sign in with Google (OAuth)
- [x] **AUTH-05**: User has a profile with a display name (and optional avatar)

### Groups & Membership

- [x] **GRP-01**: User can create a trip/group with a name and a chosen settle-up currency
- [x] **GRP-02**: User can invite others to a group via a shareable invite link
- [x] **GRP-03**: User can add a person to a group by name who does not yet have an account (placeholder member)
- [x] **GRP-04**: A placeholder member can later be claimed/linked to a real account without losing their expense history
- [x] **GRP-05**: User can view a group's members
- [x] **GRP-06**: User can see a list of all groups they belong to

### Chat

- [x] **CHAT-01**: Group members can send and receive text messages in real time
- [x] **CHAT-02**: User can share images (receipt/bill photos) in the chat
- [x] **CHAT-03**: User can share links in the chat
- [x] **CHAT-04**: Every chat message has a stable, permanent identifier (addressable so expenses can cite it)
- [ ] **CHAT-05**: Chat shows presence (which members are currently online)
- [ ] **CHAT-06**: Chat shows typing indicators
- [ ] **CHAT-07**: An "AI is working" indicator appears in chat while the AI participant is processing

### Expenses & Ledger

- [ ] **LEDG-01**: User can manually add an expense (amount, currency, payer(s), participants, description)
- [ ] **LEDG-02**: User can edit an existing expense
- [ ] **LEDG-03**: User can delete an expense
- [ ] **LEDG-04**: User can split an expense equally among selected members
- [ ] **LEDG-05**: User can split an expense by exact amounts
- [ ] **LEDG-06**: User can split an expense by shares (e.g. nights stayed)
- [ ] **LEDG-07**: User can split an expense by percentages
- [ ] **LEDG-08**: User can exclude specific members from a given expense
- [ ] **LEDG-09**: An expense can have multiple payers
- [ ] **LEDG-10**: User can view a ledger showing who owes whom, minimized to the fewest settle-up transactions (debt simplification)
- [ ] **LEDG-11**: Split amounts always sum exactly to the expense total (no lost or created cents)
- [ ] **LEDG-12**: User can record a settle-up (mark a debt as paid) — no in-app payment processing
- [ ] **LEDG-13**: Every expense keeps a full change history (who changed what, and when)
- [ ] **LEDG-14**: Each group has linked Chat, Expenses, and Ledger views

### AI Participant

- [ ] **AI-01**: The AI reads new chat messages and proposes expenses to the ledger like a group member, without being explicitly invoked
- [ ] **AI-02**: The AI updates an existing expense when the chat corrects it (e.g. "actually it was $50 not $40") instead of creating a duplicate
- [ ] **AI-03**: Every AI-derived expense links to the exact source chat message(s) it came from ("jump to source message"), verified server-side
- [ ] **AI-04**: The AI reads receipt/bill photos shared in chat and attaches them to the corresponding expense
- [ ] **AI-05**: The AI flags ambiguity it isn't sure about and can post a clarifying message into the chat for humans to resolve
- [ ] **AI-06**: Any AI-created or AI-edited expense is clearly marked as AI-proposed and is fully human-overridable (edit/delete/confirm) — the AI never finalizes unilaterally
- [ ] **AI-07**: The AI does not create expenses from jokes or hypotheticals (e.g. "lol I'll charge you $1000")
- [ ] **AI-08**: Concurrent AI and human edits to the same expense do not silently overwrite each other (conflict is detected and surfaced)

### Multi-Currency

- [ ] **FX-01**: User can log an expense in a currency different from the group's settle-up currency
- [ ] **FX-02**: The ledger displays all balances in the group's chosen settle-up currency
- [ ] **FX-03**: Foreign-currency expenses are converted using an FX rate snapshotted at record time (balances don't shift later when rates change)

## v2 Requirements

Deferred to a future release. Tracked but not in the current roadmap.

### Payments (settle-up links)

- **PAY-01**: Prefilled Venmo deep link to launch a settle-up payment (recipient + amount + note)
- **PAY-02**: Prefilled PayPal.me deep link to launch a settle-up payment
- **PAY-03**: Prefilled Cash App deep link to launch a settle-up payment

### Native app

- **NAT-01**: Native iOS build (from the shared Expo/React Native Web codebase)
- **NAT-02**: Native Android build
- **NAT-03**: Sign in with Apple (required by App Store when a native iOS app ships)
- **NAT-04**: Push notifications

### Enhancements

- **ENH-01**: Expense categories/tagging
- **ENH-02**: Search and filter expenses
- **ENH-03**: Export ledger to CSV/PDF
- **ENH-04**: Recurring expenses
- **ENH-05**: Payment reminders/notifications

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
|---------|--------|
| In-app payment processing (Stripe / real money movement) | Money-transmission/regulatory burden; not needed to prove core value — v1 records settle-ups, doesn't move money |
| Apple Pay / Apple Cash / Zelle one-click links | No public API exists to generate P2P payment links for these; realistic path is Venmo/PayPal/Cash App deep links (deferred to v2 PAY-*) |
| Cross-group debt netting (friend balances across groups) | Splitwise built and then removed this — it confused users; ChatterBucks keeps ledgers strictly per-group |
| Full offline-first support | High complexity; v1 is realtime-first |
| Personal budgeting / spending analytics dashboards | Outside the core "split shared expenses" value |
| Exposing the expense engine as a reusable MCP server | Optional future architecture; the core chat→ledger flow uses direct tool-use, not MCP |

## Traceability

Which phases cover which requirements. Populated during roadmap creation (`/gsd-new-project` → roadmapper).

| Requirement | Phase | Status |
|-------------|-------|--------|
| AUTH-01 | Phase 1 | Complete |
| AUTH-02 | Phase 1 | Complete |
| AUTH-03 | Phase 1 | Complete |
| AUTH-04 | Phase 1 | Complete |
| AUTH-05 | Phase 1 | Complete |
| GRP-01 | Phase 1 | Complete |
| GRP-02 | Phase 1 | Complete |
| GRP-03 | Phase 1 | Complete |
| GRP-04 | Phase 1 | Complete |
| GRP-05 | Phase 1 | Complete |
| GRP-06 | Phase 1 | Complete |
| CHAT-01 | Phase 2 | Complete |
| CHAT-02 | Phase 2 | Complete |
| CHAT-03 | Phase 2 | Complete |
| CHAT-04 | Phase 2 | Complete |
| CHAT-05 | Phase 7 | Pending |
| CHAT-06 | Phase 7 | Pending |
| CHAT-07 | Phase 7 | Pending |
| LEDG-01 | Phase 3 | Pending |
| LEDG-02 | Phase 3 | Pending |
| LEDG-03 | Phase 3 | Pending |
| LEDG-04 | Phase 3 | Pending |
| LEDG-05 | Phase 3 | Pending |
| LEDG-06 | Phase 8 | Pending |
| LEDG-07 | Phase 8 | Pending |
| LEDG-08 | Phase 8 | Pending |
| LEDG-09 | Phase 3 | Pending |
| LEDG-10 | Phase 3 | Pending |
| LEDG-11 | Phase 3 | Pending |
| LEDG-12 | Phase 3 | Pending |
| LEDG-13 | Phase 3 | Pending |
| LEDG-14 | Phase 3 | Pending |
| AI-01 | Phase 4 | Pending |
| AI-02 | Phase 4 | Pending |
| AI-03 | Phase 4 | Pending |
| AI-04 | Phase 5 | Pending |
| AI-05 | Phase 6 | Pending |
| AI-06 | Phase 6 | Pending |
| AI-07 | Phase 6 | Pending |
| AI-08 | Phase 6 | Pending |
| FX-01 | Phase 8 | Pending |
| FX-02 | Phase 8 | Pending |
| FX-03 | Phase 8 | Pending |

**Coverage:**
- v1 requirements: 43 total
- Mapped to phases: 43/43
- Unmapped: 0

---
*Requirements defined: 2026-07-13*
*Last updated: 2026-07-13 after roadmap creation (8 phases, 100% coverage)*
