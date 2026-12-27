# SPDX-License-Identifier: GPL-2.0-or-later
"""Sandbox installer file operations and native hook bodies in a disposable tree."""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

shell = os.environ.get("VLANQUOTA_TEST_SHELL", "sh")
with tempfile.TemporaryDirectory() as tmp:
    base = Path(tmp)
    dest = base / "image"
    shutil.copytree("root", base / "root")
    for item in ["etc/init.d", "etc/vlanquota", "root", "tmp", "var/lock"]:
        (dest / item).mkdir(parents=True, exist_ok=True)
    data = dest / "etc/vlanquota"
    (data / "lan.bind").write_text("br-lan eth0\n")
    (data / "lan.state").write_text("untouched")
    for name in ["rpcd", "firewall"]:
        f = dest / "etc/init.d" / name
        f.write_text('#!/bin/sh\ntest ! -f abort\n', newline="\n")
        f.chmod(0o755)
    setup = Path("install.sh").read_text()
    mocks = """
id() { echo 0; }
flock() { :; }
fw4() { :; }
uci() { echo 1; }
nft() { echo "$*" >> nft.log; }
ubus() { :; }
jsonfilter() { :; }
ip() { :; }
"""
    setup = setup.replace("umask 077", "umask 077\n" + mocks)
    setup = setup.replace("[ -r /usr/share/libubox/jshn.sh ]", "true")
    setup = setup.replace('target=${source#root}', 'target=image${source#root}')
    setup = setup.replace('$backup$', '$backup/$').replace('case "$target"', 'case "${target#image}"')
    setup = setup.replace('!= /etc/init.d/vlanquota', '!= image/etc/init.d/vlanquota')
    setup = setup.replace('/etc/init.d/vlanquota start', ':').replace('/etc/init.d/vlanquota enable', ':')

    def sandbox(script, *args, fail=False):
        for prefix in ["/root/", "/var/lock", "/etc/", "/usr/sbin/", "/tmp/"]:
            for lead in [' ', '"', '>', '\n']:
                script = script.replace(lead + prefix, lead + "image" + prefix)
        (base / "script").write_text(script, newline="\n")
        result = subprocess.run([shell, "./script", *args], cwd=base, text=True, capture_output=True)
        assert bool(result.returncode) == fail, result
        assert (data / "lan.state").read_text() == "untouched"

    sandbox(setup)
    cli = dest / "usr/sbin/vlanquota"
    assert cli.is_file()
    cli.write_text("old")
    sandbox(setup, fail=True)
    (base / "abort").touch()
    sandbox(setup, "--upgrade", fail=True)
    assert cli.read_text() == "old"
    (base / "abort").unlink()
    sandbox(setup, "--upgrade")
    assert cli.read_bytes() == Path("root/usr/sbin/vlanquota").read_bytes()
    makefile = Path("Makefile").read_text()

    def hook(name):
        return mocks + makefile.split("/" + name + "\n")[1].split("endef")[0].replace("$$", "$")

    sandbox(hook("postinst"))
    sandbox(hook("postrm"))
    assert not (base / "nft.log").exists()
    cli.unlink()
    sandbox(hook("postrm"))
    assert (base / "nft.log").read_text().strip() == "delete table inet vq_lan"
print("PASS sandbox install, upgrade rollback, native hooks and counter preservation")
