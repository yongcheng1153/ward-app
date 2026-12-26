/* modules/nurse-list.js — 看護一覽表
   （由單檔版 index.html 原樣拆出，內容未更動；載入順序見 index.html） */

/* ── NURSE LIST ── */
var KEY_NURSE_LIST_DATA='ward_nurse_list_data';
var nurseListData=[]; // array of row objects

function getNurseListData(){
  try{var s=ls(KEY_NURSE_LIST_DATA);return s?JSON.parse(s):[];}catch(e){return[];}
}
function saveNurseListData(){lsSet(KEY_NURSE_LIST_DATA,JSON.stringify(nurseListData));}

function openNurseList(){
  nurseListData=getNurseListData();
  // Sync from patients: for each patient, ensure there's at least one row with最新床號
  patients.forEach(function(p){
    var pid=String(p.id).trim();
    var existing=nurseListData.filter(function(r){return String(r.patientId).trim()===pid;});
    if(p.nurse==='家屬'||!p.nurse){
      // 家屬或空白：不新增列；既有紀錄（含歷史看護）一律保留，只同步床號/病歷號/姓名/入院時間
      existing.forEach(function(r){r.bed=p.bed; r.pid=p.pid; r.name=p.name; r.admit=p.admit;});
      return;
    }
    if(!existing.length){
      // Create default row from patient
      nurseListData.push(makeNurseRow(p,null));
    } else {
      // Update fields from patient (bed, pid, name, admit) but don't overwrite nurse-specific fields
      existing.forEach(function(r){
        r.bed=p.bed; r.pid=p.pid; r.name=p.name; r.admit=p.admit;
        if(!r.startDate&&p.admit) r.startDate=normalizeDate(p.admit);
        if(!r.endDate&&p.discharge) r.endDate=normalizeDate(p.discharge);
      });
    }
  });
  saveNurseListData();

  // Update title
  var m=ls(KEY_MONTH)||'';
  var label=m?m.replace('-','年')+'月':'本月';
  document.getElementById('nurseListTitle').textContent='A1病房'+label+'看護一覽表';

  renderNurseList();
  document.getElementById('nurseListOverlay').style.display='flex';
}


