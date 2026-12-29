![Raid Atlas — Escape from Tarkov companion](docs/atlas.svg)

<p align="center">
  <a href="https://github.com/Shorilar/raid-atlas/releases/latest/download/Raid-Atlas-0.1.0-win-x64.zip"><strong>↓ Download Windows ZIP · Windows için indir</strong></a>
  &nbsp; · &nbsp; <a href="docs/KULLANIM.md">Türkçe kılavuz</a>
  &nbsp; · &nbsp; <a href="https://github.com/Shorilar/raid-atlas/releases">Releases</a>
  &nbsp; · &nbsp; <a href="https://github.com/Shorilar/raid-atlas/issues/1">Help wanted</a>
</p>

**Where is the quest item? Which extract did I get? Do I still need these Bolts?** Raid Atlas puts those answers on a map and a small item card while you play Escape from Tarkov on Windows.

**Görev eşyası hangi katta? Bu raid’de hangi çıkışlarım var? Bulduğum Bolts hâlâ lazım mı?** Raid Atlas, görevlerini ve çıkışlarını haritada gösterir. Eşya kartında satış fiyatlarıyla kalan Hideout ihtiyaçlarını yan yana görebilirsin.

![Customs in Raid Atlas, showing the railway, cranes and industrial yard](docs/quality-site.png)

*Customs in the 3D viewer · Raid Atlas 3D görünümü · Map data by [Caleb Hnatiw](https://calebhnatiw.github.io/eft/)*

## From spawn to extract

| Before the raid | In the raid | Back in the stash |
| --- | --- | --- |
| Pick a PvE, PvP or PvP Season profile. Set your Hideout levels and review active objectives. | Open **F12**, hover a quest to read the objective and check possible item spawns. Plan a route through buildings and between floors. | Compare flea and trader prices, fees and 24-hour averages. Check which quests and future upgrades still need each item. |

<table>
<tr><th>Woods · Minimap</th><th>Bolts · Item card</th></tr>
<tr><td align="center"><img src="docs/woods-label3d.png" alt="Woods minimap at USEC Camp" width="264"></td><td align="center"><img src="docs/price-en.png" alt="Bolts with sample prices and remaining Hideout upgrades" width="352"></td></tr>
<tr><td>Nearby place names, active objectives and loot markers. The full map shows all detected extracts. The minimap shows nearby ones within 40 m.</td><td>Set station levels in <b>Settings → Hideout</b> to remove completed upgrades. Armor, plates and ammunition have their own stats. Prices shown here are examples.</td></tr>
</table>

- **11 regions in 2D, 10 in 3D.** Rotate and tilt the scene, inspect floors or hide vegetation. Terminal has a 2D map only.
- **English and Türkçe.** Switch in Settings. Item, quest, location and equipment names stay in English so you can match them to the game.
- **Local processing.** Raid Atlas reads local logs and EFT screenshot filenames. Optional OCR reads item labels and the extract list locally. The app contacts external services for maps, catalogs, icons, prices and promo codes.
- **Position is a snapshot.** The arrow shows your last measurement. Take another in-game screenshot to update it, or set a position manually. Loot markers show possible spawns. Always check extraction conditions in game.

## Get started · İlk kurulum

1. Download the **[Windows x64 ZIP](https://github.com/Shorilar/raid-atlas/releases/latest/download/Raid-Atlas-0.1.0-win-x64.zip)**, extract the entire folder somewhere writable and open **Raid Atlas.exe**. The unsigned build includes Electron. First launch needs internet access to download map and catalog data. Allow about 1 GB of free space before optional OCR.
2. Choose a language and profile. Check the detected game or Logs folder. Run EFT in borderless windowed mode.
3. Take a screenshot with **EFT’s own screenshot key**. Use **F12** for the world map, **F6** for the minimap, **F7** to move it, **F9** for floors and **Ctrl + F8** to switch between 2D and 3D.

**Türkçe** · ZIP’in tamamını yazma iznin olan bir klasöre çıkar ve **Raid Atlas.exe** dosyasını aç. İlk açılışta haritalar ve kataloglar indirilir. Türkçe’yi seç, profilini ve oyun klasörünü kontrol et. Konumu güncellemek için oyunun ekran görüntüsü tuşuna bas. [Kısayollar, görevler ve Hideout ayarları →](docs/KULLANIM.md)

<details>
<summary><b>Optional OCR · İsteğe bağlı eşya ve çıkış okuma</b></summary>

Install Python 3.13 x64. Close Raid Atlas and run these commands in PowerShell from the extracted folder. Reopen the app and enable the OCR features in Settings. Item search and the maps work without Python.

Python 3.13 x64 kurduktan sonra uygulamayı kapat. Çıkardığın klasörde PowerShell açıp aşağıdaki komutları çalıştır. Uygulamayı yeniden aç ve Ayarlar’dan istediğin okuma seçeneklerini etkinleştir.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r ocr/requirements.txt
```

</details>

## To-do · Yardım arıyoruz

- [ ] **[How can the minimap marker follow the player between screenshots?](https://github.com/Shorilar/raid-atlas/issues/1)** We welcome ideas based on permitted, player-visible signals. How would you measure drift, show uncertainty and correct an estimate when the next screenshot arrives?
- [ ] **[Minimapteki ok oyuncu yürüdükçe nasıl güncellenebilir?](https://github.com/Shorilar/raid-atlas/issues/1)** Son konum ölçümünden sonra ok sabit kalıyor. Hata payını ve kat değişimlerini nasıl ele alırdın? Fikirlerini veya kişisel veri içermeyen test örneklerini paylaş.

The scope is the map marker only. Please leave game controls, memory, network traffic and anti-cheat systems untouched. Keep personal logs and screenshots out of issues and pull requests.

## Build from source

Use Windows x64, Node.js 26 with npm, and the .NET Framework 4.x compiler. Run in PowerShell from the repository root. Initial data downloads are needed for the integration tests.

```powershell
npm.cmd ci
node node_modules/electron/install.js
.\build-reader.ps1
node atlas.cjs
node models.cjs
npm.cmd run sync
npm.cmd test
npm.cmd start
```

Run `.\package-windows.ps1` to build the Windows ZIP and SHA-256 checksum in `dist/`. The npm package is private to prevent accidental registry publishing. The source is open.

## Contributors

**ChatGPT Astra**

## License and data sources

Raid Atlas application code is available under the [MIT License](LICENSE). This is an independent community project. It is unaffiliated with Battlestate Games. Escape from Tarkov and its assets belong to their respective owners.

- [tarkov.dev](https://tarkov.dev/api) supplies game data, prices, quest coordinates, translations and map metadata.
- [2D SVG maps](https://github.com/the-hideout/tarkov-dev-svg-maps) retain their [CC BY-NC-SA 4.0 license](maps2d/svg/LICENSE.md) and [source notices](maps2d/svg/KAYNAK.txt). The noncommercial restriction applies to these maps.
- [Caleb Hnatiw’s EFT maps](https://calebhnatiw.github.io/eft/) and [Customs](https://calebhnatiw.github.io/Tarkov-Customs-Map/) provide 3D scenes and navigation data downloaded on first launch.
- [Tarkov Guide](https://tarkov.aquapado.com/guide/en/promo/) supplies community promo codes. External data, screenshots of third-party content, libraries and bundled runtimes retain their respective rights and licenses.
