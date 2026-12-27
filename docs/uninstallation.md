# Uninstallation

Schedule downtime. Save a final checkpoint and backups as described in [upgrading](upgrading.md). Decide whether clients should continue using external DNS. Removing the app leaves DHCP options in place. If restoring router DNS, disable enforcement and explicitly allow it before restoring each saved option. Renew leases after verification.

Remove the optional translation first if installed. Then use the manager that owns the app.

```sh
opkg remove luci-i18n-vlanquota-tr
opkg remove luci-app-vlanquota
```

```sh
apk del luci-i18n-vlanquota-tr
apk del luci-app-vlanquota
```

For manual installations stop and disable `/etc/init.d/vlanquota`. Compare the original source manifest with the installed files and remove only matching application files, including its two fw4 includes. Leave shared directories intact. Run `fw4 check` before reloading the firewall and restarting rpcd. Reboot to clear remaining per-profile tables if necessary.

Confirm that `ubus list vlanquota` and `nft list tables` no longer show the removed service or its profile tables. Check client DNS, connectivity and firewall isolation. Counter data and DNS backups remain in `/etc/vlanquota/` for recovery. Archive them securely before deliberate deletion. Removing enforcement can allow unlimited usage.
