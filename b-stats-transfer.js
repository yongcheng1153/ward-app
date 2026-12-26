/* modules/b-stats-transfer.js — B組：每日統計、資料轉移、轉移紀錄
   （由單檔版 index.html 原樣拆出，內容未更動；載入順序見 index.html） */
/* ── DAILY STATS ── */
function calcDailyStats(){
  var beds=B_BEDS.map(function(b){var d=bData[b.id]?Object.assign({},bData[b.id]):{};d.bedType=b.bedType||(b.type==='single'?'單人床':'健保床');return d;});
  var DTUBES=getTubeList();var tubeCounts={};
  DTUBES.forEach(function(t){tubeCounts[t]=0;});
  beds.forEach(function(d){
    (d.tubes||[]).forEach(function(t){
      var cnt=d.tubeExtra&&d.tubeExtra[t]?parseInt(d.tubeExtra[t]):1;
      if(tubeCounts[t]!==undefined)tubeCounts[t]+=cnt;
    });
  });
  var totalTubes=DTUBES.reduce(function(sum,t){return sum+(tubeCounts[t]||0);},0);
  var nckuBeds=beds.filter(function(d){return d.source==='成大';});
  // 各病床別分別計算 (床位別+來源成大)
  var nckuSingle=beds.filter(function(d){return d.bedType==='單人床'&&d.source==='成大';}).length;
  var nckuDouble=beds.filter(function(d){return d.bedType==='雙人床'&&d.source==='成大';}).length;
  var nckuNhi=beds.filter(function(d){return d.bedType==='健保床'&&d.source==='成大';}).length;
  var nckuTotal=nckuSingle+nckuDouble+nckuNhi;
  var nckuNew=nckuBeds.filter(function(d){return d.isNew;}).length;
  // 內科佔床 = 健保床 + 來源OPD或急診
  var innerOccBeds=beds.filter(function(d){return d.bedType==='健保床'&&(d.source==='OPD'||d.source==='急診');}).length;
  // 占床率 = 成大總計 / 總床數設定
  var totalBeds=getTotalBeds();
  var occupancyRate=totalBeds>0?Math.round(nckuTotal/totalBeds*1000)/10:0;
  // 空健保床 = 26 - 成大健保床 - 內科佔床
  var nhiTotal=26; // fixed NHI beds
  var emptyNhi=nhiTotal-nckuNhi-innerOccBeds;
  var cgForeign=0,cgLocal=0;
  var cgNamesSeen=new Set();
  beds.forEach(function(d){
    var details=getCgDetails(d);
    details.forEach(function(cg){
      var c=cg.name;
      if(!c||c==='家屬'||c==='無')return;
      var isForeign=cg.affiliation==='外傭'; // 用隸屬欄位判斷外籍，不論姓名怎麼填
      if(c!=='1對1'&&!isForeign){
        if(cgNamesSeen.has(c))return; // 同名字只算一次（1對1、外籍看護除外，每筆都是不同人）
        cgNamesSeen.add(c);
      }
      if(isForeign)cgForeign++;
      else cgLocal++;
    });
  });
  var cgTotal=cgForeign+cgLocal;
  var deptCounts={};
  beds.forEach(function(d){
    if(d.dept){
      var deptKey=d.dept.includes('-')?d.dept.split('-')[0]:d.dept;
      deptCounts[deptKey]=(deptCounts[deptKey]||0)+1;
    }
  });
  return {tubeCounts:tubeCounts,totalTubes:totalTubes,nckuSingle:nckuSingle,nckuDouble:nckuDouble,nckuNhi:nckuNhi,nckuTotal:nckuTotal,nckuNew:nckuNew,innerOccBeds:innerOccBeds,occupancyRate:occupancyRate,emptyNhi:emptyNhi,cgForeign:cgForeign,cgLocal:cgLocal,cgTotal:cgTotal,deptCounts:deptCounts};
}

