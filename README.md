# Raid Atlas

<p align="center">
  <a href="https://github.com/Shorilar/raid-atlas/releases/latest"><strong>Download for Windows x64</strong></a>
  &nbsp; · &nbsp; <a href="#first-raid">Quick start</a>
  &nbsp; · &nbsp; <a href="#keyboard-shortcuts">Shortcuts</a>
  &nbsp; · &nbsp; <a href="docs/KULLANIM.md">Türkçe kılavuz</a>
</p>

**Raid Atlas** is a Windows companion for Escape from Tarkov. Plan a route through Customs, find the right floor in Dorms and check whether you still need those bolts for your Hideout. Your map, quest log and item guide share the same raid profile.

**11 maps in 2D** · **10 maps in 3D** · **PvE, PvP and PvP Season** · **English and Turkish**

[![Download the 28-second Raid Atlas overview (MP4)](docs/overview.jpg)](https://github.com/Shorilar/raid-atlas/releases/download/v0.1.3/Raid-Atlas-Overview.mp4)

**New in [v0.1.3](https://github.com/Shorilar/raid-atlas/releases/tag/v0.1.3)** · See flare extracts and sniper boundaries separately, with more precise minefield outlines on 3D terrain.

## First raid

1. Download the **Windows x64 ZIP** from [Releases](https://github.com/Shorilar/raid-atlas/releases/latest). Extract the entire archive to a writable folder and open **Raid Atlas.exe**. Keep the `runtime` folder beside it. The unsigned build includes Python, RapidOCR and the recognition models. Allow about 2 GB of free space and an internet connection for the first map and catalog downloads.
2. Pick a language and profile. Check the detected EFT installation or select your **Logs** folder. Set your faction to filter quest requirements and enter your station levels under **Settings → Hideout**.
3. Run EFT in borderless windowed mode. When a raid appears in your logs, Atlas selects the map. Take a screenshot with **EFT’s own screenshot key** to place the blue arrow. Open the world map with **F12** or show the minimap with **F6**.

> **The arrow shows your last measurement.** Atlas reads position and heading from the EFT screenshot filename. Take another screenshot to update it, or use **Position** to set both by hand. Steam and Windows captures may lack coordinates.

## Plan a route through Customs

<table>
<tr>
<td width="43%"><img src="docs/customs-route.png" width="412" alt="A walking route from the blue arrow past a quest objective to the first waypoint on Customs"></td>
<td valign="top">

### From spawn to your next objective

Open **F12 → Route** and click your stops in order. Atlas starts at the last measured or manually selected position. Without a position, the first pin becomes your start.

A **solid line** follows the walking network. A **dashed line** points toward a stop when Atlas cannot find a connected path. Check doors, switches and hazards yourself. Routes can cross minefields.

Right-click a marker to remove it or choose **Remove first** as you progress. Each map remembers its own pins.

### Check the floor

Switch views with **Ctrl + F8**. Right-drag to rotate and tilt the 3D view, hide trees and bushes, or open **3D interiors** to inspect one floor without moving the minimap. Use **F9** to override automatic floor selection.

</td>
</tr>
</table>

Explore Customs, Factory, Ground Zero, Interchange, The Lab, Lighthouse, Reserve, Shoreline, Streets of Tarkov and Woods in 2D and 3D. **Terminal** has a 2D map only, without extracts or walking routes.

## Read the exits and hazards

| Woods · Exits and transits | Streets · Klimov Street |
| --- | --- |
| ![Woods with named transits, extracts and terrain-clipped minefields](docs/gallery-woods.png) | ![Klimov Street showing the green flare extract and a wider yellow sniper boundary](docs/klimov-street.png) |
| Select an orange transit in the sidebar to center its destination marker. Red hatching follows the terrain. Amber hatching marks possible mine risk on paved surfaces. | Green marks the extraction area. The ticks on the dashed yellow boundary point into the sniper zone. Wait for the in-game flare prompt before firing. |

- **Extract reader.** Enable **Read extracts at raid start** to scan the English or Turkish exit list locally. Atlas checks the top-right corner early in the raid and can recover the list from up to three EFT screenshots taken in the first 20 seconds. Press **O** twice in EFT to show the list again.
- **Minimap.** Nearby exits and transits appear within 40 m of the last position. Filled green arrows indicate names read from the list. Outlines mark possible exits. The world map shows the full detected list. Move, resize or dim the minimap, then lock it to pass clicks through to the game.
- **Layers.** Toggle transits, 3D minefields and flare/sniper zones separately. Add PMC spawns, locked doors, stairs, stashes, containers and possible loot locations. Flare data covers Woods, Customs, Interchange, Streets and Ground Zero.

Map data can lag behind game updates. Check extraction conditions in EFT. An unmarked area can still be dangerous, and a loot marker shows a possible spawn.

## Follow a quest from the log to the room

| Chumming · Customs | Profile progress |
| --- | --- |
| ![Chumming tooltip showing the microwave on the third floor of Dorms and three Golden neck chains](docs/gallery-goal.png) | ![Example dashboard with seven active quests and 42 completed quests](docs/gallery-progress.png) |
| Hover over **!** to see the action, floor and quantity. For Chumming, bring **three Golden neck chains** to the microwave on the third floor of Dorms. | Atlas reads quest starts, completions and failures from available EFT logs. Switch profiles without mixing histories. Correct missing records manually and tick off individual objectives. |

Search by quest, trader or map and filter by status. When an item has several possible locations, the gold marker gives you a starting point and turquoise diamonds show alternatives. **Show locations** frames the options together or opens a 3D cutaway when they share a floor.

## Keep it or sell it?

Press **F4** to enable item recognition. With EFT in the foreground, pause over an item name. RapidOCR reads a small area near the cursor on your PC. If the match is ambiguous, search the **Item guide** in English or Turkish.

| Flea market and Hideout | Keys and quests |
| --- | --- |
| ![Bolts with flea price, trader offer, fee and remaining upgrades](docs/price-en.png) | ![Dorm room 220 key with map and Chemical quest requirements](docs/gallery-key.png) |
| Compare the latest low offer, 24-hour average, estimated fee, net proceeds and best trader offer. Upgrades disappear as you record station levels. | See where a key is used and which quests still require it. Active quests come first. Completed steps reduce the remaining count. |
| **Ammunition** | **Armor and plates** |
| ![M855A1 penetration, damage, armor damage and velocity](docs/gallery-ammo.png) | ![Osprey carrier with default class and built-in soft armor](docs/gallery-carrier.png) |
| Compare penetration, damage, armor damage and velocity. Shotgun loads show pellet count and damage per pellet. | Check a carrier’s default class, built-in soft armor or an individual plate’s class. Recognition reads the name only. Equipped plates, durability and inventory quantities are unknown. |

<details>
<summary><strong>More examples · Plates and community promo codes</strong></summary>

| Plate details | Dashboard |
| --- | --- |
| ![SAPI plate class and outstanding quest requirements](docs/gallery-plate.png) | ![Community promo code list with copy buttons](docs/gallery-promo.png) |
| Check a plate’s class alongside outstanding quest requirements. | Browse offers below the 24-hour average and copy community promo codes. Codes can expire. |

</details>

Prices and profiles shown here are examples. Atlas refreshes the selected mode every 20 minutes or on demand. Fees estimate a single item before Hideout discounts. Check the scan time before selling.

## Keyboard shortcuts

Change bindings under **Settings → Key bindings**. **Ctrl + Shift + M** is reserved as a backup for the world map.

| Default | Action |
| --- | --- |
| **F12** / **Esc** | Toggle the world map / close it |
| **F6** / **F7** | Show or hide the minimap / move or lock it |
| **F9** | Cycle floors and automatic selection |
| **F10** / **F11** | Zoom in / out |
| **Ctrl + F10** / **Ctrl + F11** | Increase / decrease minimap size |
| **Ctrl + Shift + F10** / **Ctrl + Shift + F11** | Increase / decrease opacity |
| **Ctrl + F8** / **Ctrl + F9** | Switch 2D and 3D / center on the player |
| **F4** | Toggle item recognition |

## Privacy and feedback

Log parsing, screenshot filename processing and OCR run locally. Atlas contacts external services for maps, catalogs, market data, icons and promo codes. The interface and objective descriptions follow your language setting. Game names and equipment terms stay in English.

[Report an issue](https://github.com/Shorilar/raid-atlas/issues) with the app version, mode, map and steps to reproduce it. Keep personal logs and screenshots private. We welcome [ideas for improving the minimap between screenshots](https://github.com/Shorilar/raid-atlas/issues/1) using player-visible information. Leave game controls, memory, network traffic and anti-cheat systems untouched.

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
