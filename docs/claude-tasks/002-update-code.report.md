Status: reported

# 002 — Update code before online update: report

## What changed
- **`UpdateManager.py`** — Satori's "Update codes" section added, with the same names:
  - `update_code_status`, `_code_needed`, `find_update_with_code`, `verify_update_code`,
    `_save_pending_code`, `complete_pending_code_async`
  - `_write_update_note(version, code)` writes `{from, to, code}`
  - `take_update_notice()` saves `pending_code.json` when the target version is really running
  - `UpdateController`:
    - new state `needs_code`, plus `set_needs_code(reason)` and `verify_code(code)`
    - `install(code=None)`
    - `snapshot()` now also carries `code_required`, `code_skip` and `device_id`
  - Small helpers: `_code_request()` (the shared POST + error handling) and `_display_device_id()`.
- **`constants/constants.py`** — `UPDATE_CODE_REQUIRED = True`.
- **`DeviceInfo.py`** — `activation_record()` now reads Muvi's `activation.json` through a new
  `activation_path()`: `C:\kiosk_launcher\` on the tablet, the project folder in source runs.
  This lets `_tablet_identity()` stay word-for-word Satori's
  (`activation_serial()`, `activation_device_id()`).
- **`main.py`**
  - `update_install(code=None)` and new `update_verify_code(code)`.
  - `complete_pending_code_async()` is called once the window has loaded, after `mark_started()`.
- **`web/update_code.js`** (new) — the "Enter update code" screen: 4 boxes, on-screen keypad,
  automatic check on the 4th digit, results, beta Skip.
- **`web/index.html`** — `#codeModal` markup and the script tag.
- **`web/styles.css`**
  - code screen styles
  - `needs_code` look on the Software update card (`--warn` text, warn rule and icon)
- **`web/update_wifi.js`**
  - `needs_code` case in the card
  - **Update now** opens the code screen when `code_required` is set
  - browser-preview mock for codes
- **`README.md`** — new "Online update" section: code from support, the steps, what each message
  means, beta Skip, and how to switch codes off.

## How it was tested
- **Backend** (scratch script; HTTP mocked; `updates_dir()` and `activation.json` in a temp
  folder; release, download and apply stubbed). All 63 checks passed:
  - **Check for updates:**
    - `ready` → available
    - `no_code`, `expired`, `locked`, `not_activated`, `unknown_device`, or an unknown status →
      `needs_code` with the Device ID; the reason is only in `update.log`
    - no `activation.json` → `needs_code` without calling the server
    - network error or timeout → existing `offline`
    - HTTP 500 or non-JSON → error
    - up to date → no code call
    - beta → no code call, Skip offered
  - **Requests:** URL, body and the `(10, 20)` timeout checked for status, verify and complete.
  - **Wrong code:** `wrong_code` passes `attemptsLeft` through and stays on the screen. The 5th
    wrong try → `locked` → `needs_code`.
  - **Expired / locked during verify:** `expired`, `locked`, `no_code`, `not_activated` and
    `unknown_device` → `needs_code`.
  - **Verify errors:** offline during verify → `offline`; HTTP 500 → error with message; bad
    format → refused without a request.
  - **Install guard:** on stable, `install()` without a code, or with a code that was never
    accepted, is refused. `install(code)` after `ok` → the note has `{from, to, code}`, the apply
    step starts and the app quits.
  - **Beta skip:** `install()` without a code works and the note's code is empty. A code typed
    on beta goes into the note.
  - **Next start:**
    - target version running → `pending_code.json` saved and the note deleted
    - offline during `complete` → file kept; HTTP 500 → file kept
    - next start online → `complete` sent with `{serial, deviceUniqueId, code, version}`, then
      the file is deleted
    - nothing pending → no request; source run → nothing sent
  - **Rollback:**
    - old version running → "failed" and no pending file
    - pending file left by the new version before it crashed → not completed, and dropped
  - **Codes switched off:** `UPDATE_CODE_REQUIRED = False` → no code call, install without a code.
  - `Api.update_install` / `update_verify_code` pass the code through. `DeviceInfo.activation_path()`
    matches `main._launcher_file("activation.json")`, both frozen and in source runs.
- **Real server:** `status` and `verify` with a made-up serial (`MTEST0000E-ZZ`) both returned
  `200 {"status":"not_activated"}`, the format the code expects. For unknown serials these
  endpoints stop before writing anything.
