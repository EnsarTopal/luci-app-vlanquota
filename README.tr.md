# OpenWrt için VLAN Quota

[English](README.md) · [CI sonuçları](https://github.com/EnsarTopal/luci-app-vlanquota/actions/workflows/ci.yml) · [GPL-2.0-or-later](LICENSE) · [Sürümler](https://github.com/EnsarTopal/luci-app-vlanquota/releases)

**0.9.0-beta.1 inceleme aşamasında.** Bu sürümün fiziksel cihaz doğrulaması henüz yapılmadı.

VLAN Quota, LuCI üzerinden her yerel ağa ayrı bir aylık internet kotası tanımlamanızı sağlar. Aynı ağdaki tüm cihazların indirme ve yükleme trafiği ortak sayaçta toplanır. Örneğin ev ağına 900 GB, misafir ağına 50 GB ve yönetim ağına 100 GB verebilirsiniz. Ağlardan biri sınırına ulaştığında diğerlerinin kotası değişmez.

![Örnek verilerle LuCI kota ekranı](docs/images/overview-1366.png)

Görüntü, Chromium’da LuCI Bootstrap teması ve örnek RPC verileriyle hazırlanmıştır. [Mobil görünüm](docs/images/overview-360.png) · [İlk kurulum](docs/images/setup.png) · [İlk kota](docs/images/first-quota.png)

## Kurulum

1. Yönlendiricinin yapılandırmasını, DHCP ayarlarını ve varsa `/etc/vlanquota/` dizinini yedekleyip bilgisayarınıza alın. Yerel yönetim erişimini koruyun.
2. [Uyumluluk tablosundan](docs/compatibility.md) cihazınızdaki OpenWrt sürümünü kontrol edin. Uygulama ve Türkçe dil paketini aynı SDK çıktısından seçin. Bilgisayarda `sha256sum -c SHA256SUMS` ile dosyaları doğrulayın.
3. Dosyaları yönlendiricide boş bir geçici dizine kopyalayın. O dizinde yalnızca kullandığınız paket yöneticisine ait komutları çalıştırın.

```sh
# IPK
opkg update
opkg install ./*luci-app-vlanquota*.ipk
opkg install ./*luci-i18n-vlanquota-tr*.ipk
```

```sh
# APK
apk update
apk add --allow-untrusted ./*luci-app-vlanquota*.apk
apk add --allow-untrusted ./*luci-i18n-vlanquota-tr*.apk
```

APK örneğindeki güven istisnasını yalnızca kaynağını ve bütünlüğünü doğruladığınız yerel paketler için kullanın. LuCI’de Türkçeyi seçebilir veya tarayıcının dilini kullanabilirsiniz.

Elle kurulum için kaynak arşivini açıp ana dizinde `sh install.sh` çalıştırın. Önceki elle kurulumu güncellemek için `sh install.sh --upgrade` kullanın. Elle kurulum çeviri derlemez. [Ayrıntılı kurulum](docs/installation.md) · [Geçiş ve geri alma](docs/upgrading.md)

## İlk kota ve DNS

- VLAN, DHCP, yönlendirme ve güvenlik duvarı bölgelerini OpenWrt’de önceden oluşturun. Donanım ve yazılım akış hızlandırmasını kapatın. Saat dilimini ve NTP’yi ayarlayın.
- **Ağ → Güvenlik Duvarı → Ağ kotaları** sayfasında internet çıkışını ve ortak yenileme gününü seçin. Yerel ağ için VLAN numarası yerine OpenWrt arayüz adını seçin.
- **DNS yönetimi** bölümünde istemcilerin ulaşabildiği harici DNS sunucularını uygulayın. DHCP kiralarını yenileyin ve alan adlarının istemcilerden çözümlendiğini doğrulayın.
- Kotayı MB veya GB cinsinden girin. 1 GB, 1.000 MB’tır. Sınırı değiştirmek kullanımı silmez. **Sayacı sıfırla** yalnızca seçilen ağı etkiler ve onay ister.
- Aylık yenileme, doğrulanmış NTP saatiyle yerel gece yarısından sonraki ilk uygun hizmet döngüsünde yapılır. 29, 30 veya 31 o ayda yoksa ayın son günü kullanılır.

**IP adresine ping gidiyor ama siteler açılmıyorsa** istemcilerin DNS adresini kontrol edin. Kota eklemek yönlendiricinin TCP ve UDP 53 numaralı portlarını ilgili ağa kapatır. DHCP seçeneği 6 yoksa istemciler genellikle yönlendiriciyi DNS sunucusu olarak alır. Engel sürerken bu ayar geri yüklenemez. Yönlendiricinin DNS hizmetini bilinçli olarak kullanacaksanız önce kota uygulamasını devre dışı bırakıp kaydedin, ardından DNS iznini açıp eski ayarı geri yükleyin.

## Sınırlar

Tek bir sabit yerel aygıt ile internet çıkışı arasındaki trafik ölçülür. Ayrı IPv6 çıkışları, VPN, çoklu WAN ve yönlendirici üzerindeki vekil sunucular ölçüm dışında kalabilir. Sayaç değiştiğinde normalde yaklaşık üç dakikada bir kaydedilir. Ani elektrik kesintisinde son kayıttan sonraki kullanım kaybolabilir.

[Komutlar](docs/configuration.md) · [Sorun giderme](docs/troubleshooting.md) · [Testler](docs/testing.md) · [Kaldırma](docs/uninstallation.md) · [Güvenlik bildirimi](SECURITY.md)
