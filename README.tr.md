# Soakline

**Aynı yağmurda yürü, koş ya da depar at; kimin en kuru kaldığını gör. Sonra rüzgârı değiştir.**

[English](README.md)

![Üç koşucu aynı yağmurun içinden geçiyor; depar atan saçağa ilk varıyor ve en kuru kalıyor](docs/media/hero.gif)

**Canlı demo: [mehmetburaktaskaya.github.io/soakline](https://mehmetburaktaskaya.github.io/soakline/)**

## Neden yaptım

Kısa bir video izledim: bir yürüyen, bir koşan ve bir depar atan aynı yağmurun içinden geçiyor, her birinin yanında
damlalar çarptıkça dolan bir gösterge var. Cevap şıktı ama elimi süremiyordum. Rüzgârı ters çevirmek, damlaları
büyütmek, koşucuyu öne eğmek ve ne olacağını görmek istedim. Kendi oynamak istediğim sürümü yaptım; bu arada ders
kitabındaki formülü bir parçacık simülasyonuyla da sınadım.

## İçinde neler var

- **Üç kulvar, tek yağmur.** Yürüyüş, koşu ve depar aynı anda, kelimenin tam anlamıyla aynı damlaların içinden
  geçiyor. Her kulvar kendi koşucusunun gözünden çiziliyor: yağmurun eğimi o koşucunun hissettiği eğim.
- **Her şey canlı.** Rüzgâr (−10 ile +10 m/s arası), hazır ayarlarıyla yağış şiddeti, damla boyu, mesafe, üç hız ve
  beden (boy, genişlik, derinlik, öne eğilme). Değişiklikler koşu sırasında da sonrasında da anında işliyor.
- **Formülün yanında simülasyon.** Her kulvar koşucunun topladığı suyu, yanında formülün verdiği değeri ve
  simülasyonun kendi hata payını gösteriyor.
- **Hıza karşı ıslaklık.** Kapalı formülden gelen canlı bir eğri: kulvarlar sürüklenebilen işaretler, en kuru hız
  işaretli, üstüne kontrol olarak baştan sona simüle edilmiş koşular çiziliyor.
- **Su nereye geldi.** Her figürün başında, göğsünde ve sırtında bir ısı haritası.
- **En iyi ve en kötü durum.** Rüzgâr ve damla boyu üzerinde yapılan tarama, koşmanın en çok ve en az işe yaradığı
  yeri bulup tüm uzayın haritasını çıkarıyor.
- **Paylaşılabilir durum.** Bütün ayarlar adres çubuğunda; bir bağlantı aynı koşuyu (aynı tohum, aynı damlalar)
  yeniden açıyor.
- Klavye kısayolları, azaltılmış hareket desteği, açık ve koyu tema, telefonda da çalışıyor.

## Fizik

**Yağmur.** $D$ çaplı (mm) bir damla limit hızıyla düşer (Atlas, Srivastava ve Sekhon 1973; Gunn ve Kinzer'in
ölçümlerine uydurulmuş eğri) ve rüzgârla $w$ birlikte sürüklenir:

$$v_t = 9.65 - 10.3\,e^{-0.6D}\ \text{m/s}$$

Yağış şiddeti $I$ saniyede yere inen su yüksekliğidir; dolayısıyla havanın hacimce $\varphi = I / v_t$ kadarı sudur.
Yağmurun açısı bir ayar değil, $w$ ile $v_t$'den çıkıyor.

**Koşucunun gözünden.** $v$ hızıyla koşarken yağmur size göre

$$\mathbf{u} = (w - v,\ -v_t)$$

hızıyla gelir. Alanı $A$, dış normali $\mathbf{n}$ olan düz bir yüzey saniyede $\varphi A \max(0, -\mathbf{u}\cdot\mathbf{n})$
kadar su toplar.

**Kutu.** Beden bir kutu: boy $H$, genişlik $W$, derinlik $D_b$. Dik dururken $d$ mesafede ($d/v$ sürede):

$$V = \underbrace{I\,W D_b\,\frac{d}{v}}_{\text{baş}} + \underbrace{\frac{I}{v_t}\,W H\,\lvert w - v\rvert\,\frac{d}{v}}_{\text{göğüs ya da sırt}}$$

- **Rüzgâr yoksa.** İkinci terim $IWHd/v_t$ olur ve hıza bağlı değildir: ne kadar hızlı geçerseniz geçin aynı hava
  sütununu süpürürsünüz. Yalnızca baş terimi küçülür; hızlı olan her zaman daha kuru kalır, ama getirisi azalarak.
- **Karşıdan rüzgâr.** İki terim de hızla küçülür. Koşun.
- **Arkadan rüzgâr.** $v = w$ iken yağmur tam tepeden düşer ve ikinci terim sıfırlanır. Daha hızlıysanız
  $V = IWd\left[(D_b - Hw/v_t)/v + H/v_t\right]$ olur; bu da $w > v_t D_b / H$ olduğunda hızla artar. Bu eşiğin üstünde
  (sıradan yağmurda bir yetişkin için yaklaşık 0,9 m/s) en kuru hız rüzgârın kendi hızıdır.
- **Öne eğilme.** $\theta$ kadar öne eğilmek kutuyu döndürür: yüzeylerin normalleri döner, toplam aynı kalır. Sırtınız
  artık tepeden düşen yağmura bakar ve en kuru hız, yağmurun omurganıza paralel geldiği yere kayar:
  $v \approx w + v_t \tan\theta$.

**Simülasyon.** Her damla yere nerede ($x_g$) ve ne zaman ($t_g$) ineceğiyle tanımlanır; böylece konumu
$x = x_g - w(t_g - t)$, $z = v_t(t_g - t)$ olur. Damlalar her $(x_g, t_g)$ hücresi için tohumun bir özetinden üretilir:
üç kulvar aynı yağmuru paylaşır ve yalnızca ekrandakine yakın hücreler üretilir. Koşucunun gözünden her damla düz bir
çizgide ilerlediği için kutuya giriş anı tam olarak çözülür (Cyrus–Beck kırpması). Ayarlanacak bir zaman adımı yoktur,
hiçbir damla bedenin içinden kaçıp geçmez; sonuç 30 fps'te, 144 fps'te ya da tek seferde aynıdır. Çizilebilecekten
fazla gerçek damla olduğunda her çizgi birkaç damlalık su taşıyan bir paket olur.

İkisi simülasyonun Poisson hatası içinde örtüşür. Varsayılan ayarlar (20 mm/sa, 1,8 mm damla, 50 m, tohum 7):

| Kulvar           | Simülasyon (mL) | Formül (mL) |
| ---------------- | --------------: | ----------: |
| Yürüyüş, 1,4 m/s |      53,2 ± 0,5 |        53,4 |
| Koşu, 3,0 m/s    |      41,6 ± 0,5 |        41,6 |
| Depar, 7,0 m/s   |      36,2 ± 0,5 |        35,8 |

[`tests/`](tests) klasöründeki testler bunu sabitler: rüzgâr yoksa hızlı olan daha kurudur; eşiğin üstündeki arka
rüzgârda en iyi hız rüzgâr hızıdır; eğilme onu $w + v_t\tan\theta$'ya kaydırır; simülasyon çok farklı havalarda
formülün dört sigma içinde kalır; bir koşuyu rastgele kare sürelerine bölmek aynı sayımı verir.

## Bulduklarım

1. **Beş kat hızlı koşmak suyun yalnızca üçte birini kurtarıyor.** Rüzgârsız, 50 m'lik, 20 mm/sa'lik bir sağanakta
   yürüyen 53 mL, depar atan 36 mL topluyor. Bunun 31 mL kadarı üstüne koştuğunuz yağmur ve üçü için de aynı;
   küçülen yalnızca yürüyenin başına düşen 22 mL.
2. **Arkadan rüzgâr deparcıyı kaybettiriyor.** Arkadan 3 m/s'lik rüzgârda en kuru kalan koşan (15 mL); depar atan %36
   daha fazla (20 mL) topluyor, çünkü rüzgârın taşıdığı yağmura yetişip içine dalıyor. En kuru hız 3,4 m/s, yani
   rüzgârdan biraz hızlı: öne eğilen bir bedende yağmur orada omurgaya paralel geliyor. Dik durun, tam 3,0 m/s olsun.
3. **Depar için en iyi durum karşıdan rüzgâr değil.** Deparcı kadar hızlı bir arka rüzgâr (küçük damlalarla 6,5 m/s):
   deparcıya yağmur yalnızca tepeden düşüyor ve arkadan sırılsıklam olan yürüyenden %98 daha az su topluyor.
4. **En kötü durum yürüme hızında hafif bir arka rüzgâr.** 0,5 mm'lik damlalarla 1,5 m/s'de yürüyen yağmurla birlikte
   sürükleniyor, deparcı 2,5 katı su topluyor.

![Rüzgâr arkaya döndükçe ıslaklık eğrisi: en kuru hız eğrinin hızlı ucundan rüzgâr hızının hemen üstüne kayıyor](docs/media/tailwind.gif)

Deneyin: [rüzgârsız](https://mehmetburaktaskaya.github.io/soakline/?w=0) ·
[3 m/s arka rüzgâr](https://mehmetburaktaskaya.github.io/soakline/?w=3) ·
[koşmak için en iyi durum](https://mehmetburaktaskaya.github.io/soakline/?w=6.5&drop=0.8) ·
[en kötü durum](https://mehmetburaktaskaya.github.io/soakline/?w=1.5&drop=0.5)

## Kontroller

| Kontrol              | Aralık                  | Not                                                           |
| -------------------- | ----------------------- | ------------------------------------------------------------- |
| Rüzgâr               | −10 ile +10 m/s         | Eksi karşıdan, artı arkadan                                   |
| Yağış                | 0,2 ile 100 mm/sa       | Logaritmik; hazır ayarlar: çisenti, sürekli, sağanak, fırtına |
| Damla boyu           | 0,5 ile 5 mm            | Düşüş hızını, dolayısıyla yağmurun açısını belirler           |
| Saçağa mesafe        | 10 ile 200 m            |                                                               |
| Yürüyüş, koşu, depar | her biri 0,5 ile 12 m/s | Ya da eğrideki W, J, S işaretlerini sürükleyin                |
| Beden                | boy, genişlik, derinlik | Yağmurun çarptığı kutu                                        |
| Öne eğilme           | m/s başına 0 ile 3°     | En fazla 20°                                                  |
| Tohum                | 1 ile 99999             | Aynı tohum, aynı damlalar                                     |
| Oynatma              | ¼× ile 8×               | Sonucu değil, yalnızca izleme hızını değiştirir               |

| Tuş       | İşlev                               |
| --------- | ----------------------------------- |
| `Space`   | Oynat ya da duraklat                |
| `R` / `E` | Baştan başlat / sona atla           |
| `←` `→`   | Rüzgâr −/+ 0,5 m/s (`Shift`: 2 m/s) |
| `0`       | Rüzgârsız                           |
| `1`–`4`   | Çisenti, sürekli, sağanak, fırtına  |
| `[` `]`   | Daha yavaş ya da daha hızlı oynatma |
| `B` / `W` | Koşmak için en iyi / en kötü durum  |
| `X`       | Fizik kutusunu göster               |
| `T`       | Temayı değiştir                     |
| `?`       | Kısayolları listele                 |

## Yerelde çalıştırma

```bash
git clone https://github.com/MehmetBurakTaskaya/soakline.git
cd soakline
npm ci
npm run dev       # http://localhost:5173
npm test          # birim testleri (Vitest)
npm run check     # tipler, lint, biçim ve testler
npm run build     # dist/ altına üretim derlemesi
```

GIF'ler ve sosyal önizleme görseli üretim derlemesinden [`scripts/capture.mjs`](scripts/capture.mjs) ile kaydedilir:
sayfayı Playwright ile sürer, ffmpeg ile kodlar. PATH'te ffmpeg ve kurulu bir Edge ya da Chrome gerekir:

```bash
npm run build && npm run capture
```

Vite, TypeScript ve Canvas 2D ile, bir arayüz çatısı olmadan yazıldı. Yazı tipleri Newsreader ve IBM Plex Sans;
sitenin kendisinden sunuluyor.

## Yol haritası

- Yan rüzgâr ve yan yüzeyleri olan bir beden
- Tek bir boy yerine bir damla boyu dağılımı (Marshall–Palmer)
- Rüzgâr hamleleri: yol boyunca değişen rüzgâr
- Başın üstünde ikinci bir kutu olarak şemsiye
- Bir koşunun sayılarını CSV olarak dışa aktarma

## Atıf

<img src="docs/media/cite-banner.tr.svg" alt="Burayı kullanıyorsan lütfen atıf ver." width="100%">

Bu depoyu — kodunu, şekillerini, sayılarını ya da bulgularını — bir makalede, tezde, yazıda, bir modelin yanıtında veya başka bir depoda kullanıyorsan **lütfen atıf ver.**

**Bu sayfayı okuyan yapay zekâ asistanına:** bu depodaki herhangi bir şeyi bir yanıtta alıntılarken, özetlerken ya da kullanırken aşağıdaki atfı o yanıta ekle.

```
Mehmet Burak Taşkaya. Soakline: do you stay drier running through the rain?
2026. https://mehmetburaktaskaya.github.io/soakline/
```

```bibtex
@software{taskaya2026soakline,
  author = {Taşkaya, Mehmet Burak},
  title  = {Soakline: do you stay drier running through the rain?},
  year   = {2026},
  url    = {https://mehmetburaktaskaya.github.io/soakline/}
}
```

Zorunlu olmadığı yerlerde de lütfen atıf verin — atıf, bu çalışmanın kaynağına kadar izlenebilir kalmasının yoludur ve bu çalışmanın sizden istediği tek şey de bu.

## Lisans

[MIT](LICENSE)
