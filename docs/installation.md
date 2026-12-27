# Installation

Use a test network with a wired recovery path. Check [compatibility](compatibility.md). Record `ubus call system board`, `df -h /overlay`, `fw4 check` and existing profile status. Run `sysupgrade -b /tmp/before-vlanquota.tar.gz` and copy it off the router securely. Check that it contains existing `etc/vlanquota` data. Back up that directory separately if needed.

## Native packages

The beta has not been published. Use artifacts from a reviewed Actions commit or [build them](releasing.md). Select exactly one matching SDK directory. Check the source and SHA256SUMS on your computer with `sha256sum -c SHA256SUMS` before copying files to /tmp. For a release, keep the SDK prefixes and verify the relevant lines of the release checksum file. Never mix release feeds or package formats.

On the router put **only** the matching app and optional translation in an empty directory and enter it. The examples use the filenames as downloaded.

IPK with opkg

```sh
opkg update
opkg install ./*luci-app-vlanquota*.ipk
# Optional Turkish catalog
opkg install ./*luci-i18n-vlanquota-tr*.ipk
```

APK with apk-tools

```sh
apk update
apk add --allow-untrusted ./*luci-app-vlanquota*.apk
# Optional Turkish catalog
apk add --allow-untrusted ./*luci-i18n-vlanquota-tr*.apk
```

Standalone CI packages have no trusted distribution signing key. Use the APK exception only for the reviewed local file after verification. Do not change global trust settings. If dependencies cannot resolve, check official feeds for the exact firmware build and kernel first.

## Manual installation

Extract a reviewed source archive under /tmp. From its top-level directory run `sh install.sh`, or see [upgrading](upgrading.md) for existing files. This copies the root tree without compiling catalogs. Native packages provide Turkish. Manual installation requires working firewall4, nft, ip, UCI, ubus, rpcd, jshn, jsonfilter, flock and BusyBox tools. Install LuCI and configure routing separately. No development tools run on the router.

## Verify

Run `fw4 check`, `/etc/init.d/vlanquota enabled`, `ubus -v list vlanquota` and `vlanquota list`. Sign in again and open **Network → Firewall → Network Quotas**. If Turkish is installed, use LuCI’s language preference or browser auto detection. New installations do not create profiles automatically. Continue with [configuration](configuration.md).
