# Local network hosting MVP

The first playable session serves the compiled client, matchmaking and game socket on one URL. `node scripts/play.mjs --lan` runs the host, and on Windows forwards that adapter's game port to the Ubuntu backend. A Windows process reached the game over the host's private address and upgraded its WebSocket. Verification from a second physical LAN device remains open.

## HTTPS for LAN controllers

For a secure browser origin, give the launcher a PEM certificate chain and its PEM private key. Use a certificate the players' browsers trust, with a subject alternative name matching the address in the shared link. For an IP-address certificate, run:

```powershell
node scripts/play.mjs --lan --host <your-PC-LAN-IP> --cert C:/certs/host-chain.pem --key C:/certs/host-key.pem
```

For a DNS certificate, add `--hostname flight.example.net` and configure that name to resolve to the selected private adapter on players' computers. Replace the example addresses and file paths with the host's actual values. The launcher prints a fresh HTTPS invite. Keep the PEM key in a private host directory outside the client build tree. Both Windows and Linux terminate TLS on the selected LAN interface and forward decrypted traffic to the loopback backend. The same HTTPS origin serves the page, matchmaking and WSS flight connection. Plain HTTP remains the default when the PEM options are omitted.

A temporary Windows host with a certificate matching its LAN IP passed a certificate-verified HTTPS health request, invite validation and same-origin Colyseus join through a WSS room socket. The client received authoritative flight state. A mismatched HTTP Origin was rejected. Only the test client process trusted the ephemeral certificate. The temporary host was stopped, both listeners closed and its test certificate and key were removed. Browser trust on a physical M1 and physical controller input remain unverified.

One host serves the browser client and multiplayer endpoint to peers on its LAN. Clients derive the endpoint from the browser's page origin and the `/game` proxy path, so they do not connect to their own `localhost`. The host's LAN address or a configured local hostname is used in the shared URL. The same origin must carry both matchmaking HTTP and the room WebSocket upgrade, including the actual URL returned by the pinned SDK.

Use explicit host binding and an explicit permitted host/origin list for a LAN session, with strict ports; local development defaults remain loopback. PostgreSQL remains bound to host loopback. Never automatically modify the firewall or expose database ports. The host must grant any necessary OS firewall permission. WSL networking and a Windows-hosted browser server may need different forwarding; detect and document actual access rather than assuming WSL localhost forwarding works across LAN hosts.

Acceptance: at least two distinct devices or isolated clients, including a second LAN device, load the client from the host URL, join the same room through `/game`, exchange authoritative state and reconnect. Verify the observed game WebSocket and origin, not merely Vite HMR or matchmaking. HTTPS/WSS is required for secure deployment and may be needed for browser features; verify Chrome's actual GPU capabilities on each tested origin. A localhost Node-only smoke test is not this acceptance.
