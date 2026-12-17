/* modules/nodc-report.js — 報表：非今辦明出表、相關彈窗、匯出PDF
   （由單檔版 index.html 原樣拆出，內容未更動；載入順序見 index.html） */
const KEY_NODC_DATA='ward_nodc_data';
function getNodcData(){try{var s=ls(KEY_NODC_DATA);return s?JSON.parse(s):{}}catch(e){return{};}}
function saveNodcData(obj){lsSet(KEY_NODC_DATA,JSON.stringify(obj));}
function getNodcEntry(patientId){var all=getNodcData();return all[patientId]||{doctor:'',reason:'',reasonOther:'',returnTo:'',returnNote:''};}
function setNodcEntry(patientId,entry){var all=getNodcData();all[patientId]=entry;saveNodcData(all);}

function getNodcList(){
  // 收集條件：有出院日期 且 dischargeExt !== '今辦明出'
  var list=patients.filter(function(p){return p.discharge&&p.dischargeExt!=='今辦明出';});
  list.sort(function(a,b){return (a.discharge||'').localeCompare(b.discharge||'');});
  return list;
}

function renderNodcReport(){
  var list=getNodcList();
  var h='<div style="background:#fff;border:1px solid var(--border);border-radius:var(--radius);padding:16px 20px;margin-bottom:16px;box-shadow:var(--shadow);">';
  h+='<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">';
  h+='<div><div style="font-size:18px;font-weight:800;color:#0e7490;">📋 非今辦明出表</div>';
  h+='<div style="font-size:13px;color:var(--text-muted);margin-top:2px;">共 '+list.length+' 筆</div></div>';
  h+='<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;">';
  h+='<label style="display:flex;align-items:center;gap:6px;font-size:13px;font-weight:600;color:'+(getReportCheck().nodc?'#16a34a':'#64748b')+';cursor:pointer;user-select:none;white-space:nowrap;">'
    +'<input type="checkbox" id="reportCheck_nodc" '+(getReportCheck().nodc?'checked':'')+' onchange="setReportCheck(\'nodc\',this.checked)" style="width:16px;height:16px;">已下載，可清除</label>';
  h+='<button class="btn btn-primary" onclick="exportNodcPDF()">🖨️ 列印／另存PDF</button>';
  h+='<button class="btn" onclick="exportNodcPDF(true)">⬇️ 下載HTML</button>';
  h+='</div>';
  h+='</div></div>';

  h+='<div class="table-wrap" style="overflow-x:auto;">';
  h+='<table style="min-width:900px;font-size:13px;">';
  h+='<thead><tr style="background:#e0f2fe;">';
  h+='<th>編號</th><th>床位</th><th>病歷號</th><th>病人資料</th><th>出院日期</th><th>主治醫師</th><th>無法今辦明出原因</th><th>出院返回</th>';
  h+='</tr></thead><tbody>';

  if(!list.length){
    h+='<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:24px;">目前沒有符合條件的病人</td></tr>';
  }

  list.forEach(function(p,idx){
    var entry=getNodcEntry(p.id);

    // 1. 根據目前的外轉/死亡狀態自動帶入或同步更新原因（使用者手動選過的原因不會被覆蓋）
    if(!entry.reasonManual){
      var autoDesired=null;
      if(p.dischargeExt==='外轉'&&p.dischargeExtBed){
        autoDesired={reason:'其他因素',reasonOther:'外轉→'+p.dischargeExtBed};
      } else if(p.dischargeExt==='死亡'){
        autoDesired={reason:'病人死亡',reasonOther:''};
      }
      if(autoDesired){
        var looksAuto=!entry.reason||entry.reason==='病人死亡'
          ||(entry.reason==='其他因素'&&entry.reasonOther&&entry.reasonOther.indexOf('外轉→')===0);
        if(looksAuto&&(entry.reason!==autoDesired.reason||entry.reasonOther!==autoDesired.reasonOther)){
          entry.reason=autoDesired.reason;
          entry.reasonOther=autoDesired.reasonOther;
          setNodcEntry(p.id,entry);
        }
      }
    }
    // 2. 出院返回：自動帶入A組「來自」欄
    if(!entry.returnTo&&!entry.returnNote){
      if(p.fromPlace||p.fromPlaceNote){
        entry.returnTo=p.fromPlace||'';
        entry.returnNote=p.fromPlaceNote||'';
        setNodcEntry(p.id,entry);
      }
    }

    var age=calcAge(p.birth);
    var genderLine=(p.gender||'—')+'・'+(age?age+'歲':'—');
    var doctorFull=p.doctor||'';
    var doctorName=doctorFull.includes('-')?doctorFull.split('-').slice(1).join('-'):doctorFull;
    var doctorDisp=doctorName||'—';
    var reasonDisp=entry.reason==='其他因素'?(entry.reasonOther||'其他因素（未填）'):(entry.reason||'點擊選擇');
    var returnDisp=entry.returnTo==='家'?'家':(entry.returnNote||entry.returnTo||'點擊選擇');
    var bg=idx%2===0?'#fff':'#f0f9ff';
    h+='<tr style="background:'+bg+'">';
    h+='<td>'+(idx+1)+'</td>';
    h+='<td style="font-weight:700;color:#0e7490;">'+esc(p.bed)+'</td>';
    h+='<td>'+esc(p.pid||'')+'</td>';
    h+='<td style="text-align:center;">'
      +'<div style="font-weight:600;">'+esc(p.name)+'</div>'
      +'<div style="font-size:11px;color:var(--text-muted);">'+genderLine+'</div>'
      +'</td>';
    h+='<td>'+esc(p.discharge||'')+'</td>';
    h+='<td>'+esc(doctorDisp)+'</td>';
    h+='<td><button class="b-tube-btn'+(entry.reason?' has-tube':'')+'" onclick="openNodcReasonPopup(event,\''+p.id+'\')">'+esc(reasonDisp)+'</button></td>';
    h+='<td><button class="b-tube-btn'+((entry.returnTo||entry.returnNote)?' has-tube':'')+'" onclick="openNodcReturnPopup(event,\''+p.id+'\')">'+esc(returnDisp)+'</button></td>';
    h+='</tr>';
  });
  h+='</tbody></table></div>';

  document.getElementById('stats-content').innerHTML=h;
}

