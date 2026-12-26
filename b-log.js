/* modules/b-log.js — B組：報表紀錄編輯與匯出
   （由單檔版 index.html 原樣拆出，內容未更動；載入順序見 index.html） */
/* ── B LOG EDIT ── */
var bLogEditMode={tube:false,ncku:false,caregiver:false,dept:false,nursing:false};
function toggleBLogEdit(type){
  bLogEditMode[type]=!bLogEditMode[type];
  renderBLog(type);
}


function renderNursing(){
  bLog=getBLog();
  var m=ls(KEY_MONTH)||'';
  var mParts=m.split('-');
  var year=mParts[0]?parseInt(mParts[0]):new Date().getFullYear();
  var month=mParts[1]?parseInt(mParts[1]):new Date().getMonth()+1;
  var maxDay=m?new Date(year,month,0).getDate():31;
  var title='A1病房'+(m?m.replace('-','年')+'月':'本月')+'護理人員出勤護理時數表';
  var titleEl=document.getElementById('nursingTitle');
  if(titleEl)titleEl.textContent=title;

  var KEY_NRS='ward_nursing_data';
  var nData;
  try{nData=JSON.parse(ls(KEY_NRS)||'{}');}catch(e){nData={};}

  var DAYS_PER_GROUP=4;
  var shifts=['N','D','E'];
  var DEFAULT_NURSES={N:'2',D:'4.5',E:'2.5'};

  /* Colors */
  var C_BORDER='#16a34a';
  var C_HEADER='#fde68a';
  var C_SHIFT ='#e0f2fe';
  var C_INPUT ='#f0fdf4';
  var C_INNER ='#d1fae5';

  var thDate='border:1px solid '+C_BORDER+';padding:4px 6px;font-size:11px;font-weight:700;text-align:center;background:'+C_HEADER+';white-space:nowrap;';
  var thSub ='border:1px solid '+C_INNER+';padding:3px 4px;font-size:10px;font-weight:700;text-align:center;background:'+C_HEADER+';white-space:nowrap;';
  var tdSh  ='border:1px solid '+C_INNER+';padding:4px 5px;font-size:11px;font-weight:700;text-align:center;background:'+C_SHIFT+';';
  var tdD   ='border:1px solid '+C_INNER+';padding:2px 3px;text-align:center;font-size:11px;background:'+C_INPUT+';';
  var inSt  ='width:42px;padding:2px 3px;border:1px solid #86efac;border-radius:3px;font-size:11px;text-align:center;background:#fff;';

  function getVal(day,shift,field){
    var nd=nData[day]&&nData[day][shift]?nData[day][shift]:{};
    if(nd[field]!==undefined&&nd[field]!=='')return nd[field];
    if(field==='nurses')return DEFAULT_NURSES[shift]||'';
    return '';
  }

  function makeInput(day,shift,field){
    var v=getVal(day,shift,field);
    return '<input type="number" min="0" step="0.5" value="'+v+'" style="'+inSt+'" '
      +'data-nday="'+day+'" data-nshift="'+shift+'" data-nfield="'+field+'" onchange="saveNursingCell(this)">';
  }

  var out='<div style="overflow-x:auto;">';

  for(var g=0;g<Math.ceil(maxDay/DAYS_PER_GROUP);g++){
    var gStart=g*DAYS_PER_GROUP+1;
    var gEnd=Math.min(gStart+DAYS_PER_GROUP-1,maxDay);
    var COLS=4; // 病人,護理師,入院,出院

    out+='<table style="border-collapse:collapse;font-size:11px;margin-bottom:8px;white-space:nowrap;width:100%;">';

    // Row 1: date headers
    out+='<thead><tr>';
    out+='<th style="'+thDate+'border-right:2px solid '+C_BORDER+';width:28px;"></th>';
    for(var d=gStart;d<=gEnd;d++){
      out+='<th colspan="'+COLS+'" style="'+thDate+'border-right:2px solid '+C_BORDER+';min-width:180px;">'+d+'日</th>';
    }
    out+='</tr>';

    // Row 2: sub-headers
    out+='<tr>';
    out+='<th style="'+thDate+'border-right:2px solid '+C_BORDER+';font-size:10px;">班</th>';
    for(var d=gStart;d<=gEnd;d++){
      ['病人數','護理師','入院','出院'].forEach(function(lbl,li){
        var br=li===3?'border-right:2px solid '+C_BORDER+';':'';
        out+='<th style="'+thSub+br+'">'+lbl+'</th>';
      });
    }
    out+='</tr></thead><tbody>';

    // Shift rows N D E
    shifts.forEach(function(sh){
      out+='<tr>';
      out+='<td style="'+tdSh+'border-right:2px solid '+C_BORDER+';">'+sh+'</td>';
      for(var d=gStart;d<=gEnd;d++){
        var ds=String(d);
        ['pts','nurses','adm','dis'].forEach(function(f,fi){
          var br=fi===3?'border-right:2px solid '+C_BORDER+';':'';
          out+='<td style="'+tdD+br+'">'+makeInput(ds,sh,f)+'</td>';
        });
      }
      out+='</tr>';
    });

    out+='</tbody></table>';
  }
  out+='</div>';

  // ── Monthly calculations ──
  var dayPts=0,evePts=0,nightPts=0,nurseSum=0;
  for(var dd=1;dd<=maxDay;dd++){
    var ds3=String(dd);
    ['N','D','E'].forEach(function(sh){
      var pts=parseFloat(getVal(ds3,sh,'pts'))||0;
      var ns =parseFloat(getVal(ds3,sh,'nurses'))||0;
      if(sh==='D')dayPts+=pts;
      if(sh==='E')evePts+=pts;
      if(sh==='N')nightPts+=pts;
      nurseSum+=ns;
    });
  }
  var total3=dayPts+evePts+nightPts;
  var totalBeds=getTotalBeds();

  // 占床率 = (三班總數/3) / (總床數*天數)
  var avgPts=total3/3;
  var occRate=(totalBeds*maxDay)>0?avgPts/(totalBeds*maxDay):0;
  var occPct=Math.round(occRate*10000)/100; // %

  // 護理時數 = [8*(護理師總和/3)] / (總床數*占床率)
  var avgNurse=nurseSum/3;
  var nhours=(totalBeds*occRate)>0?(8*avgNurse)/(totalBeds*occRate):0;
  nhours=Math.round(nhours*100000)/100000;

  // 護病比 = (總床數*占床率*3) / (護理師總和/3)
  var ratio=avgNurse>0?(totalBeds*occRate*3)/avgNurse:0;
  ratio=Math.round(ratio*100000)/100000;

  // ── Render summary ──
  var areaEl=document.getElementById('nursingTableArea');
  if(areaEl)areaEl.innerHTML=out;

  var summEl=document.getElementById('nursingSummary');
  if(summEl){
    summEl.style.display='block';
    var sumTh='border:1px solid #d1d5db;padding:6px 10px;font-size:12px;font-weight:700;background:#fef9c3;text-align:left;';
    var sumFm='border:1px solid #d1d5db;padding:5px 10px;font-size:11px;color:#64748b;background:#f8fafc;';
    var sumVal='border:1px solid #d1d5db;padding:6px 10px;font-size:13px;font-weight:800;color:#dc2626;text-align:right;min-width:120px;';
    var sumTbl='<table style="border-collapse:collapse;width:100%;"><tbody>';

    var rows=[
      {l:'本月白班病人總數',v:dayPts,f:'（D班病人數加總）'},
      {l:'本月小夜病人總數',v:evePts,f:'（E班病人數加總）'},
      {l:'本月大夜病人總數',v:nightPts,f:'（N班病人數加總）'},
      {l:'本月三班病人總數',v:total3,f:'（各班病人數總和）'},
      {l:'當月天數',v:maxDay+'天',f:'（'+m+'）'},
      {l:'占床率',v:occPct+'%',f:'每月佔床率＝（本月三班病人總數÷3）÷（總床數×當月天數）×100 (%)'},
      {l:'護理時數',v:nhours,f:'護理時數＝〔8×（護理師總和÷3）〕÷（總床數×占床率）'},
      {l:'護病比',v:ratio,f:'護病比＝（總床數×占床率×3）÷（護理師總和÷3）'},
    ];

    rows.forEach(function(r){
      sumTbl+='<tr>'
        +'<td style="'+sumTh+'">'+r.l+'</td>'
        +'<td style="'+sumVal+'">'+r.v+'</td>'
        +'<td style="'+sumFm+'">'+r.f+'</td>'
        +'</tr>';
    });

    // 備註
    var noteVal='';
    try{noteVal=JSON.parse(ls('ward_nursing_data')||'{}').note||'';}catch(e){}
    sumTbl+='<tr><td style="'+sumTh+'">備註</td>'
      +'<td colspan="2" style="border:1px solid #d1d5db;padding:5px 10px;">'
      +'<input id="ns_note_input" type="text" value="'+noteVal+'" placeholder="備註..." '
      +'style="width:100%;padding:4px 8px;border:1px solid var(--border);border-radius:4px;font-size:12px;outline:none;" '
      +'onchange="(function(){var nd=JSON.parse(localStorage.getItem(\'ward_nursing_data\')||\'{}\')||{};nd.note=this.value;localStorage.setItem(\'ward_nursing_data\',JSON.stringify(nd));}).call(this)">'
      +'</td></tr>';

    sumTbl+='</tbody></table>';
    summEl.innerHTML='<div style="font-size:14px;font-weight:700;margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid var(--border);">月統計</div>'+sumTbl;
  }
}

