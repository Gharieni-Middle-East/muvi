Status: reported

# 001 — Activation screen: report

## What changed
- **`DeviceInfo.py`** (new) — copied from Satori. Only the two docstring examples were changed
  (`B8721490D` → `M8721490E`).
- **`constants/constants.py`** (new, plus an empty `__init__.py`) — `SERIAL_ADMIN_URL`,
  `SERIAL_DEVICE_INITIAL = "M"`, `DEFAULT_LANGUAGE = "en"`. Because the file sits there,
  DeviceInfo's `from constants.constants import ...` line didn't need to change.
- **`main.py`**
  - New API methods: `get_activation()`, `activate(code)` and `deactivate()`.
  - `activation.json` is read and written through `_launcher_file()`
    (`C:\kiosk_launcher\activation.json`).
  - Every state poll now carries `activation: {activated, serial}`.
  - While the tablet isn't activated, `start_live()` / `start_demo()` refuse with
    "Activate the tablet first.", and automatic Live start is skipped.
- **`web/activation.js`** (new) — activation mode, both steps, the serial form,
  Deactivate, and the browser-preview mock.
- **`web/index.html`**, **`web/styles.css`**, **`web/app.js`**
  - New: step bar, `#screen-activation`, and a "Tablet activation" card with
    **Deactivate tablet** under Advanced settings.
  - `app.js` now has two hooks: `renderActivation()` in `render()`, and a forced screen in
    `applyScreen()`.
- **`requirements.txt`** — added `wmi` and `pywin32` (Windows only, unpinned like Satori).
- **`.github/scripts/build_release.py`** — added `wmi` and `pythoncom` as hidden imports,
  because DeviceInfo imports `wmi` inside a function.
- **`.gitignore`** — added `activation.json`.
- **`README.md`** — new "Activation" section: first start, Wi-Fi then serial, where the file is
  stored, and how to deactivate. The Advanced settings subtitle now mentions tablet activation.

## How it was tested
- **Backend** (scratch script; `Api` built with only what activation needs; HTTP mocked;
  `_launcher_file()` pointed at a temp folder). All 26 checks passed:
  - empty and 1-character code → message, no request sent
  - request URL, body and the 20 s timeout
  - `500` with `details` → shows `details`; `400` with only `error` → shows `error`
  - non-JSON `502` → generic message
  - timeout or connection error → "No internet connection…"
  - `200` → `activation.json` written with Satori's fields and read again by a new `Api`
  - save failure → `ok` plus a warning, and the tablet counts as activated in memory
  - `start_live` / `start_demo` / autostart refused while not activated
  - `deactivate()` refused while Advanced is locked, and works when it is unlocked
- **Real server**: one request with a made-up serial (`MTEST0000E-ZZ`) and a placeholder
  device ID. It returned `500 {"error":"Internal Server Error","details":"Serial number not found."}`,
  the format the code handles. For an unknown serial the endpoint writes nothing.
  No real serial was used.
- **UI**: headless Chrome against the mock API, at 1920×1080 and 1280×800. All 31 checks passed:
  - sidebar and Wi-Fi back link hidden; Wi-Fi scan starts by itself
  - connecting to a network → step 1 marked done, step 2 opens after 1.5 s with the input focused
  - input forced to capitals and 2 characters
  - "Verifying…" with the button and input disabled
  - server error shown inline
  - going back to step 1 by hand stays there
  - **Activate** → "Muvi is activated" → Bluetooth page with the sidebar back
  - Settings → Advanced → card shows the serial → **Deactivate** → confirm → setup screen
    again, with an empty form
  - an already-activated tablet opens the normal app
  - no JS errors
  - Screenshots were checked by eye.
