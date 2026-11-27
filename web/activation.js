// muve — first-start activation and Settings -> Advanced settings -> Deactivate tablet.
// Loaded after update_wifi.js. Python side: Api.get_activation / activate / deactivate in
// main.py; get_state() carries s.activation = {activated, serial}.
//
// Until the tablet is activated the whole app is two steps under a step bar (no sidebar):
//   1. Wi-Fi       the normal Wi-Fi screen (update_wifi.js); moves on once the internet works
//   2. Activation  fixed serial prefix + the last 2 characters, checked with the server

let activationMode = false;
let actStep = "wifi";        // "wifi" | "activation"
let actInfo = null;          // get_activation(): device_id, software_version, serial_prefix, ...
let actInfoLoading = false;
let actBusy = false;         // waiting for the server
let actFinishing = false;    // "Muvi is activated" is shown, the app opens in a moment
let actWasOnline = false;
let actAdvanceTimer = null;

const ACT_ASK_CODE = "Enter the last 2 characters of the serial number.";
const ACT_ASK_FULL = "Enter the full serial number, for example M8721490E-YU.";
const ACT_WIFI_SUB = "Muvi needs the internet once to activate. Connect to a network; "
  + "the activation step opens by itself.";
let wifiSubText = "";        // the Wi-Fi screen's normal subtitle, put back after activation

// Screen app.js shows while the tablet is not activated (null = the normal app).
function activationScreenId() {
  if (!activationMode) return null;
  return actStep === "wifi" ? "wifi" : "activation";
}

function renderActivation(s) {
  const a = s.activation;
  if (!a) return;
  renderDeactivate(a);
  const need = !a.activated || actFinishing;
  if (need && !activationMode) enterActivation();
  else if (!need && activationMode) leaveActivation();
  if (!activationMode) return;

  // Step 1 is done once the internet works (Wi-Fi or cable); then move on by itself.
  const online = Boolean(s.wifi && s.wifi.internet === "internet");
  el("actStepWifi").classList.toggle("done", online);
  if (online && !actWasOnline && actStep === "wifi") {
    clearTimeout(actAdvanceTimer);
    actAdvanceTimer = setTimeout(() => {
      if (activationMode && actStep === "wifi") setActStep("activation");
    }, 1500);
  }
  actWasOnline = online;
}

function enterActivation() {
  activationMode = true;
  actFinishing = false;
  actWasOnline = false;
  actInfo = null;
  document.body.classList.add("activation-mode");
  wifiSubText = wifiSubText || el("wifiSub").textContent;
  el("wifiSub").textContent = ACT_WIFI_SUB;
  ["advModal", "calSheet", "modal"].forEach((id) => { if (el(id)) el(id).hidden = true; });
  el("actForm").hidden = false;
  el("actDone").hidden = true;
  el("actCode").value = "";
  showActError("");
  renderActivationForm();
  loadActivationInfo();
  actStep = "wifi";
  // After this render, so the Wi-Fi screen knows the Wi-Fi state and can scan.
  setTimeout(() => setActStep("wifi"), 0);
}

function leaveActivation() {
  activationMode = false;
  clearTimeout(actAdvanceTimer);
  document.body.classList.remove("activation-mode");
  if (wifiSubText) el("wifiSub").textContent = wifiSubText;
  el("actCode").blur();
  subView.settings = "settings";
  navigateToScreen("bluetooth");
}

function setActStep(step) {
  if (!activationMode) return;
  actStep = step;
  clearTimeout(actAdvanceTimer);
  document.querySelectorAll(".act-step").forEach((b) => b.classList.toggle("active", b.dataset.step === step));
  if (step === "wifi") {
    openWifiScreen();   // same screen and scan as Settings -> Wi-Fi
  } else {
    applyScreen();
    if (actInfo) setTimeout(() => el("actCode").focus(), 50);  // brings up the touch keyboard
  }
}

async function loadActivationInfo() {
  if (actInfoLoading || !api.get_activation) return;
  actInfoLoading = true;
  try {
    actInfo = await api.get_activation();
  } catch (e) {
    actInfo = null;
    showActError("The tablet's details could not be read. Restart Muvi and try again.");
  } finally {
    actInfoLoading = false;
  }
  renderActivationForm();
  if (actInfo && activationMode && actStep === "activation") el("actCode").focus();
}

function renderActivationForm() {
  const info = actInfo;
  const full = Boolean(info && info.needs_full_serial);
  const code = el("actCode");
  el("actPrefix").textContent = info ? info.serial_prefix : "…";
  el("actPrefix").hidden = full;
  el("actDash").hidden = full;
  code.classList.toggle("full", full);
  code.maxLength = full ? 24 : 2;
  code.placeholder = full ? "M8721490E-YU" : "??";
  code.setAttribute("aria-label", full ? "Full serial number" : "Last 2 characters of the serial number");
  el("actHint").textContent = full
    ? "The tablet's serial number could not be read. " + ACT_ASK_FULL
    : ACT_ASK_CODE;
  el("actDeviceId").textContent = info ? info.device_id || "—" : "Reading…";
  el("actVersion").textContent = info ? info.software_version || "—" : "—";
  renderActivateButton();
}

