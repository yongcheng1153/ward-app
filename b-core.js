/* modules/b-core.js — B組：資料設定、子分頁、表格繪製
   （由單檔版 index.html 原樣拆出，內容未更動；載入順序見 index.html） */
/* ══════════════════════════════════════
   B GROUP
══════════════════════════════════════ */
const KEY_B_DATA='ward_b_data';
const KEY_CARE_MODE='ward_care_mode';const KEY_CARE_SHIFT='ward_care_shift';const KEY_AFFILIATION='ward_affiliation';
const DEFAULT_CARE_MODE=['團護','一對一'];
const DEFAULT_CARE_SHIFT=['12小時','24小時'];
const DEFAULT_AFFILIATION=['自營','大台南','第一','外傭'];const KEY_B_LOG='ward_b_log_v2';const KEY_TUBE_CUSTOM='ward_tube_custom';const KEY_DEPT_B='ward_dept_b';const KEY_TOTAL_BEDS='ward_total_beds';const KEY_DEPT_DOCTORS='ward_dept_doctors';
function getDeptDoctors(){try{var s=ls(KEY_DEPT_DOCTORS);return s?JSON.parse(s):{}}catch(e){return{};}}
function saveDeptDoctors(obj){lsSet(KEY_DEPT_DOCTORS,JSON.stringify(obj));}
function getDoctorsByDept(dept){var all=getDeptDoctors();return all[dept]||[];}

function openDeptDoctorModal(){
  document.getElementById('deptDoctorModal').style.display='flex';
  renderDeptDoctorModalBody();
}
function closeDeptDoctorModal(){
  document.getElementById('deptDoctorModal').style.display='none';
  renderBTagEditors(); // 更新管理頁tag顯示
}
function addDeptFromModal(){
  var inp=document.getElementById('deptModalAddInput');
  if(!inp||!inp.value.trim())return;
  var val=inp.value.trim();
  var list=getDeptBList();
  if(list.includes(val)){showAlert('此科別已存在');return;}
  list.push(val);
  lsSet(KEY_DEPT_B,JSON.stringify(list));
  inp.value='';
  renderDeptDoctorModalBody();
}
function removeDeptFromModal(idx){
  var list=getDeptBList();
  var dept=list[idx];
  showConfirm('確定刪除「'+dept+'」及其所有醫師？',function(ok){
    if(!ok)return;
    list.splice(idx,1);
    lsSet(KEY_DEPT_B,JSON.stringify(list));
    var doctors=getDeptDoctors();
    delete doctors[dept];
    saveDeptDoctors(doctors);
    renderDeptDoctorModalBody();
  });
}
function addDeptDoctor(dept){
  var depts=getDeptBList();
  var di=depts.indexOf(dept);
  var id='doctorInput_dept_'+di;
  var inp=document.getElementById(id);if(!inp||!inp.value.trim())return;
  var doctors=getDeptDoctors();
  if(!doctors[dept])doctors[dept]=[];
  if(doctors[dept].includes(inp.value.trim())){showAlert('此醫師已存在');return;}
  doctors[dept].push(inp.value.trim());
  saveDeptDoctors(doctors);
  inp.value='';
  renderDeptDoctorModalBody();
}
function removeDeptDoctor(dept,idx){
  var doctors=getDeptDoctors();
  if(!doctors[dept])return;
  doctors[dept].splice(idx,1);
  saveDeptDoctors(doctors);
  renderDeptDoctorModalBody();
}
function renderDeptDoctorModalBody(){
  var el=document.getElementById('deptDoctorModalBody');if(!el)return;
  var depts=getDeptBList();
  var doctors=getDeptDoctors();
  if(!depts.length){el.innerHTML='<div style="color:var(--text-muted);font-size:13px;text-align:center;padding:20px;">尚未設定科別</div>';return;}
  el.innerHTML=depts.map(function(dept,di){
    var list=doctors[dept]||[];
    var isNone=dept==='未分科';
    var safeId='dept_'+di;
    return '<div style="background:#f8fafc;border:1px solid var(--border);border-radius:10px;padding:12px 14px;margin-bottom:10px;">'
      +'<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">'
      +'<div style="font-weight:700;color:#0e7490;">'+dept+'</div>'
      +'<button onclick="removeDeptFromModal('+di+')" style="border:none;background:none;color:#ef4444;cursor:pointer;font-size:13px;padding:2px 6px;">刪除科別</button>'
      +'</div>'
      +(isNone?'<div style="font-size:12px;color:var(--text-muted);">未分科不需設定醫師</div>'
        :'<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">'
        +list.map(function(doc,i){return '<span class="tag-item">'+doc+'<button onclick="removeDeptDoctor(\''+dept+'\','+i+')">×</button></span>';}).join('')
        +'</div>'
        +'<div class="tag-add-row">'
        +'<input class="tag-add-input" id="doctorInput_dept_'+di+'" placeholder="新增醫師姓名" onkeydown="if(event.key===\'Enter\')addDeptDoctor(\''+dept+'\')" style="flex:1;">'
        +'<button class="btn btn-primary" onclick="addDeptDoctor(\''+dept+'\')">新增</button>'
        +'</div>')
      +'</div>';
  }).join('');
}
function renderDeptDoctorEditor(){renderDeptDoctorModalBody();}


