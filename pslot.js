/* modules/pslot.js — P槽照顧者名單
   （由單檔版 index.html 原樣拆出，內容未更動；載入順序見 index.html） */
/* ══════════════════════════════════════════
   P槽照顧者名單
══════════════════════════════════════════ */
function renderPslotTable(){
  var tbody=document.getElementById('pslotTableBody');
  if(!tbody)return;
  var h='';
  B_BEDS.forEach(function(b){
    var d=bData[b.id]||{};
    var cgDetails=d.caregiverDetails||[];
    var caregivers=d.caregivers||[];
    // 判斷是否為「空」或「家屬」特殊情況
    var firstCg=caregivers[0]||'';
    var isEmpty=!firstCg&&!!d.dept; // 有主治醫師才顯示「自己」
    var isFamily=firstCg==='家屬';
    var rowCount=Math.max(1,cgDetails.length);
    var deptVal=d.dept||'';
    var doctorName=deptVal.includes('-')?deptVal.split('-').slice(1).join('-'):'';
    var placement=d.placement==='家'?'家':(d.placementNote||'');
    var startDateVal=(isEmpty||isFamily)?'':((d.pslotStartDate!==undefined&&d.pslotStartDate!=='')?d.pslotStartDate:(d.admitDate||''));
    for(var i=0;i<rowCount;i++){
      var cg=cgDetails[i]||{name:'',careMode:'',careShift:'',affiliation:''};
      // 空白看護：顯示「自己」，其他欄空白
      var cgName=isEmpty?'自己':(isFamily?'家屬':esc(cg.name||''));
      var cgMode=(isEmpty||isFamily)?'':esc(cg.careMode||'');
      var cgShift=(isEmpty||isFamily)?'':esc(cg.careShift||'');
      var cgAffil=(isEmpty||isFamily)?'':esc(cg.affiliation||'');
      h+='<tr>';
      if(i===0){
        h+='<td rowspan="'+rowCount+'">'+esc(b.id)+'</td>'
          +'<td rowspan="'+rowCount+'">'+(isEmpty||isFamily?'':esc(d.admitDate||''))+'</td>';
      }
      h+='<td>'+cgName+'</td>'
        +'<td>'+cgMode+'</td>'
        +'<td>'+cgShift+'</td>'
        +'<td>'+cgAffil+'</td>';
      // 開始日期：不合併，每一列各自顯示，方便複製貼上時欄位對齊
      var startDateInput=(isEmpty||isFamily)?'<td></td>':
        '<td><input type="text" placeholder="同入院日期" value="'+esc(startDateVal)+'" data-b-bed="'+b.id+'" data-b-field="pslotStartDate" onchange="savePslotStartDate(this)" style="width:90px;padding:3px 5px;border:1px solid var(--border);border-radius:4px;font-size:12px;text-align:center;box-sizing:border-box;"></td>';
      h+=startDateInput+'<td></td>';
      if(i===0){
        h+='<td rowspan="'+rowCount+'">'+esc(placement)+'</td>'
          +'<td rowspan="'+rowCount+'">'+esc(doctorName)+'</td>'
          +'<td rowspan="'+rowCount+'">'+esc(d.source||'')+'</td>';
      }
      h+='</tr>';
    }
  });
  tbody.innerHTML=h;
}
function copyPslotTable(){
  var table=document.getElementById('pslotTable');
  if(!table)return;
  var rows=[];
  // 不複製表頭，只複製資料列（含床號在內的所有欄位）
  var bodyRows=table.querySelectorAll('tbody tr');
  var pending={}; // colIndex -> {value, remaining}
  bodyRows.forEach(function(tr){
    var cells=Array.from(tr.children);
    var rowOut=[];
    var totalCols=11;
    var cellIdx=0;
    for(var col=0; col<totalCols; col++){
      if(pending[col]&&pending[col].remaining>0){
        rowOut[col]=pending[col].value;
        pending[col].remaining--;
        continue;
      }
      var cellEl=cells[cellIdx++];
      if(!cellEl){rowOut[col]='';continue;}
      var inputEl=cellEl.querySelector('input');
      var val=inputEl?inputEl.value:cellEl.textContent.trim();
      rowOut[col]=val;
      var rs=parseInt(cellEl.getAttribute('rowspan')||'1');
      if(rs>1)pending[col]={value:val,remaining:rs-1};
    }
    // 複製所有欄位，含床號
    rows.push(rowOut.join('\t'));
  });
  var text=rows.join('\n');
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).then(function(){
      showAlert('✅ 已複製整張表格，請至Excel貼上');
    }).catch(function(){
      fallbackCopyPslot(text);
    });
  } else {
    fallbackCopyPslot(text);
  }
}
function fallbackCopyPslot(text){
  var ta=document.createElement('textarea');
  ta.value=text;
  ta.style.position='fixed';ta.style.left='-9999px';
  document.body.appendChild(ta);
  ta.select();
  try{document.execCommand('copy');showAlert('✅ 已複製整張表格，請至Excel貼上');}
  catch(e){showAlert('複製失敗，請手動選取表格內容複製。');}
  document.body.removeChild(ta);
}

