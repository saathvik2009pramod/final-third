# Architecture and gameplay

## Modules

- `packages/shared`: units, team definitions, input/state types and sanitised match settings.
- `packages/ai`: role-aware positioning, pressure, goal trajectory projection, decision thresholds.
- `packages/simulation`: shared deterministic 30 Hz movement, ball, rules, shots, passes, statistics and state transitions. No browser or socket dependencies.
- `packages/protocol`: typed message contract and validation.
- `apps/server`: HTTP health endpoint, WebSocket room authority, participant and invite management, timeouts, rate limiting, validation, snapshots.
- `apps/client`: PlayCanvas renderer, DOM UI, camera, input, audio, settings, prediction and networking. Works offline using the same simulation.

PlayCanvas 2.25, Vite 8.4, TypeScript 5.9, Node 24, ws 8.23, Vitest 5 and Playwright were selected using installed package metadata and the official PlayCanvas [standalone](https://developer.playcanvas.com/user-manual/engine/standalone/) and [Vite getting started](https://vite.dev/guide/) docs. The lockfile pins the dependency resolution. Colyseus was replaced by the smaller ws-based room manager; the protocol is transport-independent. Custom fixed-step sphere/football contact physics replaces Rapier for reproducible browser/server results. These deviations avoid integrating two physics authorities or creating unnecessary runtime dependencies.

## Request flow

1. Client connects to WebSocket endpoint; server checks origin and capacity. Client may create, quick-match, join by code or resume with credentials.
2. Server generates room codes using cryptographic random bytes. Room codes are invitation bearer capabilities, not account passwords. A 256-bit random, opaque per-participant reconnect token is issued separately and stored in memory server-side and session storage client-side. It never appears in the room invitation URL. No registration, password collection, JWT or external identity service is required.
3. Server controls maximum occupancy, team assignment, readiness, host-only configuration, start and rematch. Public rooms auto-start when two real clients pair. Host departure transfers permissions after explicit leave or reconnect grace.
4. The client sends normalized movement and action flags with monotonically increasing sequence numbers, at most 30 input samples/s from the client. WebSocket frame maximum is 2048 bytes and >75 messages/second closes the socket. Unknown/invalid messages cannot set score, position, stamina, timer or team.
5. Server integrates fixed 1/30-second steps. Missing input expires after 350 ms. A disconnected team is AI-controlled during the 45-second reconnect grace. Resume requires the original opaque token and a disconnected slot; duplicate resume attempts are rejected. Active rooms are in-memory and cannot survive process restart.
6. Server broadcasts authoritative snapshots at 15 Hz (two ticks), including score, clock, selected players and last acknowledged input. Local client predicts controlled movement and replays up to eight unacknowledged inputs; visuals damp toward latest authoritative state. Remote entities and ball use frame-rate independent smoothing. Large discrepancies snap; gameplay outcomes are never decided by the client.
7. Match phases include kickoff/countdown, playing, goal, restart, fulltime. Room phases waiting/ready/playing/fulltime; rematch requires both ready, reuses room code. Inactive non-playing rooms expire after 10 minutes. Empty rooms are removed, stale socket heartbeat pings terminate dead connections.

## Football rules and mechanics

World units are meters. Pitch 52 × 34; posts 7.4 m wide and 2.45 m high. Each team has a goalkeeper, two defenders, midfielder and forward. Movement accelerates and brakes at bounded rates; sprint speed is 8.3 m/s and normal top speed 5.8 m/s. Dribbling applies short proximity-dependent velocity corrections to an independent rolling ball. Sprint increases touch distance. Ball gravity, drag, restitution and adaptive substeps protect fast shots against post and crossbar collision; full ball must cross the line inside the goal. Possession is a single player ID, lost when the ball escapes control range. Directional pass selection weighs teammate alignment, distance and proximity of defenders to the lane. Passes and shots can be intercepted or saved. Charge is accumulated on the authoritative simulation while K is held; shooting speed and elevation depend on charge. Tackles have recovery windows; high-speed challenges from behind can lead to free kicks.

The AI uses formation anchors shifted with ball position and possession, nearest eligible presser, approximate threat marking, and movement toward passing lanes. Goalkeepers move laterally and anticipate projected trajectories. Difficulty changes decision thresholds rather than base player speeds. Training supports free, shooting, passing, dribbling, goalkeeper and penalty setup. Set pieces are simplified kick-ins, corners, goal kicks and free kicks. There is no offside or simulation of professional regulatory detail. Match durations 2/4/6 minutes; optional 60-second extra time. Goal pause does not consume match time. Offline pause freezes the simulation.

Stats are computed from actual events. Possession accumulates controlled ball seconds. Pass attempts and completions are tracked from kick to next touch; saves are goalkeeper captures after opposing shots; shots on target count projected trajectories; xG is a game-specific distance/angle heuristic:
`clamp(0.72 × exp(-distance/15) × min(1, angle/0.6), 0.015, 0.8)`.
Not empirically calibrated. No fake scores or achievements.

## Visual/audio system

Procedural, original stadium, figures and team colours; animated limb pivots respond to velocity and actions, with basic kit differentiation. Render is decoupled from simulation; static stadium geometry grouped for PlayCanvas batching. Graphics presets adjust pixel ratio and shadow resolution. Broadcast, wide and close camera presets are smoothed. User-gesture-activated Web Audio synthesises kick, whistle, post and goal cues and crowd noise; no recordings or copyrighted sound. UI labels provide equivalent feedback.