// Bed list: A101,A102 single; A103-A120 double
const B_BEDS = (function(){
  var beds=[];
  // A101, A102: 單人房
  beds.push({id:'A101',label:'A101',type:'single',bedType:'單人床'});
  beds.push({id:'A102',label:'A102',type:'single',bedType:'單人床'});
  // A103-A106: 健保床 (雙人床位)
  for(var n=103;n<=106;n++){
    beds.push({id:'A'+n+'-1',label:'A'+n+'-1',type:'double',bedType:'健保床'});
    beds.push({id:'A'+n+'-2',label:'A'+n+'-2',type:'double',bedType:'健保床'});
  }
  // A107-A111: 雙人房
  for(var n=107;n<=111;n++){
    beds.push({id:'A'+n+'-1',label:'A'+n+'-1',type:'double',bedType:'雙人床'});
    beds.push({id:'A'+n+'-2',label:'A'+n+'-2',type:'double',bedType:'雙人床'});
  }
  // A112-A120: 健保床
  for(var n=112;n<=120;n++){
    beds.push({id:'A'+n+'-1',label:'A'+n+'-1',type:'double',bedType:'健保床'});
    beds.push({id:'A'+n+'-2',label:'A'+n+'-2',type:'double',bedType:'健保床'});
  }
  return beds;
})();


function getCareModeList(){try{var s=ls(KEY_CARE_MODE);return s?JSON.parse(s):DEFAULT_CARE_MODE.slice();}catch(e){return DEFAULT_CARE_MODE.slice();}}
function getCareShiftList(){try{var s=ls(KEY_CARE_SHIFT);return s?JSON.parse(s):DEFAULT_CARE_SHIFT.slice();}catch(e){return DEFAULT_CARE_SHIFT.slice();}}
function getAffiliationList(){try{var s=ls(KEY_AFFILIATION);return s?JSON.parse(s):DEFAULT_AFFILIATION.slice();}catch(e){return DEFAULT_AFFILIATION.slice();}}
function addNurseSubTag(type){
  var keyMap={careMode:KEY_CARE_MODE,careShift:KEY_CARE_SHIFT,affiliation:KEY_AFFILIATION};
  var inpMap={careMode:'careModeAddInput',careShift:'careShiftAddInput',affiliation:'affiliationAddInput'};
  var getMap={careMode:getCareModeList,careShift:getCareShiftList,affiliation:getAffiliationList};
  var inp=document.getElementById(inpMap[type]);if(!inp)return;
  var val=inp.value.trim();if(!val)return;
  var list=getMap[type]();if(list.includes(val)){alert('已存在');return;}
  list.push(val);lsSet(keyMap[type],JSON.stringify(list));inp.value='';renderNurseSubTagEditors();
}
function removeNurseSubTag(type,idx){
  var keyMap={careMode:KEY_CARE_MODE,careShift:KEY_CARE_SHIFT,affiliation:KEY_AFFILIATION};
  var getMap={careMode:getCareModeList,careShift:getCareShiftList,affiliation:getAffiliationList};
  var list=getMap[type]();list.splice(idx,1);lsSet(keyMap[type],JSON.stringify(list));renderNurseSubTagEditors();
}
function renderNurseSubTagEditors(){
  var map={careMode:{fn:getCareModeList,el:'careModeTagEditor'},careShift:{fn:getCareShiftList,el:'careShiftTagEditor'},affiliation:{fn:getAffiliationList,el:'affiliationTagEditor'}};
  Object.keys(map).forEach(function(type){
    var el=document.getElementById(map[type].el);if(!el)return;
    var list=map[type].fn();
    el.innerHTML=list.map(function(item,i){
      return '<span class="tag-item">'+item+'<button onclick="removeNurseSubTag(\x27'+type+'\x27,'+i+')" >×</button></span>';
    }).join('');
  });
}
function getTubeList(){try{var s=ls(KEY_TUBE_CUSTOM);return s?JSON.parse(s):TUBE_LIST.slice();}catch(e){return TUBE_LIST.slice();}}
function getDeptBList(){
  var list;
  try{var s=ls(KEY_DEPT_B);list=s?JSON.parse(s):DEPT_LIST.slice();}catch(e){list=DEPT_LIST.slice();}
  // 「未分科」不論新增順序為何，永遠排在清單最後
  var idx=list.indexOf('未分科');
  if(idx!==-1&&idx!==list.length-1){
    list=list.filter(function(x){return x!=='未分科';});
    list.push('未分科');
  }
  return list;
}
function getTotalBeds(){return parseInt(ls(KEY_TOTAL_BEDS)||'26');}
function getBedDefault(b){
  return {isNew:false,tubes:[],tubeExtra:{},bedType:b.bedType||'健保床',source:'',caregivers:[],caregiverCustom:'',caregiverDetails:[],admitDate:'',dept:'',placement:'',placementNote:'',hasExtra:false,alert:false};
}