/* ── 主治醫師彈窗（手風琴，與B組共用清單） ── */
var nodcPopupPatientId=null;
function openNodcDoctorPopup(e,patientId){
  nodcPopupPatientId=patientId;
  var entry=getNodcEntry(patientId);
  var curFull=entry.doctor||'';
  var curDept=curFull.includes('-')?curFull.split('-')[0]:curFull;
  var curDoc=curFull.includes('-')?curFull.split('-').slice(1).join('-'):'';
  document.getElementById('tubeBedLabel').textContent='主治醫師';
  document.getElementById('tubeOptions').innerHTML=buildNodcDoctorAccordionHtml(curDept,curDoc);
  document.getElementById('tubePopupOverlay').classList.add('open');
  document.getElementById('tubePopupConfirmBtn').onclick=saveNodcDoctorPopup;
}
function buildNodcDoctorAccordionHtml(selDept,selDoc){
  var depts=getDeptBList();
  return '<div style="margin-bottom:8px;font-size:12px;color:var(--text-muted);">選擇科別</div>'
    +depts.map(function(o){
      var isWarn=o==='未分科';
      var isOpen=selDept===o;
      var optHtml='<div class="tube-option" onclick="selectNodcDeptOpt(\''+o+'\')">'
        +'<input type="radio" name="nodc_dept_opt" value="'+o+'"'+(isOpen?' checked':'')+'>'
        +'<label style="flex:1;pointer-events:none;'+(isWarn?'color:#92400e;':'')+'">'+(isWarn?'⚠️ ':'')+o+'</label>'
        +'</div>';
      var doctorHtml='';
      if(isOpen&&!isWarn){
        doctorHtml='<div style="margin:4px 0 8px 20px;padding:8px 10px;border-left:2px solid #0e7490;background:#f0f9ff;border-radius:0 8px 8px 0;">'
          +'<div style="font-size:11px;color:var(--text-muted);margin-bottom:6px;">選擇醫師</div>'
          +'<div id="nodcDoctorOptList">'+renderNodcDoctorOpts(o,selDoc)+'</div>'
          +'</div>';
      }
      return optHtml+doctorHtml;
    }).join('');
}
function renderNodcDoctorOpts(dept,curDoc){
  if(!dept||dept==='未分科')return '';
  var docs=getDoctorsByDept(dept);
  if(!docs.length)return '<div style="font-size:12px;color:#f59e0b;">⚠️ 此科別尚未設定醫師，請至管理頁新增</div>';
  return docs.map(function(doc){
    return '<div class="tube-option" onclick="selectNodcDocOpt(this)">'
      +'<input type="radio" name="nodc_doc_opt" value="'+doc+'"'+(curDoc===doc?' checked':'')+'>'
      +'<label style="flex:1;pointer-events:none;">'+doc+'</label>'
      +'</div>';
  }).join('');
}
function selectNodcDeptOpt(dept){
  document.getElementById('tubeOptions').innerHTML=buildNodcDoctorAccordionHtml(dept,'');
}
function selectNodcDocOpt(row){
  document.querySelectorAll('#tubeOptions input[name="nodc_doc_opt"]').forEach(function(r){r.checked=false;});
  row.querySelector('input').checked=true;
}
function saveNodcDoctorPopup(){
  if(!nodcPopupPatientId)return;
  var deptSel=document.querySelector('#tubeOptions input[name="nodc_dept_opt"]:checked');
  var docSel=document.querySelector('#tubeOptions input[name="nodc_doc_opt"]:checked');
  if(!deptSel){closeTubePopup();return;}
  var dept=deptSel.value;
  var val=dept;
  if(dept!=='未分科'){
    if(!docSel){showAlert('⚠️ 請選擇主治醫師');return;}
    val=dept+'-'+docSel.value;
  }
  var entry=getNodcEntry(nodcPopupPatientId);
  entry.doctor=val;
  setNodcEntry(nodcPopupPatientId,entry);
  nodcPopupPatientId=null;
  closeTubePopup();
  renderNodcReport();
}

