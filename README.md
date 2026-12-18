# A1病房管理系統

純前端（無建置步驟）。資料存 localStorage，並透過 Firebase Realtime Database 同步。部署在 GitHub Pages。

## 檔案結構

```
index.html        畫面骨架 + Firebase 初始化（module）+ 依序載入下列 script
style.css         全部樣式
vendor/           第三方函式庫（docx）
core/             storage.js（ls/lsSet）、login.js、sync-status.js
modules/          各功能：a-*.js（A組）、b-*.js（B組）、morning.js、
                  *-report.js（報表）、clinical.js（臨床區）、admin.js、backup.js ...
dev/              舊版單檔備份（index.single-backup.html）、測試
```

## 重要規則

1. **載入順序＝ index.html 裡 `<script>` 的順序。** 這些是一般 script（不是 ES module），
   函式與變數都在全域共用，所以 HTML 裡的 `onclick="xxx()"` 才找得到函式。
   新檔案請加在 `clinical.js` 之後、依賴放在被依賴者之後。
2. **改了檔案要更新版本參數**：index.html 內每個 script/link 後面的 `?v=1`，
   改版時一起改成 `?v=2`，避免瀏覽器用到舊快取。
3. **所有資料讀寫一律走 `ls()` / `lsSet()` / `lsRemove()`**（core/storage.js）。
   備份檢視模式靠它攔截寫入，直接用 localStorage 會繞過保護。
4. 不要直接雙擊開啟 index.html 測試 Firebase；請用本機伺服器（例如 `python3 -m http.server`）或直接測 GitHub Pages。

## 新增功能的步驟（以臨床區為例）

1. 在 `modules/` 新增檔案，例如 `clinical-handover.js`。
2. 檔案裡把畫面函式掛到 `CLINICAL_VIEWS.handover = function(box){ box.innerHTML = ... }`。
3. 在 index.html 的 `clinical.js` 後面加一行 `<script src="modules/clinical-handover.js?v=1"></script>`。
4. 資料 key 用 `ward_handover_*` 這類前綴，一律用 `lsSet` 寫入，自動同步 Firebase。

## 臨床區・交班單（modules/clinical-handover.js / .css）
- 手機優先全螢幕；個人資料依使用者分開、存雲端：`ward_ho_u_<編碼後名字>`（每人多份交班單紀錄、個人片語、白點位置；手機與電腦都讀得到）。本機只記「這個裝置目前是誰」`local_ho_user`。公版片語 `ward_ho_phrases` 在「系統管理」維護、會同步 Firebase。
- 與 A 組完全斷開：床號（固定床位 id）就代表病人，基本資料自己填；重新選床後對不上的病人放進「對不上床位的病人」（`o:` 開頭代號），可指定床號或刪除。
- 所有 class 以 `ho-` 開頭，不影響其他畫面。

## 臨床區 2. 紀錄快速生成（modules/clinical-notes.js）
DART 紀錄產生器。病人來自交班單負責名單；GCS、氧氣取自交班單。
- 焦點與問題寫在 `NQ_FOCI`（程式裡，目前是「範例」）。題型 num／text／choice／multi。
- D：積木（gcs、o2、各題答案）＋每塊的前文字／後文字，排列在設定的公版調整（`ward_nq_d`），D 不存檔。
- A／R／T：公版 `ward_nq_art`，使用者個人版存在使用者雲端資料的 `nqArt`；條列首行不加「1.」，第二行起自動「2.」「3.」。
- 設定頁：「⚡ 紀錄快速生成公版（DART）」。