const TUBE_LIST=['CVP/Femoral line','Endo tube','Trache tube','Chest tube','Foley','N-G','PEG','Pig-tail','D/L','PCN','PTCD','H/V','Ostomy','Permcath','PTGBD','PICC'];
const TUBE_DUAL=['PCN','PICC']; // 可能有兩條，需填數量
const BED_TYPE_LIST=['單人床','雙人床','健保床'];
const SOURCE_LIST=['急診','OPD','成大'];
const CAREGIVER_LIST=['翠英','美容','鳳棋','玉珍','劉蘭','明月','小傅','書維','如美','美慧','外傭','1對1(1)','1對1(2)','第一','家屬'];
const DEPT_LIST=['胸腔內科','心臟內科','腸胃內科','神經內科','腎臟內科','新陳代謝科','腫瘤科','高年科','感染科','外科','骨科','泌尿科','婦產科','未分科'];

var bData={};       // {bedId: {isNew,tubes,bedType,source,caregiver,dept,hasExtra}}
var bLog={};        // {day: {tube:{...},ncku:{...},caregiver:{...},dept:{...},nursing:{...}}}
var tubeBedId=null; // which bed's tube popup is open

function getBData(){
  try{var s=ls(KEY_B_DATA);return s?JSON.parse(s):{};}catch(e){return{};}
}
function saveBData(){lsSet(KEY_B_DATA,JSON.stringify(bData));}
function getBLog(){
  try{var s=ls(KEY_B_LOG);return s?JSON.parse(s):{};}catch(e){return{};}
}
function saveBLog(){lsSet(KEY_B_LOG,JSON.stringify(bLog));}

function initBData(){
  bData=getBData();
  bLog=getBLog();
  // ensure all beds have default entry
  B_BEDS.forEach(function(b){
    if(!bData[b.id])bData[b.id]=getBedDefault(b);
    bData[b.id].bedType=b.bedType||(b.type==='single'?'單人床':'健保床');
  });
}

/* ── B SUB TABS ── */
function showBTab(tab){
  var tabs=['overview','daily','tube','ncku','caregiver','dept','nursing','pslot'];
  tabs.forEach(function(t){
    document.getElementById('bpane-'+t).style.display=t===tab?'':'none';
    document.getElementById('btab-'+t).classList.toggle('active',t===tab);
  });
  renderBAnnouncementBoard();
  if(tab==='overview'){renderBTable();var tbody=document.getElementById('bTableBody');if(tbody&&!tbody._bListener){tbody._bListener=true;document.getElementById('bTable').addEventListener('click',onBTableClick);document.getElementById('bTable').addEventListener('change',onBTableClick);}}
  if(tab==='daily'){renderBDaily();initBDaySelector();}
  if(tab==='tube') renderBLog('tube');
  if(tab==='ncku') renderBLog('ncku');
  if(tab==='caregiver') renderBLog('caregiver');
  if(tab==='dept') renderBLog('dept');
  if(tab==='nursing') renderNursing();
  if(tab==='pslot') renderPslotTable();
}

