/* modules/morning.js — 晨會（高跌／隔離／DNR／約束／壓瘡／出服）
   （由單檔版 index.html 原樣拆出，內容未更動；載入順序見 index.html） */
/* ── MORNING MODULE ── */
function showMorningTab(tab){
  document.querySelectorAll('.morning-tab').forEach(function(b){b.classList.remove('active');});
  var btn=document.getElementById('mtab-'+tab);
  if(btn)btn.classList.add('active');
  renderMorningTab(tab);
}

function renderMorningTab(tab){
  var el=document.getElementById('morning-content');
  if(!el)return;

  // Sort: active first by bed, discharged/resolved at bottom
  // isResolved(p)：可傳入自訂判斷「這個病人是否已結束」，預設只看出院
  function sortList(list,isResolved){
    isResolved=isResolved||function(p){return !!p.discharge;};
    return list.slice().sort(function(a,b){
      var aR=isResolved(a),bR=isResolved(b);
      if(aR!==bR)return aR?1:-1;
      return a.bed.localeCompare(b.bed,undefined,{numeric:true,sensitivity:'base'});
    });
  }
  function rowBg(p, idx, isResolved){
    isResolved=isResolved||function(pp){return !!pp.discharge;};
    if(isResolved(p)) return 'background:#e2e8f0;color:#94a3b8;';
    return idx%2===0?'background:#fff;':'background:#f0fdf4;';
  }
  // 高跌：出院 或 結案日期已填 → 算結束
  function fallResolved(p){
    var d=p.details&&p.details.fall||{};
    return !!(p.discharge||(d.caseDate&&d.caseDate.trim()));
  }
  // 約束：出院 或 所有約束記錄都已填結束時間 → 算結束
  function restResolved(p){
    if(p.discharge)return true;
    var blocks=(p.details&&p.details.rest&&p.details.rest.restBlocks)||[];
    if(!blocks.length)return false;
    return blocks.every(function(b){return !!(b.endTime&&b.endTime.trim());});
  }
  // 隔離：出院 或 所有隔離記錄都已解除 → 算結束；只要還有一筆未解除就繼續留著
  function isoResolved(p){
    if(p.discharge)return true;
    var blocks=(p.details&&p.details.iso&&p.details.iso.isoBlocks)||[];
    if(!blocks.length)return false;
    return blocks.every(function(b){return !!(b.resolveDate&&b.resolveDate.trim());});
  }

  var h='';

  if(tab==='fall'){
    var list=sortList(patients.filter(function(p){return p.fall;}),fallResolved);
    h='<table class="morning-table"><thead><tr><th>床號</th><th>姓名</th></tr></thead><tbody>';
    if(!list.length)h+='<tr><td colspan="2" style="text-align:center;color:var(--text-muted);padding:24px;">無高跌病人</td></tr>';
    list.forEach(function(p,ri){
      h+='<tr style="'+rowBg(p,ri,fallResolved)+'">'
        +'<td><div class="morning-bed">'+p.bed+'</div></td>'
        +'<td><div class="morning-name">'+p.name+'</div></td>'
        +'</tr>';
    });
    h+='</tbody></table>';

  } else if(tab==='iso'){
    var list=sortList(patients.filter(function(p){return p.iso;}),isoResolved);
    h='<table class="morning-table"><thead><tr><th>床號</th><th>姓名</th><th>看護</th><th>解/轉</th><th>隔離日期</th><th>檢體</th><th>菌叢</th></tr></thead><tbody>';
    if(!list.length)h+='<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:24px;">無隔離病人</td></tr>';
    list.forEach(function(p,ri){
      var d=p.details&&p.details.iso||{};
      var blocks=d.isoBlocks||[];
      var isX=p.dischargeExt==='外轉';
      if(!blocks.length){
        h+='<tr style="'+rowBg(p,ri,isoResolved)+'">'
          +'<td><div class="morning-bed">'+p.bed+'</div></td>'
          +'<td><div class="morning-name">'+p.name+'</div></td>'
          +'<td>'+(p.nurse||'—')+'</td>'
          +'<td>—</td><td>—</td><td>—</td><td>—</td></tr>';
        return;
      }
      blocks.forEach(function(b,i){
        var hr=b.resolveDate&&b.resolveDate.trim();
        var rl=hr?'解':(isX&&p.discharge?'轉':'—');
        h+='<tr style="'+rowBg(p,ri,isoResolved)+'">'; 
        if(i===0){
          h+='<td rowspan="'+blocks.length+'"><div class="morning-bed">'+p.bed+'</div></td>'
            +'<td rowspan="'+blocks.length+'"><div class="morning-name">'+p.name+'</div></td>'
            +'<td rowspan="'+blocks.length+'">'+(p.nurse||'—')+'</td>';
        }
        h+='<td>'+rl+'</td>'
          +'<td>'+(b.date||'—')+'</td>'
          +'<td>'+(b.specimen||'—')+'</td>'
          +'<td>'+(b.bacteria||'—')+'</td>'
          +'</tr>';
      });
    });
    h+='</tbody></table>';

  } else if(tab==='dnr'){
    var list=sortList(patients.filter(function(p){return p.dnr;}));
    h='<table class="morning-table"><thead><tr><th>床號</th><th>姓名</th><th>勾選項目</th></tr></thead><tbody>';
    if(!list.length)h+='<tr><td colspan="3" style="text-align:center;color:var(--text-muted);padding:24px;">無DNR病人</td></tr>';
    list.forEach(function(p,ri){
      var d=p.details&&p.details.dnr||{};
      var items=[];
      if(d.signDate)items.push('本院');
      if(d.palliDate||d.palliNoDate)items.push('預立');
      if(d.fullRefuse)items.push('全拒');
      if(d.hospDecl)items.push('院宣');
      if(d.noMed)items.push('藥物');
      if(d.noCPR)items.push('壓胸');
      if(d.noDefib)items.push('電擊');
      if(d.noIntub)items.push('插管');
      var pills=items.map(function(x){return '<span class="morning-pill">'+x+'</span>';}).join('');
      h+='<tr style="'+rowBg(p,ri)+'">'
        +'<td><div class="morning-bed">'+p.bed+'</div></td>'
        +'<td><div class="morning-name">'+p.name+'</div></td>'
        +'<td>'+(pills||'—')+'</td>'
        +'</tr>';
    });
    h+='</tbody></table>';

  } else if(tab==='rest'){
    var list=sortList(patients.filter(function(p){return p.rest;}),restResolved);
    h='<table class="morning-table"><thead><tr><th>床號</th><th>姓名</th><th>約束方式</th><th>預防原因</th></tr></thead><tbody>';
    if(!list.length)h+='<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:24px;">無約束病人</td></tr>';
    list.forEach(function(p,ri){
      var d=p.details&&p.details.rest||{};
      var blocks=d.restBlocks||[];
      var activeMethods=[];var activeReasons=[];
      blocks.forEach(function(b){if(!b.endTime||b.endTime===''){activeMethods=activeMethods.concat(b.methods||[]);if(b.reason)activeReasons.push(b.reason);}});
      if(!activeMethods.length&&blocks.length){activeMethods=blocks[blocks.length-1].methods||[];activeReasons=[blocks[blocks.length-1].reason||''];}
      var methodSpans=[...new Set(activeMethods)].map(function(x){return '<span class="morning-pill">'+x+'</span>';}).join('');
      h+='<tr style="'+rowBg(p,ri,restResolved)+'">'
        +'<td><div class="morning-bed">'+p.bed+'</div></td>'
        +'<td><div class="morning-name">'+p.name+'</div></td>'
        +'<td>'+(methodSpans||'—')+'</td>'
        +'<td>'+([...new Set(activeReasons)].join('、')||'—')+'</td>'
        +'</tr>';
    });
    h+='</tbody></table>';

  } else if(tab==='wound'){
    var list=sortList(patients.filter(function(p){return p.wound;}));
    h='<table class="morning-table"><thead><tr><th>病人資訊</th><th>傷口資訊</th></tr></thead><tbody>';
    if(!list.length)h+='<tr><td colspan="2" style="text-align:center;color:var(--text-muted);padding:24px;">無壓瘡病人</td></tr>';
    list.forEach(function(p,ri){
      var d=p.details&&p.details.wound||{};
      var blocks=d.woundBlocks&&d.woundBlocks.length?d.woundBlocks:[d];
      var patInfo='<div class="morning-bed">'+p.bed+'</div>'
        +'<div class="morning-name">'+p.name+'</div>'
        +'<div style="font-size:12px;color:var(--text-muted);">'+(p.nurse||'—')+'</div>';
      if(!blocks.length||!blocks[0].note){
        h+='<tr style="'+rowBg(p,ri)+'">'
          +'<td>'+patInfo+'</td>'
          +'<td style="white-space:normal;font-size:12px;text-align:left;">—</td></tr>';
        return;
      }
      var allEnded=blocks.every(function(b){return !!(b.endDate&&b.endDate.trim());});
      var isDis=!!p.discharge;
      var endedStyle='background:#f1f5f9;color:#94a3b8;';
      // 出院病人跟結案記錄統一用同一組灰色，避免色差
      var baseBg=isDis?endedStyle:(ri%2===0?'background:#fff;':'background:#f0fdf4;');
      blocks.forEach(function(b,i){
        var hasEnd=!!(b.endDate&&b.endDate.trim());
        // 非全部結案時，tr 不設灰底，只讓傷口欄自己設色
        var trStyle=(allEnded||isDis)?endedStyle:baseBg;
        var cellGray=(!(allEnded||isDis)&&hasEnd)?endedStyle:'';
        h+='<tr style="'+trStyle+'">';
        if(i===0){
          // 基本欄：allEnded或出院時跟著tr灰，否則白底
          var patCellStyle=(allEnded||isDis)?'':'background:#fff;color:inherit;';
          h+='<td rowspan="'+blocks.length+'" style="'+patCellStyle+'">'+patInfo+'</td>';
        }
        var woundHtml=(b.note||'—').replace(/\n/g,'<br>');
        if(hasEnd)woundHtml+='<div style="color:#dc2626;font-weight:700;margin-top:2px;">'+b.endDate+' 結案</div>';
        h+='<td style="white-space:normal;font-size:12px;text-align:left;'+cellGray+'">'+woundHtml+'</td>'
          +'</tr>';
      });
    });
    h+='</tbody></table>';

  } else if(tab==='dc'){
    var list=sortList(patients.filter(function(p){return p.dc;}));
    h='<table class="morning-table"><thead><tr><th>床號</th><th>姓名</th><th>收案內容</th></tr></thead><tbody>';
    if(!list.length)h+='<tr><td colspan="3" style="text-align:center;color:var(--text-muted);padding:24px;">無出服病人</td></tr>';
    list.forEach(function(p,ri){
      var d=p.details&&p.details.dc||{};
      var contents=(d.contents||[]).map(function(x){return '<span class="morning-pill">'+x+'</span>';}).join('');
      h+='<tr style="'+rowBg(p,ri)+'">'
        +'<td><div class="morning-bed">'+p.bed+'</div></td>'
        +'<td><div class="morning-name">'+p.name+'</div></td>'
        +'<td>'+(contents||'—')+'</td>'
        +'</tr>';
    });
    h+='</tbody></table>';
  }

  el.innerHTML=h;
}

