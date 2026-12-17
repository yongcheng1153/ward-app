/* core/storage.js — 儲存層：ls / lsSet / lsRemove（寫入 localStorage 並同步 Firebase）
   （由單檔版 index.html 原樣拆出，內容未更動；載入順序見 index.html） */
/* ── STORAGE ── */
function getAdminPass(){return ls(KEY_ADMIN_PASS)||'ward@A1admin';}
function ls(k){
  // 備份檢視模式：優先讀記憶體暫存（備份內容＋暫時修改），不碰真正的 localStorage
  if(typeof _backupModeActive!=='undefined'&&_backupModeActive&&typeof _backupMem!=='undefined'&&_backupMem&&Object.prototype.hasOwnProperty.call(_backupMem,k))return _backupMem[k];
  return localStorage.getItem(k);
}
function lsSet(k,v){
  if(typeof _backupModeActive!=='undefined'&&_backupModeActive){
    // 備份檢視模式：只寫記憶體暫存，不寫 localStorage、不同步 Firebase，離開檢視即消失
    if(typeof _backupMem!=='undefined'&&_backupMem)_backupMem[k]=String(v);
    return;
  }
  localStorage.setItem(k,v);if(window._fbSet)window._fbSet(k,v);
}
function lsRemove(k){
  if(typeof _backupModeActive!=='undefined'&&_backupModeActive){
    if(typeof _backupMem!=='undefined'&&_backupMem)_backupMem[k]=null;
    return;
  }
  localStorage.removeItem(k);if(window._fbRemove)window._fbRemove(k);
}

// Firebase 同步後自動重新渲染
window._fbOnSync = function(){
  try{
    if(typeof patients!=='undefined') patients=getPatients();
    if(typeof renderA==='function') renderA();
    if(typeof renderAStats==='function') renderAStats();
    if(typeof renderReportCheckLights==='function') renderReportCheckLights();
    // B組目前分頁也同步更新
    if(typeof renderBTab==='function') renderBTab();
    else {
      var activeBTab=document.querySelector('.b-tab-btn.active');
      if(activeBTab){var tab=activeBTab.id.replace('btab-','');if(typeof showBTab==='function')showBTab(tab);}
    }
  }catch(e){}
};

// 頁面載入：等 Firebase 同步完成後再 init
function initApp(){
  if(typeof doInit==='function') doInit();
}
document.addEventListener('firebase-ready', initApp);
// 備援：如果 Firebase 3 秒內沒回應，直接用本機資料啟動
setTimeout(function(){if(!window._fbReady)initApp();},3000);
function getNurseList(){try{const s=ls(KEY_NURSE_LIST);return s?JSON.parse(s):DEFAULT_NURSES;}catch(e){return DEFAULT_NURSES;}}
function getDxList(){try{const s=ls(KEY_DX_LIST);return s?JSON.parse(s):DEFAULT_DX;}catch(e){return DEFAULT_DX;}}
function sortPatients(){
  patients.sort((a,b)=>{
    if(!!a.discharge!==!!b.discharge)return a.discharge?1:-1;
    return a.bed.localeCompare(b.bed,undefined,{numeric:true,sensitivity:'base'});
  });
}
function savePatients(){sortPatients();lsSet(KEY_PATIENTS,JSON.stringify(patients));}