function renderBDaily(){
  var el=document.getElementById('bDailyStats');
  if(!el)return;
  var s=calcDailyStats();

  function section(icon,title,color,body){
    return '<div style="background:#fff;border:1px solid #e2e8f0;border-top:4px solid '+color+';border-radius:10px;padding:18px 20px;margin-bottom:14px;box-shadow:0 2px 8px rgba(0,0,0,.07);">'
      +'<div style="font-size:15px;font-weight:800;color:'+color+';margin-bottom:14px;display:flex;align-items:center;gap:8px;">'
      +icon+'<span>'+title+'</span></div>'+body+'</div>';
  }

  function chip(label,val,primary){
    var bg=primary?'#dbeafe':'#f8fafc';
    var border=primary?'#93c5fd':'#e2e8f0';
    var col=primary?'#1d4ed8':'#374151';
    return '<div style="display:inline-flex;flex-direction:column;align-items:center;background:'+bg+';border:1px solid '+border+';border-radius:8px;padding:10px 16px;min-width:80px;margin:4px;">'
      +'<span style="font-size:11px;color:#64748b;font-weight:600;margin-bottom:3px;">'+label+'</span>'
      +'<span style="font-size:22px;font-weight:800;color:'+col+';">'+val+'</span></div>';
  }

  var h='';

  // ── 管路明細 ──
  var tubeBody='<div style="display:flex;flex-wrap:wrap;gap:6px;">';
  getTubeList().forEach(function(t){
    var cnt=s.tubeCounts[t]||0;
    var active=cnt>0;
    tubeBody+='<div style="display:inline-flex;align-items:center;gap:6px;padding:6px 14px;background:'+(active?'#eff6ff':'#f8fafc')+';border:1px solid '+(active?'#93c5fd':'#e2e8f0')+';border-radius:20px;font-size:12px;font-weight:'+(active?'700':'400')+';color:'+(active?'#1d4ed8':'#9ca3af')+';"><span>'+t+'</span><span style="background:'+(active?'#1d4ed8':'#e2e8f0')+';color:#fff;border-radius:10px;padding:1px 7px;font-size:11px;">'+cnt+'</span></div>';
  });
  tubeBody+='<div style="display:inline-flex;align-items:center;gap:6px;padding:6px 14px;background:#fef3c7;border:1px solid #fcd34d;border-radius:20px;font-size:12px;font-weight:800;color:#92400e;"><span>合計</span><span style="background:#d97706;color:#fff;border-radius:10px;padding:1px 7px;font-size:11px;">'+s.totalTubes+'</span></div>';
  tubeBody+='</div>';
  h+=section('🔬','管路明細','#2563eb',tubeBody);

  // ── 成大床位統計 ──
  var nckuBody='<div style="display:flex;flex-wrap:wrap;">';
  [{l:'單人床',v:s.nckuSingle},{l:'雙人床',v:s.nckuDouble},{l:'健保床',v:s.nckuNhi},{l:'總計',v:s.nckuTotal},{l:'新病人數',v:s.nckuNew},{l:'內科佔床',v:s.innerOccBeds},{l:'占床率',v:s.occupancyRate+'%'},{l:'空健保床',v:s.emptyNhi}].forEach(function(item){
    nckuBody+=chip(item.l,item.v,item.l==='總計'||item.l==='占床率');
  });
  nckuBody+='</div>';
  h+=section('🏥','成大床位統計','#16a34a',nckuBody);

  // ── 照顧者性質統計 ──
  var cgBody='<div style="display:flex;flex-wrap:wrap;">';
  [{l:'總計',v:s.cgTotal},{l:'本籍',v:s.cgLocal},{l:'外籍',v:s.cgForeign}].forEach(function(item){
    cgBody+=chip(item.l,item.v,item.l==='總計');
  });
  cgBody+='<div style="font-size:11px;color:#94a3b8;align-self:flex-end;padding:4px 8px;">家屬、無 不計入</div>';
  cgBody+='</div>';
  h+=section('👤','照顧者性質統計','#7c3aed',cgBody);

  // ── 科別統計 ──
  var deptBody='<div style="display:flex;flex-wrap:wrap;gap:6px;">';
  getDeptBList().forEach(function(d){
    var cnt=s.deptCounts[d]||0;
    var active=cnt>0;
    deptBody+='<div style="padding:5px 14px;background:'+(active?'#f0fdf4':'#f8fafc')+';border:1px solid '+(active?'#86efac':'#e2e8f0')+';border-radius:20px;font-size:12px;font-weight:'+(active?'700':'400')+';color:'+(active?'#15803d':'#9ca3af')+';"><span>'+d+'</span><span style="margin-left:6px;background:'+(active?'#16a34a':'#e2e8f0')+';color:#fff;border-radius:10px;padding:1px 7px;font-size:11px;">'+cnt+'</span></div>';
  });
  deptBody+='</div>';
  h+=section('🏷️','科別統計','#0891b2',deptBody);

  el.innerHTML=h;
}

