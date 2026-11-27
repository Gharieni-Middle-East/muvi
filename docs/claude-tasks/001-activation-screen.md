Status: reported

# 001 — Activation screen (same flow as Satori)

## Goal
On first start the tablet must be activated with a serial number before Muvi can be used.
Same flow and same server API as Satori (`satori_python/ActivationDialog.py`), but built
in Muvi's web UI and matching Muvi's current design.

## Reference (read, don't change)
- `satori_python/ActivationDialog.py` — UI flow, `ActivationWorker` (API call), `is_activated()`, `save_activation_status()`
- `satori_python/DeviceInfo.py` — device ID + serial building (`device_id()`, `build_activation_serial()`)
- `satori_python/constants/constants.py` — `SERIAL_ADMIN_URL`, `SERIAL_DEVICE_INITIAL`, `DEFAULT_LANGUAGE`
- `satori_backend/src/app/api/verify/route.ts` — the endpoint

## API (same as Satori, no backend changes)
`POST {SERIAL_ADMIN_URL}/api/verify`
`SERIAL_ADMIN_URL = "https://serialmanager--serial-admin.us-east4.hosted.app"`

Body:
```json
{ "serial": "M8721490E-YU", "deviceUniqueId": "<DeviceInfo.device_id()>", "softwareVersion": "<APP_VERSION>" }
```
- `200` → activated.
- `400` / `500` → failed; show `details` from the JSON (e.g. "Serial number not found.",
  "Serial number has already been used."). Fall back to `error`, then to a generic message.
- Network error / timeout (20 s) → "No internet connection. Connect to Wi-Fi and try again."
- Note: the server marks the serial as used on the first successful call. So after a `200`,
  the local activation file must be written reliably (log loudly if it fails) — a second try
  would get "already used".

## Serial format (same formula as backend)
`<device initial><tablet serial><language initial>-<2 chars>`
- device initial: **`M`** (first letter of the device name "Muvi" in the serial admin) — put it in a constant `SERIAL_DEVICE_INITIAL`.
- tablet serial: BIOS serial without leading `R` (from `DeviceInfo.tablet_serial()`).
- language initial: `E` (constant `DEFAULT_LANGUAGE = "en"`).
- The user types only the last 2 characters; the prefix is shown as fixed text.
- If the BIOS serial can't be read: one input for the full serial (e.g. `M8721490E-YU`),
  same as Satori's fallback. A typed value containing `-` is used as-is.

## Python side
1. Copy `DeviceInfo.py` into Muvi (keep it as close to Satori's as possible; adjust imports/constants only).
   Add `wmi` / `pywin32` to `requirements.txt` if missing (check what Satori uses).
2. Constants (Python): `SERIAL_ADMIN_URL`, `SERIAL_DEVICE_INITIAL = "M"`, `DEFAULT_LANGUAGE = "en"`.
3. Software version = `APP_VERSION` from `web/constants/constants.js` (reuse the reader in `UpdateManager.py`).
4. Activation file: `activation.json` stored with `_launcher_file()` (i.e. `C:\kiosk_launcher\activation.json`)
   so app updates don't wipe it. Same content as Satori:
   `{"activated": true, "serial", "device_id", "software_version"}`.
5. New `Api` methods (JSON-serializable returns):
   - `get_activation()` → `{activated, device_id, software_version, serial_prefix, needs_full_serial, serial}`
   - `activate(code)` → builds the serial, calls the API, saves the file on success →
     `{ok: true}` or `{ok: false, message}`. Must not freeze the UI.
   - `deactivate()` → removes the file (service use only, see below).
6. While not activated, don't start Live / Demo / Programs audio.

## UI (web)
- At start, `get_activation()`. If not activated: a full-screen activation view covering the
  whole app (no sidebar navigation), cannot be closed (no Esc / back).
- Two steps like Satori, as tabs or a simple step header:
  1. **Wi-Fi** — reuse the existing Wi-Fi screen logic (`update_wifi.js`, `wifi_service`), not a copy.
     When connected with internet, move to step 2 by itself.
  2. **Activation** — "Enter the last 2 characters of the serial number"; fixed prefix
     `M8721490E  -` + 2-char input (uppercase automatically, max 2, focus brings up touch keyboard);
     small hairline box with Device ID and Software version; **Activate** button
     ("Verifying…" + disabled while calling); errors shown inline (or the existing modal).
- On success: short "Activated" confirmation, then open the normal app (Bluetooth screen).
- Design: use Muvi's existing styles — Raleway, `--accent` bronze, `screen-head`, `status-card`,
  `btn-primary`, hairlines. **Don't** copy Satori's teal colours / emoji / white message boxes.

## Deactivate (service)
Add a **Deactivate tablet** button inside Settings → Advanced settings (already behind the
service password). Confirm first, then remove the file and show the activation view again.
(Satori uses a hidden 8-tap button; the password section is the Muvi equivalent.)

## Documentation
- README.md: new "Activation" section — first start, Wi-Fi then serial, where the file is
  stored, how to deactivate.
- Any user-facing text in the app explains itself (no developer wording).

## Report
Write `001-activation-screen.report.md`: what changed, how tested (incl. running on a Mac
without BIOS serial → full-serial fallback), and every decision you made yourself.
