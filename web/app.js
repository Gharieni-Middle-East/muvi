// muve — frontend logic. Talks to Python via window.pywebview.api.*
// Falls back to a local mock so the UI is previewable in a plain browser too.

const el = (id) => document.getElementById(id);

// --------------------------------------------------------------- API bridge --
const MockApi = (() => {
  const state = {
    playing: false, play_busy: false, volume: 0.70, vibration: 0.28, highpass_hz: 200, cutoff_hz: 200, position: 0,
    speaker_route: "headphones", vibration_mode: "haptics", output_layout: null,
    live_mode: null,
    device_name: { name: "DESKTOP-7Q2K1LM", next_name: "DESKTOP-7Q2K1LM", target: "MuVi", ok: false, restart_needed: false, supported: true },
    zone_enabled: { head: true, upper: true, mid: true, legs: true },
    audio_muted: false,
    vibration_muted: false,
    live_input: {
      ready: true,
      mode: "cable",
      capture_name: "CABLE Output",
      message: "Bluetooth ready — play music on the phone, then press Play",
    },
    track: { title: "Weightless", artist: "Marconi Union", album: "Ambient Transmissions", duration: 486, artwork: "assets/artwork.svg" },
    bluetooth: {
      connected_id: null, connecting_id: null, scanning: false,
      discovering: false, pairing_id: null, pair_stage: null, waiting_id: null, waiting_kind: null,
      forgetting: false, error: null, supported: false,
    },
    media: { ok: true, can_seek: true, can_prev: true, can_next: true },
    demo: { available: true, error: null },
    hardware: {
      gigaport_connected: true,
      gigaport_count: 1,
      gigaport_name: "GIGAPORT eX",
      codec_connected: false,
      codec_name: null,
      headphones_kind: null,
      roles_flipped: false,
      can_swap_gigaports: false,
      battery_percent: 72,
      charging: false,
      battery_available: true,
    },
    devices: [],
    nearby_devices: [],
    haptic_cal: {
      master_gain_db: 0, channel_gain_db: [0, 0, 0, 0, 0, 0, 0, 0],
      channel_enabled: [true, true, true, true, true, true, true, true],
      channel_labels: [["Head", "Left"], ["Head", "Right"], ["Upper back", "Left"], ["Upper back", "Right"],
        ["Mid back", "Left"], ["Mid back", "Right"], ["Legs", "Left"], ["Legs", "Right"]],
      parts: ["Head", "Neck", "Shoulders", "Upper back", "Mid back", "Lower back", "Seat", "Legs", "Thighs", "Calves", "Feet", "Arms"],
      sides: ["Left", "Right", "Center"],
    },
    haptic_cal_dirty: false,
    haptic_cal_error: null,
    calibrating: null,
    calibration_busy: false,
  };
  let savedCal = JSON.parse(JSON.stringify(state.haptic_cal));
  let last = performance.now();
  const snap = () => {
    const now = performance.now();
    if (state.playing && state.live_mode === "demo") {
      state.position = Math.min(state.track.duration || 30, state.position + (now - last) / 1000);
    } else if (state.media.ok) {
      state.position = Math.min(state.track.duration, state.position + (now - last) / 1000);
    }
    last = now;
    // Fake per-zone shaker levels so the visualization previews in a browser.
    const t = now / 1000;
    state.zone_rms = state.playing
      ? {
          head: 0.10 + 0.09 * Math.abs(Math.sin(t * 1.3)),
          upper: 0.10 + 0.09 * Math.abs(Math.sin(t * 1.7 + 1)),
          mid: 0.10 + 0.09 * Math.abs(Math.sin(t * 2.1 + 2)),
          legs: 0.10 + 0.09 * Math.abs(Math.sin(t * 0.9 + 3)),
          left: state.volume * (0.14 + 0.13 * Math.abs(Math.sin(t * 1.5 + 4))),
          right: state.volume * (0.14 + 0.13 * Math.abs(Math.sin(t * 1.1 + 5))),
        }
      : { head: 0, upper: 0, mid: 0, legs: 0, left: 0, right: 0 };
    return JSON.parse(JSON.stringify(state));
  };
  return {
    get_state: async () => snap(),
    toggle_play: async () => {
      if (state.playing && state.live_mode === "demo") {
        state.playing = false;
        state.live_mode = null;
      } else {
        state.playing = !state.playing;
        state.live_mode = state.playing ? "cable" : null;
      }
      last = performance.now();
      return snap();
    },
    list_programs: async () => ({
      dir: "C:\\kiosk_launcher\\programs", found: true, error: null,
      categories: [
        { title: "WELLNESS - Elements", programs: [
          { id: "air", title: "Air", artist: "Debrie - Zeller", duration: 600, artwork: "" },
          { id: "water", title: "Water", artist: "Debrie - Zeller", duration: 600, artwork: "" },
        ] },
        { title: "MASSAGE - De-Stress", programs: [
          { id: "siesta", title: "Siesta", artist: "AURASENS", duration: 616, artwork: "" },
        ] },
      ],
    }),
    select_program: async (id) => {
      const names = { air: ["Air", "Debrie - Zeller", 600], water: ["Water", "Debrie - Zeller", 600], siesta: ["Siesta", "AURASENS", 616] };
      const n = names[id];
      if (state.playing && state.live_mode === "demo" && (state.program || {}).id !== id) { state.playing = false; state.live_mode = null; }
      state.program = n ? { id, title: n[0], artist: n[1], duration: n[2] } : { id: "demo", title: "Demo", artist: "MUVI test track", duration: 30 };
      return snap();
    },
    toggle_demo_play: async () => {
      const on = !(state.playing && state.live_mode === "demo");
      state.playing = on;
      state.live_mode = on ? "demo" : null;
      if (on) {
        const p = state.program || { title: "Demo", artist: "MUVI test track", duration: 30 };
        state.track = {
          title: p.title, artist: p.artist, album: "",
          duration: p.duration || 30, artwork: "assets/artwork.svg",
        };
        state.position = 0;
        state.media = { ok: true, can_seek: true, can_prev: true, can_next: true, via: "demo" };
      }
      last = performance.now();
      return snap();
    },
    seek: async (s) => { state.position = Math.max(0, Math.min(state.track.duration, s)); return snap(); },
    previous_track: async () => { state.position = 0; return snap(); },
    set_active_page: async (page) => {
      state.active_page = page;
      if (page === "aux") { state.playing = true; state.live_mode = "aux"; state.capture_name = "Line (USB Audio CODEC)"; }
      else if (state.live_mode === "aux") { state.playing = false; state.live_mode = null; }
      if (page !== "programs" && state.live_mode === "demo") { state.playing = false; state.live_mode = null; }
      return snap();
    },
    unlock_advanced: async (pw) => {
      state.advanced_unlocked = pw === "preview";
      state.advanced_error = state.advanced_unlocked ? null : "Wrong password.";
      return snap();
    },
    lock_advanced: async () => { state.advanced_unlocked = false; return snap(); },
    set_haptic_style: async (dyn, lay) => {
      if (dyn) state.haptic_dynamics = dyn;
      if (lay) state.haptic_layout = lay;
      return snap();
    },
    set_bluetooth_name: async () => { state.device_name = { ...state.device_name, next_name: "MuVi", restart_needed: true }; return snap(); },
    restart_tablet: async () => snap(),
    media_play_pause: async () => { state.live_paused = !state.live_paused; return snap(); },
    next_track: async () => { state.position = 0; if (state.live_mode !== "demo") state.track.title = "Next Track"; return snap(); },
    set_volume: async (v) => {
      state.volume = v;
      state.audio_muted = Number(v) <= 0;
      return snap();
    },
    set_vibration: async (v) => {
      state.vibration = v;
      state.vibration_muted = Number(v) <= 0;
      return snap();
    },
    set_zone_enabled: async (zone, enabled) => {
      const k = String(zone).toLowerCase();
      if (state.zone_enabled[k] !== undefined) state.zone_enabled[k] = Boolean(enabled);
      if (enabled) state.vibration_muted = false;
      return snap();
    },
    set_audio_muted: async (muted) => {
      state.audio_muted = Boolean(muted);
      return snap();
    },
    set_vibration_muted: async (muted) => {
      state.vibration_muted = Boolean(muted);
      return snap();
    },
    set_highpass_hz: async (v) => { state.highpass_hz = v; state.cutoff_hz = v; return snap(); },
    set_speaker_route: async (route) => {
      state.speaker_route = ["secondary", "both"].includes(route) ? route : "headphones";
      return snap();
    },
    set_vibration_mode: async (mode) => {
      state.vibration_mode =
        mode === "stereo" ? "stereo" : mode === "zones" ? "zones" : "haptics";
      return snap();
    },
    get_audio_settings: async () => ({
      ok: true,
      backend: "wasapi/wdm-ks",
      asio_enabled: false,
      active: state.playing,
      output_layout: state.output_layout || "single",
      selected_vibration_index: null,
      selected_audio_index: null,
      devices: [],
      warnings: [],
      auto_pick_ok: true,
      auto_pick_error: null,
    }),
    refresh_audio_devices: async () => MockApi.get_audio_settings(),
    set_output_devices: async () => snap(),
    swap_gigaport_roles: async () => {
      state.hardware.roles_flipped = !state.hardware.roles_flipped;
      state.hardware.can_swap_gigaports = true;
      state.hardware.gigaport_count = 2;
      if (state.hardware.roles_flipped) {
        state.hardware.gigaport_name = "GIGAPORT eX (B)";
        state.hardware.codec_name = "GIGAPORT eX (A)";
      } else {
        state.hardware.gigaport_name = "GIGAPORT eX (A)";
        state.hardware.codec_name = "GIGAPORT eX (B)";
      }
      state.hardware.headphones_kind = "gigaport";
      state.hardware.codec_connected = true;
      return snap();
    },
    scan_bluetooth: async () => {
      state.bluetooth.scanning = true;
      state.bluetooth.discovering = true;
      state.nearby_devices = [];
      setTimeout(() => {
        state.bluetooth.scanning = false;
        state.bluetooth.discovering = false;
        state.nearby_devices = [
          { id: "demo-nearby", name: "Demo Phone", profile: "Nearby — tap Pair", paired: false, nearby: true, can_pair: true, kind: "phone" },
        ];
      }, 900);
      return snap();
    },
    discover_nearby: async () => MockApi.scan_bluetooth(),
    pair_device: async (id) => {
      state.bluetooth.pairing_id = id;
      state.bluetooth.pair_stage = "confirm";
      setTimeout(() => { state.bluetooth.pair_stage = "audio"; }, 1200);
      setTimeout(() => {
        state.bluetooth.pairing_id = null;
        state.bluetooth.pair_stage = null;
        state.nearby_devices = [];
        state.devices = [{ id: "demo-paired", name: "Demo Phone", profile: "Paired - tap Connect", paired: true, audio_ready: true, kind: "phone" }];
        MockApi.connect_device("demo-paired");
      }, 2400);
      return snap();
    },
    open_bluetooth_settings: async () => {
      state.bluetooth.error = "Fallback Settings opened.";
      return snap();
    },
    connect_device: async (id) => {
      state.bluetooth.connecting_id = id;
      setTimeout(() => {
        state.bluetooth.connecting_id = null;
        state.bluetooth.connected_id = id;
      }, 900);
      return snap();
    },
    disconnect_device: async () => {
      state.bluetooth.connected_id = null;
      state.bluetooth.connecting_id = null;
      state.playing = false;
      state.live_mode = null;
      return snap();
    },
    forget_device: async (id) => {
      state.bluetooth.forgetting = true;
      setTimeout(() => {
        state.bluetooth.forgetting = false;
        state.bluetooth.connected_id = null;
        state.devices = (state.devices || []).filter((d) => d.id !== id);
        state.bluetooth.error = "Device forgotten from Windows.";
      }, 700);
      return snap();
    },
    forget_all_devices: async () => {
      state.bluetooth.forgetting = true;
      setTimeout(() => {
        state.bluetooth.forgetting = false;
        state.bluetooth.connected_id = null;
        state.devices = [];
        state.bluetooth.error = "Forgot all paired Bluetooth devices from Windows.";
      }, 900);
      return snap();
    },
    clear_bluetooth_alert: async () => {
      state.bluetooth.alert = null;
      return snap();
    },
    set_haptic_master: async (db) => {
      state.haptic_cal.master_gain_db = Math.max(-20, Math.min(20, Number(db)));
      state.haptic_cal_dirty = true;
      return snap();
    },
    set_haptic_channel: async (ch, gain_db = null, enabled = null, part = null, side = null) => {
      const i = Number(ch) - 1;
      if (i < 0 || i > 7) return snap();
      const c = state.haptic_cal;
      if (gain_db !== null) c.channel_gain_db[i] = Math.max(-30, Math.min(12, Number(gain_db)));
      if (enabled !== null) c.channel_enabled[i] = Boolean(enabled);
      c.channel_labels[i] = [part || c.channel_labels[i][0], side || c.channel_labels[i][1]];
      state.haptic_cal_dirty = true;
      return snap();
    },
    save_haptic_calibration: async () => {
      savedCal = JSON.parse(JSON.stringify(state.haptic_cal));
      state.haptic_cal_dirty = false;
      return snap();
    },
    revert_haptic_calibration: async () => {
      state.haptic_cal = JSON.parse(JSON.stringify(savedCal));
      state.haptic_cal_dirty = false;
      return snap();
    },
    haptic_test: async (ch = null) => {
      state.calibrating = ch === null ? null : Number(ch);
      return snap();
    },
  };
})();

