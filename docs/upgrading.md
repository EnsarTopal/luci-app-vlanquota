# Upgrading and rollback

Keep local management access. Record `vlanquota list` and `vlanquota status NAME` for every profile. Save the exact previous package or source. Quiesce clients, stop the service for a checkpoint and copy `/etc/vlanquota/`, `/etc/config/dhcp` and a sysupgrade backup securely off-device. Stopping the service can interrupt profiled traffic. Check that the backup opens and contains the expected files.

- **Native to native** — install the newer matching package and catalog with the same manager as [installation](installation.md). Check package versions, service status, `fw4 check`, DNS, renewal date and each counter before reconnecting clients.
- **Manual to manual** — run `sh install.sh --upgrade` in the extracted source. Replaced files are copied to `/root/vlanquota-upgrade.*`. Review changes before overwriting customized scripts.
- **Manual to native** — compare the previously installed files with the source manifest (`files/` in earlier releases, `root/` here). Resolve customizations first. Stop and disable the old service, keep all profile and DHCP data, then install the native package. If the manager refuses unowned files, move only the conflicting verified manual files to backup during the maintenance window. Never force overwrite another package. Check that the service is enabled and started.
- **Guest Quota legacy** — `vlanquota import guest` reads a valid checksummed v2/v3 `/etc/guestquota.state` once and converts GB to MB. Configure the matching common renewal day first. Disable overlapping legacy rules during a planned cutover. Existing VLAN Quota counters require no import.
- **Sysupgrade** — `/lib/upgrade/keep.d/vlanquota` lists the data directory. Verify `sysupgrade -l` before upgrading. Packages, generated runtime objects and enforcement may be absent after a firmware change. Reinstall matching packages before allowing clients online. Never copy live nft state or /tmp across releases.

## Rollback

Keep clients offline. Stop the service, capture the latest state and restore the prior package with its matching tooling or the backed-up manual application tree. Restore profile data only if needed and only as a consistent set with compatible DHCP options. An older snapshot can decrease billed usage. Reboot in the maintenance window to rebuild kernel objects from disk. Confirm the old limits, period and DNS before restoring traffic. If a package manager rejects downgrades, use [removal](uninstallation.md) and reinstall the previous version from your backup.
