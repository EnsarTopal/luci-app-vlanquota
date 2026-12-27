# SPDX-License-Identifier: GPL-2.0-or-later
"""Exercise the real setup command with simulated OpenWrt lookups."""

import json
import os
from pathlib import Path
import subprocess
import tempfile
import shutil

root = Path(__file__).parent
shell = os.environ.get("VLANQUOTA_TEST_SHELL", "sh")
mocks = r'''
flock() { :; }
sync() { :; }
uci() {
    case "$3" in
        network.wan.device) echo eth0.10 ;;
        network.lan.device) echo br-lan ;;
        firewall.*.flow_offloading) echo "${OFFLOAD:-0}" ;;
        *) return 1 ;;
    esac
}
ubus() { :; }
jsonfilter() { cat; }
ip() { [ "$1:$6" != "-4:eth0.10" ] || echo 'default via 192.0.2.1'; }
fw4() { [ "${FAIL_CHECK:-0}" = 0 ]; }
'''

with tempfile.TemporaryDirectory() as workspace:
    directory = Path(workspace)
    manager = directory / "vlanquota"
    source = (root / "root/usr/sbin/vlanquota").read_text()
    manager.write_text(
        source.replace("umask 077", "umask 077\n" + mocks)
        .replace("/etc/vlanquota", f"'{directory.as_posix()}'")
        .replace("/tmp/vlanquota", f"'{directory.as_posix()}'")
        .replace("/var/lock", f"'{directory.as_posix()}'"),
        newline="\n",
    )

    def check(network, day, error=None, **flags):
        result = subprocess.run(
            [shell, manager.as_posix(), "setup", network, day],
            env={**os.environ, **flags}, capture_output=True, text=True, check=False,
        )
        assert result.returncode == (1 if error else 0), result
        assert json.loads(result.stdout) == ({"ok": False, "error": error} if error else {"ok": True})

    settings = directory / "settings"
    check("wan", "20")
    assert settings.read_text() == "wan 20\n"
    check("wan", "32", "invalid_settings")
    check("unknown", "21", "invalid_device")
    check("lan", "21", "missing_default_route")
    check("wan", "21", "incompatible_firewall", OFFLOAD="1")
    check("wan", "21", "firewall_error", FAIL_CHECK="1")
    if shutil.which("flock"):
        manager.write_text(manager.read_text().replace("flock() { :; }", ""), newline="\n")
        children = [subprocess.Popen([shell, manager.as_posix(), "setup", "wan", str(day)],
                                     stdout=subprocess.PIPE) for day in range(10, 21)]
        for child in children:
            assert json.loads(child.communicate(timeout=30)[0])["ok"] and child.returncode == 0
        assert settings.read_text() in [f"wan {day}\n" for day in range(10, 21)]
        check("wan", "20")
        print("PASS concurrent settings writes with real flock")
    else:
        print("SKIP concurrent settings writes (flock missing)")
    (directory / "lan.bind").write_text("br-lan eth0.10\n")
    check("wan", "21", "settings_in_use")
    assert settings.read_text() == "wan 20\n"
    assert not (directory / "settings.new").exists()

acl = json.loads((root / "root/usr/share/rpcd/acl.d/luci-app-vlanquota.json").read_text())
permissions = acl["luci-app-vlanquota"]
assert "setup" in permissions["write"]["ubus"]["vlanquota"]
assert "setup" not in permissions["read"]["ubus"]["vlanquota"]
assert "dns" in permissions["read"]["ubus"]["vlanquota"]
assert "dnsChange" in permissions["write"]["ubus"]["vlanquota"]
assert "dnsChange" not in permissions["read"]["ubus"]["vlanquota"]
print("PASS: setup validation, preserved settings, and write-only setup RPC")
