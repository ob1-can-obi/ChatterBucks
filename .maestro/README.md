# Maestro E2E flows — Phase 1

Placeholder for E2E flows landed in Plan 09 (Wave 4):
- `sign-up.yaml` — AUTH-01 email/password signup
- `create-group.yaml` — GRP-01
- `join-flow.yaml` — GRP-02
- `claim-signup.yaml` — GRP-04 signed-out path
- `claim-signed-in.yaml` — GRP-04 already-signed-in path (D-16)
- `password-reset.yaml` — AUTH-03

Install: `curl -Ls "https://get.maestro.mobile.dev" | bash`
Run: `maestro test .maestro/flows/`
