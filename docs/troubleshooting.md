# Troubleshooting

| Symptom | Checks and recovery |
| --- | --- |
| IP pings work but sites fail | Inspect `vlanquota dns guest inspect ""`. Check the actual lease and test DNS from a client. Apply a reachable external resolver and renew leases. The router test alone does not prove client access. |
| Restore blocked | A missing DHCP option 6 usually advertises the router. Keep external DNS or follow [DNS recovery](configuration.md). Do not remove fw4 rules manually. |
| Pending or changed DHCP | Save or discard unrelated LuCI edits. Compare DHCP with the saved option before deciding what to keep. Never commit unrelated changes as a workaround. |
| Empty LuCI response | Check `ubus -v list vlanquota`, `ubus call vlanquota list`, `vlanquota list` and `logread -e vlanquota`. Check rpcd permissions and plugin execute bits. Sign in again after rpcd reload. |
| Paused or unavailable | Check `fw4 check`, `/etc/init.d/vlanquota status`, `nft list table inet vq_guest`, stored device bindings and offload flags. Do not reset a corrupt counter to get connectivity. Restore a known-good checkpoint. |
| No renewal | Check `date`, timezone, NTP hotplug events and `vlanquota status guest`. A zero save timestamp means no verified time at that checkpoint. |
| Traffic missing | Check actual IPv4 and IPv6 routes, proxies, VPNs, other WANs, firewall includes and offloading. Compare accepted IP bytes with a controlled transfer. |
| Build missing dependencies | Match the exact SDK and firmware release. Inspect the build metadata and feed configuration. Avoid force-depends or foreign kernel packages. |

Substitute your profile name. Sanitize all outputs before sharing. For recovery see [upgrading](upgrading.md).
