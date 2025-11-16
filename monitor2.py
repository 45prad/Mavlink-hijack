from pymavlink import mavutil
import requests
import time

MAVLINK_PORT = "udp:127.0.0.1:14560"
DASHBOARD_URL = "http://localhost:3000/api/telemetry"

# Legitimate system ID
LEGIT_SYSID = 20

# Track known attackers
detected_attackers = set()

def forward_to_dashboard(payload):
    try:
        requests.post(DASHBOARD_URL, json=payload, timeout=2)
    except Exception as e:
        print(f"[ERR] Dashboard send failed: {e}")

def handle_message(msg):
    sysid = msg.get_srcSystem()
    msg_type = msg.get_type()
    
    # Determine if this is an attack
    is_attack = False
    attack_type = "normal"
    
    if sysid != LEGIT_SYSID:
        is_attack = True
        attack_type = "system_id_spoofing"
        if sysid not in detected_attackers:
            detected_attackers.add(sysid)
            print(f"🚨 NEW ATTACKER DETECTED: System ID {sysid}")
    
    # Check for suspicious message patterns
    if msg_type == "SET_POSITION_TARGET_LOCAL_NED":
        vx = getattr(msg, "vx", 0)
        vy = getattr(msg, "vy", 0)
        vz = getattr(msg, "vz", 0)
        
        # Detect abnormal velocity commands
        if abs(vx) > 5 or abs(vy) > 5 or abs(vz) > 2:
            is_attack = True
            attack_type = "velocity_injection"
    
    elif msg_type == "COMMAND_LONG":
        command = getattr(msg, "command", None)
        # Detect dangerous commands from non-legitimate sources
        if command in [176, 400, 183, 184]:  # ARM, MODE_CHANGE, etc.
            if sysid != LEGIT_SYSID:
                is_attack = True
                attack_type = "command_injection"
    
    elif msg_type == "HEARTBEAT":
        type_val = getattr(msg, "type", None)
        # Detect GCS spoofing
        if type_val == 6 and sysid != LEGIT_SYSID:  # MAV_TYPE_GCS
            is_attack = True
            attack_type = "gcs_spoofing"
    
    # Prepare payload
    payload = {
        "msg_type": msg_type,
        "sysid": sysid,
        "is_attack": is_attack,
        "attack_type": attack_type if is_attack else "none",
        "timestamp": round(time.time(), 2)
    }
    
    # Add message-specific data
    if msg_type == "SET_POSITION_TARGET_LOCAL_NED":
        payload.update({
            "vx": getattr(msg, "vx", None),
            "vy": getattr(msg, "vy", None),
            "vz": getattr(msg, "vz", None)
        })
    elif msg_type == "COMMAND_LONG":
        payload.update({
            "command": getattr(msg, "command", None),
            "param1": getattr(msg, "param1", None)
        })
    
    return payload

def main():
    print(f"[+] MAVLink Security Monitor started on {MAVLINK_PORT}")
    print(f"[+] Legitimate System ID: {LEGIT_SYSID}")
    print(f"[+] Monitoring for attacks: System ID spoofing, Command injection, Velocity injection")
    
    mav = mavutil.mavlink_connection(MAVLINK_PORT)

    while True:
        msg = mav.recv_match(blocking=True, timeout=1)
        if not msg:
            continue

        payload = handle_message(msg)
        
        # Color-coded logging
        if payload["is_attack"]:
            color = "\x1b[31m"  # Red
            tag = f"[ATTACK: {payload['attack_type']}]"
        else:
            color = "\x1b[32m"  # Green  
            tag = "[SECURE]"
        
        sysid = payload["sysid"]
        msg_type = payload["msg_type"]
        
        print(f"{color}{tag} [SYS {sysid}] {msg_type}\x1b[0m")
        
        if payload["is_attack"]:
            print(f"    🚨 ALERT: {payload['attack_type']} detected!")
        
        forward_to_dashboard(payload)

if __name__ == "__main__":
    main()