function renderActivateButton() {
  const btn = el("actBtn");
  btn.disabled = actBusy || !actInfo;
  btn.classList.toggle("busy", actBusy);
  el("actBtnLabel").textContent = actBusy ? "Verifying…" : "Activate";
  el("actCode").readOnly = actBusy;
}

function showActError(text) {
  const err = el("actError");
  err.hidden = !text;
  err.textContent = text || "";
}

// Capitals only; letters and digits (plus "-" when the whole serial is typed).
function onActCodeInput() {
  const input = el("actCode");
  const full = Boolean(actInfo && actInfo.needs_full_serial);
  const clean = input.value.toUpperCase().replace(full ? /[^A-Z0-9-]/g : /[^A-Z0-9]/g, "");
  if (clean !== input.value) {
    const pos = Math.min(input.selectionStart || clean.length, clean.length);
    input.value = clean;
    try { input.setSelectionRange(pos, pos); } catch (e) {}
  }
  showActError("");
}

async function submitActivation() {
  if (actBusy || !actInfo) return;
  const input = el("actCode");
  const full = Boolean(actInfo.needs_full_serial);
  const code = input.value.trim().toUpperCase();
  if (full ? !code.includes("-") : code.length !== 2) {
    showActError(full ? ACT_ASK_FULL : ACT_ASK_CODE);
    input.focus();
    return;
  }
  actBusy = true;
  showActError("");
  renderActivateButton();
  let res;
  try {
    res = await api.activate(code);
  } catch (e) {
    res = null;
  }
  actBusy = false;
  renderActivateButton();
  if (!res || !res.ok) {
    showActError((res && res.message) || "Activation failed. Please try again.");
    input.focus();
    input.select();
    return;
  }
  actFinishing = true;
  input.blur();
  el("actForm").hidden = true;
  el("actDone").hidden = false;
  if (res.warning) {
    await showDialog({
      title: "Activation not saved",
      text: res.warning,
      buttons: [{ label: "OK", value: true, primary: true }],
    });
    finishActivation();
  } else {
    setTimeout(finishActivation, 1600);
  }
}

async function finishActivation() {
  actFinishing = false;
  render(await api.get_state());   // activated -> leaves the activation screen
}

// --------------------------------------- Settings -> Advanced -> Deactivate --
function renderDeactivate(a) {
  const sub = el("deactivateSub");
  if (!sub) return;
  sub.textContent = !a.activated
    ? "Not activated."
    : a.serial
      ? `Activated with serial number ${a.serial}.`
      : "Activated.";
}

async function onDeactivate() {
  const ok = await showDialog({
    title: "Deactivate this tablet?",
    text: "Muvi stops playing and shows the activation screen until the tablet is activated again.\n"
      + "Activating again needs a serial number that is not marked as used in the serial admin.",
    buttons: [
      { label: "Cancel", value: false },
      { label: "Deactivate", value: true, primary: true },
    ],
  });
  if (!ok) return;
  const res = await api.deactivate();
  if (!res || !res.ok) {
    await showDialog({
      title: "Not deactivated",
      text: (res && res.message) || "The tablet could not be deactivated. Please try again.",
      buttons: [{ label: "OK", value: true, primary: true }],
    });
  }
  render(await api.get_state());
}

window.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".act-step").forEach((b) =>
    b.addEventListener("click", () => setActStep(b.dataset.step))
  );
  el("actCode")?.addEventListener("input", onActCodeInput);
  el("actCode")?.addEventListener("keydown", (e) => { if (e.key === "Enter") submitActivation(); });
  el("actBtn")?.addEventListener("click", submitActivation);
  el("deactivateBtn")?.addEventListener("click", onDeactivate);
});

// ------------------------------------------- browser preview (MockApi) --
// index.html?activation shows the activation screen; ?activation=full a tablet whose
// serial can't be read. Code "YU" activates, "NO" acts as offline, anything else is unknown.
(() => {
  if (typeof MockApi === "undefined") return;
  const q = new URLSearchParams(location.search);
  const full = q.get("activation") === "full";
  const act = { activated: !q.has("activation"), serial: q.has("activation") ? "" : "M8721490E-YU" };
  const baseGet = MockApi.get_state;
  MockApi.get_state = async () => ({ ...(await baseGet()), activation: { ...act } });
  Object.assign(MockApi, {
    get_activation: async () => ({
      ...act,
      device_id: full ? "NA-NA-4C4C454400385A10804CB4C04F383132-NA" : "R8721490",
      software_version: typeof APP_VERSION === "string" ? APP_VERSION : "1.0.0",
      serial_prefix: full ? "" : "M8721490E",
      needs_full_serial: full,
    }),
    activate: (code) => new Promise((resolve) => setTimeout(() => {
      const serial = code.includes("-") ? code : `M8721490E-${code}`;
      if (serial === "M8721490E-YU") {
        Object.assign(act, { activated: true, serial });
        resolve({ ok: true });
      } else if (code === "NO") {
        resolve({ ok: false, message: "No internet connection. Connect to Wi-Fi and try again." });
      } else {
        resolve({ ok: false, message: "Serial number not found." });
      }
    }, 1200)),
    deactivate: async () => {
      Object.assign(act, { activated: false, serial: "" });
      return { ok: true };
    },
  });
})();
