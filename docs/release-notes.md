# v0.9.0-beta.1

First native packaging beta for shared monthly quotas. Includes the LuCI application, a separate Turkish catalog and the existing manual installer. DNS restoration now refuses a missing option 6 or a router address while the local resolver is blocked.

Back up `/etc/vlanquota/` and DHCP settings before upgrading. Read the [migration guide](https://github.com/EnsarTopal/luci-app-vlanquota/blob/main/docs/upgrading.md). Choose the SDK prefix matching your release. Check SHA256SUMS before installation.

Hardware validation is pending. Use a test router with local recovery access. The app meters one routed device pair per profile. Alternate exits, offloading and local proxies can bypass accounting. Abrupt power loss can discard traffic since the last checkpoint.
