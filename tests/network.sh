#!/bin/bash
# SPDX-License-Identifier: GPL-2.0-or-later
# Run in a fresh network and mount namespace on an ephemeral Linux runner.
set -euo pipefail
[[ $(readlink /proc/self/ns/net) != "$(readlink /proc/1/ns/net)" ]]
tmp=$(mktemp -d)
trap 'ip netns del vqclient || :; ip netns del vqserver || :; rm -rf "$tmp"' EXIT
ip netns add vqclient
ip netns add vqserver
link() {
  local name=$1 ns=$2 n=$3
  ip link add "$name" type veth peer name peer
  ip link set peer netns "$ns"
  ip addr add "192.0.$n.1/24" dev "$name"
  ip link set "$name" up
  ip -n "$ns" addr add "192.0.$n.2/24" dev peer
  ip -n "$ns" link set peer up
  ip -n "$ns" route add default via "192.0.$n.1"
}
link local0 vqclient 2
link wan0 vqserver 3
sysctl -q -w net.ipv4.ip_forward=1
# Use the production table generator and lease refresh without running the service.
sed -n '/^build_table() {/,/^record() {/ { /^record() {/!p; }' root/usr/libexec/vlanquota-engine > "$tmp/rules"
# shellcheck source=/dev/null
source "$tmp/rules"
lan=local0 wan=wan0 table='inet vq_test' gb=1 used=0 hit=0 enabled=1
build_table
renew
gate() {
  nft -f - <<'EOF'
table inet fw4 {
  chain forward {
    type filter hook forward priority 0; policy accept;
    iifname "local0" oifname "wan0" meta mark & 0x10000000 == 0 drop
    iifname "wan0" oifname "local0" meta mark & 0x10000000 == 0 drop
  }
}
EOF
}
bytes() {
  nft -j list counter inet vq_test forwarded | jq -er '.nftables[1].counter.bytes'
}
gate
ip netns exec vqclient ping -c1 -W1 -s72 192.0.3.2
test "$(bytes)" = 200
nft delete table inet fw4
gate
test "$(bytes)" = 200
ip netns exec vqserver python3 -u - > "$tmp/ready" <<'PY' &
import socket
with socket.socket() as s:
    s.bind(("192.0.3.2", 8000))
    s.listen()
    print("ready")
    conn, _ = s.accept()
    with conn:
        while data := conn.recv(8192):
            conn.sendall(data)
PY
server=$!
trap 'kill "$server" 2>/dev/null || :; ip netns del vqclient; ip netns del vqserver; rm -rf "$tmp"' EXIT
for _ in {1..50}; do [[ ! -s $tmp/ready ]] || break; sleep .1; done
ip netns exec vqclient python3 - <<'PY'
import socket
addr = ("192.0.3.2", 8000)
with socket.create_connection(addr, timeout=2) as conn:
    for i in range(100):
        try:
            conn.sendall(b"x" * 8192)
            remaining = 8192
            while remaining:
                chunk = conn.recv(remaining)
                assert chunk, "echo server closed before cutoff"
                remaining -= len(chunk)
        except TimeoutError:
            assert 10 < i < 62, i
            break
    else:
        raise AssertionError("established session bypassed quota")
try:
    socket.create_connection(addr, timeout=1)
except TimeoutError:
    pass
else:
    raise AssertionError("new connection bypassed quota")
PY
total=$(bytes)
echo "Accepted bytes: $total"
test "$total" -le 1000000
test "$total" -gt 900000
nft -j list quota inet vq_test cap | jq -e '.nftables[1].quota.used >= 1000000'
echo "PASS namespace accounting ($total bytes), simulated fw4 reload and established/new TCP cutoff"