/* ── RENDER B TABLE ── */
function renderBTable(){
  var tbody=document.getElementById('bTableBody');
  if(!tbody)return;

  function chipBtn(bedId,action,val,placeholder,hasVal){
    return '<button class="b-tube-btn'+(hasVal?' has-tube':'')+'" data-b-action="'+action+'" data-b-bed="'+bedId+'">'+(val||placeholder)+'</button>';
  }

  var rows=B_BEDS.map(function(b){
    var d=bData[b.id]?Object.assign({},bData[b.id]):{};if(!d.bedType||d.bedType!==b.bedType)d.bedType=b.bedType||(b.type==='single'?'單人床':'健保床');
    // tube
    var tubeLabel='點擊選擇';
    if(d.tubes&&d.tubes.length){
      tubeLabel=d.tubes.map(function(t){
        return t+(d.tubeExtra&&d.tubeExtra[t]&&d.tubeExtra[t]>1?'×'+d.tubeExtra[t]:'');
      }).join('、');
    }
    var hasTube=!!(d.tubes&&d.tubes.length);
    // caregiver
    var cgDetails=d.caregiverDetails||[];
    var cgFull=cgDetails.length?cgDetails.map(function(x){return x.name;}).filter(Boolean):(d.caregivers||[]).concat(d.caregiverCustom?[d.caregiverCustom]:[]);
    var cgLabel=cgFull.length?cgFull.join('、'):'點擊選擇';
    // bedType / source / dept
    var deptVal=d.dept||'';
    var deptIsNone=deptVal==='未分科';
    var deptHasDoc=deptIsNone||(deptVal.includes('-'));
    var deptWarn=deptVal&&!deptIsNone&&!deptHasDoc; // 有科別但沒選醫師
    var deptColor=deptIsNone?'color:#92400e;background:#fef3c7;border-color:#fcd34d;':(deptWarn?'color:#dc2626;border-color:#ef4444;':'');
    var missingFields=d.isNew; // 只要勾選新病人就顯示紅框提醒
    // Row group color: A101=0,A102=1, A103-x=2, A104-x=3...
    var bIdx=B_BEDS.findIndex(function(x){return x.id===b.id;});
    var rowGroup;
    if(b.id==='A101')rowGroup=0;
    else if(b.id==='A102')rowGroup=1;
    else{var num=parseInt(b.id.replace(/[^0-9]/g,''));rowGroup=(num-101);}
    var rowEven=rowGroup%2===0;
    var hasAnyContent=!!(d.admitDate||d.tubes&&d.tubes.length||d.source||deptVal||cgFull.length||d.placement);
    var rowBg=missingFields?'background:#fecaca;outline:2px solid #ef4444;':
      (hasAnyContent?'background:#bfdbfe;':'background:#fff;');

    var colIdx=0;
    var warnCls=missingFields?' b-btn-warn':'';
    return '<tr style="'+rowBg+'">'
      +'<td><div class="b-bed-label">'+b.label+'</div></td>'
      +'<td style="'+(d.isNew?(missingFields?'background:#ef4444;':'background:#dbeafe;'):'')+'">'
        +'<input type="checkbox" class="b-check" data-b-bed="'+b.id+'" data-b-field="isNew"'+(d.isNew?' checked':'')+'>'
        +(d.isNew&&missingFields?'<div style="font-size:9px;color:#fff;font-weight:700;background:#dc2626;border-radius:3px;padding:1px 3px;margin-top:2px;">⚠️ 請填寫</div>':'')
      +'</td>'
      +'<td><input type="date" value="'+(d.admitDate||'')+'" data-b-bed="'+b.id+'" data-b-field="admitDate" onchange="saveBInlineField(this)" style="width:100%;padding:5px 6px;border:1px solid '+(d.admitDate?(missingFields?'#ef4444':'#93c5fd'):'var(--border)')+';border-radius:6px;font-size:12px;outline:none;box-sizing:border-box;background:'+(d.admitDate?(missingFields?'#fecaca':'#bfdbfe'):'#fff')+';color:'+(d.admitDate?(missingFields?'#991b1b':'#1d4ed8'):'#1e293b')+';font-weight:'+(d.admitDate?'700':'400')+';"></td>'
      +'<td style="min-width:160px;">'
        +'<button class="b-tube-btn'+(hasTube?' has-tube':'')+warnCls+'" data-b-action="tube" data-b-bed="'+b.id+'">'+tubeLabel+'</button>'
      +'</td>'
      +'<td>'
        +'<button class="b-tube-btn'+((d.bedType&&hasAnyContent)?' has-tube':'')+warnCls+'" data-b-action="bedType" data-b-bed="'+b.id+'">'+(d.bedType||'點擊選擇')+'</button>'
      +'</td>'
      +'<td>'
        +'<button class="b-tube-btn'+(d.source?' has-tube':'')+warnCls+'" data-b-action="source" data-b-bed="'+b.id+'">'+(d.source||'點擊選擇')+'</button>'
      +'</td>'
      +'<td style="min-width:110px;">'
        +'<button class="b-tube-btn'+(cgFull.length?' has-tube':'')+warnCls+'" data-b-action="caregiver" data-b-bed="'+b.id+'">'+cgLabel+'</button>'
      +'</td>'
      +'<td>'
        +'<button class="b-tube-btn'+(deptVal?' has-tube':'')+warnCls+'" data-b-action="dept" data-b-bed="'+b.id+'" style="'+deptColor+'">'+(deptVal||(deptWarn?'⚠️ 缺醫師':'點擊選擇'))+'</button>'
      +'</td>'
      +'<td style="min-width:110px;">'
        +'<button class="b-tube-btn'+(d.placement||d.placementNote?' has-tube':'')+warnCls+'" data-b-action="placement" data-b-bed="'+b.id+'">'+(d.placement||(d.placementNote?d.placementNote:'點擊選擇'))+'</button>'
      +'</td>'

      +'<td style="white-space:nowrap;">'
        +'<button class="btn btn-sm" style="font-size:11px;padding:3px 7px;margin-right:2px;" data-b-action="transfer" data-b-bed="'+b.id+'">轉床</button>'
        +'<button class="btn btn-sm btn-danger" style="font-size:11px;padding:3px 7px;" data-b-action="clear" data-b-bed="'+b.id+'">清除</button>'
      +'</td>'
      +'</tr>';
  }).join('');
  tbody.innerHTML=rows;
}

