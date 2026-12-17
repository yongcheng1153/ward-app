/* modules/a-table.js — A組：統計、警示邏輯、表格、事件委派、欄位提示
   （由單檔版 index.html 原樣拆出，內容未更動；載入順序見 index.html） */
/* ── STATS ── */
function renderAStats(){
  const a=patients.filter(function(p){return !p.discharge;});
  const items=[
    {l:'在院人數',v:a.length,field:'',color:'#475569'},
    {l:'高跌',v:a.filter(function(p){return p.fall;}).length,field:'fall',color:STAT_COLORS.fall},
    {l:'DNR',v:a.filter(function(p){return p.dnr;}).length,field:'dnr',color:STAT_COLORS.dnr},
    {l:'隔離',v:a.filter(function(p){return p.iso;}).length,field:'iso',color:STAT_COLORS.iso},
    {l:'約束',v:a.filter(function(p){return p.rest;}).length,field:'rest',color:STAT_COLORS.rest},
    {l:'壓瘡',v:a.filter(function(p){return p.wound;}).length,field:'wound',color:STAT_COLORS.wound},
    {l:'出服',v:a.filter(function(p){return p.dc;}).length,field:'dc',color:STAT_COLORS.dc},
  ];
  document.getElementById('aStats').innerHTML=items.map(function(x){
    const click=x.field?(' class="stat-card clickable" onclick="openListModal(\''+x.field+'\')"'):' class="stat-card"';
    return '<div'+click+' style="border-top-color:'+x.color+';">'
      +'<div class="stat-label">'+x.l+'</div>'
      +'<div class="stat-value" style="color:'+x.color+';">'+x.v+'</div>'
      +(x.field?'<div class="stat-hint">↑ 點擊查看清單</div>':'')
      +'</div>';
  }).join('');
  renderAAnnouncementBoard();
}

/* ── WARNING LOGIC ── */
function fieldWarn(p,field){
  if(!p[field])return false;
  const d=(p.details&&p.details[field])||{};
  if(field==='nurse') return false; // handled separately via nurseWarn
  if(field==='fall') return false;
  if(field==='dnr'){
    const dateOk=!!(d.signDate||d.palliDate||d.palliNoDate);
    return !dateOk;
  }
  if(field==='iso'){
    const blocks=d.isoBlocks||[];
    if(!blocks.length)return true; // 勾選但未填細項
    return blocks.some(function(b){return !b.date||!b.specimen||!b.bacteria;});
  }
  if(field==='rest'){
    var blocks=d.restBlocks||[];
    if(!blocks.length)return true; // 勾選但未填細項
    return blocks.some(function(b){return !(b.methods&&b.methods.length>0)||!b.reason||!b.startTime;});
  }
  if(field==='wound'){
    var blocks=d.woundBlocks;
    if(!blocks||!blocks.length){
      // 相容舊格式
      if(!d.caseType)return true;
      return !(d.riskFactors&&d.riskFactors.length>0)||!d.note;
    }
    return blocks.some(function(b){
      if(!b.caseType)return true;
      if(b.caseType==='本月新個案'&&(!b.newSource||!b.newDate))return true;
      return !(b.riskFactors&&b.riskFactors.length>0)||!b.note;
    });
  }
  if(field==='dc') return !(d.contents&&d.contents.length>0);
  return false;
}

/* ── TABLE ── */
function calcAge(birthRoc){if(!birthRoc)return '';const ad=parseInt(birthRoc)+1911;return new Date().getFullYear()-ad;}