/* ── FILL TRANSFER DAY SELECTOR ── */
function initBDaySelector(){
  var sel=document.getElementById('b_transfer_day');
  if(!sel)return;
  var m=ls(KEY_MONTH);
  if(!m){sel.innerHTML='<option value="">請先設定月份</option>';return;}
  var parts=m.split('-');
  var year=parseInt(parts[0]),month=parseInt(parts[1]);
  var days=new Date(year,month,0).getDate();
  var opts='<option value="">選日期</option>';
  for(var d=1;d<=days;d++) opts+='<option value="'+d+'">'+d+'號</option>';
  sel.innerHTML=opts;
}

/* ── DATA TRANSFER ── */
function doTransfer(){
  var dayEl=document.getElementById('b_transfer_day');
  var day=dayEl?dayEl.value:'';
  if(!day){alert('請先選擇轉移日期');return;}

  var now=new Date();
  var weekNames=['日','一','二','三','四','五','六'];
  var todayStr=(now.getMonth()+1)+'/'+now.getDate()+' 星期'+weekNames[now.getDay()];
  showConfirm('今日是 '+todayStr+'，你確定要轉移資料到 '+day+' 號嗎？', function(ok){
    if(!ok)return;
    bLog=getBLog();
    if(bLog[day]){
      showConfirm(day+' 號已有資料，是否覆蓋？', function(ok2){
        if(!ok2)return;
        performTransfer(day);
      });
      // Override button labels
      setTimeout(function(){
        var btns=document.querySelectorAll('#confirmOverlay button');
        if(btns[0])btns[0].textContent='我考慮一下';
        if(btns[1])btns[1].textContent='我心意已決';
      },10);
    } else {
      performTransfer(day);
    }
  });
}

function performTransfer(day){
  var s=calcDailyStats();
  // 「無」不用轉移到月結資料，避免污染管路統計表的「其他」欄位（其他欄位是留給填表者自己填寫）
  var tubeSnapshot={};
  Object.keys(s.tubeCounts).forEach(function(t){
    if(t==='無')return;
    tubeSnapshot[t]=s.tubeCounts[t];
  });
  bLog[day]={
    tube:tubeSnapshot, totalTubes:s.totalTubes,
    ncku:{single:s.nckuSingle,double:s.nckuDouble,nhi:s.nckuNhi,total:s.nckuTotal,newPatient:s.nckuNew,innerOcc:s.innerOccBeds,occupancy:s.occupancyRate,emptyNhi:s.emptyNhi},
    caregiver:{total:s.cgTotal,local:s.cgLocal,foreign:s.cgForeign},
    dept:s.deptCounts,
    timestamp:new Date().toLocaleString('zh-TW'),
  };
  saveBLog();
  B_BEDS.forEach(function(b){if(bData[b.id])bData[b.id].isNew=false;});
  saveBData(); renderBTable();
  showConfirm(day+' 號資料已轉移完成！',function(){
    showTransferReminder();
  });
}
function showTransferReminder(){
  var cm=document.getElementById('confirmMsg');
  if(cm)cm.innerHTML='請記得填寫<br><span style="font-size:19px;">「護理實數表」、「P槽照顧者名單」</span>';
  var okBtn=document.getElementById('confirmOkBtn'); if(okBtn)okBtn.textContent='我知道了';
  document.getElementById('confirmOverlay').style.display='flex';
  _confirmCallback=function(){};
}

