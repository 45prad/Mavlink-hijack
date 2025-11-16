#!/usr/bin/env python3
# controller_patrol.py
# Legit controller: continuously patrols (square) by sending repeating NED velocity setpoints and heartbeats.


import time
from pymavlink import mavutil


def send_heartbeat(m):
    """Send a GCS-type heartbeat message."""
    m.mav.heartbeat_send(
        mavutil.mavlink.MAV_TYPE_GCS,
        mavutil.mavlink.MAV_AUTOPILOT_INVALID,
        0, 0, 0
    )


def send_ned_velocity_once(m, vx, vy, vz):
    """Send a single NED velocity command (velocity only)."""
    mask = 0b0000111111000111  # ignore everything except velocity
    m.mav.set_position_target_local_ned_send(
        0,  # time_boot_ms (not used)
        m.target_system,
        m.target_component,
        mavutil.mavlink.MAV_FRAME_LOCAL_NED,
        mask,
        0, 0, 0,          # position (ignored)
        vx, vy, vz,        # velocity (m/s)
        0, 0, 0,           # acceleration (ignored)
        0, 0               # yaw, yaw_rate (ignored)
    )


def patrol_loop(m, speed, leg_seconds, hb_interval):
    """Main patrol logic — moves in a continuous square."""
    legs = [
        (speed, 0, 0),   # forward (north)
        (0, speed, 0),   # right (east)
        (-speed, 0, 0),  # backward (south)
        (0, -speed, 0)   # left (west)
    ]

    leg = 0
    next_hb = time.time() + hb_interval
    print("[controller] Starting patrol. CTRL+C to stop.")

    try:
        while True:
            now = time.time()
            # Send heartbeat periodically
            if now >= next_hb:
                send_heartbeat(m)
                next_hb = now + hb_interval

            # Current leg movement
            vx, vy, vz = legs[leg]
            t_end = time.time() + leg_seconds

            # Send velocity setpoints at 10 Hz
            while time.time() < t_end:
                send_ned_velocity_once(m, vx, vy, vz)
                time.sleep(1.0)

            # Next leg in the square
            leg = (leg + 1) % len(legs)

    except KeyboardInterrupt:
        print("\n[controller] Stopped by user.")


def main():
    # 🔧 Hardcoded configuration
    conn_str = "udpout:127.0.0.1:14550"  # Connection to autopilot
    sysid = 20                            # This script's MAVLink system ID
    speed = 1.0                           # m/s
    leg_seconds = 6.0                     # seconds per leg
    hb_interval = 2.0                     # seconds between heartbeats

    # Establish MAVLink connection
    print(f"[controller] Connecting to {conn_str} (sysid={sysid})...")
    m = mavutil.mavlink_connection(conn_str, source_system=sysid)
    time.sleep(0.2)

    # Send initial heartbeats
    for _ in range(2):
        send_heartbeat(m)
        time.sleep(0.1)

    # Begin patrol loop
    patrol_loop(m, speed, leg_seconds, hb_interval)


if __name__ == "__main__":
    main()
