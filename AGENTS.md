# FINAL THIRD engineering conventions

- TypeScript, strict types, npm workspaces; simulation has no rendering, browser or network dependencies.
- Fixed 30 Hz deterministic gameplay and authoritative server; only normalized sequenced controls cross the trust boundary.
- Never trust client positions, scores, team assignment, room permissions or results. Never commit credentials.
- Original fictional teams and procedural geometry/audio only; record asset licenses.
- Test physics/rules in Vitest, multiplayer over real sockets, and independent browsers in Playwright.
- Keep gameplay free, guest-first and ad-free during matches. Don't advertise unverified features.
- Milestones: shared football simulation → offline → authoritative rooms → presentation → public matchmaking and reliability → deployment/testing.
