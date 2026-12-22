# Quality, performance, and release status

Development verification: 22 December 2026, Node v24.24.0, Chromium headless (software WebGL via a temporary Chromium package in the execution environment; it is not a project dependency).

## Results

| Check                     | Observed result                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript                | PASS — strict typecheck                                                                                                                                                                                                                                                                                                                                                      |
| ESLint                    | PASS                                                                                                                                                                                                                                                                                                                                                                         |
| Vitest                    | PASS — 17 tests in 2 files                                                                                                                                                                                                                                                                                                                                                   |
| Vite production bundle    | PASS                                                                                                                                                                                                                                                                                                                                                                         |
| Server bundle             | PASS                                                                                                                                                                                                                                                                                                                                                                         |
| Chromium Playwright suite | PASS — menu, shooting drill with keyboard charge/release, offline launch and time progression, settings, two separate browser contexts sharing an actual invitation, starting real server-authoritative online match, reaching full time with identical result, rematch, and offline fallback; separate complete two-minute offline match with pause, statistics and rematch |
| Real socket integration   | PASS — private room, invalid/full room, settings authorization, invalid input rejection, authoritative score seen by both peers, reconnection, rematch, cleanup, public queue                                                                                                                                                                                                |
| Desktop visual inspection | Actual captured menu, training, gameplay, lobby, settings, online and full-time screens in screenshots directory (1280×800 and 1100×720)                                                                                                                                                                                                                                     |

An initial browser attempt could not launch the environment's missing system Chromium binary; the Playwright CDN download was blocked. A temporary npm-distributed Chromium successfully ran tests. An early two-context test timed out while starting or screenshotting the second context; subsequent static batching, connection timeout adjustment and test viewport/preset tuning allowed a complete two-minute real-time match and rematch to pass. A further standalone offline full-match check passed after the responsive-layout adjustment. These are headless tests, not a substitute for cross-browser human playtesting.

## Measured engineering results

- Production Vite output (latest full build): JS 2,147 kB uncompressed / 555.42 kB gzip; CSS 9.86 kB / 3.04 kB gzip; HTML 0.53 kB / 0.34 kB gzip. Approximately **559 kB gzipped**, excluding host response overhead. Under the 15 MB initial target; Vite warns about the single large engine chunk. No external models or texture downloads.
- Server bundle approximately 31.6 kB excluding its ws runtime dependency.
- `npm run benchmark` exercises 50 in-memory matches for 900 ticks, serializing snapshots at 15 Hz. Observed 1,077 ms total, about 1.20 ms mean simulated tick for all rooms, 2.26 ms p95, 28.33 ms maximum. See [raw benchmark](benchmark.json). This is a computational microbenchmark only; it excludes the real network scheduling, sockets, rendering, production host load and long-run pressure.
- Mean serialized snapshot was 3,011 bytes; ~45 KB/s per connected client before WebSocket/TLS overhead (15 updates per second). This full JSON snapshot model is deliberately bounded, not a high-scale delta compression system.
- 30 Hz fixed physics and 15 Hz network snapshots; 350 ms input timeout; local prediction and reconciliation, remote damping.
- The 60 FPS ordinary-laptop and 30 FPS fallback targets remain **unverified on real hardware**. One headless Chromium software-WebGL low-preset sample was 7.5 FPS; this is below the targets and is not representative of GPU-accelerated laptop performance. At very low frame rates offline time can advance slower than wall time because the frame delta is bounded. Headless software-rendering results are not laptop performance. Test Chrome, Firefox, Edge and Safari on real computers before launch.

## Known limitations and prioritized backlog

### P0 — release blockers

1. Independent manual gameplay feedback and tuning: realistic ball control, targeting, AI positioning, keeper saves, shot trajectory, contact physics and animations. Procedural footballers are temporary; not professional motion capture/skinned assets.
2. Actual public deployment with WSS, exact origins, reverse-proxy abuse controls, metrics, capacity/latency testing on various networks, multi-room load over real sockets and graceful reconnect under server failure. Room state is in-memory; server restarts lose rooms.
3. Hardware performance and cross-browser QA; stress test delay/loss and prediction quality. More robust buffered interpolation, binary/delta snapshots, replay verification and adaptive quality would improve larger rooms.
4. Approved portal SDK integration tests, actual cover artwork, trailer, privacy/consent requirements and platform approval. No real ads/payment integrations or deployment.

### P1 — additional requested functionality not delivered

- Individual-player 10-human multiplayer; the current mode has one human controlling each five-player team. Team-based human input needs per-slot control authority, selection rules and capacity tests first. No claim of operational 10-human mode.
- Optional persistent accounts, rankings, profile customization, match history, regional/skill-based public matchmaking. In-memory guest play only; Supabase not configured.
- Advanced animation blending, skinned character models, goalkeeper dives, slide tackles, textured grass/crowds, stadium variants, more distinct audio events and true visual football realism.
- Professional rules including half-time, optional offside, nuanced foul/card rules, full manual passing, player-level stats and manual tactics. Current restarts and extra time are simplified; no halftime phase.
- Complete training scenario coaching (drills are different initial layouts, not guided challenge progression); touch controls and verified mobile play; controller button UI/physical controller QA.
- Full platform SDK integration/loading events, privacy-reviewed analytics reporting, and ad/cosmetic infrastructure. Current platform adapters are feature-flagged, no real SDK loaded, analytics memory-only and ads always disabled.

### P2 — polish

Add shot/passing assistance preferences, better animation and kick feedback, ball material pattern, customizable camera/controls and colorblind palette combinations; investigate model batching, mesh instancing, progressive asset streaming, texture compression and LOD when replacing assets. Add exhaustive fuzz tests, portaled QA, extended replays and deterministic test fixtures.

## Definition of done

Core playable modes and real WebSocket rooms work and were tested. This is **not** a production-ready or submission-certified release. The P0 checks and unimplemented P1 features are explicit, not fake buttons or placeholder claims. For continued development proceed in small tested commits rather than adding unverified modes.

## How to reproduce

`npm ci && npm run lint && npm test && npm run build`; then `npx playwright install chromium && npm run test:e2e`. The online end-to-end match intentionally runs at real match speed, taking more than two minutes. For manual tests, open the game from two devices (host both client and server on reachable URLs), create a room, copy link, verify scores, goal events, time, rematch, and unplug/reconnect one device for less than 45 seconds.
