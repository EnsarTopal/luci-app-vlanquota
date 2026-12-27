# SPDX-License-Identifier: GPL-2.0-or-later
include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-vlanquota
PKG_LICENSE:=GPL-2.0-or-later
PKG_LICENSE_FILES:=LICENSE
PKG_RELEASE:=1
PKG_VERSION:=$(if $(CONFIG_USE_APK),0.9.0_beta1,0.9.0~beta1)
PKG_PO_VERSION:=$(PKG_VERSION)-r$(PKG_RELEASE)

LUCI_NAME:=$(PKG_NAME)
LUCI_TITLE:=Monthly traffic quotas for routed networks
LUCI_MAINTAINER:=EnsarTopal
LUCI_URL:=https://github.com/EnsarTopal/luci-app-vlanquota
LUCI_DEPENDS:=+luci-base +firewall4 +nftables-json +kmod-nft-core +rpcd +uci +ubus +jsonfilter +jshn +flock
LUCI_PKGARCH:=all

define Package/luci-app-vlanquota/postinst
#!/bin/sh
[ -z "$$IPKG_INSTROOT" ] || exit 0
mkdir -p /etc/vlanquota || exit 1
rm -f /tmp/luci-indexcache.*
/etc/init.d/rpcd reload || exit 1
fw4 check && /etc/init.d/firewall reload
endef

define Package/luci-app-vlanquota/postrm
#!/bin/sh
[ -z "$$IPKG_INSTROOT" ] && [ "$$PKG_UPGRADE" != 1 ] || exit 0
[ ! -e /usr/sbin/vlanquota ] || exit 0
fw4 check && /etc/init.d/firewall reload || exit 1
for file in /etc/vlanquota/*.bind; do
	[ -f "$$file" ] || continue
	id=$${file##*/}
	id=$${id%.bind}
	case "$$id" in ''|*[!A-Za-z0-9_]*) continue ;; esac
	nft delete table inet "vq_$$id" 2>/dev/null || :
	rm -f "/tmp/vlanquota/$$id/initialized"
done
rm -f /tmp/luci-indexcache.*
/etc/init.d/rpcd reload
endef

# SDK scan marker. luci.mk will call BuildPackage for the app and translations.
include $(TOPDIR)/feeds/luci/luci.mk
