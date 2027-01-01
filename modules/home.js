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
  renderBulletin();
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

/* ── 首頁公佈欄 ──
   存在 ward_bulletin（JSON：{t:內容, ts:最後修改時間}）。lsSet 會自動同步 Firebase，所以全部使用者看到同一份。 */
const KEY_BULLETIN='ward_bulletin';
var _bbEditing=false;
function bbGet(){try{var o=JSON.parse(ls(KEY_BULLETIN)||'null');if(o&&typeof o.t==='string')return o;}catch(e){}return {t:'',ts:0};}
function bbEsc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function bbLink(s){return bbEsc(s).replace(/(https?:\/\/[^\s<>"']+)/g,function(u){return '<a href="'+u+'" target="_blank" rel="noopener">'+u+'</a>';});}
function bbTime(ts){if(!ts)return '';var d=new Date(ts),p=function(n){return n<10?'0'+n:n;};return d.getFullYear()+'/'+p(d.getMonth()+1)+'/'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes());}
function renderBulletin(){
  var box=document.getElementById('homeBB');if(!box)return;
  if(_bbEditing)return;   // 正在編輯時，別被同步更新蓋掉打到一半的字
  var b=bbGet();
  box.innerHTML='<div class="bb-h"><b>📌 公佈欄</b><button class="bb-btn" onclick="bbEdit()">✏️ 編輯</button></div>'
    +'<div class="bb-body" id="bbBody">'+(b.t.trim()?bbLink(b.t):'<span class="bb-empty">目前沒有公告，按右上角「編輯」新增。</span>')+'</div>'
    +(b.ts?'<div class="bb-ts">最後更新：'+bbTime(b.ts)+'</div>':'');
}
function bbEdit(){
  var box=document.getElementById('homeBB');if(!box)return;
  _bbEditing=true;
  box.innerHTML='<div class="bb-h"><b>📌 公佈欄</b></div><textarea class="bb-ta" id="bbTa" placeholder="輸入要給大家看的公告…">'+bbEsc(bbGet().t)+'</textarea>'
    +'<div class="bb-act"><button class="bb-btn" onclick="bbCancel()">取消</button><button class="bb-btn pri" onclick="bbSave()">儲存</button></div>';
  var ta=document.getElementById('bbTa');if(ta){ta.focus();ta.setSelectionRange(ta.value.length,ta.value.length);}
}
function bbSave(){
  var ta=document.getElementById('bbTa');if(!ta)return;
  var t=ta.value.replace(/\s+$/,'');
  lsSet(KEY_BULLETIN,JSON.stringify({t:t,ts:t?Date.now():0}));
  _bbEditing=false;renderBulletin();
}
function bbCancel(){_bbEditing=false;renderBulletin();}
try{renderBulletin();}catch(e){}   // 先用本機資料畫出來（Firebase 同步完成後 _fbOnSync 會再更新）
