#!/bin/sh
set -eu
cd "$(dirname "$0")"
umask 077

die() { printf '%s\n' "$*" >&2; exit 1; }
[ "$(id -u)" -eq 0 ] || die 'Run as root on OpenWrt.'
for cmd in fw4 nft flock uci ubus jsonfilter sha256sum; do
  command -v "$cmd" >/dev/null || die "Missing command: $cmd"
done
[ -r /usr/share/libubox/jshn.sh ] && [ -x /etc/init.d/rpcd ] || die 'OpenWrt RPC dependencies are missing.'
[ "$(uci -q get 'firewall.@defaults[0].auto_includes' || echo 1)" = 1 ] ||
  die 'Enable firewall4 automatic includes before installing.'
[ -d files ] || die 'Unpack the complete archive before installing.'
fw4 check

paths=$(find files -type f | sort)
for source in $paths; do
  target=${source#files}
  if [ -e "$target" ] || [ -L "$target" ]; then
    [ -f "$target" ] && [ ! -L "$target" ] && cmp -s "$source" "$target" ||
      die "Installed file differs: $target"
  fi
done

created=
rollback() {
  for target in $created; do rm -f "$target"; done
}
trap rollback EXIT
trap 'exit 1' HUP INT TERM
mkdir -p /etc/vlanquota
for source in $paths; do
  target=${source#files}
  [ ! -f "$target" ] || continue
  mkdir -p "${target%/*}"
  created="$created $target"
  cp "$source" "$target"
  case "$target" in
    /etc/init.d/*|/etc/hotplug.d/*|/usr/sbin/*|/usr/libexec/*) chmod 755 "$target" ;;
    *) chmod 644 "$target" ;;
  esac
done
fw4 check
if [ -n "$created" ]; then
  /etc/init.d/rpcd restart
  /etc/init.d/vlanquota start
  /etc/init.d/vlanquota enable
fi
trap - EXIT HUP INT TERM
printf '%s\n' 'VLAN Quota installed. No quota was activated.'