function updateAHeaderTop(){
  var stickyBar=document.querySelector('#pane-a [style*="position:sticky"]');
  if(!stickyBar)return;
  var h=stickyBar.getBoundingClientRect().bottom;
  document.documentElement.style.setProperty('--a-header-top', Math.round(h)+'px');
}
function renderA(){
  const q=document.getElementById('searchA').value.toLowerCase();
  const showDis=document.getElementById('showDischarged').checked;
  let list=patients.filter(function(p){
    if(!showDis&&p.discharge)return false;
    if(q&&!(p.bed.toLowerCase().includes(q)||p.name.includes(q)))return false;
    return true;
  });
  list.sort(function(a,b){
    if(!!a.discharge!==!!b.discharge)return a.discharge?1:-1;
    return a.bed.localeCompare(b.bed,undefined,{numeric:true,sensitivity:'base'});
  });

  function bedCell(p){
    const prev=p.prevBeds&&p.prevBeds.length?'<div class="bed-prev">曾：'+p.prevBeds.join('→')+'</div>':'';
    const extBed=p.dischargeExt==='外轉'&&p.dischargeExtBed?'<div style="font-size:10px;color:#dc2626;font-weight:600;margin-top:1px;">外轉→'+p.dischargeExtBed+'</div>':'';
    return '<td class="cell-editable" style="min-width:90px;" onclick="openBedEditPopup(event,\''+p.id+'\')"><div class="bed-main">'+p.bed+'</div>'+prev+extBed+'</td>';
  }
  function genderTd(p){
    const val=p.gender?('<span class="tag tag-'+(p.gender==='男'?'m':'f')+'">'+p.gender+'</span>'):'<span class="cell-placeholder">點擊編輯</span>';
    return '<td class="cell-editable" onclick="openCellPopup(event,\''+p.id+'\',\'gender\')">'+val+'</td>';
  }
  function editTd(p,field,display,warnEmpty){
    const val=display||'<span class="cell-placeholder">點擊編輯</span>';
    const isEmptyWarn=warnEmpty&&!display;
    return '<td class="cell-editable" '+(isEmptyWarn?'style="background:#fef3c7!important;"':'')+' onclick="openCellPopup(event,\''+p.id+'\',\''+field+'\')">'+val+'</td>';
  }
  function dischargeTd(p){
    let txt=p.discharge||'';
    if(p.discharge&&p.dischargeExt){
      txt+=(' <span style="font-size:10px;background:#fde68a;color:#92400e;padding:1px 5px;border-radius:8px;">'+p.dischargeExt+'</span>');
    }
    return '<td class="cell-editable" onclick="openCellPopup(event,\''+p.id+'\',\'discharge\')">'+(txt||'<span class="cell-placeholder">點擊編輯</span>')+'</td>';
  }
  function checkCell(p,field){
    const checked=!!p[field];
    const warn=checked&&fieldWarn(p,field);
    const restDWarn=field==='rest'&&checked&&p.discharge&&((p.details&&p.details.rest&&p.details.rest.restBlocks)||[]).some(function(b){return !b.endTime||b.endTime==='';});
    const anyWarn=warn||restDWarn;
    const cellStyle=anyWarn?'background:#fef3c7!important;':'';
    const dotClass='check-detail-dot'+(checked?' has-data':'');
    const btnLabel=anyWarn?'⚠️細項':'細項';
    return '<td class="check-cell" style="'+cellStyle+'" data-action="check" data-pid="'+p.id+'" data-field="'+field+'">'
      +'<div class="check-wrap">'
      +'<div class="check-box'+(checked?' checked':'')+'">'+(checked?'✓':'')+'</div>'
      +(checked?'<button class="check-open-btn" data-action="detail" data-pid="'+p.id+'" data-field="'+field+'">'+btnLabel+'</button>':'')
  }

  const rows=list.map(function(p){
    return '<tr class="'+(p.discharge?'discharged':'')+'">'
      +bedCell(p)
      +editTd(p,'pid',p.pid,true)
      +editTd(p,'name',p.name,true)
      +editTd(p,'admit',p.admit,true)
      +editTd(p,'admit_a1',p.admit_a1||'',true)
      +genderTd(p)
      +editTd(p,'birth',p.birth?p.birth+'年':'',true)
      +editTd(p,'dx',p.dx,true)
      +(function(){
        var docFull=p.doctor||'';
        var docName=docFull.includes('-')?docFull.split('-').slice(1).join('-'):docFull;
        var isUnassigned=docFull==='未分科'||!docFull;
        return '<td class="cell-editable" onclick="openDoctorPopupA(event,\''+p.id+'\')" '
          +(isUnassigned?'style="background:#fef3c7!important;"':'')+'>'
          +(docName||'<span class="cell-placeholder">點擊選擇</span>')+'</td>';
      })()
      +(function(){
        var nurseVal=p.nurse||'';
        var ne=p.nurseExtra||{};
        var isFamily=nurseVal==='家屬';
        var nurseIncomplete=nurseVal&&!isFamily&&(!ne.careMode||!ne.careShift||!ne.affiliation);
        var cell='<td class="cell-editable" onclick="openCellPopup(event,\''+p.id+'\',\'nurse\')" '
          +(nurseIncomplete?'style="background:#fef3c7!important;"':'')+'>'
          +(nurseVal||'<span class="cell-placeholder">點擊編輯</span>')
          +(nurseIncomplete?'<div style="font-size:9px;color:#92400e;font-weight:700;">⚠️未填完整</div>':'')
          +'</td>';
        return cell;
      })()
      +(function(){
        var from=p.fromPlace||'';
        var fromNote=p.fromPlaceNote||'';
        var label=from==='家'?'家':(fromNote||from||'');
        return '<td class="cell-editable" onclick="openFromPlacePopup(event,\''+p.id+'\')" '
          +(!label?'style="background:#fef3c7!important;"':'')+'>'
          +(label||'<span class="cell-placeholder">點擊選擇</span>')+'</td>';
      })()
      +checkCell(p,'fall')
      +checkCell(p,'dnr')
      +checkCell(p,'iso')
      +checkCell(p,'rest')
      +checkCell(p,'wound')
      +checkCell(p,'dc')
      +dischargeTd(p)
      +'<td style="white-space:nowrap;">'
      +'<button class="row-btn" data-action="transfer" data-pid="'+p.id+'">轉床</button> '
      +'<button class="row-btn danger" data-action="delete" data-pid="'+p.id+'">刪除</button>'
      +'</td></tr>';
  }).join('');

  document.getElementById('tableA').innerHTML=rows||
    '<tr><td colspan="17" style="text-align:center;padding:24px;color:var(--text-muted);">尚無資料</td></tr>';
  renderAStats();
}

