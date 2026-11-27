Status: reported

# 003 — Info button in the sidebar: report

## What changed
- **`constants/constants.py`** — `APP_INFO = {name: "MUVI", company: "Gharieni Group",
  support_email: "info@gharieni.com"}`.
- **`main.py`** — new `Api.get_app_info()`:
  - Returns `name`, `company`, `support_email`, `version`, `channel`, `activated`, `serial`,
    `device_id` and `bluetooth_name`.
  - Every value except `activated` is a string. `""` means the value couldn't be read.
  - It never raises.
- **`web/index.html`**
  - Info button (thin "i" icon) next to the version in the sidebar brand block.
  - `#infoModal` popup.
  - Script tag for `app_info.js`.
- **`web/styles.css`**
  - Info button: 18 px icon with a 36 px touch area, and negative margins so the nav doesn't move.
  - Popup: two-column label/value list with hairlines; Serial and Device ID letter-spaced and
    wrapping at their dashes.
- **`web/app_info.js`** (new)
  - Opens the popup and fills it from `get_app_info()`.
  - Closes with **Close**, a tap outside the card, or Escape.
  - Browser-preview mock (`?info=fallback`).
- **`README.md`** — short "Info button (sidebar)" section.

## How it was tested
- **Backend** (scratch script; `Api` built with only what `get_app_info` needs). All 17 checks
  passed:
  - **Activated:** serial and device ID come from the activation record and the hardware isn't
    read.
  - **Not activated:** `activated` is false, the serial is empty, and the device ID falls back to
    `DeviceInfo.device_id()`. Channel `beta` is passed through.
  - **Long fallback device ID:** passed through unchanged.
  - **Every source failing** (version, channel, Device ID, Bluetooth name all raising): no
    exception, `""` for each failed value, and the static values are still there.
  - `None` values → `""`, and the result serialises as JSON.
- **UI** (headless Chrome against the mock API, 1920×1080 and 1280×720). All 31 checks passed,
  and I checked the screenshots:
  - **Button:** in the brand block, beside the version; 18 px icon with a 36 px touch area; the
    nav doesn't move.
  - **Popup content:** rows in the task's order; title "MUVI by Gharieni"; the version equals
    the sidebar version; all values right for an activated tablet.
  - **Popup style:** labels in `--text-dim`, values in `--text`; only one button (Close).
  - **Closing:** Close, a tap outside and Escape all close it; a tap inside the card does not.
  - **Not activated:** *Not activated* shown in faint text.
  - **Long fallback ID:** `NA-NA-<32>-<32>` wraps onto 3 lines inside the card, breaking at the
    dashes, with no overflow.
  - **Unreadable value:** shows "—". Beta channel shows "Beta".
  - **Small screen:** fits without scrolling at 1280×720.
  - **Activation screen:** the button is hidden there.
  - A `showDialog` notice opened while the Info popup is open appears on top. No JS errors.
  - The task 001 and 002 UI tests still pass (31/31, 43/43).
- **Not tested:** on the tablet. That means real WMI device ID, the Windows registry Bluetooth
  name, and touch.

Browser preview: `web/index.html` → tap the **i**. With `?info=fallback`: not activated, long
fallback Device ID, Beta, and an unreadable Bluetooth name.

## Decisions I made myself
1. **The popup is its own element (`#infoModal`)** with the `#modal` styles, not the shared
   `#modal` element. That one is driven by `showDialog()` promises, and the info list needs its
   own layout. It sits before `#modal` in the page, so an update notice shown at the same time
   stays on top.
2. **The serial and the stored Device ID come from the activation record in memory**
   (`self._activation`, loaded from `activation.json`). This is the same source as the Deactivate
   card. The two only differ if saving `activation.json` failed (001's decision 7); then the
   popup still shows the serial.
3. **The hardware Device ID fallback** goes through main.py's `_device_serial()`, which holds the
   same lock as the activation screen. WMI is never read twice at once, and never on the main
   thread.
4. **`APP_INFO` has no `version`** (Satori's does), so there is a single source:
   `UpdateManager.current_version()`.
5. **"by Gharieni" is in the popup markup**, styled like the sidebar brand. `APP_INFO["name"]`
   fills only the "MUVI" part.
6. **Python returns raw values; the UI formats them.**
   - `""` → "—"
   - `stable` / `beta` → "Stable" / "Beta"
   - `activated: false` → *Not activated*
   - *Not activated* and "—" are shown in `--text-faint`, so a missing value doesn't look like a
     real one.
7. **"…" placeholders** show for the moment the popup is waiting for `get_app_info()`. The first
   hardware read on a tablet that isn't activated can take a moment.
8. **The Bluetooth name is the current one.** When a rename to "MuVi" is waiting for a restart,
   the popup still shows the current name; Settings → Bluetooth name shows the pending one.
9. **Support e-mail is plain text**, not a `mailto:` link, because the kiosk has no mail app.
10. **Serial and Device ID can be selected** (`user-select: text`, like the activation screen's
    Device ID). The rest of the UI isn't selectable.
11. **README:** a short section of its own after "Online update".
12. **`VERSION_HISTORY.md`** not updated; release notes are yours.
