# Build and release

## Build without publishing

Use a clean x86-64 Linux SDK build host with the [OpenWrt build prerequisites](https://openwrt.org/docs/guide-developer/toolchain/install-buildsystem), Git, curl, tar with xz and zstd, and sha256sum. Run as an unprivileged user from the repository root.

```sh
python3 tests/run.py --strict
bash tests/build.sh 23.05.6
bash tests/build.sh 24.10.8
bash tests/build.sh 25.12.7
```

Each invocation downloads a [release SDK](https://downloads.openwrt.org/releases/) into `.sdk` and checks the pinned SHA256 even on cache hits. The lock file contains release, format, checksum, SDK filename and LuCI/packages feed revisions from the target’s sha256sums and feeds.buildinfo. The base feed comes from the SDK. Review upstream release signatures and feed revisions when updating the lock. The [LuCI make rules](https://github.com/openwrt/luci/blob/openwrt-25.12/luci.mk) compile both the script package and the Turkish LMO. Inspect `dist/VERSION/` for both packages, metadata and checksums. CI archives one directory per SDK.

## Maintainer checklist

1. Review [hardware checks](testing.md) and document unresolved beta risks. **Do not tag stable until real hardware validation is complete.**
2. Check `Makefile`, `tests/version.py`, `tests/run.py`, PO headers, changelog, release notes and compatibility matrix. Use `0.9.0~beta1` for opkg and `0.9.0_beta1` for apk. Native rules add the package revision where supported.
3. Review the draft PR, check all CI jobs, download artifacts and verify `sha256sum -c SHA256SUMS` in each directory. Confirm the branch has no private information. Obtain maintainer approval and merge through GitHub.
4. On the approved main commit run the following **only when authorized to publish**.

```sh
git switch main
git pull --ff-only origin main
git status --short
python3 tests/version.py v0.9.0-beta.1
git tag -a v0.9.0-beta.1 -m "VLAN Quota 0.9.0 beta 1"
git push origin refs/tags/v0.9.0-beta.1
```

5. Watch the Release workflow. Semantic version tags run CI again before publishing. The job verifies artifact checksums and prefixes asset filenames with the SDK release. It generates SHA256SUMS and combines maintained notes with generated GitHub notes. Alpha, beta and rc tags are marked prerelease.
6. Verify the prerelease flag, all six packages, checksum file and source links. If publication fails, inspect the failed run. Never move an existing tag. Use a new beta number for changed code.
