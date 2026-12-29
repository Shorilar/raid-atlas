![Raid Atlas — Escape from Tarkov companion](docs/atlas.svg)

<p align="center">
  <a href="https://github.com/Shorilar/raid-atlas/releases/download/v0.1.1/Raid-Atlas-0.1.1-win-x64.zip"><strong>↓ Download Windows x64 · Windows için indir</strong></a>
  &nbsp; · &nbsp; <a href="docs/KULLANIM.md">Türkçe kılavuz</a>
  &nbsp; · &nbsp; <a href="https://github.com/Shorilar/raid-atlas/releases">Releases</a>
  &nbsp; · &nbsp; <a href="https://github.com/Shorilar/raid-atlas/issues/1">Help wanted</a>
</p>
<p align="center"><b>v0.1.1 &nbsp; / &nbsp; English + Türkçe &nbsp; / &nbsp; 11 maps &nbsp; / &nbsp; Local OCR included</b></p>

**Plan your next stop, find the right floor and decide what to take home.** Raid Atlas is a Windows companion for Escape from Tarkov. It tracks quests from your logs, plots routes on the map and reads item names on your screen.

**Haritaya işaret koy, rotanı gör, bulduğun eşyanın ne işe yaradığını öğren.** Görev takibi oyun loglarından otomatik güncellenir. Eşya ve çıkış okuma için gereken Python, RapidOCR ve modeller ZIP’e dahil.

