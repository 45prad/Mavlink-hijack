import socket
from pymavlink import mavutil

# UDP target
target_ip = "127.0.0.1"
target_port = 14550

sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)

# MAVLink settings
sysid = 1
compid = 1

mav = mavutil.mavlink.MAVLink(None)
mav.srcSystem = sysid
mav.srcComponent = compid


def send_velocity_once(vx, vy, vz):

    type_mask = 255  # Ignore everything except velocity

    msg = mav.set_position_target_local_ned_encode(
        0,                        # time_boot_ms
        sysid,
        compid,
        mavutil.mavlink.MAV_FRAME_LOCAL_NED,
        type_mask,
        0, 0, 0,     # x, y, z ignored
        vx, vy, vz,  # velocity
        0, 0, 0,     # accel ignored
        0, 0         # yaw ignored
    )

    packet = msg.pack(mav)
    sock.sendto(packet, (target_ip, target_port))
    print(f"[OK] Sent velocity once → vx={vx}, vy={vy}, vz={vz}")


if __name__ == "__main__":
    send_velocity_once(1.0, 0.0, 0.0)
