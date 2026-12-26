# Iceland Drone Map · 冰島空拍地圖

[開啟繁體中文地圖](https://licni.github.io/IcelandDroneMap/) · 適用手機與桌面 · 純靜態 GitHub Pages

## 一般遊客判讀

以無特別授權的休閒空拍為前提。交通局常設限飛區與生效中的臨時區一律標紅，園方開放時段不能取消這項保守提示。臨時區用紅色虛線勾勒。原始規定與可能例外放在選點明細。若只有飛行半徑碰到紅區，會提示調整航線。行程清單依各站預計抵達時間及所選半徑預查。

一般保護區與國家公園的邊界未必等於法定禁飛線。未能確認的區域標為灰色，須另核對分區的園區標為黃色。

## 第一次使用

1. 用 Safari 開啟網站，選分享 → 加入主畫面。從主畫面圖示啟動。
2. 保持連線，開啟「飛行須知」。確認網站和三組圖資均已儲存，並檢查各組時間。第一次要從冰島下載約 7.5 MB 的未壓縮圖資。Safari 瀏覽器與主畫面 App 的儲存空間可能不同。
3. 如有私人行程，選「行程 → 選取行程檔」。從手機選取 JSON。日期及停靠順序僅留在該裝置，不要將私人行程提交到此公開倉庫。
4. 切換飛航模式、關閉再開啟確認。若瀏覽器清除快取、解除安裝或換裝置，請重新連線及匯入。出發前及每天飛行前按「更新圖資」。
5. 點地圖或搜尋地名、緯度與經度。按十字定位鍵開始持續跟隨並回到即時查詢，再按停止。定位是手機位置，沒有接收飛行器遙測。向上拉動資訊卡把手可查看明細。

## 限制與安全

本工具是休閒飛行規劃輔助。不能作為空域許可、完整飛行資格或即時航行警示。請自行確認完整航線、起降土地權限、標誌、野生動物、機場、救援、空域和天候。不要只憑顏色起飛。機型提示須依實機標示與投放市場資格核對。

* 外圈為選定飛行半徑。系統將 GPS 誤差加到查詢半徑，使用原始多邊形含內孔做點位分析及近距離邊界估算。大距離、簡圖與景點位置僅供參考。關閉圖層只隱藏色塊。
* 沒有自動判讀人群、A3 土地使用間距、地形限高、所有敏感設施、私有土地、園方紙本附圖或個別許可。行政保護邊界未必等於禁飛線。Þingvellir 核心區及部分季節例外請核對附圖。文字規則整理於 2026-12-26，需定期人工複核。
* 時間均為冰島時間 UTC。預查不含未來尚未公布的限制。臨時限飛查詢與航空公告是不同資料來源，請另查 [Avians NOTAM](https://www.avians.is/en/c-preflight-information/notam) 的 BIRD 和附近機場。
* 線上地圖按需載入，無預抓或打包網路圖磚。離線簡圖含海岸與簡化主要道路，不供駕車導航。GPS 需安全來源和定位授權。開啟線上圖磚、天氣、官方連結或導航會向對應服務送出請求。
* [交通局空域圖](https://kort.gis.is/mapview/?app=dronar) · [規則和機場申請](https://island.is/en/drone-map) · [自然保育署](https://www.nattura.is/en/agency/drones-in-protected-areas) · [瓦特納冰川](https://www.vatnajokulsthjodgardur.is/en/thenationalpark/drone-rules) · [辛格維利爾](https://www.thingvellir.is/en/administration/licensing/droneflying-for-personal-use) · [開放類別](https://island.is/en/open-category)

## 資料與維護

由手機直連官方 WFS。常設、保護區資料超過 24 小時、臨時圖資超過 10 分鐘於使用中重新查詢，亦可手動更新。各組獨立驗證後保留上次成功結果。若網站不可達或來源變更，請檢查飛行須知內的時間。常設使用 properties.geometry.horizontalProjection 經緯度，切勿直接使用其外層投影公尺數值。其他資料請求 EPSG:4326。來源網址與季節規則位於 zones.js。

離線簡圖使用 Natural Earth 1:10m 及 Náttúrufræðistofnun IS 50V 道路（2026-08-25，分級 1、2、8，經簡化）。部分景點參考 Ferðamálastofa 旅遊位置資料。線上底圖由 OpenStreetMap、Esri World Imagery、OpenTopoMap 提供。氣象為 Open-Meteo 非商用預報資料（CC BY 4.0）與 NOAA SWPC 行星 Kp。Leaflet 和 SunCalc 的授權見 licenses.txt。

不需建置。於本機使用 python3 -m http.server 8080 並以 localhost 開啟。部署至 GitHub Pages 的 main 根目錄。改動靜態資源時更新 sw.js 的 version，新增資源時更新 files。行程檔格式為 start（YYYY-MM-DD）及 stops（陣列），每筆依序為從 1 起算的日次、HH:mm 或空字串、places.json 中的景點鍵值。
