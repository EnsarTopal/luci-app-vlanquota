# SPDX-License-Identifier: GPL-2.0-or-later
"""Exercise the real engine. Only time, kernel responses and sync are simulated."""
from pathlib import Path
import os
import subprocess
import tempfile

source = Path("root/usr/libexec/vlanquota-engine").read_text()
mocks = r'''
sync() { :; }
logger() { :; }
sleep() { :; }
date() { case "$1" in +%s) echo 1800000000 ;; *) echo "$today_mock" ;; esac; }
jsonfilter() {
  cat >/dev/null
  case "$2" in
    *.counter.bytes) echo "$((saved + up + down))" ;;
    *.quota.bytes) echo "$((gb * 1000000))" ;;
    *.quota.used) echo "$((saved + up + down))" ;;
  esac
}
nft() {
  case "$1:$2" in
    -f:-) cat >> "$run/rules" ;;
    list:chain) echo "mode-$enabled" ;;
    flush:set) echo paused >> "$run/rules" ;;
    *) echo '{}' ;;
  esac
}
'''
with tempfile.TemporaryDirectory() as tmp:
    path = Path(tmp)
    engine = path / "engine"
    engine.write_text(source.replace("/etc/vlanquota", path.as_posix())
                      .replace("/tmp/vlanquota", path.as_posix())
                      .replace("cut -d. -f1 /proc/uptime", "echo 400")
                      .replace("umask 077", "umask 077\n" + mocks), newline="\n")
    tests = r'''
call() { "$shell" "$engine" "$name" br-local eth0 "$@"; }
reject() { if call "$@" >error; then exit 1; fi; grep -q "$expected" error; }
export today_mock=19700101 up=0 down=0
name=invalid
if call init 5 31; then exit 1; fi
test ! -e invalid.state
for year in 2027 2028; do
  last=28
  if [ "$year" = 2028 ]; then last=29; fi
  for day in 29 30 31; do
    name=p$year$day
    today_mock=${year}0201
    call init 10 "$day"
    grep -q " $day ${year}02$last " "$name.state"
  done
done
name=p202831
call start
rules=$name/rules
grep -q 'iifname "br-local" oifname "eth0" jump outbound' "$rules"
grep -q 'iifname "eth0" oifname "br-local" jump inbound' "$rules"
test "$(grep -c 'goto account' "$rules")" = 2
up=123 down=456
call set 20 1 31
grep -q ' 20 1 579 ' "$name.state"
up=0 down=0
call stop
call start
call status | grep -q '"used":579'
today_mock=20280229
call tick
grep -q ' 579 ' "$name.state"
echo '400 1799900000' > ntp
call tick
grep -q ' 579 ' "$name.state"
call ntp stratum 3
grep -q ' 20 1 0 .* 31 20280331 ' "$name.state"
grep -q ' 10 1 0 .* 30 20280229 ' p202830.state
up=20000000
call tick
grep -q ' 20000000 .* 1 31 ' "$name.state"
up=0
expected=confirmation_required reject reset
call reset confirm
grep -q ' 20 1 0 ' "$name.state"
call ntp periodic 16
test ! -e ntp
expected=unverified_time reject set 30 1 29
expected=invalid_input reject set 0 1
echo corrupt > "$name.state"
expected=invalid_state reject tick
test "$(tail -1 "$rules")" = paused
'''
    shell = os.environ.get("VLANQUOTA_TEST_SHELL", "sh")
    subprocess.run([shell, "-ec", tests], cwd=tmp, check=True,
                   env={**os.environ, "engine": engine.as_posix(), "shell": Path(shell).as_posix()})
print("PASS mocked nft, settings, profiles, restart, exhaustion, NTP, calendar, reset and corruption")
