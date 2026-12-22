# Portal publishing preparation

## Description

FINAL THIRD brings quick 5-a-side football to the browser. Challenge a friend through a private room link or practise against AI. Move, sprint, pass, charge a shot, tackle and switch between teammates. No installation or registration needed.

Controls are listed in README and the in-game reference. Original fictional teams and a procedural 3D stadium are included.

## Official requirements reviewed

- CrazyGames: [technical requirements](https://docs.crazygames.com/requirements/technical/), [gameplay](https://docs.crazygames.com/requirements/gameplay/), [multiplayer](https://docs.crazygames.com/requirements/multiplayer/), [SDK game and invite params](https://docs.crazygames.com/sdk/game/).
- Poki: [SDK events overview](https://developers.poki.com/guide/sdk-overview).
- Standalone build uses no platform SDK. The adapters have optional lifecycle/invite wiring only, with no SDK scripts or real advertising loaded. Portal approval and host SDK integration/verification are prerequisites. All ad/reward requests remain disabled. Never call adverts mid-match or provide gameplay advantages.

## Submission checklist

- [x] Production build command creates HTML5 assets
- [x] Description and controls
- [x] Original procedural assets and license manifest
- [x] Real browser screenshots (see screenshots folder)
- [x] Standalone linking flow with remote backend URL configuration
- [ ] Final art/cover and promotional gameplay footage (record an actual 2-minute match; avoid development overlays)
- [ ] Verify portal iframe scaling, full-screen behavior, sandboxed clipboards, invite APIs, identity and compliance in official test environment
- [ ] Actual platform SDK initialization with approved SDK and events in production, consent & privacy review
- [ ] Independent playtest, desktop hardware & browser compatibility, network reliability at scale
- [ ] Live backend with TLS, operational monitoring, published privacy notice
- [ ] Platform acceptance, account setup and monetisation agreement

No portal submission has been made. This build must not be represented as monetised, accepted or a polished commercial release.
