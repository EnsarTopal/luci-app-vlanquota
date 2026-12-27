# Contributing

Start from main. Describe a reproducible problem, make a focused change and run `python3 tests/run.py`. Include the OpenWrt release and installation method when reporting router results. Separate mock results from packet tests.

- Keep runtime scripts compatible with BusyBox ash. Route state changes through the manager lock. Test refused inputs as well as success.
- Keep rpcd signatures, the ACL, LuCI declarations and error messages in sync. New mutations belong in the write ACL.
- Use `_('English source')` and the menu title. Refresh the template with the LuCI feed’s `build/i18n-scan.pl` against the package source, merge the Turkish PO with `msgmerge` and check placeholders and UTF-8. Include strings from dynamically built messages explicitly.
- Document state changes, downgrade behavior and flash cost. Include redacted before/after views for visual changes.
- Submit a pull request with the tests and limitations. Contributions must be compatible with GPL-2.0-or-later. Use GitHub’s noreply address if you want to keep your email private.

See [testing](docs/testing.md) and [release procedure](docs/releasing.md).
