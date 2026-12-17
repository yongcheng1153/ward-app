/* modules/b-popups.js — B組：單選彈窗、照顧者彈窗
   （由單檔版 index.html 原樣拆出，內容未更動；載入順序見 index.html） */
/* ── SINGLE CHOICE POPUP ── */
var singlePopupBed=null, singlePopupField=null;
function openSinglePopup(bedId,field,title,opts,warnVal){
  singlePopupBed=bedId; singlePopupField=field;
  var d=bData[bedId]||{};
  var cur=d[field]||'';
  var body=opts.map(function(o){
    var isWarn=warnVal&&o===warnVal;
    return '<div class="tube-option" onclick="toggleSingleOpt(this)">'
      +'<input type="checkbox" name="single_opt" id="so_'+o.replace(/\s/g,'_')+'" value="'+o+'"'+(cur===o?' checked':'')+'>'
      +'<label for="so_'+o.replace(/\s/g,'_')+'" style="flex:1;pointer-events:none;'+(isWarn?'color:#92400e;':'')+'">'+(isWarn?'⚠️ ':'')+o+'</label>'
      +'</div>';
  }).join('');
  document.getElementById('tubeBedLabel').textContent=bedId+' — '+title;
  document.getElementById('tubeOptions').innerHTML=body;
  document.getElementById('tubePopupOverlay').classList.add('open');
  document.getElementById('tubePopupConfirmBtn').onclick=saveSinglePopup;
}
function toggleSingleOpt(row){
  var cb=row.querySelector('input[name="single_opt"]');
  if(!cb)return;
  var wasChecked=cb.checked;
  document.querySelectorAll('#tubeOptions input[name="single_opt"]').forEach(function(c){c.checked=false;});
  cb.checked=!wasChecked; // toggle: second click deselects
}
function saveSinglePopup(){
  if(!singlePopupBed)return;
  var sel=document.querySelector('#tubeOptions input[name="single_opt"]:checked');
  if(!bData[singlePopupBed])bData[singlePopupBed]={};
  bData[singlePopupBed][singlePopupField]=sel?sel.value:'';
  saveBData();
  singlePopupBed=null; singlePopupField=null;
  closeTubePopup(); renderBTable();
}

