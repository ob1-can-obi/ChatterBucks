---
phase: 1
slug: foundation-auth-groups-onboarding
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-07-14
---

# Phase 1 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | jest 29.x + React Native Testing Library (unit/component); Maestro (E2E); custom pgTAP or RLS test harness for Postgres policies |
| **Config file** | `jest.config.js` (Wave 0 installs); `.maestro/` directory (Wave 0 installs); Supabase local test project |
| **Quick run command** | `pnpm test` (unit) |
| **Full suite command** | `pnpm test && pnpm test:rls && maestro test .maestro/` |
| **Estimated runtime** | ~90 seconds (unit ~15s; RLS ~30s; Maestro ~45s per flow) |

---

## Sampling Rate

- **After every task commit:** Run `pnpm test` (unit) — must exit 0
- **After every plan wave:** Run `pnpm test:rls` for schema/RLS changes; Maestro for UI flows
- **Before `/gsd-verify-work`:** Full suite must be green (unit + RLS + Maestro)
- **Max feedback latency:** 15 seconds for unit; 60 seconds for RLS+E2E after wave

---

## Per-Task Verification Map

> Populated by planner — one row per task with `<automated>` block. Sourced from RESEARCH.md `## Validation Architecture` (34 entries mapped to AUTH-01..05, GRP-01..06).

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 01-01-01 | 01 | 0 | — | — | Framework bootstrap | infra | `pnpm test -- --listTests` (exits 0) | ❌ W0 | ⬜ pending |
| _...planner fills the rest during plan-phase..._ | | | | | | | | | |

---

## Wave 0 Requirements

- [ ] `jest.config.js` + `jest.setup.ts` — RN preset, testing-library setup
- [ ] `package.json` — add `test`, `test:rls`, `test:watch` scripts
- [ ] `.maestro/config.yaml` + `.maestro/flows/` directory scaffold
- [ ] `supabase/tests/` directory + `pnpm test:rls` harness (spawn local Postgres, apply migrations, run policy assertions)
- [ ] `tests/rls/schema-invariants.test.ts` — asserts `pg_class.relrowsecurity = true` for every public table (Wave 0 regression guard per RESEARCH.md pitfall #1)
- [ ] `tests/auth/session-persistence.test.ts` — validates conditional storage adapter pattern (Pattern 2, A6 in RESEARCH.md assumptions log — MUST pass before Wave 1 auth implementation proceeds)
- [ ] `tests/schema/money-columns.test.ts` — asserts all money columns are `bigint` or `numeric(12,0)`, never `float`/`double` (Phase 1 obligation for money-safety)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Google OAuth end-to-end flow | AUTH-02 | Requires real Google account; consent screen not automatable | Sign up with Google in a fresh browser session; verify `public.users` row is created with `full_name` from Google profile |
| Password reset email delivery | AUTH-03 | Real email inbox required (Supabase test mode only stubs the send) | Trigger reset; open link in incognito; verify auto-signin on submit |
| Universal-link routing on web (A7) | AUTH-03, GRP-04 | Requires deployed staging URL; localhost cannot register universal links | After first deploy: click `/reset-password?token=...` from real email — must open in web app, not App Store fallback |
| Placeholder claim link received by wrong person | GRP-06 | Trust-model assertion, not code | Simulate: member A generates claim link for Bob, shares to Charlie; Charlie signs up via link → verify Bob's identity claimed; member A revokes → verify placeholder unclaimed, new link issued, old link 404s |
| Groups list visual sort by most-recent-activity (D-18) | GRP-05 | Requires seeded activity across time; unit test proves query but not perceived UX | Seed 3 groups with mixed activity dates; verify top-to-bottom order matches most-recent-first |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references (jest, Maestro, RLS harness, money-column invariant, storage adapter test)
- [ ] No watch-mode flags in any `<automated>` command
- [ ] Feedback latency < 60s per wave
- [ ] `nyquist_compliant: true` set in frontmatter (after planner completes per-task map)

**Approval:** pending