function onBTableClick(e){
  var el=e.target;
  if(el.classList.contains('b-check')){
    var bid=el.getAttribute('data-b-bed');
    var field=el.getAttribute('data-b-field');
    if(!bData[bid])bData[bid]=getBedDefault(B_BEDS.find(function(b){return b.id===bid;})||{id:bid,type:'double'});
    bData[bid][field]=el.checked;
    saveBData();
    renderBTable();
    return;
  }
  if(el.tagName==='SELECT'&&el.classList.contains('b-select')){
    var bid=el.getAttribute('data-b-bed');
    var field=el.getAttribute('data-b-field');
    if(!bData[bid])bData[bid]=getBedDefault(B_BEDS.find(function(b){return b.id===bid;})||{id:bid,type:'double'});
    bData[bid][field]=el.value;
    saveBData();
    renderBTable();
    return;
  }
  var btn=el.closest('[data-b-action]');
  if(!btn)return;
  var action=btn.getAttribute('data-b-action');
  var bid=btn.getAttribute('data-b-bed');
  if(action==='tube')       openTubePopup(bid);
  else if(action==='caregiver') openCaregiverPopup(bid);
  // bedType is fixed
  else if(action==='source')    openSinglePopup(bid,'source','病人來源',SOURCE_LIST,'');
  else if(action==='dept')      openDeptPopup(bid);
  else if(action==='placement') openPlacementPopup(bid);
  else if(action==='clear')     clearBBed(bid);
  else if(action==='transfer')  openBTransferPopup(bid);
}

function clearBBed(bid){
  var bed=B_BEDS.find(function(b){return b.id===bid;});
  showConfirm('確定清除 '+bid+' 的資料？', function(ok){
    if(!ok)return;
    bData[bid]=getBedDefault(bed||{id:bid,type:'double'});
    saveBData();renderBTable();
  });
}

var bTransferFromBed=null;
function openBTransferPopup(fromBed){
  bTransferFromBed=fromBed;
  document.getElementById('bTransferFrom').textContent=fromBed;
  document.getElementById('bTransferTo').value='';
  document.getElementById('bTransferOverlay').style.display='flex';
  setTimeout(function(){document.getElementById('bTransferTo').focus();},100);
}
function confirmBTransfer(){
  var toBed=document.getElementById('bTransferTo').value.trim();
  document.getElementById('bTransferOverlay').style.display='none';
  if(!toBed||!bTransferFromBed)return;
  var validBed=B_BEDS.find(function(b){return b.id===toBed;});
  if(!validBed){showConfirm('找不到床號「'+toBed+'」，請確認格式（如 A105-1）',function(){});return;}
  var targetData=bData[toBed];
  var hasData=targetData&&((targetData.tubes&&targetData.tubes.length)||targetData.source||targetData.dept);
  if(hasData){showConfirm('⚠️ 床號 '+toBed+' 已有資料，無法轉床。請先清除目標床位資料。',function(){});return;}
  bData[toBed]=JSON.parse(JSON.stringify(bData[bTransferFromBed]||getBedDefault({id:bTransferFromBed,type:'double'})));
  bData[bTransferFromBed]=getBedDefault(B_BEDS.find(function(b){return b.id===bTransferFromBed;})||{id:bTransferFromBed,type:'double'});
  saveBData();renderBTable();
  bTransferFromBed=null;
}

function onBCheck(el){}

