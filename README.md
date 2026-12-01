# 中華民國世界觀圖誌

[開啟互動圖誌](https://liu7389.github.io/worldbuilding-atlas/)

[開啟世界與聯邦行政地圖](https://liu7389.github.io/worldbuilding-atlas/map.html)　·　[下載第 120 輪 A3 增補圖集](https://liu7389.github.io/worldbuilding-atlas/downloads/federal-atlas-round120.pdf)　·　[下載第 113 輪 A3 圖集](https://liu7389.github.io/worldbuilding-atlas/downloads/federal-atlas.pdf)

在世界圖可查設定提及的國家。選取地名可查看 2033 年的行政歸屬、改制理由及原稿節號。聯邦圖可逐級放大到各省、直轄市與地方行政界，或切換 OpenStreetMap 查看現實道路與聚落。比例尺依畫面中心的緯度與縮放層級換算。

以地形圖對照天山山脊與省界，或切換交通圖查看臺灣西部的公路與鐵路。全球概覽分別採用 NOAA 的高程網格與 Natural Earth 的主要道路、鐵路。臺灣鐵路另採交通部 TDX 的臺鐵與高鐵軌道線形。放大後可連網查看更細的現實地形與路網，架空改動另見設定章節。[西域省地形圖](https://liu7389.github.io/worldbuilding-atlas/map.html#place=西域省&kind=region&in=新疆&basemap=terrain) · [臺灣交通圖](https://liu7389.github.io/worldbuilding-atlas/map.html#view=taiwan&basemap=transport)

[西域省](https://liu7389.github.io/worldbuilding-atlas/map.html#place=西域省&kind=region&in=新疆)與準噶爾省以天山主脊為界，南麓歸西域、北麓歸準噶爾，迪化七區獨立顯示。[韓國全境](https://liu7389.github.io/worldbuilding-atlas/map.html#view=korea)可查開城首都及南北共 30 個一級行政區的參照界。各地點資料列明設定依據與參照範圍。

設定已寫明改隸時，地圖依公開地理資料合併或分割相應單位。部分新設行政區只有名稱與所在地，地圖使用聚落、歷史界或局部參照，詳情列在該地條目。[地理資料與授權](https://liu7389.github.io/worldbuilding-atlas/assets/map-data-licenses.txt)

本圖誌整理小說《中華民國世界觀設定》Ver. 4 第 120 輪。世界於 2018 年創立，故事於 2033 年開篇。網站收錄 15 章與 114 個主節的索引、世界年表、八個構成國、城市位置示意及待裁定的設定。

在網站按 `/` 搜尋關鍵字或節號。點選節號後可自行選取本機 Markdown 設定稿，直接閱讀該節。檔案內容只在目前的瀏覽器分頁內處理。

## 本版校訂

[第 120 輪逐項校訂紀錄與待作者確認事項](./ROUND120.md)

| 項目 | 在圖誌中查看 |
| --- | --- |
| 南京市句容區 | 作者確認句容改稱區。「句容市」保留為舊名，可在[行政地圖](https://liu7389.github.io/worldbuilding-atlas/map.html#place=句容區)搜尋。 |
| 藏南 | 達旺、墨金、都登納入中華民國西藏構成國。江波至波木多一帶的國界以虛線推繪。可開啟[河谷近圖](https://liu7389.github.io/worldbuilding-atlas/map.html#view=tsangpo)，或查閱 [第 113 輪 A3 圖集第 13 頁](https://liu7389.github.io/worldbuilding-atlas/downloads/federal-atlas.pdf#page=13)。 |
| 六合、當塗、和縣 | 原六合依滁河劃分。當塗北部、和縣東部歸南京，新界線以虛線表示。當塗南部、和縣西部各自保留待定歸屬。詳見 [第 113 輪 A3 圖集第 12 頁](https://liu7389.github.io/worldbuilding-atlas/downloads/federal-atlas.pdf#page=12)。 |
| 省市制度與人口 | [第 3 章](https://liu7389.github.io/worldbuilding-atlas/#chapter/3)列出七普重算的 28 個省區、12 個直轄市，以及三座特別市的地位。四川約 4,700 萬、湖南約 2,850 萬、重慶約 590 萬。 |
| 中沙與潮汕 | 中沙不計入中國本土人口、不占國大席次。八國小計 7.14 億的全聯邦統計口徑，以及潮汕單獨或加客家的 2,300 萬估計，分別見[待定設定](https://liu7389.github.io/worldbuilding-atlas/#questions)與[第 8 章](https://liu7389.github.io/worldbuilding-atlas/#chapter/8)。 |
| 交通及社會制度 | 鐵路安檢撤除時程見[第 0 章](https://liu7389.github.io/worldbuilding-atlas/#chapter/0)。教育、宗教基本法與都市更新見[第 10 章](https://liu7389.github.io/worldbuilding-atlas/#chapter/10)。國鐵經營、售票與高鐵通勤圈見[第 11 章](https://liu7389.github.io/worldbuilding-atlas/#chapter/11)。 |

## 專案結構

- `index.html` 是世界觀圖誌首頁，`map.html` 是行政地圖。
- `assets/atlas-data.js` 收錄章節索引、設定摘錄、構成國、年表及待定方案。
- `assets/app.js` 處理導覽、搜尋與本機原文對照。
- `assets/world-map.js` 繪製 Web Mercator 地圖、地面比例尺與逐級顯示的行政界線。`assets/world-countries.js` 收錄原稿國名與相關地區，`assets/world-boundaries.js` 提供國際輪廓。
- `assets/atlas-map.svg` 為自製地形與城市位置示意，省界可查設定稿各節。

網站以 GitHub Pages 從 `main` 分支根目錄發佈。
