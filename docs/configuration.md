# Configuration

Create your VLANs, firewall zones and DHCP pools in OpenWrt first. The quota applies to a **logical network** and its stable Layer 3 device. Do not enter a raw VLAN ID. For example, select `guest` for a routed interface using `br-guest`. Two SSIDs bridged to this device share a limit.

1. Set local time, timezone and NTP. Under **Network → Firewall → Network Quotas**, choose the Internet network with a default route. Save a common day between 1 and 31.
2. Choose a local network. In **DNS management** enter one or two reachable external IPv4 resolvers. Test from the router, apply option 6, renew DHCP leases and test from clients. Review IPv6 RDNSS separately.
3. Confirm external DNS and add a whole number of MB or GB. 1 GB equals 1,000 MB or 1,000,000,000 bytes. The maximum is 1,000,000 GB. Check that both directions increase usage.
4. **Edit** changes the limit without clearing usage. Disabled enforcement continues counting and initially retains the DNS block. **Reset counter** requires confirmation and affects only this profile. Changing the renewal day is global and requires verified time for existing profiles.

## DNS recovery

DHCP changes take effect independently of quota edits. Applying a resolver saves the original option, including its absence, in `/etc/vlanquota/NAME.option6`. The restore operation checks for external edits and pending changes. When the proxy is blocked, an absent option would advertise the router and is refused. Router addresses and ambiguous or unsupported values are refused too. Keep external DNS for enforcement. To deliberately use router DNS, first disable enforcement, save, allow router DNS explicitly, then restore and renew leases. Firewall zone permissions still apply. External DHCP, multiple pools, forced options and custom tags require manual review.

## CLI

```text
vlanquota list
vlanquota setup WAN DAY
vlanquota configure WAN DAY
vlanquota add NETWORK NUMBER MB|GB
vlanquota status NETWORK
vlanquota set NETWORK NUMBER MB|GB 0|1
vlanquota reset NETWORK confirm
vlanquota schedule DAY
vlanquota import NETWORK
vlanquota dns NETWORK inspect|restore|allow|block ""
vlanquota dns NETWORK test|apply IP[,IP]
```

Use `setup` for validated first setup. `configure` is the legacy provisioning command without the route and firewall preflight. Both require no existing profiles. `import` reads the legacy guest file. The final set argument controls enforcement. Empty DNS arguments are required. CLI reset is immediate. `tick`, `stop` and `ntp` belong to procd and hotplug. The internal engine bypasses the manager lock and must not be called directly.
