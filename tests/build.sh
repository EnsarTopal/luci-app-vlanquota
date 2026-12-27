#!/bin/bash
# SPDX-License-Identifier: GPL-2.0-or-later
set -euo pipefail
cd "$(dirname "$0")/.."
repo=$PWD
read -r version format sha archive luci packages < <(awk -v v="$1" '$1==v' tests/sdk.lock)
out="$repo/dist/$version"
mkdir -p .sdk "$out"
cd .sdk
if [[ ! -f $archive ]]; then
  curl -fL --retry 3 "https://downloads.openwrt.org/releases/$version/targets/x86/64/$archive" -o "$archive"
fi
echo "$sha  $archive" | sha256sum -c -
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
tar xf "$archive" -C "$work" --strip-components=1
cd "$work"
grep -E '^src-git(-full)? (.* )?base ' feeds.conf.default | sed 's|https://git.openwrt.org/openwrt/openwrt.git|https://github.com/openwrt/openwrt.git|' > feeds.conf
echo "src-git packages https://github.com/openwrt/packages.git^$packages" >> feeds.conf
echo "src-git luci https://github.com/openwrt/luci.git^$luci" >> feeds.conf
cat feeds.conf
./scripts/feeds update -a
./scripts/feeds install luci-base firewall4 nftables-json flock rpcd uci ubus jsonfilter jshn
mkdir package/luci-app-vlanquota
cp -a "$repo"/{Makefile,LICENSE,root,po} package/luci-app-vlanquota/
touch package/luci-app-vlanquota/Makefile
cat > .config <<'EOF'
# CONFIG_ALL is not set
# CONFIG_ALL_KMODS is not set
# CONFIG_ALL_NONSHARED is not set
CONFIG_PACKAGE_luci-app-vlanquota=m
CONFIG_LUCI_LANG_tr=y
CONFIG_PACKAGE_luci-i18n-vlanquota-tr=m
EOF
make defconfig || { cat logs/package/luci-app-vlanquota/dump.txt; exit 1; }
if ! grep -q '^CONFIG_PACKAGE_luci-app-vlanquota=' .config; then
  cat logs/package/luci-app-vlanquota/dump.txt
  exit 1
fi
grep -E 'vlanquota|USE_APK|LUCI_LANG_tr' .config
make -j2 package/luci-app-vlanquota/compile V=s > build.log 2>&1 || { tail -100 build.log; exit 1; }
for pkg in luci-app-vlanquota luci-i18n-vlanquota-tr; do
  file=$(find bin -name "$pkg*.$format" -type f -print -quit)
  test -n "$file" || { tail -60 build.log; exit 1; }
  if [[ $format == ipk ]]; then
    tar -xzOf "$file" ./control.tar.gz | tar -xzOf - ./control > metadata
    tar -xzOf "$file" ./data.tar.gz | tar -tzv --numeric-owner >> metadata
    grep -qx 'Architecture: all' metadata
    if [[ $pkg == luci-app-vlanquota ]]; then
      grep -Eq '^-rwxr-xr-x 0/0 .*usr/libexec/rpcd/vlanquota$' metadata
      tar -xzOf "$file" ./control.tar.gz | tar -xzOf - ./postinst-pkg ./postrm >> metadata
    fi
  else
    staging_dir/host/bin/apk adbdump "$file" > metadata
    grep -q 'arch: noarch' metadata
    if [[ $pkg == luci-app-vlanquota ]]; then
      grep -q 'post-deinstall:' metadata
      grep -q 'post-upgrade:' metadata
    fi
  fi
  cat metadata
  grep -Fq "$pkg" metadata
  grep -Fq '0.9.0' metadata
  if [[ $pkg == luci-app-vlanquota ]]; then
    for name in firewall4 luci-base vlanquota-engine vlanquota.js 98-vlanquota.nft 'fw4 check' GPL-2.0-or-later; do
      grep -Fq "$name" metadata
    done
  else
    grep -Fq 'vlanquota.tr.lmo' metadata
  fi
  cp "$file" "$out/"
  cp metadata "$out/$pkg.txt"
done
cd "$out"
sha256sum -- *."$format" > SHA256SUMS
sha256sum -c SHA256SUMS
