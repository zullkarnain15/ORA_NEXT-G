# VPS Infrastructure Assessment

## Target specification

These values are user-reported project inputs, not independent measurements:

| Resource | Target |
|---|---:|
| Provider | SumoPod |
| CPU | 2 vCPU |
| RAM | 2 GB |
| Storage | 50 GB |
| OS | Ubuntu 24.04 LTS |
| Domain | `lab-ora.web.id` |
| Purpose | ORA_NEXT-G pilot |

The corrected storage capacity is **50 GB**. All allocation and acceptance criteria in Sprint 0.3 use 50 GB.

## Verification status

| Check | Result | Evidence |
|---|---|---|
| SSH access | NOT AVAILABLE | No SSH alias, private key, or authorized connection is configured locally; only `known_hosts` files were present |
| Ubuntu version | NOT VERIFIED | Requires read-only SSH |
| CPU/RAM/swap/disk/filesystem | NOT VERIFIED | Requires read-only SSH |
| Services, ports, firewall, SSH config | NOT VERIFIED | Requires read-only SSH |
| Timezone and updates | NOT VERIFIED | Requires read-only SSH |
| Baseline resource use | NOT VERIFIED | Requires read-only SSH |

No VPS command, installation, restart, firewall change, or configuration change was performed.

## Required read-only checklist after authorization

```sh
hostnamectl
nproc
free -h
swapon --show
df -hT
lsblk -o NAME,SIZE,FSTYPE,MOUNTPOINTS
systemctl --type=service --state=running
ss -tulpen
sudo ufw status verbose
sshd -T | grep -E '^(permitrootlogin|passwordauthentication|pubkeyauthentication|port) '
timedatectl
apt list --upgradable
systemctl is-enabled nginx postgresql docker 2>/dev/null
systemctl is-active nginx postgresql docker 2>/dev/null
ps -eo pid,comm,%cpu,%mem,rss,args --sort=-%mem | head -n 20
```

The checklist must be executed only by an authorized operator and its output must remain outside this public repository. Redact addresses, usernames, process arguments, and other sensitive details before sharing.

## Suitability

The 2 vCPU/2 GB target is suitable for a lightweight pilot with one FastAPI worker, conservative PostgreSQL settings, Nginx, and low-volume administration. It is not evidence of capacity for production concurrency, background GPS processing, Chromium/Playwright scraping, or large backup retention. STRAVA_SYNC remains on ROG Phone 6/Termux during the pilot.

