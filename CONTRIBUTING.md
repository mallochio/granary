# Contributing

The app and its Swift packages live in `dictation/` (see the README's Develop section).

```bash
cd dictation
swift test -Xswiftc -warnings-as-errors
```

- Prefer small, focused PRs, with tests for behaviour changes.
- Keep Blurt's engine free of package dependencies; Granary's code goes in `GranaryEndpoint`, `GranaryMeetings` and `App/Blurt/Blurt/Granary`.
- Pull upstream Blurt with `git subtree pull --prefix=dictation blurt main`.
