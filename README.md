# VLAN Quota for OpenWrt

Set a shared monthly upload and download limit for each routed OpenWrt network. Manage profiles in **Network → Firewall → Network Quotas**. Each profile has a limit, a counter, and an enforcement switch. Profiles use one configurable monthly renewal day.

## Compatibility

This is an early release candidate for OpenWrt with LuCI, firewall4 and nftables. The first deployment used OpenWrt 23.05.6 on a ZTE MF286R. The app selects OpenWrt logical networks and validates their L3 devices. The installer is architecture-independent shell and JavaScript.

- Use a single routed Internet uplink with stable device names. Traffic in both directions must use that uplink. An IPv6 path using a different device, multi-WAN, dynamic PPPoE, Internet tunnels, and router-hosted proxies need a separate traffic policy.
- Use firewall4 automatic includes and disable both software and hardware flow offloading in LuCI before enabling profiles. The app uses packet mark bit `0x10000000`. Check for conflicts with custom nftables rules and policy routing.
- Configure the VLANs, DHCP, zones, and forwarding in OpenWrt. Quotas cover forwarded traffic between each profiled network and the selected uplink. Same-VLAN traffic and router-local services have their own access policies.
- Serve external DNS addresses through DHCP or configure them directly on clients. Profiles block router-local TCP and UDP port 53 to prevent unmetered DNS proxy traffic. Renew DHCP leases when you enable a profile on an existing network. Review reachable alternate Internet and proxy paths before enforcing quotas.

## Install

Transfer the repository archive to the router and extract it. Over SSH, from the extracted directory:

```sh
sysupgrade -b /tmp/before-vlanquota.tar.gz
sh install.sh
vlanquota list
```

Keep a copy of the backup off the router. The installer checks prerequisites and firewall syntax. It restarts rpcd and starts the service. Profiles are added separately in LuCI. A LuCI sign-in may be needed after rpcd restarts.

Open **Network → Firewall → Network Quotas** to choose an Internet uplink and a renewal day. The wizard lists logical networks that have a default route on a stable device. It checks firewall4 and offloading before saving. Then choose a local network, enter the monthly limit in whole decimal MB or GB, and confirm that clients use external DNS. The app does not change DHCP or DNS settings for you.

The overview lists eligible routed networks and shows usage, remaining allowance, and status together. Use **Edit** to change a limit, pause enforcement, see the next reset and last saved time, or confirm a manual reset. A limit change retains the counter. Logical networks sharing an L3 device share one profile. Pausing enforcement leaves accounting and the router-local DNS rule active.

For a scripted setup with an active default route, for example `internet` and day 20:

```sh
vlanquota setup internet 20
```

To update this app from an earlier installation, save a configuration backup off the router and run `sh install.sh --upgrade` from the new extracted archive. The installer backs up replaced files under `/root/vlanquota-upgrade.*` and preserves `/etc/vlanquota`. Sign back into LuCI if needed after rpcd restarts.

## Accounting and recovery

The fw4 forwarding rules authorize current profiles before the established-flow shortcut. A separate nftables table meters packets accepted by fw4 in both directions and drops traffic over the limit. Quotas use decimal units. One GB is 1,000,000,000 bytes. The measured IP bytes can differ from a provider's billing meter.

Counters are normally saved after approximately three minutes of changed usage and at clean service stop. Exhaustion is saved on the following service cycle. A sudden power loss can lose traffic since the last successful checkpoint. Backup and restore must include `/etc/vlanquota`. A missing or invalid counter, or an expired service authorization, closes the configured uplink path while the installed firewall rules are active.

Renewal happens on the first service cycle after local midnight with verified NTP. Days 29–31 use the last day in shorter months. Set the router timezone to the intended billing timezone.

```sh
vlanquota list
vlanquota status <network>
fw4 check
logread -e vlanquota
```

## Release checks

Run `python3 check-state.py` for legacy counter imports and `python3 check-setup.py` for setup validation and RPC permissions. On Windows, set `VLANQUOTA_TEST_SHELL` to your existing Bash executable. Shell and JavaScript syntax checks can run without a router.

The initial deployment verified profile status, quota migration, firewall syntax, and the LuCI network list. Before a public release, validate a low-cap upload and download, established TCP cutoff, profile isolation, reload and reboot persistence, NTP renewal, and a second device using DSA. Run traffic tests on a dedicated test profile.

## Source layout

- `install.sh` installs the runtime and checks prerequisites.
- `files/usr/sbin/vlanquota` handles network profile configuration, validation, and locking.
- `files/usr/libexec/vlanquota-engine` handles nftables accounting, persistent counters, and renewal.
- `files/usr/libexec/rpcd/vlanquota` and the matching ACL expose the permitted LuCI operations.
- `files/www/luci-static/resources/view/firewall/vlanquota.js` implements the LuCI page.
