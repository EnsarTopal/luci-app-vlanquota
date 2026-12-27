# SPDX-License-Identifier: GPL-2.0-or-later
"""Verify legacy imports without accessing OpenWrt or nftables."""

import hashlib
import os
from pathlib import Path
import subprocess
import tempfile

source = (Path(__file__).parent / "root/usr/libexec/vlanquota-engine").read_text()
shell = os.environ.get("VLANQUOTA_TEST_SHELL", "sh")
with tempfile.TemporaryDirectory() as workspace:
    directory = Path(workspace)
    path = directory.as_posix()
    engine = directory / "engine"
    engine.write_text(
        source.replace("/etc/vlanquota", path)
        .replace("/tmp/vlanquota", path)
        .replace("cut -d. -f1 /proc/uptime", "echo 123"),
        newline="\n",
    )

    def import_state(name, payload, valid=True):
        digest = hashlib.sha256((payload + "\n").encode()).hexdigest()
        if not valid:
            digest = "0" * len(digest)
        return subprocess.run(
            [shell, engine.as_posix(), name, "eth0.2", "eth0.10", "import"],
            input=f"{payload} {digest}\n".encode(),
            check=False,
        )

    assert import_state("guest", "v3 202612 50 1 49999999000 1798000000 1 20 20270120").returncode == 0
    state = (directory / "guest.state").read_text().split()
    assert state[:-1] == "v3 202612 50000 1 49999999000 1798000000 1 20 20270120".split()
    assert import_state("guest", "v3 202612 1 1 0 0 0 20 20270120").returncode != 0
    assert import_state("short", "v3 202702 1 1 0 0 0 31 20270228").returncode == 0
    assert import_state("leap", "v3 202802 1 1 0 0 0 31 20280229").returncode == 0
    assert import_state("bad", "v3 202702 1 1 0 0 0 31 20270227").returncode != 0
    assert import_state("past", "v3 202703 1 1 0 0 0 31 20270228").returncode != 0
    assert import_state("corrupt", "v2 202612 50 1 5000 0 0", valid=False).returncode != 0
    assert not (directory / "corrupt.state").exists()
    assert import_state("legacy", "v2 202612 50 1 5000 0 0").returncode == 0
    print("PASS: v2/v3 imports, MB conversion, exhausted flag, date clamps, checksum and overwrite rejection")
