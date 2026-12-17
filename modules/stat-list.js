/* modules/stat-list.js — PDF、統計清單彈窗
   （由單檔版 index.html 原樣拆出，內容未更動；載入順序見 index.html） */
/* ── PDF ── */




/* ── STAT LIST MODAL ── */
function getMonthLabel(){var m=ls(KEY_MONTH)||'';return m?m.replace('-','年')+'月':'本月';}
const LIST_CFG={
  fall:{icon:'🚶',titleFn:function(){return 'A1病房'+getMonthLabel()+'跌倒評估高危險名單';},color:'#ef4444'},
  dnr: {icon:'📋',titleFn:function(){return 'A1病房'+getMonthLabel()+'DNR病患名單';},color:'#8b5cf6'},
  iso: {icon:'🦠',titleFn:function(){return 'A1病房'+getMonthLabel()+'接觸隔離病患紀錄';},color:'#0891b2'},
  rest:{icon:'🔗',titleFn:function(){return 'A1病房'+getMonthLabel()+'約束使用清單';},color:'#f59e0b'},
  wound:{icon:'🩹',titleFn:function(){return '壓瘡名單';},color:'#ec4899'},
  dc:  {icon:'🚪',titleFn:function(){return 'A1病房'+getMonthLabel()+'出院準備服務登錄清單';},color:'#16a34a'}
};

