"""
Tablet identification for activation and the info popup.

device_id()  -> the tablet's BIOS serial (e.g. R8721490). Shown in the info popup and sent
                to the activation server. If the BIOS serial can't be read it falls back to
                all hardware identifiers, unhashed, always in this order:

    <BIOS serial>-<motherboard serial>-<hardware UUID>-<Windows machine GUID>

Missing or placeholder values ("To be filled by O.E.M.", "Default string", 000..., FFF...)
are written as NA so every part keeps its position. Dashes inside the UUID/GUID are removed
so "-" only separates the four parts.

    tablet_serial()              -> "8721490"        (BIOS serial without its leading "R")
    build_activation_serial("YU") -> "M8721490E-YU"  (backend formula, language from constants)
"""
from __future__ import annotations

import hashlib
import json
import os
import platform
import sys
from pathlib import Path

_PLACEHOLDERS = {
    "", "none", "null", "na", "n/a", "not applicable", "invalid", "oem", "default", "default string",
    "to be filled by o.e.m.", "to be filled by oem", "system serial number", "base board serial number",
    "chassis serial number", "serial number", "0", "0123456789", "123456789", "1234567890",
}

_cache = None


def _clean(value) -> str:
    text = str(value or "").strip()
    if text.lower() in _PLACEHOLDERS:
        return ""
    compact = text.replace("-", "").replace(" ", "")
    if not compact or len(set(compact.upper())) <= 1:      # 00000000 / FFFFFFFF / ----
        return ""
    return text


def _wmi_ids() -> dict:
    ids = {"bios": "", "board": "", "uuid": ""}
    try:
        try:
            import pythoncom
            pythoncom.CoInitialize()
        except Exception:  # noqa: BLE001
            pass
        import wmi
        conn = wmi.WMI()
        try:
            ids["bios"] = _clean(conn.Win32_BIOS()[0].SerialNumber)
        except Exception as exc:  # noqa: BLE001
            print(f"[DeviceInfo] BIOS serial: {exc!r}")
        try:
            ids["board"] = _clean(conn.Win32_BaseBoard()[0].SerialNumber)
        except Exception as exc:  # noqa: BLE001
            print(f"[DeviceInfo] board serial: {exc!r}")
        try:
            ids["uuid"] = _clean(conn.Win32_ComputerSystemProduct()[0].UUID).replace("-", "").upper()
        except Exception as exc:  # noqa: BLE001
            print(f"[DeviceInfo] UUID: {exc!r}")
    except Exception as exc:  # noqa: BLE001 - not Windows / WMI unavailable
        print(f"[DeviceInfo] WMI not available: {exc!r}")
    return ids


def _mac_serial() -> str:
    """Mac hardware serial (same as 'Serial Number' in About This Mac) - for dev machines."""
    import subprocess
    try:
        out = subprocess.run(
            ["/usr/sbin/ioreg", "-c", "IOPlatformExpertDevice", "-d", "2"],
            capture_output=True, text=True, timeout=5,
        ).stdout
    except (OSError, subprocess.SubprocessError):
        return ""
    for line in out.splitlines():
        if "IOPlatformSerialNumber" in line and "=" in line:
            return _clean(line.split("=", 1)[1].strip().strip('"'))
    return ""


def _machine_guid() -> str:
    try:
        import winreg
        flags = winreg.KEY_READ | getattr(winreg, "KEY_WOW64_64KEY", 0)
        with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Cryptography", 0, flags) as key:
            value, _ = winreg.QueryValueEx(key, "MachineGuid")
            return _clean(value).replace("-", "").upper()
    except Exception:  # noqa: BLE001
        return ""


def hardware_ids() -> dict:
    """{'bios', 'board', 'uuid', 'machine'} - empty string when not available. Cached."""
    global _cache
    if _cache is None:
        if platform.system() == "Darwin":
            ids = {"bios": _mac_serial(), "board": "", "uuid": ""}   # Mac: hardware serial
        else:
            ids = _wmi_ids()
        ids["machine"] = _machine_guid()
        _cache = ids
        print(f"[DeviceInfo] hardware ids: {ids}")
    return dict(_cache)


def bios_serial() -> str:
    return hardware_ids().get("bios", "")


def device_id() -> str:
    """BIOS serial when available, otherwise all hardware IDs joined with '-'."""
    bios = bios_serial()
    if bios:
        return bios
    ids = hardware_ids()
    parts = [ids.get(k) or "NA" for k in ("bios", "board", "uuid", "machine")]
    if all(p == "NA" for p in parts):
        # Not a Windows tablet (e.g. a dev Mac): old style ID so the app still works.
        info = platform.system() + platform.machine() + platform.processor()
        return hashlib.md5(info.encode()).hexdigest()[:16]
    return "-".join(parts)


def tablet_serial() -> str:
    """Tablet serial as used by the serial admin: BIOS serial without the leading 'R'."""
    bios = bios_serial().strip().upper()
    if bios.startswith("R"):
        bios = bios[1:]
    return bios


_LANGUAGE_INITIALS = {"en": "E", "de": "D", "cn": "C"}


def build_activation_serial(code: str):
    """
    Full serial from the 2-character code the team types, e.g. 'yu' -> 'M8721490E-YU'.

    Same formula as the backend: <device initial><tablet serial><language initial>-<code>.
    A full serial typed by hand (contains '-') is used as-is.
    Returns None if the tablet serial can't be read (then the full serial must be typed).
    """
    code = (code or "").strip().upper()
    if not code:
        return None
    if "-" in code:
        return code
    tablet = tablet_serial()
    if not tablet:
        return None
    from constants.constants import DEFAULT_LANGUAGE, SERIAL_DEVICE_INITIAL
    language = _LANGUAGE_INITIALS.get((DEFAULT_LANGUAGE or "en").strip().lower(), "E")
    return f"{SERIAL_DEVICE_INITIAL}{tablet}{language}-{code}"


def activation_path() -> Path:
    """Muvi keeps activation.json outside the app folder (same place as main.py's _launcher_file):
    C:\\kiosk_launcher\\activation.json on the tablet, the project folder in source runs."""
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent.parent / "activation.json"
    return Path(__file__).resolve().parent / "activation.json"


def activation_record() -> dict:
    """Contents of activation.json (serial + the device ID sent at activation), or {}."""
    try:
        data = json.loads(activation_path().read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) and data.get("serial") else {}


def activation_serial() -> str:
    """Serial entered at activation (activation.json, see activation_path())."""
    return str(activation_record().get("serial") or "").strip()


def activation_device_id() -> str:
    """Device ID the server stored at activation (old tablets: the old hash)."""
    return str(activation_record().get("device_id") or "").strip()


def short_serial(serial: str) -> str:
    """'B111111E-ZS' -> '111111'. Unexpected formats are returned unchanged."""
    serial = (serial or "").strip()
    head = serial.split("-", 1)[0].strip()
    if len(head) > 2:
        return head[1:-1]
    return serial
