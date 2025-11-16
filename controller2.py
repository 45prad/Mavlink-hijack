#!/usr/bin/env python3
# controller_patrol.py
# Legit controller: continuously patrols by sending commands to the MAVProxy MitM.

import time
from pymavlink import mavutil

def send_heartbeat(m):
    """Send a GCS-type heartbeat message."""
    m.mav.heartbeat_send(
        mavutil.mavlink.MAV_TYPE_QUADROTOR,      # Pretend to be a quadrotor
        mavutil.mavlink.MAV_AUTOPILOT_GENERIC,   # Generic autopilot
        mavutil.mavlink.MAV_MODE_FLAG_MANUAL_INPUT_ENABLED | mavutil.mavlink.MAV_MODE_FLAG_STABILIZE_ENABLED,
        0,
        mavutil.mavlink.MAV_STATE_ACTIVE
    )

def send_ned_velocity_once(m, vx, vy, vz):
    """Send a single NED velocity command (velocity only)."""
    mask = 0b0000111111000111
    m.mav.set_position_target_local_ned_send(
        0, m.target_system, m.target_component,
        mavutil.mavlink.MAV_FRAME_LOCAL_NED,
        mask, 0, 0, 0, vx, vy, vz, 0, 0, 0, 0, 0
    )

def patrol_loop(m, speed, leg_seconds, hb_interval):
    """Main patrol logic — moves in a continuous square."""
    legs = [
        (speed, 0, 0), (0, speed, 0), (-speed, 0, 0), (0, -speed, 0)
    ]
    leg = 0
    next_hb = time.time() + hb_interval
    print("[controller] Starting patrol. CTRL+C to stop.")
    try:
        while True:
            now = time.time()
            if now >= next_hb:
                send_heartbeat(m)
                next_hb = now + hb_interval
            vx, vy, vz = legs[leg]
            t_end = time.time() + leg_seconds
            while time.time() < t_end:
                send_ned_velocity_once(m, vx, vy, vz)
                time.sleep(1.0)
            leg = (leg + 1) % len(legs)
    except KeyboardInterrupt:
        print("\n[controller] Stopped by user.")

def main():
    # 🔧 CONFIGURATION CHANGE HERE
    # This now points to the port MAVProxy will be listening on.
    conn_str = "udpout:127.0.0.1:14550"
    sysid = 20
    speed = 1.0
    leg_seconds = 6.0
    hb_interval = 2.0

    print(f"[controller] Connecting to MAVProxy at {conn_str} (sysid={sysid})...")
    m = mavutil.mavlink_connection(conn_str, source_system=sysid)
    time.sleep(0.2)
    for _ in range(2):
        send_heartbeat(m)
        time.sleep(0.1)
    patrol_loop(m, speed, leg_seconds, hb_interval)

if __name__ == "__main__":
    main()