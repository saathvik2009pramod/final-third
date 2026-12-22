import "./style.css";
import { FieldRenderer } from "./render.ts";
import { SoftwareRenderer } from "./render-software.ts";
import { Controls } from "./input.ts";
import { Sound } from "./audio.ts";
import { Network } from "./network.ts";
import { loadSettings, saveSettings } from "./settings.ts";
import { platform, track } from "./platform.ts";
import { Match, movePlayer } from "../../../packages/simulation/src/index.ts";
import {
  DT,
  teams,
  clamp,
  type Difficulty,
  type Drill,
  type Input,
  type State,
  type Team,
} from "../../../packages/shared/src/index.ts";
import type { Lobby, Message } from "../../../packages/protocol/src/index.ts";
const app = document.querySelector<HTMLDivElement>("#app")!,
  canvas = document.querySelector<HTMLCanvasElement>("#pitch")!;
const offlinePreview =
  import.meta.env.VITE_OFFLINE_PREVIEW === "true" &&
  !import.meta.env.VITE_SERVER_URL;
const settings = loadSettings(),
  sound = new Sound(settings);
let renderer: FieldRenderer | SoftwareRenderer;
try {
  const renderMode = new URL(location.href).searchParams.get("renderer");
  if (renderMode === "software" || renderMode === "2d")
    throw Error("Software 3D requested");
  renderer = new FieldRenderer(canvas, settings);
  document.body.dataset.renderer = "webgl3d";
} catch (error) {
  console.warn("WebGL renderer unavailable; using software 3D:", error);
  const replacement = document.createElement("canvas");
  replacement.id = "pitch";
  canvas.replaceWith(replacement);
  renderer = new SoftwareRenderer(replacement, settings);
}
let screen = "menu",
  match: Match | null = null,
  online = false,
  team: Team = 0,
  lobby: Lobby | null = null,
  net: Network | null = null,
  state: State | null = null,
  display: State | null = null,
  paused = false,
  ended = false,
  lastEvent = -1,
  networkStatus = "",
  previousScreen = "menu",
  pending: Input[] = [],
  quick = false,
  rematchRequested = false;
let demo = new Match(),
  timer = 0,
  accumulator = 0,
  previous = performance.now(),
  fps = 0,
  frames = 0,
  lastFps = performance.now();
let name = "";
try {
  name = sessionStorage.getItem("ft-name") || "";
} catch {
  /* storage unavailable */
}
const controls = new Controls(settings, () => {
  if (screen === "game") togglePause();
  else if (screen === "settings" || screen === "controls") goBack();
  else if (screen !== "menu") showMenu();
});
const esc = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const time = (s: number) =>
  Math.floor(Math.max(0, s) / 60) +
  ":" +
  String(Math.floor(Math.max(0, s) % 60)).padStart(2, "0");
const set = (html: string) => {
  app.innerHTML = html;
  document.documentElement.style.setProperty(
    "--ui-scale",
    String(settings.scale),
  );
};
const byId = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T | null;
const bind = (id: string, fn: () => void) =>
  byId(id)?.addEventListener("click", () => {
    sound.init();
    sound.tone(330, 0.07, "sine", 0.07);
    fn();
  });
const button = (id: string, text: string, cls = "secondary") =>
  '<button id="' + id + '" class="' + cls + '">' + text + "</button>";
const brand =
  '<div class="brand"><span class="brandmark"><i></i><i></i><i></i></span><span>FINAL<span class="accent">THIRD</span><small>FOOTBALL CLUB</small></span></div>';
const header = (back = true) =>
  "<header>" +
  brand +
  '<div class="header-actions">' +
  (back ? button("back", "← Back", "quiet") : "") +
  button("fullscreen", "⛶", "quiet icon") +
  "</div></header>";
