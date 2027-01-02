/* modules/a-popup.js — A組：儲存格彈窗、轉床、床號編輯、新增／刪除病人
   （由單檔版 index.html 原樣拆出，內容未更動；載入順序見 index.html） */
/* ── CELL POPUP ── */
var _fromPlacePid=null;
function openFromPlacePopup(e,patientId){
  _fromPlacePid=patientId;
  var p=patients.find(function(x){return String(x.id).trim()===String(patientId).trim();});
  if(!p)return;
  var cur=p.fromPlace||'';
  var note=p.fromPlaceNote||'';
  document.getElementById('popupTitle').textContent=(p.name||patientId)+' — 來自';
  document.getElementById('popupBody').innerHTML=
    '<div style="margin-bottom:8px;font-size:12px;color:var(--text-muted);">選擇來源</div>'
    +'<div class="tube-option" onclick="selectFromPlaceOpt(\'家\')">'
    +'<input type="radio" name="fromplace_opt" value="家"'+(cur==='家'?' checked':'')+'>'
    +'<label style="flex:1;pointer-events:none;">家</label></div>'
    +'<div id="fromPlaceNoteWrap" style="margin-top:12px;border-top:1px solid var(--border);padding-top:10px;">'
    +'<div style="font-size:12px;color:var(--text-muted);margin-bottom:6px;">其他（填入名稱）</div>'
    +'<input type="text" id="fromPlaceNoteInput" placeholder="例：○○安養院" value="'+esc(note)+'" style="width:100%;padding:8px 12px;border:1px solid var(--border);border-radius:8px;font-size:14px;outline:none;">'
    +'</div>';
  var popup=document.getElementById('cellPopup');popup.style.display='block';
  if(e&&e.target){
    var rect=e.target.closest('td').getBoundingClientRect();
    var top=rect.bottom+4,left=rect.left;
    if(top+400>window.innerHeight)top=Math.max(8,window.innerHeight-408);
    if(left+320>window.innerWidth)left=window.innerWidth-330;
    popup.style.top=Math.max(8,top)+'px';popup.style.left=Math.max(8,left)+'px';
  }
  document.getElementById('cellPopupOverlay').classList.add('open');
  document.querySelector('#cellPopup .btn-primary').onclick=saveFromPlacePopup;
}
function selectFromPlaceOpt(val){
  var radio=document.querySelector('#popupBody input[name="fromplace_opt"][value="'+val+'"]');
  if(!radio)return;
  // radio已被瀏覽器設為checked，所以二次點擊需要透過data屬性判斷
  var body=document.getElementById('popupBody');
  var lastVal=body.getAttribute('data-last-fromplace');
  if(lastVal===val){
    radio.checked=false;
    body.setAttribute('data-last-fromplace','');
  } else {
    body.setAttribute('data-last-fromplace',val);
  }
}
function saveFromPlacePopup(){
  if(!_fromPlacePid)return;
  var p=patients.find(function(x){return String(x.id).trim()===String(_fromPlacePid).trim();});
  if(!p){closeCellPopup();return;}
  var radio=document.querySelector('#popupBody input[name="fromplace_opt"]:checked');
  var note=document.getElementById('fromPlaceNoteInput');
  p.fromPlace=radio?radio.value:'';
  p.fromPlaceNote=note?note.value.trim():'';
  savePatients();
  _fromPlacePid=null;
  closeCellPopup();
  document.querySelector('#cellPopup .btn-primary').onclick=saveCellPopup;
  renderA();
}
function openDoctorPopupA(e,patientId){
  _doctorPopupPid=patientId;
  var p=patients.find(function(x){return String(x.id).trim()===String(patientId).trim();});
  if(!p)return;
  var curFull=p.doctor||'';
  var curDept=curFull.includes('-')?curFull.split('-')[0]:curFull;
  var curDoc=curFull.includes('-')?curFull.split('-').slice(1).join('-'):'';
  document.getElementById('popupTitle').textContent=(p.name||patientId)+' — 主治醫師';
  document.getElementById('popupBody').innerHTML=buildDoctorAccordionA(curDept,curDoc);
  var popup=document.getElementById('cellPopup');popup.style.display='block';
  if(e&&e.target){
    var rect=e.target.closest('td').getBoundingClientRect();
    var maxH=window.innerHeight*0.8;
    var top=rect.bottom+4,left=rect.left;
    if(top+maxH>window.innerHeight)top=Math.max(8,window.innerHeight-maxH-8);
    if(left+320>window.innerWidth)left=window.innerWidth-330;
    popup.style.top=Math.max(8,top)+'px';popup.style.left=Math.max(8,left)+'px';
  }
  document.getElementById('cellPopupOverlay').classList.add('open');
  document.querySelector('#cellPopup .btn-primary').onclick=saveDoctorPopupA;
}
function buildDoctorAccordionA(selDept,selDoc){
  var depts=getDeptBList();
  var deptList='<div style="font-size:12px;color:var(--text-muted);margin-bottom:6px;">科別</div>'
    +depts.map(function(o){
      var isWarn=o==='未分科';
      var isOpen=selDept===o;
      return '<div class="tube-option" onclick="selectDoctorDeptA(\''+o+'\')" style="'+(isOpen?'background:#e0f2fe;border-radius:6px;':'')+'">'
        +'<input type="radio" name="adept_opt" value="'+o+'"'+(isOpen?' checked':'')+'>'
        +'<label style="flex:1;pointer-events:none;'+(isWarn?'color:#92400e;':'')+(isOpen?'font-weight:700;color:#0e7490;':'')+'">'+(isWarn?'⚠️ ':'')+o+'</label>'
        +'<span style="color:#94a3b8;font-size:11px;pointer-events:none;">'+(isOpen?'›':'')+'</span>'
        +'</div>';
    }).join('');

  var docList='';
  if(selDept&&selDept!=='未分科'){
    var list=getDoctorsByDept(selDept);
    docList='<div style="font-size:12px;color:var(--text-muted);margin-bottom:6px;">醫師</div>'
      +(list.length?list.map(function(doc){
        return '<div class="tube-option" onclick="selectDoctorDocA(this)">'
          +'<input type="radio" name="adoc_opt" value="'+doc+'"'+(selDoc===doc?' checked':'')+'>'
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
function selectDoctorDeptA(dept){
  var p=patients.find(function(x){return String(x.id).trim()===String(_doctorPopupPid).trim();});
  var curDoc=p&&p.doctor&&p.doctor.split('-').slice(1).join('-')||'';
  document.getElementById('popupBody').innerHTML=buildDoctorAccordionA(dept,curDoc);
}
function selectDoctorDocA(row){
  document.querySelectorAll('#popupBody input[name="adoc_opt"]').forEach(function(r){r.checked=false;});
  row.querySelector('input').checked=true;
}
function saveDoctorPopupA(){
  if(!_doctorPopupPid)return;
  var deptSel=document.querySelector('#popupBody input[name="adept_opt"]:checked');
  var docSel=document.querySelector('#popupBody input[name="adoc_opt"]:checked');
  if(!deptSel){closeCellPopup();return;}
  var dept=deptSel.value;
  var val=dept;
  if(dept!=='未分科'){
    if(!docSel){showAlert('⚠️ 請選擇主治醫師');return;}
    val=dept+'-'+docSel.value;
  }
  var p=patients.find(function(x){return String(x.id).trim()===String(_doctorPopupPid).trim();});
  if(p){p.doctor=val;savePatients();}
  _doctorPopupPid=null;
  closeCellPopup();
  document.querySelector('#cellPopup .btn-primary').onclick=saveCellPopup;
  renderA();
}
function openCellPopup(e,patientId,field){
  e.stopPropagation();
  const p=patients.find(function(x){return x.id===patientId;});if(!p)return;
  popupPatientId=patientId;popupField=field;popupSelectedChip=null;
  let title='',bodyHtml='';
  if(field==='nurse'){
    title='看護';
    var nurseList2=getNurseList();var cur2=p.nurse||'';
    var cm2=getCareModeList();var cs2=getCareShiftList();var af2=getAffiliationList();
    var nExtra=p.nurseExtra||{careMode:'',careShift:'',affiliation:''};
    bodyHtml='<div style="font-size:11px;font-weight:700;color:var(--text-muted);margin-bottom:4px;">👤 姓名</div>'
      +'<div class="option-chips">'
      +nurseList2.map(function(n){return '<span class="option-chip'+(n===cur2?' selected':'')
        +'" onclick="selectChip(this,\''+n.replace(/'/g,"\\'")+'\')" >'+n+'</span>';}).join('')
      +'</div><div class="popup-divider">或手動輸入</div><input class="popup-input" id="popupInput" value="'+cur2+'" placeholder="兩個一對一填這裡，看護一欄表記得要手動新增" oninput="updateForeignerNameVisibility()">'
      +'<div id="foreignerNameWrap" style="display:'+(cur2==='外傭'?'block':'none')+';margin-top:8px;">'
      +'<div style="font-size:11px;font-weight:700;color:#dc2626;margin-bottom:4px;">⚠️ 外傭姓名（必填）</div>'
      +'<input class="popup-input" id="foreignerNameInput" value="'+(p.nurseExtraName||'')+'" placeholder="請輸入外傭姓名">'
      +'</div>'
      +'<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-top:10px;">'
      +'<div><div style="font-size:11px;font-weight:700;color:var(--text-muted);margin-bottom:4px;">🏷️ 照護模式</div>'
      +'<div style="display:flex;flex-wrap:wrap;gap:4px;" id="nursePopupCareMode">'
      +cm2.map(function(o){var sel=nExtra.careMode===o;return '<span data-selected="'+(sel?'1':'0')+'" style="padding:3px 10px;border:1.5px solid '+(sel?'#1d4ed8':'#e2e8f0')+';border-radius:14px;font-size:11px;cursor:pointer;background:'+(sel?'#1d4ed8':'#fff')+';color:'+(sel?'#fff':'#374151')
        +'" onclick="selectNurseExtra(this,\'careMode\')">'+o+'</span>';}).join('')
      +'</div></div>'
      +'<div><div style="font-size:11px;font-weight:700;color:var(--text-muted);margin-bottom:4px;">🕐 班別</div>'
      +'<div style="display:flex;flex-wrap:wrap;gap:4px;" id="nursePopupCareShift">'
      +cs2.map(function(o){var sel=nExtra.careShift===o;return '<span data-selected="'+(sel?'1':'0')+'" style="padding:3px 10px;border:1.5px solid '+(sel?'#1d4ed8':'#e2e8f0')+';border-radius:14px;font-size:11px;cursor:pointer;background:'+(sel?'#1d4ed8':'#fff')+';color:'+(sel?'#fff':'#374151')
        +'" onclick="selectNurseExtra(this,\'careShift\')">'+o+'</span>';}).join('')
      +'</div></div>'
      +'<div><div style="font-size:11px;font-weight:700;color:var(--text-muted);margin-bottom:4px;">🏢 隸屬</div>'
      +'<div style="display:flex;flex-wrap:wrap;gap:4px;" id="nursePopupAffiliation">'
      +af2.map(function(o){var sel=nExtra.affiliation===o;return '<span data-selected="'+(sel?'1':'0')+'" style="padding:3px 10px;border:1.5px solid '+(sel?'#1d4ed8':'#e2e8f0')+';border-radius:14px;font-size:11px;cursor:pointer;background:'+(sel?'#1d4ed8':'#fff')+';color:'+(sel?'#fff':'#374151')
        +'" onclick="selectNurseExtra(this,\'affiliation\')">'+o+'</span>';}).join('')
      +'</div></div>'
      +'</div>';
  } else if(field==='dx'){
    title='診斷';const list=getDxList();const cur=p.dx||'';
    bodyHtml='<div class="option-chips">'
      +list.map(function(d){return '<span class="option-chip'+(d===cur?' selected':'')+'" onclick="selectChip(this,\''+d.replace(/'/g,"\\'")+'\')" >'+d+'</span>';}).join('')
      +'</div><div class="popup-divider">或手動輸入</div><input class="popup-input" id="popupInput" value="'+cur+'" placeholder="自訂診斷">';
  } else if(field==='pid'){
    title='病歷號';
    bodyHtml='<input class="popup-input" id="popupInput" type="text" value="'+(p.pid||'')+'" placeholder="輸入病歷號">';
  } else if(field==='name'){
    title='姓名';
    bodyHtml='<input class="popup-input" id="popupInput" type="text" value="'+(p.name||'')+'" placeholder="輸入姓名">';
  } else if(field==='admit'){
    title='入院日期';
    bodyHtml='<input class="popup-input" id="popupInput" type="text" value="'+(p.admit||'')+'" placeholder="例：2026/05/29">';
  } else if(field==='gender'){
    title='性別';
    var curG=p.gender||'';
    bodyHtml='<div class="option-chips">'
      +['男','女'].map(function(g){return '<span class="option-chip'+(g===curG?' selected':'')+'" onclick="selectChip(this,\''+g+'\')" >'+g+'</span>';}).join('')
      +'</div><div class="popup-divider">或手動輸入</div><input class="popup-input" id="popupInput" value="'+curG+'" placeholder="自訂性別">';
  } else if(field==='birth'){
    title='出生年（民國）';
    bodyHtml='<input class="popup-input" id="popupInput" type="number" min="1" max="120" value="'+(p.birth||'')+'" placeholder="例：55">';
  } else if(field==='admit_a1'){
    title='入A1日期';
    bodyHtml='<input class="popup-input" id="popupInput" type="date" value="'+(p.admit_a1||'')+'">';
  } else if(field==='discharge'){
    title='出院日期';
    const ext=p.dischargeExt||'';
    const extBed=p.dischargeExtBed||'';
    bodyHtml='<input class="popup-input" id="popupInput" type="date" value="'+(p.discharge||'')+'">'
      +'<div style="font-size:11px;color:var(--text-muted);margin:6px 0 10px;">填入→標記已出院；清空→恢復在院</div>'
      +'<div style="display:flex;gap:16px;margin-bottom:10px;flex-wrap:wrap;">'
      +'<label style="display:flex;align-items:center;gap:6px;font-size:13px;font-weight:500;cursor:pointer;">'
      +'<input type="checkbox" id="popupExternal" onchange="onDischargeOptionChange(this)"'+(ext==='外轉'?' checked':'')+'>外轉</label>'
      +'<label style="display:flex;align-items:center;gap:6px;font-size:13px;font-weight:500;cursor:pointer;">'
      +'<input type="checkbox" id="popupTomorrow" onchange="onDischargeOptionChange(this)"'+(ext==='今辦明出'?' checked':'')+'>今辦明出</label>'
      +'<label style="display:flex;align-items:center;gap:6px;font-size:13px;font-weight:500;cursor:pointer;">'
      +'<input type="checkbox" id="popupDeath" onchange="onDischargeOptionChange(this)"'+(ext==='死亡'?' checked':'')+'>死亡</label></div>'
      +'<div id="extBedWrap" style="display:'+(ext==='外轉'?'block':'none')+';margin-top:4px;">'
      +'<div style="font-size:12px;color:var(--text-muted);margin-bottom:4px;">外轉目標床位</div>'
      +'<input type="text" id="popupExtBed" placeholder="例：B201" value="'+extBed+'" style="width:100%;padding:8px 12px;border:1px solid var(--border);border-radius:8px;font-size:14px;outline:none;">'
      +'</div>';
  }
  document.getElementById('popupTitle').textContent=title;
  document.getElementById('popupBody').innerHTML=bodyHtml;
  const popup=document.getElementById('cellPopup');popup.style.display='block';
  const rect=e.target.closest('td').getBoundingClientRect();
  let top=rect.bottom+4,left=rect.left;
  if(top+300>window.innerHeight)top=rect.top-300;
  if(left+320>window.innerWidth)left=window.innerWidth-330;
  popup.style.top=Math.max(8,top)+'px';popup.style.left=Math.max(8,left)+'px';
  document.getElementById('cellPopupOverlay').classList.add('open');
  const inp=document.getElementById('popupInput');
  if(inp){
    inp.addEventListener('keydown',function(ev){if(ev.key==='Enter')saveCellPopup();if(ev.key==='Escape')closeCellPopup();});
    inp.addEventListener('input',function(){popupSelectedChip=null;document.querySelectorAll('.option-chip.selected').forEach(function(c){c.classList.remove('selected');});});
    setTimeout(function(){inp.focus();},50);
  }
}
function onDischargeOptionChange(el){
  if(el.checked){
    ['popupExternal','popupTomorrow','popupDeath'].forEach(function(id){
      if(id!==el.id){var o=document.getElementById(id);if(o)o.checked=false;}
    });
  }
  toggleExtBedInput();
}
function toggleExtBedInput(){
  var cb=document.getElementById('popupExternal');
  var wrap=document.getElementById('extBedWrap');
  if(wrap)wrap.style.display=(cb&&cb.checked)?'block':'none';
}
function selectNurseExtra(el,group){
  var wasSelected=el.getAttribute('data-selected')==='1';
  var groupEl=document.getElementById('nursePopup'+group.charAt(0).toUpperCase()+group.slice(1));
  if(groupEl)groupEl.querySelectorAll('span').forEach(function(s){
    s.setAttribute('data-selected','0');
    s.style.background='#fff';s.style.color='#374151';s.style.borderColor='#e2e8f0';
  });
  if(!wasSelected){
    el.setAttribute('data-selected','1');
    el.style.background='#1d4ed8';el.style.color='#fff';el.style.borderColor='#1d4ed8';
  }
}
function getNurseExtraSelections(){
  var result={careMode:'',careShift:'',affiliation:''};
  ['careMode','careShift','affiliation'].forEach(function(g){
    var gEl=document.getElementById('nursePopup'+g.charAt(0).toUpperCase()+g.slice(1));
    if(!gEl)return;
    gEl.querySelectorAll('span[data-selected="1"]').forEach(function(s){
      result[g]=s.textContent.trim();
    });
  });
  return result;
}
function selectChip(el,value){
  const was=el.classList.contains('selected');
  document.querySelectorAll('.option-chip').forEach(function(c){c.classList.remove('selected');});
  if(!was){el.classList.add('selected');popupSelectedChip=value;}else{popupSelectedChip=null;}
  const inp=document.getElementById('popupInput');if(inp)inp.value=popupSelectedChip||'';
  updateForeignerNameVisibility();
}
function updateForeignerNameVisibility(){
  var inp=document.getElementById('popupInput');
  var wrap=document.getElementById('foreignerNameWrap');
  if(!wrap)return;
  var val=inp?inp.value.trim():'';
  wrap.style.display=(val==='外傭')?'block':'none';
}
function saveCellPopup(){
  if(popupField==='__transfer__'){
    const p=patients.find(function(x){return x.id===popupPatientId;});if(!p)return;
    const newBed=(document.getElementById('popupInput')||{}).value;
    if(!newBed||!newBed.trim()){alert('請輸入新床號');return;}
    if(!p.prevBeds)p.prevBeds=[];p.prevBeds.push(p.bed);p.bed=newBed.trim();
    savePatients();closeCellPopup();renderA();return;
  }
  const p=patients.find(function(x){return x.id===popupPatientId;});if(!p)return;
  const val=popupSelectedChip!==null?popupSelectedChip:((document.getElementById('popupInput')||{}).value||'');
  var _oldNurse=(popupField==='nurse'?p.nurse||'':'');
  var _prevDis=(popupField==='discharge')?{d:p.discharge||'',e:p.dischargeExt||'',b:p.dischargeExtBed||''}:null;   // 出院日期改之前的值（約束截止時間視窗的「填錯了」要用）
  p[popupField]=(val+'').trim();
  if(popupField==='discharge'){
    const ext=document.getElementById('popupExternal');
    const tom=document.getElementById('popupTomorrow');
    const death=document.getElementById('popupDeath');
    const extBedEl=document.getElementById('popupExtBed');
    if(ext&&ext.checked){
      var bedVal=extBedEl?extBedEl.value.trim():'';
      if(!bedVal){showAlert('請填入轉出床號');return;}
      p.dischargeExt='外轉';p.dischargeExtBed=bedVal;
    }
    else if(tom&&tom.checked){p.dischargeExt='今辦明出';p.dischargeExtBed='';}
    else if(death&&death.checked){p.dischargeExt='死亡';p.dischargeExtBed='';}
    else{p.dischargeExt='';p.dischargeExtBed='';}
  }
  if(popupField==='nurse'){
    var newExtra=getNurseExtraSelections();
    var oldNurse=_oldNurse;
    var newNurse=(popupSelectedChip!==null?popupSelectedChip:((document.getElementById('popupInput')||{}).value||'')).trim();
    // 看護改成家屬／空白：先確認，不直接刪除一覽表資料
    if((newNurse==='家屬'||newNurse==='')&&oldNurse!==newNurse){
      var _lbl=newNurse||'空白';
      var _pidStr=String(p.id).trim();
      var _rowsOf=function(){return getNurseListData().filter(function(r){return String(r.patientId).trim()===_pidStr;});};
      closeCellPopup();
      showYesNo(newNurse?'看護換成家屬嗎？':'確定要清除看護嗎？',function(ok){
        if(ok){
          var today=_todayLocalStr();
          nurseListData=getNurseListData();
          nurseListData.forEach(function(r){
            if(String(r.patientId).trim()===_pidStr&&!(r.endDate&&String(r.endDate).trim()))r.endDate=today;
          });
          saveNurseListData();
          p.nurseExtra=newExtra;p.nurseExtraName='';
          savePatients();renderA();
        } else {
          showYesNo(newNurse?'本來就是家屬？':'本來就沒有看護？',function(ok2){
            if(ok2){
              nurseListData=getNurseListData().filter(function(r){return String(r.patientId).trim()!==_pidStr;});
              saveNurseListData();
              p.nurseExtra=newExtra;p.nurseExtraName='';
              savePatients();renderA();
            } else {
              // 視為誤點：還原看護欄，不做任何調整
              p.nurse=oldNurse;
              savePatients();renderA();
            }
          });
        }
      });
      return;
    }
    // 外傭必填名字
    var foreignerName='';
    if(newNurse==='外傭'){
      var fInp=document.getElementById('foreignerNameInput');
      foreignerName=fInp?fInp.value.trim():'';
      if(!foreignerName){showAlert('⚠️ 請填入外傭姓名');return;}
    }
    // 家屬或空白不加入看護一覽表
    var skipList=(newNurse==='家屬'||newNurse==='');
    p.nurseExtraName=foreignerName; // 儲存外傭姓名
    var isChange=!!(oldNurse&&newNurse&&oldNurse!==newNurse);
    p.nurseExtra=newExtra;
    if(!skipList){
      // 一覽表中nurseName：外傭顯示外傭姓名，其他顯示newNurse
      var nurseListDisplayName=foreignerName||newNurse;
      nurseListData=getNurseListData();
      var existingRows=nurseListData.filter(function(r){return String(r.patientId).trim()===String(p.id).trim();});
      var activeRow=existingRows.find(function(r){return !r.endDate;});
      var targetRow=activeRow||(existingRows.length?existingRows[existingRows.length-1]:null);
      if(isChange&&targetRow){
        savePatients();closeCellPopup();renderA();
        showConfirm('是否更換看護？（'+oldNurse+' → '+newNurse+'）', function(ok){
          if(ok){
            var today=_todayLocalStr();
            var _idT=String(p.id).trim(), _pidT=String(p.pid||'').trim();
            // 同一病歷號、尚未填結束日期的看護列
            var activeRows=nurseListData.filter(function(r){
              if(r.endDate&&String(r.endDate).trim())return false;
              return String(r.patientId).trim()===_idT||(_pidT&&String(r.pid||'').trim()===_pidT);
            });
            var doReplace=function(rowsToEnd){
              var base=rowsToEnd[0];
              rowsToEnd.forEach(function(r){if(!r.endDate)r.endDate=today;});
              var newRow=makeNurseRow(p,base);
              newRow.nurseName=nurseListDisplayName;
              newRow.careMode=newExtra.careMode||base.careMode;
              newRow.careShift=newExtra.careShift||base.careShift;
              newRow.affiliation=newExtra.affiliation||base.affiliation;
              newRow.startDate=today; newRow.endDate='';
              var idx2=nurseListData.findIndex(function(x){return x.id===base.id;});
              nurseListData.splice(idx2+1,0,newRow);
            };
            if(activeRows.length>=2){
              showYesNo('這個病人有兩位看護，是否都要修改?',function(all){
                if(all){
                  doReplace(activeRows);
                  saveNurseListData();
                  showAlert('記得增加第二位看護的資料');
                } else {
                  // 只改 A 組看護欄（已儲存），一覽表不動
                  showAlert('記得要改看護一覽表的看護');
                }
              });
              return;
            }
            doReplace([activeRows.length?activeRows[0]:targetRow]);
          } else {
            targetRow.nurseName=nurseListDisplayName;
            targetRow.careMode=newExtra.careMode||targetRow.careMode;
            targetRow.careShift=newExtra.careShift||targetRow.careShift;
            targetRow.affiliation=newExtra.affiliation||targetRow.affiliation;
          }
          saveNurseListData();
        });
        return;
      } else if(targetRow){
        targetRow.nurseName=nurseListDisplayName;
        targetRow.careMode=newExtra.careMode||targetRow.careMode;
        targetRow.careShift=newExtra.careShift||targetRow.careShift;
        targetRow.affiliation=newExtra.affiliation||targetRow.affiliation;
        if(!targetRow.startDate)targetRow.startDate=normalizeDate(p.admit);
      } else {
        var newR=makeNurseRow(p,null);
        newR.nurseName=nurseListDisplayName;
        nurseListData.push(newR);
      }
      saveNurseListData();
    } else {
      // 家屬或空白且沒有變動：不動一覽表
    }
  }
  savePatients();closeCellPopup();renderA();
  if(_prevDis)restEndCheck(p,_prevDis);   // 填完出院日期按確認 → 有約束還沒填截止時間就強制跳窗
}
function closeCellPopup(){
  document.getElementById('cellPopup').style.display='none';
  document.getElementById('cellPopupOverlay').classList.remove('open');
  popupPatientId=null;popupField=null;popupSelectedChip=null;
  var saveBtn=document.querySelector('#cellPopup .btn-primary');
  if(saveBtn)saveBtn.onclick=saveCellPopup; // 還原預設儲存行為，避免自訂彈窗（床號編輯/主治醫師/來自等）取消後殘留影響下一次開啟
}

/* ── 出院後「約束截止時間」強制填入（填完出院日期按確認後跳出；背景反灰凍結，不填不能關） ── */
var _restEndPid=null,_restEndPrev=null,_restEndIdx=[];
function restEndNeeded(p){   // 哪幾筆約束還沒有截止時間（空白的預設約束方塊不算，要有開始時間／方式／原因其中之一才算真的約束）
  if(!p||!p.rest||!p.discharge)return [];   // 外轉／今辦明出／死亡／一般出院都強制
  var blocks=(p.details&&p.details.rest&&p.details.rest.restBlocks)||[],out=[];
  blocks.forEach(function(b,i){
    if(b.endTime&&String(b.endTime).trim())return;
    if(b.startTime||(b.methods&&b.methods.length)||b.reason)out.push(i);
  });
  return out;
}
function restEndCheck(p,prev){
  var idx=restEndNeeded(p);if(!idx.length)return;
  restEndOpen(p,idx,prev);
}
function restEndOpen(p,idx,prev){
  _restEndPid=String(p.id).trim();_restEndPrev=prev||null;_restEndIdx=idx;
  var old=document.getElementById('restEndOverlay');if(old)old.remove();
  var dIso=(typeof normalizeDate==='function'?normalizeDate(p.discharge):p.discharge)||'';
  if(!/^\d{4}-\d{2}-\d{2}$/.test(dIso))dIso='';
  var blocks=p.details.rest.restBlocks;
  var rows=idx.map(function(i){
    var b=blocks[i];
    var st=b.startTime?String(b.startTime).replace('T',' ').slice(0,16):'（未填開始時間）';
    return '<div style="margin-top:14px;">'
      +(idx.length>1?'<div style="font-size:12px;font-weight:700;color:#92400e;margin-bottom:6px;">約束 '+(i+1)+'　開始：'+esc(st)+'</div>':'<div style="font-size:12px;color:#92400e;margin-bottom:6px;">開始：'+esc(st)+'</div>')
      +buildHourPicker('restEnd_'+i,'',true,'#d97706')
      +'</div>';
  }).join('');
  var ov=document.createElement('div');ov.id='restEndOverlay';
  ov.style.cssText='position:fixed;inset:0;z-index:9997;background:rgba(15,23,42,.62);-webkit-backdrop-filter:grayscale(1) blur(2px);backdrop-filter:grayscale(1) blur(2px);display:flex;align-items:center;justify-content:center;';
  ov.innerHTML='<div role="dialog" aria-modal="true" style="background:#fff;border-radius:14px;padding:26px 28px 22px;width:460px;max-width:92vw;box-shadow:0 12px 40px rgba(0,0,0,.35);border-top:6px solid #f59e0b;">'
    +'<div style="font-size:13px;font-weight:800;color:#d97706;margin-bottom:10px;">⚠️ 請先填入約束截止時間</div>'
    +'<div style="font-size:17px;font-weight:700;line-height:1.7;color:#0f172a;">'+esc(p.bed||'')+'　'+esc(p.pid||'')+'　'+esc(p.name||'')+'<br>約束截止時間為</div>'
    +rows
    +'<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:22px;">'
    +(_restEndPrev?'<button type="button" onclick="restEndUndo()" style="border:none;background:none;color:#64748b;font-size:12px;text-decoration:underline;cursor:pointer;padding:4px 0;">出院日期填錯了，復原</button>':'<span></span>')
    +'<button type="button" onclick="restEndSave()" style="padding:10px 28px;border:none;border-radius:8px;background:#1d4ed8;color:#fff;font-size:15px;font-weight:700;cursor:pointer;">確認</button>'
    +'</div></div>';
  document.body.appendChild(ov);
  // 出院日期當預設日期，時間一定要自己選（避免不小心用預設值）
  idx.forEach(function(i){var de=document.getElementById('restEnd_'+i+'_date');if(de)de.value=dIso;});
  document.addEventListener('keydown',_restEndKey,true);
  setTimeout(function(){var f=document.getElementById('restEnd_'+idx[0]+'_hour');if(f)f.focus();},50);
}
function _restEndKey(ev){   // 凍結：Esc 不能關，Enter＝確認
  if(!document.getElementById('restEndOverlay'))return;
  if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();}
  else if(ev.key==='Enter'&&ev.target&&ev.target.tagName!=='BUTTON'){ev.preventDefault();restEndSave();}
}
function restEndClose(){
  var ov=document.getElementById('restEndOverlay');if(ov)ov.remove();
  document.removeEventListener('keydown',_restEndKey,true);
  _restEndPid=null;_restEndPrev=null;_restEndIdx=[];
}
function restEndSave(){
  var p=patients.find(function(x){return String(x.id).trim()===_restEndPid;});
  if(!p){restEndClose();return;}
  var blocks=p.details.rest.restBlocks,vals={};
  for(var k=0;k<_restEndIdx.length;k++){
    var i=_restEndIdx[k];
    var d=(document.getElementById('restEnd_'+i+'_date')||{}).value,h=(document.getElementById('restEnd_'+i+'_hour')||{}).value;
    if(!d||!h){showAlert('⚠️ 請把約束截止時間的「日期」和「時」都填好');return;}
    var v=d+'T'+h+':00:00',st=blocks[i].startTime;
    if(st&&v<String(st).replace(' ','T').slice(0,13)+':00:00'){showAlert('⚠️ 約束截止時間不能早於開始時間（'+String(st).replace('T',' ').slice(0,16)+'）');return;}
    vals[i]=v;
  }
  Object.keys(vals).forEach(function(i){blocks[i].endTime=vals[i];});
  savePatients();restEndClose();renderA();
}
function restEndUndo(){   // 出院日期填錯了 → 還原成填之前的出院日期，視窗關閉（約束截止時間不動）
  var p=patients.find(function(x){return String(x.id).trim()===_restEndPid;});
  var prev=_restEndPrev;
  if(p&&prev){p.discharge=prev.d;p.dischargeExt=prev.e;p.dischargeExtBed=prev.b;savePatients();}
  restEndClose();renderA();
}

/* ── TRANSFER ── */
function openTransferPopup(e,patientId){
  if(e&&e.stopPropagation)e.stopPropagation();
  patientId=String(patientId).trim();
  const p=patients.find(function(x){return String(x.id).trim()===patientId;});if(!p)return;
  popupPatientId=patientId;popupField='__transfer__';
  document.getElementById('popupTitle').textContent='變更床號';
  document.getElementById('popupBody').innerHTML='<div style="font-size:12px;color:var(--text-muted);margin-bottom:8px;">目前：<strong style="color:var(--primary);">'+p.bed+'</strong></div><input class="popup-input" id="popupInput" type="text" placeholder="輸入新床號"><div style="font-size:11px;color:var(--text-muted);margin-top:6px;">舊床號將保留於下方</div>';
  const popup=document.getElementById('cellPopup');popup.style.display='block';
  const rect=e.target.getBoundingClientRect();
  let top=rect.bottom+4,left=rect.left;
  if(left+260>window.innerWidth)left=window.innerWidth-270;
  popup.style.top=Math.max(8,top)+'px';popup.style.left=Math.max(8,left)+'px';
  document.getElementById('cellPopupOverlay').classList.add('open');
  const inp=document.getElementById('popupInput');
  if(inp){inp.addEventListener('keydown',function(ev){if(ev.key==='Enter')saveCellPopup();if(ev.key==='Escape')closeCellPopup();});setTimeout(function(){inp.focus();},50);}
}

/* ── 床號編輯（修正打字錯誤用，不產生轉床紀錄；跟「轉床」是兩件事）── */
var _bedEditPid=null;
function openBedEditPopup(e,patientId){
  if(e&&e.stopPropagation)e.stopPropagation();
  patientId=String(patientId).trim();
  const p=patients.find(function(x){return String(x.id).trim()===patientId;});if(!p)return;
  _bedEditPid=patientId;
  var prevList=(p.prevBeds||[]).slice().reverse(); // 由近到遠排列：舊床號、更舊床號...
  var rowsHtml='<div style="margin-bottom:10px;"><div style="font-size:11px;font-weight:700;color:var(--text-muted);margin-bottom:4px;">新床號（目前）</div>'
    +'<input class="popup-input" id="bedEdit_cur" value="'+esc(p.bed||'')+'" placeholder="床號"></div>'
    +prevList.map(function(b,i){
      var label=i===0?'舊床號':'更舊床號'+(i>1?'（'+i+'）':'');
      return '<div style="margin-bottom:10px;"><div style="font-size:11px;font-weight:700;color:var(--text-muted);margin-bottom:4px;">'+label+'</div>'
        +'<input class="popup-input" id="bedEdit_prev_'+i+'" value="'+esc(b)+'" placeholder="床號"></div>';
    }).join('');
  document.getElementById('popupTitle').textContent='編輯床號';
  document.getElementById('popupBody').innerHTML=
    '<div style="font-size:11px;color:var(--text-muted);margin-bottom:10px;">直接修正床號內容（例如打字打錯），不會產生新的轉床紀錄。若是要把病人實際轉去別床，請用「操作」欄的「轉床」按鈕。</div>'
    +rowsHtml;
  var popup=document.getElementById('cellPopup');popup.style.display='block';
  if(e&&e.target){
    var rect=e.target.closest('td').getBoundingClientRect();
    var maxH=window.innerHeight*0.8;
    var top=rect.bottom+4,left=rect.left;
    if(top+maxH>window.innerHeight)top=Math.max(8,window.innerHeight-maxH-8);
    if(left+320>window.innerWidth)left=window.innerWidth-330;
    popup.style.top=Math.max(8,top)+'px';popup.style.left=Math.max(8,left)+'px';
  }
  document.getElementById('cellPopupOverlay').classList.add('open');
  document.querySelector('#cellPopup .btn-primary').onclick=saveBedEdit;
}
function saveBedEdit(){
  var p=patients.find(function(x){return String(x.id).trim()===String(_bedEditPid).trim();});
  document.querySelector('#cellPopup .btn-primary').onclick=saveCellPopup; // 還原預設儲存行為
  if(!p){closeCellPopup();return;}
  var curEl=document.getElementById('bedEdit_cur');
  var newCur=curEl?curEl.value.trim():'';
  if(!newCur){showAlert('請輸入床號');return;}
  p.bed=newCur;
  var newPrev=[];
  var i=0;
  while(document.getElementById('bedEdit_prev_'+i)){
    var v=document.getElementById('bedEdit_prev_'+i).value.trim();
    if(v)newPrev.unshift(v); // 畫面是由近到遠顯示，存回去要還原成由遠到近
    i++;
  }
  p.prevBeds=newPrev;
  savePatients();
  closeCellPopup();
  renderA();
}

/* ── ADD/DELETE PATIENT ── */
function openAddPatient(){clearForm();document.getElementById('patientModal').classList.add('open');setTimeout(function(){document.getElementById('f_bed').focus();},100);}
function closeModal(){document.getElementById('patientModal').classList.remove('open');}
function clearForm(){
  ['f_bed','f_pid','f_name','f_admit','f_skip','f_admit_a1','f_gender_raw'].forEach(function(id){var el=document.getElementById(id);if(el)el.value='';});
  ['f_fall','f_dnr','f_iso','f_rest','f_wound','f_dc'].forEach(function(id){document.getElementById(id).checked=false;});
}
function savePatient(){
  const bed=document.getElementById('f_bed').value.trim();
  const name=document.getElementById('f_name').value.trim();
  if(!bed||!name){alert('床號和姓名為必填');return;}
  const gRaw=document.getElementById('f_gender_raw').value.trim();
  let gender='';
  if(/^[男m]/i.test(gRaw))gender='男';
  else if(/^[女f]/i.test(gRaw))gender='女';
  else gender=gRaw;
  const data={
    id:'p_'+Date.now(),bed:bed,name:name,
    pid:document.getElementById('f_pid').value.trim().replace(/^0+/,''),
    admit:document.getElementById('f_admit').value.trim(),
    admit_a1:document.getElementById('f_admit_a1').value.trim(),
    gender:gender,birth:'',nurse:'',dx:'',discharge:'',dischargeExt:'',
    fall:document.getElementById('f_fall').checked,
    dnr:document.getElementById('f_dnr').checked,
    iso:document.getElementById('f_iso').checked,
    rest:document.getElementById('f_rest').checked,
    wound:document.getElementById('f_wound').checked,
    dc:document.getElementById('f_dc').checked,
    prevBeds:[],details:{}
  };
  patients.push(data);savePatients();closeModal();renderA();
}
function deletePt(el){
  var id=el.getAttribute('data-pid');
  deletePatient(id);
}
function deletePatient(id){
  if(!id){alert('找不到病人資料');return;}
  id=String(id).trim();
  if(!confirm('確定要刪除這筆資料？'))return;
  var before=patients.length;
  patients=patients.filter(function(x){return String(x.id).trim()!==id;});
  if(patients.length===before){alert('刪除失敗，找不到對應資料');return;}
  savePatients();renderA();
}