function saveNursingCell(el){
  var day=el.getAttribute('data-nday');
  var shift=el.getAttribute('data-nshift');
  var field=el.getAttribute('data-nfield');
  var val=el.value;
  var k='ward_nursing_data';
  try{
    var nd=JSON.parse(localStorage.getItem(k)||'{}');
    if(!nd[day])nd[day]={};
    if(!nd[day][shift])nd[day][shift]={};
    nd[day][shift][field]=val;
    lsSet(k,JSON.stringify(nd));
  }catch(e){}
}

function saveBLogNote(type,day,val){
  bLog=getBLog();
  if(!bLog[day])bLog[day]={};
  if(!bLog[day].deptNote)bLog[day].deptNote={};
  bLog[day].deptNote[day]=val;
  saveBLog();
}
function saveBLogCell(type,day,field,val){
  bLog=getBLog();
  if(!bLog[day])return;
  var parsed=parseFloat(val);
  if(isNaN(parsed))parsed=0;
  if(type==='tube'){
    if(!bLog[day].tube)bLog[day].tube={};
    bLog[day].tube[field]=parsed;
    var total=0;
    Object.keys(bLog[day].tube).forEach(function(k){total+=bLog[day].tube[k];});
    bLog[day].totalTubes=total;
  } else if(type==='ncku'){
    if(!bLog[day].ncku)bLog[day].ncku={};
    bLog[day].ncku[field]=parsed;
    if(field==='single'||field==='double'||field==='nhi'){
      bLog[day].ncku.total=(bLog[day].ncku.single||0)+(bLog[day].ncku.double||0)+(bLog[day].ncku.nhi||0);
    }
  } else if(type==='caregiver'){
    if(!bLog[day].caregiver)bLog[day].caregiver={};
    bLog[day].caregiver[field]=parsed;
    if(field==='local'||field==='foreign'){
      bLog[day].caregiver.total=(bLog[day].caregiver.local||0)+(bLog[day].caregiver.foreign||0);
    }
  } else if(type==='dept'){
    if(!bLog[day].dept)bLog[day].dept={};
    bLog[day].dept[field]=parsed;
  } else if(type==='nursing'){
    if(!bLog[day].nursing)bLog[day].nursing={};
    bLog[day].nursing[field]=parsed;
  }
  saveBLog();
}

