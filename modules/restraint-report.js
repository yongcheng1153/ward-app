/* modules/restraint-report.js — 報表：約束一覽表
   （由單檔版 index.html 原樣拆出，內容未更動；載入順序見 index.html） */
function renderRestraintReport(){
  var ym=getReportMonth();
  var p2=parseMonth(ym);
  var rocYear=p2.y-1911;
  var monthLabel=rocYear+'年'+p2.m+'月';
  var patients2=patients;

  // 收集所有當月有效的約束筆數
  var rows=[];
  patients2.forEach(function(pat){
    if(!pat.rest) return;
    var d=pat.details&&pat.details.rest||{};
    var blocks=d.restBlocks||[];
    var validBlocks=blocks.filter(function(b){return isInReportMonth(b.endTime,ym);});
    if(!validBlocks.length) return;
    validBlocks.forEach(function(b){
      rows.push({pat:pat,block:b});
    });
  });

  // 排序：入院日期
  rows.sort(function(a,b){return (a.pat.admit||'').localeCompare(b.pat.admit||'');});

  // 計算統計
  var totalHours=0;
  var pidCounts={};
  rows.forEach(function(r){
    var h=calcRestHours(r.block.startTime,r.block.endTime,ym);
    totalHours+=h;
    var pid=r.pat.pid||r.pat.id;
    pidCounts[pid]=(pidCounts[pid]||0)+1;
  });

  // 住院人日 - 從 localStorage 取或手動輸入
  var storageKey='ward_rest_report_'+ym;
  var savedData={};try{savedData=JSON.parse(ls(storageKey)||'{}');}catch(e){}
  var admDays=savedData.admDays||0;
  var prevalence=admDays>0?(rows.length/admDays*100).toFixed(2):'—';
  var newCount=rows.filter(function(r){
    if(!r.block.startTime) return false;
    var d=new Date(r.block.startTime);
    return d.getFullYear()===p2.y&&(d.getMonth()+1)===p2.m;
  }).length;
  var incidence=admDays>0?(newCount/admDays*100).toFixed(2):'—';
  // 大於一次約束率：同一位病人當月有超過一筆約束記錄的「人數」比率
  var multiPatientCount=Object.keys(pidCounts).filter(function(pid){return pidCounts[pid]>1;}).length;
  var moreThanOneDayRate=admDays>0?(multiPatientCount/admDays*100).toFixed(2):'—';

  var h='<div style="background:#fff;border:1px solid var(--border);border-radius:var(--radius);padding:16px 20px;margin-bottom:16px;box-shadow:var(--shadow);">';
  h+='<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">';
  h+='<div><div style="font-size:18px;font-weight:800;color:#0e7490;">🔗 病房約束一覽表</div>';
  h+='<div style="font-size:13px;color:var(--text-muted);margin-top:2px;">'+monthLabel+' ／ 共 '+rows.length+' 件</div></div>';
  h+='<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">';
  h+='<label style="display:flex;align-items:center;gap:6px;font-size:13px;font-weight:600;color:'+(getReportCheck().rest?'#16a34a':'#64748b')+';cursor:pointer;user-select:none;white-space:nowrap;margin-right:4px;">'
    +'<input type="checkbox" id="reportCheck_rest" '+(getReportCheck().rest?'checked':'')+' onchange="setReportCheck(\'rest\',this.checked)" style="width:16px;height:16px;">已下載，可清除</label>';
  h+='<label style="font-size:13px;color:var(--text-muted);">單位住院人日：</label>';
  h+='<input type="number" id="restAdmDays" value="'+(admDays||'')+'" min="0" style="width:90px;padding:6px 10px;border:1px solid var(--border);border-radius:6px;font-size:13px;outline:none;" onblur="saveRestAdmDays()" placeholder="填入">';
  h+='<button class="btn btn-primary" onclick="exportRestraintExcel()">📊 匯出 Excel</button>';
  h+='</div></div>';

  // 統計卡片
  h+='<div style="display:flex;gap:12px;margin-top:16px;flex-wrap:wrap;">';
  h+='<div class="stat-card" style="border-top-color:#f59e0b;"><div class="stat-label">盛行率</div><div class="stat-value" style="font-size:18px;color:#f59e0b;">'+(admDays>0?prevalence+'%':'—')+'</div></div>';
  h+='<div class="stat-card" style="border-top-color:#ef4444;"><div class="stat-label">發生率</div><div class="stat-value" style="font-size:18px;color:#ef4444;">'+(admDays>0?incidence+'%':'—')+'</div></div>';
  h+='<div class="stat-card" style="border-top-color:#8b5cf6;"><div class="stat-label">當月大於一次約束率</div><div class="stat-value" style="font-size:18px;color:#8b5cf6;">'+(admDays>0?moreThanOneDayRate+'%':'—')+'</div></div>';
  h+='<div class="stat-card" style="border-top-color:#0891b2;"><div class="stat-label">總約束時數</div><div class="stat-value" style="font-size:18px;color:#0891b2;">'+totalHours+'</div></div>';
  h+='<div class="stat-card" style="border-top-color:#16a34a;"><div class="stat-label">當月新增件數</div><div class="stat-value" style="font-size:18px;color:#16a34a;">'+newCount+'</div></div>';
  h+='</div></div>';

  // 表格
  h+='<div class="table-wrap" style="overflow-x:auto;">';
  h+='<table style="min-width:1200px;font-size:12px;">';
  h+='<thead><tr style="background:#e0f2fe;">';
  h+='<th rowspan="2">編號</th><th rowspan="2">床號</th><th rowspan="2">病歷號</th><th rowspan="2">姓名</th>';
  h+='<th colspan="2">性別</th><th colspan="3">年齡（歲）</th>';
  h+='<th rowspan="2">診斷</th><th rowspan="2">約束方式</th>';
  h+='<th rowspan="2" style="background:#fef08a;">是否當月新增</th>';
  h+='<th rowspan="2">件數</th>';
  h+='<th colspan="4">持續時間（小時）</th>';
  h+='<th rowspan="2">開始日期</th><th rowspan="2">結束日期</th>';
  h+='<th rowspan="2">約束總時數</th><th rowspan="2">約束結束原因</th>';
  h+='<th colspan="3" style="background:#fef08a;">約束開始時間</th>';
  h+='<th colspan="4" style="background:#fef08a;">約束原因</th>';
  h+='<th rowspan="2">呼吸器</th>';
  h+='</tr><tr style="background:#bae6fd;">';
  h+='<th>男</th><th>女</th><th>≤50</th><th>51-64</th><th>≥65</th>';
  h+='<th>≤4</th><th>≤8</th><th>≤24</th><th>&gt;24</th>';
  h+='<th style="background:#fef08a;">白班<br><small>08:00-15:59</small></th>';
  h+='<th style="background:#fef08a;">小夜<br><small>16:00-23:59</small></th>';
  h+='<th style="background:#fef08a;">大夜<br><small>00:00-07:59</small></th>';
  h+='<th style="background:#fef08a;">跌倒<br>危險</th><th style="background:#fef08a;">協助<br>治療</th>';
  h+='<th style="background:#fef08a;">預防<br>拔管</th><th style="background:#fef08a;">行為<br>紊亂</th>';
  h+='</tr></thead><tbody>';

  var totalMale=0,totalFemale=0,totalAge0=0,totalAge1=0,totalAge2=0;
  var totalDur4=0,totalDur8=0,totalDur24=0,totalDurOver=0;
  var totalShiftD=0,totalShiftE=0,totalShiftN=0;
  var totalR1=0,totalR2=0,totalR3=0,totalR4=0;
  var grandHours=0;

  rows.forEach(function(r,idx){
    var pat=r.pat;var b=r.block;
    var age=calcAge(pat.birth);
    var isMale=pat.gender==='男';
    var isFemale=pat.gender==='女';
    var ageGroup=age===''?'':( age<=50?'≤50':(age<=64?'51-64':'≥65'));
    var methodCode=getRestMethodCode(b.methods||[]);
    var isNewThisMonth=false;
    if(b.startTime){var sd=new Date(b.startTime);isNewThisMonth=sd.getFullYear()===p2.y&&(sd.getMonth()+1)===p2.m;}
    var pidCount=pidCounts[pat.pid||pat.id]||1;
    var hours=calcRestHours(b.startTime,b.endTime,ym);
    var durCol=hours<=4?'≤4':(hours<=8?'≤8':(hours<=24?'≤24':'>24'));
    var startDisp=b.startTime?(b.startTime.replace('T',' ').slice(0,16)):'';
    // 顯示一律用真實的開始時間；跨月時數計算邏輯不變（見calcRestHours內部處理）
    var startDisplayStr=startDisp;
    var endDisp=b.endTime?b.endTime.replace('T',' ').slice(0,16):'持續約束中';
    var endReason=getRestEndReason(b,pat);
    var shift=getRestShiftCode(b.startTime);
    var reasonMapped=getRestReasonCols(b.reason);

    if(isMale)totalMale++;if(isFemale)totalFemale++;
    if(ageGroup==='≤50')totalAge0++;else if(ageGroup==='51-64')totalAge1++;else if(ageGroup==='≥65')totalAge2++;
    if(durCol==='≤4')totalDur4++;else if(durCol==='≤8')totalDur8++;else if(durCol==='≤24')totalDur24++;else totalDurOver++;
    if(shift==='白班')totalShiftD++;else if(shift==='小夜')totalShiftE++;else if(shift==='大夜')totalShiftN++;
    if(reasonMapped==='跌倒危險')totalR1++;else if(reasonMapped==='協助治療')totalR2++;else if(reasonMapped==='預防拔管')totalR3++;else if(reasonMapped==='行為紊亂')totalR4++;
    grandHours+=hours;

    var bg=idx%2===0?'#fff':'#f0f9ff';
    h+='<tr style="background:'+bg+'">';
    h+='<td>'+(idx+1)+'</td>';
    h+='<td style="font-weight:700;color:#0e7490;">'+esc(pat.bed)+'</td>';
    h+='<td>'+maskPid(pat.pid)+'</td>';
    h+='<td>'+esc(pat.name)+'</td>';
    h+='<td>'+(isMale?'1':'')+'</td><td>'+(isFemale?'1':'')+'</td>';
    h+='<td>'+(ageGroup==='≤50'?'1':'')+'</td><td>'+(ageGroup==='51-64'?'1':'')+'</td><td>'+(ageGroup==='≥65'?'1':'')+'</td>';
    h+='<td>'+esc(getFormalDx(pat.dx||''))+'</td>';
    h+='<td>'+methodCode+'</td>';
    h+='<td style="background:#fef9c3;">'+(isNewThisMonth?'是':'否')+'</td>';
    h+='<td>'+pidCount+'</td>';
    h+='<td>'+(durCol==='≤4'?'1':'')+'</td><td>'+(durCol==='≤8'?'1':'')+'</td><td>'+(durCol==='≤24'?'1':'')+'</td><td>'+(durCol==='>24'?'1':'')+'</td>';
    h+='<td>'+startDisplayStr+'</td>';
    h+='<td>'+endDisp+'</td>';
    h+='<td style="font-weight:700;">'+hours+'</td>';
    h+='<td>'+endReason+'</td>';
    h+='<td style="background:#fef9c3;">'+(shift==='白班'?'✓':'')+'</td>';
    h+='<td style="background:#fef9c3;">'+(shift==='小夜'?'✓':'')+'</td>';
    h+='<td style="background:#fef9c3;">'+(shift==='大夜'?'✓':'')+'</td>';
    h+='<td style="background:#fef9c3;">'+(reasonMapped==='跌倒危險'?'✓':'')+'</td>';
    h+='<td style="background:#fef9c3;">'+(reasonMapped==='協助治療'?'✓':'')+'</td>';
    h+='<td style="background:#fef9c3;">'+(reasonMapped==='預防拔管'?'✓':'')+'</td>';
    h+='<td style="background:#fef9c3;">'+(reasonMapped==='行為紊亂'?'✓':'')+'</td>';
    h+='<td>無</td>';
    h+='</tr>';
  });

  // 合計列
  h+='<tr style="background:#fef9c3;font-weight:700;">';
  h+='<td colspan="4">總　計</td>';
  h+='<td>'+totalMale+'</td><td>'+totalFemale+'</td>';
  h+='<td>'+totalAge0+'</td><td>'+totalAge1+'</td><td>'+totalAge2+'</td>';
  h+='<td>新增件數</td><td>'+newCount+'</td>';
  h+='<td>總件數</td><td>'+rows.length+'</td>';
  h+='<td>'+totalDur4+'</td><td>'+totalDur8+'</td><td>'+totalDur24+'</td><td>'+totalDurOver+'</td>';
  h+='<td colspan="2">總約束時數：</td>';
  h+='<td>'+Math.round(grandHours)+'</td><td></td>';
  h+='<td>'+totalShiftD+'</td><td>'+totalShiftE+'</td><td>'+totalShiftN+'</td>';
  h+='<td>'+totalR1+'</td><td>'+totalR2+'</td><td>'+totalR3+'</td><td>'+totalR4+'</td>';
  h+='<td>無</td></tr>';
  h+='</tbody></table></div>';

  // 說明欄
  h+='<div style="background:#fff;border:1px solid var(--border);border-radius:var(--radius);padding:14px 18px;margin-top:14px;font-size:12px;line-height:2;">';
  h+='<div style="font-weight:700;margin-bottom:6px;color:#0e7490;">說明</div>';
  h+='1. 約束方式：1. 騎約　2. 手腕約　3. 四肢約　4. 手套約（固定綁於床欄）　5. 磁扣式約束<br>';
  h+='2. 件數：（1）一個病人會有一次或一次以上之件數<br>';
  h+='　　　　（2）若有一次以上之件數就會有相同件數的開始/結束時間、持續時間、原因等<br>';
  h+='3. 約束結束原因之「其他」項次，若非預防拔管、行為紊亂，請加以說明。<br>';
  h+='4. 開始日期：（格式）年/月/日　時　分<br>';
  h+='5. 約束結束原因：1. 解除約束　2. 出院　3. 轉床<br>';
  h+='6. 盛行率計算公式：單位當月出總件數/單位當月住院人日。<br>';
  h+='7. 發生率計算公式：單位當月新增約束件數/單位當月住院人日。<br>';
  h+='8. 是否為當月新增：請以「是」或「否」表示，以區別新案與舊案。<br>';
  h+='9. 單位當月住院人日請統請統一於每月2號把上月全月之統計報表。';
  h+='</div>';

  document.getElementById('stats-content').innerHTML=h;
}

function saveRestAdmDays(){
  var ym=getReportMonth();
  var storageKey='ward_rest_report_'+ym;
  var val=parseInt(document.getElementById('restAdmDays').value)||0;
  var saved={};try{saved=JSON.parse(ls(storageKey)||'{}');}catch(e){}
  saved.admDays=val;
  lsSet(storageKey,JSON.stringify(saved));
  renderRestraintReport();
}

