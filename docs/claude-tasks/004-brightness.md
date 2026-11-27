Status: reported

# 004 — Screen brightness in Settings

## Goal
A **Brightness** slider in Settings that sets the tablet's screen brightness, done the same
way as Satori's Welnamis app. UI in Muvi's design.

## Reference (read, don't change)
Note: the Satori main app has `BrightnessManager.py` but doesn't use it — the working
example is the **Welnamis** app inside the Satori repo:
- `satori_python/welnamis/BrightnessManager.py` — WMI (`root\WMI`):
  `WmiMonitorBrightness().CurrentBrightness` to read, `WmiMonitorBrightnessMethods().WmiSetBrightness(Timeout=0, Brightness=n)` to set, 0–100
- `satori_python/welnamis/components/SettingsPage.py` — slider (`_on_brightness_changed`,
  `sync_brightness_slider`), saved as `"brightness"` in the settings file, default 100,
  applied again when the settings page is built
- `satori_python/welnamis/constants/constants.py` — `BRIGHTNESS_CONTROL_ENABLED = True`

## Python side
1. Copy `BrightnessManager.py` into Muvi (keep it close to the original).
2. WMI is used from pywebview call threads: make sure COM is initialised on the thread that
   calls WMI (`pythoncom.CoInitialize()`), like `DeviceInfo._wmi_ids()` does — or run all
   brightness calls on one dedicated worker thread. Your choice, note it in the report.
3. Constant `BRIGHTNESS_CONTROL_ENABLED = True` in `constants/constants.py`.
4. Save `brightness` (0–100) with the other user settings in `muvi_settings.json`
   (`_SETTINGS_KEYS`, `_load_settings`, validated), default 100.
5. On app start: apply the saved value once (so it survives restarts / Windows resets).
6. `Api` methods: brightness included in the state/snapshot (`brightness`,
   `brightness_available`) and `set_brightness(value)`.
7. Dragging the slider must not flood WMI: apply at most ~every 100 ms and always the last
   value when the finger lets go.
8. Minimum **10 %** (not 0 like Welnamis), so the screen can't be made completely dark on a kiosk.

## UI (Muvi design)
- In Settings, near the top (with the other everyday controls, not in Advanced settings):
  label "Brightness", sun icon, slider styled like Muvi's Volume / Vibration sliders, value
  in % on the right.
- If brightness control isn't available (not Windows, or the display has no WMI brightness):
  hide the row (browser preview / Mac: show it working against the mock API).

## Documentation
README.md: short "Brightness" note (Settings, saved, min 10 %, needs WMI-capable display).

## Report
Write `004-brightness.report.md`: what changed, how tested, and every decision you made yourself.