function doPrint(content,filename){
  // Try Blob download (works in sandboxed environments)
  try{
    var blob=new Blob([content],{type:'text/html;charset=utf-8'});
    var url=URL.createObjectURL(blob);
    var a=document.createElement('a');
    a.href=url;
    a.download=filename||'A1病房月結.html';
    document.body.appendChild(a);
    a.click();
    setTimeout(function(){URL.revokeObjectURL(url);document.body.removeChild(a);},1000);
    return;
  }catch(e1){}
  // Fallback: try iframe print
  try{
    var f=document.getElementById('printFrame')||document.createElement('iframe');
    if(!f.id){f.id='printFrame';f.style.cssText='display:none;width:0;height:0;border:none;';document.body.appendChild(f);}
    var d=f.contentDocument||f.contentWindow.document;
    d.open();d.write(content);d.close();
    setTimeout(function(){f.contentWindow.focus();f.contentWindow.print();},800);
  }catch(e2){alert('匯出失敗，請嘗試在瀏覽器直接開啟HTML檔後使用。');}
}

// 直接觸發系統列印對話框，使用者於對話框中選「另存為PDF」即可，不需先下載HTML
function doPrintDirect(content){
  try{
    var w=window.open('','_blank');
    if(!w){
      alert('瀏覽器封鎖了彈出視窗，請允許彈出視窗後再試一次，或改用「下載HTML」方式。');
      return;
    }
    w.document.open();
    w.document.write(content);
    w.document.close();
    var printed=false;
    function triggerPrint(){
      if(printed)return;
      printed=true;
      w.focus();
      w.print();
    }
    w.onload=function(){ setTimeout(triggerPrint,300); };
    // Fallback only if onload never fires within 1.5s
    setTimeout(function(){ if(!printed){try{triggerPrint();}catch(e){}} },1500);
  }catch(e){
    alert('列印失敗，請改用「下載HTML」方式匯出。');
  }
}