- **Mac without a BIOS serial → full-serial fallback**:
  - On a Mac, Satori's `DeviceInfo` reads the Mac's hardware serial (`ioreg`), so a dev Mac
    shows a prefix (`M<mac serial>E`), not the fallback.
  - I simulated the fallback by emptying `DeviceInfo`'s ID cache. Result: `needs_full_serial`
    true, 2 characters refused, `m8721490e-yu` sent as `M8721490E-YU`, and the device ID
    falls back to Satori's hash.
  - In the UI: `index.html?activation=full`.
- **Not tested**:
  - a real Windows tablet: WMI BIOS serial, touch keyboard, WinRT Wi-Fi, frozen build
  - a real successful activation, which would use up a serial

Browser preview: `web/index.html?activation`, or `?activation=full`. Code `YU` activates,
`NO` behaves like no internet, anything else gives "Serial number not found."

## Decisions I made myself
1. **Software version** = `UpdateManager.current_version()`: `version.txt` of the build if
   present, else `APP_VERSION`. It's the same value the sidebar shows, so a beta build sends
   e.g. `1.0.2-beta.1`.
2. **Activation status is part of every state poll**, not only `get_activation()`. `boot()`
   can render once from the mock API before pywebview is ready. The UI decides from the poll,
   and calls `get_activation()` when it shows the screen.
3. **`activate()` blocks until the server answers.** pywebview runs every API call on its own
   thread, so the UI isn't blocked. A second call while one is running is refused.
4. **Tablet details are read when the activation screen first asks for them**, in a pywebview
   call thread, then cached. They are never read on the main thread, because WMI initialises
   COM on the calling thread.
5. **Input checks (UI and Python):**
   - prefix mode: exactly 2 letters or digits, turned into capitals
   - full-serial mode: must contain `-`; letters, digits and `-` only
6. **Error text fallback** is `details` → `error` → "Activation failed. Please try again."
   Any network exception (timeout, DNS, TLS) shows the no-internet message. The real error is
   logged.
7. **If saving fails after a `200`:**
   - Muvi tries 3 times and reads the file back each time.
   - If all fail: the tablet still counts as activated for this session; the log gets a
     `!!! ACTIVATION NOT SAVED` line with the exact JSON to create by hand; the user sees
     "…please contact service before restarting the tablet."
8. **A corrupt or unreadable `activation.json`** counts as not activated (same as Satori) and is
   logged.
9. **The step bar can be tapped both ways**, like Satori's tabs. This way a tablet that is
   online by cable, or has no Wi-Fi, can reach step 2.
10. **When step 2 opens by itself:** 1.5 s after the internet starts working (Satori's delay),
    including when the tablet is already online at start. Going back to Wi-Fi by hand doesn't
    bounce forward again.
11. **"Internet works"** means `wifi.internet == "internet"` (Windows connectivity), so a cable
    connection counts too.
12. **The Wi-Fi screen is reused in place.** Activation mode hides the sidebar and the Wi-Fi
    "Settings" back link. The Wi-Fi subtitle changes during setup to "Muvi needs the internet
    once to activate…".
13. **What "not activated" blocks:** only audio is blocked (Live, AUX, Demo, Programs).
    Bluetooth pairing and connecting are not blocked in the backend; their screens just can't be
    reached during setup.
14. **Deactivate:**
    - asks for confirmation; the dialog says the old serial counts as used on the server
    - the backend checks that Advanced settings is unlocked
    - also stops playback and locks Advanced settings
    - returns `{ok}` like `activate()`; the UI then reloads the state
15. **Success screen**: "Muvi is activated / Opening Muvi…" for 1.6 s, then the Bluetooth page.
16. **Unchanged leftovers in `DeviceInfo.py`:** `activation_record()` / `activation_serial()`
    still look for `activation.json` in the working folder or the module folder (Satori's
    layout). Muvi doesn't use them; `main.py` reads the launcher-folder file itself.
17. **Hidden imports**: added `wmi` and `pythoncom` to `build_release.py` as a precaution.
    PyInstaller normally finds the in-function import, but this costs nothing.
18. **`VERSION_HISTORY.md`** not updated; release notes are yours.
