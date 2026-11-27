// muve — Sidebar -> Info: read-only app details for service and support (version, serial,
// Device ID, ...). Loaded after update_code.js. Python side: Api.get_app_info() in main.py;
// every value is a string and "" means it could not be read (shown as "—").

let infoOpen = false;

const INFO_FIELDS = ["infoVersion", "infoChannel", "infoSerial", "infoDeviceId", "infoBtName", "infoCompany", "infoSupport"];

function setInfo(id, value, { faint = false } = {}) {
  const dd = el(id);
  dd.textContent = value || "—";
  dd.classList.toggle("faint", faint || !value);
}

async function openAppInfo() {
  infoOpen = true;
  INFO_FIELDS.forEach((id) => setInfo(id, "…", { faint: true }));
  el("infoModal").hidden = false;
  let info = null;
  try {
    info = await api.get_app_info();
  } catch (e) {
    info = null;
  }
  if (!infoOpen) return;
  const i = info || {};
  el("infoName").textContent = i.name || "MUVI";
  setInfo("infoVersion", i.version);
  setInfo("infoChannel", i.channel === "beta" ? "Beta" : i.channel ? "Stable" : "");
  if (info && !i.activated) setInfo("infoSerial", "Not activated", { faint: true });
  else setInfo("infoSerial", i.serial);
  setInfo("infoDeviceId", i.device_id);
  setInfo("infoBtName", i.bluetooth_name);
  setInfo("infoCompany", i.company);
  setInfo("infoSupport", i.support_email);
}

function closeAppInfo() {
  infoOpen = false;
  el("infoModal").hidden = true;
}

window.addEventListener("DOMContentLoaded", () => {
  el("infoBtn")?.addEventListener("click", openAppInfo);
  el("infoCloseBtn")?.addEventListener("click", closeAppInfo);
  // Tap outside the card closes it.
  el("infoModal")?.addEventListener("click", (e) => { if (e.target === el("infoModal")) closeAppInfo(); });
  document.addEventListener("keydown", (e) => {
    if (infoOpen && e.key === "Escape") closeAppInfo();
  });
});

// ------------------------------------------- browser preview (MockApi) --
// index.html?info=fallback: not activated, long fallback Device ID, beta, Bluetooth name unreadable.
(() => {
  if (typeof MockApi === "undefined") return;
  const fallback = new URLSearchParams(location.search).get("info") === "fallback";
  MockApi.get_app_info = async () => {
    const s = await MockApi.get_state();
    const a = s.activation || {};
    return {
      name: "MUVI",
      company: "Gharieni Group",
      support_email: "info@gharieni.com",
      version: s.app_version || "",
      channel: fallback ? "beta" : "stable",
      activated: fallback ? false : Boolean(a.activated),
      serial: fallback ? "" : a.serial || "",
      device_id: fallback ? "NA-NA-4C4C454400385A10804CB4C04F383132-6F1E2D3C4B5A69788796A5B4C3D2E1F0" : "R8721490",
      bluetooth_name: fallback ? "" : (s.device_name && s.device_name.name) || "",
    };
  };
})();
