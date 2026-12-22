# FINAL THIRD

**Real football. Real friends. Zero downloads.** An original 3D, browser-native 5-a-side football game. This is an early playable release candidate, not a commercially certified release.

![Gameplay menu](docs/screenshots/menu.jpg)

## Play in your browser

**[Play FINAL THIRD — browser preview](https://saathvik2009pramod.github.io/final-third/)**

The GitHub Pages preview includes full matches against AI and training. It uses 3D graphics when WebGL is available and automatically uses a perspective software 3D renderer with lit, animated player meshes and stadium geometry if WebGL is unavailable. Online play requires the separate WebSocket backend to be hosted and configured.

## Play locally

Install Node 24 LTS (Node 22.12+ also supported with explicit type stripping).

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:5173. Training and Play vs AI work without the server; for online play keep the WebSocket server on port 2567 running. Create a private room, copy its invitation, and open it in another browser or private window. Ready both players and use Start match as host. Online matches continue if a client has its pause menu open; disconnected teams temporarily use AI.

| Key               | Action                    |
| ----------------- | ------------------------- |
| WASD / arrows     | Move                      |
| Shift             | Sprint                    |
| J                 | Pass / press              |
| K (hold, release) | Charge and shoot / tackle |
| L                 | Cross / long pass         |
| I                 | Through ball              |
| Q                 | Jockey                    |
| Space             | Switch                    |
| Esc               | Pause / match menu        |

Keyboard mappings, camera, audio and graphics quality are configurable. Desktop gamepads use left stick, A/B/X/Y, LB, LT/RT. No account is needed. Fictional kit options are included.

## Develop and test

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Set `CHROMIUM_PATH` if using an installed browser. `npm run build:client` creates `dist/client`; `npm run build:server` creates `dist/server/index.mjs`. `npm start` starts the built server. CI builds production artifacts. The committed static GitHub Pages preview is generated with `npm run build:pages`; rebuild and commit its entry points and `docs/play/` whenever updating the game.

- [Architecture and gameplay](docs/architecture.md)
- [Deployment and environment](docs/deployment.md)
- [Tests, benchmarks and limitations](docs/quality.md)
- [Asset licensing manifest](docs/assets.md)
- [Portal submission checklist](docs/publishing.md)

This is independent of any existing football game, real clubs or player likenesses.