let api = MockApi;
function bindApi() {
  if (window.pywebview && window.pywebview.api) api = window.pywebview.api;
}

// ----------------------------------------------------------------- helpers --
const fmtTime = (s) => {
  s = Math.max(0, Math.floor(Number(s) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  return `${m}:${String(sec).padStart(2, "0")}`;
};
const deviceIcon = (kind) =>
  kind === "laptop"
    ? '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M2 20h20" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
    : '<svg viewBox="0 0 24 24"><rect x="7" y="2" width="10" height="20" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M11 18h2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

let seeking = false;
let demoSeeking = false;
let playClickLock = false;
let demoPlayClickLock = false;
let lastState = { playing: false };
let lastDevicesSig = "";
let lastNearbySig = "";
let lastBtAlert = "";

// Bass cutoff UI: 0% = deepest (40 Hz), 100% = brightest (250 Hz). Default 76% ≈ 200 Hz.
const CUTOFF_HZ_MIN = 40;
const CUTOFF_HZ_MAX = 250;
const pctToCutoffHz = (pct) =>
  CUTOFF_HZ_MIN + (Math.max(0, Math.min(100, Number(pct))) / 100) * (CUTOFF_HZ_MAX - CUTOFF_HZ_MIN);
const cutoffHzToPct = (hz) =>
  Math.round(
    (100 * (Math.max(CUTOFF_HZ_MIN, Math.min(CUTOFF_HZ_MAX, Number(hz))) - CUTOFF_HZ_MIN) /
      (CUTOFF_HZ_MAX - CUTOFF_HZ_MIN))
  );

function isDemoPlaying(s) {
  return Boolean(s && s.playing && s.live_mode === "demo");
}
function isLivePlaying(s) {
  return Boolean(s && s.playing && s.live_mode !== "demo");
}

// ------------------------------------------------- shaker visualization --
// 8 shakers over the bed image. Each row of 2 shakers shares one signal
// (zone_rms from the engine): head, upper back, mid back, legs.
//
// VIZ_EDIT_MODE = true  → shakers are always visible and draggable; the
// current positions are shown bottom-left as ready-to-paste VIZ_ZONES lines
// and saved in localStorage. Set to false once positions are final.
const VIZ_EDIT_MODE = false;
const VIZ_POS_KEY = "muvi-shaker-positions-v2";  // v2: % of assets/bed.png (544x767)

const VIZ_ZONES = [
  { key: "audioL", zone: "left",  x: 39.6, y: 13.8, color: "#EE82EE" },
  { key: "audioR", zone: "right", x: 57.4, y: 13.8, color: "#EE82EE" },
  { key: "headL",  zone: "head",  x: 40.1, y: 27.0, color: "#008000" },
  { key: "headR",  zone: "head",  x: 56.1, y: 26.7, color: "#008000" },
  { key: "upperL", zone: "upper", x: 40.5, y: 44.4, color: "#FFFF00" },
  { key: "upperR", zone: "upper", x: 56.8, y: 44.3, color: "#FFFF00" },
  { key: "midL",   zone: "mid",   x: 39.4, y: 58.9, color: "#FFA500" },
  { key: "midR",   zone: "mid",   x: 57.4, y: 58.7, color: "#FFA500" },
  { key: "legL",   zone: "legs",  x: 41.8, y: 80.2, color: "#FF0000" },
  { key: "legR",   zone: "legs",  x: 56.3, y: 80.1, color: "#FF0000" },
  // Stereo audio channels (speakers) — driven by the music itself.
 
];

const VIB_ZONE_UI = [
  { key: "head", label: "Head", color: "#008000" },
  { key: "upper", label: "Upper back", color: "#FFFF00" },
  { key: "mid", label: "Mid back", color: "#FFA500" },
  { key: "legs", label: "Legs", color: "#FF0000" },
];

const zoneMuteOnSvg =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9v6h4l5 5V4L9 9H5z" fill="currentColor"/><path d="M17 8a5 5 0 010 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const zoneMuteOffSvg =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9v6h4l5 5V4L9 9H5z" fill="currentColor"/><path d="M23 3L3 23" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

function buildVibZoneRows(containerId) {
  const container = el(containerId);
  if (!container || container.dataset.built) return;
  container.dataset.built = "1";
  VIB_ZONE_UI.forEach((z) => {
    const row = document.createElement("div");
    row.className = "vib-zone-row";
    row.dataset.zone = z.key;
    const dot = document.createElement("span");
    dot.className = "vib-zone-dot";
    dot.style.backgroundColor = z.color;
    dot.style.color = z.color;
    const label = document.createElement("span");
    label.className = "vib-zone-label";
    label.textContent = z.label;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "zone-mute-btn";
    btn.dataset.zone = z.key;
    btn.title = `Mute ${z.label} vibration`;
    const iconOn = document.createElement("span");
    iconOn.className = "zone-mute-icon icon-on";
    iconOn.innerHTML = zoneMuteOnSvg;
    const iconOff = document.createElement("span");
    iconOff.className = "zone-mute-icon icon-off";
    iconOff.innerHTML = zoneMuteOffSvg;
    btn.appendChild(iconOn);
    btn.appendChild(iconOff);
    btn.addEventListener("click", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const nextEnabled = btn.classList.contains("muted");
      if (api.set_zone_enabled) {
        render(await api.set_zone_enabled(z.key, nextEnabled));
      }
    });
    row.appendChild(dot);
    row.appendChild(label);
    row.appendChild(btn);
    container.appendChild(row);
  });
}

function renderHeadphonesMute(s) {
  const muted = Boolean(s.audio_muted);
  ["headphonesMuteBtn", "demoHeadphonesMuteBtn"].forEach((id) => {
    const btn = el(id);
    if (!btn) return;
    const stateKey = muted ? "1" : "0";
    if (btn.dataset.muteState === stateKey) return;
    btn.dataset.muteState = stateKey;
    btn.classList.toggle("muted", muted);
    btn.title = muted ? "Unmute audio" : "Mute audio";
    btn.setAttribute("aria-label", btn.title);
  });
}

function renderVibrationMute(s) {
  const muted = Boolean(s.vibration_muted);
  ["vibrationMuteBtn", "demoVibrationMuteBtn"].forEach((id) => {
    const btn = el(id);
    if (!btn) return;
    const stateKey = muted ? "1" : "0";
    if (btn.dataset.muteState === stateKey) return;
    btn.dataset.muteState = stateKey;
    btn.classList.toggle("muted", muted);
    btn.title = muted ? "Unmute vibration" : "Mute vibration";
    btn.setAttribute("aria-label", btn.title);
  });
}

function renderVibZoneRows(s) {
  const enabled = s.zone_enabled || {};
  const vibMuted = Boolean(s.vibration_muted);
  ["vibZoneRows", "demoVibZoneRows"].forEach((id) => {
    const container = el(id);
    if (!container) return;
    container.classList.toggle("all-muted", vibMuted);
    container.querySelectorAll(".vib-zone-row").forEach((row) => {
      const zone = row.dataset.zone;
      const on = Boolean(enabled[zone]) && !vibMuted;
      row.classList.toggle("muted", !on);
      const btn = row.querySelector(".zone-mute-btn");
      if (!btn) return;
      const stateKey = `zone:${zone}:${Boolean(enabled[zone])}:vm:${vibMuted}`;
      if (btn.dataset.zoneState === stateKey) return;
      btn.dataset.zoneState = stateKey;
      btn.classList.toggle("muted", !Boolean(enabled[zone]));
      const label = VIB_ZONE_UI.find((z) => z.key === zone)?.label || zone;
      btn.title = enabled[zone] ? `Mute ${label} vibration` : `Enable ${label} vibration`;
      btn.setAttribute("aria-label", btn.title);
    });
  });
  renderHeadphonesMute(s);
  renderVibrationMute(s);
}

function loadVizPositions() {
  if (!VIZ_EDIT_MODE) return {};
  try {
    return JSON.parse(localStorage.getItem(VIZ_POS_KEY) || "{}") || {};
  } catch (e) {
    return {};
  }
}

function vizPosition(z) {
  const saved = loadVizPositions()[z.key];
  return saved ? { x: saved.x, y: saved.y } : { x: z.x, y: z.y };
}

function setShakerPosition(key, x, y) {
  vizInstances.forEach((shakers) =>
    shakers.forEach((sh) => {
      if (sh.key === key) {
        sh.wrap.style.left = `${x}%`;
        sh.wrap.style.top = `${y}%`;
      }
    })
  );
  const pos = loadVizPositions();
  pos[key] = { x, y };
  try { localStorage.setItem(VIZ_POS_KEY, JSON.stringify(pos)); } catch (e) {}
  updateVizDump();
}

function updateVizDump() {
  if (!VIZ_EDIT_MODE) return;
  let dump = document.getElementById("vizPosDump");
  if (!dump) {
    dump = document.createElement("pre");
    dump.id = "vizPosDump";
    dump.className = "viz-pos-dump";
    document.body.appendChild(dump);
  }
  dump.textContent =
    "EDIT MODE — drag the glowing dots. Paste into VIZ_ZONES:\n" +
    VIZ_ZONES.map((z) => {
      const p = vizPosition(z);
      const key = `"${z.key}",`.padEnd(9);
      return `{ key: ${key} zone: "${z.zone}", x: ${p.x.toFixed(1)}, y: ${p.y.toFixed(1)}, color: "${z.color}" },`;
    }).join("\n");
}

function makeDraggable(sh, container) {
  const hit = document.createElement("div");
  hit.className = "shaker-hit";
  sh.wrap.appendChild(hit);
  let dragging = false;
  hit.addEventListener("pointerdown", (e) => {
    dragging = true;
    e.preventDefault();
    try { hit.setPointerCapture(e.pointerId); } catch (err) {}
  });
  hit.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const rect = container.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setShakerPosition(sh.key, x, y);
  });
  const end = () => { dragging = false; };
  hit.addEventListener("pointerup", end);
  hit.addEventListener("pointercancel", end);
}

