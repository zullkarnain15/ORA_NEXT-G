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

## Verified read-only assessment

| Check | Result | Evidence |
|---|---|---|
| SSH access | VERIFIED | BatchMode connection succeeded; remote user is `ubuntu`; details intentionally not committed |
| CPU | VERIFIED | 2 vCPU, x86_64, Intel Xeon-class host |
| RAM | VERIFIED | 1,967 MB total; 395 MB used and 1,571 MB available at assessment time |
| Swap | VERIFIED | 1.9 GB configured; 0 used at assessment time |
| Storage | VERIFIED | 50 GB ext4 root filesystem; 5.3 GB used, 42 GB available, 12% used |
| OS/kernel | VERIFIED | Ubuntu 24.04; Linux 6.8.0-138-generic |
| Uptime/load | VERIFIED | Approximately 1 hour 12 minutes; load 0.04/0.13/0.07 at assessment time |
| Timezone | VERIFIED difference | `Asia/Shanghai`, not the planned `Asia/Jakarta` |
| Relevant services | VERIFIED | SSH and unattended-upgrades active; Nginx, PostgreSQL, Docker, and Node.js absent |
| Listening ports | VERIFIED summary | SSH and local DNS listeners only; no HTTP/HTTPS listener observed |
| Firewall | PARTIAL | UFW service is enabled, but status requires root and was not elevated |
| Updates | VERIFIED | 107 upgradeable packages reported; no update command was run |
| Baseline logs | VERIFIED | Journald reported approximately 16 MB |
| Privileges | VERIFIED summary | `ubuntu` is sudo-capable; no privileged command was executed |

The assessment was read-only. No package update, installation, restart, firewall change, DNS change, or privileged command was performed.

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

The measured 2 vCPU/approximately 1.97 GB RAM/50 GB root target matches the advertised pilot shape. The host currently has substantial baseline headroom because the application stack is not installed. This is not evidence of capacity for production concurrency, background GPS processing, Chromium/Playwright scraping, or large backup retention. STRAVA_SYNC remains on ROG Phone 6/Termux during the pilot.