var KEY_DC_CHECK='ward_dc_check';
function getDcCheck(pid){
  try{var d=JSON.parse(ls(KEY_DC_CHECK)||'{}');return !!d[pid];}catch(e){return false;}
}
function saveDcCheck(pid,val){
  try{var d=JSON.parse(ls(KEY_DC_CHECK)||'{}');if(val)d[pid]=1;else delete d[pid];lsSet(KEY_DC_CHECK,JSON.stringify(d));}catch(e){}
}
function openListModal(field){
  const cfg=LIST_CFG[field];
  const list=patients.filter(function(p){return p[field];});
  list.sort(function(a,b){if(!!a.discharge!==!!b.discharge)return a.discharge?1:-1;return a.bed.localeCompare(b.bed,undefined,{numeric:true,sensitivity:'base'});});
  document.getElementById('listModalIcon').textContent=cfg.icon;
  document.getElementById('listModalTitle').textContent=cfg.titleFn();
  document.getElementById('listModalSub').textContent='在院 '+list.filter(function(p){return !p.discharge;}).length+' 位 ／ 已出院 '+list.filter(function(p){return p.discharge;}).length+' 位';
  document.getElementById('listModalHeader').style.background=cfg.color;
  document.getElementById('listModalBody').innerHTML=buildListTable(field,list);
  document.getElementById('listModalOverlay').classList.add('open');
}
function closeListModal(){document.getElementById('listModalOverlay').classList.remove('open');}
function bedDisp(p){
  const prev=p.prevBeds&&p.prevBeds.length?'<div style="font-size:10px;color:#94a3b8;">曾：'+p.prevBeds.join('→')+'</div>':'';
  return '<div style="font-weight:700;color:#1d4ed8;">'+p.bed+'</div>'+prev;
}
function buildListTable(field,list){
  if(!list.length)return '<div style="text-align:center;padding:32px;color:#94a3b8;">目前無資料</div>';
  const chk=function(v2){return v2?'<span style="color:#16a34a;font-weight:700;font-size:16px;">✓</span>':'';};
  let h='';
  if(field==='fall'){
    // Sort: cases with caseDate (resolved) go last like discharged
    var fallList=list.slice().sort(function(a,b){
      var aD=a.details&&a.details.fall||{};var bD=b.details&&b.details.fall||{};
      var aResolved=!!(a.discharge||aD.caseDate);var bResolved=!!(b.discharge||bD.caseDate);
      if(aResolved!==bResolved)return aResolved?1:-1;
      return a.bed.localeCompare(b.bed,undefined,{numeric:true,sensitivity:'base'});
    });
    h='<table><thead><tr><th>床號</th><th>病例號</th><th>姓名</th><th>入院日期</th><th>入A1</th><th>出院日期</th><th>結案日期</th><th>當月住院天數</th><th>備註</th></tr></thead><tbody>';
    fallList.forEach(function(p){
      var d=p.details&&p.details.fall||{};
      var isResolved=!!(p.discharge||d.caseDate);
      // 當月住院天數：只計算當月份的天數
      var stayDays='—';
      (function(){
        var monthStr=ls(KEY_MONTH)||''; // e.g. "2026-06"
        if(!monthStr)return;
        var parts=monthStr.split('-');
        var mYear=parseInt(parts[0]),mMonth=parseInt(parts[1]);
        // 結束時間：已出院者用出院日期（不計入當天）；否則用結案日期（頭尾皆計算）
        var isDischarged=!!p.discharge;
        var endDateStr=isDischarged?p.discharge:(d.caseDate||'');
        if(!endDateStr)return;
        var endDate=new Date(endDateStr.replace(/\//g,'-'));
        if(isNaN(endDate))return;
        // 開始時間：當月第一天 vs 入A1 取較晚者
        var monthStart=new Date(mYear,mMonth-1,1); // 當月第一天
        var admit_a1Str=p.admit_a1||'';
        if(!admit_a1Str)return;
        var admitDate=new Date(admit_a1Str.replace(/\//g,'-'));
        if(isNaN(admitDate))return;
        var startDate=admitDate>monthStart?admitDate:monthStart;
        if(endDate<startDate)return;
        var dayCount=Math.round((endDate-startDate)/(1000*60*60*24))+(isDischarged?0:1);
        if(dayCount>0)stayDays=dayCount+'天';
      })();
      h+='<tr style="'+(isResolved?'background:#f1f5f9;color:#94a3b8;':'')+'">'
        +'<td>'+bedDisp(p)+'</td><td>'+(p.pid||'—')+'</td><td>'+p.name+'</td>'
        +'<td>'+(p.admit||'—')+'</td><td>'+(p.admit_a1||'—')+'</td>'
        +'<td>'+(p.discharge||'—')+'</td><td>'+(d.caseDate||'—')+'</td>'
        +'<td>'+stayDays+'</td>'
        +'<td style="text-align:left;max-width:160px;white-space:normal;">'+(d.note||'—')+'</td>'
        +'</tr>';
    });
    h+='</tbody></table>';
  } else if(field==='dnr'){
    h='<table><thead><tr><th>床號</th><th>病例號</th><th>姓名</th><th>入院日期</th><th>入A1</th><th>出院日期</th><th>本院簽立</th><th>預立安寧</th><th>全拒</th><th>院宣</th><th>藥物</th><th>壓胸</th><th>電擊</th><th>插管</th></tr></thead><tbody>';
    list.forEach(function(p){const d=p.details&&p.details.dnr||{};var palliDisp=d.palliDate||(d.palliNoDate?'✓（無日期）':'—');h+='<tr class="'+(p.discharge?'discharged':'')+'"><td>'+bedDisp(p)+'</td><td>'+(p.pid||'—')+'</td><td>'+p.name+'</td><td>'+(p.admit||'—')+'</td><td>'+(p.admit_a1||'—')+'</td><td>'+(p.discharge||'—')+'</td><td>'+(d.signDate||'—')+'</td><td>'+palliDisp+'</td><td>'+chk(d.fullRefuse)+'</td><td>'+chk(d.hospDecl)+'</td><td>'+chk(d.noMed)+'</td><td>'+chk(d.noCPR)+'</td><td>'+chk(d.noDefib)+'</td><td>'+chk(d.noIntub)+'</td></tr>';});
    h+='</tbody></table>';
  } else if(field==='iso'){
    h='<table><thead><tr><th>床號</th><th>病例號</th><th>姓名</th><th>入院日期</th><th>入A1</th><th>看護</th><th>出院日期</th><th>#</th><th>隔離日期</th><th>檢體</th><th>菌種</th><th>解/轉</th><th>解/轉日期</th></tr></thead><tbody>';
    list.forEach(function(p,ri){
      var d=p.details&&p.details.iso||{};var blocks=d.isoBlocks||[];
      var isExternal=p.dischargeExt==='外轉';
      if(!blocks.length){
        h+='<tr class="'+(p.discharge?'discharged':'')+'"><td>'+bedDisp(p)+'</td><td>'+(p.pid||'—')+'</td><td>'+p.name+'</td><td>'+(p.admit||'—')+'</td><td>'+(p.admit_a1||'—')+'</td><td>'+(p.nurse||'—')+'</td><td>'+(p.discharge||'—')+'</td><td colspan="6" style="color:#94a3b8;">—</td></tr>';
      } else {
        // 整列顏色規則（單純化）：
        // 1. 有出院日期 → 整列灰色
        // 2. 每筆都有解除日期 → 整列綠色
        // 3. 其他 → 不變色
        var isDischarged=!!p.discharge;
        var allResolved=!isDischarged&&blocks.every(function(b){
          return b.resolveDate&&b.resolveDate.trim();
        });
        var rowStyle=isDischarged?'background:#f1f5f9;color:#94a3b8;'
          :(allResolved?'background:#dcfce7;color:#16a34a;':'');

        blocks.forEach(function(b,i){
          var hasResolve=b.resolveDate&&b.resolveDate.trim();
          var resolveLabel='';var resolveDate='';
          if(hasResolve){resolveLabel='<span class="resolved-chip">解</span>';resolveDate=b.resolveDate;}
          else if(isExternal&&p.discharge){resolveLabel='<span class="pill-tag" style="background:#fde68a;color:#92400e;">轉</span>';resolveDate=p.discharge;}

          h+='<tr style="'+rowStyle+'">'
            +(i===0
              ?'<td rowspan="'+blocks.length+'" style="'+rowStyle+'">'+bedDisp(p)+'</td>'
               +'<td rowspan="'+blocks.length+'" style="'+rowStyle+'">'+(p.pid||'—')+'</td>'
               +'<td rowspan="'+blocks.length+'" style="'+rowStyle+'">'+p.name+'</td>'
               +'<td rowspan="'+blocks.length+'" style="'+rowStyle+'">'+(p.admit||'—')+'</td>'
               +'<td rowspan="'+blocks.length+'" style="'+rowStyle+'">'+(p.admit_a1||'—')+'</td>'
               +'<td rowspan="'+blocks.length+'" style="'+rowStyle+'">'+(p.nurse||'—')+'</td>'
               +'<td rowspan="'+blocks.length+'" style="'+rowStyle+'">'+(p.discharge||'—')+'</td>'
              :'')
            +'<td>'+(i+1)+'</td>'
            +'<td>'+(b.date||'—')+'</td>'
            +'<td>'+(b.specimen||'—')+'</td>'
            +'<td>'+(b.bacteria||'—')+'</td>'
            +'<td>'+(resolveLabel||'—')+'</td>'
            +'<td>'+(resolveDate?'<span class="resolved-chip">'+resolveDate+'</span>':'—')+'</td>'
            +'</tr>';
        });
      }
    });h+='</tbody></table>';
  } else if(field==='rest'){
    h='<table><thead><tr><th>床號</th><th>病例號</th><th>姓名</th><th>入院日期</th><th>年齡</th><th>診斷</th><th>出院日期</th><th>約束方式</th><th>預防原因</th><th>開始時間</th><th>結束時間</th></tr></thead><tbody>';
    list.forEach(function(p){
      const d=p.details&&p.details.rest||{};const age=calcAge(p.birth);
      const blocks=d.restBlocks||[];
      if(!blocks.length){
        h+='<tr class="'+(p.discharge?'discharged':'')+'"><td>'+bedDisp(p)+'</td><td>'+(p.pid||'—')+'</td><td>'+p.name+'</td><td>'+(p.admit||'—')+'</td><td>'+(age?age+'歲':'—')+'</td><td>'+(p.dx||'—')+'</td><td>'+(p.discharge||'—')+'</td><td>—</td><td>—</td><td>—</td><td>—</td></tr>';
      } else {
        blocks.forEach(function(b,bi){
          const methods=(b.methods||[]).map(function(m){return '<span class="pill-tag">'+m+'</span>';}).join(' ');
          const needsEnd=p.discharge&&(!b.endTime||b.endTime==='');
          h+='<tr class="'+(p.discharge?'discharged':'')+'">'
            +(bi===0?'<td rowspan="'+blocks.length+'">'+bedDisp(p)+'</td><td rowspan="'+blocks.length+'">'+(p.pid||'—')+'</td><td rowspan="'+blocks.length+'">'+p.name+'</td><td rowspan="'+blocks.length+'">'+(p.admit||'—')+'</td><td rowspan="'+blocks.length+'">'+(age?age+'歲':'—')+'</td><td rowspan="'+blocks.length+'">'+(p.dx||'—')+'</td><td rowspan="'+blocks.length+'">'+(p.discharge||'—')+'</td>':'')
            +'<td><div class="pill-display">'+(methods||'—')+'</div></td>'
            +'<td>'+(b.reason||'—')+'</td>'
            +'<td>'+(b.startTime||'—')+'</td>'
            +'<td style="'+(needsEnd?'color:#d97706;font-weight:700;':'')+'">'+(b.endTime||(needsEnd?'⚠️ 待填':'—'))+'</td></tr>';
        });
      }
    });h+='</tbody></table>';
  } else if(field==='wound'){
    h='<table style="width:100%;border-collapse:collapse;"><thead><tr>'
      +'<th style="min-width:100px;">病人資料</th>'
      +'<th style="min-width:80px;">診斷</th>'
      +'<th style="min-width:60px;">看護</th>'
      +'<th style="min-width:80px;white-space:normal;text-align:center;">入院/入A1<br>出院</th>'
      +'<th style="min-width:120px;text-align:center;">危險因子</th>'
      +'<th style="min-width:160px;text-align:center;">傷口狀況</th>'
      +'</tr></thead><tbody>';
    list.forEach(function(p){
      var d=p.details&&p.details.wound||{};
      var age=calcAge(p.birth);var gender=p.gender||'';
      var isDis=!!p.discharge;
      var baseStyle=isDis?'background:#f1f5f9;color:#94a3b8;':'';
      var patInfo='<div style="font-weight:700;color:#1d4ed8;">'+bedDisp(p)+'</div>'
        +'<div style="font-weight:700;font-size:13px;">'+p.name+'</div>'
        +'<div style="font-size:11px;color:#64748b;">'+p.pid+'</div>'
        +'<div style="font-size:11px;color:#64748b;">'+(gender||'')+(age?'・'+age+'歲':'')+'</div>';
      var blocks=d.woundBlocks&&d.woundBlocks.length?d.woundBlocks:[d];
      var rowCount=blocks.length;
      var allEnded=blocks.every(function(b){return !!(b.endDate&&b.endDate.trim());});
      blocks.forEach(function(b,bi){
        var risks=(b.riskFactors&&b.riskFactors.length)
          ?b.riskFactors.map(function(r){return '<div style="white-space:nowrap;margin-bottom:2px;"><span class="pill-tag">'+r+'</span></div>';}).join('')
          :'—';
        var hasEnd=!!(b.endDate&&b.endDate.trim());
        // rowStyle：有結案日期的筆變灰；否則跟隨baseStyle
        var rowStyle=hasEnd?'background:#f1f5f9;color:#94a3b8;':baseStyle;
        var noteHtml=(b.note||'—').replace(/\n/g,'<br>');
        if(hasEnd)noteHtml+='<div style="color:#dc2626;font-weight:600;margin-top:4px;">'+b.endDate+' 結案</div>';
        // 第三行：有結案日期 → 顯示結束日期（不論病人是否已出院）；否則沿用出院日期
        var thirdLine=hasEnd
          ?'<div style="font-size:12px;color:#dc2626;font-weight:600;">'+b.endDate+'</div>'
          :'<div style="font-size:12px;color:'+(p.discharge?'#dc2626':'#94a3b8')+';font-weight:'+(p.discharge?'600':'400')+';">'+(p.discharge||'—')+'</div>';
        var dateInfo='<div style="font-size:12px;">'+(p.admit||'—')+'</div>'
          +'<div style="font-size:11px;color:#64748b;">'+(p.admit_a1||'—')+'</div>'
          +thirdLine;
        h+='<tr style="'+rowStyle+'">';
        if(bi===0){
          // 基本欄只在allEnded或出院時變灰，否則維持白底
          var patStyle=(allEnded||isDis)?'background:#f1f5f9;color:#94a3b8;':'background:#fff;color:inherit;';
          h+='<td style="padding:8px 6px;vertical-align:top;'+patStyle+'" rowspan="'+rowCount+'">'+patInfo+'</td>'
            +'<td style="padding:8px 6px;vertical-align:top;'+patStyle+'" rowspan="'+rowCount+'">'+(p.dx||'—')+'</td>'
            +'<td style="padding:8px 6px;vertical-align:top;text-align:center;'+patStyle+'" rowspan="'+rowCount+'">'+(p.nurse||'—')+'</td>';
        }
        h+='<td style="padding:8px 6px;vertical-align:top;text-align:center;line-height:1.8;">'+dateInfo+'</td>'
          +'<td style="padding:8px 6px;vertical-align:top;">'+risks+'</td>'
          +'<td style="padding:8px 6px;vertical-align:top;white-space:normal;">'+noteHtml+'</td>'
          +'</tr>';
      });
    });
    h+='</tbody></table>'
  } else if(field==='dc'){
    h='<table><thead><tr>'
      +'<th style="width:30px;text-align:center;">✓</th>'
      +'<th>床號</th><th>病例號</th><th>姓名</th><th>入院日期</th><th>入A1</th><th>性別</th><th>出院日期</th><th>收案內容</th><th>備註</th>'
      +'</tr></thead><tbody>';
    list.forEach(function(p){
      const d=p.details&&p.details.dc||{};
      const contents=(d.contents||[]).map(function(c){return '<span class="pill-tag">'+c+'</span>';}).join(' ');
      const uid='dc_chk_'+p.id;
      h+='<tr class="'+(p.discharge?'discharged':'')+'">'
        +'<td style="text-align:center;"><input type="checkbox" id="'+uid+'" style="width:16px;height:16px;cursor:pointer;" '+(getDcCheck(p.id)?'checked':'')+' onchange="saveDcCheck(\'' +p.id+ '\',this.checked)"></td>'
        +'<td>'+bedDisp(p)+'</td>'
        +'<td>'+(p.pid||'—')+'</td>'
        +'<td>'+p.name+'</td>'
        +'<td>'+(p.admit||'—')+'</td>'
        +'<td>'+(p.admit_a1||'—')+'</td>'
        +'<td>'+(p.gender||'—')+'</td>'
        +'<td>'+(p.discharge||'—')+'</td>'
        +'<td><div class="pill-display">'+(contents||'—')+'</div></td>'
        +'<td style="text-align:left;max-width:140px;white-space:normal;">'+(d.note||'—')+'</td>'
        +'</tr>';
    });h+='</tbody></table>';
  }
  return h;
}

var _confirmCallback=null;
function showAlert(msg){
  var el=document.getElementById('alertMsg');if(el)el.textContent=msg||'';
  document.getElementById('alertOverlay').style.display='flex';
}
function showConfirm(msg, cbOrLabel, cbOrUndef, okLabelOrUndef){
  // 支援兩種呼叫方式：
  // showConfirm(msg, cb)
  // showConfirm(msg, cb, okLabel)  ← 正確順序
  var cb, okLabel;
  if(typeof cbOrLabel==='function'){cb=cbOrLabel;okLabel=cbOrUndef;}
  else{okLabel=cbOrLabel;cb=cbOrUndef;}  // 舊式錯誤順序相容
  var cm=document.getElementById('confirmMsg'); if(cm)cm.textContent=msg||'確定要刪除？';
  var okBtn=document.getElementById('confirmOkBtn'); if(okBtn)okBtn.textContent=okLabel||'確定';
  document.getElementById('confirmOverlay').style.display='flex';
  _confirmCallback=cb;
}
function showYesNo(msg,cb){
  showConfirm(msg,cb,'是');
  var cnBtn=document.getElementById('confirmCancelBtn'); if(cnBtn)cnBtn.textContent='否';
}
function _todayLocalStr(){
  var d=new Date();
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function confirmResolve(ok){
  document.getElementById('confirmOverlay').style.display='none';
  var okBtn=document.getElementById('confirmOkBtn'); if(okBtn)okBtn.textContent='確定';
  var cnBtn=document.getElementById('confirmCancelBtn'); if(cnBtn)cnBtn.textContent='取消';
  var cb=_confirmCallback;
  _confirmCallback=null; // 先清空，若callback內又呼叫showConfirm（巢狀彈窗）設定新callback，才不會被這裡誤刪
  if(cb)cb(ok);
}

