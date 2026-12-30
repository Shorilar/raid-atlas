# Raid Atlas · Kullanım kılavuzu

[GitHub](https://github.com/Shorilar/raid-atlas) · [Windows ZIP](https://github.com/Shorilar/raid-atlas/releases/latest)

ZIP’in tamamını yazma iznin olan bir klasöre çıkar. İlk açılışta haritalar ve kataloglar internetten indirilir. Bir hata alırsan bağlantını kontrol et ve **Tekrar dene** ile devam et. **OCR pakete dahil.** Python, pip veya model kurmana gerek yok. Eşya adını okumak için **F4** ile özelliği aç. **Ayarlar → Raid başında çıkışları otomatik oku** ile çıkış listesinin taranmasını ayrı yönetebilirsin. `runtime` klasörünü uygulamayla birlikte tut.

Windows için Türkçe ve İngilizce Escape from Tarkov yardımcı uygulaması. Proje klasöründeki **Raid Atlas.exe** ile açılır. Başlatıcı ve kaynak dosyaları aynı klasörde tut. Uygulama yönetici yetkisi istemez.

İlk kurulumda veya **Ayarlar → Dil** menüsünde Türkçe ya da English seç. Dil tercihi tüm profillerde geçerlidir. Arayüz ve görev açıklamaları seçtiğin dilde görünür. Eşya, görev, harita, çıkış ve Hideout istasyonu adları ile zırh ve mühimmat terimleri İngilizce kalır. Eşyaları iki dilde de arayabilirsin.

Choose **English** during setup or under **Ayarlar → Dil**. The language applies to all profiles. Game names and equipment stats stay in English. Item search accepts both English and Turkish names.

## İlk kullanım

1. PvP, PvP Season ve PvE profillerini ayrı düzenle. Seviye 1 başlangıç değeridir. Tarafını seçersen eşya rehberi karşı tarafın görevlerini eler.
2. Algılanan oyun klasörünü kontrol et. Birden fazla kurulum varsa en yeni oturum adına sahip olan seçilir. Göz at ile farklı bir oyun veya Logs klasörü seçebilirsin.
3. **Kaydet ve devam et** ile ana merkezi aç. Sol üstten aktif profili değiştir. Ana merkezde gösterilen ilerleme katalogla eşleşen görevler üzerinden hesaplanır. Ayarlar’da eşleşmeyen kimlikleri inceleyebilirsin.
4. **Harita** bölümünden bir bölge seç. Konumu bilinen, tamamlanmamış aktif görevler haritada ve yan panelde görünür. Bir hedefe odaklanmak için **Haritada göster** veya **Konumları göster** düğmesini kullan.
5. Oyunu kenarlıksız pencerede çalıştır. Raid loga yazılınca harita seçilir. Doğduğunda ve konumunu her güncellemek istediğinde **oyunun ekran görüntüsü tuşuna bas**. Koordinat ve bakış yönü EFT'nin dosya adından alınır. Windows ve Steam ekran alıntılarında bu bilgiler olmayabilir. Alternatif olarak **F12 → Konum** ile haritada yerini ve baktığın yönü işaretleyebilirsin.
6. **F12** ile haritayı aç veya kapat. **Ctrl+Shift+M** yedek kısayoldur. Steam F12 ile ayrıca görüntü alabilir. Oyun öndeyken açılan harita fare ve klavye odağını alır. F12 veya Esc ile kapatınca odak oyuna döner. Windows geçişe izin vermezse kenarlıksız pencere modunu ve iki uygulamanın aynı yetkiyle çalıştığını kontrol et. Haritada tekerlekle yakınlaş, sürükleyerek gez. Konum aracı veya PMC listesi ile manuel başlangıç seçebilirsin. İşaret aracıyla sol tıkla nokta ekle, sağ tıkla kaldır. İşaretler harita bazında saklanır.
7. **Ayarlar → Fare altındaki eşya adını oku** isteğe bağlıdır. Oyun ön plandayken imleci adın üzerinde kısa süre sabit tut. Yardımcı yalnızca imleç yakınındaki küçük alanı RapidOCR ile yerel olarak işler. Kısa isimden tahmin kapalıdır. Belirsiz varyantta fiyat kartı gösterilmez. Yazı tanınmazsa Eşyalar ekranında İngilizce veya Türkçe ara. Fiyatlar son taramaya aittir. Tüccar karşılaştırması ruble karşılığına göre yapılır.
8. **Ayarlar → Hideout** bölümünde her istasyonun mevcut seviyesini seç. Henüz kurmadıklarını Sv. 0 olarak bırak. PvE, PvP ve PvP Season seçimleri ayrı kaydedilir. Loglarda istasyon ve seviye açıkça belirtiliyorsa bu bilgi de kullanılır. Yalnızca bir yükseltmenin tamamlandığını bildiren kayıtlardan istasyon tahmini yapılmaz.

### Fiyat kartı

Kart, oyun içindeki isim kutusunun yanına sığacak şekilde yerleşir. Yeşil bölüm flea teklifini, altın bölüm en iyi tüccarı gösterir. Anahtar haritası mavi, kalan görevler mor, sığınak ihtiyaçları mercan rengindedir. Öncelik aktif görevlerdedir. Kart bütün kalan görevleri satır satır gösterir. Parantezdeki sayı görevdeki adettir. Bulma ve teslim aynı eşyayı gerektiriyorsa adet bir kez sayılır. İşaretlediğin adımlar düşülür. Envanterdeki miktarlar okunmaz. Silah seçeneğinde tek silah yeterlidir. Building Foundations ve Key Partner gibi genel satış görevleri eşya kartlarından çıkarılır. Sığınak ihtiyaçları istasyon, seviye ve adet bilgisiyle ayrı satırlarda görünür. Seçtiğin seviyeye kadar tamamlanan yükseltmeler hem karttan hem eşya rehberinden kalkar.

Zırh ve plakaların sınıfı kartta ve eşya rehberinde gösterilir. Plaka taşıyıcılarda standart donanımın sınıfı ve dahili yumuşak zırh ayrı gösterilir. Kart eşya adına göre çalışır. Envanterindeki takılı plakaları veya dayanıklılığı okumaz.

Mühimmatta **Delme** değeri zırh delme gücüdür. Hasar, zırh hasarı ve ilk hız yanında gösterilir. Saçmalarda hasar, saçma adedi × tek saçma hasarı biçimindedir. Değerler seçili modun son veri güncellemesinden gelir.

## Kısayollar ve minimap

Ayarlar → Tuş atamaları bölümünde işlemin karşısındaki tuşa tıklayıp yeni kombinasyonu bas. Esc iptal eder, Backspace atamayı siler. F tuşları, harfler, rakamlar ve gezinti tuşları Ctrl, Shift ve Alt ile birleştirilebilir. Ctrl+Shift+M yedek kısayol olarak ayrılmıştır.

| Tuş | İşlem |
| --- | --- |
| F12 | Dünya haritasını aç ve kapat |
| F6 | Minimap görünürlüğünü değiştir. Raid dışında önizlemeyi aç veya kapat |
| F7 | Yerleşimi düzenle veya kilitle |
| F9 | Katlar ve otomatik seçim arasında geç |
| F10 / F11 | Minimap yakınlaştır / uzaklaştır |
| Ctrl+F10 / Ctrl+F11 | Boyutu artır / azalt |
| Ctrl+Shift+F10 / Ctrl+Shift+F11 | Opaklığı artır / azalt |
| Ctrl+F8 | 2D / 3D geçişi |
| Ctrl+F9 | Haritayı oyuncuya ortala |
| F4 | Otomatik eşya okumayı aç / kapat |

**Taşı** veya F7 ile düzenleme açılınca haritayı sürükle ve **Yerleşimi kilitle** ile konumunu kaydet. Düzenlemede harita tam opaktır, kilitlendiğinde seçilen opaklığa döner. Oyun dışında ayarlardan konumlandırma için önizlemeyi kullan. Harita kilitliyken fare tıklamaları oyuna geçer. Tekerlek, düzenlemede minimapi ve dünya haritası açıkken büyük haritayı yakınlaştırır. Minimap simgeleri %35–100, boyut 180–520 px, opaklık %15–100 arasında seçilebilir.

## Harita ve doğruluk

- **Transit** noktaları 2D ve 3D dünya haritasında turuncu ⇄ simgesi ve hedef haritanın adıyla gösterilir. Yan panelde isme tıklayarak o noktaya odaklan. Minimapte 40 metre içinde görünürler. Transit listesi harita verisinden gelir. O anda kullanılabilir olduğunu oyundan doğrula.
- **3D mayın bölgeleri** harita kenarında kesilir. Kesişen alanların iç çizgileri kaldırılır, girintiler ve boşluklar korunur. Kırmızı tarama mayın bölgesini gösterir. Modelde yol veya beton olarak algılanan yüzeylerle çakışan kısımlar turuncu taranır. Burada da mayın riski olabilir. Rota hesabı bu alanları otomatik olarak dışlamaz.
- **Flare / Sniper** katmanında yeşil alan çıkışı gösterir. Sarı kesik çizgideki kısa çentikler Sniper bölgesinin içine bakar. Çıkış, Flare atılacak yer ve Sniper sınırı farklı olabilir. Flare için oyundaki bildirimi bekle. Çıkış listesinde bulunmayan bir çıkışın Sniper riski de gösterilir. Woods, Customs, Interchange, Streets of Tarkov ve Ground Zero için veri mevcut.
- **Katmanlar** menüsünde Transit, Mayın bölgesi ve Flare / Sniper görünürlüğünü ayrı değiştirebilirsin. Kaynak verisi ve harita modeli oyun sürümünden farklı olabilir. İşaretsiz alanların güvenli olduğu veya ateşin tam çizgi üzerinde başlayacağı garanti edilmez.

- **Minimap** etkin profilde raid haritası algılandığında ilk ölçüme kadar genel haritayı gösterir. “Konum bekleniyor” yazarken oyunun kendi ekran görüntüsü tuşunu kullan. Raid Atlas raid sırasında açılırsa o raide ait son görüntüyü arar.
- **Mavi ok** son EFT ekran görüntüsü alındığı andaki konumu ve yönü gösterir. **Ölçüm** yanındaki saat, görüntünün bilgisayara kaydedildiği zamandır. Oyun içinde hareket ettiğinde ok sabit kalır. Yeni ölçüm için oyunun ekran görüntüsü tuşuna bas. Uygulama dosya adındaki koordinatları ve yönü okur.
- **Elle** konum seçtiğinde yönü belirleyene kadar mavi nokta görünür. Ölçülen konumun yalnızca yönünü değiştirirsen **Yön elle** ibaresi görünür. Otomatik kat seçimi, rota başlangıcı ve çıkış mesafeleri son konuma göre hesaplanır.
- **F12 → Rota** ile sırayla işaret ekle. Rota son ölçüm veya elle seçilen konumdan başlar. Konum yoksa ilk işaretten başlar. Sağ tıkla sil veya **İlkini kaldır** ile ilerle. Rota düğmesi çizgiyi gizler, işaretler haritada saklanır. Düz çizgi haritanın yürüyüş ağına göre hesaplanır. Geçiş bulunamazsa kesik çizgi yalnızca hedef yönünü gösterir. Kapı ve şalter durumları denetlenmez.
- Minimapte yalnızca son konumuna en fazla **40 m** uzaklıkta ve görünüm içinde kalan çıkışlar belirir. Parlak yeşil dolgulu oklar listeden okunan çıkışları, açık yeşil çerçeveli oklar olası çıkışları gösterir. Çıkış isimleri açıksa en yakın görünen çıkışın kuş uçuşu mesafesi altta yazar.
- Minimapte yer adları beyaz, aktif görev adları altın sarısıdır. Görüş dışındaki yakın yerler ve görevler 110 metreye kadar yön ve mesafeyle kenarda gösterilebilir. Etiketler simgelerin arasındaki boşluklara yerleşir. Yer yoksa en yakın hedef ya da bölge adı altta görünür. Opaklık ayarı zemini etkiler, yazılar ve simgeler okunaklı kalır. Örneğin Woods'ta daha geniş bir alan için 80 m görüş yarıçapını dene.
- Mor kareler stash, sarı kareler kutu, turkuaz noktalar olası eşya yerleridir. Bunlar harita verisidir. Raid içindeki ganimetin mevcut olduğunu göstermez.
- Dünya haritasında **!**, **◇** veya görev adının üzerine fareyle gelince o noktada ne yapman gerektiğini görebilirsin.
- 11 bölge için the-hideout/tarkov-dev-svg-maps SVG çizimleri ve kat sınırları kullanılır. 10 bölgede Caleb Hnatiw'in yüksek kalite (0.30) uzak ve yakın model paketleri çevrimdışı açılır. Yakınlaştırdığında ek ayrıntılar bölge bölge yüklenir. Mevcut bölgelerde zemin dokuları ve yükseklik haritaları da yüklenir. Terminal sadece 2D destekler, çıkış ve yürüyüş ağı yoktur. İsim, kat, kapı ve merdiven kapsamı haritaya göre değişir. Kat yanlışsa F9 veya kat menüsüyle değiştir. Ayrı 2D planı bulunmayan bina içlerinde yürünebilir yüzeyler yaklaşık gösterilir.
- **Harita → 3D** görünümünde sağ tuşu basılı tutup yatay sürükleyerek haritayı döndür, dikey sürükleyerek eğimi değiştir. Sağ tıklama işareti kaldırmaya devam eder. Sağ üstteki dört köşe simgesi görünümü sıfırlar. Minimapin yönü bu hareketlerden etkilenmez. **Ağaçlar ve çalılar** düğmesi bitki örtüsünü her iki haritada açıp kapatır. Yakın dış görünümde dinamik gölgeler devreye girer.
- Haritada **3D → 3D bina içi** menüsünden binayı ve katı seç. F9 ile kat değiştir. **Dış görünüme dön** ile haritanın tamamına dön. İnceleme sırasında PMC konumu ve minimap yerinde kalır. İsmi olmayan binalar numaralıdır. Kat sınırlarına yakın nesnelerde kesilme olabilir.
- Aynı görev eşyasının olası konumları tek bir hedefte birleştirilir. Altın simge ilk kontrol noktasını, turkuaz baklavalar diğer olasılıkları gösterir. Uzaktan çakışan simgeler yakınlaşınca ayrılır. **Konumları göster** bütün seçenekler aynı binanın aynı katındaysa 3D kesiti açar. Aksi durumda noktaları haritada kadraja alır. Konumlar eşyanın o raid'de kesin bulunduğu yeri bildirmez.
- **Raid başında çıkışları otomatik oku** açıkken uygulama ilk dakika içinde sağ üstteki listeyi Türkçe veya İngilizce okumayı dener. Ayrıca raid'in ilk 20 saniyesinde alınmış en fazla üç EFT ekran görüntüsünün sağ üstündeki listeyi yerel olarak tarar. Bu sayede uygulama raid sırasında açılırsa da çıkışları bulabilir. Görüntüler dışarı gönderilmez ve ek kopya oluşturulmaz.
- Aynı raid içinde okunan çıkışlar birleştirilir. Dünya haritasında ve yan panelde mesafe sınırı olmadan görünürler. Eksik isim varsa oyunda **O + O** ile listeyi tekrar aç. Çıkışın hâlâ açık olduğunu ve şalter, araç, ekipman veya süre koşullarını oyundan kontrol et.
- Piyasa teklifleri mod bazındadır. Son görülen düşük teklif, 24 saatlik ortalama ve tüccar satış tutarı bağımsız gösterilir. Komisyon, sığınak indirimleri olmadan bir adet için hesaplanır. Tarama zamanı eskiyse veya yeni teklif yoksa fiyatı oyunda kontrol et.


- [Tarkov.dev JSON API](https://tarkov.dev/api) görev, yerelleştirme, ekipman, tüccar ve piyasa verilerini sağlar. **Yenile** veya çalışan uygulamadaki 20 dakikalık zamanlayıcı seçili modun verilerini günceller. Eşya simgeleri çevrimiçi yüklenir.
- [Caleb Hnatiw 3D Maps](https://calebhnatiw.github.io/eft/) ve [Customs](https://calebhnatiw.github.io/Tarkov-Customs-Map/) harita ve navigasyon verilerinin kaynağıdır. İlk açılışta yerel kullanım için önbelleğe alınır. Üçüncü taraf içeriklerini yeniden dağıtmadan önce izinlerini kontrol et.
- [Tarkov Guide](https://tarkov.aquapado.com/guide/en/promo/) topluluk promosyon listesidir. Kullanılabilirlik veya son kullanım garantisi yoktur.

## Geliştiriciler için kaynak koddan derleme

Windows ZIP’ini indirdiysen bu adımları atla. Kaynak kod üzerinde çalışmak için Node.js 26, npm, Windows .NET Framework 4.x ve Python 3.13 x64 kullan. Aşağıdaki komutları proje kökünde PowerShell ile çalıştır.

```powershell
python build-ocr.py runtime
npm.cmd ci
node node_modules/electron/install.js
.\build-reader.ps1
& "$env:SystemRoot\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /optimize+ '/out:Raid Atlas.exe' Launcher.cs
node atlas.cjs
node models.cjs
npm.cmd run sync
npm.cmd test
npm.cmd start
```

`node models.cjs` eksik model parçalarını tamamlar, çevre ve arazi dosyalarını yeniler. `node models.cjs --verify` her model parçasını yeniden indirip bayt bayt karşılaştırır ve farklı parçaları değiştirir. Komutun sonuna harita adları ekleyerek belirli haritaları güncelleyebilirsin.

Otomatik arayüz kontrolü için Electron’u `. --smoke` ile çalıştır. `. --smoke --quality --all-maps` tüm 3D haritaları çizip `cache/quality-*.png` görüntülerini kaydeder. Test profili gerçek ayarlara yazmaz. cache içindeki yerel test çıktıları kullanıcıya ait kurulum yolunu içerebilir.