/* ── 無法今辦明出原因彈窗 ── */
function openNodcReasonPopup(e,patientId){
  nodcPopupPatientId=patientId;
  var entry=getNodcEntry(patientId);
  var reasons=getNodcReasonList();
  var body='<div style="margin-bottom:8px;font-size:12px;color:var(--text-muted);">選擇原因</div>'
    +reasons.map(function(r){
      var isOther=r==='其他因素';
      var isSel=entry.reason===r;
      var optHtml='<div class="tube-option" onclick="selectNodcReasonOpt(\''+r+'\')">'
        +'<input type="radio" name="nodc_reason_opt" value="'+r+'"'+(isSel?' checked':'')+'>'
        +'<label style="flex:1;pointer-events:none;">'+r+'</label>'
        +'</div>';
      if(isOther&&isSel){
        optHtml+='<div style="margin:4px 0 8px 20px;">'
          +'<input type="text" id="nodcReasonOtherInput" placeholder="請說明原因" value="'+esc(entry.reasonOther||'')+'" style="width:100%;padding:6px 10px;border:1px solid var(--border);border-radius:8px;font-size:13px;outline:none;">'
          +'</div>';
      }
      return optHtml;
    }).join('');
  document.getElementById('tubeBedLabel').textContent='無法今辦明出原因';
  document.getElementById('tubeOptions').innerHTML=body;
  document.getElementById('tubePopupOverlay').classList.add('open');
  document.getElementById('tubePopupConfirmBtn').onclick=saveNodcReasonPopup;
}
function selectNodcReasonOpt(reason){
  var entry=getNodcEntry(nodcPopupPatientId);
  var reasons=getNodcReasonList();
  var body='<div style="margin-bottom:8px;font-size:12px;color:var(--text-muted);">選擇原因</div>'
    +reasons.map(function(r){
      var isOther=r==='其他因素';
      var isSel=reason===r;
      var optHtml='<div class="tube-option" onclick="selectNodcReasonOpt(\''+r+'\')">'
        +'<input type="radio" name="nodc_reason_opt" value="'+r+'"'+(isSel?' checked':'')+'>'
        +'<label style="flex:1;pointer-events:none;">'+r+'</label>'
        +'</div>';
      if(isOther&&isSel){
        optHtml+='<div style="margin:4px 0 8px 20px;">'
          +'<input type="text" id="nodcReasonOtherInput" placeholder="請說明原因" value="'+esc(reason==='其他因素'?(entry.reasonOther||''):'')+'" style="width:100%;padding:6px 10px;border:1px solid var(--border);border-radius:8px;font-size:13px;outline:none;">'
          +'</div>';
      }
      return optHtml;
    }).join('');
  document.getElementById('tubeOptions').innerHTML=body;
}
function saveNodcReasonPopup(){
  if(!nodcPopupPatientId)return;
  var sel=document.querySelector('#tubeOptions input[name="nodc_reason_opt"]:checked');
  if(!sel){closeTubePopup();return;}
  var entry=getNodcEntry(nodcPopupPatientId);
  entry.reason=sel.value;
  entry.reasonManual=true; // 使用者手動選過，之後自動帶入邏輯不再覆蓋
  if(sel.value==='其他因素'){
    var otherInput=document.getElementById('nodcReasonOtherInput');
    entry.reasonOther=otherInput?otherInput.value.trim():'';
  } else {
    entry.reasonOther='';
  }
  setNodcEntry(nodcPopupPatientId,entry);
  nodcPopupPatientId=null;
  closeTubePopup();
  renderNodcReport();
}

