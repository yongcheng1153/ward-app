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

## 紀錄快速生成：規則引擎（DART）
- `modules/clinical-notes-data.js`：預設的 11 個焦點（肺炎、泌尿道感染、自我照顧能力缺失、跌倒、約束、隔離、疥瘡、輸血、壓瘡、皮膚完整性受損、高/低血糖）。檔頭有資料格式說明。
- `modules/clinical-notes.js`：規則引擎＋使用畫面。每句可設「出現條件」，範本語法 `{代號}`、`[[整段可略]]`、`<if 代號=值>…</if>`、`{gcs}`、`{o2}`、`{代號.p}`（複選的部位寫法）。產生後自動編號（第一句不加 1.）。
- `modules/clinical-notes-edit.js`：系統管理 →「紀錄快速生成公版」可新增／修改焦點、問題（是非／單選／複選／文字／數字／日期／多行）、句子與條件、拖曳排序；公版存雲端 `ward_nq_foci`，「還原此焦點」回到預設。使用者個人的 A／R／T 存在自己的資料 `nqArt`。

## 計價單
流程：病人名單（讀 A 組住院中病人：床號／病歷號／姓名／入院日期）→ 按住划過或點選要處理的病人（自動記住）→ 我的病人 → 病人頁。
- **更新病人名單：** 以病歷號比對新舊名單。舊名單的病歷號不在新名單＝出院，其計價資料刪除；病歷號相同（含換床）資料保留；新病人空白。A 組名單有異動時，名單頁會提示先更新。
- **病人頁：** 常用（點一下把內含項目列入常規）→ 這位病人的所有常規（點一項編輯類型／數量／頻率／開始日／截止日）→ 當日要核對（前後各 2 天共 5 天，當天底色不同；上處置 ✓有上／✗沒上、每日數量確認、額外計價）。右下角圓形 ＋ 彈出計價視窗（搜尋、我常用＝連鎖組合＋釘選、分組清單）。
- **系統管理 → 🧾 計價單設定：** 表單版面（欄／分組／項目／停用，可拖曳）、公版組合（問題＋帶出項目的規則）、常用內含（常用按鈕與其內含項目）、已停用項目（顯示還被哪裡使用）。
- 檔案：`clinical-pricing-data.js`（預設版面 179 項、組合、常用）、`clinical-pricing.js`、`clinical-pricing-edit.js`、`clinical-pricing.css`。
- 資料：公版 `ward_pr_form`／`ward_pr_combos`／`ward_pr_common`；個人 `ward_pr_u_<名字>`（pins、combos、sel、snap、pts:{病歷號:{rt}}、rec:{日期:{病歷號:{項目id:{q,a,m}}}}，紀錄保留 120 天）。
- 列印（每張 2 天）目前沿用舊版，版面與內容待調整。

### 計價單列印（版面照院方紙本）
- `modules/clinical-pricing-print.js`：A4 直式、3 欄×68 列對齊格線；所有位置／字級集中在 `PR_PRINT_DEF`（mm／pt），可用 `localStorage ward_pr_print`（JSON）覆蓋。
- 版面資料：`cols[].lead`（欄頂空白列）、`group.nohead`（不印標題列）、`group.blank=N`（N 列空白列）。
- 日期只印 MM/DD（左欄表頭兩個數量格），床號印在標題左側；列印前可勾選病人（全選／全不選）。
- 調整用測試頁：`dev/pricing/print-test.html`（調好按「複製參數」貼回 PR_PRINT_DEF）。
