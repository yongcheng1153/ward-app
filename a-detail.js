/* modules/a-detail.js — A組：細項面板、表單產生、儲存細項
   （由單檔版 index.html 原樣拆出，內容未更動；載入順序見 index.html） */
/* ── FORM BUILDERS ── */
function pill(id,label,val){return '<div class="pill'+(val?' on':'')+'" onclick="this.classList.toggle(\'on\')" data-id="'+id+'">'+label+'</div>';}
function pillOne(id,label,val,grp){return '<div class="pill'+(val?' on':'')+'" onclick="selectOnePill(this,\''+grp+'\')">'+label+'</div>';}

function buildFallForm(d,p){
  return '<div class="pf-section"><div class="pf-section-title">結案日期</div>'
    +'<input class="pf-input" type="date" id="pf_fall_caseDate" value="'+(d.caseDate||'')+'"></div>'
    +'<div class="pf-section"><div class="pf-section-title">備註（可記錄曾跌日期等）</div>'
    +'<textarea class="pf-textarea" id="pf_fall_note" placeholder="例：曾跌日期 2026/06/01...">'+(d.note||'')+'</textarea></div>';
}

function buildDnrForm(d,p){
  var dateWarn=!(d.signDate||d.palliDate||d.palliNoDate);
  var warnBorder='border:1.5px solid #f59e0b;background:#fffbeb;';
  var warnTitle=' ⚠️';
  return '<div class="pf-section" style="'+(dateWarn?warnBorder:'')+'">'
    +'<div class="pf-section-title">確立日期'+(dateWarn?warnTitle:'')+'</div>'
    +'<div style="display:flex;flex-direction:column;gap:10px;">'
    +'<div class="pf-group"><div class="pf-label">本院簽立日期</div><input class="pf-input" type="date" id="pf_dnr_signDate" value="'+(d.signDate||'')+'" style="'+(dateWarn?'border-color:#f59e0b;':'')+'"></div>'
    +'<div style="text-align:center;font-size:13px;font-weight:700;color:var(--text-muted);">— 或 —</div>'
    +'<div class="pf-group">'
      +'<div class="pf-label">預立安寧日期</div>'
      +'<div style="display:flex;align-items:center;gap:10px;">'
        +'<input class="pf-input" type="date" id="pf_dnr_palliDate" value="'+(d.palliDate||'')+'" style="flex:1;'+(dateWarn?'border-color:#f59e0b;':'')+'" '+(d.palliNoDate?'disabled':'')+' >'
        +'<label style="display:flex;align-items:center;gap:4px;font-size:13px;white-space:nowrap;cursor:pointer;">'
          +'<input type="checkbox" id="pf_dnr_palliNoDate" '+(d.palliNoDate?'checked':'')+' onchange="var d=document.getElementById(\'pf_dnr_palliDate\');if(this.checked){d.value=\'\';d.disabled=true;}else{d.disabled=false;}">'
          +'無日期（健保卡註記）'
        +'</label>'
      +'</div>'
    +'</div>'
    +'</div></div>'
    +'<div class="pf-section">'
    +'<div class="pf-section-title">全拒<span style="font-size:11px;color:var(--text-muted);margin-left:6px;">（可不填）</span></div>'
    +'<div class="pill-group" id="pf_dnr_full">'+pill('fullRefuse','全拒',d.fullRefuse)+pill('hospDecl','院宣',d.hospDecl)+'</div></div>'
    +'<div class="pf-section">'
    +'<div class="pf-section-title">未全拒 — 細項<span style="font-size:11px;color:var(--text-muted);margin-left:6px;">（可不填）</span></div>'
    +'<div class="pill-group" id="pf_dnr_partial">'+pill('noMed','藥物',d.noMed)+pill('noCPR','壓胸',d.noCPR)+pill('noDefib','電擊',d.noDefib)+pill('noIntub','插管',d.noIntub)+'</div></div>';
}