/* ── 出院返回彈窗（同安置所邏輯：家 / 自填地點） ── */
function openNodcReturnPopup(e,patientId){
  nodcPopupPatientId=patientId;
  var entry=getNodcEntry(patientId);
  var cur=entry.returnTo||'';
  var note=entry.returnNote||'';
  var body='<div style="margin-bottom:8px;font-size:12px;color:var(--text-muted);">選擇出院返回</div>'
    +'<div class="tube-option" onclick="selectNodcReturnOpt(\'家\')">'
    +'<input type="radio" name="nodc_return_opt" value="家"'+(cur==='家'?' checked':'')+'>'
    +'<label style="flex:1;pointer-events:none;">家</label>'
    +'</div>'
    +'<div style="margin-top:12px;border-top:1px solid var(--border);padding-top:10px;">'
    +'<div style="font-size:12px;color:var(--text-muted);margin-bottom:6px;">其他地點（未選擇「家」時填入）</div>'
    +'<input type="text" id="nodcReturnNoteInput" placeholder="例：○○安養院" value="'+esc(note)+'" style="width:100%;padding:8px 12px;border:1px solid var(--border);border-radius:8px;font-size:14px;outline:none;">'
    +'</div>';
  document.getElementById('tubeBedLabel').textContent='出院返回';
  document.getElementById('tubeOptions').innerHTML=body;
  document.getElementById('tubePopupOverlay').classList.add('open');
  document.getElementById('tubePopupConfirmBtn').onclick=saveNodcReturnPopup;
}
function selectNodcReturnOpt(val){
  document.querySelectorAll('#tubeOptions input[name="nodc_return_opt"]').forEach(function(r){r.checked=false;});
  var radio=document.querySelector('#tubeOptions input[value="'+val+'"]');
  if(radio)radio.checked=true;
  var noteInput=document.getElementById('nodcReturnNoteInput');
  if(noteInput)noteInput.value='';
}
function saveNodcReturnPopup(){
  if(!nodcPopupPatientId)return;
  var radio=document.querySelector('#tubeOptions input[name="nodc_return_opt"]:checked');
  var noteInput=document.getElementById('nodcReturnNoteInput');
  var note=noteInput?noteInput.value.trim():'';
  var entry=getNodcEntry(nodcPopupPatientId);
  if(radio&&radio.value==='家'){
    entry.returnTo='家';
    entry.returnNote='';
  } else {
    entry.returnTo='';
    entry.returnNote=note;
  }
  setNodcEntry(nodcPopupPatientId,entry);
  nodcPopupPatientId=null;
  closeTubePopup();
  renderNodcReport();
}

