# mav_relay.py
# Minimal MAVLink relay: forward SET_POSITION_TARGET_LOCAL_NED messages (sysid + vx/vy/vz)
# and tag each message as 'ground_station' or 'attacker' based on a simple sysid whitelist.

from pymavlink import mavutil
import requests
import time

# Bind/listen MAVLink (incoming) here:
MAVLINK_PORT = "udp:127.0.0.1:14550"

# Dashboard endpoint to receive the minimal telemetry
DASHBOARD_URL = "http://localhost:3000/api/telemetry"

# Whitelist of known legit controller system IDs (edit to match your setup)
KNOWN_SYSIDS = {20}

def forward_to_dashboard(payload):
    """POST minimal payload to dashboard; swallow errors so relay keeps running."""
    try:
        requests.post(DASHBOARD_URL, json=payload, timeout=2)
    except Exception as e:
        print(f"[ERR] Dashboard send failed: {e}")

def handle_set_position_msg(msg):
    """
    Extract the NED velocity fields and source sysid.
    Return a compact dict containing only the fields we forward.
    """
    sysid = msg.get_srcSystem()
    # defensive attribute access; pymavlink messages may or may not contain the fields
    vx = getattr(msg, "vx", None)
    vy = getattr(msg, "vy", None)
    vz = getattr(msg, "vz", None)

    source = "ground_station" if sysid in KNOWN_SYSIDS else "attacker"

    payload = {
        "msg_type": "SET_POSITION_TARGET_LOCAL_NED",
        "sysid": sysid,
        "vx": vx,
        "vy": vy,
        "vz": vz,
        "source": source,
        "timestamp": round(time.time(), 2)
    }
    return payload

def main():
    print(f"[+] Listening for MAVLink on {MAVLINK_PORT}")
    mav = mavutil.mavlink_connection(MAVLINK_PORT)

    while True:
        # wait up to 1s for a message
        msg = mav.recv_match(blocking=True, timeout=1)
        if not msg:
            continue

        # Only process SET_POSITION_TARGET_LOCAL_NED messages
        if msg.get_type() != "SET_POSITION_TARGET_LOCAL_NED":
            continue

        payload = handle_set_position_msg(msg)
        sysid = payload["sysid"]
        source = payload["source"]

        # Console log for quick local visibility
        print(f"[SYS {sysid}] SET_POSITION_TARGET_LOCAL_NED from {source} -> vx={payload['vx']} vy={payload['vy']} vz={payload['vz']}")

        # Forward minimal payload to dashboard
        forward_to_dashboard(payload)

if __name__ == "__main__":
    main()
