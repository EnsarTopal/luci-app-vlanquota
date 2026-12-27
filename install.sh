#!/bin/sh
# SPDX-License-Identifier: GPL-2.0-or-later
set -eu
cd "$(dirname "$0")"
umask 077

die() { printf '%s\n' "$*" >&2; exit 1; }
[ "$#" -eq 0 ] || { [ "$#" -eq 1 ] && [ "$1" = --upgrade ]; } || die 'Usage: sh install.sh [--upgrade]'
[ "$(id -u)" -eq 0 ] || die 'Run as root on OpenWrt.'
for cmd in fw4 nft ip flock uci ubus jsonfilter sha256sum; do
  command -v "$cmd" >/dev/null || die "Missing command: $cmd"
done
[ -r /usr/share/libubox/jshn.sh ] && [ -x /etc/init.d/rpcd ] || die 'OpenWrt RPC dependencies are missing.'
[ "$(uci -q get 'firewall.@defaults[0].auto_includes' || echo 1)" = 1 ] ||
  die 'Enable firewall4 automatic includes before installing.'
[ -d root ] || die 'Unpack the complete archive before installing.'
mkdir -p /var/lock
exec 8>/var/lock/vlanquota-install.lock
flock -n 8 || die 'Another VLAN Quota installation is running.'
fw4 check

paths=$(find root -type f | sort)
for source in $paths; do
  target=${source#root}
  if [ -e "$target" ] || [ -L "$target" ]; then
    [ -f "$target" ] && [ ! -L "$target" ] || die "Invalid installed path: $target"
    [ "$#" -eq 1 ] || cmp -s "$source" "$target" ||
      die "Installed file differs: $target"
  fi
done

created=
updated=
backup=
stage=
rpc_restarted=
rollback() {
  [ -z "$stage" ] || rm -f "$stage"
  for target in $created; do rm -f "$target"; done
  for target in $updated; do cp -p "$backup$target" "$target" || printf 'Restore failed: %s\n' "$target" >&2; done
  [ -z "$rpc_restarted" ] || /etc/init.d/rpcd restart 8>&- || :
}
trap rollback EXIT
trap 'exit 1' HUP INT TERM
mkdir -p /etc/vlanquota
for source in $paths; do
  target=${source#root}
  mkdir -p "${target%/*}"
  if [ -f "$target" ]; then
    cmp -s "$source" "$target" && continue
    if [ -z "$backup" ]; then
      backup=$(mktemp -d /root/vlanquota-upgrade.XXXXXX)
      printf 'Upgrade backup: %s\n' "$backup"
    fi
    mkdir -p "$backup${target%/*}"
    cp -p "$target" "$backup$target"
    updated="$updated $target"
  else
    [ "$target" != /etc/init.d/vlanquota ] || fresh_service=1
    created="$created $target"
  fi
  stage=$(mktemp "$target.vlanquota.XXXXXX")
  cp "$source" "$stage"
  case "$target" in
    /etc/init.d/*|/etc/hotplug.d/*|/usr/sbin/*|/usr/libexec/*) chmod 755 "$stage" ;;
    *) chmod 644 "$stage" ;;
  esac
  mv -f "$stage" "$target"
  stage=
done
fw4 check
if [ -n "$created$updated" ]; then
  rpc_restarted=1
  /etc/init.d/rpcd restart 8>&-
fi
if [ "${fresh_service:-0}" = 1 ]; then
  /etc/init.d/vlanquota start 8>&-
  /etc/init.d/vlanquota enable
fi
trap - EXIT HUP INT TERM
printf '%s\n' 'VLAN Quota is ready. Existing quota data is preserved.'
