# Testing

From the repository root run **`python3 tests/run.py`** (Windows with Git Bash can use `python tests/run.py`). Use Python 3.10 or later with assertions enabled. Set `VLANQUOTA_TEST_SHELL` to a compatible shell executable if needed. No Python, Node.js or test utilities are installed on OpenWrt.

The runner validates scripts, JavaScript, JSON, RPC signatures, permissions, package layout, catalog keys and placeholders. CI uses `--strict` to require ShellCheck, Node.js, BusyBox ash and gettext. Missing optional host tools are reported as SKIP locally.

| Test | Environment and scope |
| --- | --- |
| check-setup.py | Mocked UCI, ubus, route, firewall. Real concurrent processes on hosts with flock. |
| check-state.py | Real checksums and temporary guest v2/v3 imports including corrupted input. |
| check-engine.py | Real state engine with simulated nft, clock, uptime and sync. Month ends, leap year, NTP, edit, restart, exhaustion and reset. |
| check-dns.sh | Simulated DHCP and reloads. Router, implicit, mixed and external option 6 backups, conflicts, option preservation, rollback and policy transitions. |
| check-install.py | Disposable file tree, mocked services, manual upgrade rollback and native hook bodies. Package managers are not run. |
| tests/network.sh | CI-only privileged Linux namespaces. Production table generator, veth links, ICMP and TCP. Recreates a minimal fw4 table without OpenWrt userspace. |
| tests/build.sh | Official Linux SDK, native metadata and payload checks. See [build instructions](releasing.md). |

On a disposable Linux runner with iproute2, ping, jq, nftables and the nft quota kernel module, reproduce the network test using `sudo unshare --net --mount bash tests/network.sh`. Do not run privileged CI on a production router. The mock tests and SDK builds do not demonstrate working physical interfaces.

## Hardware checklist — pending

- [ ] Back up configuration, actual usage and DHCP. Confirm local recovery and management access.
- [ ] Test fresh package installation, manual migration, native upgrade, removal and reinstall on each target family. Inspect owner, mode, procd startup, rpcd ACLs and Turkish text in a real LuCI session.
- [ ] Verify switch/access point assignments, DSA and swconfig. Check isolation, both IP families, alternate uplinks and mark conflicts.
- [ ] Use a dedicated small test profile. Measure both directions, sustained TCP cutoff and an unaffected second network. Check proxy blocking, fallback DNS and lease renewal on real clients.
- [ ] Record counters around fw4 reload, service restart, reboot and controlled power loss on a spare device. Confirm invalid state blocks traffic. Verify NTP loss and renewal at local midnight.
- [ ] Restore test settings, review overlay wear and remove test clients. Record exact revision, device, release, observations and limitations before considering a stable release.