function buildIsoForm(d,p){
  const blocks=d.isoBlocks||[{date:'',specimen:'',bacteria:'',resolveDate:''}];
  return '<div class="pf-section"><div class="pf-section-title">隔離記錄</div>'
    +'<div id="isoBlocksContainer">'+buildIsoBlocksHtml(blocks)+'</div>'
    +'<button class="btn btn-sm btn-primary" style="margin-top:10px;" onclick="addIsoBlock()">＋ 新增隔離次數</button></div>';
}
function buildIsoBlocksHtml(blocks){
  const specimenOpts=getIsoSpecimenList();
  const bacteriaOpts=['CRE','CRAB','CRPA','VRE','疥瘡'];
  return blocks.map(function(b,i){
    const resolved=b.resolveDate&&b.resolveDate.trim();
    const bg=resolved?'background:#dcfce7;border-color:#86efac;':'';
    const tc=resolved?'color:#16a34a;':'';
    var missingDate=!b.date;var missingSpec=!b.specimen;var missingBact=!b.bacteria;
    var warnS='border-color:#f59e0b;background:#fffbeb;';
    return '<div class="iso-block" id="iso_block_'+i+'" style="'+bg+'">'
      +'<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">'
      +'<div class="iso-block-title" style="'+tc+'">隔離 '+(i+1)+(resolved?' ✓ 已解除':'')+((missingDate||missingSpec||missingBact)?' ⚠️':'')+'</div>'
      +(i>0?'<button class="btn btn-sm btn-danger" onclick="removeIsoBlock('+i+')">移除</button>':'')
      +'</div>'
      +'<div class="pf-grid">'
      +'<div class="pf-group"><div class="pf-label">隔離日期'+(missingDate?' ⚠️':'')+'</div><input class="pf-input" type="date" id="iso_'+i+'_date" value="'+(b.date||'')+'" style="'+(missingDate?warnS:'')+'"></div>'
      +'<div class="pf-group"><div class="pf-label">檢體'+(missingSpec?' ⚠️':'')+'</div><select class="pf-input" id="iso_'+i+'_specimen" style="'+(missingSpec?warnS:'')+'"><option value="">—</option>'
      +specimenOpts.map(function(o){return '<option'+(b.specimen===o?' selected':'')+'>'+o+'</option>';}).join('')
      +'</select></div>'
      +'<div class="pf-group"><div class="pf-label">菌種</div><select class="pf-input" id="iso_'+i+'_bacteria"><option value="">—</option>'
      +bacteriaOpts.map(function(o){return '<option'+(b.bacteria===o?' selected':'')+'>'+o+'</option>';}).join('')
      +'</select></div>'
      +'<div class="pf-group"><div class="pf-label">解除日期</div>'
      +'<input class="pf-input" type="date" id="iso_'+i+'_resolveDate" value="'+(b.resolveDate||'')+'" onchange="refreshIsoColor('+i+')"></div>'
      +'</div></div>';
  }).join('');
}