const hexToRgb = (hex) => {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || "");
  if (!m) return { r: 160, g: 228, b: 255 };
  return { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) };
};

const vizInstances = [];

function buildViz(container) {
  const shakers = VIZ_ZONES.map((z) => {
    const wrap = document.createElement("div");
    wrap.className = "shaker";
    const pos = vizPosition(z);
    wrap.style.left = `${pos.x}%`;
    wrap.style.top = `${pos.y}%`;
    const rings = [];
    for (let i = 0; i < 3; i++) {
      const ring = document.createElement("div");
      ring.className = "shaker-ring";
      ring.style.setProperty("--wave-alpha", i === 0 ? "1" : "0");
      wrap.appendChild(ring);
      rings.push(ring);
    }
    const core = document.createElement("div");
    core.className = "shaker-core";
    wrap.appendChild(core);
    container.appendChild(wrap);
    const sh = {
      key: z.key,
      zone: z.zone,
      rgb: hexToRgb(z.color),
      wrap,
      rings,
      core,
      level: 0,
      waveAlpha: [1, 0, 0],
      playbackRate: 1,
    };
    if (VIZ_EDIT_MODE) makeDraggable(sh, container);
    return sh;
  });
  vizInstances.push(shakers);
}

function initViz() {
  ["npViz", "demoViz"].forEach((id) => {
    const c = el(id);
    if (c) buildViz(c);
  });
  updateVizDump();
}

// Engine RMS (~0–0.3 typical) → 0..1 wave intensity.
// Steep at the low end so quiet/mid signals still produce visible waves.
function rmsToIntensity(rms) {
  const v = Math.max(0, Number(rms) || 0);
  return Math.max(0, Math.min(1, Math.pow(v * 5, 0.5)));
}

function applyShaker(sh) {
  // Edit mode keeps every shaker visible so it can be dragged while idle.
  let t = Math.max(0, Math.min(1, sh.level));
  if (VIZ_EDIT_MODE) t = Math.max(t, 0.3);
  const sizeT = t;
  const { r, g, b } = sh.rgb;
  sh.wrap.style.opacity = VIZ_EDIT_MODE || t > 0.02 ? "1" : "0";
  const st = sh.wrap.style;

  // Keep the display clean when every channel is strong: one wave normally,
  // at most two above 75%, and never a third simultaneous wave.
  const waveTarget = [1, t >= 0.75 ? 1 : 0, 0];
  sh.waveAlpha = sh.waveAlpha.map((a, i) => a + (waveTarget[i] - a) * 0.28);
  sh.rings.forEach((ring, i) => {
    ring.style.setProperty("--wave-alpha", sh.waveAlpha[i].toFixed(3));
  });

  // Speed via playbackRate — does not restart the CSS animation.
  // ~0.65x at quiet → ~1.3x at full signal. Combined with the shorter
  // animation lifetime, stopped zones clear before another zone takes over.
  const rate = 0.65 + t * 0.65;
  if (Math.abs(rate - sh.playbackRate) > 0.03) {
    sh.playbackRate = rate;
    try {
      sh.wrap.getAnimations({ subtree: true }).forEach((anim) => {
        anim.playbackRate = rate;
      });
    } catch (e) {}
  }

  // Size via scale (not width/height) so the ripple stays locked on center.
  st.setProperty("--ring-scale", (0.25 + sizeT * 0.65).toFixed(3));
  st.setProperty("--ring-color", `rgba(${r},${g},${b},${(0.38 + t * 0.42).toFixed(3)})`);
  st.setProperty("--glow", `${(8 + t * 20).toFixed(1)}px`);
  st.setProperty("--glow-color", `rgba(${r},${g},${b},${(0.16 + t * 0.34).toFixed(3)})`);
  st.setProperty("--core-scale", (0.45 + sizeT * 0.45).toFixed(3));
  st.setProperty("--core-a", `rgba(${r},${g},${b},${(0.72 + t * 0.28).toFixed(3)})`);
  st.setProperty("--core-b", `rgba(${r},${g},${b},0)`);
}

function updateViz(s) {
  const playing = Boolean(s && s.playing);
  const zoneRms = s && s.zone_rms;
  const zoneEnabled = s && s.zone_enabled;
  const audioMuted = Boolean(s && s.audio_muted);
  const vibMuted = Boolean(s && s.vibration_muted);
  vizInstances.forEach((shakers) =>
    shakers.forEach((sh) => {
      let rms = 0;
      if (playing) {
        // Older backends don't send zone_rms — fall back to overall input level.
        rms = zoneRms ? zoneRms[sh.zone] : Number(s.input_rms || 0);
        if (sh.zone === "left" || sh.zone === "right") {
          if (audioMuted) rms = 0;
        } else if (vibMuted || (zoneEnabled && zoneEnabled[sh.zone] === false)) {
          rms = 0;
        }
      }
      const target = rmsToIntensity(rms);
      // Gentle attack/release so wave size drifts instead of jumping,
      // but drop quickly to zero when the signal goes fully silent.
      const rate = target > sh.level ? 0.4 : target < 0.02 ? 0.7 : 0.25;
      sh.level += (target - sh.level) * rate;
      if (target === 0 && sh.level < 0.03) sh.level = 0;
      applyShaker(sh);
    })
  );
}

const busyIcon = '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2" opacity="0.35"/><path d="M12 4a8 8 0 0 1 8 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
const pauseIcon = '<path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/>';
const playIconSvg = '<path d="M8 5v14l11-7z" fill="currentColor"/>';

const statusIconNowPlaying =
  '<svg viewBox="0 0 24 24"><path d="M9 18V5l12-2v13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6" cy="18" r="2.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="18" cy="16" r="2.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
const statusIconDemo =
  '<svg viewBox="0 0 24 24"><path d="M12 3v10M8 7l4-4 4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><rect x="4" y="14" width="16" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
const statusIconBluetooth =
  '<svg viewBox="0 0 24 24"><path d="M7 7l10 10-5 4V3l5 4L7 17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const statusIconIdle =
  '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

// Pages (sidebar) and the screen each one shows. Every page owns its sound source
// (main.py set_active_page): AUX plays only on the AUX page, a program only on Programs.
//   bluetooth -> device list, or the player once a phone is connected
//   aux       -> the player (AUX input)
//   programs  -> program grid, or a program's player (Demo)
//   settings  -> Settings, or Wi-Fi
let currentNav = "bluetooth";
const subView = { programs: "programs", settings: "settings" };
let shownScreen = "bluetooth";

function screenForNav(nav, s) {
  if (nav === "bluetooth") return s && s.bluetooth && s.bluetooth.connected_id ? "now-playing" : "bluetooth";
  if (nav === "aux") return "now-playing";
  if (nav === "programs") return subView.programs;
  return subView.settings;
}

function applyScreen() {
  // Not activated yet: only the activation steps (activation.js).
  const forced = typeof activationScreenId === "function" ? activationScreenId() : null;
  const id = forced || screenForNav(currentNav, lastState);
  document.querySelectorAll(".nav-item").forEach((x) => x.classList.toggle("active", x.dataset.screen === currentNav));
  if (id === shownScreen || !el(`screen-${id}`)) return;
  document.querySelectorAll(".screen").forEach((sc) => sc.classList.remove("active"));
  el(`screen-${id}`).classList.add("active");
  shownScreen = id;
}

