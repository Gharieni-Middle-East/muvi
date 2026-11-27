Status: reported

# 004 — Screen brightness in Settings: report

## What changed
- **`BrightnessManager.py`** (new)
  - Welnamis's file copied unchanged: `BrightnessManager` with WMI `root\WMI`,
    `WmiMonitorBrightness` / `WmiSetBrightness(Timeout=0, …)`.
  - Muvi additions below it: `BRIGHTNESS_MIN = 10`, `clamp_brightness()`, and a
    `BrightnessWorker` that runs every WMI call on one thread and coalesces slider moves.
- **`constants/constants.py`** — `BRIGHTNESS_CONTROL_ENABLED = True`.
- **`main.py`**
  - State `brightness` (default 100); saved in `muvi_settings.json` (`_SETTINGS_KEYS`).
  - `_load_settings()` validates it to 10–100.
  - The worker is created at start with the saved level, which it applies once.
  - Snapshot carries `brightness` and `brightness_available`.
  - New `Api.set_brightness(percent)`.
- **`web/index.html`**
  - "Brightness" card at the top of Settings: round sun icon, the hairline `.range` slider,
    value in %.
  - Settings subtitle now starts with "Brightness".
  - Script tag for `brightness.js`.
- **`web/styles.css`** — small layout rules for the card.
- **`web/brightness.js`** (new)
  - Renders the card and sends slider values, one call at a time.
  - Browser-preview mock; `?brightness=none` hides the row.
- **`web/app.js`** — one hook line in `render()`.
- **`README.md`** — short "Brightness" section.

## How it was tested
- **Backend** (scratch script; a fake `BrightnessManager` records every WMI call and its
  thread). All 33 checks passed:
  - **Start:**
    - the saved level is applied once
    - `CoInitialize` runs on the worker thread, and every WMI call (read and set) happens on
      that thread
  - **Slider drag:** 100 moves in 1 s → 13 WMI calls, at least 100 ms apart, in order, ending on
    the last value. A quick burst → only the newest value is applied.
  - **Limits:** `set(5)` → 10.
  - **No brightness control:**
    - a display without WMI brightness → unavailable and nothing is set
    - `BRIGHTNESS_CONTROL_ENABLED = False` → no thread, unavailable
    - the real `BrightnessManager` on the Mac → unavailable, no crash
  - **Saved setting:** 55 → 55, 3 → 10, 250 → 100, 47.4 → 47; a missing value keeps the default
    100.
  - **`Api.set_brightness`:** updates the state and the worker, and marks settings to save;
    `set_brightness(0)` → 10; `_maybe_save_settings()` writes `brightness` to
    `muvi_settings.json`.
- **UI** (headless Chrome against the mock API, 1920×1080 and 1280×720). All 19 checks passed,
  and I checked the screenshots:
  - **Layout:** first card in Settings, label and sun icon, 100 % by default, slider 10–100 with
    the same style as Volume, and the bronze fill follows the value.
  - **Dragging** from 100 % to 40 %: the label follows the finger; the 31 values arrive in order;
    the last value sent equals the slider; state polls don't move the thumb back.
  - **Limits and other inputs:** dragging past the left end → 10 %, never lower; keyboard arrows
    work; a state change from outside moves the slider on the next poll.
  - **No brightness control:** `?brightness=none` hides the row, and Software update is first
    again.
  - No JS errors. The task 001–003 UI tests still pass (31/31, 43/43, 31/31).
- **Not tested:** on the tablet — real WMI brightness, how fast the panel follows, touch dragging.

Browser preview: `web/index.html` → Settings. With `?brightness=none`: a display without WMI
brightness.

## Decisions I made myself
1. **COM / threads: one dedicated worker thread** (`BrightnessWorker`), not `CoInitialize()` in
   every pywebview call thread.
   - The thread calls `CoInitialize()` once, creates the WMI connection and makes every WMI call
     itself.
   - WMI COM objects can't be shared between threads anyway, and one thread also serialises the
     calls and gives the 100 ms limit for free.
2. **100 ms limit.**
   - `set()` only stores the wanted level. The thread applies the newest one, with at least
     100 ms since the previous WMI call, so the last value always lands.
   - In the UI, `brightness.js` sends one call at a time (newest value wins). pywebview runs each
     call in its own thread, and two calls in flight could otherwise arrive out of order.
3. **"Available"** = WMI connects **and** the current brightness can be read. Welnamis only checks
   the connection, but a display without WMI brightness connects to `root\WMI` and has nothing to
   read. Availability is known a moment after start, and the row appears then.
4. **The saved level, or the default 100 %, is applied at every start**, even if the slider was
   never moved, so the slider and the screen agree. Welnamis applies its saved value when its
   settings page is built.
   - Side effect: the first start of this version sets the screen to 100 %, whatever Windows had
     before.
   - The brightness Windows had before is logged.
   - It's also applied while the activation screen is showing (only audio is blocked there).
5. **Values are whole percent.** `set_brightness()` takes percent (WMI's unit), not 0–1 like
   `set_volume()`. Saved values outside 10–100 are clamped; an unreadable value counts as 100.
6. **The 10 % minimum is enforced in Python** (`clamp_brightness`, for the API and the saved
   file) **and by the slider** (`min="10"`).
7. **Slider step 1 %.** Volume and Vibration use 2 %.
8. **Placement:** first card in Settings, above Software update. It's the control used most
   often there.
9. **Look:** a Settings card with the round icon like the other Settings cards, and Volume's
   hairline slider and % value. The Now Playing sliders hide their icons; the Settings cards
   don't.
10. **The state poll doesn't move the thumb** while the finger is down or a value is still on its
    way.
11. **Settings subtitle** changed to "Brightness, software, haptics calibration and connected
    hardware." (in-app text).
12. **`BrightnessManager.py`:** Welnamis's class is unchanged; the Muvi parts are added below it.
13. **No build change.** `wmi` / `pythoncom` are already hidden imports (task 001).
14. **`VERSION_HISTORY.md`** not updated; release notes are yours.
