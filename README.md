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
- `modules/clinical-pricing-data.js`：內科病房「治療費用及衛材使用紀錄單」預設版面（179 項，代碼請核對）、公版常用組合、狀態對照（範例）。
- `modules/clinical-pricing.js`：使用畫面。病人頁三個頁籤：計價（分組清單、搜尋、我常用＝連鎖組合＋釘選）／夜班核對（病人狀態、常規「上處置」✓／✗、每日數量）／本日清單（依紙本位置排序，可複製）。每個項目都可標「上處置」；⋯ 可設為常規（每天／每 N 天／指定星期、開始日、截止日）。列印：每張 2 天，週一～四 2 張、週五～日 2 張（週日只用左格）。
- `modules/clinical-pricing-edit.js`：系統管理「🧾 計價單設定」：表單版面（欄／分組／項目／停用，可拖曳）、公版組合（問題＋帶出項目的規則，條件可用「是／不是／有選／≥／＜」）、狀態對照、已停用項目（顯示還被哪裡使用）。個人可在「我常用 → 管理我的組合」自建組合。
- 資料：公版 `ward_pr_form`／`ward_pr_combos`／`ward_pr_stmap`；個人 `ward_pr_u_<名字>`（pins、combos、pts:{床號:{st,rt}}、rec:{日期:{床號:{項目id:{q,a,m}}}}，紀錄保留 120 天）。
