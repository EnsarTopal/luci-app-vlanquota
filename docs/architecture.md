# Architecture

```mermaid
flowchart TD
    UI[LuCI view] --> ACL[rpcd ACL and ubus methods]
    ACL --> M[Profile manager with flock]
    CLI[CLI] --> M
    T[procd every 30 s] --> M
    N[NTP hotplug] --> M
    M --> D[DHCP option 6 helper]
    D --> U[UCI and dnsmasq]
    M --> E[Per-profile ash engine]
    E --> S[Checksummed checkpoint in /etc/vlanquota]
    E --> Q[nft inet vq_PROFILE]
    M --> F[fw4 input and forward includes]
```

```mermaid
flowchart LR
    P[Forwarded packet] --> A[Priority -5 check lease and set mark]
    A --> G[fw4 gate and zone policy]
    G --> H[Priority 10 check lease again]
    H --> C[Shared upload and download quota]
    C -->|within limit| B[Count accepted bytes]
    C -->|over| X[Drop]
```

The manager resolves UCI networks against live Layer 3 devices and serializes RPC, hotplug and service calls. A binding stores the local and WAN device names. `.gate` files require mark bit `0x10000000` on this pair and clear it before normal forwarding. `.dns` rejects TCP/UDP 53 to the router. Other network policies remain the administrator’s responsibility. The later nft hook sees established packets too if they traverse the normal forwarding path. A denied packet may trigger exhaustion before accepted bytes equal the exact limit.

Profile tables live outside fw4. An ordinary fw4 reload should preserve them. A service cycle refreshes a 150-second lease. A damaged state or live counter pauses the profile. Loss of the entire ruleset or offloaded traffic defeats these safeguards. Do not flush nftables. A global firewall failure cannot be repaired by the quota service alone.

`settings` stores the common day and uplink. Versioned `.state` files contain a checksum, decimal MB limit, used bytes, enable and exhaustion flags, period and save time. V3 includes the renewal day and next date. A checksum detects corruption, not deliberate privileged edits. Temporary files are renamed in place. Live usage normally checkpoints only after changes and at least 180 seconds, also on exhaustion, edits and clean shutdown. Continuous traffic can cause about 480 periodic saves per day per profile plus exceptional writes. A power loss loses uncheckpointed usage. Monitor overlay space and flash wear.

Rollover requires a recent NTP event (stratum 1–15, age at most 720 seconds, clock drift within five seconds of uptime). On the first qualifying service cycle after local midnight the engine advances to the next billing date, clamping days 29–31 to month end. A missed event delays renewal. It never guarantees an exact midnight interrupt.