/* ── RENDER TRANSFER LOGS ── */
function getMonthlyTitle(suffix){
  var m=ls(KEY_MONTH)||'';
  var label=m?m.replace('-','年')+'月':'本月';
  return 'A1病房'+label+suffix;
}
function renderBLog(type){
  bLog=getBLog();
  var days=Object.keys(bLog).sort(function(a,b){return parseInt(a)-parseInt(b);});
  var m=ls(KEY_MONTH)||'';
  var mParts=m.split('-');
  var maxDay=m?new Date(parseInt(mParts[0]),parseInt(mParts[1]),0).getDate():31;
  var titleMap={
    tube:'A1病房'+(m?m.replace('-','年')+'月':'本月')+'管路統計表',
    ncku:'A1合作病房'+(m?m.replace('-','年')+'月':'本月')+'病患入住人數登入表',
    caregiver:'A1病房'+(m?m.replace('-','年')+'月':'本月')+'照顧服務員登記表',
    dept:'A1病房'+(m?m.replace('-','年')+'月':'本月')+'各科住院人數登記表',
    nursing:'A1病房'+(m?m.replace('-','年')+'月':'本月')+'護理時數表',
  };
  var pane=document.getElementById('bpane-'+type);
  var allDays=[];
  for(var d=1;d<=maxDay;d++) allDays.push(String(d));
  var isEdit=bLogEditMode[type]||false;

  var thS='background:#1d4ed8;color:#fff;padding:7px 10px;border:1px solid #1e40af;font-size:11px;font-weight:700;text-align:center;white-space:nowrap;letter-spacing:.3px;';
  var tdS='padding:5px 10px;border:1px solid #e2e8f0;text-align:center;font-size:12px;background:#fff;';
  var tdA='padding:5px 10px;border:1px solid #e2e8f0;text-align:center;font-size:12px;background:#f0f9ff;';
  var tdD='padding:5px 10px;border:1px solid #93c5fd;text-align:center;font-size:12px;font-weight:700;background:#dbeafe;color:#1d4ed8;';
  var tdR='padding:5px 10px;border:1px solid #fca5a5;text-align:center;font-size:12px;font-weight:800;color:#dc2626;background:#fee2e2;';

  function cell(val,day,field,alt){
    var s=alt?tdA:tdS;
    if(isEdit){
      return '<td style="'+s+'"><input type="number" value="'+(val||0)+'" min="0" style="width:50px;padding:2px 4px;border:1px solid #93c5fd;border-radius:4px;font-size:12px;text-align:center;" onchange="saveBLogCell(\''+type+'\',\''+day+'\',\''+field+'\',this.value);"></td>';
    }
    return '<td style="'+s+'">'+(val!==undefined&&val!==null&&val!==''?val:'')+'</td>';
  }

  var h='<div class="content"><div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;padding-bottom:10px;border-bottom:2px solid #e2e8f0;">'
    +'<div style="font-size:19px;font-weight:700;">'+titleMap[type]+'</div>'
    +'<button class="btn '+(isEdit?'btn-primary':'btn-success')+'" onclick="toggleBLogEdit(\''+type+'\')">'
    +(isEdit?'✅ 儲存完成':'✏️ 編輯')+'</button></div>';

  if(type==='tube'){
    var coreT=TUBE_LIST.slice();
    var displayCols=coreT.concat(['其他']); // 其他：讓填表者自行手動輸入的欄位，不再自動加總
    h+='<div class="table-wrap" style="overflow-x:auto;"><table class="btransfer-table"><thead><tr>';
    h+='<th style="'+thS+'">日期</th>';
    displayCols.forEach(function(t){h+='<th style="'+thS+'">'+t+'</th>';});
    h+='<th style="'+thS+';background:#fca5a5;">總計</th></tr></thead><tbody>';
    var colSumT={};displayCols.forEach(function(t){colSumT[t]=0;});
    var grandT=0;
    allDays.forEach(function(d,ri){
      var rec=bLog[d];var rowSum=0;
      h+='<tr><td style="'+tdD+'">'+d+'</td>';
      displayCols.forEach(function(col){
        var val=rec&&rec.tube&&rec.tube[col]!==undefined?rec.tube[col]:0;
        rowSum+=val;colSumT[col]+=val;
        h+=cell(rec?val:'',d,col,ri%2===1);
      });
      grandT+=rowSum;
      h+='<td style="'+tdR+'">'+(rowSum||'')+'</td></tr>';
    });
    h+='<tr><td style="'+tdD+'">總計</td>';
    displayCols.forEach(function(col){h+='<td style="'+tdS+';font-weight:700;">'+colSumT[col]+'</td>';});
    h+='<td style="'+tdR+'">'+grandT+'</td></tr>';
    h+='</tbody></table></div>';

  } else if(type==='ncku'){
    var cols=['單人床','雙人床','健保床','總計','新病人數','內科佔床','占床率','空健保床'];
    var fieldMap={'單人床':'single','雙人床':'double','健保床':'nhi','總計':'total','新病人數':'newPatient','內科佔床':'innerOcc','占床率':'occupancy','空健保床':'emptyNhi'};
    h+='<div class="table-wrap"><table class="btransfer-table"><thead><tr>';
    h+='<th style="'+thS+'">日期/人數</th>';
    cols.forEach(function(c){h+='<th style="'+thS+'">'+c+'</th>';});
    h+='</tr></thead><tbody>';
    var colSum={};cols.forEach(function(c){colSum[c]=0;});
    var dayCount=0;
    allDays.forEach(function(d,ri){
      var rec=bLog[d];
      var vals={};
      cols.forEach(function(c){
        var f=fieldMap[c];
        vals[c]=rec&&rec.ncku&&rec.ncku[f]!==undefined?rec.ncku[f]:0;
      });
      var hasData=rec&&rec.ncku;
      if(hasData)dayCount++;
      h+='<tr><td style="'+tdD+'">'+d+'</td>';
      cols.forEach(function(c){
        if(!hasData){h+='<td style="'+(ri%2?tdA:tdS)+'"></td>';return;}
        if(c==='占床率'){h+='<td style="'+(ri%2?tdA:tdS)+'">'+(vals[c]||0)+'%</td>';colSum[c]+=parseFloat(vals[c])||0;return;}
        colSum[c]+=(typeof vals[c]==='number'?vals[c]:parseFloat(vals[c])||0);
        h+=cell(vals[c],d,fieldMap[c],ri%2===1);
      });
      h+='</tr>';
    });
    // Summary row
    h+='<tr><td style="'+tdD+'">統計</td>';
    cols.forEach(function(c){
      if(c==='占床率'){
        var avg=dayCount>0?Math.round(colSum[c]/dayCount*10)/10:0;
        h+='<td style="'+tdS+';font-weight:700;">'+avg+'%<div style="font-size:9px;color:var(--text-muted);">平均占床率</div></td>';
      } else if(c==='空健保床'){
        var avg2=dayCount>0?Math.round(colSum[c]/dayCount*10)/10:0;
        h+='<td style="'+tdS+';font-weight:700;">'+avg2+'<div style="font-size:9px;color:var(--text-muted);">平均空健保床</div></td>';
      } else {
        h+='<td style="'+tdS+';font-weight:700;">'+colSum[c]+'</td>';
      }
    });
    h+='</tr></tbody></table></div>';

  } else if(type==='caregiver'){
    var cgCols=['總計','本籍','外籍'];
    var cgFieldMap={'總計':'total','本籍':'local','外籍':'foreign'};
    h+='<div class="table-wrap"><table class="btransfer-table"><thead><tr>';
    h+='<th style="'+thS+'">日期</th>';
    cgCols.forEach(function(c){h+='<th style="'+thS+'">'+c+'</th>';});
    h+='</tr></thead><tbody>';
    var cgSum={};cgCols.forEach(function(c){cgSum[c]=0;});
    allDays.forEach(function(d,ri){
      var rec=bLog[d];
      h+='<tr><td style="'+tdD+'">'+d+'</td>';
      cgCols.forEach(function(c){
        var val=rec&&rec.caregiver&&rec.caregiver[cgFieldMap[c]]!==undefined?rec.caregiver[cgFieldMap[c]]:0;
        if(rec&&rec.caregiver)cgSum[c]+=val;
        if(!rec||!rec.caregiver){h+='<td style="'+(ri%2?tdA:tdS)+'"></td>';return;}
        h+=cell(val,d,cgFieldMap[c],ri%2===1);
      });
      h+='</tr>';
    });
    h+='<tr><td style="'+tdD+'">總計</td>';
    cgCols.forEach(function(c){h+='<td style="'+tdS+';font-weight:700;">'+cgSum[c]+'</td>';});
    h+='</tr></tbody></table></div>';

  } else if(type==='dept'){
    var LOG_DEPTS=getDeptBList();
    h+='<div class="table-wrap" style="overflow-x:auto;"><table class="btransfer-table"><thead><tr>';
    h+='<th style="'+thS+'">科別</th>';
    allDays.forEach(function(d){h+='<th style="'+thS+'">'+d+'</th>';});
    h+='<th style="'+thS+';background:#fca5a5;">合計</th></tr></thead><tbody>';
    var dColTotals={};allDays.forEach(function(d){dColTotals[d]=0;});
    var dGrand=0;
    LOG_DEPTS.forEach(function(dept,ri){
      var rowSum=0;
      h+='<tr><td style="'+tdD+'">'+dept+'</td>';
      allDays.forEach(function(d){
        var rec=bLog[d];
        var val=rec&&rec.dept&&rec.dept[dept]!==undefined?rec.dept[dept]:0;
        if(rec&&rec.dept)rowSum+=val;
        dColTotals[d]+=(rec&&rec.dept?val:0);
        if(!rec||!rec.dept){h+='<td style="'+(ri%2?tdA:tdS)+'"></td>';return;}
        h+=cell(val,d,dept,ri%2===1);
      });
      dGrand+=rowSum;
      h+='<td style="'+tdR+'">'+rowSum+'</td></tr>';
    });
    h+='<tr><td style="'+tdD+'">總計</td>';
    allDays.forEach(function(d){h+='<td style="'+tdS+';font-weight:700;">'+(dColTotals[d]||'')+'</td>';});
    h+='<td style="'+tdR+'">'+dGrand+'</td></tr>';
    h+='<tr><td style="'+tdD+'">備註</td>';
    allDays.forEach(function(d){
      var rec=bLog[d];
      var note=rec&&rec.deptNote&&rec.deptNote[d]?rec.deptNote[d]:'';
      if(isEdit){h+='<td style="'+tdS+'"><input type="text" value="'+note+'" style="width:100%;padding:2px 4px;border:1px solid #93c5fd;border-radius:4px;font-size:11px;" onchange="saveBLogNote(\x27dept\x27,\x27'+d+'\x27,this.value)"></td>';}
      else{h+='<td style="'+tdS+'">'+note+'</td>';}
    });
    h+='<td style="'+tdS+'"></td></tr>';
    h+='</tbody></table></div>';

  }

  h+='</div>';
  pane.innerHTML=h;
}

/* ── INIT B on tab switch ── */
var _origShowTab=showTab;
showTab=function(t){
  _origShowTab(t);
  if(t==='b'){
    initBData();
    initBDaySelector();
    showBTab('overview');
  }
};