function esc(s){return(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}

function exportPDF_A(){
  var m=ls(KEY_MONTH)||'';var label=m?m.replace('-','年')+'月':'本月';var mP=m.split('-');
  var css="\n  @page { margin: 7mm 5mm; }\n  * { box-sizing: border-box; }\n  body {\n    font-family: 'Microsoft JhengHei', 'PingFang TC', 'Noto Sans TC', sans-serif;\n    font-size: 14px; color: #1e293b; background: #fff;\n    -webkit-print-color-adjust: exact; color-adjust: exact; print-color-adjust: exact;\n  }\n  * { -webkit-print-color-adjust: exact; color-adjust: exact; print-color-adjust: exact; }\n\n  /* ── 標題區 ── */\n  .doc-header {\n    text-align: center; margin-bottom: 10px;\n    padding-bottom: 8px; border-bottom: 2px solid #0e7490;\n  }\n  .doc-title {\n    font-size: 15px; font-weight: 800; color: #0e7490; letter-spacing: 1px;\n  }\n  .doc-meta {\n    font-size: 8px; color: #64748b; margin-top: 3px;\n  }\n\n  /* ── 表格 ── */\n  table {\n    width: 100%; border-collapse: collapse; font-size: 14px;\n    margin-bottom: 6px; page-break-inside: auto;\n  }\n  thead tr th {\n    background: #0e7490; color: #fff;\n    padding: 1px; text-align: center;\n    font-weight: 700; border: 1px solid #0891b2;\n    white-space: nowrap; letter-spacing: 0.3px;\n  }\n  tbody tr td {\n    padding: 1px; border: 1px solid #cbd5e1;\n    text-align: center; vertical-align: middle;\n  }\n  tbody tr:nth-child(even) td { background: #f0fdfa; }\n  tbody tr:nth-child(odd)  td { background: #fff; }\n\n  /* 已出院 */\n  tbody tr.dis td {\n    background: #f1f5f9 !important;\n    color: #28303b; font-style: italic;\n  }\n\n  /* 總計列 */\n  tbody tr.total td {\n    background: #e0f2fe !important;\n    font-weight: 700; color: #0e7490;\n    border-top: 2px solid #0e7490;\n  }\n\n  /* 日期欄 */\n  td.day-cell {\n    background: #f0fdfa !important; font-weight: 700;\n    color: #0e7490; width: 28px;\n  }\n\n  /* 科別欄 */\n  td.dept-cell {\n    background: #f0fdfa !important; font-weight: 600;\n    color: #0e7490; text-align: left; padding-left: 6px;\n  }\n\n  /* 統計合計欄位 */\n  td.sum-cell {\n    background: #fef3c7 !important; font-weight: 800;\n    color: #92400e; border-left: 2px solid #f59e0b;\n  }\n\n  /* 護理時數-班別 */\n  td.shift-cell {\n    background: #e0f2fe !important; font-weight: 800;\n    color: #0369a1; width: 20px;\n  }\n\n  /* 護理月統計 */\n  .nursing-stat table thead tr th { background: #0369a1; }\n  .nursing-stat td.label-cell {\n    background: #f0fdfa !important; font-weight: 700; text-align: left; padding-left:6px;\n  }\n  .nursing-stat td.val-cell {\n    font-weight: 800; color: #dc2626; font-size: 14px;\n  }\n  .nursing-stat td.formula-cell {\n    font-size: 8px; color: #64748b; text-align: left; padding-left: 6px;\n  }\n\n  /* 分頁 */\n  .pb { page-break-before: always; }\n  @page P { size: A4 portrait; }\n  @page L { size: A4 landscape; }\n  .P { page: P; }\n  .L { page: L; }\n  .v-center { display:flex; flex-direction:column; justify-content:center; align-items:center; min-height:100vh; }\n";
  function chk(v){return v?'o':'';}
  var fH='<div class="doc-header"><div class="doc-title">A1病房'+label+'跌倒評估高危險名單</div></div><table><tr><th>床號</th><th>病例號</th><th>姓名</th><th>入院日期</th><th>入A1</th><th>出院日期</th><th>結案日期</th><th>當月住院天數</th><th>備註</th></tr>';
  var fallStayTotal=0;
  patients.filter(function(p){return p.fall;}).sort(function(a,b){var ad=a.details&&a.details.fall||{};var bd=b.details&&b.details.fall||{};return(!!(a.discharge||ad.caseDate))-(!!(b.discharge||bd.caseDate))||a.bed.localeCompare(b.bed,undefined,{numeric:true});}).forEach(function(p){var d=p.details&&p.details.fall||{};var isR=!!(p.discharge||d.caseDate);var stay='—';if(mP.length===2&&p.admit_a1){var mS=new Date(parseInt(mP[0]),parseInt(mP[1])-1,1);var aD=new Date((p.admit_a1||'').replace(/\//g,'-'));var isDischarged=!!p.discharge;var eStr=isDischarged?p.discharge:(d.caseDate||'');var eD,inclusive;if(eStr){eD=new Date(eStr.replace(/\//g,'-'));inclusive=!isDischarged;}else{var mLast=new Date(parseInt(mP[0]),parseInt(mP[1]),0);var today=new Date();today.setHours(0,0,0,0);eD=today<mLast?today:mLast;inclusive=true;}var sD=aD>mS?aD:mS;if(eD>=sD){var dayCount=Math.round((eD-sD)/86400000)+(inclusive?1:0);if(dayCount>0){stay=dayCount+'天';fallStayTotal+=dayCount;}}}fH+='<tr class="'+(isR?'dis':'')+'"><td>'+esc(p.bed)+'</td><td>'+esc(p.pid)+'</td><td>'+esc(p.name)+'</td><td>'+esc(p.admit)+'</td><td>'+esc(p.admit_a1)+'</td><td>'+esc(p.discharge||'')+'</td><td>'+esc(d.caseDate||'')+'</td><td>'+stay+'</td><td style="text-align:left">'+esc(d.note||'')+'</td></tr>';});fH+='</table>';
  fH+='<div style="text-align:right;font-size:12px;margin-top:6px;">當月住院天數總和：'+fallStayTotal+'天</div>';
  var dH='<div class="doc-header"><div class="doc-title">A1病房'+label+'DNR病患名單</div></div><table><tr><th>床號</th><th>病例號</th><th>姓名</th><th>入院</th><th>入A1</th><th>出院</th><th>本院簽立</th><th>預立安寧</th><th>全拒</th><th>院宣</th><th>藥物</th><th>壓胸</th><th>電擊</th><th>插管</th></tr>';
  patients.filter(function(p){return p.dnr;}).forEach(function(p){var d=p.details&&p.details.dnr||{};var palliDisp=d.palliDate||(d.palliNoDate?'✓（無日期）':'');dH+='<tr class="'+(p.discharge?'dis':'')+'"><td>'+esc(p.bed)+'</td><td>'+esc(p.pid)+'</td><td>'+esc(p.name)+'</td><td>'+esc(p.admit)+'</td><td>'+esc(p.admit_a1)+'</td><td>'+esc(p.discharge||'')+'</td><td>'+esc(d.signDate||'')+'</td><td>'+esc(palliDisp)+'</td><td>'+chk(d.fullRefuse)+'</td><td>'+chk(d.hospDecl)+'</td><td>'+chk(d.noMed)+'</td><td>'+chk(d.noCPR)+'</td><td>'+chk(d.noDefib)+'</td><td>'+chk(d.noIntub)+'</td></tr>';});dH+='</table>';
  var iH='<div class="doc-header"><div class="doc-title">A1病房'+label+'接觸隔離病患紀錄</div></div><table><tr><th>床號</th><th>病例號</th><th>姓名</th><th>入院</th><th>入A1</th><th>看護</th><th>出院</th><th>#</th><th>隔離日期</th><th>檢體</th><th>菌種</th><th>解/轉</th><th>解/轉日期</th></tr>';
  patients.filter(function(p){return p.iso;}).forEach(function(p){var d=p.details&&p.details.iso||{};var bks=d.isoBlocks||[];var isX=p.dischargeExt==='外轉';if(!bks.length){iH+='<tr><td>'+esc(p.bed)+'</td><td>'+esc(p.pid)+'</td><td>'+esc(p.name)+'</td><td>'+esc(p.admit)+'</td><td>'+esc(p.admit_a1)+'</td><td>'+esc(p.nurse||'')+'</td><td>'+esc(p.discharge||'')+'</td><td colspan="6">—</td></tr>';return;}bks.forEach(function(b,i){var hr=b.resolveDate&&b.resolveDate.trim();var rl=hr?'解':(isX&&p.discharge?'轉':'—');var rd=hr?b.resolveDate:(isX&&p.discharge?p.discharge:'—');iH+='<tr>'+(i===0?'<td rowspan="'+bks.length+'">'+esc(p.bed)+'</td><td rowspan="'+bks.length+'">'+esc(p.pid)+'</td><td rowspan="'+bks.length+'">'+esc(p.name)+'</td><td rowspan="'+bks.length+'">'+esc(p.admit)+'</td><td rowspan="'+bks.length+'">'+esc(p.admit_a1)+'</td><td rowspan="'+bks.length+'">'+esc(p.nurse||'')+'</td><td rowspan="'+bks.length+'">'+esc(p.discharge||'')+'</td>':'')+'<td>'+(i+1)+'</td><td>'+esc(b.date||'')+'</td><td>'+esc(b.specimen||'')+'</td><td>'+esc(b.bacteria||'')+'</td><td>'+rl+'</td><td>'+rd+'</td></tr>';});});iH+='</table>';
  var rH='<div class="doc-header"><div class="doc-title">A1病房'+label+'約束使用清單</div></div><table><tr><th>床號</th><th>病例號</th><th>姓名</th><th>入院</th><th>診斷</th><th>出院</th><th>約束方式</th><th>預防原因</th><th>開始時間</th><th>結束時間</th></tr>';
  patients.filter(function(p){return p.rest;}).forEach(function(p){
    var d=p.details&&p.details.rest||{};
    var blocks=d.restBlocks||[];
    var cls=p.discharge?'dis':'';
    if(!blocks.length){
      rH+='<tr class="'+cls+'"><td>'+esc(p.bed)+'</td><td>'+esc(p.pid)+'</td><td>'+esc(p.name)+'</td><td>'+esc(p.admit)+'</td><td>'+esc(p.dx||'')+'</td><td>'+esc(p.discharge||'')+'</td><td>-</td><td>-</td><td>-</td><td>-</td></tr>';
    } else {
      var n=blocks.length;
      blocks.forEach(function(b,bi){
        rH+='<tr class="'+cls+'">';
        if(bi===0){
          rH+='<td rowspan="'+n+'">'+esc(p.bed)+'</td><td rowspan="'+n+'">'+esc(p.pid)+'</td><td rowspan="'+n+'">'+esc(p.name)+'</td><td rowspan="'+n+'">'+esc(p.admit)+'</td><td rowspan="'+n+'">'+esc(p.dx||'')+'</td><td rowspan="'+n+'">'+esc(p.discharge||'')+'</td>';
        }
        rH+='<td>'+esc((b.methods||[]).join('、'))+'</td><td>'+esc(b.reason||'')+'</td><td>'+esc(b.startTime||'')+'</td><td>'+esc(b.endTime||'')+'</td></tr>';
      });
    }
  });
  rH+='</table>';
  var wH='<div class="doc-header"><div class="doc-title">A1病房'+label+'壓瘡名單</div></div>'
    +'<table style="width:100%;border-collapse:collapse;font-size:10px;">'
    +'<thead><tr style="font-size:14px;">'
    +'<th style="width:100px;white-space:normal;text-align:center;">病人資料</th>'
    +'<th style="width:80px;">診斷</th>'
    +'<th style="width:60px;">看護</th>'
    +'<th style="width:110px;white-space:normal;text-align:center;">入院/入A1<br>出院</th>'
    +'<th style="text-align:left;min-width:100px;">危險因子</th>'
    +'<th style="text-align:left;">傷口狀況</th>'
    +'</tr></thead><tbody>';
  patients.filter(function(p){return p.wound;}).forEach(function(p){
    var d=p.details&&p.details.wound||{};
    var age=p.birth?(new Date().getFullYear()-(parseInt(p.birth)+1911))+'歲':'—';
    var patientInfo='<strong style="font-size:11px;">'+esc(p.name)+'</strong>'
      +'<br><span style="font-size:9px;color:#1d4ed8;font-weight:700;">'+esc(p.bed)+'</span>'
      +'<br><span style="font-size:9px;color:#64748b;">'+esc(p.pid)+'</span>'
      +'<br><span style="font-size:9px;color:#64748b;">'+(p.gender||'')+(age?'・'+age:'')+'</span>';
    var blocks=d.woundBlocks&&d.woundBlocks.length?d.woundBlocks:[d];
    var rowCount=blocks.length;
    var isDis=!!p.discharge;
    blocks.forEach(function(b,bi){
      var hasEnd=!!(b.endDate&&b.endDate.trim());
      // 有結案日期→顯示結束日期（不論病人是否已出院）；否則沿用出院日期
      var thirdLine=hasEnd
        ?'<span style="font-size:10px;font-weight:600;color:#dc2626;">'+esc(b.endDate)+'</span>'
        :'<span style="font-size:10px;font-weight:'+(p.discharge?'600':'400')+';color:'+(p.discharge?'#dc2626':'#94a3b8')+';">'+esc(p.discharge||'—')+'</span>';
      var dateInfo='<span style="font-size:10px;">'+esc(p.admit||'—')+'</span>'
        +'<br><span style="font-size:9px;color:#64748b;">'+esc(p.admit_a1||'—')+'</span>'
        +'<br>'+thirdLine;
      var risks=(b.riskFactors&&b.riskFactors.length)
        ?b.riskFactors.map(function(r){return '<div style="margin-bottom:3px;"><span style="display:inline-block;background:#e0f2fe;color:#0369a1;border-radius:10px;padding:2px 8px;font-size:9px;">'+esc(r)+'</span></div>';}).join('')
        :'—';
      var noteHtml=esc(b.note||'—').replace(/\n/g,'<br>');
      if(hasEnd)noteHtml+='<br><span style="color:#dc2626;font-weight:700;">'+esc(b.endDate)+' 結案</span>';
      wH+='<tr class="'+((hasEnd||isDis)?'dis':'')+'">';
      if(bi===0){
        wH+='<td rowspan="'+rowCount+'" style="text-align:left;padding:8px 6px;vertical-align:top;line-height:1.6;">'+patientInfo+'</td>'
          +'<td rowspan="'+rowCount+'" style="text-align:left;padding:8px 6px;vertical-align:top;">'+esc(p.dx||'—')+'</td>'
          +'<td rowspan="'+rowCount+'" style="text-align:center;padding:8px 6px;vertical-align:top;">'+esc(p.nurse||'—')+'</td>';
      }
      wH+='<td style="text-align:center;padding:8px 6px;vertical-align:top;line-height:1.8;">'+dateInfo+'</td>'
        +'<td style="text-align:left;padding:8px 6px;vertical-align:top;white-space:normal;">'+risks+'</td>'
        +'<td style="text-align:left;padding:8px 6px;vertical-align:top;white-space:normal;font-size:9px;">'+noteHtml+'</td>'
        +'</tr>';
    });
  });
  wH+='</tbody></table>';
  var cH='<div class="doc-header"><div class="doc-title">A1病房'+label+'出院準備服務登錄清單</div></div><table><tr><th>床號</th><th>病例號</th><th>姓名</th><th>入院</th><th>入A1</th><th>性別</th><th>出院</th><th>收案內容</th><th>備註</th></tr>';
  patients.filter(function(p){return p.dc;}).forEach(function(p){var d=p.details&&p.details.dc||{};cH+='<tr class="'+(p.discharge?'dis':'')+'"><td>'+esc(p.bed)+'</td><td>'+esc(p.pid)+'</td><td>'+esc(p.name)+'</td><td>'+esc(p.admit)+'</td><td>'+esc(p.admit_a1)+'</td><td>'+esc(p.gender||'')+'</td><td>'+esc(p.discharge||'')+'</td><td>'+esc((d.contents||[]).join('、'))+'</td><td style="text-align:left">'+esc(d.note||'')+'</td></tr>';});cH+='</table>';
  var nH='<div class="doc-header"><div class="doc-title">A1病房'+label+'看護一覽表</div></div><table><tr><th>床號</th><th>病歷號</th><th>姓名</th><th>入院</th><th>看護姓名</th><th>照護模式</th><th>班別</th><th>隸屬</th><th>開始日期</th><th>結束日期</th><th>備註</th></tr>';
  getNurseListData().slice().sort(function(a,b){return(!!(a.endDate&&a.endDate.trim()))-(!!(b.endDate&&b.endDate.trim()))||(a.bed||'').localeCompare(b.bed||'',undefined,{numeric:true});}).forEach(function(r){var isE=!!(r.endDate&&r.endDate.trim());nH+='<tr class="'+(isE?'dis':'')+'"><td>'+esc(r.bed)+'</td><td>'+esc(r.pid)+'</td><td>'+esc(r.name)+'</td><td>'+esc(r.admit)+'</td><td>'+esc(r.nurseName||'')+'</td><td>'+esc(r.careMode||'')+'</td><td>'+esc(r.careShift||'')+'</td><td>'+esc(r.affiliation||'')+'</td><td>'+esc(r.startDate||'')+'</td><td>'+esc(r.endDate||'')+'</td><td style="text-align:left">'+esc(r.note||'')+'</td></tr>';});nH+='</table>';
  doPrint('<!DOCTYPE html><html><head><meta charset="UTF-8"><style>'+css+'</style></head><body><div class="P">'+fH+'</div><div class="P pb">'+dH+'</div><div class="P pb">'+iH+'</div><div class="P pb">'+rH+'</div><div class="L pb">'+wH+'</div><div class="P pb">'+cH+'</div><div class="L pb">'+nH+'</div></body></html>','A1病房A組月結_'+label+'.html');
}

function exportPDF_B(){
  var m=ls(KEY_MONTH)||'';var label=m?m.replace('-','年')+'月':'本月';
  bLog=getBLog();var mP=m.split('-');var maxDay=m?new Date(parseInt(mP[0]),parseInt(mP[1]),0).getDate():31;
  var allDays=[];for(var d=1;d<=maxDay;d++)allDays.push(String(d));
  var css="\n  @page { margin: 7mm 5mm; }\n  * { box-sizing: border-box; }\n  body {\n    font-family: 'Microsoft JhengHei', 'PingFang TC', 'Noto Sans TC', sans-serif;\n    font-size: 12px; color: #1e293b; background: #fff;\n    -webkit-print-color-adjust: exact; color-adjust: exact; print-color-adjust: exact;\n  }\n  * { -webkit-print-color-adjust: exact; color-adjust: exact; print-color-adjust: exact; }\n\n  /* ── 標題區 ── */\n  .doc-header {\n    text-align: center; margin-bottom: 10px;\n    padding-bottom: 8px; border-bottom: 2px solid #0e7490;\n  }\n  .doc-title {\n    font-size: 15px; font-weight: 800; color: #0e7490; letter-spacing: 1px;\n  }\n  .doc-meta {\n    font-size: 8px; color: #64748b; margin-top: 3px;\n  }\n\n  /* ── 表格 ── */\n  table {\n    width: 100%; border-collapse: collapse; font-size: 14px;\n    margin-bottom: 6px; page-break-inside: auto;\n  }\n  thead tr th {\n    background: #0e7490; color: #fff;\n    padding: 1px; text-align: center;\n    font-weight: 700; border: 1px solid #0891b2;\n    white-space: nowrap; letter-spacing: 0.3px;\n  }\n  tbody tr td {\n    padding: 1px; border: 1px solid #cbd5e1;\n    text-align: center; vertical-align: middle;\n  }\n  tbody tr:nth-child(even) td { background: #f0fdfa; }\n  tbody tr:nth-child(odd)  td { background: #fff; }\n\n  /* 已出院 */\n  tbody tr.dis td {\n    background: #f1f5f9 !important;\n    color: #28303b; font-style: italic;\n  }\n\n  /* 總計列 */\n  tbody tr.total td {\n    background: #e0f2fe !important;\n    font-weight: 700; color: #0e7490;\n    border-top: 2px solid #0e7490;\n  }\n\n  /* 日期欄 */\n  td.day-cell {\n    background: #f0fdfa !important; font-weight: 700;\n    color: #0e7490; width: 28px;\n  }\n\n  /* 科別欄 */\n  td.dept-cell {\n    background: #f0fdfa !important; font-weight: 600;\n    color: #0e7490; text-align: left; padding-left: 6px;\n  }\n\n  /* 統計合計欄位 */\n  td.sum-cell {\n    background: #fef3c7 !important; font-weight: 800;\n    color: #92400e; border-left: 2px solid #f59e0b;\n  }\n\n  /* 護理時數-班別 */\n  td.shift-cell {\n    background: #e0f2fe !important; font-weight: 800;\n    color: #0369a1; width: 20px;\n  }\n\n  /* 護理月統計 */\n  .nursing-stat table thead tr th { background: #0369a1; }\n  .nursing-stat td.label-cell {\n    background: #f0fdfa !important; font-weight: 700; text-align: left; padding-left:6px;\n  }\n  .nursing-stat td.val-cell {\n    font-weight: 800; color: #dc2626; font-size: 14px;\n  }\n  .nursing-stat td.formula-cell {\n    font-size: 8px; color: #64748b; text-align: left; padding-left: 6px;\n  }\n\n  /* 分頁 */\n  .pb { page-break-before: always; }\n  @page P { size: A4 portrait; }\n  @page L { size: A4 landscape; }\n  .P { page: P; }\n  .L { page: L; }\n  .fillpage.P { height: 275mm; display: flex; flex-direction: column; box-sizing: border-box; }\n  .fillpage.L { height: 188mm; display: flex; flex-direction: column; box-sizing: border-box; }\n  .fillpage table { flex: 1 1 auto; height: 100%; margin-bottom: 0; }\n  table.tbl-tube thead tr th { font-size: 10px !important; padding: 1px; }\ntable.tbl-tube tbody tr td { font-size: 14px !important; padding: 1px; }\ntable.tbl-ncku thead tr th { font-size: 14px !important; }\ntable.tbl-ncku tbody tr td { font-size: 14px !important; padding: 1px; }\ntable.tbl-cg thead tr th { font-size: 14px !important; }\ntable.tbl-cg tbody tr td { font-size: 14px !important; padding: 1px; }\ntable.tbl-dept thead tr th { font-size: 6.5px !important; padding: 1px; }\ntable.tbl-dept tbody tr td { font-size: 10px !important; padding: 1px; }\ntable.tbl-dept tbody td.dept-cell { font-size: 6.5px !important; padding: 1px; }\n.nt { font-size: 8px !important; }\n.nt th { font-size: 8px !important; padding: 5px 1px !important; }\n.nt td { font-size: 8px !important; padding: 5px 1px !important; }\n";
  var coreT=TUBE_LIST.slice();var dCols=coreT.concat(['其他']);
  var tH='<div class="doc-header"><div class="doc-title">A1病房'+label+'管路統計表</div></div><table class="tbl-tube"><tr><th>日期</th>'+dCols.map(function(c){return'<th>'+c+'</th>';}).join('')+'<th>總計</th></tr>';
  var ct={};dCols.forEach(function(c){ct[c]=0;});var gt=0;
  allDays.forEach(function(d,ri){var rec=bLog[d];var rs=0;tH+='<tr style="background:'+(ri%2?'#f0f9ff':'#fff')+'"><td style="font-weight:700;background:#fef9c3;">'+d+'</td>';dCols.forEach(function(col){var v=rec&&rec.tube&&rec.tube[col]!==undefined?rec.tube[col]:0;rs+=v;ct[col]+=v;tH+='<td>'+(v||0)+'</td>';});gt+=rs;tH+='<td style="font-weight:700;color:#dc2626;">'+(rec?(rs||''):'')+'</td></tr>';});
  tH+='<tr class="total"><td class="day-cell">總計</td>'+dCols.map(function(c){return'<td style="font-weight:700;">'+ct[c]+'</td>';}).join('')+'<td style="font-weight:800;color:#dc2626;">'+gt+'</td></tr></table>';
  var nCols=['單人床','雙人床','健保床','總計','新病人數','內科佔床','占床率','空健保床'];var nFM={'單人床':'single','雙人床':'double','健保床':'nhi','總計':'total','新病人數':'newPatient','內科佔床':'innerOcc','占床率':'occupancy','空健保床':'emptyNhi'};
  var nH='<div class="doc-header"><div class="doc-title">A1合作病房'+label+'病患入住人數登入表</div></div><table class="tbl-ncku" style="table-layout:fixed;width:100%"><colgroup><col style="width:40px">'+nCols.map(function(){return'<col>';}).join('')+'</colgroup><tr><th>日期</th>'+nCols.map(function(c){return'<th>'+c+'</th>';}).join('')+'</tr>';
  var nSum={};nCols.forEach(function(c){nSum[c]=0;});var nDays=0;
  allDays.forEach(function(d,ri){var rec=bLog[d];var hasD=rec&&rec.ncku;if(hasD)nDays++;nH+='<tr style="background:'+(ri%2?'#f0f9ff':'#fff')+'"><td style="font-weight:700;background:#fef9c3;">'+d+'</td>';nCols.forEach(function(c){var f=nFM[c];var v=hasD?(rec.ncku[f]!==undefined?rec.ncku[f]:0):0;if(hasD){if(c==='占床率')nSum[c]+=parseFloat(v)||0;else nSum[c]+=(typeof v==='number'?v:0);}nH+='<td>'+(hasD?(c==='占床率'?v+'%':v):'')+'</td>';});nH+='</tr>';});
  nH+='<tr class="total"><td class="day-cell">統計</td>';nCols.forEach(function(c){var v=nSum[c];if(c==='占床率'){var a=nDays>0?Math.round(v/nDays*10)/10:0;nH+='<td style="font-weight:700;">'+a+'%<br><small>平均</small></td>';}else if(c==='空健保床'){var a2=nDays>0?Math.round(v/nDays*10)/10:0;nH+='<td style="font-weight:700;">'+a2+'<br><small>平均</small></td>';}else nH+='<td style="font-weight:700;">'+v+'</td>';});nH+='</tr></table>';
  var cgH='<div class="doc-header"><div class="doc-title">A1病房'+label+'照顧服務員登記表</div></div><table class="tbl-cg"><tr><th>日期</th><th>總計</th><th>本籍</th><th>外籍</th></tr>';
  var cgS={t:0,l:0,f:0};allDays.forEach(function(d,ri){var rec=bLog[d];var cg=rec&&rec.caregiver;if(cg){cgS.t+=(cg.total||0);cgS.l+=(cg.local||0);cgS.f+=(cg.foreign||0);}cgH+='<tr style="background:'+(ri%2?'#f0f9ff':'#fff')+'"><td style="font-weight:700;background:#fef9c3;">'+d+'</td><td>'+(cg&&cg.total!==undefined?cg.total:'')+'</td><td>'+(cg&&cg.local!==undefined?cg.local:'')+'</td><td>'+(cg&&cg.foreign!==undefined?cg.foreign:'')+'</td></tr>';});
  cgH+='<tr class="total"><td class="day-cell">總計</td><td>'+cgS.t+'</td><td>'+cgS.l+'</td><td>'+cgS.f+'</td></tr></table>';
  var depts=getDeptBList();var dtH='<div style="padding-top:25mm;padding-bottom:20mm;display:flex;flex-direction:column;flex:1;"><div class="doc-header" style="width:100%;"><div class="doc-title">A1病房'+label+'各科住院人數登記表</div></div><table class="tbl-dept" style="table-layout:fixed;width:100%;margin:0 auto;"><colgroup><col style="width:52px">'+allDays.map(function(){return'<col>';}).join('')+'<col style="width:30px"></colgroup><tr><th>科別</th>'+allDays.map(function(d){return'<th>'+d+'</th>';}).join('')+'<th>合計</th></tr>';
  var dCT={};allDays.forEach(function(d){dCT[d]=0;});var dG=0;
  depts.forEach(function(dept,ri){var rs=0;dtH+='<tr style="background:'+(ri%2?'#f0f9ff':'#fff')+'"><td style="font-weight:700;background:#fef9c3;text-align:left">'+dept+'</td>';allDays.forEach(function(d){var rec=bLog[d];var v=rec&&rec.dept&&rec.dept[dept]!==undefined?rec.dept[dept]:0;if(rec&&rec.dept){rs+=v;dCT[d]+=v;}dtH+='<td>'+(v||0)+'</td>';});dG+=rs;dtH+='<td style="font-weight:700;color:#dc2626;">'+rs+'</td></tr>';});
  dtH+='<tr class="total"><td class="day-cell">總計</td>'+allDays.map(function(d){return'<td style="font-weight:700;">'+(dCT[d]||'')+'</td>';}).join('')+'<td class="sum-cell">'+dG+'</td></tr></table></div>';
  var KEY_NRS='ward_nursing_data';var nData;try{nData=JSON.parse(ls(KEY_NRS)||'{}');}catch(e){nData={};}
  var DN={N:'2',D:'4.5',E:'2.5'};function gv(day,sh,f){var nd=nData[day]&&nData[day][sh]?nData[day][sh]:{};if(nd[f]!==undefined&&nd[f]!=='')return nd[f];if(f==='nurses')return DN[sh]||'';return'';}
  var nurH='<div class="doc-header"><div class="doc-title">A1病房'+label+'護理人員出勤護理時數表</div></div>';
  nurH+='<style>.nt{width:100%;border-collapse:collapse;font-size:6.5px;margin-bottom:2px;page-break-inside:avoid}'
    +'.nt th{background:#0e7490;color:#fff;padding:2px 1px;text-align:center;border:1px solid #0891b2;white-space:nowrap}'
    +'.nt td{padding:2px 1px;text-align:center;border:1px solid #cbd5e1}'
    +'.nt .sn{background:#e0f2fe;font-weight:700;color:#0369a1}'
    +'.nt .sd{background:#fff;font-weight:700}'
    +'.nt .se{background:#fef9c3;font-weight:700;color:#92400e}'
    +'.ns{width:100%;border-collapse:collapse;font-size:9.5px;margin-top:3px;page-break-inside:avoid}'
    +'.ns th{background:#0e7490;color:#fff;padding:2px 4px;border:1px solid #0891b2;}'
    +'.ns td{padding:2px 4px;border:1px solid #cbd5e1;}'
    +'</style>';
  var DAYS_PER_G=5;
  for(var g=0;g<Math.ceil(maxDay/DAYS_PER_G);g++){
    var gS=g*DAYS_PER_G+1;var gE=Math.min(gS+DAYS_PER_G-1,maxDay);
    nurH+='<table class="nt"><thead><tr><th style="width:14px">班</th>';
    for(var dd=gS;dd<=gE;dd++)nurH+='<th colspan="4">'+dd+'日</th>';
    nurH+='</tr><tr><th></th>';
    for(var dd=gS;dd<=gE;dd++)['病人','護師','入','出'].forEach(function(lb){nurH+='<th>'+lb+'</th>';});
    nurH+='</tr></thead><tbody>';
    var sc={N:'sn',D:'sd',E:'se'};
    ['N','D','E'].forEach(function(sh){
      nurH+='<tr><td class="'+sc[sh]+'">'+sh+'</td>';
      for(var dd=gS;dd<=gE;dd++){var ds=String(dd);['pts','nurses','adm','dis'].forEach(function(f){nurH+='<td>'+gv(ds,sh,f)+'</td>';});}
      nurH+='</tr>';
    });
    nurH+='</tbody></table>';
  }
  var dP=0,eP=0,nP=0,nS=0;for(var dd=1;dd<=maxDay;dd++){var ds2=String(dd);['N','D','E'].forEach(function(sh){dP+=(sh==='D'?parseFloat(gv(ds2,sh,'pts'))||0:0);eP+=(sh==='E'?parseFloat(gv(ds2,sh,'pts'))||0:0);nP+=(sh==='N'?parseFloat(gv(ds2,sh,'pts'))||0:0);nS+=parseFloat(gv(ds2,sh,'nurses'))||0;});}
  var t3=dP+eP+nP;var tb=getTotalBeds();var occ=tb*maxDay>0?(t3/3)/(tb*maxDay):0;var occP=Math.round(occ*10000)/100;var nh=tb*occ>0?(8*(nS/3))/(tb*occ):0;nh=Math.round(nh*100000)/100000;var rat=nS/3>0?(tb*occ*3)/(nS/3):0;rat=Math.round(rat*100000)/100000;
  nurH+='<table class="ns"><tr><th>項目</th><th>數值</th><th>說明</th></tr>';[{l:'本月白班病人總數',v:dP,f:'D班合計'},{l:'本月小夜病人總數',v:eP,f:'E班合計'},{l:'本月大夜病人總數',v:nP,f:'N班合計'},{l:'本月三班病人總數',v:t3,f:'各班合計'},{l:'占床率',v:occP+'%',f:'(三班÷3)÷(床數×天數)'},{l:'護理時數',v:nh,f:'[8×(護師÷3)]÷(床數×占床率)'},{l:'護病比',v:rat,f:'(床數×占床率×3)÷(護師÷3)'}].forEach(function(r){nurH+='<tr><td style="font-weight:700">'+r.l+'</td><td style="font-weight:800;color:#dc2626;">'+r.v+'</td><td style="text-align:left;color:#64748b">'+r.f+'</td></tr>';});nurH+='</table>';
  doPrint('<!DOCTYPE html><html><head><meta charset="UTF-8"><style>'+css+'</style></head><body><div class="P fillpage">'+tH+'</div><div class="P pb fillpage">'+nH+'</div><div class="P pb fillpage">'+cgH+'</div><div class="L pb fillpage">'+dtH+'</div><div class="P pb">'+nurH+'</div></body></html>','A1病房B組月結_'+label+'.html');
}

