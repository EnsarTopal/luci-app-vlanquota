# Changelog

## 0.9.0-beta.1 (unreleased)

- Package the existing LuCI view, rpcd plugin, service and firewall includes together. Provide a separate Turkish translation.
- Refuse DHCP restores that would direct clients to a blocked router resolver, including the implicit dnsmasq default.
- Reject invalid initialization dates and local profiles using a default route. Expire invalid NTP samples.
- Report empty backend responses, serialize manual installs and test rollback.
- Add native SDK builds, package inspection and release automation.

Existing profiles retain their MB limits, v2/v3 counters, common billing day and saved DHCP options. This beta does not change the accounting algorithm.