> **[Download the Windows ZIP](https://github.com/Shorilar/raid-atlas/releases/download/v0.1.1/Raid-Atlas-0.1.1-win-x64.zip)** · Extract the entire folder and run **Raid Atlas.exe**. No Python installation. First launch downloads maps and catalogs.  
> **[Windows ZIP’ini indir](https://github.com/Shorilar/raid-atlas/releases/download/v0.1.1/Raid-Atlas-0.1.1-win-x64.zip)** · Tamamını bir klasöre çıkar ve **Raid Atlas.exe** dosyasını aç. İlk açılışta haritalar ve kataloglar internetten indirilir.

## Drop a pin, get a route · Otomatik rota

<table>
<tr>
<td width="46%" align="center"><img src="docs/customs-route.png" alt="An orange route from the player to a waypoint on Customs" width="412"></td>
<td width="54%" valign="top">

### Customs · F12 → Route

Select **Route** and click your stops in order. Raid Atlas traces a path along the walking network from your last position. Right-click to remove a marker.

**F12 → Rota** ile gitmek istediğin noktaları sırayla işaretle. Atlas son konumundan başlayarak yürüyüş yollarını takip eden çizgiyi otomatik çizer. Konum ölçümün yoksa ilk işaret başlangıç olur.

**Solid line** · Calculated path  
**Dashed line** · Direction only, no connected path found

Kapıları, şalterleri ve mayınları kontrol et. Rota, mayınlı alanlardan otomatik olarak kaçınmaz.

</td>
</tr>
</table>

## Read the map · Haritayı oku

![Woods in 3D with green extraction points, orange named transits and red hatched minefields](docs/gallery-woods.png)

| Woods · 3D | English | Türkçe |
| --- | --- | --- |
| 🟢 **Extract** | See every detected extract on the world map. The minimap shows nearby exits within 40 m. | Dünya haritasında okunan tüm çıkışları, minimapte 40 m içindekileri gör. |
| 🟠 **Transit** | Orange markers name the destination. Click a transit in the sidebar to center the map. | Turuncu işaretler hedef haritayı gösterir. Yan paneldeki isme tıklayıp geçiş noktasına odaklan. |
| 🔴 **Minefield** | Red hatching marks mapped minefields in 3D. Routes do not automatically avoid them. | Kırmızı tarama, veride bulunan mayın bölgelerini gösterir. İşaretsiz alanların güvenli olduğu garanti edilmez. |

Switch between **11 2D maps** and **10 3D scenes** with **Ctrl + F8**. Rotate the view, inspect individual floors or hide vegetation. Terminal is 2D only.

<details>
<summary><b>Explore Customs in 3D · Customs’ı yakından gör</b></summary>

![Customs industrial yard in Raid Atlas](docs/quality-site.png)

*3D data by [Caleb Hnatiw](https://calebhnatiw.github.io/eft/).*

</details>

## Follow your quests · Otomatik görev takibi

<table>
<tr><td width="56%"><img src="docs/gallery-goal.png" alt="Chumming objective at Dorms with the requested item, floor and quantity"></td><td width="44%"><img src="docs/gallery-progress.png" alt="Sample profile showing completed and active quests"></td></tr>
<tr><td valign="top"><b>Hover a quest marker.</b> For Chumming, the tooltip tells you to stash three Golden neck chains in the microwave on the third floor of Dorms.</td><td valign="top"><b>Automatic progress.</b> Raid Atlas reads start, completion and failure events from available EFT logs. PvE, PvP and PvP Season have separate histories.</td></tr>
<tr><td valign="top">Haritada <b>!</b> simgesine gel. Hangi kata gideceğini, hangi eşyadan kaç tane gerektiğini ve ne yapacağını görev açıklamasından öğren.</td><td valign="top">Görev durumları oyun loglarından güncellenir. Eksik kayıtları elle düzeltebilir ve bitirdiğin adımları işaretleyebilirsin.</td></tr>
</table>

## Keep it or sell it? · Eşya kartları

Press **F4** to enable local item recognition. Hold the cursor near an item name while EFT is in the foreground. You can also search the item guide in English or Turkish.

**F4** ile eşya okumayı aç. Oyun ön plandayken imleci eşyanın adında kısa süre beklet. Flea fiyatını, 24 saatlik ortalamayı, tahmini komisyonu ve en iyi Trader teklifini karşılaştır.

<table>
<tr><th width="50%">Ammo · Mühimmat</th><th width="50%">Armor · Zırh</th></tr>
<tr><td align="center"><img src="docs/gallery-ammo.png" width="352" alt="M855A1 with 44 Penetration, 49 Damage, 47 Armor damage and 945 m/s Velocity"></td><td align="center"><img src="docs/gallery-carrier.png" width="352" alt="Osprey with default armor class 5 and soft armor 3"></td></tr>
<tr><td valign="top"><b>M855A1</b> · Compare Penetration, Damage, Armor damage and Velocity. Bu örnekte Penetration değeri 44.</td><td valign="top"><b>Osprey MK4A</b> · Compare the default armor class with Soft armor. Kart standart donanımı gösterir. Takılı plakaları okumaz.</td></tr>
<tr><th>Keys · Anahtarlar</th><th>Plates · Zırh plakaları</th></tr>
<tr><td align="center"><img src="docs/gallery-key.png" width="352" alt="Dorm room 220 key is used on Customs for Chemical Parts 1 and 2"></td><td align="center"><img src="docs/gallery-plate.png" width="352" alt="SAPI level III+ plate with Plate class 5 and relevant quests"></td></tr>
<tr><td valign="top"><b>Dorm room 220 key</b> · See the map and related quests together. Customs’ta kullanılan anahtarın Chemical - Part 1 ve Part 2 ile ilişkisini gör.</td><td valign="top"><b>SAPI level III+</b> · Check Plate class and outstanding quest requirements. Plakanın sınıfını ve görevlerde gereken adetleri karşılaştır.</td></tr>
<tr><th>Hideout · Bolts</th><th>Dashboard · Promo codes</th></tr>
<tr><td align="center"><img src="docs/price-en.png" width="352" alt="Bolts price comparison and remaining Hideout upgrade requirements"></td><td align="center"><img src="docs/gallery-promo.png" width="352" alt="Community promo codes with a copy button for each code"></td></tr>
<tr><td valign="top">Set station levels in <b>Settings → Hideout</b>. Tamamladığın geliştirmeler karttan kalkar. Kalan ihtiyaçları istasyon, seviye ve adetle gör.</td><td valign="top">Copy a code from the dashboard in one click. Ana merkezde topluluk kodlarını görüp kopyala. Kodlar zamanla geçersiz olabilir.</td></tr>
</table>

*Screenshots show example profiles, prices and codes. Game names and equipment terms stay in English in both interface languages.*

## First raid · İlk raid

1. Extract the [Windows x64 ZIP](https://github.com/Shorilar/raid-atlas/releases/download/v0.1.1/Raid-Atlas-0.1.1-win-x64.zip) to a writable folder. Keep **runtime** and the other folders beside **Raid Atlas.exe**. The build is unsigned. Allow about 2 GB of free space during extraction and setup.
2. Choose English or Türkçe, pick a profile and check the game or Logs folder. Use borderless windowed mode. The extract reader can be switched on or off separately in Settings.
3. Take a screenshot with **EFT’s own screenshot key** to update the blue arrow. The filename supplies position and heading. The arrow stays at that measurement until another screenshot or manual correction.

| Shortcut | Action | İşlem |
| --- | --- | --- |
| **F12** | World map | Dünya haritası |
| **F6 / F7** | Toggle / move minimap | Minimap aç, kapat veya taşı |
| **F9** | Change floor | Kat değiştir |
| **Ctrl + F8** | 2D / 3D | Harita görünümünü değiştir |
| **F4** | Toggle item OCR | Eşya adı okumayı aç veya kapat |

**Privacy** · Log parsing and OCR run locally. The app contacts external services for maps, catalogs, prices, icons and promo codes. [Türkçe kullanım kılavuzu →](docs/KULLANIM.md)

## To-do · Yardım arıyoruz

- [ ] **[How can the minimap marker follow the player between screenshots?](https://github.com/Shorilar/raid-atlas/issues/1)** We welcome ideas based on permitted, player-visible signals. How would you measure drift, show uncertainty and correct an estimate when the next screenshot arrives?
- [ ] **[Minimapteki ok oyuncu yürüdükçe nasıl güncellenebilir?](https://github.com/Shorilar/raid-atlas/issues/1)** Son konum ölçümünden sonra ok sabit kalıyor. Hata payını ve kat değişimlerini nasıl ele alırdın? Fikirlerini veya kişisel veri içermeyen test örneklerini paylaş.

The scope is the map marker only. Please leave game controls, memory, network traffic and anti-cheat systems untouched. Keep personal logs and screenshots out of issues and pull requests.

## Build from source

Developers need Windows x64, Python 3.13 x64 with pip, Node.js 26 with npm and the .NET Framework 4.x compiler. Run in PowerShell from the repository root. Initial data downloads are needed for the integration tests.

```powershell
python build-ocr.py runtime
npm.cmd ci
node node_modules/electron/install.js
.\build-reader.ps1
node atlas.cjs
node models.cjs
npm.cmd run sync
npm.cmd test
.\tests\portable-ocr.ps1 -App .
npm.cmd start
```

Run `.\package-windows.ps1` to build the Windows ZIP and SHA-256 checksum in `dist/`. The npm package is private to prevent accidental registry publishing. The source is open.

## Contributors

**ChatGPT Astra**

## License and data sources

Raid Atlas application code is available under the [MIT License](LICENSE). This is an independent community project. It is unaffiliated with Battlestate Games. Escape from Tarkov and its assets belong to their respective owners.

- The ZIP includes [CPython 3.13.17](https://www.python.org/downloads/release/python-31317/), RapidOCR, PaddleOCR models, ONNX Runtime, Microsoft Visual C++ runtime libraries and [pinned dependencies](ocr/windows-x64.txt). See `runtime/LICENSE.txt`, `runtime/RapidOCR-LICENSE`, `runtime/RapidOCR-MODEL_LICENSES.md` and package notices under `runtime/Lib/site-packages`.
- [tarkov.dev](https://tarkov.dev/api) supplies game data, prices, quest coordinates, translations and map metadata.
- [2D SVG maps](https://github.com/the-hideout/tarkov-dev-svg-maps) retain their [CC BY-NC-SA 4.0 license](maps2d/svg/LICENSE.md) and [source notices](maps2d/svg/KAYNAK.txt). The noncommercial restriction applies to these maps.
- [Caleb Hnatiw’s EFT maps](https://calebhnatiw.github.io/eft/) and [Customs](https://calebhnatiw.github.io/Tarkov-Customs-Map/) provide 3D scenes and navigation data downloaded on first launch.
- [Tarkov Guide](https://tarkov.aquapado.com/guide/en/promo/) supplies community promo codes. External data, screenshots of third-party content, libraries and bundled runtimes retain their respective rights and licenses.