function exportWoundPrint(){
  var ym=ls(KEY_MONTH)||'';
  var ySplit=ym.split('-');
  var rocMonth=ym?(parseInt(ySplit[0])-1911)+' 年 '+ySplit[1]+' 月':'';
  function maskPid(pid){var s=String(pid||'');return s.length<=4?s:s.slice(0,s.length-4)+'****';}
  function toRoc(d){if(!d)return '';var m=d.match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);return m?(parseInt(m[1])-1911)+'/'+m[2].padStart(2,'0')+'/'+m[3].padStart(2,'0'):d;}
  var RISK_LABELS=['呼吸器使用','營養不良','活動減少','知覺改變','潮濕浸潤','慢性病','醫療器材'];
  var LOC_LABELS=['A頭臉','B右手肘','C左手肘','D右上背','E左上背','F右下背','G左下背','H尾骶','I右髖','J左髖','K薦髂部','L右足踝','M左足踝','N右足跟','O左足跟','P黏膜','其他'];
  var css='@page{size:A4 landscape;margin:10mm;}*{-webkit-print-color-adjust:exact;color-adjust:exact;print-color-adjust:exact;}body{font-family:標楷體,serif;font-size:9pt;}table{border-collapse:collapse;width:100%;}th,td{border:1px solid #000;padding:2px 3px;text-align:center;vertical-align:middle;font-size:8pt;}thead th{background:#ddd;font-weight:bold;}.l{text-align:left;}h2{text-align:center;font-size:13pt;margin:4px 0;}h3{text-align:center;font-size:11pt;margin:2px 0 6px;}';
  var h='<h3>衛生福利部臺南醫院護理科</h3><h2>'+rocMonth+' A1病房病人壓力性損傷每月分析統計表</h2><table><thead>';
  h+='<tr><th rowspan="2">病人資料<br><small>姓名/床號/病歷號/性別年齡</small></th><th rowspan="2">住院主診斷</th><th rowspan="2">主要照顧者</th><th rowspan="2">住院日期/轉入日期</th>';
  h+='<th colspan="2">案別</th><th colspan="2">新案來源</th><th rowspan="2">新個案發生日期</th>';
  h+='<th colspan="7">危險因子</th><th colspan="17">部位／等級／大小（cm²）／改善狀況</th></tr>';
  h+='<tr><th>舊案<br>（續上月）</th><th>本月<br>新個案</th><th>院外<br>帶入</th><th>單位內<br>發生</th>';
  h+=RISK_LABELS.map(function(l){return '<th>'+l+'</th>';}).join('');
  h+='<th colspan="17" style="min-width:200px;">A-其他（部位／等級／大小／改善狀況）</th></tr></thead><tbody>';
  patients.filter(function(p){return p.wound;}).forEach(function(p){
    var d=(p.details&&p.details.wound)||{};
    var age=calcAge(p.birth);
    var toRocMD=function(d){if(!d)return '';var m=d.match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);return m?m[2].padStart(2,'0')+'/'+m[3].padStart(2,'0'):d;};
    var mapCg=function(nurse){if(!nurse)return '合約/非';if(nurse.includes('第一'))return '看護/合';if(nurse.includes('外傭'))return '外傭';if(nurse.includes('家屬'))return '家屬';return '合約/非';};
    var pidMasked=String(p.pid||'').replace(/^0+/,'');pidMasked=pidMasked.length<=4?'****':pidMasked.slice(0,pidMasked.length-4)+'****';
    var basicInfo='<td class="l">'+esc(p.name)+'<br>'+esc(p.bed)+'<br>'+esc(pidMasked)+'<br>'+esc((p.gender||'')+'/'+(age?age+'歲':''))+'</td>'
      +'<td>'+esc(getFormalDx(p.dx||''))+'</td>'
      +'<td>'+esc(mapCg(p.nurse))+'</td>'
      +'<td class="l">'+toRoc(p.admit)+(p.admit?' 入A1W':'')+(p.discharge?'<br>'+toRoc(p.discharge)+' 出院':'')+'</td>';
    var blocks=d.woundBlocks&&d.woundBlocks.length?d.woundBlocks:[d];
    blocks.forEach(function(b){
      var risks=b.riskFactors||[];
      var note=b.note||'';
      var noteDisp=note.replace(/\n/g,'<br>');
      if(b.endDate)noteDisp+=(noteDisp?'<br>':'')+'<span style="color:#dc2626;font-weight:600;">'+b.endDate+'結案</span>';
      var v=function(f){return f?'V':'';};
      h+='<tr>';
      h+=basicInfo;
      h+='<td>'+v(b.caseType==='舊案（續上個月）')+'</td><td>'+v(b.caseType==='本月新個案')+'</td>';
      h+='<td>'+v(b.newSource==='院外帶入')+'</td><td>'+v(b.newSource==='單位內發生')+'</td>';
      h+='<td>'+(b.newDate?toRocMD(b.newDate):'')+'</td>';
      h+='<td>'+v(b.vent==='是')+'</td>';
      h+='<td>'+v(risks.includes('營養不良'))+'</td><td>'+v(risks.includes('活動減少'))+'</td>';
      h+='<td>'+v(risks.includes('知覺改變'))+'</td><td>'+v(risks.includes('潮濕浸潤'))+'</td>';
      h+='<td>'+v(risks.includes('慢性病'))+'</td><td>'+v(risks.includes('醫療器材'))+'</td>';
      h+='<td colspan="17" class="l" style="min-width:200px;">'+noteDisp+'</td>';
      h+='</tr>';
    });
  });
  h+='</tbody></table>';
  var html='<!DOCTYPE html><html><head><meta charset="UTF-8"><style>'+css+'</style></head><body>'+h+'<script>window.onload=function(){window.print();}<\/script></body></html>';
  doPrint(html,'A1壓瘡統計表.html');
}

