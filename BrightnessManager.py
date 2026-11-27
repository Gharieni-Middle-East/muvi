"""
Brightness control for Windows tablets using WMI (Windows Management Instrumentation).
Works on Windows Vista and later. Not all monitors support WMI brightness control.
"""
import platform

WMI_AVAILABLE = False
try:
    if platform.system() == "Windows":
        import wmi
        WMI_AVAILABLE = True
except ImportError:
    WMI_AVAILABLE = False


class BrightnessManager:
    """Control screen brightness on Windows tablets using WMI"""

    def __init__(self):
        self.wmi_connection = None
        self._initialize_wmi()

    def _initialize_wmi(self):
        """Initialize WMI connection for brightness control"""
        if not WMI_AVAILABLE:
            if platform.system() != "Windows":
                print("BrightnessManager: Brightness control is only available on Windows.")
            else:
                print("BrightnessManager: WMI not available. On Windows tablet install: pip install wmi")
            return

        try:
            self.wmi_connection = wmi.WMI(namespace=r"root\WMI")
            print("BrightnessManager initialized successfully")
        except Exception as e:
            print(f"BrightnessManager: Error initializing WMI: {e}")
            self.wmi_connection = None

    def is_available(self):
        """Return True if brightness control is available"""
        return self.wmi_connection is not None

    def get_brightness(self):
        """Get current brightness level (0-100). Returns None if unavailable."""
        if not self.wmi_connection:
            return None

        try:
            monitors = self.wmi_connection.WmiMonitorBrightness()
            for monitor in monitors:
                return monitor.CurrentBrightness
        except Exception as e:
            print(f"BrightnessManager: Error getting brightness: {e}")
            return None

    def set_brightness(self, brightness):
        """
        Set brightness level (0-100).

        Args:
            brightness (int): Brightness level from 0 to 100

        Returns:
            bool: True if set successfully
        """
        if not self.wmi_connection:
            print("BrightnessManager: WMI not available. Cannot set brightness.")
            return False

        brightness = max(0, min(100, int(brightness)))

        try:
            brightness_methods = self.wmi_connection.WmiMonitorBrightnessMethods()
            for method in brightness_methods:
                method.WmiSetBrightness(Timeout=0, Brightness=brightness)
            return True
        except Exception as e:
            print(f"BrightnessManager: Error setting brightness: {e}")
            return False


# --------------------------------------------------------------------------- #
# Muvi: one worker thread for every WMI call (the class above is Welnamis's, unchanged)
# --------------------------------------------------------------------------- #
import threading
import time

BRIGHTNESS_MIN = 10      # percent; never 0, so the kiosk screen can't be made completely dark
BRIGHTNESS_MAX = 100
APPLY_EVERY_S = 0.1      # slider drags: at most one WMI call per 100 ms


def clamp_brightness(value, default=BRIGHTNESS_MAX):
    """Any input -> int percent in BRIGHTNESS_MIN..BRIGHTNESS_MAX."""
    try:
        level = int(round(float(value)))
    except (TypeError, ValueError):
        level = default
    return max(BRIGHTNESS_MIN, min(BRIGHTNESS_MAX, level))


class BrightnessWorker:
    """
    Owns a BrightnessManager on its own thread. WMI is COM, and COM objects belong to the thread
    that created them, so this thread calls CoInitialize once and makes every WMI call itself.

    set(level) only stores the wanted level. The thread applies the newest one at most every
    APPLY_EVERY_S, so a slider drag doesn't flood WMI and the last value always lands.
    `available` turns True once WMI could read the current brightness (a display without WMI
    brightness, or not Windows, stays False).
    """

    def __init__(self, initial=None, enabled=True):
        self.available = False
        self.read_at_start = None          # brightness Windows had before Muvi applied its own
        self._cond = threading.Condition()
        self._wanted = None if initial is None else clamp_brightness(initial)
        self._stop = False
        self._thread = None
        if enabled:
            self._thread = threading.Thread(target=self._run, name="brightness", daemon=True)
            self._thread.start()
        else:
            print("BrightnessManager: brightness control switched off (BRIGHTNESS_CONTROL_ENABLED)")

    def set(self, level):
        with self._cond:
            self._wanted = clamp_brightness(level)
            self._cond.notify()

    def stop(self):
        with self._cond:
            self._stop = True
            self._cond.notify()

    def _run(self):
        try:
            import pythoncom
            pythoncom.CoInitialize()
        except Exception:  # noqa: BLE001 - not Windows
            pass
        manager = BrightnessManager()
        if manager.is_available():
            self.read_at_start = manager.get_brightness()
            self.available = self.read_at_start is not None
            if not self.available:
                print("BrightnessManager: this display has no WMI brightness control")
        if not self.available:
            return
        print(f"BrightnessManager: current brightness {self.read_at_start}%")
        last = 0.0
        while True:
            with self._cond:
                while self._wanted is None and not self._stop:
                    self._cond.wait()
                if self._stop:
                    return
            wait = APPLY_EVERY_S - (time.monotonic() - last)
            if wait > 0:
                time.sleep(wait)          # newer set() calls replace the value meanwhile
            with self._cond:
                level, self._wanted = self._wanted, None
            if level is None:
                continue
            manager.set_brightness(level)
            last = time.monotonic()