function buildHourPicker(id, val, warn, warnColor){
  var datePart='', hourPart='';
  if(val){
    var m=val.match(/(\d{4}[-\/]\d{1,2}[-\/]\d{1,2})[T\s]*(\d{1,2})/);
    if(m){
      datePart=m[1].replace(/\//g,'-');
      hourPart=parseInt(m[2]).toString().padStart(2,'0');
    }
  }
  var bdrStyle=warn?'border-color:'+(warnColor||'#f59e0b')+';':'';
  var hours='';
  for(var h=0;h<24;h++){
    var hh=h.toString().padStart(2,'0');
    hours+='<option value="'+hh+'"'+(hourPart===hh?' selected':'')+'>'+hh+':00</option>';
  }
  return '<div style="display:flex;gap:6px;align-items:center;">'
    +'<input type="date" id="'+id+'_date" value="'+datePart+'" style="flex:1;padding:8px 10px;border:1px solid var(--border);border-radius:6px;font-size:13px;outline:none;font-family:inherit;'+bdrStyle+'">'
    +'<select id="'+id+'_hour" style="width:90px;padding:8px 6px;border:1px solid var(--border);border-radius:6px;font-size:13px;outline:none;font-family:inherit;'+bdrStyle+'">'
    +'<option value="">時</option>'+hours
    +'</select></div>';
}

function buildRestForm(d,p){
  var blocks=d.restBlocks||[{methods:[],reason:'',startTime:'',endTime:''}];
  return '<div class="pf-section"><div class="pf-section-title">約束記錄</div>'
    +'<div id="restBlocksContainer">'+buildRestBlocksHtml(blocks,p)+'</div>'
    +'<button class="btn btn-sm btn-primary" style="margin-top:10px;" onclick="addRestBlock()">＋ 新增約束次數</button></div>';
}
function buildRestBlocksHtml(blocks,p){
  var methods=['L手','R手','L腳','R腳','四肢','手套','胸約','磁扣'];
  var reasons=['防跌倒','防拔管','協助治療','防自傷'];
  var dv=p?(p.discharge||''):'';
  return blocks.map(function(b,i){
    var sel=b.methods||[];
    var methodsWarn=!(sel&&sel.length>0);
    var reasonWarn=!b.reason;
    var startWarn=!b.startTime;
    var endWarn=dv&&(!b.endTime||b.endTime==='');
    var wS='border:1.5px solid #f59e0b;background:#fffbeb;';
    var hasEnd=b.endTime&&b.endTime.trim();
    var bg=hasEnd?'background:#f0fdf4;border-color:#86efac;':'';
    var titleColor=hasEnd?'color:#16a34a;':'';
    var hasWarn=methodsWarn||reasonWarn||startWarn||endWarn;
    var mHtml=methods.map(function(m){
      return '<div class="pill'+(sel.includes(m)?' on':'')+'" onclick="this.classList.toggle(\'on\')">'+m+'</div>';
    }).join('');
    var rHtml=reasons.map(function(r){
      return '<div class="pill'+(b.reason===r?' on':'')+'" onclick="selectOneRestPill(this,\'rest_'+i+'_reason\')">'+r+'</div>';
    }).join('');
    return '<div class="iso-block" id="rest_block_'+i+'" style="'+bg+'">'
      +'<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">'
      +'<div class="iso-block-title" style="'+titleColor+'">約束 '+(i+1)+(hasEnd?' ✓ 已結束':'')+(hasWarn?' ⚠️':'')+'</div>'
      +(i>0?'<button class="btn btn-sm btn-danger" onclick="removeRestBlock('+i+')">移除</button>':'')
      +'</div>'
      +(endWarn?'<div style="background:#fef3c7;border:1px solid #fcd34d;border-radius:6px;padding:8px 12px;font-size:12px;color:#92400e;margin-bottom:10px;">⚠️ 病人已出院（'+dv+'），請填入結束時間</div>':'')
      +'<div class="pf-section" style="'+(methodsWarn?wS:'')+'">'
      +'<div class="pf-section-title">約束方式（可複選）'+(methodsWarn?' ⚠️':'')+'</div>'
      +'<div class="pill-group" id="rest_'+i+'_methods">'+mHtml+'</div></div>'
      +'<div class="pf-section" style="'+(reasonWarn?wS:'')+'">'
      +'<div class="pf-section-title">預防原因'+(reasonWarn?' ⚠️':'')+'</div>'
      +'<div class="pill-group" id="rest_'+i+'_reason">'+rHtml+'</div></div>'
      +'<div class="pf-section"><div class="pf-section-title">時間</div><div class="pf-grid">'
      +'<div class="pf-group"><div class="pf-label">'+(startWarn?'⚠️ ':'')+'開始時間</div>'+buildHourPicker('rest_'+i+'_startTime',b.startTime||'',startWarn,'')+'</div>'
      +'<div class="pf-group"><div class="pf-label" style="'+(endWarn?'color:#d97706;font-weight:800;':'')+'">'+(endWarn?'⚠️ ':'')+'結束時間'+(endWarn?' (需填)':'')+'</div>'+buildHourPicker('rest_'+i+'_endTime',b.endTime||'',endWarn,endWarn?'#d97706':'')+'</div>'
      +'</div></div>'
      +'</div>';
  }).join('');
}
function selectOneRestPill(el,groupId){
  document.querySelectorAll('#'+groupId+' .pill').forEach(function(p){p.classList.remove('on');});
  el.classList.add('on');
}
function addRestBlock(){
  var p=patients.find(function(x){return String(x.id).trim()===String(detailPatientId).trim();});
  if(!p)return;
  if(!p.details)p.details={};
  if(!p.details[detailField])p.details[detailField]={};
  _readRestBlocks(p);
  var blocks=p.details[detailField].restBlocks||[];
  var hasUnclosed=blocks.some(function(b){return !b.endTime||b.endTime==='';});
  function doAdd(){
    blocks.push({methods:[],reason:'',startTime:'',endTime:''});
    p.details[detailField].restBlocks=blocks;
    document.getElementById('restBlocksContainer').innerHTML=buildRestBlocksHtml(blocks,p);
  }
  if(hasUnclosed){
    showAlert('⚠️ 上次約束還未填入結束時間，請先填寫後再新增！');
  } else {
    doAdd();
  }
}
function removeRestBlock(i){
  var p=patients.find(function(x){return String(x.id).trim()===String(detailPatientId).trim();});
  if(!p)return;
  _readRestBlocks(p);
  p.details[detailField].restBlocks.splice(i,1);
  document.getElementById('restBlocksContainer').innerHTML=buildRestBlocksHtml(p.details[detailField].restBlocks,p);
}
function _readRestBlocks(p){
  if(!p.details[detailField])p.details[detailField]={};
  // 從DOM讀取所有rest_N_*欄位，不依賴既有的restBlocks
  var blocks=[];
  var i=0;
  while(document.getElementById('rest_'+i+'_startTime_date')!==null||document.querySelector('#rest_'+i+'_methods')){
    var mPills=document.querySelectorAll('#rest_'+i+'_methods .pill.on');
    var rPill=document.querySelector('#rest_'+i+'_reason .pill.on');
    var sd=document.getElementById('rest_'+i+'_startTime_date');
    var sh=document.getElementById('rest_'+i+'_startTime_hour');
    var ed=document.getElementById('rest_'+i+'_endTime_date');
    var eh=document.getElementById('rest_'+i+'_endTime_hour');
    blocks.push({
      methods:Array.from(mPills).map(function(el){return el.textContent;}),
      reason:rPill?rPill.textContent:'',
      startTime:sd&&sh&&sd.value&&sh.value?(sd.value+'T'+sh.value+':00'):'',
      endTime:ed&&eh&&ed.value&&eh.value?(ed.value+'T'+eh.value+':00'):''
    });
    i++;
  }
  if(blocks.length>0)p.details[detailField].restBlocks=blocks;
}

function mdToIso(val){
  // 將 "MM/DD" 或舊格式 "YYYY-MM-DD"/"YYYY/MM/DD" 轉為 <input type="date"> 需要的 "YYYY-MM-DD"
  if(!val)return '';
  var ym=(typeof ls==='function'?ls(KEY_MONTH):'')||'';
  var yr=ym?ym.split('-')[0]:String(new Date().getFullYear());
  var m=val.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})$/);
  if(m) return m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');
  m=val.match(/^(\d{1,2})[-\/](\d{1,2})$/);
  if(m) return yr+'-'+m[1].padStart(2,'0')+'-'+m[2].padStart(2,'0');
  return '';
}
function isoToMd(val){
  // 將 <input type="date"> 的 "YYYY-MM-DD" 轉回系統儲存用的 "MM/DD"
  if(!val)return '';
  var p=val.split('-');
  return p.length===3?(p[1]+'/'+p[2]):'';
}
function buildWoundForm(d,p){
  var blocks=d.woundBlocks;
  // 相容舊資料：如果沒有woundBlocks但有舊格式，自動轉換
  if(!blocks||!blocks.length){
    if(d.caseType||d.note){
      blocks=[{
        caseType:d.caseType||'',newSource:d.newSource||'',newDate:d.newDate||'',
        vent:d.vent||'否',riskFactors:d.riskFactors||[],note:d.note||'',endDate:''
      }];
    } else {
      blocks=[{caseType:'',newSource:'',newDate:'',vent:'否',riskFactors:[],note:'',endDate:''}];
    }
  }
  var riskOpts=['營養不良','活動減少','知覺改變','潮濕浸潤','慢性病','醫療器材'];
  var wS='border:1.5px solid #f59e0b;background:#fffbeb;';

  function buildBlock(b,i){
    var caseType=b.caseType||'';
    var isNew=caseType==='本月新個案';
    var selRisk=b.riskFactors||[];
    var caseWarn=!caseType;
    var noteWarn=!b.note;
    var sourceWarn=isNew&&!b.newSource;
    var dateWarn=isNew&&!b.newDate;
    var rHtml=riskOpts.map(function(r){
      return '<div class="pill'+(selRisk.includes(r)?' on':'')+'" onclick="this.classList.toggle(\'on\')">'+r+'</div>';
    }).join('');

    var hasEnd=!!(b.endDate&&b.endDate.trim());
    html='<div class="iso-block" id="woundBlock_'+i+'" style="border:1.5px solid '+(hasEnd?'#10b981':'#cbd5e1')+';border-radius:10px;padding:14px 14px 10px;margin-bottom:14px;position:relative;background:'+(hasEnd?'#ecfdf5':'#fff')+';">';
    html+='<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">';
    html+='<div style="font-weight:700;color:#0e7490;font-size:13px;">🩹 壓瘡記錄 #'+(i+1)+'</div>';
    if(blocks.length>1) html+='<button onclick="removeWoundBlock('+i+')" style="background:#fee2e2;border:1px solid #fca5a5;color:#dc2626;cursor:pointer;font-size:14px;font-weight:700;padding:4px 12px;border-radius:6px;">刪除此筆</button>';
    html+='</div>';

    // 案別
    html+='<div class="pf-section" style="'+(caseWarn?wS:'')+'">'
      +'<div class="pf-section-title">案別'+(caseWarn?' ⚠️':'')+'</div>'
      +'<div class="pill-group" id="wound_'+i+'_caseType">'
      +'<div class="pill'+(caseType==='舊案（續上個月）'?' on':'')+'" onclick="selectWoundCase(this,\'舊案（續上個月）\','+i+')">舊案（續上個月）</div>'
      +'<div class="pill'+(caseType==='本月新個案'?' on':'')+'" onclick="selectWoundCase(this,\'本月新個案\','+i+')">本月新個案</div>'
      +'</div></div>';

    // 新案欄位
    if(isNew){
      html+='<div class="pf-section" style="'+(sourceWarn?wS:'')+'">'
        +'<div class="pf-section-title">新案來源'+(sourceWarn?' ⚠️':'')+'</div>'
        +'<div class="pill-group" id="wound_'+i+'_newSource">'
        +'<div class="pill'+(b.newSource==='院外帶入'?' on':'')+'" onclick="selectOnePill(this,\'wound_'+i+'_newSource\')">院外帶入</div>'
        +'<div class="pill'+(b.newSource==='單位內發生'?' on':'')+'" onclick="selectOnePill(this,\'wound_'+i+'_newSource\')">單位內發生</div>'
        +'</div></div>';
      var dv=mdToIso(b.newDate||'');
      html+='<div class="pf-section" style="'+(dateWarn?wS:'')+'">'
        +'<div class="pf-section-title">新案發生日期'+(dateWarn?' ⚠️':'')+'</div>'
        +'<input type="date" id="wound_'+i+'_newDate" value="'+dv+'" '
        +'style="padding:8px 12px;border:1px solid '+(dateWarn?'#f59e0b':'var(--border)')+';border-radius:8px;font-size:14px;outline:none;width:170px;"></div>';
    }

    // 呼吸器
    var ventVal=b.vent||'否';
    html+='<div class="pf-section"><div class="pf-section-title">呼吸器使用</div>'
      +'<div class="pill-group" id="wound_'+i+'_vent">'
      +'<div class="pill'+(ventVal==='否'?' on':'')+'" onclick="selectOnePill(this,\'wound_'+i+'_vent\')">否</div>'
      +'<div class="pill'+(ventVal==='是'?' on':'')+'" onclick="selectOnePill(this,\'wound_'+i+'_vent\')">是</div>'
      +'</div></div>';

    // 危險因子
    var riskWarn=!(selRisk&&selRisk.length>0);
    html+='<div class="pf-section" style="'+(riskWarn?wS:'')+'"><div class="pf-section-title">危險因子（可複選）'+(riskWarn?' ⚠️':'')+'</div>'
      +'<div class="pill-group" id="wound_'+i+'_risks">'+rHtml+'</div></div>';

    // 傷口狀況
    var noteWarnS=noteWarn?'border-color:#f59e0b;':'';
    html+='<div class="pf-section" style="'+(noteWarn?wS:'')+'">'
      +'<div class="pf-section-title">傷口狀況（壓瘡部位、程度等）'+(noteWarn?' ⚠️ 必填':'')+'</div>'
      +'<textarea class="pf-textarea" id="wound_'+i+'_note" placeholder="例：薦骨 2x3cm stage2，06/01發現..." style="min-height:144px;'+noteWarnS+'">'+(b.note||'')+'</textarea></div>';

    // 結束日期
    html+='<div class="pf-section"><div class="pf-section-title">結束日期（結案填入，未結案請保持空白）</div>'
      +'<input type="date" id="wound_'+i+'_endDate" value="'+mdToIso(b.endDate||'')+'" '
      +'style="padding:8px 12px;border:1px solid var(--border);border-radius:8px;font-size:14px;outline:none;width:180px;">'
      +(b.endDate?'<button type="button" onclick="document.getElementById(\'wound_'+i+'_endDate\').value=\'\';" style="margin-left:8px;background:#f1f5f9;border:1px solid var(--border);color:#64748b;cursor:pointer;font-size:13px;padding:8px 10px;border-radius:8px;">清除（未結案）</button>':'')
      +'</div>';

    html+='</div>';
    return html;
  }

  var out=blocks.map(function(b,i){return buildBlock(b,i);}).join('');
  out+='<button onclick="addWoundBlock()" class="btn" style="width:100%;margin-top:4px;">＋ 新增壓瘡記錄（再發生使用）</button>';
  return out;
}