function exportRestraintExcel(){
  var ym=getReportMonth();
  var p2=parseMonth(ym);
  var rocYear=p2.y-1911;
  var monthLabel=rocYear+'年'+p2.m+'月';
  var storageKey='ward_rest_report_'+ym;
  var savedData={};try{savedData=JSON.parse(ls(storageKey)||'{}');}catch(e){}
  var admDays=savedData.admDays||0;
  var rows=[];
  patients.forEach(function(pat){
    if(!pat.rest) return;
    var d=pat.details&&pat.details.rest||{};
    var blocks=d.restBlocks||[];
    var validBlocks=blocks.filter(function(b){return isInReportMonth(b.endTime,ym);});
    if(!validBlocks.length) return;
    var pidCount=validBlocks.length;
    validBlocks.forEach(function(b){rows.push({pat:pat,block:b,pidCount:pidCount});});
  });
  rows.sort(function(a,b){return a.pat.bed.localeCompare(b.pat.bed,'zh-TW',{numeric:true});});
  var newCount=0;
  rows.forEach(function(r){if(r.block.startTime){var sd=new Date(r.block.startTime);if(sd.getFullYear()===p2.y&&(sd.getMonth()+1)===p2.m)newCount++;}});
  var prevalence=admDays>0?(rows.length/admDays*100).toFixed(2)+'%':'';
  var incidence=admDays>0?(newCount/admDays*100).toFixed(2)+'%':'';
  // 大於一次約束率：同一位病人當月有超過一筆約束記錄的「人數」比率
  var multiPatientSet={};
  rows.forEach(function(r){
    if(r.pidCount>1){
      var key=r.pat.pid||r.pat.id;
      multiPatientSet[key]=true;
    }
  });
  var multiPatientCount=Object.keys(multiPatientSet).length;
  var moreThanOneDayRate=admDays>0?(multiPatientCount/admDays*100).toFixed(2)+'%':'';

  function doExport(){
    var XLSX=window.XLSX;
    var NC=29; // A(0)~AC(28)，col28=呼吸器
    var border={top:{style:'thin'},bottom:{style:'thin'},left:{style:'thin'},right:{style:'thin'}};
    var FS={name:'標楷體',sz:10};
    var hS={fill:{fgColor:{rgb:'FFFFFF'}},font:{name:'標楷體',sz:10,bold:true},alignment:{vertical:'center',horizontal:'center',wrapText:true},border:border};
    var yS={fill:{fgColor:{rgb:'FFFF00'}},font:{name:'標楷體',sz:10,bold:true},alignment:{vertical:'center',horizontal:'center',wrapText:true},border:border};
    var tS={font:{name:'標楷體',sz:20,bold:false},alignment:{vertical:'center',horizontal:'center'}};
    var dS={font:{name:'標楷體',sz:10,bold:true},alignment:{vertical:'center',horizontal:'center',wrapText:true},border:border};
    var ydS={fill:{fgColor:{rgb:'FEFCE8'}},font:{name:'標楷體',sz:10,bold:true},alignment:{vertical:'center',horizontal:'center',wrapText:true},border:border};
    var nS={font:{name:'標楷體',sz:10},alignment:{vertical:'top',horizontal:'left',wrapText:true}};
    var sS={font:{name:'標楷體',sz:20,bold:true},alignment:{horizontal:'center',vertical:'center'}};

    var ws_data=[];
    var tr=[];for(var i=0;i<NC;i++)tr.push('');
    tr[0]='衛生福利部臺南醫院  A1  病房約束一覽表'; // A-Y(col0-24)合併
    tr[25]=rocYear+'年'+p2.m+'月'; // Z-AB(col25-27)合併
    ws_data.push(tr);

    // 29欄: col0-28, 最後欄(28)=呼吸器
    ws_data.push(['編號','床號','病歷號','姓名','性別','','年齡（歲）','','','診斷','約束方式','是否為當月新增','件數','持續時間（小時）','','','','開始日期','結束日期','約束總時數','約束結束原因','約束開始時間','','','約束原因','','','','呼吸器']);
    ws_data.push(['','','','','','','','','','','','','','','','','','','','','','','','','','','','','']);
    ws_data.push(['','','','','','','','','','','','','','','','','','','','','','白班','小夜','大夜','跌倒危險','協助治療','預防拔管','行為紊亂','','']);
    ws_data.push(['','','','','男','女','≤50','51-64','≥65','','','','','≤4','≤8','≤24','>24','','','','','08:00-15:59','16:00-23:59','00:00-07:59','','','','','','']);

    var totM=0,totF=0,totA0=0,totA1=0,totA2=0,totD4=0,totD8=0,totD24=0,totDO=0;
    var totSD=0,totSE=0,totSN=0,totR1=0,totR2=0,totR3=0,totR4=0,totH=0;

    rows.forEach(function(r,idx){
      var pat=r.pat;var b=r.block;
      var age=calcAge(pat.birth);
      var isMale=pat.gender==='男';var isFemale=pat.gender==='女';
      var ageGroup=age===''?'':( age<=50?'≤50':(age<=64?'51-64':'≥65'));
      var methodCode=getRestMethodCode(b.methods||[]);
      var isNewThisMonth=false;
      if(b.startTime){var sd=new Date(b.startTime);isNewThisMonth=sd.getFullYear()===p2.y&&(sd.getMonth()+1)===p2.m;}
      var hours=calcRestHours(b.startTime,b.endTime,ym);
      totH+=hours;
      var durCol=hours<=4?'≤4':(hours<=8?'≤8':(hours<=24?'≤24':'>24'));
      var startDisp=b.startTime?b.startTime.replace('T',' ').slice(0,16):'';
      // 顯示一律用真實的開始時間；跨月時數計算邏輯不變（見calcRestHours內部處理）
      var endDisp=b.endTime?b.endTime.replace('T',' ').slice(0,16):'持續約束中';
      var endReason=getRestEndReason(b,pat);
      var shift=getRestShiftCode(b.startTime);
      var reasonMapped=getRestReasonCols(b.reason);
      if(isMale)totM++;if(isFemale)totF++;
      if(ageGroup==='≤50')totA0++;else if(ageGroup==='51-64')totA1++;else if(ageGroup==='≥65')totA2++;
      if(durCol==='≤4')totD4++;else if(durCol==='≤8')totD8++;else if(durCol==='≤24')totD24++;else totDO++;
      if(shift==='白班')totSD++;else if(shift==='小夜')totSE++;else if(shift==='大夜')totSN++;
      if(reasonMapped==='跌倒危險')totR1++;else if(reasonMapped==='協助治療')totR2++;else if(reasonMapped==='預防拔管')totR3++;else if(reasonMapped==='行為紊亂')totR4++;
      ws_data.push([
        idx+1,pat.bed,maskPid(pat.pid),pat.name,
        isMale?1:'',isFemale?1:'',
        ageGroup==='≤50'?1:'',ageGroup==='51-64'?1:'',ageGroup==='≥65'?1:'',
        getFormalDx(pat.dx||''),methodCode,isNewThisMonth?'是':'否',r.pidCount,
        durCol==='≤4'?1:'',durCol==='≤8'?1:'',durCol==='≤24'?1:'',durCol==='>24'?1:'',
        startDisp,endDisp,hours,endReason,
        shift==='白班'?'✓':'',shift==='小夜'?'✓':'',shift==='大夜'?'✓':'',
        reasonMapped==='跌倒危險'?'✓':'',reasonMapped==='協助治療'?'✓':'',reasonMapped==='預防拔管'?'✓':'',reasonMapped==='行為紊亂'?'✓':'',
        '無' // col28=呼吸器
      ]);
    });

    var totalRowIdx=5+rows.length;
    var totalRow=[];for(var i=0;i<NC;i++)totalRow.push('');
    totalRow[0]='總計';totalRow[4]=totM;totalRow[5]=totF;
    totalRow[6]=totA0;totalRow[7]=totA1;totalRow[8]=totA2;
    totalRow[9]='新增件數';totalRow[10]=newCount;totalRow[11]='總件數';totalRow[12]=rows.length;
    totalRow[13]=totD4;totalRow[14]=totD8;totalRow[15]=totD24;totalRow[16]=totDO;
    totalRow[17]='總約束時數：';totalRow[19]=Math.round(totH);
    totalRow[21]=totSD;totalRow[22]=totSE;totalRow[23]=totSN;
    totalRow[24]=totR1;totalRow[25]=totR2;totalRow[26]=totR3;totalRow[27]=totR4;
    totalRow[28]='無'; // col28=呼吸器
    ws_data.push(totalRow);
    ws_data.push([]);
    ws_data.push(['盛行率','','',prevalence,'','1. 約束方式：1. 胸約  2. 手腕約  3. 四肢約  4. 手套約（固定綁於床欄）  5. 磁扣式約束']);
    ws_data.push(['發生率','','',incidence,'','2. 件數：（1）一個病人會有一次或一次以上之件數']);
    ws_data.push(['當月大於一次約束率','','',moreThanOneDayRate,'','   （2）若有一次以上之件數就會有相同件數的開始/結束時間、持續時間、原因等']);
    ws_data.push(['單位住院人日','','',admDays||'','','4. 開始日期：（格式）年/月/日 時 分']);
    ws_data.push(['','','','','','5. 約束結束原因：1. 解除約束  2. 出院  3. 轉床']);
    ws_data.push(['','','','','','6. 盛行率計算公式：單位當月約束總件數/單位當月住院人日。']);
    ws_data.push(['','','','','','7. 發生率計算公式：單位當月新增約束件數/單位當月住院人日。']);
    ws_data.push(['','','','','','8. 是否為當月新增：請以「是」或「否」表示，以區別新案及舊案。']);
    ws_data.push(['','','','','','9. 單位當月住院人日請統一於每月2號跑上月全月之統計報表。']);
    ws_data.push([]);ws_data.push([]);
    // 簽名欄: A-C(0-2)填表人, F-H(5-7)護理長, K-M(10-12)護理督導, R(17)護理主任
    var sigRow=[];for(var i=0;i<NC;i++)sigRow.push('');
    sigRow[0]='填表人';sigRow[5]='護理長';sigRow[10]='護理督導';sigRow[17]='護理主任';
    ws_data.push(sigRow);

    var ws=XLSX.utils.aoa_to_sheet(ws_data);

    for(var c=0;c<NC;c++){var ref=XLSX.utils.encode_cell({r:0,c:c});if(!ws[ref])ws[ref]={v:'',t:'s'};ws[ref].s=tS;}
    for(var r=1;r<=4;r++){for(var c=0;c<NC;c++){var ref=XLSX.utils.encode_cell({r:r,c:c});if(!ws[ref])ws[ref]={v:'',t:'s'};var isY=(c===11)||(c>=21&&c<=27);ws[ref].s=isY?yS:hS;}}
    for(var r=5;r<5+rows.length;r++){for(var c=0;c<NC;c++){var ref=XLSX.utils.encode_cell({r:r,c:c});if(!ws[ref])ws[ref]={v:'',t:'s'};var isYD=(c===11)||(c>=21&&c<=27);ws[ref].s=isYD?ydS:dS;}}
    // 呼吸器欄(col28)表頭和資料列：標楷體加粗
    for(var r=1;r<=4+rows.length+1;r++){var ref=XLSX.utils.encode_cell({r:r,c:28});if(!ws[ref])ws[ref]={v:'',t:'s'};ws[ref].s=dS;}
    for(var c=0;c<NC;c++){var ref=XLSX.utils.encode_cell({r:totalRowIdx,c:c});if(!ws[ref])ws[ref]={v:'',t:'s'};ws[ref].s={fill:{fgColor:{rgb:'FFFF00'}},font:{name:'標楷體',sz:10,bold:true},alignment:{vertical:'center',horizontal:'center',wrapText:true},border:border};}
    for(var r=totalRowIdx+2;r<=totalRowIdx+5;r++){for(var c=0;c<=3;c++){var ref=XLSX.utils.encode_cell({r:r,c:c});if(!ws[ref])ws[ref]={v:'',t:'s'};ws[ref].s={font:{name:'標楷體',sz:10,bold:c===0},alignment:{vertical:'center',horizontal:'center'},border:border};}}
    for(var r=totalRowIdx+2;r<=totalRowIdx+11;r++){for(var c=5;c<NC;c++){var ref=XLSX.utils.encode_cell({r:r,c:c});if(!ws[ref])ws[ref]={v:'',t:'s'};ws[ref].s=nS;}}
    var sigRowIdx=ws_data.length-1;
    var sSnoB={font:{name:'標楷體',sz:20,bold:false},alignment:{horizontal:'center',vertical:'center'}};
    [0,5,10,17].forEach(function(c){
      var ref=XLSX.utils.encode_cell({r:sigRowIdx,c:c});
      if(!ws[ref])ws[ref]={v:ws_data[sigRowIdx][c]||'',t:'s'};
      ws[ref].s=sSnoB;
    });

    ws['!merges']=[
      // 標題：A-Y(col0-24)=表名, Z-AB(col25-27)=月份
      {s:{r:0,c:0},e:{r:0,c:24}},
      {s:{r:0,c:25},e:{r:0,c:27}},
      // 表頭合併
      {s:{r:1,c:0},e:{r:4,c:0}},{s:{r:1,c:1},e:{r:4,c:1}},{s:{r:1,c:2},e:{r:4,c:2}},{s:{r:1,c:3},e:{r:4,c:3}},
      {s:{r:1,c:4},e:{r:3,c:5}},{s:{r:1,c:6},e:{r:3,c:8}},
      {s:{r:1,c:9},e:{r:4,c:9}},{s:{r:1,c:10},e:{r:4,c:10}},{s:{r:1,c:11},e:{r:4,c:11}},{s:{r:1,c:12},e:{r:4,c:12}},
      {s:{r:1,c:13},e:{r:3,c:16}},
      {s:{r:1,c:17},e:{r:4,c:17}},{s:{r:1,c:18},e:{r:4,c:18}},{s:{r:1,c:19},e:{r:4,c:19}},{s:{r:1,c:20},e:{r:4,c:20}},
      {s:{r:1,c:21},e:{r:2,c:23}}, // 約束開始時間
      {s:{r:1,c:24},e:{r:2,c:27}}, // 約束原因(4欄)
      {s:{r:3,c:24},e:{r:4,c:24}},{s:{r:3,c:25},e:{r:4,c:25}},{s:{r:3,c:26},e:{r:4,c:26}},{s:{r:3,c:27},e:{r:4,c:27}},
      {s:{r:1,c:28},e:{r:4,c:28}}, // 呼吸器
      // 合計列
      {s:{r:totalRowIdx,c:0},e:{r:totalRowIdx,c:3}},
      {s:{r:totalRowIdx,c:17},e:{r:totalRowIdx,c:18}},
      // 統計區
      {s:{r:totalRowIdx+2,c:0},e:{r:totalRowIdx+2,c:2}},{s:{r:totalRowIdx+3,c:0},e:{r:totalRowIdx+3,c:2}},
      {s:{r:totalRowIdx+4,c:0},e:{r:totalRowIdx+4,c:2}},{s:{r:totalRowIdx+5,c:0},e:{r:totalRowIdx+5,c:2}},
      // 說明欄
      {s:{r:totalRowIdx+2,c:5},e:{r:totalRowIdx+2,c:NC-1}},{s:{r:totalRowIdx+3,c:5},e:{r:totalRowIdx+3,c:NC-1}},
      {s:{r:totalRowIdx+4,c:5},e:{r:totalRowIdx+4,c:NC-1}},{s:{r:totalRowIdx+5,c:5},e:{r:totalRowIdx+5,c:NC-1}},
      {s:{r:totalRowIdx+6,c:5},e:{r:totalRowIdx+6,c:NC-1}},{s:{r:totalRowIdx+7,c:5},e:{r:totalRowIdx+7,c:NC-1}},
      {s:{r:totalRowIdx+8,c:5},e:{r:totalRowIdx+8,c:NC-1}},{s:{r:totalRowIdx+9,c:5},e:{r:totalRowIdx+9,c:NC-1}},
      {s:{r:totalRowIdx+10,c:5},e:{r:totalRowIdx+10,c:NC-1}},{s:{r:totalRowIdx+11,c:5},e:{r:totalRowIdx+11,c:NC-1}},
      // 簽名列：A-C(0-2), F-H(5-7), K-M(10-12), R單獨(17)
      {s:{r:sigRowIdx,c:0},e:{r:sigRowIdx,c:2}},
      {s:{r:sigRowIdx,c:5},e:{r:sigRowIdx,c:7}},
      {s:{r:sigRowIdx,c:10},e:{r:sigRowIdx,c:12}}
    ];
    ws['!cols']=[
      {wch:4},{wch:9},{wch:9},{wch:10},{wch:4},{wch:4},{wch:6},{wch:6},{wch:6},{wch:14},
      {wch:8},{wch:7},{wch:5},{wch:6},{wch:6},{wch:6},{wch:6},{wch:20},{wch:20},{wch:5},
      {wch:7},{wch:8},{wch:8},{wch:8},{wch:7},{wch:7},{wch:7},{wch:7},{wch:5}
    ];
    ws['!rows']=[{hpt:30},{hpt:28},{hpt:28},{hpt:28},{hpt:36}];

    var wb=XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb,ws,'約束一覽表');
    XLSX.writeFile(wb,'A1病房約束一覽表_'+monthLabel+'.xlsx');
  }

  if(window.XLSX&&window.XLSX.SSF){
    doExport();
  } else {
    var s=document.createElement('script');
    s.src='https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/dist/xlsx.bundle.js';
    s.onload=function(){doExport();};
    document.head.appendChild(s);
  }
}

