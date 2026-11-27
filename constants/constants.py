"""Python constants for Muvi (the UI's constants are in web/constants/constants.js)."""

# Activation: same serial admin server and API as Satori / BrainGym (POST /api/verify).
SERIAL_ADMIN_URL = "https://serialmanager--serial-admin.us-east4.hosted.app"

# Serial = <device initial><tablet serial><language initial>-<2 chars>, e.g. M8721490E-YU.
# Tablet serial = BIOS serial without its leading "R". Language initial from DEFAULT_LANGUAGE.
SERIAL_DEVICE_INITIAL = "M"   # Muvi (first letter of the device name in the serial admin)
DEFAULT_LANGUAGE = "en"

# Online updates (Settings -> Software update) need a one-time 4-digit update code from support,
# created in the serial admin (same flow as Satori). Beta tablets (update_channel.txt) skip it.
UPDATE_CODE_REQUIRED = True