function selectWoundCase(el,val,idx){
  var grpId='wound_'+idx+'_caseType';
  document.querySelectorAll('#'+grpId+' .pill').forEach(function(p){p.classList.remove('on');});
  el.classList.add('on');
  var p=patients.find(function(x){return String(x.id).trim()===String(detailPatientId).trim();});
  if(!p)return;
  if(!p.details)p.details={};
  if(!p.details[detailField])p.details[detailField]={};
  _readWoundBlocks(p); // 從畫面重新讀取所有筆記錄（含病人第一次填寫、woundBlocks 尚未建立的情況）
  var d=p.details[detailField];
  var b=d.woundBlocks&&d.woundBlocks[idx];if(!b)return;
  b.caseType=val;
  if(val==='舊案（續上個月）'){b.newSource='';b.newDate='';}
  document.getElementById('panelBody').innerHTML=buildWoundForm(d,p);
}
function _readWoundBlocks(p){
  if(!p.details[detailField])p.details[detailField]={};
  var d=p.details[detailField];
  var blocks=d.woundBlocks||[];
  var i=0;
  while(document.getElementById('woundBlock_'+i)){
    if(!blocks[i])blocks[i]={};
    var b=blocks[i];
    b.caseType=(getSelectedPills('wound_'+i+'_caseType')[0])||'';
    if(b.caseType==='本月新個案'){
      b.newSource=(getSelectedPills('wound_'+i+'_newSource')[0])||'';
      var ndEl=document.getElementById('wound_'+i+'_newDate');if(ndEl)b.newDate=isoToMd(ndEl.value);
    }
    b.vent=(getSelectedPills('wound_'+i+'_vent')[0])||'否';
    b.riskFactors=getSelectedPills('wound_'+i+'_risks');
    var noteEl=document.getElementById('wound_'+i+'_note');if(noteEl)b.note=noteEl.value;
    var endEl=document.getElementById('wound_'+i+'_endDate');if(endEl)b.endDate=isoToMd(endEl.value);
    i++;
  }
  d.woundBlocks=blocks.slice(0,i);
}
function addWoundBlock(){
  var p=patients.find(function(x){return String(x.id).trim()===String(detailPatientId).trim();});
  if(!p)return;
  if(!p.details)p.details={};
  if(!p.details[detailField])p.details[detailField]={};
  var d=p.details[detailField];
  _readWoundBlocks(p);
  if(!d.woundBlocks)d.woundBlocks=[];
  d.woundBlocks.push({caseType:'',newSource:'',newDate:'',vent:'否',riskFactors:[],note:'',endDate:''});
  document.getElementById('panelBody').innerHTML=buildWoundForm(d,p);
}
function removeWoundBlock(idx){
  var p=patients.find(function(x){return String(x.id).trim()===String(detailPatientId).trim();});
  if(!p)return;
  _readWoundBlocks(p);
  var d=p.details[detailField];
  if(d.woundBlocks&&d.woundBlocks.length>1){
    d.woundBlocks.splice(idx,1);
    document.getElementById('panelBody').innerHTML=buildWoundForm(d,p);
  }
}


