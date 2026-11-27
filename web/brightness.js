// muve — Settings -> Brightness (screen brightness, 10-100 %). Loaded after app_info.js.
// Python side: Api.set_brightness(percent) in main.py; s.brightness / s.brightness_available
// in get_state(). Python limits the WMI calls to one per 100 ms; this file sends one call at a
// time (newest value wins), so the values arrive in order and the last one always lands.

let brightnessDragging = false;
let brightnessWanted = null;     // value waiting to be sent
let brightnessSending = false;

function renderBrightness(s) {
  const card = el("brightnessCard");
  if (!card) return;
  card.hidden = !s.brightness_available;
  // Don't move the thumb under the finger, or back to a value that is still on its way.
  if (brightnessDragging || brightnessSending) return;
  const v = Math.round(Number(s.brightness) || 100);
  const input = el("brightness");
  if (Number(input.value) !== v) input.value = v;
  el("brightnessVal").textContent = `${v}%`;
}

async function sendBrightness(value) {
  brightnessWanted = value;
  if (brightnessSending) return;
  brightnessSending = true;
  let snap = null;
  while (brightnessWanted !== null) {
    const v = brightnessWanted;
    brightnessWanted = null;
    try {
      snap = await api.set_brightness(v);
    } catch (e) {
      snap = null;
    }
  }
  brightnessSending = false;
  if (snap) render(snap);
}

window.addEventListener("DOMContentLoaded", () => {
  const input = el("brightness");
  if (!input) return;
  input.addEventListener("input", () => {
    el("brightnessVal").textContent = `${input.value}%`;
    sendBrightness(Number(input.value));
  });
  input.addEventListener("pointerdown", () => { brightnessDragging = true; });
  const release = () => {
    if (!brightnessDragging) return;
    brightnessDragging = false;
    sendBrightness(Number(input.value));   // the value where the finger let go
  };
  ["pointerup", "pointercancel", "change"].forEach((ev) => input.addEventListener(ev, release));
  window.addEventListener("pointerup", release);
});

// ------------------------------------------- browser preview (MockApi) --
// Works like on a tablet with WMI brightness; ?brightness=none hides the row (no WMI display).
(() => {
  if (typeof MockApi === "undefined") return;
  const none = new URLSearchParams(location.search).get("brightness") === "none";
  let level = 100;
  window.mockBrightnessCalls = [];   // for tests: every value the "screen" received
  const baseGet = MockApi.get_state;
  MockApi.get_state = async () => ({ ...(await baseGet()), brightness: level, brightness_available: !none });
  MockApi.set_brightness = async (v) => {
    level = Math.max(10, Math.min(100, Math.round(Number(v) || 100)));
    window.mockBrightnessCalls.push(level);
    return MockApi.get_state();
  };
})();
