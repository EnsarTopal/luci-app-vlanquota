# VLAN Quota for OpenWrt

Give each routed network a monthly Internet allowance in LuCI. Every device on the network shares one counter for uploads and downloads. When a network reaches its limit, VLAN Quota blocks its traffic through the selected uplink. Other networks keep their own allowances.

[Requirements](#requirements) · [Install](#install) · [First quota](#create-your-first-quota) · [Upgrade](#upgrade) · [Troubleshooting](#troubleshooting)

![LuCI Network Quotas dashboard showing a guest network at its limit, two active quotas and one network without a quota](docs/images/overview-1366.png)

In this example, `guest` has used all 50 GB. The `lan` network still has 212 GB available, and `lab` has no quota. The screenshots show the LuCI view rendered in Chromium with Bootstrap theme styles and sample RPC data.

<details>
<summary>View the dashboard on a 360 px screen</summary>

<img src="docs/images/overview-360.png" width="350" alt="Mobile quota table with network names, usage bars, remaining data and Edit buttons">

</details>

## Requirements

This preview targets **OpenWrt with LuCI, firewall4 and nftables**. The original installation ran on a ZTE MF286R with OpenWrt 23.05.6. The app discovers your existing logical networks, so you can use your own interface names and VLAN IDs.

| Check | What to prepare |
| --- | --- |
| Routing | Use one Internet uplink with a default route. Both directions of Internet traffic must cross the same uplink device. |
| Networks | Configure VLANs, routing, DHCP and firewall zones in OpenWrt first. Each network needs a stable device name matching its active Layer 3 device. Networks on the same device share one profile. |
| Firewall | Enable firewall4 automatic includes. Disable software and hardware flow offloading. Reserve packet mark bit `0x10000000` for VLAN Quota. |
| DNS | Give clients reachable external DNS servers through DHCP or manual settings. Renew existing leases and check name resolution before adding the quota. |
| Clock | Set the router timezone to your billing timezone and enable NTP synchronization. |

> [!IMPORTANT]
> Adding a profile blocks client access to the router's DNS proxy on TCP and UDP port 53. Clients that still use the router for DNS may be able to ping an IP address while websites fail to load.

The counter covers forwarded traffic between the profiled device and the selected uplink. Local traffic stays outside that counter. Multi-WAN, dynamic PPPoE devices, VPN exits, router-hosted proxies and IPv6 paths on a different device can leave traffic unmetered. Review those paths before relying on a limit.

## Install

1. [Download the main branch archive](https://github.com/EnsarTopal/luci-app-vlanquota/archive/refs/heads/main.tar.gz) on your computer. Save it as `vlanquota.tar.gz`.
2. Back up the router and copy the backup to your computer. Run these commands **on your computer**, replacing `192.168.1.1` with your router address.

   ```sh
   ssh root@192.168.1.1 "sysupgrade -b /tmp/before-vlanquota.tar.gz"
   scp -O root@192.168.1.1:/tmp/before-vlanquota.tar.gz .
   scp -O vlanquota.tar.gz root@192.168.1.1:/tmp/
   ssh root@192.168.1.1
   ```

   The uppercase `-O` selects legacy SCP in modern OpenSSH. Omit it if your computer's SCP client already uses that protocol.

3. In the **router SSH session**, extract the archive and run the installer.

   ```sh
   cd /tmp
   tar -xzf vlanquota.tar.gz
   cd luci-app-vlanquota-main
   sh install.sh
   vlanquota list
   ```

The installer checks dependencies and firewall syntax, restarts rpcd and starts the quota service. Sign in to LuCI again if prompted. Quotas take effect when you add profiles.

## Create your first quota

Open **Network → Firewall → Network Quotas** in LuCI.

| 1. Choose the Internet uplink | 2. Choose the local network |
| --- | --- |
| <img src="docs/images/setup.png" width="350" alt="Setup form with wan selected and renewal on day 20"> | <img src="docs/images/first-quota.png" width="350" alt="First quota form with guest selected, a 50 GB limit and external DNS confirmation"> |
| Select the network with the default route, enter the shared renewal day and choose **Save uplink and continue**. | Select a local network, enter a whole number in MB or GB, confirm external DNS and choose **Add quota**. |

For example, select `guest` to cover everyone connected to a guest SSID routed through that network. The device name in parentheses helps identify the correct interface. To manage more networks, choose **Add network quota** on the dashboard.

### DNS management

Open **DNS management** while adding a quota or choose **Edit** on an existing profile. The panel reads DHCPv4 option 6 for the selected network. **Manual settings** leaves DNS under your control.

1. Choose Cloudflare, Google, Quad9 or **Custom IPv4**. For a custom resolver, enter one or two IPv4 addresses separated by a comma.
2. Choose **Test DNS** to resolve *openwrt.org* through each selected resolver from the router. This optional test requires `timeout` and `nslookup` on the router.
3. Choose **Apply DHCP DNS** and confirm the network and addresses. This saves the original DNS option under `/etc/vlanquota`, commits the DHCP change and reloads dnsmasq immediately, independently of quota edits.
4. Reconnect a client or renew its DHCP lease. Check the assigned DNS addresses and open a website from that network before enabling enforcement. Client firewall policy and IPv6 DNS advertisements can differ from the router's settings.

**Restore previous DNS** reinstates the original option or removes the override if none existed. The app checks for pending DHCP changes and refuses to overwrite DNS edited outside VLAN Quota. Use manual configuration for external DHCP servers, multiple matching pools or forced DHCP options.

If clients need the router's DNS proxy again, disable **Enforce quota**, save, reopen **Edit** and choose **Allow router DNS**. Existing zone rules still apply. Re-enabling enforcement reinstates the DNS block, so switch clients to external DNS first.

### Manage usage

- **Edit → Save & Apply** changes a limit while keeping the current usage. Raising an exhausted limit above current usage restores the allowance.
- **Enforce quota** controls blocking. When you turn it off, accounting continues and the DNS block stays in place by default.
- **Reset counter** clears usage for the selected network after confirmation. The edit window also shows the current period, next reset and last successful save.
- **Save renewal day** applies one billing day to all profiles. Renewal runs on the first service cycle after local midnight with verified NTP time. Days 29–31 fall on the last day of shorter months.

For scripted setup on a fresh installation, the following commands select an uplink named `wan`, set renewal to day 20 and activate a 50 GB quota on `guest`. Check external DNS first. The uplink can only be selected before the first profile exists.

```sh
vlanquota setup wan 20
vlanquota add guest 50 GB
vlanquota status guest
```

## Upgrade

For an existing VLAN Quota installation, repeat the backup and transfer steps above. Extract the new archive into a **fresh directory** and run the upgrade from there.

```sh
workdir=$(mktemp -d /tmp/vlanquota.XXXXXX) || exit 1
tar -xzf /tmp/vlanquota.tar.gz -C "$workdir" || exit 1
cd "$workdir/luci-app-vlanquota-main" || exit 1
sh install.sh --upgrade
vlanquota list
fw4 check
```

The installer backs up replaced application files under `/root/vlanquota-upgrade.*`. Keep a separate backup of `/etc/vlanquota` for profiles, counters and the renewal day. After upgrading, refresh LuCI and compare the limits and usage with your previous values.

## Accounting and recovery

One GB is 1,000,000,000 bytes. The router measures IP traffic, so totals can differ from the provider's billing meter. Firewall rules check authorization before the established-connection shortcut. A separate nftables table meters forwarded traffic in both directions and drops packets over the limit.

The service normally saves changed usage about every three minutes, on clean shutdown and on the service cycle after exhaustion. A sudden power loss can lose usage since the last successful save. With the firewall rules active, a missing or invalid counter or expired service authorization blocks the affected uplink path. Restore a known-good backup of the profile data if a counter is damaged.

## Troubleshooting

Run these checks over SSH. Replace `guest` with the logical name shown in your dashboard.

| Symptom | What to check |
| --- | --- |
| LuCI reports `vlanquota/list` or `No data received` | Compare `vlanquota list` with `ubus call vlanquota list '{}'`. If only the second fails, check `ubus -v list vlanquota` and `logread -e rpcd`. After an upgrade, sign in again and refresh LuCI. |
| The wizard has no uplink | Check `ip -4 route show default` and `ip -6 route show default`. Compare the device with `vlanquota list`. |
| IP addresses respond but websites fail | Check the client's DNS servers and renew its DHCP lease. Configure external DNS in DHCP or on the client before confirming the checkbox. |
| A network is missing from the selector | Check its configured device and active Layer 3 device. The uplink and devices already covered by another profile are excluded. |
| Renewal is delayed | Run `vlanquota status guest` and check `ntp`, `day` and `next`. Verify the router time with `date`. |
| A profile is unavailable | Run `fw4 check`, `vlanquota status guest` and `logread -e vlanquota`. Check offloading and the saved counter before changing the profile. |

## Development and verification

Run the local checks from the repository root with Python 3.10+ and a POSIX shell. On Windows, set `VLANQUOTA_TEST_SHELL` to your Bash executable.

```sh
python3 check-state.py
python3 check-setup.py
sh check-dns.sh
```

The checks cover legacy counter imports, date handling, setup validation, RPC permissions and simulated DHCP and firewall recovery. The current wizard and dashboard have also been exercised in Chromium with simulated RPC responses. Live testing of this revision is pending for installation, upload and download accounting, established TCP cutoff, profile isolation, firewall reload, reboot, NTP renewal and a second router using DSA.

Start with the [LuCI view](files/www/luci-static/resources/view/firewall/vlanquota.js), [RPC handler](files/usr/libexec/rpcd/vlanquota), [profile manager](files/usr/sbin/vlanquota) or [accounting engine](files/usr/libexec/vlanquota-engine).
