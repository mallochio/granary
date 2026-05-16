# Autoresearch: GitHub Releases & Docs

## Objective
Implement Phase 8 of the blueprint: create GitHub Actions workflows for testing and releasing Granary. Update the `README.md` and documentation to explain installation and usage.

## Metrics
- **Primary**: failing_tests (count, lower is better)
- **Secondary**: tests_passed

## How to Run
`./autoresearch.sh`

## Files in Scope
- `.github/workflows/test.yml`
- `.github/workflows/release.yml`
- `README.md`
- `docs/recording.md`
- `docs/memory-and-privacy.md`

## Constraints
- Ensure YAML syntax is correct.
- Workflows shouldn't break the app structure.
- Add docs requested in the blueprint.
