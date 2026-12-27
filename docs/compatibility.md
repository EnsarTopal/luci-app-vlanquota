# Compatibility

This beta targets routed OpenWrt networks with LuCI, firewall4 and nftables. The SDKs use the x86/64 target to generate architecture-independent scripts and catalogs. Kernel modules and runtime dependencies must come from the router’s own feeds. A build result does not certify a router, switch or firmware image.

| SDK release | Manager | App and Turkish catalog | Device validation |
| --- | --- | --- | --- |
| 23.05.6 | opkg (IPK) | Built and inspected | NOT TESTED |
| 24.10.8 | opkg (IPK) | Built and inspected | NOT TESTED |
| 25.12.7 | apk (APK) | Built and inspected | NOT TESTED |

The [first successful matrix](https://github.com/EnsarTopal/luci-app-vlanquota/actions/runs/52086328069) produced IPK packages marked `all` and APK packages marked `noarch`. The 23.05 LuCI rules omit the package release suffix on the app. The 24.10 and 25.12 rules add `-r1`.

Use the [Actions log](https://github.com/EnsarTopal/luci-app-vlanquota/actions/workflows/ci.yml) corresponding to your exact source revision. Earlier development on a ZTE MF286R does not validate this package. Other patch releases in these families are unverified. A build against a legacy release does not imply upstream security support. Snapshots, firewall3/iptables builds and OpenWrt versions outside the matrix are unsupported here.

## Required environment

- One IPv4 or IPv6 default uplink. Each local profile needs a unique stable routed device matching UCI and live netifd. Network identifiers allow up to 24 ASCII letters, digits or underscores. Device names allow 15 characters including dots and hyphens.
- Automatic fw4 includes enabled, software and hardware flow offloading disabled, nft quota and counter support, and free packet mark bit `0x10000000`. Check vendor acceleration separately.
- LuCI, rpcd, UCI, ubus, jshn, jsonfilter, flock, nft with JSON output, ip and standard BusyBox tools. Optional DNS changes need a supported DHCPv4 pool managed by dnsmasq. Resolver tests use timeout and nslookup.
- Reliable local time, NTP hotplug and writable persistent storage.

Both IP families are matched on the selected device pair. An independent IPv6 WAN, dynamic PPPoE, multi-WAN routing, VPN gateways, bridge-only paths and router-local proxies can bypass measurement. DHCP option 6 controls IPv4 DNS only. Inspect DHCPv6 and RA advertisements separately. This app does not create VLANs, provide guest isolation or enforce ISP billing totals.