function setNav(nav) {
  const prev = currentNav;
  currentNav = nav;
  applyScreen();
  if (prev !== nav) {
    // Leaving Settings locks Advanced settings again.
    if (prev === "settings" && lastState && lastState.advanced_unlocked && api.lock_advanced) {
      Promise.resolve(api.lock_advanced()).then(render).catch(() => {});
    }
    if (api.set_active_page) Promise.resolve(api.set_active_page(nav)).then(render).catch(() => {});
    // Programs copied onto the tablet appear without a restart.
    if (nav === "programs" && subView.programs === "programs") buildPrograms();
  }
}

// Also accepts the older screen names used around the app (now-playing, demo, wifi).
function navigateToScreen(target) {
  if (target === "now-playing") return setNav(currentNav === "aux" ? "aux" : "bluetooth");
  if (target === "demo") { subView.programs = "demo"; return setNav("programs"); }
  if (target === "programs") { subView.programs = "programs"; return setNav("programs"); }
  if (target === "wifi") { subView.settings = "wifi"; return setNav("settings"); }
  if (target === "settings") { subView.settings = "settings"; return setNav("settings"); }
  if (target === "bluetooth" || target === "aux") return setNav(target);
}

// ------------------------------------------------------------------ programs --
// Programs page. Demo first, then the Aurasens programs copied to the tablet
// (main.py list_programs, grouped by category). Each card: square artwork, title and
// artist · length below; tap opens the player for that program (Play starts it).
const DEMO_PROGRAM = { id: "demo", title: "Demo", artist: "MUVI test track", duration: 0, artwork: "assets/program-demo.svg" };

