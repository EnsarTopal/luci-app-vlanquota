# SPDX-License-Identifier: GPL-2.0-or-later
"""Run from any directory. Strict CI requires all host utilities."""
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

os.chdir(Path(__file__).resolve().parents[1])
assert __debug__, "Tests require assertions"
assert "call BuildPackage" in Path("Makefile").read_text()
strict = "--strict" in sys.argv
shell = os.getenv("VLANQUOTA_TEST_SHELL") or shutil.which("sh") or "C:/Program Files/Git/bin/bash.exe"
os.environ["VLANQUOTA_TEST_SHELL"] = shell


def run(*args):
    subprocess.run(args, check=True)


def available(name):
    if shutil.which(name):
        return True
    assert not strict, name
    print("SKIP missing", name)
    return False


js = next(Path("root/www").rglob("vlanquota.js"))
source = js.read_text(encoding="utf8")
for path in Path("root").rglob("*.json"):
    json.loads(path.read_text())
acl = json.loads(Path("root/usr/share/rpcd/acl.d/luci-app-vlanquota.json").read_text())["luci-app-vlanquota"]
rpc = "root/usr/libexec/rpcd/vlanquota"
methods = json.loads(subprocess.check_output([shell, rpc, "list"]))
read, write = (set(acl[k]["ubus"]["vlanquota"]) for k in ("read", "write"))
assert read == {"list", "dns", "status"} and not read & write and read | write == methods.keys()
calls = re.findall(r"method: '(\w+)'(.*)", source)
assert {k for k, _ in calls} == methods.keys()
for k, params in calls:
    assert list(methods[k]) == re.findall(r"'(\w+)'", params)
messages = set(re.findall(r"_\('([^']*)'\)", source))
messages.add(acl["description"])
menu = json.loads(next(Path("root/usr/share/luci/menu.d").glob("*.json")).read_text())
messages.update(entry["title"] for entry in menu.values())
backend = "\n".join(Path(path).read_text() for path in (rpc, "root/usr/sbin/vlanquota",
                    "root/usr/libexec/vlanquota-engine", "root/usr/libexec/vlanquota-dns"))
errors = set(re.findall(r'(?:\b(?:err|fail) |"error":")([a-z_]+)', backend))
assert all(f"{code}: _(" in source for code in errors), errors
with tempfile.TemporaryDirectory() as tmp:
    stub = Path(tmp) / "rpc"
    stub.write_text(Path(rpc).read_text().replace("/usr/sbin/vlanquota", "false"), newline="\n")
    reply = subprocess.check_output([shell, stub.as_posix(), "call", "list"])
    assert json.loads(reply) == {"ok": False, "error": "backend_error"}
for path in (Path("po/templates/vlanquota.pot"), Path("po/tr/vlanquota.po")):
    pairs = re.findall(r'^msgid "(.+)"\nmsgstr "(.*)"', path.read_text(encoding="utf8"), re.M)
    assert set(dict(pairs)) == messages, (path, messages ^ set(dict(pairs)))
    if path.suffix == ".po":
        assert all(t and t.count("%s") == m.count("%s") for m, t in pairs)
        if available("msgfmt"):
            run("msgfmt", "--check", "-o", os.devnull, path)
if available("node"):
    run("node", "--check", js)
scripts = ["install.sh", "check-dns.sh", rpc, "root/usr/libexec/vlanquota-engine",
           "root/usr/libexec/vlanquota-dns", "root/usr/sbin/vlanquota",
           "root/etc/init.d/vlanquota", "root/etc/hotplug.d/ntp/98-vlanquota"]
run(sys.executable, "tests/version.py", "v0.9.0-beta.1")
assert Path("root/lib/upgrade/keep.d/vlanquota").read_text().strip() == "/etc/vlanquota/"
assert len(list(Path("root").rglob("98-vlanquota.nft"))) == 2
for script in scripts:
    run(shell, "-n", script)
run("bash" if os.name != "nt" else shell, "-n", "tests/build.sh")
if available("shellcheck"):
    run("shellcheck", "-s", "sh", "-S", "warning", "-e", "SC3043,SC2154,SC2034", *scripts)
    run("shellcheck", "tests/build.sh")
    run("shellcheck", "-e", "SC2034", "tests/network.sh")
print("PASS syntax, RPC contract, translations and layout", flush=True)
with tempfile.TemporaryDirectory() as tmp:
    if available("busybox"):
        for script in scripts:
            run("busybox", "ash", "-n", script)
        wrapper = Path(tmp) / "ash"
        wrapper.write_text('#!/bin/sh\nexec busybox ash "$@"\n')
        wrapper.chmod(0o755)
        shell = os.environ["VLANQUOTA_TEST_SHELL"] = str(wrapper)
    for test in sorted(Path(".").glob("check-*.py")):
        run(sys.executable, test)
    run(shell, "check-dns.sh")
