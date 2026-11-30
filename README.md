# 中華民國世界觀圖誌

[開啟互動圖誌](https://liu7389.github.io/worldbuilding-atlas/)

[開啟世界與聯邦行政地圖](https://liu7389.github.io/worldbuilding-atlas/map.html)　·　[下載 A3 地圖集](https://liu7389.github.io/worldbuilding-atlas/downloads/federal-atlas.pdf)

在世界圖可查設定提及的國家。選取地名可查看 2033 年的行政歸屬、改制理由及原稿節號。聯邦圖可逐級放大到各省、直轄市與地方行政界，或切換 OpenStreetMap 查看現實道路與聚落。比例尺依畫面中心的緯度與縮放層級換算。

[西域省](https://liu7389.github.io/worldbuilding-atlas/map.html#place=西域省&kind=region&in=新疆)與準噶爾省沿南北疆地州共界製圖，迪化七區獨立顯示。[韓國全境](https://liu7389.github.io/worldbuilding-atlas/map.html#view=korea)可查開城首都及南北共 30 個一級行政區的參照界。各地點資料列明設定依據與參照範圍。

設定已寫明改隸時，地圖依公開地理資料合併或分割相應單位。部分新設行政區只有名稱與所在地，地圖使用聚落、歷史界或局部參照，詳情列在該地條目。[地理資料與授權](https://liu7389.github.io/worldbuilding-atlas/assets/map-data-licenses.txt)

本圖誌整理小說《中華民國世界觀設定》Ver. 4 第 114 輪。世界於 2018 年創立，故事於 2033 年開篇。網站收錄 15 章與 114 個主節的索引、世界年表、八個構成國、城市位置示意及待裁定的設定。

在網站按 `/` 搜尋關鍵字或節號。點選節號後可自行選取本機 Markdown 設定稿，直接閱讀該節。檔案內容只在目前的瀏覽器分頁內處理。

## 專案結構

- `index.html` 是世界觀圖誌首頁，`map.html` 是行政地圖。
- `assets/atlas-data.js` 收錄章節索引、設定摘錄、構成國、年表及待定方案。
- `assets/app.js` 處理導覽、搜尋與本機原文對照。
- `assets/world-map.js` 繪製 Web Mercator 地圖、地面比例尺與逐級顯示的行政界線。`assets/world-countries.js` 收錄原稿國名與相關地區，`assets/world-boundaries.js` 提供國際輪廓。
- `assets/atlas-map.svg` 為自製地形與城市位置示意，省界可查設定稿各節。

網站以 GitHub Pages 從 `main` 分支根目錄發佈。