function buildDcForm(d,p){
  var contentOpts=getDcContentsList();
  var sel=d.contents||[];
  var contWarn=!(sel&&sel.length>0);
  var wS='border:1.5px solid #f59e0b;background:#fffbeb;';
  var cHtml=contentOpts.map(function(c){
    return '<div class="pill'+(sel.includes(c)?' on':'')+'" onclick="this.classList.toggle(\'on\')">'+c+'</div>';
  }).join('');
  var out='';
  out+='<div class="pf-section" style="'+(contWarn?wS:'')+'"><div class="pf-section-title">收案內容（可複選）'+(contWarn?' ⚠️ 必填':'')+'</div><div class="pill-group" id="pf_dc_contents">'+cHtml+'</div></div>';
  out+='<div class="pf-section"><div class="pf-section-title">備註</div><textarea class="pf-textarea" id="pf_dc_note" placeholder="備註（如：本院護家、永和...）">'+(d.note||'')+'</textarea></div>';
  return out;
}

function selectOnePill(el,groupId){
  var wasOn=el.classList.contains('on');
  document.querySelectorAll('#'+groupId+' .pill').forEach(function(p){p.classList.remove('on');});
  if(!wasOn) el.classList.add('on');
}
function getSelectedPills(groupId){
  return Array.from(document.querySelectorAll('#'+groupId+' .pill.on')).map(function(p){return p.textContent;});
}
function v(id){const el=document.getElementById(id);return el?el.value.trim():'';}

