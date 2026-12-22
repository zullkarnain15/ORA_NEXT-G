# Domain and Network Plan

## Current assessment

Read-only verification now confirms `lab-ora.web.id` is delegated to `ns1.sumopod.com` and `ns2.sumopod.com`. Google DNS, Cloudflare DNS, both Sumopod authoritative nameservers, and the local workstation resolve the same A record. No AAAA record was returned. The DNS A record matches the configured SSH alias target without publishing the address here.

The VPS returned connection failure for both HTTP and HTTPS because Nginx/TLS have not been provisioned. DNS is READY; web service/TLS readiness is PENDING.

No DNS record, certificate, firewall, or routing change was made.

## Desired routing

| URL | Destination |
|---|---|
| `https://lab-ora.web.id/` | Participant PWA static build |
| `https://lab-ora.web.id/admin/` | Admin Center static build |
| `https://lab-ora.web.id/api/` | FastAPI reverse proxy |

## Required DNS work, not executed

1. Confirm domain ownership and retain the verified A record.
2. Configure Nginx server names only after provisioning approval.
3. Obtain and renew a certificate through an approved ACME process.
4. Verify HTTP-to-HTTPS redirect, HSTS policy, certificate chain, and same-origin paths.

Avoid wildcard records and expose no direct database or FastAPI port. If IPv6 is not configured and tested, do not publish an AAAA record. The host currently has no observed HTTP/HTTPS listener, so Nginx and certificates remain future provisioning steps.

