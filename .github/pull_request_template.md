## Summary

<!-- Describe what changed and why. -->

## Cloud & Security Impact

- [ ] No new secrets committed (`gitleaks` clean)
- [ ] Any new user-owned Postgres table enforces `FORCE ROW LEVEL SECURITY`
- [ ] Terraform changes verified with `terraform plan` (0 unintended drift)
- [ ] Staging / Production compatibility verified

## Verification

- [ ] `pnpm check` (Biome + TypeScript + Vitest) passes locally
- [ ] Verified against real runtime / live endpoint where applicable
