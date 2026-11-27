// muve — "Enter update code" (Settings -> Software update -> Update now). Loaded after
// update_wifi.js. Online updates need a one-time 4-digit code from support, created in the
// serial admin (same flow as Satori). Python side: Api.update_verify_code(code) and
// Api.update_install(code) in main.py; s.update.code_required / code_skip in get_state().
//
// The code is checked as soon as the 4th digit is in. Checking does not use it up; the new
// version reports it as used after the update.

const CODE_LENGTH = 4;
let codeOpen = false;
let codeDigits = "";
let codeChecking = false;

function openUpdateCode(u) {
  codeOpen = true;
  codeDigits = "";
  el("codeText").textContent = `Enter the 4-digit code from support to install version ${u.available}.`;
  const playing = Boolean(lastState && lastState.playing);
  el("codeNote").textContent =
    "Muvi then closes, installs the update and opens again. This takes about a minute." +
    (playing ? " Playback stops during the update." : "");
  el("codeSkipRow").hidden = !u.code_skip;
  setCodeChecking(false);
  showCodeMessage("");
  renderCodeBoxes();
  el("codeModal").hidden = false;
}

function closeUpdateCode() {
  codeOpen = false;
  el("codeModal").hidden = true;
}

function renderCodeBoxes() {
  el("codeBoxes").querySelectorAll(".code-box").forEach((box, i) => {
    box.textContent = codeDigits[i] || "";
    box.classList.toggle("filled", i < codeDigits.length);
    box.classList.toggle("current", !codeChecking && i === codeDigits.length);
  });
}

function showCodeMessage(text, tone = "") {
  el("codeMsg").className = `code-msg ${tone}`;
  el("codeMsgText").textContent = text || "";
}

function setCodeChecking(on) {
  codeChecking = on;
  el("codePad").querySelectorAll("button").forEach((b) => { b.disabled = on; });
  el("codeCloseBtn").disabled = on;
  el("codeSkipBtn").disabled = on;
}

function onCodeKey(key) {
  if (!codeOpen || codeChecking) return;
  if (key === "del") codeDigits = codeDigits.slice(0, -1);
  else if (/^\d$/.test(key) && codeDigits.length < CODE_LENGTH) codeDigits += key;
  else return;
  showCodeMessage("");
  renderCodeBoxes();
  if (codeDigits.length === CODE_LENGTH) checkUpdateCode(codeDigits);
}

async function checkUpdateCode(code) {
  setCodeChecking(true);
  showCodeMessage("Checking code…", "busy");
  renderCodeBoxes();
  let res = null;
  try {
    res = await api.update_verify_code(code);
  } catch (e) {
    res = null;
  }
  setCodeChecking(false);
  const status = res && res.status;
  if (status === "ok") {
    closeUpdateCode();
    render(await api.update_install(code));
    return;
  }
  codeDigits = "";
  renderCodeBoxes();
  if (status === "wrong_code") {
    const left = res.attemptsLeft;
    showCodeMessage(
      typeof left === "number"
        ? `Wrong code (${left} ${left === 1 ? "attempt" : "attempts"} left)`
        : "Wrong code",
      "error"
    );
  } else if (status === "offline") {
    showCodeMessage("No internet connection. Connect to Wi-Fi, then try again.", "error");
  } else if (!status || status === "error") {
    showCodeMessage((res && res.message) || "Could not check the update code. Please try again.", "error");
  } else {
    // no_code / expired / locked / not activated: this code can't be used any more. Python has
    // switched to needs_code, so the Software update card shows "Contact support".
    closeUpdateCode();
    render(await api.get_state());
  }
}

async function skipUpdateCode() {
  if (codeChecking) return;
  closeUpdateCode();
  render(await api.update_install());   // beta channel only; Python refuses it otherwise
}

window.addEventListener("DOMContentLoaded", () => {
  el("codePad")?.querySelectorAll(".code-key").forEach((b) =>
    b.addEventListener("click", () => onCodeKey(b.dataset.key))
  );
  el("codeCloseBtn")?.addEventListener("click", () => { if (!codeChecking) closeUpdateCode(); });
  el("codeSkipBtn")?.addEventListener("click", skipUpdateCode);
  // A USB keyboard works too (service, testing).
  document.addEventListener("keydown", (e) => {
    if (!codeOpen) return;
    if (/^\d$/.test(e.key)) onCodeKey(e.key);
    else if (e.key === "Backspace") onCodeKey("del");
    else if (e.key === "Escape") { if (!codeChecking) closeUpdateCode(); }
    else return;
    e.preventDefault();
  });
});
