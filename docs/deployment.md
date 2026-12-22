# Local development and deployment

## Environment variables

| Variable        | Location            | Default / meaning                                                                      |
| --------------- | ------------------- | -------------------------------------------------------------------------------------- |
| PORT            | server              | 2567                                                                                   |
| HOST            | server              | 0.0.0.0                                                                                |
| ALLOWED_ORIGINS | server              | comma-separated; defaults to localhost:5173 and 127.0.0.1:5173                         |
| MAX_ROOMS       | server              | 100 (raise only after load testing)                                                    |
| VITE_SERVER_URL | compile-time client | ws://current hostname:2567 for local development, wss://your server for hosted clients |
| VITE_PLATFORM   | compile-time client | standalone; optional crazygames or poki only for approved SDK integrations             |

Use shell env vars, hosting service config, or Vite's root .env file (never commit secrets). For a private local LAN, run Vite with `npm run dev:client -- --host 0.0.0.0` and configure ALLOWED_ORIGINS with the actual client origin. For Internet play, deploy both components. A link to localhost only works on the machine serving the game.

## Static frontend (e.g. Cloudflare Pages)

1. Connect the GitHub repository. Build command `npm ci && npm run build:client`; output `dist/client`; Node 24.
2. Set `VITE_SERVER_URL=wss://YOUR-BACKEND-HOST` at build time. Do not use local IP addresses for a public build.
3. Ensure query strings (e.g. `/?room=INVITE`) are preserved; navigation loads index.html and routes the invite automatically.
4. Add the exact HTTPS site origin to backend ALLOWED_ORIGINS. Test two browsers on separate devices and networks.

## Multiplayer server (e.g. Render or another host supporting durable WebSockets)

Build `npm ci && npm run build:server`. Start `npm start`. Expose provider PORT, configure exact client origins, use TLS termination so public messages travel via WSS. Endpoint `GET /health` returns health and room counts. The provided Dockerfile is portable. Graceful shutdown closes sockets; in-memory rooms are lost on restarts. Free hosting can have sleep/cold-start limits; verify current plan terms. Do not assume free capacity meets a commercial launch. No hosting resources have been created.

## Security

Never embed production credentials in VITE_ variables. Use HTTPS/WSS in public deployment. Origin validation is a browser control, not authentication; possession of a valid invite code authorizes join, possession of reconnect token authorizes resume. No account credentials or persistent data. Reverse proxy should apply IP-level abuse controls and connection limits; add production monitoring before public exposure. In-memory only; single process until shared room routing and persistent identities are designed.

## GitHub Pages (playable browser preview)

The repository includes a pre-built frontend and entry points for the main branch root or docs publishing folder. Enable GitHub Pages with Deploy from a branch, main, and either /(root) or /docs. The public URL is https://saathvik2009pramod.github.io/final-third/.

Run `npm run build:pages` after any gameplay change and commit index.html, .nojekyll, docs/index.html, docs/.nojekyll and docs/play/ (including removed old hashed assets). The build defaults to an offline preview with WebGL and perspective software 3D compatibility rendering. Configure VITE_SERVER_URL with a deployed secure WebSocket endpoint during the build to enable online features. No backend runs on GitHub Pages itself.
