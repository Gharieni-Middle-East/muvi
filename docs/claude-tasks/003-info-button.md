Status: reported

# 003 — Info button in the sidebar (app info popup)

## Goal
An **Info** button in the sidebar opens a popup with the app's details, so service/support
can read them off the tablet. Same idea as Satori's info popup (`satori_python/UIManager.py`,
the method that builds `lines` with "Device ID" / "Serial" / "Support", and `APP_INFO` in
`satori_python/constants/constants.py`), but in Muvi's design.

## Popup content
| Label | Value |
|---|---|
| (title) | **MUVI** by Gharieni |
| Version | installed version — same value the sidebar shows (`UpdateManager.current_version()`, incl. beta suffix) |
| Update channel | Stable / Beta |
| Serial | activation serial from `activation.json` (e.g. `M8721490E-YU`); "Not activated" if none |
| Device ID | the one stored at activation, else `DeviceInfo.device_id()` (same rule as task 002's message) |
| Bluetooth name | the tablet's current Bluetooth name (already shown in Settings) |
| Company | Gharieni Group |
| Support | info@gharieni.com |

Put name / company / support email in a Python `APP_INFO` dict in `constants/constants.py`
(like Satori), and serve everything through one new `Api.get_app_info()` method.
Values that can't be read show "—", never an error.

## UI (Muvi design)
- Button in the sidebar, small and quiet: an "i" icon (thin line, same icon style as the
  nav items), placed next to / under the version in the brand block. Must not crowd the nav.
- Hidden on the activation screen (sidebar is hidden there anyway).
- Popup: reuse the existing `#modal` styles (Raleway, hairlines, `--text-dim` labels,
  `--text` values, one **Close** button). Two-column label/value list. Serial and Device ID
  in a style that is easy to read out (letter-spacing, no wrap breaking the ID badly; long
  device IDs may wrap).
- Close by button, tap outside, or Escape.
- No password needed (read-only info).

## Documentation
README.md: short note that the Info button shows version, serial and Device ID for support.

## Report
Write `003-info-button.report.md`: what changed, how tested (activated / not activated,
long fallback device ID), and every decision you made yourself.
