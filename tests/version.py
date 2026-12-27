# SPDX-License-Identifier: GPL-2.0-or-later
"""Check the release tag against both native version representations."""
from pathlib import Path
import re
import sys

tag = sys.argv[1]
number = r"(?:0|[1-9]\d*)"
match = re.fullmatch(rf"v({number}\.{number}\.{number})(?:-(alpha|beta|rc)\.({number}))?", tag)
if not match:
    sys.exit("Expected vX.Y.Z or vX.Y.Z-{alpha,beta,rc}.N")
base, kind, serial = match.groups()
suffix = (kind + serial) if kind else ""
apk = base + ("_" + suffix if suffix else "")
ipk = base + ("~" + suffix if suffix else "")
if f"PKG_VERSION:=$(if $(CONFIG_USE_APK),{apk},{ipk})" not in Path("Makefile").read_text():
    sys.exit("Package version and tag differ")
if tag not in Path("docs/release-notes.md").read_text():
    sys.exit("Missing release notes")
