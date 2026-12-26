/* modules/home.js — 首頁、各組公告、月份／密碼
   （由單檔版 index.html 拆出；唯一改動：showHome／showModule 加入「臨床區」切換） */
/* ── HOME SCREEN ── */
function showHome(){
  document.getElementById('home-screen-app').style.display='flex';
  document.getElementById('module-form').style.display='none';
  document.getElementById('module-report').style.display='none';
  document.getElementById('module-stats').style.display='none';
  document.getElementById('module-admin').style.display='none';
  var _mc=document.getElementById('module-clinical');if(_mc)_mc.style.display='none';
  document.getElementById('back-to-home-btn').style.display='none';
  var m=ls(KEY_MONTH)||'';
  var lbl=m?m.replace('-','年')+'月':'';
  var el=document.getElementById('homeMonthLabel');
  if(el)el.textContent=lbl;
}
function showModule(mod){
  document.getElementById('home-screen-app').style.display='none';
  document.getElementById('module-form').style.display=mod==='form'?'block':'none';
  document.getElementById('module-report').style.display=mod==='report'?'block':'none';
  document.getElementById('module-stats').style.display=mod==='stats'?'block':'none';
  document.getElementById('module-admin').style.display=mod==='admin'?'block':'none';
  var _mc=document.getElementById('module-clinical');if(_mc)_mc.style.display=mod==='clinical'?'block':'none';
  document.getElementById('back-to-home-btn').style.display='inline-flex';
  if(mod==='form'){renderA();renderAStats();setTimeout(updateAHeaderTop,50);}
  if(mod==='report'){showMorningTab('fall');}
  if(mod==='clinical'){showClinicalHome();}
  if(mod==='stats'){
    document.getElementById('stats-home').style.display='block';
    document.getElementById('stats-detail').style.display='none';
    renderReportStatusLabels();
  }
  if(mod==='admin'){
    // 進入管理頁時全部收合
    document.querySelectorAll('.accordion-body').forEach(function(b){b.style.display='none';});
    document.querySelectorAll('.accordion-arrow').forEach(function(a){a.classList.remove('open');});
    updateDischargedCount();updateBLogCount();renderTagEditors();renderBTagEditors();renderNurseSubTagEditors();
    renderReportCheckLights();
    var annEl=document.getElementById('aAnnouncementInput');if(annEl)annEl.value=getAAnnouncement();
    var bAnnEl=document.getElementById('bAnnouncementInput');if(bAnnEl)bAnnEl.value=getBAnnouncement();
  }
}
var openAccordionIdx=null;
function toggleListManager(){
  var body=document.getElementById('listManagerBody');
  var arrow=document.getElementById('listManagerArrow');
  if(!body)return;
  var open=body.style.display==='block';
  body.style.display=open?'none':'block';
  if(arrow)arrow.textContent=open?'▸':'▾';
  if(!open)renderTagEditors();
}
/* ── 各組公告 ── */
const KEY_A_ANNOUNCEMENT='ward_a_announcement';
const KEY_B_ANNOUNCEMENT='ward_b_announcement';
function getAAnnouncement(){return ls(KEY_A_ANNOUNCEMENT)||'';}
function getBAnnouncement(){return ls(KEY_B_ANNOUNCEMENT)||'';}
function saveAAnnouncement(){
  var el=document.getElementById('aAnnouncementInput');
  var val=el?el.value:'';
  lsSet(KEY_A_ANNOUNCEMENT,val);
  renderAAnnouncementBoard();
  showAlert('📌 A組公告已儲存');
}
function clearAAnnouncement(){
  var el=document.getElementById('aAnnouncementInput');if(el)el.value='';
  lsSet(KEY_A_ANNOUNCEMENT,'');
  renderAAnnouncementBoard();
}
function saveBAnnouncement(){
  var el=document.getElementById('bAnnouncementInput');
  var val=el?el.value:'';
  lsSet(KEY_B_ANNOUNCEMENT,val);
  renderBAnnouncementBoard();
  showAlert('📌 B組公告已儲存');
}
function clearBAnnouncement(){
  var el=document.getElementById('bAnnouncementInput');if(el)el.value='';
  lsSet(KEY_B_ANNOUNCEMENT,'');
  renderBAnnouncementBoard();
}
function renderAAnnouncementBoard(){
  var el=document.getElementById('aAnnouncementBoard');
  if(!el)return;
  var text=getAAnnouncement();
  if(!text.trim()){el.innerHTML='';return;}
  var html=esc(text).replace(/\n/g,'<br>');
  el.innerHTML='<div style="background:#fefce8;border:1px solid #fde68a;border-radius:var(--radius);padding:10px 16px;height:100%;box-shadow:var(--shadow);font-size:13px;line-height:1.6;color:#78350f;box-sizing:border-box;overflow-y:auto;">'
    +'<div style="font-weight:700;color:#b45309;margin-bottom:4px;">📌 A組公告</div>'
    +'<div style="column-count:2;column-gap:28px;">'+html+'</div>'
    +'</div>';
}
function renderBAnnouncementBoard(){
  var el=document.getElementById('bAnnouncementBoard');
  if(!el)return;
  var text=getBAnnouncement();
  if(!text.trim()){el.innerHTML='';return;}
  var html=esc(text).replace(/\n/g,'<br>');
  el.innerHTML='<div style="background:#fefce8;border:1px solid #fde68a;border-radius:var(--radius);padding:10px 16px;height:100%;box-shadow:var(--shadow);font-size:13px;line-height:1.6;color:#78350f;box-sizing:border-box;overflow-y:auto;">'
    +'<div style="font-weight:700;color:#b45309;margin-bottom:4px;">📌 B組公告</div>'
    +'<div style="column-count:2;column-gap:28px;">'+html+'</div>'
    +'</div>';
}

function toggleAccordion(idx){
  var body=document.getElementById('accBody'+idx);
  var arrow=document.getElementById('accArrow'+idx);
  if(!body)return;
  var isOpen=body.style.display!=='none';
  // 單一展開：先收合所有
  document.querySelectorAll('.accordion-body').forEach(function(b){b.style.display='none';});
  document.querySelectorAll('.accordion-arrow').forEach(function(a){a.classList.remove('open');});
  if(!isOpen){
    body.style.display='block';
    if(arrow)arrow.classList.add('open');
    openAccordionIdx=idx;
  } else {
    openAccordionIdx=null;
  }
}
/* ── MONTH / PASS ── */
