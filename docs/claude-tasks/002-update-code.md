Status: reported

# 002 — Update code before online update (same flow as Satori)

Depends on **001-activation-screen** (needs the activation serial + device ID).

## Goal
Online updates from Settings need a one-time 4-digit **update code** from support, exactly
like Satori. Same serial-admin API, no backend changes. UI in Muvi's design.

## Reference (read, don't change)
- `satori_python/UpdateManager.py` — section "Update codes" (`update_code_status`,
  `_code_needed`, `find_update_with_code`, `verify_update_code`, `_save_pending_code`,
  `complete_pending_code_async`), `take_update_notice` (saves the pending code after the
  update), `UpdateController.install(code)` / `set_needs_code`, state `needs_code`
- `satori_python/components/UpdateCodeDialog.py` — the keypad screen and its result handling
- `satori_python/components/SettingsPage.py` — `_render_update_state`, `_on_update_button`
- `satori_python/UIManager.py` ~line 1815 — `complete_pending_code_async()` on start
- `satori_backend/src/app/api/update-code/{status,verify,complete}/route.ts`, `src/lib/update-codes.ts`

Muvi's `UpdateManager.py` is already a port of Satori's without the code part — add the
missing part the same way, keep names the same where possible.

## API (`SERIAL_ADMIN_URL`, same as activation)
Identity = `serial` + `deviceUniqueId` from Muvi's activation file (task 001), like Satori's
`DeviceInfo.activation_serial()` / `activation_device_id()`.

| Call | Body | Answer (always HTTP 200) |
|---|---|---|
| `POST /api/update-code/status` | `{serial, deviceUniqueId}` | `status: ready / no_code / expired / locked / not_activated / unknown_device` |
| `POST /api/update-code/verify` | `{serial, deviceUniqueId, code}` (4 digits) | `status: ok / wrong_code (attemptsLeft) / no_code / expired / locked / not_activated / unknown_device` — does **not** use the code up |
| `POST /api/update-code/complete` | `{serial, deviceUniqueId, code, version}` | marks the code used; sent by the **new** version after restart; repeating is harmless |

Codes expire after 72 h and lock after 5 wrong tries (server side).
Timeouts `(10, 20)` like Satori. Network error → existing "No internet" handling.

## Flow (same as Satori)
1. Constant `UPDATE_CODE_REQUIRED = True`. Code is needed when this is True **and** the
   channel is not `beta` (`_code_needed()`).
2. **Check for updates**: if an update exists and a code is needed → call `status`.
   - `ready` → state `available` as now.
   - anything else → new state `needs_code`: show "Contact support to get an update code"
     + Device ID (one message for no_code / expired / locked / not activated; real reason only in the update log).
3. **Update now** (code needed) → open the code screen.
   - 4 digits entered → `verify` automatically.
   - `ok` → close, `install(code)`.
   - `wrong_code` → "Wrong code (N attempts left)", clear digits.
   - `no_code` / `expired` / `locked` / other → close, state `needs_code`.
   - Beta channel: screen has a **Skip** option (install without code), like Satori's `allow_skip`.
4. The code is written into the update note (`last_update.json`) with from/to.
5. New version on start: if it is really running the target version → save
   `pending_code.json` in `updates_dir()` and send `complete` in the background; delete the
   file on success, retry on every start if offline (same as Satori).
6. Rollback (new version didn't start) → code is not completed, so it stays usable.

## UI (Muvi design, not Satori's)
- Code screen: overlay/modal in Muvi's style (Raleway, bronze `--accent`, hairlines,
  `btn-primary` / `btn-ghost`), title "Enter update code", 4 digit boxes, large on-screen
  number keypad (0–9, delete) — touch friendly, no system keyboard needed. Close button.
  "Checking code…" while verifying. Errors inline in `--bad` colour.
- `needs_code` in the Software update card: status text in `--warn` colour with the message
  + Device ID, button "Check again".
- Don't copy Satori's black screen / ParenthesesButton / teal colours.

## Documentation
- README.md: update the "Online update" part — code from support, beta skips it, what the
  messages mean.
- In-app texts are plain, user-facing wording.

## Report
Write `002-update-code.report.md`: what changed, how tested (wrong code, expired/locked,
offline during `complete` then retry on next start, beta skip), and every decision you made yourself.