- **UI:** headless Chrome against the mock API. All 43 checks passed, and I looked at the
  screenshots:
  - **Code screen:** **Update now** opens it with no confirm dialog. The title and version are
    shown, the keypad has 0–9 plus delete, typed digits appear in the boxes, delete works, and a
    USB keyboard works.
  - **Checking:** the 4th digit starts the check; "Checking code…" is shown, the keys and Close
    are disabled, and extra taps are ignored.
  - **Wrong code:** "Wrong code (4 attempts left)" in `--bad`, digits cleared; the count goes
    4 → 1 ("1 attempt left"), then locked → screen closes → *Contact support*.
  - **Offline on the code screen:** shown inline; the screen stays open.
  - **Closing:** Close and Escape both work.
  - **Expired:** the screen closes; the card shows *Contact support to get an update code for
    version 1.0.2* and *Device ID: R8721490* on two lines in `--warn`, with **Check again**.
  - **Correct code:** download starts.
  - **Beta:** Skip is shown and installs without a code.
  - **No code at check time:** `needs_code` straight away.
  - **Small screen:** at 1280×720 the screen fits without scrolling.
  - No JS errors. The task 001 activation UI test still passes (31/31).
- **Not tested:**
  - a real update on a tablet with a real code (that uses up a code)
  - the PowerShell swap and restart, then `complete` from the new frozen version
  - touch on the tablet

Browser preview: open `web/index.html`, then Settings, connect Wi-Fi, and Check for updates.
Codes: `1234` is correct, `0000` is expired, `9999` acts as offline, anything else is wrong and
locks after 5 tries. Add `?update=nocode` (no code on the server) or `?update=beta` (Skip).

## Decisions I made myself
1. **`UPDATE_CODE_REQUIRED` is in `constants/constants.py`**, as in Satori. UpdateManager imports
   it at the top, not inside `_code_needed()`.
2. **Tablet identity comes from `activation.json`**, through `DeviceInfo.activation_record()`,
   now pointed at Muvi's launcher folder.
   - This replaces the leftover described in 001's decision 16.
   - Side effect: if `activation.json` could not be saved at activation (001's decision 7),
     updates show *Contact support* until the file exists.
3. **Device ID in the message** = the one stored in `activation.json` (what the serial admin
   has), else the hardware's `device_id()`. Satori always shows the hardware one; the two are
   normally the same.
4. **The code screen replaces the "Update to version …?" confirm dialog** when a code is needed,
   as in Satori. Its text moved into the code screen: the version, "Muvi then closes… about a
   minute", and "Playback stops…" if playing. Release notes are not shown on the code screen.
5. **Typed digits are visible in the boxes**, not masked like Satori's dots. It's a one-time code
   read off a message, not a password, so seeing it helps.
6. **Keypad:** 1–9, an empty slot, 0, delete. There's no "C" (clear) key; the task asked for
   0–9 and delete.
7. **No internet or server error during the check** is shown inline on the code screen:
   - no internet: "No internet connection. Connect to Wi-Fi, then try again."
   - server error: "Could not check the update code. Please try again."
   - The digits are cleared and the screen stays open (as in Satori).
8. **Server error on the status call** (Check for updates) → card error "Could not check the
   update code. Please try again." with **Try again**.
9. **Every verify status other than `ok` / `wrong_code`** (including `not_activated`,
   `unknown_device` and unknown future values) closes the screen and shows `needs_code`. Satori
   showed `not_activated` / `unknown_device` inside the dialog; the task said "other → close".
10. **Python checks the code before installing.** On stable, `install()` without a code, or with
    a code that `verify_code()` didn't accept, is refused with an error. Satori trusted its
    dialog; here the JS bridge is open to any UI code.
11. **Completing the code after an update** differs from Satori in two ways:
    - It runs only after the window has loaded and `mark_started()` is written, not at `Api`
      start.
    - It is skipped, and `pending_code.json` dropped, when the saved version is newer than the
      running one. That means the new version saved the file and was then rolled back. Without
      this check the old version would mark the code as used, and the task's step 6 says it
      must stay usable.
12. **Retry** is once per start, like Satori. There's no periodic retry during a session.
13. **`needs_code` text**: "Contact support to get an update code for version X." / "Device ID: …"
    on two lines. I added the version so support knows which update it is for. The reason is
    not in the snapshot, only in `update.log`.
14. **Beta Skip is decided at check time** (`code_skip` in the snapshot). This avoids reading
    `update_channel.txt` on every 400 ms state poll.
15. **On beta, a code typed instead of skipping** is checked and used up as normal (Satori does
    the same).
16. **Close is disabled while checking** (as in Satori). Escape and USB keyboard digits also work.
17. **After Cancel during the download**, **Update now** asks for the code again. The code isn't
    used up, so the same code still works.
18. **README** had no "Online update" part, so I added a new section after Activation.
19. **`VERSION_HISTORY.md`** not updated; release notes are yours.
