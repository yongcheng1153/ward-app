/* modules/backup.js — 還原區：備份檢視模式
   （由單檔版 index.html 原樣拆出，內容未更動；載入順序見 index.html） */
/* ── 還原區：備份檢視模式（唯讀，不影響現行資料）── */
var _loadedBackup=null;
var _backupModeActive=false;
var _backupMem=null; // 備份檢視中的記憶體暫存（key→字串；null 代表已刪除）
var _liveBackupState=null;
function handleBackupFileSelect(ev){
  var file=ev.target.files&&ev.target.files[0];
  if(!file)return;
  var reader=new FileReader();
  reader.onload=function(e){
    try{
      var obj=JSON.parse(e.target.result);
      if(!obj||!Array.isArray(obj.patients)){
        showAlert('⚠️ 這不是有效的備份檔案');
        return;
      }
      _loadedBackup=obj;
      renderBackupInfoBox();
    }catch(err){
      showAlert('⚠️ 檔案讀取失敗，請確認是不是正確的備份 JSON 檔');
    }
  };
  reader.readAsText(file);
}
function renderBackupInfoBox(){
  var el=document.getElementById('backupInfoBox');
  if(!el)return;
  if(!_loadedBackup){el.innerHTML='';return;}
  var b=_loadedBackup;
  el.innerHTML='<div style="background:#f0fdf4;border:1px solid #86efac;border-radius:8px;padding:12px 14px;margin-top:6px;">'
    +'<div style="font-size:13px;margin-bottom:4px;"><strong>備份時間：</strong>'+(b.timestamp||'—')+'</div>'
    +'<div style="font-size:13px;margin-bottom:4px;"><strong>備份月份：</strong>'+(b.month?b.month.replace('-','年')+'月':'—')+'</div>'
    +'<div style="font-size:13px;margin-bottom:10px;"><strong>病人筆數：</strong>'+b.patients.length+' 位</div>'
    +'<button class="btn btn-primary" onclick="enterBackupView()">📂 開啟備份檢視</button>'
    +'</div>';
}
function enterBackupView(){
  if(!_loadedBackup)return;
  var b=_loadedBackup;
  // 保存目前即時資料（記憶體變數 + 原始localStorage內容），供離開時還原
  var ym=b.month||(ls(KEY_MONTH)||'');
  var restKey='ward_rest_report_'+ym;
  _liveBackupState={
    patients:patients,
    nurseListData:nurseListData,
    monthRaw:ls(KEY_MONTH),
    nodcRaw:ls(KEY_NODC_DATA),
    restRaw:ls(restKey),
    restKey:restKey
  };
  // 換成備份資料：全部放在記憶體暫存，完全不寫入 localStorage、不同步 Firebase
  patients=JSON.parse(JSON.stringify(b.patients));
  nurseListData=JSON.parse(JSON.stringify(b.nurseListData||[]));
  _backupMem={};
  _backupMem[KEY_PATIENTS]=JSON.stringify(patients);
  _backupMem[KEY_NURSE_LIST_DATA]=JSON.stringify(nurseListData);
  if(b.month)_backupMem[KEY_MONTH]=b.month;
  _backupMem[KEY_NODC_DATA]=JSON.stringify(b.nodcData||{});
  _backupMem[restKey]=JSON.stringify(b.restReport||{});
  _backupModeActive=true;
  var banner=document.getElementById('backupModeBanner');
  if(banner){banner.style.display='flex';document.body.style.paddingTop='38px';}
  document.getElementById('backupModeBannerText').textContent='📂 目前正在檢視備份資料（'+(b.timestamp||'')+'），可暫時修改，離開後不會保留，也不會影響現在使用中的資料';
  updateMonthDisplay();
  showModule('stats'); // 直接帶去報表形成專區，方便重新調閱/匯出
  showAlert('✅ 已進入備份檢視模式。可以暫時修改內容（例如重新匯出報表前微調），但修改只存在畫面中，離開備份檢視後即消失。');
}
function exitBackupView(){
  if(!_backupModeActive||!_liveBackupState)return;
  // 丟棄記憶體暫存，從真正的資料重新載入
  _backupModeActive=false;
  _backupMem=null;
  try{patients=JSON.parse(ls(KEY_PATIENTS)||'[]');}catch(e){patients=_liveBackupState.patients;}
  nurseListData=getNurseListData();
  _liveBackupState=null;
  var banner=document.getElementById('backupModeBanner');
  if(banner){banner.style.display='none';document.body.style.paddingTop='';}
  updateMonthDisplay();
  showHome();
}
function updateBLogCount(){
  var el=document.getElementById('bLogCount');
  if(!el)return;
  var days=Object.keys(getBLog()).length;
  var m=ls(KEY_MONTH)||'';
  var maxDay=m?new Date(parseInt(m.split('-')[0]),parseInt(m.split('-')[1]),0).getDate():31;
  el.textContent=days>0?'預計刪除 '+days+'/'+maxDay+' 日資料':'目前無報表資料';
}
function updateDischargedCount(){
  var n=patients.filter(function(p){return p.discharge;}).length;
  var el=document.getElementById('dischargedCount');
  if(el)el.textContent='目前有 '+n+' 位已出院病人';
}
function resetWoundCaseType(){
  var woundPts=patients.filter(function(p){return p.wound&&p.details&&p.details.wound;});
  if(!woundPts.length){showConfirm('目前沒有壓瘡病人。',function(){});return;}
  showConfirm('確定要將 '+woundPts.length+' 位壓瘡病人的案別全部改為「舊案（續上個月）」？',function(ok){
    if(!ok)return;
    woundPts.forEach(function(p){
      var d=p.details.wound;
      if(d.woundBlocks&&d.woundBlocks.length){
        d.woundBlocks.forEach(function(b){b.caseType='舊案（續上個月）';b.newSource='';b.newDate='';});
      } else {
        d.caseType='舊案（續上個月）';d.newSource='';d.newDate='';
      }
    });
    savePatients();
    showConfirm('已完成！共更新 '+woundPts.length+' 位病人的壓瘡案別。',function(){});
  });
}