/* ── TABLE EVENT DELEGATION ── */
document.addEventListener('click', function(e){
  var btn=e.target.closest('[data-action]');
  if(!btn)return;
  var action=btn.getAttribute('data-action');
  var pid=btn.getAttribute('data-pid');
  if(!pid)return;
  e.stopPropagation();
  if(action==='delete'){
    showConfirm('確定要刪除「'+( (patients.find(function(x){return String(x.id).trim()===String(pid).trim();})||{}).name||'此病人' )+'」的資料？', function(ok){
      if(!ok)return;
      patients=patients.filter(function(x){return String(x.id).trim()!==String(pid).trim();});
      savePatients();renderA();
    });
  } else if(action==='transfer'){
    openTransferPopup(e, pid);
  } else if(action==='check'){
    // Don't toggle if the actual click target is the detail button
    if(e.target.closest('[data-action="detail"]'))return;
    var field=btn.getAttribute('data-field');
    toggleCheckWithDetail(pid, field, e);
  } else if(action==='detail'){
    var field=btn.getAttribute('data-field');
    openDetailPanel(pid, field, e);
  }
});

/* ── TOGGLE CHECK ── */
function toggleCheckWithDetail(id,field,e){
  if(e&&e.stopPropagation)e.stopPropagation();
  var sid=String(id).trim();
  const p=patients.find(function(x){return String(x.id).trim()===sid;});if(!p)return;
  const newVal=!p[field];p[field]=newVal;
  if(newVal){
    if(!p.details)p.details={};if(!p.details[field])p.details[field]={};
    const today=new Date().toISOString().slice(0,10);
    const d=p.details[field];
    if(field==='iso'&&(!d.isoBlocks||!d.isoBlocks.length))d.isoBlocks=[{date:today,specimen:'',bacteria:'',resolveDate:''}];
    if(field==='rest'&&(!d.restBlocks||!d.restBlocks.length))d.restBlocks=[{methods:[],reason:'',startTime:'',endTime:''}];
    savePatients();renderA();openDetailPanel(id,field,e);
  } else {savePatients();renderA();}
}


