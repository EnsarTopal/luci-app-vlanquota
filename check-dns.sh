#!/bin/sh
# SPDX-License-Identifier: GPL-2.0-or-later
# Run in a temporary directory with simulated UCI and init scripts.
set -eu
dir=$(mktemp -d)
workspace=$dir
trap 'cd / && rm -rf "$workspace"' EXIT
id=guest
key=dhcp.pool.dhcp_option
sed -e 's|/etc/init.d/dnsmasq|./dnsmasq|g' -e 's|/etc/init.d/firewall|./firewall|g' \
  "$(dirname "$0")/root/usr/libexec/vlanquota-dns" > "$dir/helper"
cd "$dir"
dir=.
. ./helper
err() { echo "$1"; exit 1; }
ok() { echo ok; }
ip() { echo 'inet 192.168.2.1/24'; }
profile() { lan=br-guest; }
device() { echo br-guest; }
engine() { echo "$enabled"; }
jsonfilter() { cat; }
fw4() { :; }
uci() {
  [ "$1" != -q ] || shift
  if [ "$1" = -d ]; then shift 2; fi
  case "$1:${2:-}" in
    show:dhcp) echo dhcp.pool=dhcp ;;
    get:dhcp.pool.interface) echo guest ;;
    get:dhcp.pool.dhcp_option) cat options ;;
    changes:dhcp) echo "${pending:-}" ;;
    del_list:dhcp.pool.dhcp_option=*)
      grep -Fxv "${2#*=}" options > next || :
      mv next options ;;
    add_list:dhcp.pool.dhcp_option=*) echo "${2#*=}" >> options ;;
    commit:dhcp) : ;;
    *) return 1 ;;
  esac
}
printf '%s\n' '#!/bin/sh' 'if [ -e fail ]; then rm fail; exit 1; fi' > dnsmasq
cp dnsmasq firewall
chmod +x dnsmasq firewall
printf '%s\n' '3,192.168.2.1' '6,192.168.2.1' > options
cp options original
expect() {
  result=$(manage_dns "$2" "${3:-}") || :
  [ "$result" = "$1" ] || { echo "Expected $1, got $result"; exit 1; }
}
expect '{"ok":true,"available":true,"servers":"","saved":false,"blocked":false}' inspect
timeout() { [ "$4" = 1.1.1.1 ]; }
nslookup() { :; }
expect ok test 1.1.1.1
expect dns_failed test 1.1.1.1,9.9.9.9
expect invalid_dns apply 192.168.2.1
expect invalid_dns apply '8.8.8.8;id'
expect invalid_dns apply 256.0.0.1
pending=yes
expect dns_pending apply 1.1.1.1
pending=
touch fail
expect dns_reload apply 1.1.1.1
cmp original options
expect ok apply 1.1.1.1,1.0.0.1
expect '{"ok":true,"available":true,"servers":"1.1.1.1,1.0.0.1","saved":true,"blocked":false}' inspect
expect ok apply 9.9.9.9
touch guest.dns
cp guest.option6 snapshot
expect dns_restore_blocked restore
cmp guest.option6 snapshot
grep -Fxq '6,9.9.9.9' options
rm guest.dns
expect ok restore
cmp original options
echo '3,192.168.2.1' > options
expect ok apply 8.8.8.8
touch guest.dns
expect dns_restore_blocked restore
grep -Fxq '6,8.8.8.8' options
enabled=0
expect ok allow
expect ok restore
[ "$(cat options)" = '3,192.168.2.1' ]
expect ok block
echo 'option:dns-server,1.1.1.1,192.168.2.1' >> options
expect ok apply 8.8.8.8
expect dns_restore_blocked restore
rm guest.dns
expect ok restore
echo '6,9.9.9.9' > options
touch guest.dns
expect ok apply 8.8.8.8
expect ok restore
grep -Fxq '6,9.9.9.9' options
expect ok apply 8.8.8.8
echo '6,1.1.1.1' > options
expect dns_changed restore
touch guest.dns
enabled=1
expect dns_enforced allow
enabled=0
expect ok allow
[ -f guest.dns.off ]
touch fail
expect firewall_error block
[ -f guest.dns.off ]
expect ok block
[ -f guest.dns ]
echo 'PASS: DNS validation, backup, restore, external edits, reload rollback and enforcement guard'