/* ── 匯出PDF（透過可列印HTML，瀏覽器另存為PDF） ── */
function exportNodcPDF(downloadHtml){
  var list=getNodcList();
  var css="\n  @page { margin: 7mm 5mm; }\n  * { box-sizing: border-box; }\n  body {\n    font-family: 'Microsoft JhengHei', 'PingFang TC', 'Noto Sans TC', sans-serif;\n    font-size: 11px; color: #1e293b; background: #fff;\n    -webkit-print-color-adjust: exact; color-adjust: exact; print-color-adjust: exact;\n  }\n  * { -webkit-print-color-adjust: exact; color-adjust: exact; print-color-adjust: exact; }\n  table {\n    width: 100%; border-collapse: collapse; font-size: 11px;\n  }\n  thead tr th {\n    background: #0e7490; color: #fff;\n    padding: 1px; text-align: center;\n    font-weight: 700; border: 1px solid #0891b2;\n  }\n  tbody tr td {\n    padding: 1px; border: 1px solid #cbd5e1;\n    text-align: center; vertical-align: middle;\n  }\n  tbody tr:nth-child(even) td { background: #f0fdfa; }\n  .sub{font-size:10px;color:#64748b;}\n";
  var h='<table><thead><tr><th>編號</th><th>床位</th><th>病歷號</th><th>病人資料</th><th>出院日期</th><th>主治醫師</th><th>無法今辦明出原因</th><th>出院返回</th></tr></thead><tbody>';
  list.forEach(function(p,idx){
    var entry=getNodcEntry(p.id);
    // 根據目前的外轉/死亡狀態自動帶入或同步更新原因（使用者手動選過的原因不會被覆蓋）
    if(!entry.reasonManual){
      var autoDesired2=null;
      if(p.dischargeExt==='外轉'&&p.dischargeExtBed){
        autoDesired2={reason:'其他因素',reasonOther:'外轉→'+p.dischargeExtBed};
      } else if(p.dischargeExt==='死亡'){
        autoDesired2={reason:'病人死亡',reasonOther:''};
      }
      if(autoDesired2){
        var looksAuto2=!entry.reason||entry.reason==='病人死亡'
          ||(entry.reason==='其他因素'&&entry.reasonOther&&entry.reasonOther.indexOf('外轉→')===0);
        if(looksAuto2){
          entry.reason=autoDesired2.reason;
          entry.reasonOther=autoDesired2.reasonOther;
        }
      }
    }
    // 出院返回自動帶入來自
    if(!entry.returnTo&&!entry.returnNote&&(p.fromPlace||p.fromPlaceNote)){
      entry.returnTo=p.fromPlace||'';
      entry.returnNote=p.fromPlaceNote||'';
    }
    var age=calcAge(p.birth);
    var genderLine=(p.gender||'')+'・'+(age?age+'歲':'');
    var reasonDisp=entry.reason==='其他因素'?('其他因素：'+(entry.reasonOther||'')):(entry.reason||'');
    var returnDisp=entry.returnTo==='家'?'家':(entry.returnNote||entry.returnTo||'');
    var docFull=p.doctor||'';
    var docName=docFull.includes('-')?docFull.split('-').slice(1).join('-'):docFull;
    h+='<tr>'
      +'<td>'+(idx+1)+'</td>'
      +'<td>'+esc(p.bed)+'</td>'
      +'<td>'+esc(p.pid||'')+'</td>'
      +'<td class="name-cell">'+esc(p.name)+'<div class="sub">'+genderLine+'</div></td>'
      +'<td>'+esc(p.discharge||'')+'</td>'
      +'<td>'+esc(docName)+'</td>'
      +'<td>'+esc(reasonDisp)+'</td>'
      +'<td>'+esc(returnDisp)+'</td>'
      +'</tr>';
  });
  h+='</tbody></table>';
  var html='<!DOCTYPE html><html><head><meta charset="UTF-8"><style>'+css+'</style></head><body>'+h+'</body></html>';
  if(downloadHtml){
    doPrint(html,'非今辦明出表.html');
  } else {
    doPrintDirect(html);
  }
}