/* ── SAVE DETAIL ── */
function refreshIsoColor(i){
  var rd=document.getElementById('iso_'+i+'_resolveDate');
  var block=document.getElementById('iso_block_'+i);
  var title=block&&block.querySelector('.iso-block-title');
  if(!block||!rd)return;
  var resolved=rd.value&&rd.value.trim();
  block.style.background=resolved?'#dcfce7':'';
  block.style.borderColor=resolved?'#86efac':'';
  if(title){title.style.color=resolved?'#16a34a':'';title.textContent='隔離 '+(i+1)+(resolved?' ✓ 已解除':'');}
}

function addIsoBlock(){
  var p=patients.find(function(x){return String(x.id).trim()===String(detailPatientId).trim();});
  if(!p)return;
  _readIsoBlocks(p);
  p.details[detailField].isoBlocks.push({date:'',specimen:'',bacteria:'',resolveDate:''});
  document.getElementById('isoBlocksContainer').innerHTML=buildIsoBlocksHtml(p.details[detailField].isoBlocks);
}
function removeIsoBlock(i){
  var p=patients.find(function(x){return String(x.id).trim()===String(detailPatientId).trim();});
  if(!p)return;
  _readIsoBlocks(p);
  p.details[detailField].isoBlocks.splice(i,1);
  document.getElementById('isoBlocksContainer').innerHTML=buildIsoBlocksHtml(p.details[detailField].isoBlocks);
}

