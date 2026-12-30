/* modules/stats-home.js — 報表形成專區：入口切換與月份工具
   （由單檔版 index.html 原樣拆出，內容未更動；載入順序見 index.html） */
function showStatsDetail(tab){
  renderReportStatusLabels();
  currentStatsTab=tab;
  document.getElementById('stats-home').style.display='none';
  document.getElementById('stats-detail').style.display='block';
  var titles={restraint:'🔗 約束一覽表',wound:'🩹 壓瘡統計表',nodc:'📋 非今辦明出表',audit:'📋 今辦明出查核表',sat:'📈 成大滿意度調查'};
  document.getElementById('stats-detail-title').textContent=titles[tab]||'';
  if(tab==='restraint') renderRestraintReport();
  else if(tab==='nodc') renderNodcReport();
  else if(tab==='wound') renderWoundReport();
  else if(tab==='audit') renderAuditReport();
  else if(tab==='sat') renderSatReport();
  else document.getElementById('stats-content').innerHTML='<div style="padding:40px;text-align:center;color:var(--text-muted);"><div style="font-size:40px;margin-bottom:12px;">🚧</div><div style="font-size:16px;font-weight:700;">待建立</div></div>';
}
function backToStatsHome(){
  if(typeof satFlush==='function')satFlush();
  renderReportStatusLabels();
  document.getElementById('stats-home').style.display='block';
  document.getElementById('stats-detail').style.display='none';
  document.getElementById('stats-content').innerHTML='';
}
function showStatsTab(tab){showStatsDetail(tab);}

/* ── 約束月份判斷工具 ── */
function getReportMonth(){
  var m=ls(KEY_MONTH)||'';
  if(!m){var now=new Date();m=(now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0'));}
  return m; // e.g. "2026-06"
}
function parseMonth(ym){ var p=ym.split('-');return {y:parseInt(p[0]),m:parseInt(p[1])}; }
function isInReportMonth(endTime, ym){
  // 列入條件: 結束時間在當月 OR 無結束時間（持續約束中）
  if(!endTime||endTime.trim()==='') return true; // 持續中
  var p=parseMonth(ym);
  var d=new Date(endTime);
  return d.getFullYear()===p.y && (d.getMonth()+1)===p.m;
}
function calcRestHours(startTime, endTime, ym){
  var p=parseMonth(ym);
  var monthStart=new Date(p.y,p.m-1,1,8,0,0);
  var nextMonthStart=new Date(p.y,p.m,1,8,0,0);
  var s=startTime?new Date(startTime):null;
  var e=endTime&&endTime.trim()?new Date(endTime):null;
  if(!s||isNaN(s.getTime())) return 0;
  // 調整開始時間：若在本月前，改為當月01日08:00
  if(s<monthStart) s=new Date(monthStart);
  // 結束時間：無填→下月01日08:00
  if(!e||isNaN(e.getTime())) e=new Date(nextMonthStart);
  var diff=(e-s)/(1000*3600);
  return diff>0?Math.round(diff*100)/100:0;
}
function maskPid(pid){
  if(!pid) return '';
  var s=String(pid);
  if(s.length<=4) return s;
  // 7碼: 1234567 → 12***67 (第3,4,5碼)
  return s.slice(0,2)+'***'+s.slice(5);
}
function getRestMethodCode(methods){
  if(!methods||!methods.length) return '';
  var hasFoot=methods.some(function(m){return m.includes('腳');});
  var hasHand=methods.some(function(m){return m==='L手'||m==='R手'||m==='手';});
  if(methods.includes('胸約')) return '1';
  if(methods.includes('磁扣')) return '5';
  // 手套+手 → 4
  if(methods.includes('手套')&&hasHand) return '4';
  // 四肢 或 手+腳 → 3
  if(methods.includes('四肢')||( hasHand&&hasFoot)) return '3';
  // 只有手 → 2
  if(hasHand) return '2';
  if(methods.includes('手套')) return ''; // 單純手套不填
  return '';
}
function getRestReasonCols(reason){
  // 跌倒危險、協助治療、預防拔管、行為紊亂
  var map={'防跌倒':'跌倒危險','防拔管':'預防拔管','協助治療':'協助治療','防自傷':'行為紊亂'};
  return map[reason]||'';
}
function getRestShiftCode(startTime){
  if(!startTime) return '';
  var d=new Date(startTime);if(isNaN(d.getTime())) return '';
  var h=d.getHours();
  if(h>=0&&h<8) return '大夜';
  if(h>=8&&h<16) return '白班';
  return '小夜';
}
function getRestEndReason(block, patient){
  if(!block.endTime||block.endTime.trim()==='') return ''; // 持續中→空白
  var endDate=block.endTime.split('T')[0];
  var disDate=patient.discharge?patient.discharge.split('T')[0]:'';
  if(!disDate||endDate!==disDate) return '1'; // 解除約束
  // 結束時間 = 出院日期 → 判斷轉床
  if(patient.isTransfer) return '3'; // 轉床
  return '2'; // 出院
}