function escHtml(v) {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function programCard(p) {
  const li = document.createElement("li");
  const art = p.artwork || "assets/program-demo.svg";
  const sub = [p.artist, Number(p.duration) > 0 ? fmtTime(p.duration) : ""].filter(Boolean).join(" · ");
  li.innerHTML = `
    <button type="button" class="program-card" data-program="${escHtml(p.id)}">
      <span class="program-art"><img src="${escHtml(art)}" alt="" /><span class="program-playing" hidden>Playing</span></span>
      <span class="program-title">${escHtml(p.title)}</span>
      ${sub ? `<span class="program-sub">${escHtml(sub)}</span>` : ""}
    </button>`;
  li.querySelector("button").addEventListener("click", async () => {
    if (api.select_program) {
      try { render(await api.select_program(p.id)); } catch (_) { /* keep the old selection */ }
    }
    navigateToScreen("demo");
  });
  return li;
}

async function buildPrograms() {
  const grid = el("programGrid");
  if (!grid) return;
  let cat = { categories: [] };
  if (api.list_programs) {
    try { cat = (await api.list_programs()) || cat; } catch (_) { /* Demo only */ }
  }
  grid.innerHTML = "";
  grid.appendChild(programCard(DEMO_PROGRAM));
  (cat.categories || []).forEach((c) => {
    const head = document.createElement("li");
    head.className = "program-category";
    head.textContent = c.title || "";
    grid.appendChild(head);
    (c.programs || []).forEach((p) => grid.appendChild(programCard(p)));
  });
  if (lastState) renderPrograms(lastState);
}

function renderPrograms(s) {
  const demoOn = Boolean(s && s.playing && s.live_mode === "demo");
  const playingId = demoOn ? ((s.program && s.program.id) || "demo") : null;
  document.querySelectorAll(".program-card").forEach((card) => {
    const badge = card.querySelector(".program-playing");
    if (badge) badge.hidden = card.dataset.program !== playingId;
  });
}

function shortCaptureName(name) {
  return String(name || "").replace(/\s*\[.*?\]\s*/g, "").trim();
}

// ------------------------------------------------------------------ render --
let lastHardwareSig = "";
let lastSettingsSig = "";

function setHwItem(rootId, connected, title) {
  const item = el(rootId);
  if (!item) return;
  item.classList.toggle("ok", connected);
  item.classList.toggle("bad", !connected);
  if (title) item.title = title;
}

function formatHwDeviceName(name, fallback) {
  const n = shortCaptureName(name);
  if (n) return n;
  return fallback || "Not detected";
}

function setHwDetailRow(rowId, connected, deviceName, inUse) {
  const row = el(rowId);
  const deviceEl = el(`${rowId}Device`);
  const statusEl = el(`${rowId}Status`);
  if (!row) return;
  row.classList.toggle("ok", connected && !inUse);
  row.classList.toggle("bad", !connected);
  row.classList.toggle("live", inUse);
  if (deviceEl) {
    deviceEl.textContent = connected ? deviceName : "Not detected";
  }
  if (statusEl) {
    if (inUse) {
      statusEl.textContent = "Playing";
      statusEl.className = "hw-detail-status live";
    } else if (connected) {
      statusEl.textContent = "Connected";
      statusEl.className = "hw-detail-status ok";
    } else {
      statusEl.textContent = "Not connected";
      statusEl.className = "hw-detail-status bad";
    }
  }
}

function renderSettingsStatus(hw, state) {
  if (!el("hwRowGigaport")) return;
  const flipped = Boolean(hw?.roles_flipped || state?.gigaport_roles_flipped);
  const canSwap = Boolean(hw?.can_swap_gigaports) || Number(hw?.gigaport_count || 0) >= 2;
  const sig = JSON.stringify({ hw, playing: Boolean(state?.playing), mode: state?.live_mode, flipped, canSwap });
  if (sig === lastSettingsSig) return;
  lastSettingsSig = sig;

  const playing = Boolean(state?.playing);
  const gOk = Boolean(hw?.gigaport_connected);
  const cOk = Boolean(hw?.codec_connected);
  const gCount = Number(hw?.gigaport_count || 0);
  let gName = formatHwDeviceName(hw?.gigaport_name, "Gigaport");
  if (gCount > 1) gName = `${gName} (${gCount} units)`;
  const cName = formatHwDeviceName(
    hw?.codec_name,
    hw?.headphones_kind === "gigaport" ? "Gigaport" : "USB Audio CODEC",
  );

  setHwDetailRow("hwRowGigaport", gOk, gName, playing && gOk);
  setHwDetailRow("hwRowCodec", cOk, cName, playing && cOk);
  // Second Gigaport plays headphones (CH1&2) and speakers (CH3&4); the UFO202 is the AUX input.
  const codecLabel = el("hwRowCodecLabel");
  if (codecLabel) {
    codecLabel.textContent = hw?.headphones_kind === "gigaport" ? "Headphones and speakers" : "Headphones";
  }
  const auxRow = el("hwRowAux");
  const auxShown = hw?.headphones_kind === "gigaport" || Boolean(hw?.aux_connected);
  if (auxRow) auxRow.hidden = !auxShown;
  if (auxShown) {
    const auxOk = Boolean(hw?.aux_connected);
    setHwDetailRow("hwRowAux", auxOk, formatHwDeviceName(hw?.aux_name, "USB Audio CODEC"),
      auxOk && state?.live_mode === "aux" && playing);
  }

  const swapCard = el("gigaportSwapCard");
  if (swapCard) swapCard.hidden = !canSwap;
  const swapBtn = el("swapGigaportsBtn");
  if (swapBtn) {
    swapBtn.textContent = flipped ? "Swap back" : "Swap";
  }
  const hint = el("gigaportSwapHint");
  if (hint) {
    hint.textContent = flipped
      ? "Roles swapped — vibration and headphones Gigaports are flipped."
      : "Swap which unit drives vibration vs headphones.";
  }

  const batRow = el("hwRowBattery");
  const batVisible = Boolean(hw?.battery_available);
  if (batRow) batRow.hidden = !batVisible;
  if (!batVisible) return;

  const pctNum = hw.battery_percent;
  const pct = pctNum != null ? `${pctNum}%` : "—";
  const charging = Boolean(hw.charging);
  const deviceEl = el("hwRowBatteryDevice");
  const statusEl = el("hwRowBatteryStatus");
  if (deviceEl) deviceEl.textContent = pct;
  if (statusEl) {
    statusEl.textContent = charging ? "Charging" : "On battery";
    statusEl.className = charging ? "hw-detail-status ok" : "hw-detail-status bad";
  }
  if (batRow) {
    batRow.classList.toggle("ok", charging);
    batRow.classList.toggle("bad", !charging);
    batRow.classList.remove("live");
  }
}

function renderHardwareStatus(hw, playing = false, state = null) {
  if (!hw) return;
  const sig = JSON.stringify(hw);
  if (sig !== lastHardwareSig) {
    lastHardwareSig = sig;
    lastSettingsSig = "";

    const gCount = Number(hw.gigaport_count || 0);
    const gTitle = hw.gigaport_connected
      ? `Gigaport · ${formatHwDeviceName(hw.gigaport_name, "connected")}${gCount > 1 ? ` (${gCount})` : ""}`
      : "Gigaport not detected";
    const cTitle = hw.codec_connected
      ? `Headphones · ${formatHwDeviceName(hw.codec_name, "connected")}`
      : "Headphones not detected";

    setHwItem("hwGigaport", hw.gigaport_connected, gTitle);
    setHwItem("hwCodec", hw.codec_connected, cTitle);

    const batVisible = Boolean(hw.battery_available);
    const batEl = el("hwBattery");
    if (batEl) batEl.hidden = !batVisible;
    if (batVisible) {
      const pctNum = hw.battery_percent;
      const pct = pctNum != null ? `${pctNum}%` : "—";
      const pctEl = el("hwBatteryPct");
      if (pctEl) pctEl.textContent = pct;
      const charging = Boolean(hw.charging);
      const batTitle = charging ? `Charging · ${pct}` : `Battery · ${pct}`;
      if (batEl) {
        batEl.classList.toggle("ok", charging);
        batEl.classList.toggle("bad", !charging);
        batEl.title = batTitle;
      }
    }
  }
  renderSettingsStatus(hw, state || lastState);
}

// Volume / Vibration / Bass depth snap to 2 % steps (step="2" in index.html).
const SLIDER_STEP = 2;
const snapPct = (pct) => Math.max(0, Math.min(100, Math.round(Number(pct) / SLIDER_STEP) * SLIDER_STEP));

// Bronze fill left of the slider thumb (styles.css reads --pct).
function syncRangeFill(input) {
  const min = Number(input.min || 0);
  const max = Number(input.max || 100);
  const pct = max > min ? ((Number(input.value) - min) / (max - min)) * 100 : 0;
  input.style.setProperty("--pct", `${Math.max(0, Math.min(100, pct)).toFixed(2)}%`);
}
function syncAllRanges() {
  document.querySelectorAll("input[type=range]").forEach(syncRangeFill);
}
document.addEventListener("input", (e) => {
  if (e.target && e.target.type === "range") syncRangeFill(e.target);
}, true);

// Settings -> Wi-Fi row and Advanced settings (password-protected haptics calibration).
function renderHapticStyle(s) {
  document.querySelectorAll(".seg-btn[data-style]").forEach((b) => {
    const cur = b.dataset.style === "dynamics" ? (s.haptic_dynamics || "muvi") : (s.haptic_layout || "zones");
    b.classList.toggle("active", b.dataset.value === cur);
  });
}

function renderSettingsLinks(s) {
  const sub = el("settingsWifiSub");
  const w = s.wifi;
  if (sub && w) {
    if (w.available === false) sub.textContent = "Not available on this tablet.";
    else if (w.radio_on === false) sub.textContent = w.off_for_bluetooth ? "Off while a phone plays over Bluetooth." : "Off";
    else if (w.current_ssid) sub.textContent = `Connected to ${w.current_ssid}`;
    else sub.textContent = "Not connected";
  }
  const unlocked = Boolean(s.advanced_unlocked);
  const section = el("advancedSection");
  if (section) section.hidden = !unlocked;
  const row = el("advancedRow");
  if (row) row.classList.toggle("open", unlocked);
  const advSub = el("advancedSub");
  if (advSub) {
    advSub.textContent = unlocked
      ? "Unlocked. Tap to lock."
      : "Haptics calibration, Gigaport roles and tablet activation. Service password required.";
  }
  const err = el("advError");
  if (err && !el("advModal").hidden) {
    err.hidden = !s.advanced_error;
    err.textContent = s.advanced_error || "";
    if (unlocked) closeAdvancedDialog();
  }
}

function openAdvancedDialog() {
  const modal = el("advModal");
  el("advError").hidden = true;
  el("advPassword").value = "";
  modal.hidden = false;
  setTimeout(() => el("advPassword").focus(), 50);  // brings up the touch keyboard
}

function closeAdvancedDialog() {
  el("advModal").hidden = true;
  el("advPassword").value = "";
  el("advPassword").blur();
}

// Settings -> Bluetooth name (the tablet's Windows name, which phones show).
function renderBtName(s) {
  const d = s.device_name;
  const card = el("btNameCard");
  if (!card || !d) return;
  card.hidden = d.supported === false;
  const status = el("btNameStatus");
  const btn = el("btNameBtn");
  const restart = el("btNameRestartBtn");
  let text;
  let cls = "";
  if (d.ok) {
    text = `Phones see this tablet as “${d.name}”.`;
    cls = "ok";
  } else if (d.restart_needed) {
    text = `Renamed to “${d.next_name}”. Restart the tablet to finish.`;
    cls = "accent";
  } else {
    text = `Phones see this tablet as “${d.name || "?"}”. Setting it to “${d.target}” needs the administrator password once.`;
  }
  if (d.message) {
    text = d.message;
    cls = "error";
  }
  status.textContent = text;
  status.className = `update-status ${cls}`.trim();
  btn.hidden = Boolean(d.ok || d.restart_needed);
  btn.textContent = `Set to ${d.target || "MuVi"}`;
  restart.hidden = !d.restart_needed;
}

function render(s) {
  if (!s) return;
  lastState = s;
  if (typeof renderActivation === "function") renderActivation(s);
  applyScreen();
  renderPrograms(s);
  renderBtName(s);
  if (typeof renderBrightness === "function") renderBrightness(s);
  renderSettingsLinks(s);
  renderHapticStyle(s);
  requestAnimationFrame(syncAllRanges);
  if (typeof renderCalibration === "function") renderCalibration(s);
  const liveOn = isLivePlaying(s);
  const demoOn = isDemoPlaying(s);
  renderHardwareStatus(s.hardware, liveOn || demoOn, s);
  // Settings -> Software update and the Wi-Fi screen (update_wifi.js).
  if (typeof renderUpdate === "function") renderUpdate(s);
  if (typeof renderWifi === "function") renderWifi(s);
  // Pop pairing guidance once (e.g. status 19 FAILED → forget on phone).
  const alertMsg = s.bluetooth && s.bluetooth.alert;
  if (alertMsg && alertMsg !== lastBtAlert) {
    lastBtAlert = alertMsg;
    window.alert(alertMsg);
    if (api.clear_bluetooth_alert) {
      Promise.resolve(api.clear_bluetooth_alert()).catch(() => {});
    }
  } else if (!alertMsg) {
    lastBtAlert = "";
  }

  const busy = Boolean(s.play_busy) || playClickLock;
  const demoBusy = Boolean(s.play_busy) || demoPlayClickLock;

  const liveInput = s.live_input || {};
  const liveInputReady = Boolean(liveInput.ready)
    && (liveInput.mode === "aux" || liveInput.mode === "cable");
  const canStartLive = liveInputReady;

  // Now playing (Live / AUX / Bluetooth only)
  const auxCtx = currentNav === "aux";
  const auxOn = Boolean(s.playing) && s.live_mode === "aux";
  if (auxCtx) {
    el("npTitle").textContent = "AUX";
    el("npArtist").textContent = auxOn
      ? (shortCaptureName(s.capture_name) || "Behringer interface")
      : "Phone on the AUX cable";
  } else {
    el("npTitle").textContent = demoOn ? "Ready" : s.track.title;
    el("npArtist").textContent = demoOn ? "Phone audio" : s.track.artist;
  }
  const albumText = demoOn || auxCtx ? "" : (s.track.album || "");
  el("npAlbum").textContent = albumText;
  el("npAlbum").hidden = !albumText;

  updateViz(s);

  const connected = (s.devices || []).find((d) => d.id === s.bluetooth.connected_id);
  const online = Boolean(connected);
  const btSession = Boolean(s.bluetooth.connected_id) || Boolean(s.bluetooth.waiting_id);
  const connectingId = s.bluetooth.connecting_id || null;
  const connectingDev = connectingId
    ? (s.devices || []).find((d) => d.id === connectingId)
    : null;

  const playBtn = el("playBtn");
  const phoneLinked = Boolean(s.bluetooth.connected_id);
  // Windows can't send play/pause/skip back to the phone, so with a phone connected
  // Play/Pause pauses on the tablet (headphones + vibration silent, phone keeps playing) and
  // Back/Next are hidden. AUX: Play = Start/Stop Live.
  const phonePlaying = !s.live_paused;
  if (auxCtx) {
    // AUX page: AUX starts by itself; Play/Pause pauses it on the tablet.
    playBtn.hidden = false;
    playBtn.disabled = busy;
    playBtn.title = auxOn && phonePlaying ? "Pause" : "Play";
  } else if (btSession) {
    playBtn.hidden = false;
    playBtn.disabled = !phoneLinked || !liveOn;
    playBtn.title = phonePlaying ? "Pause on the tablet" : "Resume";
  } else {
    playBtn.hidden = false;
    playBtn.disabled = busy || (!liveOn && !canStartLive);
    playBtn.title = liveOn
      ? "Stop Live"
      : (canStartLive ? "Start Live" : (liveInput.message || "Connect AUX or Bluetooth to start"));
  }
  playBtn.classList.toggle("disabled", playBtn.disabled && !busy);
  playBtn.classList.toggle("busy", busy && !btSession);
  playBtn.setAttribute("aria-busy", busy && !btSession ? "true" : "false");
  const showPause = auxCtx ? (auxOn && phonePlaying) : (btSession ? phonePlaying : liveOn);
  el("playIcon").innerHTML = busy && !btSession && !auxOn ? busyIcon : (showPause ? pauseIcon : playIconSvg);
  const source = el("npSource");
  if (source) {
    const phoneName = connected ? connected.name : "";
    source.textContent = auxCtx
      ? "AUX input"
      : btSession ? (phoneName ? `Bluetooth · ${phoneName}` : "Bluetooth") : (liveOn ? "AUX" : "");
  }
  const npDisc = el("npDisconnectBtn");
  if (npDisc) npDisc.hidden = auxCtx || !phoneLinked;
  const howto = el("howto");
  if (howto) howto.hidden = btSession || liveOn;

  const hint = el("liveHint");
  if (hint && auxCtx) {
    if (auxOn && s.live_paused) hint.textContent = "Paused on the tablet.";
    else if (auxOn) hint.textContent = "Playing what comes in on the AUX cable.";
    else if (s.engine_error && !busy) hint.textContent = s.engine_error;
    else hint.textContent = "Starting AUX…";
  } else if (hint) {
    if (btSession && liveOn && s.live_paused) {
      hint.textContent = "Paused on the tablet. The phone keeps playing.";
    } else if (btSession && liveOn) {
      hint.textContent = "Play, pause and skip songs on your phone.";
    } else if (btSession && busy) {
      hint.textContent = "Starting Bluetooth Live…";
    } else if (btSession && s.engine_error) {
      hint.textContent = s.engine_error;
    } else if (busy && !demoOn) {
      hint.textContent = liveOn ? "Stopping…" : "Starting…";
    } else if (s.engine_error && !demoOn) {
      hint.textContent = s.engine_error;
    } else if (!liveOn && !liveInputReady) {
      hint.textContent = liveInput.message || "Connect AUX or Bluetooth to start.";
    } else {
      hint.textContent = "";
    }
  }

  if (!seeking) {
    const frac = (!demoOn && s.track.duration) ? s.position / s.track.duration : 0;
    el("seek").value = Math.round(Math.max(0, Math.min(1, frac)) * 1000);
  }
  el("timeCur").textContent = fmtTime(demoOn ? 0 : s.position);
  el("timeDur").textContent = (!demoOn && Number(s.track.duration) > 0) ? fmtTime(s.track.duration) : "LIVE";

  const media = s.media || {};
  const hasTimeline = !demoOn && Boolean(media.ok) && Number(s.track.duration) > 0;
  const seekEl = el("seek");
  seekEl.disabled = !hasTimeline;
  seekEl.classList.toggle("disabled", seekEl.disabled);
  const prevBtn = el("prevBtn");
  const nextBtn = el("nextBtn");
  // The phone can't be skipped from the tablet (Windows limitation): hide Back/Next for it.
  const phoneSession = Boolean(s.bluetooth && (s.bluetooth.connected_id || s.bluetooth.waiting_id));
  prevBtn.hidden = phoneSession || currentNav === "aux";
  nextBtn.hidden = phoneSession || currentNav === "aux";
  prevBtn.disabled = demoOn || phoneSession || !media.can_prev;
  nextBtn.disabled = demoOn || phoneSession || !media.can_next;
  prevBtn.classList.toggle("disabled", prevBtn.disabled);
  nextBtn.classList.toggle("disabled", nextBtn.disabled);

  el("volume").value = snapPct(s.volume * 100);
  el("volVal").textContent = `${snapPct(s.volume * 100)}%`;
  el("vibration").value = snapPct(s.vibration * 100);
  el("vibVal").textContent = `${snapPct(s.vibration * 100)}%`;
  renderVibZoneRows(s);
  const cutoffPct = snapPct(cutoffHzToPct(s.cutoff_hz ?? s.highpass_hz));
  el("highpass").value = cutoffPct;
  el("hpVal").textContent = `${cutoffPct}%`;

  const dualOut = s.output_layout === "dual_native";
  const audioCh = Number(s.audio_output_channels || 0);
  // Headphones = CH1&2, Speakers = CH3&4 on the audio Gigaport (needs >=4 ch;
  // ideally 8 so Windows does not remap Speakers onto CH5&6).
  const routeCapable = dualOut && audioCh >= 4;
  // Headphones = CH1&2, Speakers = CH3&4, Both = CH1-4 on the audio Gigaport.
  const route = ["secondary", "both"].includes(s.speaker_route) ? s.speaker_route : "headphones";
  [
    ["speakerRouteCard", "routeHeadphones", "routeSpeaker", "routeBoth"],
    ["demoSpeakerRouteCard", "demoRouteHeadphones", "demoRouteSpeaker", "demoRouteBoth"],
  ].forEach(([cardId, hpId, spkId, bothId]) => {
    const routeCard = el(cardId);
    if (!routeCard) return;
    routeCard.classList.toggle("hidden", !routeCapable);
    el(hpId)?.classList.toggle("active", route === "headphones");
    el(spkId)?.classList.toggle("active", route === "secondary");
    el(bothId)?.classList.toggle("active", route === "both");
  });

  // Vibration routing: "zones" | "stereo" | "haptics".
  const vibMode =
    s.vibration_mode === "stereo"
      ? "stereo"
      : s.vibration_mode === "zones"
        ? "zones"
        : "haptics";
  [
    ["vibModeCard", "vibModeZones", "vibModeStereo", "vibModeHaptics"],
    ["demoVibModeCard", "demoVibModeZones", "demoVibModeStereo", "demoVibModeHaptics"],
  ].forEach(([cardId, zonesId, stereoId, hapticsId]) => {
    el(cardId)?.classList.toggle("hidden", !SHOW_VIBRATION_MODE_SWITCH);
    el(zonesId)?.classList.toggle("active", vibMode === "zones");
    el(stereoId)?.classList.toggle("active", vibMode === "stereo");
    el(hapticsId)?.classList.toggle("active", vibMode === "haptics");
  });

  // Demo screen
  if (el("demoTitle")) {
    const prog = s.program || { id: "demo", title: "Demo", artist: "MUVI test track" };
    const demoTrack = demoOn
      ? s.track
      : { title: prog.title, artist: prog.artist, album: "", duration: prog.duration || 0, artwork: "assets/artwork.svg" };
    el("demoTitle").textContent = demoTrack.title || "Demo";
    el("demoArtist").textContent = demoTrack.artist || "";
    const eyebrow = document.querySelector("#screen-demo .np-eyebrow");
    if (eyebrow) eyebrow.textContent = prog.id === "demo" ? "Demo" : "Program";
    const demoAlbum = el("demoAlbum");
    if (demoAlbum) {
      demoAlbum.textContent = "";
      demoAlbum.hidden = true;
    }

    const demoPlayBtn = el("demoPlayBtn");
    demoPlayBtn.disabled = demoBusy;
    demoPlayBtn.classList.toggle("busy", demoBusy);
    el("demoPlayIcon").innerHTML = demoBusy ? busyIcon : (demoOn ? pauseIcon : playIconSvg);

    if (!demoSeeking) {
      const dFrac = demoOn && s.track.duration ? s.position / s.track.duration : 0;
      el("demoSeek").value = Math.round(Math.max(0, Math.min(1, dFrac)) * 1000);
    }
    el("demoTimeCur").textContent = fmtTime(demoOn ? s.position : 0);
    el("demoTimeDur").textContent = Number(demoOn ? s.track.duration : 0) > 0
      ? fmtTime(s.track.duration)
      : (demoOn ? fmtTime(s.track.duration || 0) : "—");

    const demoSeekEl = el("demoSeek");
    demoSeekEl.disabled = !demoOn;
    demoSeekEl.classList.toggle("disabled", demoSeekEl.disabled);
    el("demoPrevBtn").disabled = !demoOn;
    el("demoNextBtn").disabled = !demoOn;
    el("demoPrevBtn").classList.toggle("disabled", !demoOn);
    el("demoNextBtn").classList.toggle("disabled", !demoOn);

    el("demoVolume").value = snapPct(s.volume * 100);
    el("demoVolVal").textContent = `${snapPct(s.volume * 100)}%`;
    el("demoVibration").value = snapPct(s.vibration * 100);
    el("demoVibVal").textContent = `${snapPct(s.vibration * 100)}%`;
    el("demoHighpass").value = cutoffPct;
    el("demoHpVal").textContent = `${cutoffPct}%`;

    const demoHint = el("demoHint");
    if (demoHint) {
      if (demoBusy) {
        demoHint.textContent = demoOn ? "Stopping…" : "Starting…";
      } else if (s.demo && s.demo.error) {
        demoHint.textContent = s.demo.error;
      } else if (s.demo && s.demo.available === false) {
        demoHint.textContent = "Demo track not found";
      } else {
        demoHint.textContent = "";
      }
    }
  }

  // Sidebar status — tap to open Now Playing, Demo, or Bluetooth
  const sidebarConn = el("sidebarConn");
  const mode = s.live_mode || "";
  const capture = String(s.capture_name || "");
  const captureShort = shortCaptureName(capture).slice(0, 36);
  const isAuxLive = liveOn && (mode === "aux" || /behringer|umc|usb audio|line/i.test(capture));
  const rms = Number(s.input_rms || 0);
  const hasSignal = rms > 0.002;

  let statusTitle = "Ready";
  let statusSub = "AUX or Bluetooth";
  let statusIcon = statusIconIdle;
  let statusClass = "idle";
  let navigateTarget = "bluetooth";

  if (demoOn) {
    statusClass = "live-demo";
    statusTitle = s.program && s.program.id && s.program.id !== "demo"
      ? `${s.program.title} playing`
      : "Demo playing";
    statusSub = "Tap to open";
    statusIcon = statusIconDemo;
    navigateTarget = "demo";
  } else if (liveOn) {
    statusClass = "live-now";
    statusIcon = statusIconNowPlaying;
    navigateTarget = "now-playing";
    if (isAuxLive) {
      statusTitle = "Now Playing";
      statusSub = hasSignal ? "AUX" : "Waiting for audio…";
      navigateTarget = "aux";
    } else if (mode === "cable") {
      statusTitle = "Now Playing";
      statusSub = hasSignal ? "Bluetooth" : "Waiting for audio…";
    } else {
      statusTitle = "Now Playing";
      statusSub = captureShort || "Live";
    }
  } else if (online) {
    statusClass = "bt-connected";
    statusTitle = connected.name;
    statusSub = "Connected";
    statusIcon = statusIconBluetooth;
    navigateTarget = "bluetooth";
  } else if (s.bluetooth && s.bluetooth.waiting_id) {
    const wDev = (s.devices || []).find((d) => d.id === s.bluetooth.waiting_id);
    statusClass = "idle";
    statusTitle = wDev ? wDev.name : "Phone";
    statusSub = s.bluetooth.waiting_kind === "reconnect" ? "Reconnecting…" : "Waiting for phone…";
    statusIcon = statusIconBluetooth;
    navigateTarget = "bluetooth";
  } else if (liveInput.ready && liveInput.mode === "aux") {
    statusClass = "ready";
    statusTitle = "AUX ready";
    statusSub = shortCaptureName(liveInput.capture_name) || "Ready to play";
    statusIcon = statusIconNowPlaying;
    navigateTarget = "now-playing";
  } else if (liveInput.ready && liveInput.mode === "cable") {
    statusClass = "ready";
    statusTitle = "Bluetooth ready";
    statusSub = "Ready to play";
    statusIcon = statusIconNowPlaying;
    navigateTarget = "now-playing";
  } else if (s.bluetooth?.error && /bluetooth is off|disconnected|unavailable/i.test(String(s.bluetooth.error))) {
    statusSub = String(s.bluetooth.error).split(".")[0];
    navigateTarget = "bluetooth";
  } else if (liveInput.message) {
    statusSub = liveInput.message;
    navigateTarget = "bluetooth";
  }

  if (sidebarConn) {
    sidebarConn.className = "conn-pill";
    sidebarConn.classList.add(statusClass);
    if (navigateTarget) sidebarConn.classList.add("navigable");
    sidebarConn.dataset.navigate = navigateTarget || "";
    const iconEl = el("sidebarConnIcon");
    if (iconEl) iconEl.innerHTML = statusIcon;
    const titleEl = el("sidebarConnTitle");
    if (titleEl) titleEl.textContent = statusTitle;
    const subEl = el("sidebarConnSub");
    if (subEl) subEl.textContent = statusSub;
  }

  el("statusCard").classList.toggle("online", online || isAuxLive);
  const bt = s.bluetooth;
  const pairingId = bt.pairing_id || null;
  const waitingId = bt.waiting_id || null;
  const waitingDev = waitingId ? (s.devices || []).find((d) => d.id === waitingId) : null;
  const pairAudio = Boolean(pairingId) && bt.pair_stage === "audio";
  el("statusCard").classList.toggle(
    "connecting", Boolean(connectingId) || Boolean(pairingId) || Boolean(waitingId)
  );
  if (pairingId) {
    el("statusTitle").textContent = pairAudio ? "Paired" : "Waiting for confirmation…";
  } else if (waitingId && !connectingId) {
    const nm = waitingDev ? waitingDev.name : "phone";
    el("statusTitle").textContent = bt.waiting_kind === "reconnect"
      ? `Reconnecting to ${nm}…`
      : `Waiting for ${nm}…`;
  } else if (isAuxLive) {
    el("statusTitle").textContent = "AUX Live";
  } else if (connectingId) {
    el("statusTitle").textContent = connectingDev
      ? `Connecting to ${connectingDev.name}…`
      : "Connecting…";
  } else {
    el("statusTitle").textContent = online ? `Connected to ${connected.name}` : "Not connected";
  }
  let sub = online ? connected.profile : "Paired phones appear automatically. Scan to find a new phone.";
  if (isAuxLive) {
    sub = rms > 0.002
      ? `Capturing ${capture || "AUX"} → Gigaport`
      : "AUX Live — play music on the phone";
  } else if (pairingId) {
    sub = pairAudio
      ? "Getting the audio connection ready — it connects by itself…"
      : "Confirm the pairing on the phone…";
  } else if (waitingId && !connectingId) {
    sub = bt.error || "Waiting for the phone…";
  } else if (connectingId) {
    sub = "Please wait — opening Bluetooth audio connection…";
  }   else if (online && s.engine_error) sub = `BT connected, but Live failed: ${s.engine_error}`;
  else if (online && liveOn && s.capture_name) sub = `Live ON · capturing ${s.capture_name} — disconnect phone to stop`;
  else if (online && liveOn) sub = "Live ON — play music on the phone. Disconnect to stop.";
  else if (online && s.engine_ok === false) sub = `BT connected, engine unavailable: ${s.engine_error || "unknown"}`;
  else if (!online && bt.error) sub = bt.error;
  else if (!online && bt.supported === false) sub = "Bluetooth receiver unavailable on this machine (Windows only).";
  else if (online) sub = "Connected — Live starts automatically. Play music on the phone.";
  else if (bt.scanning || bt.discovering) sub = "Scanning nearby — put the phone in pairing mode…";
  el("statusSub").textContent = sub;
  const forgetting = Boolean(bt.forgetting);
  // Also shown while reconnecting, to cancel it.
  el("disconnectBtn").hidden = !(online || waitingId) || Boolean(connectingId) || Boolean(pairingId);
  el("disconnectBtn").disabled = forgetting;
  // Single-device Forget hidden for now — use Forget all.
  const forgetBtn = el("forgetBtn");
  if (forgetBtn) {
    forgetBtn.hidden = true;
    forgetBtn.disabled = true;
  }

  const scanBtn = el("scanBtn");
  const busyBt = Boolean(bt.scanning) || Boolean(bt.discovering) || Boolean(connectingId) || Boolean(pairingId) || forgetting;
  // No nearby scan while a phone is playing: it keeps the radio busy and makes the music choppy.
  const phoneInUse = Boolean(bt.connected_id) || Boolean(waitingId);
  scanBtn.classList.toggle("scanning", Boolean(bt.scanning) || Boolean(bt.discovering));
  scanBtn.disabled = busyBt || phoneInUse;
  scanBtn.title = phoneInUse ? "Disconnect the phone first to look for other phones" : "";
  el("scanLabel").textContent = (bt.scanning || bt.discovering) ? "Scanning…" : "Scan";
  const forgetAllBtn = el("forgetAllBtn");
  if (forgetAllBtn) {
    forgetAllBtn.disabled = busyBt;
    forgetAllBtn.textContent = forgetting ? "Forgetting…" : "Forget all";
  }

  renderDevices(s);
  renderNearby(s);
}

function devicesSig(s) {
  const devices = s.devices || [];
  const ids = devices.map((d) => `${d.id}|${d.name}|${d.profile}|${d.paired}|${d.audio_ready}`).join(";");
  return [
    ids,
    s.bluetooth.connected_id || "",
    s.bluetooth.connecting_id || "",
    s.bluetooth.scanning ? "1" : "0",
    s.bluetooth.pairing_id || "",
    s.bluetooth.forgetting ? "1" : "0",
    s.bluetooth.waiting_id || "",
    s.bluetooth.waiting_kind || "",
  ].join("::");
}

function nearbySig(s) {
  const devices = s.nearby_devices || [];
  const ids = devices.map((d) => `${d.id}|${d.name}|${d.profile}`).join(";");
  return [
    ids,
    s.bluetooth.discovering ? "1" : "0",
    s.bluetooth.pairing_id || "",
  ].join("::");
}

function renderDevices(s) {
  const sig = devicesSig(s);
  if (sig === lastDevicesSig) return;
  lastDevicesSig = sig;

  const list = el("deviceList");
  list.innerHTML = "";
  const devices = s.devices || [];
  const connectingId = s.bluetooth.connecting_id || null;
  const pairingId = s.bluetooth.pairing_id || null;
  const scanning = Boolean(s.bluetooth.scanning);
  const busy = Boolean(connectingId) || Boolean(pairingId) || Boolean(s.bluetooth.forgetting);

  if (!devices.length) {
    const li = document.createElement("li");
    li.className = "device empty";
    const msg = "No paired phones yet — Scan below to find a phone, then Pair.";
    li.innerHTML = `<div class="device-meta"><span class="device-name">No paired phones</span><span class="device-sub">${msg}</span></div>`;
    list.appendChild(li);
    return;
  }

  devices.forEach((d) => {
    const isConn = d.id === s.bluetooth.connected_id;
    const isConnecting = d.id === connectingId;
    const isWaiting = !isConnecting && d.id === s.bluetooth.waiting_id;
    const li = document.createElement("li");
    li.className = "device"
      + (isConn ? " connected" : "")
      + (isConnecting || isWaiting ? " connecting" : "");
    let action = "";
    if (isConn) {
      action = '<span class="badge">Connected</span>';
    } else if (isWaiting) {
      const label = s.bluetooth.waiting_kind === "reconnect" ? "Reconnecting…" : "Waiting…";
      action = `<button class="btn-connect busy" disabled><span class="btn-spin"></span>${label}</button>`;
    } else if (isConnecting) {
      action = '<button class="btn-connect busy" disabled><span class="btn-spin"></span>Connecting…</button>';
    } else {
      action = `<button class="btn-connect" data-id="${d.id}" ${busy ? "disabled" : ""}>Connect</button>`;
    }
    li.innerHTML = `
      <div class="device-ico">${deviceIcon(d.kind)}</div>
      <div class="device-meta">
        <span class="device-name">${d.name}</span>
        <span class="device-sub">${isConnecting ? "Opening connection…" : d.profile}</span>
      </div>
      <div class="device-action">${action}</div>`;
    list.appendChild(li);
  });

  list.querySelectorAll(".btn-connect:not(.busy)").forEach((b) =>
    b.addEventListener("click", async () => {
      if (!b.dataset.id || busy) return;
      lastDevicesSig = "";
      render(await api.connect_device(b.dataset.id));
    })
  );
}

function renderNearby(s) {
  const list = el("nearbyList");
  if (!list) return;
  const sig = nearbySig(s);
  if (sig === lastNearbySig) return;
  lastNearbySig = sig;

  list.innerHTML = "";
  const devices = s.nearby_devices || [];
  const discovering = Boolean(s.bluetooth.discovering);
  const pairingId = s.bluetooth.pairing_id || null;
  const busy = Boolean(pairingId) || Boolean(s.bluetooth.connecting_id);

  if (discovering && !devices.length) {
    const li = document.createElement("li");
    li.className = "device empty scanning";
    li.innerHTML = `<div class="device-meta"><span class="device-name">Scanning nearby…</span><span class="device-sub">Put the phone in pairing / discoverable mode.</span></div>`;
    list.appendChild(li);
    return;
  }

  if (!devices.length) {
    const li = document.createElement("li");
    li.className = "device empty";
    const msg = "Press Scan to search for nearby phones.";
    li.innerHTML = `<div class="device-meta"><span class="device-name">No nearby phones</span><span class="device-sub">${msg}</span></div>`;
    list.appendChild(li);
    return;
  }

  devices.forEach((d) => {
    const isPairing = d.id === pairingId;
    const li = document.createElement("li");
    li.className = "device" + (isPairing ? " connecting" : "");
    let action = "";
    if (isPairing) {
      action = '<button class="btn-connect busy" disabled><span class="btn-spin"></span>Pairing…</button>';
    } else if (d.paired || d.can_pair === false) {
      action = '<span class="badge">Already paired</span>';
    } else {
      action = `<button class="btn-connect" data-pair-id="${d.id}" ${busy ? "disabled" : ""}>Pair</button>`;
    }
    li.innerHTML = `
      <div class="device-ico">${deviceIcon(d.kind)}</div>
      <div class="device-meta">
        <span class="device-name">${d.name}</span>
        <span class="device-sub">${isPairing ? "Waiting for confirmation…" : d.profile}</span>
      </div>
      <div class="device-action">${action}</div>`;
    list.appendChild(li);
  });

  list.querySelectorAll("[data-pair-id]").forEach((b) =>
    b.addEventListener("click", async () => {
      if (!b.dataset.pairId || busy) return;
      lastNearbySig = "";
      lastDevicesSig = "";
      render(await api.pair_device(b.dataset.pairId));
    })
  );
}

// ------------------------------------------------------------------ events --
function wire() {
  document.querySelectorAll(".nav-item").forEach((b) =>
    b.addEventListener("click", () => navigateToScreen(b.dataset.screen))
  );

  el("sidebarConn")?.addEventListener("click", () => {
    const target = el("sidebarConn")?.dataset.navigate;
    if (target) navigateToScreen(target);
  });

  el("hwStatusRow")?.addEventListener("click", () => {
    navigateToScreen("settings");
  });

  el("playBtn").addEventListener("click", async () => {
    if (playClickLock) return;
    // AUX page: the backend knows the page (start AUX, or pause/resume it).
    if (currentNav === "aux") {
      playClickLock = true;
      try { render(await api.toggle_play()); } finally { playClickLock = false; }
      return;
    }
    // Phone connected: pause / resume the music on the phone.
    if (lastState.bluetooth && lastState.bluetooth.connected_id) {
      if (el("playBtn").disabled || !api.media_play_pause) return;
      playClickLock = true;
      try {
        render(await api.media_play_pause());
      } finally {
        playClickLock = false;
      }
      return;
    }
    const wasPlaying = Boolean(lastState.playing);
    const inputReady = Boolean(lastState.live_input && lastState.live_input.ready);
    if (!wasPlaying && !inputReady) return;
    playClickLock = true;
    el("playBtn").disabled = true;
    el("playBtn").classList.add("busy");
    const hint = el("liveHint");
    if (hint) hint.textContent = wasPlaying ? "Stopping…" : "Starting…";
    try {
      render(await api.toggle_play());
    } finally {
      playClickLock = false;
      render(await api.get_state());
    }
  });

  el("seek").addEventListener("input", () => {
    seeking = true;
    const dur = Number(lastState.track?.duration || 0);
    if (dur > 0) {
      const pos = (el("seek").value / 1000) * dur;
      el("timeCur").textContent = fmtTime(pos);
    }
  });
  el("seek").addEventListener("change", async () => {
    const dur = Number(lastState.track?.duration || 0);
    try {
      if (dur > 0) {
        const pos = (el("seek").value / 1000) * dur;
        render(await api.seek(pos));
      }
    } finally {
      seeking = false;
    }
  });

  el("settingsWifiRow")?.addEventListener("click", () => {
    if (typeof openWifiScreen === "function") openWifiScreen();
    else navigateToScreen("wifi");
  });
  el("wifiBackBtn")?.addEventListener("click", () => navigateToScreen("settings"));
  el("demoBackBtn")?.addEventListener("click", () => navigateToScreen("programs"));
  el("npDisconnectBtn")?.addEventListener("click", async () => {
    if (api.disconnect_device) render(await api.disconnect_device());
  });
  el("advancedRow")?.addEventListener("click", async () => {
    if (lastState && lastState.advanced_unlocked) {
      if (api.lock_advanced) render(await api.lock_advanced());
    } else {
      openAdvancedDialog();
    }
  });
  el("advCancelBtn")?.addEventListener("click", closeAdvancedDialog);
  document.querySelectorAll(".seg-btn[data-style]").forEach((b) => b.addEventListener("click", async () => {
    if (!api.set_haptic_style) return;
    const dyn = b.dataset.style === "dynamics" ? b.dataset.value : null;
    const lay = b.dataset.style === "layout" ? b.dataset.value : null;
    render(await api.set_haptic_style(dyn, lay));
  }));
  el("advForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const pw = el("advPassword").value;
    if (!pw) return;
    const next = api.unlock_advanced ? await api.unlock_advanced(pw) : null;
    if (!next) return;
    if (next.advanced_unlocked) {
      closeAdvancedDialog();
    } else {
      el("advPassword").value = "";
      el("advError").hidden = false;
      el("advError").textContent = next.advanced_error || "Wrong password.";
    }
    render(next);
  });

  el("btNameBtn")?.addEventListener("click", async () => {
    if (api.set_bluetooth_name) render(await api.set_bluetooth_name());
  });
  el("btNameRestartBtn")?.addEventListener("click", async () => {
    const go = typeof showDialog === "function"
      ? await showDialog({
          title: "Restart the tablet?",
          text: "The tablet restarts now and comes back as \u201cMuVi\u201d. A connected phone is disconnected.",
          buttons: [{ label: "Cancel", value: false }, { label: "Restart", value: true, primary: true }],
        })
      : true;
    if (go && api.restart_tablet) render(await api.restart_tablet());
  });

  el("prevBtn").addEventListener("click", async () => {
    if (el("prevBtn").disabled) return;
    render(await api.previous_track());
  });
  el("nextBtn").addEventListener("click", async () => {
    if (el("nextBtn").disabled) return;
    render(await api.next_track());
  });

  el("volume").addEventListener("input", async () => {
    el("volVal").textContent = `${el("volume").value}%`;
    render(await api.set_volume(el("volume").value / 100));
  });

  const toggleHeadphonesMute = async (btn) => {
    if (!btn || !api.set_audio_muted) return;
    const muted = !btn.classList.contains("muted");
    render(await api.set_audio_muted(muted));
  };
  el("headphonesMuteBtn")?.addEventListener("click", async (e) => {
    e.preventDefault();
    await toggleHeadphonesMute(el("headphonesMuteBtn"));
  });
  el("demoHeadphonesMuteBtn")?.addEventListener("click", async (e) => {
    e.preventDefault();
    await toggleHeadphonesMute(el("demoHeadphonesMuteBtn"));
  });

  const toggleVibrationMute = async (btn) => {
    if (!btn || !api.set_vibration_muted) return;
    const muted = !btn.classList.contains("muted");
    render(await api.set_vibration_muted(muted));
  };
  el("vibrationMuteBtn")?.addEventListener("click", async (e) => {
    e.preventDefault();
    await toggleVibrationMute(el("vibrationMuteBtn"));
  });
  el("demoVibrationMuteBtn")?.addEventListener("click", async (e) => {
    e.preventDefault();
    await toggleVibrationMute(el("demoVibrationMuteBtn"));
  });
  el("vibration").addEventListener("input", async () => {
    el("vibVal").textContent = `${el("vibration").value}%`;
    render(await api.set_vibration(el("vibration").value / 100));
  });
  el("highpass").addEventListener("input", async () => {
    const pct = Number(el("highpass").value);
    el("hpVal").textContent = `${pct}%`;
    render(await api.set_highpass_hz(pctToCutoffHz(pct)));
  });

  document.querySelectorAll(".route-icon-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const route = btn.getAttribute("data-route") || "headphones";
      if (api.set_speaker_route) {
        render(await api.set_speaker_route(route));
      }
    });
  });

  document.querySelectorAll(".vib-mode-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const mode = btn.getAttribute("data-vibmode") || "haptics";
      if (api.set_vibration_mode) {
        render(await api.set_vibration_mode(mode));
      }
    });
  });

  // Demo tab — same controls, plays demo.wav through Live path
  if (el("demoPlayBtn")) {
    el("demoPlayBtn").addEventListener("click", async () => {
      if (demoPlayClickLock) return;
      demoPlayClickLock = true;
      const wasDemo = isDemoPlaying(lastState);
      el("demoPlayBtn").disabled = true;
      el("demoPlayBtn").classList.add("busy");
      const hint = el("demoHint");
      if (hint) hint.textContent = wasDemo ? "Stopping…" : "Starting…";
      try {
        render(await api.toggle_demo_play());
      } finally {
        demoPlayClickLock = false;
        render(await api.get_state());
      }
    });

    el("demoSeek").addEventListener("input", () => {
      demoSeeking = true;
      const dur = Number(lastState.track?.duration || 0);
      if (dur > 0 && isDemoPlaying(lastState)) {
        const pos = (el("demoSeek").value / 1000) * dur;
        el("demoTimeCur").textContent = fmtTime(pos);
      }
    });
    el("demoSeek").addEventListener("change", async () => {
      const dur = Number(lastState.track?.duration || 0);
      try {
        if (dur > 0 && isDemoPlaying(lastState)) {
          const pos = (el("demoSeek").value / 1000) * dur;
          render(await api.seek(pos));
        }
      } finally {
        demoSeeking = false;
      }
    });

    el("demoPrevBtn").addEventListener("click", async () => {
      if (el("demoPrevBtn").disabled) return;
      render(await api.previous_track());
    });
    el("demoNextBtn").addEventListener("click", async () => {
      if (el("demoNextBtn").disabled) return;
      render(await api.next_track());
    });

    el("demoVolume").addEventListener("input", async () => {
      el("demoVolVal").textContent = `${el("demoVolume").value}%`;
      render(await api.set_volume(el("demoVolume").value / 100));
    });
    el("demoVibration").addEventListener("input", async () => {
      el("demoVibVal").textContent = `${el("demoVibration").value}%`;
      render(await api.set_vibration(el("demoVibration").value / 100));
    });
    el("demoHighpass").addEventListener("input", async () => {
      const pct = Number(el("demoHighpass").value);
      el("demoHpVal").textContent = `${pct}%`;
      render(await api.set_highpass_hz(pctToCutoffHz(pct)));
    });
  }

  el("scanBtn").addEventListener("click", async () => {
    if (el("scanBtn").disabled) return;
    lastNearbySig = "";
    lastDevicesSig = "";
    render(await api.scan_bluetooth());
  });
  el("disconnectBtn").addEventListener("click", async () => {
    lastDevicesSig = "";
    render(await api.disconnect_device());
  });
  el("forgetAllBtn").addEventListener("click", async () => {
    if (el("forgetAllBtn").disabled) return;
    if (!window.confirm("Forget ALL paired Bluetooth devices from Windows on this tablet?")) return;
    lastDevicesSig = "";
    lastNearbySig = "";
    render(await api.forget_all_devices());
  });

  el("swapGigaportsBtn")?.addEventListener("click", async () => {
    const btn = el("swapGigaportsBtn");
    if (btn) btn.disabled = true;
    lastHardwareSig = "";
    lastSettingsSig = "";
    try {
      render(await api.swap_gigaport_roles());
    } finally {
      if (btn) btn.disabled = false;
    }
  });

}

// -------------------------------------------------------------------- boot --
async function boot() {
  bindApi();
  const verEl = el("brandVersion");
  if (verEl && typeof APP_VERSION === "string") verEl.textContent = `v${APP_VERSION}`;
  buildVibZoneRows("vibZoneRows");
  buildVibZoneRows("demoVibZoneRows");
  wire();
  initViz();
  buildPrograms();
  if (api.set_active_page) {
    try { await api.set_active_page(currentNav); } catch (e) {}
  }
  render(await api.get_state());
  setInterval(async () => {
    if (!seeking && !demoSeeking) render(await api.get_state());
  }, 400);
}

window.addEventListener("pywebviewready", bindApi);
window.addEventListener("DOMContentLoaded", boot);