function _readIsoBlocks(p){
  if(!p.details[detailField])p.details[detailField]={};
  // 從DOM讀取所有iso_N_*欄位，不依賴既有的isoBlocks
  var blocks=[];
  var i=0;
  while(document.getElementById('iso_'+i+'_date')!==null){
    var d2=document.getElementById('iso_'+i+'_date');
    var sp=document.getElementById('iso_'+i+'_specimen');
    var ba=document.getElementById('iso_'+i+'_bacteria');
    var rd=document.getElementById('iso_'+i+'_resolveDate');
    blocks.push({
      date:d2?d2.value:'',
      specimen:sp?sp.value:'',
      bacteria:ba?ba.value:'',
      resolveDate:rd?rd.value:''
    });
    i++;
  }
  // 如果DOM裡完全沒有block（不應發生），保留既有資料
  if(blocks.length>0)p.details[detailField].isoBlocks=blocks;
}

function saveDetailPanel(){
  const p=patients.find(function(x){return String(x.id).trim()===String(detailPatientId).trim();});if(!p)return;
  if(!p.details)p.details={};
  const field=detailField;
  const d=p.details[field]||{};
  if(field==='fall'){
    d.caseDate=v('pf_fall_caseDate');d.note=v('pf_fall_note');
  } else if(field==='dnr'){
    d.signDate=v('pf_dnr_signDate');d.palliDate=v('pf_dnr_palliDate');
    var _palliNoCb=document.getElementById('pf_dnr_palliNoDate');d.palliNoDate=_palliNoCb?_palliNoCb.checked:false;
    const fr=getSelectedPills('pf_dnr_full');
    d.fullRefuse=fr.includes('全拒');d.hospDecl=fr.includes('院宣');
    d.noMed=getSelectedPills('pf_dnr_partial').includes('藥物');
    d.noCPR=getSelectedPills('pf_dnr_partial').includes('壓胸');
    d.noDefib=getSelectedPills('pf_dnr_partial').includes('電擊');
    d.noIntub=getSelectedPills('pf_dnr_partial').includes('插管');
  } else if(field==='iso'){
    _readIsoBlocks(p);
  } else if(field==='rest'){
    _readRestBlocks(p);
    if(!d.restBlocks||!d.restBlocks.length)d.restBlocks=[{methods:[],reason:'',startTime:'',endTime:''}];
  } else if(field==='wound'){
    _readWoundBlocks(p);
  } else if(field==='dc'){
    d.contents=getSelectedPills('pf_dc_contents');d.note=v('pf_dc_note');
  }
  p.details[field]=d;
  savePatients();closeDetailPanel();renderA();
}