function openDeptPopup(bedId){
  singlePopupBed=bedId; singlePopupField='dept';
  var d=bData[bedId]||{};
  var curFull=d.dept||''; // 格式可能是「科別-醫師」或「科別」
  var curDept=curFull.includes('-')?curFull.split('-')[0]:curFull;
  var curDoc=curFull.includes('-')?curFull.split('-').slice(1).join('-'):'';
  document.getElementById('tubeBedLabel').textContent=bedId+' — 科別／醫師';
  document.getElementById('tubeOptions').innerHTML=buildDeptAccordionHtml(curDept,curDoc);
  document.getElementById('tubePopupOverlay').classList.add('open');
  document.getElementById('tubePopupConfirmBtn').onclick=saveDeptPopup;
}
function buildDeptAccordionHtml(selDept,selDoc){
  var depts=getDeptBList();
  var deptList='<div style="font-size:12px;color:var(--text-muted);margin-bottom:6px;">科別</div>'
    +depts.map(function(o){
      var isWarn=o==='未分科';
      var isOpen=selDept===o;
      return '<div class="tube-option" onclick="selectDeptOpt(\''+o+'\')" style="'+(isOpen?'background:#e0f2fe;border-radius:6px;':'')+'">'
        +'<input type="radio" name="dept_opt" value="'+o+'"'+(isOpen?' checked':'')+'>'
        +'<label style="flex:1;pointer-events:none;'+(isWarn?'color:#92400e;':'')+(isOpen?'font-weight:700;color:#0e7490;':'')+'">'+(isWarn?'⚠️ ':'')+o+'</label>'
        +'<span style="color:#94a3b8;font-size:11px;pointer-events:none;">'+(isOpen?'›':'')+'</span>'
        +'</div>';
    }).join('');

  var docList='';
  if(selDept&&selDept!=='未分科'){
    var docs=getDoctorsByDept(selDept);
    docList='<div style="font-size:12px;color:var(--text-muted);margin-bottom:6px;">醫師</div>'
      +(docs.length?docs.map(function(doc){
        return '<div class="tube-option" onclick="selectDocOpt(this)">'
          +'<input type="radio" name="doc_opt" value="'+doc+'"'+(selDoc===doc?' checked':'')+'>'
          +'<label style="flex:1;pointer-events:none;">'+doc+'</label></div>';
      }).join(''):'<div style="font-size:12px;color:#f59e0b;padding:8px;">⚠️ 尚未設定醫師</div>');
  } else if(selDept==='未分科'){
    docList='<div style="font-size:12px;color:#92400e;padding:8px;">無需選擇醫師</div>';
  } else {
    docList='<div style="font-size:12px;color:var(--text-muted);padding:8px;">← 請先選擇科別</div>';
  }

  return '<div style="display:flex;gap:0;min-height:200px;">'
    +'<div style="min-width:130px;width:130px;overflow-y:auto;max-height:50vh;border-right:1px solid var(--border);padding-right:8px;">'+deptList+'</div>'
    +'<div style="flex:1;min-width:120px;overflow-y:auto;max-height:50vh;padding-left:8px;">'+docList+'</div>'
    +'</div>';
}
function renderDoctorOpts(dept,curDoc){
  if(!dept||dept==='未分科')return '';
  var docs=getDoctorsByDept(dept);
  if(!docs.length)return '<div style="font-size:12px;color:#f59e0b;">⚠️ 此科別尚未設定醫師，請至管理頁新增</div>';
  return docs.map(function(doc){
    return '<div class="tube-option" onclick="selectDocOpt(this)">'
      +'<input type="radio" name="doc_opt" value="'+doc+'"'+(curDoc===doc?' checked':'')+'>'
      +'<label style="flex:1;pointer-events:none;">'+doc+'</label>'
      +'</div>';
  }).join('');
}
function selectDeptOpt(dept){
  document.getElementById('tubeOptions').innerHTML=buildDeptAccordionHtml(dept,'');
}
function selectDocOpt(row){
  document.querySelectorAll('#tubeOptions input[name="doc_opt"]').forEach(function(r){r.checked=false;});
  row.querySelector('input').checked=true;
}
function saveDeptPopup(){
  if(!singlePopupBed)return;
  var deptSel=document.querySelector('#tubeOptions input[name="dept_opt"]:checked');
  var docSel=document.querySelector('#tubeOptions input[name="doc_opt"]:checked');
  if(!deptSel){closeTubePopup();return;}
  var dept=deptSel.value;
  var val=dept;
  if(dept!=='未分科'){
    if(!docSel){showAlert('⚠️ 請選擇主治醫師');return;}
    val=dept+'-'+docSel.value;
  }
  if(!bData[singlePopupBed])bData[singlePopupBed]={};
  bData[singlePopupBed]['dept']=val;
  saveBData();
  singlePopupBed=null;singlePopupField=null;
  closeTubePopup();renderBTable();
}
function saveBInlineField(el){
  var bid=el.getAttribute('data-b-bed');
  var field=el.getAttribute('data-b-field');
  if(!bid||!field)return;
  if(!bData[bid])bData[bid]={};
  bData[bid][field]=el.value.trim();
  saveBData();
}
function savePslotStartDate(el){
  var bid=el.getAttribute('data-b-bed');
  var val=el.value.trim();
  if(!bid)return;
  if(!bData[bid])bData[bid]={};
  bData[bid].pslotStartDate=val;
  saveBData();
  // 同一床可能有多位看護、多列，改動時一併同步其他列的顯示
  document.querySelectorAll('input[data-b-bed="'+bid+'"][data-b-field="pslotStartDate"]').forEach(function(inp){
    if(inp!==el)inp.value=val;
  });
}
function openPlacementPopup(bedId){
  singlePopupBed=bedId; singlePopupField='placement';
  var d=bData[bedId]||{};
  var cur=d.placement||'';
  var note=d.placementNote||'';
  var body='<div style="margin-bottom:8px;font-size:12px;color:var(--text-muted);">選擇安置所</div>'
    +'<div class="tube-option" id="placementOpt_home" onclick="selectPlacementOpt(\'家\')">'
    +'<input type="radio" name="placement_opt" value="家"'+(cur==='家'?' checked':'')+'>'
    +'<label style="flex:1;pointer-events:none;">家</label>'
    +'</div>'
    +'<div id="placementNoteWrap" style="margin-top:12px;border-top:1px solid var(--border);padding-top:10px;">'
    +'<div style="font-size:12px;color:var(--text-muted);margin-bottom:6px;">安養院名稱（未選擇「家」時填入）</div>'
    +'<input type="text" id="placementNoteInput" placeholder="例：○○安養院" value="'+note+'" style="width:100%;padding:8px 12px;border:1px solid var(--border);border-radius:8px;font-size:14px;outline:none;">'
    +'</div>';
  document.getElementById('tubeBedLabel').textContent=bedId+' — 安置所';
  document.getElementById('tubeOptions').innerHTML=body;
  document.getElementById('tubePopupOverlay').classList.add('open');
  document.getElementById('tubePopupConfirmBtn').onclick=savePlacementPopup;
}
function selectPlacementOpt(val){
  var radio=document.querySelector('#tubeOptions input[name="placement_opt"][value="'+val+'"]');
  if(!radio)return;
  var opts=document.getElementById('tubeOptions');
  var lastVal=opts?opts.getAttribute('data-last-placement'):'';
  if(lastVal===val){
    radio.checked=false;
    if(opts)opts.setAttribute('data-last-placement','');
  } else {
    document.querySelectorAll('#tubeOptions input[name="placement_opt"]').forEach(function(r){r.checked=false;});
    radio.checked=true;
    if(opts)opts.setAttribute('data-last-placement',val);
  }
}
function savePlacementPopup(){
  if(!singlePopupBed)return;
  var radio=document.querySelector('#tubeOptions input[name="placement_opt"]:checked');
  var noteInput=document.getElementById('placementNoteInput');
  var note=noteInput?noteInput.value.trim():'';
  if(!bData[singlePopupBed])bData[singlePopupBed]={};
  if(radio&&radio.value==='家'){
    bData[singlePopupBed].placement='家';
    bData[singlePopupBed].placementNote='';
  } else {
    bData[singlePopupBed].placement='';
    bData[singlePopupBed].placementNote=note;
  }
  saveBData();
  singlePopupBed=null;singlePopupField=null;
  closeTubePopup();renderBTable();
}
function openTubePopup(bedId){
  tubeBedId=bedId;
  var d=bData[bedId]||{};
  var sel=d.tubes||[];
  var extra=d.tubeExtra||{};
  var CURRENT_TUBES=getTubeList();var body=CURRENT_TUBES.map(function(t,i){
    var isDual=TUBE_DUAL.includes(t);var t=t;
    var extraVal=extra[t]||1;
    return '<div class="tube-option">'
      +'<input type="checkbox" id="tube_opt_'+i+'" value="'+t+'"'+(sel.includes(t)?' checked':'')+'>'
      +'<label for="tube_opt_'+i+'" style="flex:1;">'+t+'</label>'
      +(isDual?'<div style="display:flex;align-items:center;gap:4px;font-size:12px;color:var(--text-muted);">條數：<select id="tube_extra_'+i+'" style="padding:2px 4px;border:1px solid var(--border);border-radius:4px;font-size:12px;">'
        +'<option value="1"'+(extraVal==1?' selected':'')+'>1</option>'
        +'<option value="2"'+(extraVal==2?' selected':'')+'>2</option>'
        +'</select></div>':'')
      +'</div>';
  }).join('');
  document.getElementById('tubeBedLabel').textContent=bedId;
  document.getElementById('tubeOptions').innerHTML=body;
  document.getElementById('tubePopupOverlay').classList.add('open');
  document.getElementById('tubePopupConfirmBtn').onclick=saveTubePopup;
}
function saveTubePopup(){
  if(!tubeBedId)return;
  var checked=[];var extra={};
  var CURRENT_TUBES_SAVE=getTubeList();document.querySelectorAll('#tubeOptions .tube-option').forEach(function(row,i){
    var cb=row.querySelector('input[type=checkbox]');
    if(cb&&cb.checked){
      checked.push(cb.value);
      var isDual=TUBE_DUAL.includes(cb.value);
      if(isDual){var sel=row.querySelector('select');if(sel)extra[cb.value]=parseInt(sel.value)||1;}
    }
  });
  if(!bData[tubeBedId])bData[tubeBedId]={};
  bData[tubeBedId].tubes=checked;
  bData[tubeBedId].tubeExtra=extra;
  saveBData();
  closeTubePopup();
  renderBTable();
}
function closeTubePopup(){
  document.getElementById('tubePopupOverlay').classList.remove('open');
  tubeBedId=null;
  window._cgWorking=null;
}

