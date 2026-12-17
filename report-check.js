/* modules/report-check.js — 報表下載確認勾選與燈號、月結
   （由單檔版 index.html 原樣拆出，內容未更動；載入順序見 index.html） */
/* ── 報表下載確認勾選（壓瘡統計表/約束一覽表/非今辦明出表） ── */
const KEY_REPORT_CHECK='ward_report_checked';
function getReportCheck(){try{var s=ls(KEY_REPORT_CHECK);return s?JSON.parse(s):{};}catch(e){return{};}}
function setReportCheck(key,val){
  var obj=getReportCheck();
  obj[key]=val;
  lsSet(KEY_REPORT_CHECK,JSON.stringify(obj));
  renderReportCheckLights();
  renderReportStatusLabels();
}
function renderReportStatusLabels(){
  var c=getReportCheck();
  ['wound','rest','nodc'].forEach(function(k){
    var el=document.getElementById('rptStatus_'+k);if(!el)return;
    var on=!!c[k];
    el.textContent=on?'✓ 已完成':'未完成';
    el.style.color=on?'#16a34a':'#9ca3af';
  });
}
function renderReportCheckLights(){
  var el=document.getElementById('reportCheckLights');
  if(!el)return;
  var c=getReportCheck();
  var items=[{k:'wound',l:'壓瘡統計表'},{k:'rest',l:'約束一覽表'},{k:'nodc',l:'非今辦明出表'}];
  el.innerHTML=items.map(function(it){
    var on=!!c[it.k];
    return '<div style="display:flex;align-items:center;gap:8px;font-size:13px;margin-bottom:6px;">'
      +'<span style="display:inline-block;width:11px;height:11px;border-radius:50%;background:'+(on?'#22c55e':'#ef4444')+';flex-shrink:0;box-shadow:0 0 4px '+(on?'#22c55e':'#ef4444')+';"></span>'
      +'<span style="color:'+(on?'#166534':'#991b1b')+';">'+it.l+(on?'：負責人已確認可清除':'：尚未確認，還不能清除')+'</span>'
      +'</div>';
  }).join('');
}

function downloadJSON(obj,filename){
  try{
    var blob=new Blob([JSON.stringify(obj,null,2)],{type:'application/json'});
    var url=URL.createObjectURL(blob);
    var a=document.createElement('a');
    a.href=url;a.download=filename;
    document.body.appendChild(a);a.click();
    document.body.removeChild(a);
    setTimeout(function(){URL.revokeObjectURL(url);},1000);
  }catch(e){console.error('備份下載失敗',e);}
}
function clearDischarged(){
  var discharged=patients.filter(function(p){return p.discharge;});
  var n=discharged.length;
  if(!n){showConfirm('目前沒有已出院病人。',function(){});return;}
  showConfirm('確定要清除 '+n+' 位已出院病人？此操作無法還原，請先匯出 PDF。',function(ok){
    if(!ok)return;
    // 0. 清除前自動備份完整資料（JSON），避免清錯了求助無門
    var ym0=ls(KEY_MONTH)||'';
    var backupData={
      timestamp:new Date().toLocaleString('zh-TW'),
      month:ym0,
      patients:JSON.parse(JSON.stringify(patients)),
      nurseListData:getNurseListData(),
      nodcData:getNodcData(),
      restReport:(function(){try{return JSON.parse(ls('ward_rest_report_'+ym0)||'{}');}catch(e){return{};}})()
    };
    downloadJSON(backupData,'A1病房A組備份_'+(ym0||'未設定月份')+'_'+Date.now()+'.json');
    // 1. 移除A組已出院病人
    patients=patients.filter(function(p){return !p.discharge;});
    // 2. 剩下有壓瘡的人，移除已結案的woundBlocks，剩下的案別改為舊案
    patients.forEach(function(p){
      if(!p.wound||!p.details||!p.details.wound)return;
      var d=p.details.wound;
      if(d.woundBlocks&&d.woundBlocks.length){
        // 移除有結束日期的block
        d.woundBlocks=d.woundBlocks.filter(function(b){return !b.endDate||!b.endDate.trim();});
        // 剩下的案別改為舊案
        d.woundBlocks.forEach(function(b){b.caseType='舊案（續上個月）';b.newSource='';b.newDate='';});
        // 若全部被移除，取消壓瘡勾選
        if(!d.woundBlocks.length)p.wound=false;
      } else if(d.caseType){
        // 舊格式相容
        d.caseType='舊案（續上個月）';d.newSource='';d.newDate='';
      }
    });
    savePatients();
    // 3. 移除看護一覽表有結束日期的記錄
    nurseListData=getNurseListData().filter(function(r){return !(r.endDate&&r.endDate.trim());});
    saveNurseListData();
    // 4. 清除非今辦明出表資料
    lsRemove(KEY_NODC_DATA);
    // 5. 清除約束一覽表的住院人日數
    var ym=ls(KEY_MONTH)||'';
    if(ym)lsRemove('ward_rest_report_'+ym);
    // 6. 重設報表下載確認勾選（壓瘡統計表/約束一覽表/非今辦明出表），燈號轉回紅燈
    lsSet(KEY_REPORT_CHECK,'{}');
    renderReportCheckLights();
    updateDischargedCount();
    renderA();renderAStats();
    showConfirm('已清除 '+n+' 位已出院病人，並完成月結處理。（已自動下載備份檔）',function(){});
  },'我已匯出 PDF');
}

