# Domain and Network Plan

## Current assessment

`lab-ora.web.id` did not resolve to an A or AAAA record from either the development workstation or the VPS at assessment time. The VPS resolver returned `SERVFAIL`, and HTTP/HTTPS checks returned no response. This is a current observation, not proof that DNS is absent globally; verify with the DNS provider and an independent resolver.

No DNS record, certificate, firewall, or routing change was made.

## Desired routing

| URL | Destination |
|---|---|
| `https://lab-ora.web.id/` | Participant PWA static build |
| `https://lab-ora.web.id/admin/` | Admin Center static build |
| `https://lab-ora.web.id/api/` | FastAPI reverse proxy |

## Required DNS work, not executed

1. Confirm domain ownership and the intended VPS public IPv4/IPv6 addresses.
2. Create the minimum required A/AAAA records at the authoritative DNS provider.
3. Confirm propagation using multiple independent resolvers.
4. Configure Nginx server names only after DNS points to the authorized host.
5. Obtain and renew a certificate through an approved ACME process.
6. Verify HTTP-to-HTTPS redirect, HSTS policy, certificate chain, and same-origin paths.

Avoid wildcard records and expose no direct database or FastAPI port. If IPv6 is not configured and tested, do not publish an AAAA record. The host currently has no observed HTTP/HTTPS listener, so Nginx and certificates remain future provisioning steps.