function normalizeDate(d){
  if(!d)return '';
  // Convert 2026/5/29 or 2026/05/29 to 2026-05-29
  var parts=(d+'').replace(/\//g,'-').split('-');
  if(parts.length!==3)return d;
  return parts[0]+'-'+parts[1].padStart(2,'0')+'-'+parts[2].padStart(2,'0');
}
function makeNurseRow(p,copyFrom){
  return {
    id:'nr_'+Date.now()+'_'+Math.random().toString(36).slice(2),
    patientId:p?p.id:'',
    bed:p?p.bed:'',
    pid:p?p.pid:'',
    name:p?p.name:'',
    admit:p?p.admit:'',
    nurseName:copyFrom?copyFrom.nurseName:(p?p.nurse:''),
    careMode:copyFrom?copyFrom.careMode:(p&&p.nurseExtra?p.nurseExtra.careMode||'':''),
    careShift:copyFrom?copyFrom.careShift:(p&&p.nurseExtra?p.nurseExtra.careShift||'':''),
    affiliation:copyFrom?copyFrom.affiliation:(p&&p.nurseExtra?p.nurseExtra.affiliation||'':''),
    startDate:copyFrom?'':(p?normalizeDate(p.admit):''),
    endDate:(p&&p.discharge&&!copyFrom)?p.discharge:'',
    note:copyFrom?copyFrom.note:'',
  };
}

function checkNurseList(){
  var norm=function(x){return String(x==null?'':x).trim();};
  var rows=getNurseListData().filter(function(r){return !(r.endDate&&norm(r.endDate));});
  var byPid={};
  patients.forEach(function(p){var k=norm(p.pid);if(k)(byPid[k]=byPid[k]||[]).push(p);});
  var dcList=[],noMatch=[];
  rows.forEach(function(r){
    var label=(r.bed||'—')+' '+(r.name||'')+'（'+(norm(r.pid)||'無病歷號')+'）看護：'+(r.nurseName||'—');
    var ms=norm(r.pid)?byPid[norm(r.pid)]:null;
    if(!ms||!ms.length){noMatch.push(label);return;}
    // 同病歷號有任一位未出院就視為仍在院
    var inHouse=ms.some(function(p){return !norm(p.discharge);});
    if(!inHouse)dcList.push(label);
  });
  var msg='';
  if(dcList.length)msg+='【病人已出院，看護列尚未填結束日期】\n'+dcList.join('\n')+'\n\n';
  if(noMatch.length)msg+='【病歷號在A組清單找不到】\n'+noMatch.join('\n')+'\n\n';
  if(!msg)msg='✓ 核對無誤：所有進行中的看護列，病歷號都對得上A組清單的未出院病人。';
  else msg=msg.replace(/\n+$/,'');
  var el=document.getElementById('alertMsg');
  if(el)el.style.whiteSpace='pre-line';
  showAlert(msg);
}
function closeNurseList(){
  document.getElementById('nurseListOverlay').style.display='none';
}

function renderNurseList(){
  var tbody=document.getElementById('nurseListBody');
  if(!tbody)return;

  // Sort: active first (no endDate), then by bed
  var sorted=nurseListData.slice().sort(function(a,b){
    var aEnd=!!(a.endDate&&a.endDate.trim());
    var bEnd=!!(b.endDate&&b.endDate.trim());
    if(aEnd!==bEnd)return aEnd?1:-1;
    return (a.bed||'').localeCompare(b.bed||'',undefined,{numeric:true,sensitivity:'base'});
  });

  var careModeOpts=getCareModeList();
  var careShiftOpts=getCareShiftList();
  var affiliationOpts=getAffiliationList();

  function sel(opts,val,field,rowId){
    var s='<select style="width:100%;padding:2px 4px;border:1px solid #d1fae5;border-radius:4px;font-size:11px;background:#fff;outline:none;" onchange="updateNurseRow(\''+rowId+'\',\''+field+'\',this.value)">';
    opts.forEach(function(o){s+='<option'+(val===o?' selected':'')+'>'+o+'</option>';});
    return s+'</select>';
  }
  function inp(val,field,rowId,type,placeholder){
    type=type||'text';
    return '<input type="'+type+'" value="'+(val||'')+'" placeholder="'+(placeholder||'')+'" '
      +'style="width:100%;padding:2px 4px;border:1px solid #d1fae5;border-radius:4px;font-size:11px;background:#fff;outline:none;" '
      +'onchange="updateNurseRow(\''+rowId+'\',\''+field+'\',this.value)">';
  }

  var rows=sorted.map(function(r,i){
    var isEnded=!!(r.endDate&&r.endDate.trim());
    var rowBg=isEnded?'background:#cbd5e1;color:#64748b;':'background:'+(i%2===0?'#fff':'#f0fdf4')+';';
    return '<tr style="'+rowBg+'">'
      +'<td style="padding:4px;border:1px solid #d1fae5;text-align:center;">'
        +'<button onclick="duplicateNurseRow(\''+r.id+'\')" style="width:22px;height:22px;border:1px solid #86efac;border-radius:4px;background:#dcfce7;color:#15803d;cursor:pointer;font-size:14px;font-weight:700;line-height:1;padding:0;margin-right:2px;" title="複製此列至下方">＋</button>'
        +'<button onclick="deleteNurseRow(\''+r.id+'\')" style="width:22px;height:22px;border:1px solid #fca5a5;border-radius:4px;background:#fee2e2;color:#dc2626;cursor:pointer;font-size:14px;font-weight:700;line-height:1;padding:0;" title="刪除此列">✕</button>'
      +'</td>'
      +'<td style="padding:4px 8px;border:1px solid #d1fae5;font-weight:700;color:'+(isEnded?'#475569':'#1d4ed8')+';">'+(r.bed||'—')+'</td>'
      +'<td style="padding:4px 8px;border:1px solid #d1fae5;">'+(r.pid||'—')+'</td>'
      +'<td style="padding:4px 8px;border:1px solid #d1fae5;font-weight:600;">'+(r.name||'—')+'</td>'
      +'<td style="padding:4px 8px;border:1px solid #d1fae5;">'+(r.admit||'—')+'</td>'
      +'<td style="padding:4px;border:1px solid #d1fae5;">'+inp(r.nurseName,'nurseName',r.id,'text','看護姓名')+'</td>'
      +'<td style="padding:4px;border:1px solid #d1fae5;">'+sel(careModeOpts,r.careMode,'careMode',r.id)+'</td>'
      +'<td style="padding:4px;border:1px solid #d1fae5;">'+sel(careShiftOpts,r.careShift,'careShift',r.id)+'</td>'
      +'<td style="padding:4px;border:1px solid #d1fae5;">'+sel(affiliationOpts,r.affiliation,'affiliation',r.id)+'</td>'
      +'<td style="padding:4px;border:1px solid #d1fae5;">'+inp(r.startDate,'startDate',r.id,'date','')+'</td>'
      +'<td style="padding:4px;border:1px solid #d1fae5;">'+inp(r.endDate,'endDate',r.id,'date','')+'</td>'
      +'<td style="padding:4px;border:1px solid #d1fae5;">'+inp(r.note,'note',r.id,'text','備註')+'</td>'
      +'</tr>';
  }).join('');

  tbody.innerHTML=rows||'<tr><td colspan="12" style="text-align:center;padding:20px;color:#94a3b8;">尚無資料</td></tr>';
}

function updateNurseRow(rowId,field,val){
  var r=nurseListData.find(function(x){return x.id===rowId;});
  if(!r)return;
  r[field]=val;
  // If endDate was just set, re-sort (re-render)
  saveNurseListData();
  if(field==='endDate'){
    renderNurseList();
    if(val&&String(val).trim()) showAlert('該病人A組表單記得也要確認');
  }
}

function deleteNurseRow(rowId){
  showConfirm('確定要刪除此筆看護記錄？', function(ok){
    if(!ok)return;
    nurseListData=nurseListData.filter(function(x){return x.id!==rowId;});
    saveNurseListData();
    renderNurseList();
  });
}

function duplicateNurseRow(rowId){
  var r=nurseListData.find(function(x){return x.id===rowId;});
  if(!r)return;
  var p=patients.find(function(x){return String(x.id).trim()===String(r.patientId).trim();});
  var newRow=makeNurseRow(p||null,r);
  newRow.patientId=r.patientId;
  newRow.bed=r.bed;newRow.pid=r.pid;newRow.name=r.name;newRow.admit=r.admit;
  newRow.startDate=''; newRow.endDate=''; // clear dates for new assignment
  // Insert after current row
  var idx=nurseListData.findIndex(function(x){return x.id===rowId;});
  nurseListData.splice(idx+1,0,newRow);
  saveNurseListData();
  renderNurseList();
}

const KEY_ADMIN_PASS='ward_admin_pass';
const KEY_PASS='ward_password', KEY_MONTH='ward_month', KEY_PATIENTS='ward_patients';
const KEY_NURSE_LIST='ward_nurse_list', KEY_DX_LIST='ward_dx_list';
const DEFAULT_NURSES=['翠英','美容','鳳棋','玉珍','劉蘭','明月','小傅','書維','如美','美慧','外傭','1對1','第一','家屬'];
const DEFAULT_DX=['Pn','UTI','Sepsis','cellulitis','腸胃出血','CVA','惡病質','seizure','休克','虛弱','心衰竭','流感','ESRD'];
const PANEL_CFG={
  fall:{icon:'🚶',title:'高跌—細項',color:'#ef4444'},
  dnr: {icon:'📋',title:'DNR—細項',color:'#8b5cf6'},
  iso: {icon:'🦠',title:'接觸隔離—細項',color:'#0891b2'},
  rest:{icon:'🔗',title:'約束—細項',color:'#f59e0b'},
  wound:{icon:'🩹',title:'壓瘡—細項',color:'#ec4899'},
  dc:  {icon:'🚪',title:'出服—細項',color:'#16a34a'},
};
const STAT_COLORS={fall:'#ef4444',dnr:'#8b5cf6',iso:'#0891b2',rest:'#f59e0b',wound:'#ec4899',dc:'#16a34a'};
let patients=[], detailPatientId=null, detailField=null, popupPatientId=null, popupField=null, popupSelectedChip=null;