function shell(title: string, body: string, subtitle = "") {
  set(
    '<div class="veil"></div><div class="shell">' +
      header() +
      '<main class="panel"><div class="eyebrow">FINAL THIRD</div><h1>' +
      title +
      "</h1>" +
      (subtitle ? '<p class="subtitle">' + subtitle + "</p>" : "") +
      body +
      "</main><footer>Original football. Play your way.</footer></div>",
  );
  bind("back", goBack);
  bind("fullscreen", fullscreen);
}
function fullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen?.().catch(() => {});
}
function stopGame() {
  controls.enabled = false;
  controls.clear();
  sound.playing(false);
  platform.gameplayStopped();
  paused = false;
  ended = false;
}
function showMenu() {
  stopGame();
  match = null;
  state = null;
  display = null;
  online = false;
  net?.close();
  net = null;
  lobby = null;
  pending = [];
  quick = false;
  networkStatus = "";
  screen = "menu";
  history.replaceState({}, "", location.pathname);
  set(
    '<div class="menu-shade"></div><div class="menu">' +
      header(false) +
      '<main class="hero"><div class="eyebrow"><span class="dot"></span> 5-A-SIDE FOOTBALL</div><h1>THE<br>FINAL <em>THIRD.</em></h1><p>Real football. Real friends. Zero downloads.</p><div class="menu-grid">' +
      (offlinePreview
        ? '<button id="offline" class="primary mode"><span><strong>Play vs AI</strong><small>Full 5v5 match — play now</small></span><b>↗</b></button>'
        : '<button id="quick" class="primary mode"><span><strong>Quick Play</strong><small>Match online opponents</small></span><b>↗</b></button>' +
          '<button id="friends" class="secondary mode"><span><strong>Play With Friends</strong><small>Create or join a private match</small></span><b>↗</b></button>' +
          '<button id="offline" class="secondary mode"><span><strong>Play vs AI</strong><small>Full 5v5 offline match</small></span><b>↗</b></button>') +
      '<button id="training" class="secondary mode"><span><strong>Training</strong><small>Find your rhythm</small></span><b>↗</b></button></div>' +
      (offlinePreview
        ? '<p class="subtitle">Browser preview · Online rooms require a hosted multiplayer server.</p>'
        : "") +
      (renderer instanceof SoftwareRenderer
        ? '<p class="subtitle">Software 3D graphics · Hardware acceleration unavailable.</p>'
        : "") +
      '<div class="menu-minor">' +
      button("settings", "Settings", "quiet") +
      button("controls", "Controls", "quiet") +
      '</div></main><div class="arena-label"><span>LIVE FROM</span><strong>GREENLINE ARENA</strong><span>DAYLIGHT  /  52 × 34 M</span></div><footer><span>Guest play · No registration</span><span>Early access build 0.1</span></footer></div>',
  );
  bind("quick", () => startNetwork("quick"));
  bind("friends", () => showFriends());
  bind("offline", showOffline);
  bind("training", showTraining);
  bind("settings", () => showSettings());
  bind("controls", () => showControls());
  bind("fullscreen", fullscreen);
  track("menu_reached");
}
function goBack() {
  if (screen === "settings" || screen === "controls") {
    if (previousScreen === "game") {
      screen = "game";
      paused = true;
      gameUI();
      showPause();
    } else if (previousScreen === "lobby" && lobby) showLobby();
    else showMenu();
  } else showMenu();
}
function showFriends(invite = "") {
  screen = "friends";
  shell(
    "Play with friends",
    '<label>Nickname (optional)<input id="nickname" placeholder="Guest name" maxlength="22" value="' +
      esc(name) +
      '"></label><div class="stack">' +
      button("create", "Create private room", "primary") +
      '<div class="separator">or join a room</div><label>Room code<input id="roomcode" placeholder="Enter room code" value="' +
      esc(invite) +
      '" maxlength="24" autocomplete="off"></label>' +
      button("join", "Join room") +
      '</div><p class="status" id="status"></p>',
    "Invite a friend with a link. No account needed.",
  );
  bind("create", () => startNetwork("create"));
  bind("join", () => {
    const c = byId<HTMLInputElement>("roomcode")!.value.trim().toUpperCase();
    if (c) startNetwork("join", c);
    else byId("status")!.textContent = "Enter a room code.";
  });
}
function showOffline() {
  screen = "offline";
  shell(
    "Play vs AI",
    '<label>Difficulty<select id="difficulty"><option value="easy">Easy</option><option value="normal" selected>Normal</option><option value="hard">Hard</option></select></label><label>Match length<select id="duration"><option value="120">2 minutes</option><option value="240" selected>4 minutes</option><option value="360">6 minutes</option></select></label><div class="two"><label>Home kit<select id="homekit">' +
      teams
        .map((t, i) => '<option value="' + i + '">' + t.name + "</option>")
        .join("") +
      '</select></label><label>Away kit<select id="awaykit">' +
      teams
        .map(
          (t, i) =>
            '<option value="' +
            i +
            '" ' +
            (i === 1 ? "selected" : "") +
            ">" +
            t.name +
            "</option>",
        )
        .join("") +
      "</select></label></div>" +
      button("play", "Kick off", "primary"),
    "Choose your challenge.",
  );
  bind("play", () => {
    const a = Number(byId<HTMLSelectElement>("homekit")!.value),
      b = Number(byId<HTMLSelectElement>("awaykit")!.value);
    beginOffline(
      new Match({
        difficulty: byId<HTMLSelectElement>("difficulty")!.value as Difficulty,
        duration: Number(byId<HTMLSelectElement>("duration")!.value),
        autoSwitch: settings.autoSwitch,
        kits: [a, a === b ? (b + 1) % 4 : b],
      }),
    );
  });
}
function showTraining() {
  screen = "training";
  shell(
    "Training arena",
    '<div class="stack">' +
      [
        ["free", "Free play"],
        ["shooting", "Shooting"],
        ["passing", "Passing"],
        ["dribbling", "Dribbling"],
        ["penalties", "Penalties"],
        ["keeper", "Goalkeeper challenge"],
      ]
        .map(([v, l]) =>
          button("drill-" + v, l, v === "free" ? "primary" : "secondary"),
        )
        .join("") +
      "</div>",
    "Unlimited practice. Reset at any time.",
  );
  for (const d of [
    "free",
    "shooting",
    "passing",
    "dribbling",
    "penalties",
    "keeper",
  ] as Drill[])
    bind("drill-" + d, () =>
      beginOffline(
        new Match({
          training: true,
          drill: d,
          autoSwitch: d !== "keeper" && settings.autoSwitch,
        }),
      ),
    );
}
function showSettings() {
  previousScreen = screen;
  screen = "settings";
  controls.enabled = false;
  shell(
    "Settings",
    '<label>Graphics<select id="quality">' +
      ["low", "medium", "high"]
        .map(
          (v) =>
            "<option " +
            (settings.quality === v ? "selected" : "") +
            ">" +
            v +
            "</option>",
        )
        .join("") +
      '</select></label><label>Camera<select id="camera">' +
      ["broadcast", "wide", "close"]
        .map(
          (v) =>
            "<option " +
            (settings.camera === v ? "selected" : "") +
            ">" +
            v +
            "</option>",
        )
        .join("") +
      '</select></label><label>Camera zoom<input id="zoom" type="range" min=".8" max="1.15" step=".05" value="' +
      settings.zoom +
      '"></label><label>Camera height<input id="height" type="range" min=".85" max="1.2" step=".05" value="' +
      settings.cameraHeight +
      '"></label><label>Volume<input id="volume" type="range" min="0" max="1" step=".05" value="' +
      settings.volume +
      '"></label><label class="check"><input type="checkbox" id="mute" ' +
      (settings.muted ? "checked" : "") +
      '> Mute audio</label><label class="check"><input type="checkbox" id="motion" ' +
      (settings.motion ? "checked" : "") +
      '> Smooth camera movement</label><label class="check"><input type="checkbox" id="autoswitch" ' +
      (settings.autoSwitch ? "checked" : "") +
      '> Automatic selection</label><label>UI scale<input id="scale" type="range" min=".85" max="1.15" step=".05" value="' +
      settings.scale +
      '"></label>' +
      button("save", "Done", "primary"),
  );
  const change = () => {
    settings.quality = byId<HTMLSelectElement>("quality")!
      .value as typeof settings.quality;
    settings.camera = byId<HTMLSelectElement>("camera")!
      .value as typeof settings.camera;
    settings.zoom = Number(byId<HTMLInputElement>("zoom")!.value);
    settings.cameraHeight = Number(byId<HTMLInputElement>("height")!.value);
    settings.volume = Number(byId<HTMLInputElement>("volume")!.value);
    settings.muted = byId<HTMLInputElement>("mute")!.checked;
    settings.motion = byId<HTMLInputElement>("motion")!.checked;
    settings.autoSwitch = byId<HTMLInputElement>("autoswitch")!.checked;
    settings.scale = Number(byId<HTMLInputElement>("scale")!.value);
    saveSettings(settings);
    sound.update();
    renderer.quality();
    document.documentElement.style.setProperty(
      "--ui-scale",
      String(settings.scale),
    );
    if (match) match.state.config.autoSwitch = settings.autoSwitch;
  };
  app
    .querySelectorAll("input,select")
    .forEach((e) => e.addEventListener("change", change));
  bind("save", () => {
    change();
    goBack();
  });
}
function showControls() {
  previousScreen = screen;
  screen = "controls";
  controls.enabled = false;
  shell(
    "Controls",
    '<div class="controls-list">' +
      Object.entries(settings.keys)
        .map(
          ([k, v]) =>
            "<div><span>" +
            ({
              up: "Move up",
              down: "Move down",
              left: "Move left",
              right: "Move right",
              shoot: "Shoot / tackle",
              pass: "Pass / press",
              cross: "Cross / long pass",
              through: "Through ball",
              switch: "Switch player",
              jockey: "Jockey",
            }[k] || k) +
            '</span><button class="key" data-action="' +
            k +
            '">' +
            esc(v.replace("Key", "").replace("Left", "")) +
            "</button></div>",
        )
        .join("") +
      '</div><p class="subtitle">Hold Shoot to charge; release to strike. Arrows also move. Gamepad supported: A pass, B shoot, X cross, Y through, LB switch, RT sprint.</p>' +
      button("done", "Done", "primary"),
    "Click a key to remap it.",
  );
  app.querySelectorAll<HTMLButtonElement>("[data-action]").forEach(
    (b) =>
      (b.onclick = () => {
        b.textContent = "Press key…";
        const handler = (e: KeyboardEvent) => {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (e.code !== "Escape") {
            settings.keys[b.dataset.action!] = e.code;
            saveSettings(settings);
          }
          b.textContent = settings.keys[b.dataset.action!]
            .replace("Key", "")
            .replace("Left", "");
          window.removeEventListener("keydown", handler, true);
        };
        window.addEventListener("keydown", handler, true);
      }),
  );
  bind("done", goBack);
}
function updateName() {
  const el = byId<HTMLInputElement>("nickname");
  if (el) {
    name = el.value.trim();
    try {
      sessionStorage.setItem("ft-name", name);
    } catch {
      /* no storage */
    }
  }
}
function startNetwork(type: "create" | "join" | "quick", code = "") {
  sound.init();
  updateName();
  net?.close();
  online = true;
  quick = type === "quick";
  screen = "connecting";
  shell(
    quick ? "Finding opponent" : "Connecting",
    '<div class="loading"><span class="spinner"></span><p id="status">Connecting…</p></div>' +
      button("cancel", quick ? "Cancel matchmaking" : "Cancel") +
      button("retry", "Retry connection", "secondary") +
      button("fallback", "Play offline", "secondary"),
    "Live matches use an authoritative server.",
  );
  bind("cancel", () => {
    if (quick) track("matchmaking_cancelled");
    showMenu();
  });
  bind("fallback", () => {
    showMenu();
    showOffline();
  });
  bind("retry", () => startNetwork(type, code));
  if (quick) {
    const practice = button("practice", "Train while waiting");
    byId("fallback")?.insertAdjacentHTML("afterend", practice);
    bind("practice", () => {
      match = new Match({ training: true });
      state = match.state;
      screen = "waiting-practice";
      gameUI();
      controls.enabled = true;
      sound.playing(true);
      track("training_started");
    });
  }
  net = new Network(handleMessage, (s) => {
    networkStatus = s;
    const el = byId("status");
    if (el) el.textContent = s;
    const spinner = app.querySelector<HTMLElement>(".spinner");
    if (spinner) spinner.hidden = /unavailable|failure|expired/i.test(s);
  });
  net.connect(type === "join" ? { type, code, name } : { type, name });
}
function handleMessage(m: Message) {
  if (m.type === "welcome") {
    team = m.team;
    history.replaceState(
      {},
      "",
      location.pathname + "?room=" + encodeURIComponent(m.code),
    );
    track("room_joined");
    return;
  }
  if (m.type === "error") {
    networkStatus = m.message;
    const msg = byId("status");
    if (msg) msg.textContent = m.message;
    else if (screen === "game") byId("connection")!.textContent = m.message;
    return;
  }
  if (m.type === "lobby") {
    lobby = m.lobby;
    if (lobby.status === "playing") {
      if (
        (screen !== "game" && screen !== "settings" && screen !== "controls") ||
        ended
      ) {
        beginOnline();
      }
    } else if (lobby.status === "fulltime") {
      if (screen === "results") showResults();
    } else if (screen !== "waiting-practice") showLobby();
    return;
  }
  if (m.type === "snapshot") {
    if (
      screen !== "game" &&
      m.state.phase !== "fulltime" &&
      lobby?.status === "playing"
    )
      beginOnline();
    if (
      screen === "game" ||
      screen === "results" ||
      (online && (screen === "settings" || screen === "controls"))
    ) {
      state = m.state;
      pending = pending.filter((i) => i.seq > state!.ack[team]);
      display = structuredClone(state);
      if (state.phase !== "fulltime") {
        const p = display.players[display.selected[team]];
        for (const i of pending.slice(-8)) movePlayer(p, i);
      }
      if (state.phase === "fulltime" && !ended) finish();
    }
  }
}
function showLobby() {
  if (!lobby) return;
  stopGame();
  screen = "lobby";
  const l = lobby,
    me = l.members.find((p) => p.team === team),
    host = me?.host;
  const invite = platform.invite(
    l.code,
    location.origin + location.pathname + "?room=" + encodeURIComponent(l.code),
  );
  shell(
    l.public ? "Quick Play" : "Private room",
    '<div class="room-code"><div><small>ROOM CODE</small><strong>' +
      esc(l.code) +
      "</strong></div>" +
      button("copy", "Copy invite link", "primary") +
      '</div><div class="players">' +
      [0, 1]
        .map((t) => {
          const p = l.members.find((m) => m.team === t),
            kit = teams[l.config.kits[t]];
          return (
            '<div class="player-row"><span class="kit" style="background:' +
            kit.color +
            '"></span><div><strong>' +
            esc(p?.name || "Waiting for player…") +
            "</strong><small>" +
            esc(kit.name) +
            (p?.host ? " · Host" : "") +
            '</small></div><span class="pill ' +
            (p?.ready ? "good" : "") +
            '">' +
            (p
              ? p.connected
                ? p.ready
                  ? "READY"
                  : "NOT READY"
                : "DISCONNECTED"
              : "OPEN") +
            "</span></div>"
          );
        })
        .join("") +
      '</div><label>Your team<select id="kit">' +
      teams
        .map(
          (t, i) =>
            '<option value="' +
            i +
            '" ' +
            (l.config.kits[team] === i ? "selected" : "") +
            " " +
            (l.config.kits[1 - team] === i ? "disabled" : "") +
            ">" +
            t.name +
            "</option>",
        )
        .join("") +
      '</select></label><label>Match length<select id="length" ' +
      (!host ? "disabled" : "") +
      ">" +
      [120, 240, 360]
        .map(
          (v) =>
            '<option value="' +
            v +
            '" ' +
            (l.config.duration === v ? "selected" : "") +
            ">" +
            v / 60 +
            " minutes</option>",
        )
        .join("") +
      '</select></label><label class="check"><input id="extra" type="checkbox" ' +
      (l.config.extraTime ? "checked" : "") +
      " " +
      (!host ? "disabled" : "") +
      '> Extra time if tied</label><div class="two">' +
      button("ready", me?.ready ? "Unready" : "Ready", "secondary") +
      (host
        ? '<button class="primary" id="start" ' +
          (l.status !== "ready" ? "disabled" : "") +
          ">Start match</button>"
        : "") +
      "</div>" +
      (l.public && l.members.length < 2
        ? button("lobbypractice", "Train while waiting")
        : "") +
      '<p id="status" class="status">' +
      esc(networkStatus) +
      "</p>",
    "Invite a friend and select Ready.",
  );
  bind("copy", async () => {
    try {
      await navigator.clipboard.writeText(invite);
      byId("status")!.textContent = "Invitation copied!";
      track("invite_copied");
    } catch {
      const input = document.createElement("input");
      input.value = invite;
      byId("status")?.replaceChildren(input);
      input.select();
    }
  });
  bind("lobbypractice", () => {
    match = new Match({ training: true });
    state = match.state;
    display = null;
    screen = "waiting-practice";
    gameUI();
    controls.enabled = true;
    sound.playing(true);
    track("training_started");
  });
  bind("ready", () => net?.send({ type: "ready" }));
  bind("start", () => net?.send({ type: "start" }));
  byId("kit")?.addEventListener("change", () =>
    net?.send({
      type: "kit",
      kit: Number(byId<HTMLSelectElement>("kit")!.value),
    }),
  );
  const configure = () =>
    net?.send({
      type: "settings",
      config: {
        duration: Number(byId<HTMLSelectElement>("length")!.value),
        extraTime: byId<HTMLInputElement>("extra")!.checked,
      },
    });
  byId("length")?.addEventListener("change", configure);
  byId("extra")?.addEventListener("change", configure);
}
function beginOffline(m: Match) {
  online = false;
  team = 0;
  match = m;
  state = m.state;
  startGame();
  track(m.state.config.training ? "training_started" : "offline_started");
}
function beginOnline() {
  match = null;
  pending = [];
  state = null;
  display = null;
  rematchRequested = false;
  startGame();
}
function startGame() {
  screen = "game";
  ended = false;
  paused = false;
  lastEvent = -1;
  controls.enabled = true;
  controls.clear();
  sound.init();
  sound.playing(true);
  platform.gameplayStarted();
  gameUI();
  track("match_started");
}
function gameUI() {
  set(
    '<div class="hud"><div class="scoreboard" id="scoreboard"><div class="score-team" id="team0">FOR</div><strong id="score">0 : 0</strong><div class="score-team" id="team1">HBR</div><span id="clock">00:00</span></div><div class="hud-top">' +
      button("pause", "Ⅱ", "quiet icon") +
      '<span id="connection"></span></div><div class="event" id="event"></div><div class="game-bottom"><div class="player-info"><small id="player-label">PLAYER</small><div class="bar"><i id="stamina"></i></div><div id="power-wrap" class="power"><small>SHOT POWER</small><div class="bar"><i id="power"></i></div></div></div><canvas id="radar" width="208" height="134" aria-label="Tactical radar"></canvas><div class="hints">WASD <b>MOVE</b> · J <b>PASS</b> · K <b>SHOOT</b> · SPACE <b>SWITCH</b><span id="training-actions"></span></div></div></div>',
  );
  bind("pause", togglePause);
  if (screen === "waiting-practice") {
    byId("training-actions")!.innerHTML =
      " · Waiting for real opponent " +
      button("cancelqueue", "Cancel", "quiet");
    bind("cancelqueue", showMenu);
  } else if (match?.state.config.training) {
    byId("training-actions")!.innerHTML =
      " · " + button("resetdrill", "Reset drill", "quiet");
    bind("resetdrill", () => match?.resetDrill());
  }
}
function togglePause() {
  if (screen !== "game" && screen !== "waiting-practice") return;
  if (paused) {
    paused = false;
    controls.enabled = true;
    byId("pause-overlay")?.remove();
    if (!online) sound.playing(true);
    return;
  }
  paused = true;
  controls.enabled = false;
  controls.clear();
  if (!online) sound.playing(false);
  showPause();
}
function showPause() {
  app.insertAdjacentHTML(
    "beforeend",
    '<div class="modal" id="pause-overlay"><div class="panel small"><h2>' +
      (online ? "Match menu" : "Paused") +
      "</h2>" +
      (online
        ? "<p>Online matches continue while this menu is open.</p>"
        : "") +
      '<div class="stack">' +
      button("resume", "Resume", "primary") +
      (!online ? button("restart", "Restart match") : "") +
      button("settings", "Settings") +
      button("controls", "Controls") +
      button("quit", "Leave match") +
      "</div></div></div>",
  );
  bind("resume", togglePause);
  bind("restart", () => {
    if (match) beginOffline(new Match(match.state.config));
  });
  bind("settings", showSettings);
  bind("controls", showControls);
  bind("quit", showMenu);
}
function finish() {
  ended = true;
  stopGame();
  ended = true;
  screen = "results";
  showResults();
  track("match_completed");
}
function showResults() {
  if (!state) return;
  const s = state,
    stats = s.stats,
    total = stats[0].possession + stats[1].possession || 1,
    win =
      s.score[0] === s.score[1]
        ? "Draw"
        : teams[s.config.kits[s.score[0] > s.score[1] ? 0 : 1]].name + " win";
  shell(
    "Full time",
    '<div class="result-score"><span style="color:' +
      teams[s.config.kits[0]].color +
      '">' +
      teams[s.config.kits[0]].short +
      "</span><strong>" +
      s.score[0] +
      " — " +
      s.score[1] +
      '</strong><span style="color:' +
      teams[s.config.kits[1]].color +
      '">' +
      teams[s.config.kits[1]].short +
      "</span></div><h3>" +
      win +
      '</h3><div class="stat-list">' +
      [
        [
          "Possession",
          Math.round((stats[0].possession / total) * 100) + "%",
          Math.round((stats[1].possession / total) * 100) + "%",
        ],
        ["Shots", stats[0].shots, stats[1].shots],
        ["On target", stats[0].onTarget, stats[1].onTarget],
        ["Game xG", stats[0].xg.toFixed(2), stats[1].xg.toFixed(2)],
        [
          "Pass completion",
          stats[0].passes
            ? Math.round((stats[0].completed / stats[0].passes) * 100) + "%"
            : "–",
          stats[1].passes
            ? Math.round((stats[1].completed / stats[1].passes) * 100) + "%"
            : "–",
        ],
        ["Tackles won", stats[0].tackles, stats[1].tackles],
        ["Saves", stats[0].saves, stats[1].saves],
        ["Fouls", stats[0].fouls, stats[1].fouls],
      ]
        .map(
          (row) =>
            "<div><strong>" +
            row[1] +
            "</strong><span>" +
            row[0] +
            "</span><strong>" +
            row[2] +
            "</strong></div>",
        )
        .join("") +
      '</div><p class="subtitle">Match: ' +
      time(s.config.duration + (s.extra ? 60 : 0)) +
      " · xG is a game-specific estimate.</p>" +
      button(
        "rematch",
        rematchRequested ? "Waiting for opponent…" : "Play rematch",
        "primary",
      ) +
      (online ? button("lobby", "Return to lobby") : "") +
      button("menu", "Main menu"),
  );
  bind("rematch", () => {
    if (online) {
      net?.send({ type: "rematch" });
      rematchRequested = !rematchRequested;
      showResults();
    } else beginOffline(new Match(s.config));
    track("rematch_started");
  });
  bind("lobby", () => net?.send({ type: "lobby" }));
  bind("menu", showMenu);
}
function updateHUD(s: State) {
  const score = byId("score");
  if (!score) return;
  score.textContent = s.score[0] + " : " + s.score[1];
  for (const t of [0, 1] as const) {
    const e = byId("team" + t)!;
    e.textContent = teams[s.config.kits[t]].short;
    e.style.borderColor = teams[s.config.kits[t]].color;
  }
  byId("clock")!.textContent = s.config.training
    ? "TRAINING"
    : time(Math.ceil(s.time));
  const p = s.players[s.selected[team]];
  byId("player-label")!.textContent =
    (p.role === "GK"
      ? "GOALKEEPER"
      : p.role === "DF"
        ? "DEFENDER"
        : p.role === "MF"
          ? "MIDFIELDER"
          : "FORWARD") +
    " · " +
    ((p.id % 5) + 1);
  byId("stamina")!.style.width = p.stamina * 100 + "%";
  byId("power")!.style.width = p.charge * 100 + "%";
  byId("power-wrap")!.style.opacity = p.charge > 0 ? "1" : "0";
  byId("connection")!.textContent = online
    ? net?.connected
      ? net.ping
        ? net.ping + " ms"
        : "LIVE"
      : networkStatus || "Reconnecting…"
    : "OFFLINE";
  if (s.eventId !== lastEvent) {
    lastEvent = s.eventId;
    const e = byId("event")!;
    e.textContent = s.event === "PLAY" ? "" : s.event;
    e.classList.toggle("big", s.event === "GOAL!");
    timer = performance.now() + 1500;
    sound.event(s.event);
  }
  if (performance.now() > timer) byId("event")!.textContent = "";
  const radar = byId<HTMLCanvasElement>("radar"),
    ctx = radar?.getContext("2d");
  if (ctx && radar) {
    const w = radar.width,
      h = radar.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#122b24c9";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#83a08c";
    ctx.lineWidth = 1;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.beginPath();
    ctx.moveTo(w / 2, 4);
    ctx.lineTo(w / 2, h - 4);
    ctx.stroke();
    for (const p of s.players) {
      ctx.fillStyle = teams[s.config.kits[p.team]].color;
      ctx.beginPath();
      ctx.arc(
        clamp((p.x + 26) / 52, 0, 1) * (w - 8) + 4,
        clamp((p.z + 17) / 34, 0, 1) * (h - 8) + 4,
        p.id === s.selected[team] ? 5 : 3,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(
      ((s.ball.x + 26) / 52) * (w - 8) + 4,
      ((s.ball.z + 17) / 34) * (h - 8) + 4,
      3,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
}
function frame(now: number) {
  const dt = Math.min(0.12, (now - previous) / 1000);
  previous = now;
  accumulator += dt;
  frames++;
  if (now - lastFps > 1000) {
    fps = (frames / (now - lastFps)) * 1000;
    frames = 0;
    lastFps = now;
    document.body.dataset.fps = fps.toFixed(1);
  }
  const gameplay = screen === "game" || screen === "waiting-practice";
  while (accumulator >= DT) {
    accumulator -= DT;
    if (gameplay) {
      if (match && (!paused || screen === "waiting-practice")) {
        match.step([controls.read(), null]);
        state = match.state;
        if (state.phase === "fulltime" && !ended) finish();
      } else if (online && screen === "game") {
        const i = controls.read();
        net?.send({ type: "input", input: i });
        pending.push(i);
        pending = pending.slice(-12);
        if (display && display.phase === "playing")
          movePlayer(display.players[display.selected[team]], i);
      }
    } else if (screen === "menu" || !state) {
      demo.step([null, null]);
      if (demo.state.phase === "fulltime") demo = new Match();
    }
  }
  const rendered = gameplay
    ? display || state || demo.state
    : state || demo.state;
  renderer.render(rendered, team, dt, !gameplay);
  if (gameplay && state) updateHUD(state);
  requestAnimationFrame(frame);
}
const invite = new URL(location.href).searchParams.get("room");
track("game_loaded");
showMenu();
if (invite && !offlinePreview) {
  track("invite_opened");
  showFriends(invite);
  startNetwork("join", invite);
}
void platform.initialise().then(() => {
  const portalInvite = platform.inviteCode();
  if (!offlinePreview && !invite && portalInvite && screen === "menu") {
    track("invite_opened");
    showFriends(portalInvite);
    startNetwork("join", portalInvite);
  }
});
requestAnimationFrame(frame);
