# muve (production app)

Same as old app. New UI + Bluetooth + optional AUX.

## Activation (first start)
A new tablet has to be activated once with its serial number before Muvi can be used. Until
then Muvi shows only the setup screen (no menu) and plays no sound.

1. **Wi-Fi** — the normal Wi-Fi screen. Connect to a network; once the internet works, Muvi moves
   on to step 2 by itself. (Already online, e.g. by cable? Tap **2 Activation** at the top.)
2. **Activation** — the start of the serial number is filled in from the tablet
   (`M` + tablet serial + `E`, e.g. `M8721490E`). Type the **last 2 characters** of the serial and
   tap **Activate**. The screen also shows the Device ID and software version.
   - If the tablet's serial can't be read, type the **full serial number** instead (e.g. `M8721490E-YU`).
   - Messages come from the serial admin server, e.g. *Serial number not found.* or
     *Serial number has already been used.* Without internet: *No internet connection.*

After **Muvi is activated** the app opens on the Bluetooth page. The server marks the serial as
used on the first successful activation, so the same serial can't activate a second time.

Activation is stored outside the app folder, so updates keep it:
`C:\kiosk_launcher\activation.json` (source runs: `activation.json` in the project folder).

**Deactivate (service):** Settings → Advanced settings (service password) → **Deactivate tablet**.
This removes `activation.json`, stops playback and shows the activation screen again. Activating
again needs a serial that is not marked as used in the serial admin.

Same server and serial formula as Satori (`SERIAL_ADMIN_URL`, `SERIAL_DEVICE_INITIAL = "M"` in
`constants/constants.py`; tablet IDs from `DeviceInfo.py`).

## Online update (Settings → Software update)
**Check for updates** looks for a newer Muvi release (GitHub `Gharieni-Middle-East/muvi-releases`).
It needs internet; without it the card says *No internet connection* and offers **Open Wi-Fi**.

Installing an update needs a one-time **4-digit update code** from support, the same as on Satori.
Support creates the code for this tablet in the serial admin. A code is valid for **72 hours** and
locks after **5 wrong tries**.

1. **Check for updates.** If there is an update and a code is waiting for this tablet, the card
   shows *Update available: version …* and **Update now**.
2. **Update now** opens *Enter update code*. Type the 4 digits on the on-screen keypad; the code is
   checked as soon as the 4th digit is in. If it is right, the update downloads, Muvi closes,
   installs it and opens again (about a minute).