/* ── FIELD WARNING MESSAGES ── */
function getFieldWarningMsg(p,field){
  if(!p[field])return [];
  var d=(p.details&&p.details[field])||{};
  var msgs=[];
  if(field==='dnr'){
    if(!(d.signDate||d.palliDate))msgs.push('確立日期（本院簽立或預立安寧擇一）');
    if(!(d.fullRefuse||d.hospDecl||d.noMed||d.noCPR||d.noDefib||d.noIntub))msgs.push('全拒 或 未全拒細項（至少選一）');
  }
  if(field==='iso'){
    var blocks=d.isoBlocks||[];
    blocks.forEach(function(b,i){
      var missing=[];
      if(!b.date)missing.push('隔離日期');
      if(!b.specimen)missing.push('檢體');
      if(!b.bacteria)missing.push('菌種');
      if(missing.length)msgs.push('隔離'+(i+1)+'：缺少 '+missing.join('、'));
    });
  }
  if(field==='rest'){
    var blocks=d.restBlocks||[];
    if(!blocks.length){msgs.push('約束方式');msgs.push('預防原因');msgs.push('開始時間');}
    else{
      blocks.forEach(function(b,i){
        var missing=[];
        if(!(b.methods&&b.methods.length>0))missing.push('約束方式');
        if(!b.reason)missing.push('預防原因');
        if(!b.startTime)missing.push('開始時間');
        if(p.discharge&&(!b.endTime||b.endTime===''))missing.push('結束時間（已出院）');
        if(missing.length)msgs.push('約束'+(i+1)+'：缺少 '+missing.join('、'));
      });
    }
  }
  if(field==='wound'){
    var wblocks=d.woundBlocks&&d.woundBlocks.length?d.woundBlocks:[d];
    wblocks.forEach(function(b,i){
      var missing=[];
      if(!b.caseType)missing.push('案別');
      if(b.caseType==='本月新個案'&&!b.newSource)missing.push('新案來源');
      if(b.caseType==='本月新個案'&&!b.newDate)missing.push('新案發生日期');
      if(!(b.riskFactors&&b.riskFactors.length>0))missing.push('危險因子');
      if(!b.note)missing.push('傷口狀況');
      if(missing.length)msgs.push('壓瘡'+(i+1)+'：缺少 '+missing.join('、'));
    });
  }
  if(field==='dc'){
    if(!(d.contents&&d.contents.length>0))msgs.push('收案內容');
  }
  return msgs;
}
/* ── DETAIL PANEL ── */
function openDetailPanel(id,field,e){
  if(e)e.stopPropagation();
  var sid=String(id).trim();
  const p=patients.find(function(x){return String(x.id).trim()===sid;});if(!p)return;
  detailPatientId=sid;detailField=field;
  if(!p.details)p.details={};if(!p.details[field])p.details[field]={};
  const d=p.details[field];const cfg=PANEL_CFG[field];
  document.getElementById('panelIcon').textContent=cfg.icon;
  document.getElementById('panelTitle').textContent=cfg.title;
  document.getElementById('panelSub').textContent=p.bed+'　'+p.name;
  document.getElementById('panelHeader').style.background=cfg.color;
  var formHtml=buildPanelForm(field,d,p);
  var warnMsgs=getFieldWarningMsg(p,field);
  var warnBanner='';
  if(warnMsgs.length){
    warnBanner='<div style="background:#fef3c7;border:1px solid #fcd34d;border-radius:8px;padding:12px 16px;margin-bottom:16px;">'
      +'<div style="font-weight:700;color:#92400e;margin-bottom:6px;">⚠️ 以下項目尚未填寫完整：</div>'
      +'<ul style="margin:0;padding-left:18px;color:#92400e;font-size:13px;">'
      +warnMsgs.map(function(m){return '<li>'+m+'</li>';}).join('')
      +'</ul></div>';
  }
  document.getElementById('panelBody').innerHTML=warnBanner+formHtml;
  document.getElementById('panelOverlay').classList.add('open');
  document.getElementById('detailPanel').classList.add('open');
}
function closeDetailPanel(){
  document.getElementById('panelOverlay').classList.remove('open');
  document.getElementById('detailPanel').classList.remove('open');
  detailPatientId=null;detailField=null;
}
function buildPanelForm(field,d,p){
  if(field==='fall')  return buildFallForm(d,p);
  if(field==='dnr')   return buildDnrForm(d,p);
  if(field==='iso')   return buildIsoForm(d,p);
  if(field==='rest')  return buildRestForm(d,p);
  if(field==='wound') return buildWoundForm(d,p);
  if(field==='dc')    return buildDcForm(d,p);
  return '';
}