/* ── CAREGIVER POPUP ── */
var caregiverBedId=null;
function getCgDetails(d){
  // d.caregiverDetails: [{name, careMode, careShift, affiliation}, ...]
  return d.caregiverDetails||[];
}
function openCaregiverPopup(bedId){
  caregiverBedId=bedId;
  var d=bData[bedId]||{};
  var details=getCgDetails(d).slice().map(function(x){return Object.assign({},x);});
  window._cgWorking=details; // 重置working copy，避免沿用上一個床位的暫存資料
  document.getElementById('tubeBedLabel').textContent=bedId+' — 看護';
  document.getElementById('tubeOptions').innerHTML=buildCaregiverEditorHtml(details);
  document.getElementById('tubePopupOverlay').classList.add('open');
  document.getElementById('tubePopupConfirmBtn').onclick=saveCaregiverFromPopup;
}
function buildCaregiverEditorHtml(details){
  var nurseList=getNurseList();
  var cmOpts=getCareModeList();
  var csOpts=getCareShiftList();
  var afOpts=getAffiliationList();
  var html='<div style="font-size:12px;color:var(--text-muted);margin-bottom:10px;">已新增看護（需完整填寫姓名/模式/班別/隸屬）</div>';
  html+='<div id="cgDetailList">';
  details.forEach(function(cg,i){
    html+=buildCgDetailBlock(cg,i,nurseList,cmOpts,csOpts,afOpts);
  });
  html+='</div>';
  html+='<button class="btn btn-outline" style="margin-top:8px;border:2px solid var(--primary);color:var(--primary);background:#fff;padding:6px 14px;border-radius:8px;font-size:13px;cursor:pointer;" onclick="addCgDetail()">＋ 新增看護</button>';
  return html;
}
function buildCgDetailBlock(cg,i,nurseList,cmOpts,csOpts,afOpts){
  cg=cg||{name:'',careMode:'',careShift:'',affiliation:''};
  var incomplete=!cg.name||!cg.careMode||!cg.careShift||!cg.affiliation;
  var nameOpts=nurseList.map(function(n){return '<option value="'+n+'"'+(cg.name===n?' selected':'')+'>'+n+'</option>';}).join('');
  var cmHtml=cmOpts.map(function(o){return '<div class="pill'+(cg.careMode===o?' on':'')+'" onclick="selectCgPill(this,'+i+',\'careMode\')">'+o+'</div>';}).join('');
  var csHtml=csOpts.map(function(o){return '<div class="pill'+(cg.careShift===o?' on':'')+'" onclick="selectCgPill(this,'+i+',\'careShift\')">'+o+'</div>';}).join('');
  var afHtml=afOpts.map(function(o){return '<div class="pill'+(cg.affiliation===o?' on':'')+'" onclick="selectCgPill(this,'+i+',\'affiliation\')">'+o+'</div>';}).join('');
  return '<div class="iso-block" id="cgBlock_'+i+'" style="'+(incomplete?'border-color:#f59e0b;background:#fffbeb;':'')+'">'
    +'<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">'
    +'<div style="font-weight:700;color:'+(incomplete?'#92400e':'#0e7490')+';font-size:12px;">看護 '+(i+1)+(incomplete?' ⚠️ 未填完整':'')+'</div>'
    +'<button class="btn btn-sm btn-danger" onclick="removeCgDetail('+i+')">移除</button>'
    +'</div>'
    +'<div style="margin-bottom:8px;">'
    +'<select id="cgName_'+i+'" onchange="onCgNameSelect('+i+',this.value)" style="width:100%;padding:6px 8px;border:1px solid var(--border);border-radius:6px;font-size:13px;margin-bottom:6px;">'
    +'<option value="">— 選擇姓名 —</option>'+nameOpts
    +'</select>'
    +'<div style="font-size:11px;color:var(--text-muted);margin:4px 0;">或手動輸入</div>'
    +'<input type="text" id="cgNameManual_'+i+'" value="'+(cg.name?cg.name.replace(/"/g,'&quot;'):'')+'" placeholder="自訂看護名稱" oninput="onCgNameManualInput('+i+',this.value)" style="width:100%;padding:6px 8px;border:1px solid var(--border);border-radius:6px;font-size:13px;box-sizing:border-box;">'
    +'</div>'
    +'<div style="font-size:11px;color:var(--text-muted);margin-bottom:4px;">照護模式</div>'
    +'<div class="pill-group" style="margin-bottom:8px;">'+cmHtml+'</div>'
    +'<div style="font-size:11px;color:var(--text-muted);margin-bottom:4px;">照顧班別</div>'
    +'<div class="pill-group" style="margin-bottom:8px;">'+csHtml+'</div>'
    +'<div style="font-size:11px;color:var(--text-muted);margin-bottom:4px;">隸屬</div>'
    +'<div class="pill-group">'+afHtml+'</div>'
    +'</div>';
}
function _getWorkingCgDetails(){
  var d=bData[caregiverBedId]||{};
  if(!window._cgWorking)window._cgWorking=getCgDetails(d).slice().map(function(x){return Object.assign({},x);});
  return window._cgWorking;
}
function addCgDetail(){
  var list=_getWorkingCgDetails();
  list.push({name:'',careMode:'',careShift:'',affiliation:''});
  _rerenderCgList(list);
}
function removeCgDetail(i){
  var list=_getWorkingCgDetails();
  list.splice(i,1);
  _rerenderCgList(list);
}
function updateCgField(i,field,val){
  var list=_getWorkingCgDetails();
  if(!list[i])return;
  list[i][field]=val;
}
function onCgNameSelect(i,val){
  updateCgField(i,'name',val);
  var manEl=document.getElementById('cgNameManual_'+i);
  if(manEl)manEl.value=val;
}
function onCgNameManualInput(i,val){
  updateCgField(i,'name',val);
  var selEl=document.getElementById('cgName_'+i);
  if(selEl){
    var match=Array.prototype.some.call(selEl.options,function(o){return o.value===val;});
    selEl.value=match?val:'';
  }
}
function selectCgPill(el,i,field){
  var group=el.parentElement;
  var lastKey='data-last-'+field+'-'+i;
  var lastVal=group.getAttribute(lastKey)||'';
  var clickedVal=el.textContent;
  group.querySelectorAll('.pill').forEach(function(p){p.classList.remove('on');});
  if(lastVal===clickedVal){
    // 二次點擊：取消選取
    group.setAttribute(lastKey,'');
    var list=_getWorkingCgDetails();
    if(list[i])list[i][field]='';
  } else {
    el.classList.add('on');
    group.setAttribute(lastKey,clickedVal);
    var list=_getWorkingCgDetails();
    if(list[i])list[i][field]=clickedVal;
  }
}
function _rerenderCgList(list){
  window._cgWorking=list;
  document.getElementById('cgDetailList').parentElement.querySelector('button.btn-primary')&&0; // noop
  var nurseList=getNurseList();
  var cmOpts=getCareModeList();
  var csOpts=getCareShiftList();
  var afOpts=getAffiliationList();
  var container=document.getElementById('cgDetailList');
  container.innerHTML=list.map(function(cg,i){return buildCgDetailBlock(cg,i,nurseList,cmOpts,csOpts,afOpts);}).join('');
}
function saveCaregiverFromPopup(){
  if(!caregiverBedId)return;
  var list=window._cgWorking||getCgDetails(bData[caregiverBedId]||{});
  var hasIncomplete=list.some(function(cg){
    if(!cg.name)return true;
    if(cg.name==='家屬')return false; // 家屬不必填照護模式/班別/隸屬
    return !cg.careMode||!cg.careShift||!cg.affiliation;
  });
  if(hasIncomplete){showAlert('⚠️ 請完整填寫每位看護的姓名／照護模式／班別／隸屬');return;}
  if(!bData[caregiverBedId])bData[caregiverBedId]={};
  bData[caregiverBedId].caregiverDetails=list;
  // 保留caregivers供舊邏輯顯示用（只存姓名）
  bData[caregiverBedId].caregivers=list.map(function(cg){return cg.name;});
  bData[caregiverBedId].caregiverCustom='';
  saveBData();
  window._cgWorking=null;
  caregiverBedId=null;
  closeTubePopup();
  renderBTable();
}