3. After the restart, Muvi tells the serial admin that the code has been used. If the tablet is
   offline at that moment, it tries again on every start. If the update was rolled back (the new
   version didn't start), the code is not used up and still works.

Messages:
- *Contact support to get an update code for version … / Device ID: …* — there is an update, but
  this tablet has no usable code: none created yet, expired, locked after 5 wrong tries, or the
  tablet isn't activated. Give support the Device ID, then tap **Check again** once they have
  created the code. The exact reason is in `C:\kiosk_launcher\updates\update.log`.
- *Wrong code (N attempts left)* — type it again. After the 5th wrong try the code is locked and
  the card shows *Contact support…*.
- *No internet connection* on the code screen — connect to Wi-Fi and type the code again.

**Beta tablets** (`C:\kiosk_launcher\update_channel.txt` containing `beta`) don't need a code: the
code screen has **Skip (beta)**. A code typed there anyway is checked and used up as normal.

To switch update codes off, set `UPDATE_CODE_REQUIRED = False` in `constants/constants.py`.
**Update now** then only asks for confirmation, as before.

## Brightness (Settings)
**Settings → Brightness** sets the screen brightness (10–100 %; never 0, so the kiosk screen can't
go completely dark). The level is saved in `muvi_settings.json` with the other settings and applied
again on every start (default 100 %). It uses Windows WMI brightness, like the Welnamis app; on a
display without WMI brightness control the row is hidden. Switch it off with
`BRIGHTNESS_CONTROL_ENABLED = False` in `constants/constants.py`.

## Info button (sidebar)
The small **i** next to the version in the sidebar opens the app info for service and support:
version, update channel (Stable / Beta), serial number, Device ID, Bluetooth name, company and
support e-mail. It is read-only and needs no password. Values that can't be read show "—".
Name, company and e-mail are in `APP_INFO` in `constants/constants.py`.

## Modes (automatic on Play)

### 1) Bluetooth (priority when connected in app)
- **Scan** — finds nearby unpaired phones (AssociationEndpoint inquiry)
- **Pair** — `DeviceInformationCustomPairing` with `CONFIRM_ONLY` (confirm on phone when prompted)
- **Paired phones** refresh automatically (no separate Scan for already-paired)
- **Connect** — `TryCreateFromId` → `StartAsync` → `OpenAsync` (APC flow)
- **Disconnect** closes the audio link only (pairing kept)
- **Forget** / **Forget all** call Windows `UnpairAsync` (real remove from Bluetooth)
- App sets default playback to **CABLE Input**, captures CABLE → **Gigaport ASIO**
- Song title / seek are not available for phone→PC Bluetooth (Windows limitation)
- While Live is on, the timer shows **session elapsed** (`LIVE`)
- **Prev / Next** may not control the phone on this path

Phone/Windows may still show a short confirm toast during Pair — that cannot be removed.

Console:
```
[windows_cable] default playback → 'CABLE Input'
[live_audio] mode=cable prefer_bt=True capture='…CABLE…' output='…ASIO…Gigaport…'
```

### 2) AUX (Behringer / USB interface)
- Disconnect Bluetooth in the app (or skip Connect)
- Plug phone AUX into Behringer → USB to tablet
- **Play** captures Behringer → **Gigaport ASIO**

Console:
```
[live_audio] mode=aux capture='…Behringer…' output='…ASIO…Gigaport…'
```

## 3) Demo tab
- Plays **`assets/demo.wav`** through the **same Live → Gigaport** path (audio ch1–2 + vibration ch3–6)
- Same volume / vibration / bass-cutoff controls as Now Playing
- Seek / restart work on the demo file
- Starting Demo stops Live (and vice versa) so ASIO isn’t contested

### Aurasens programs (Programs page)
- The programs are **not in the repo or the release zip** (about 4.5 GB, and Aurasens content).
  Copy the prepared `muvi-programs` folder onto the tablet as **`C:\kiosk_launcher\programs`**
  (`programs.json` + `<Title>.aif` + `<Title>.jpg`). The Programs page reads it each time it opens.
  Other folder: set `MUVI_PROGRAMS_DIR`.
- Each `.aif` is an original Aurasens track (2 ch, 48 kHz, 24-bit: 16-bit audio + 8-bit haptic
  data, 32 slots at 1500 Hz). `audio/aurasens_program.py` decodes it from disk block by block.
- Headphones/speakers get the audio. The **vibration Gigaport outputs 1–8 get Aurasens slots
  1, 3, 14, 16, 23, 24, 27, 28** (`PROGRAM_SLOT_MAP`; `"slot_map"` in `programs.json` overrides it).
  The haptics DSP is bypassed; calibration trims, on/off, zone switches and the Vibration slider still apply.


## 4) Haptics calibration (Settings)
Same model as the Raspberry Pi app: per-transducer level (dB), on/off and body position, plus an
overall haptic level. **Start calibration** pulses one Gigaport channel at a time (40 Hz,
0.8 s on / 0.4 s off) and shows where it should be felt; correct the position if it's elsewhere.
- Works with nothing playing (opens the Gigaport with silence) or over Live/Demo.
- Edits apply live; **Save** keeps them (Undo returns to the last save).
- Stored outside the app folder so updates keep it: `C:\kiosk_launcher\haptics_calibration.json`
  (source runs: `haptics_calibration.json` in the project folder).
- Applies to **Haptics** mode. The Vibration slider and zone switches still work on top of it.

**Easiest fix for WinRT errors on the tablet:** double-click `install_winrt.bat` in `D:\muvi_new`, wait for `SUCCESS`, then:

```bat
python main.py
```

`main.py` also auto-installs missing WinRT packages on startup into the same Python.

Manual:

```bat
cd D:\muvi_new
python -m pip install -r requirements.txt
python main.py
```

Always use `python -m pip` (not bare `pip`) so packages go into the same Python as `main.py`.

Close the old muve app before Play (ASIO exclusive).

**Output is always Gigaport — never set app output to VB-Cable.**


cd D:\muvi_new
python -c "import sys; print(sys.executable)"
python -m pip install --force-reinstall winrt-runtime winrt-Windows.Foundation.Collections winrt-Windows.Media.Control winrt-Windows.Foundation
python -c "import winrt.windows.foundation.collections; print('OK')"
python main.py




Disable the Windows Update service using Windows-Update-Blocker-main





pyinstaller --noconfirm --windowed --add-data "web;web" --add-data "assets;assets" main.py





@echo off
setlocal

timeout /t 15 /nobreak >nul
cd /d "%~dp0app"

"C:\Users\RLX-Satori\AppData\Local\Programs\Python\Python313\python.exe" ^
"%~dp0app\main.py" > "%~dp0startup_log.txt" 2>&1

endlocal



pyinstaller --noconfirm --windowed --add-data "web;web" --add-data "assets;assets" main.py