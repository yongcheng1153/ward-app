/* core/sync-status.js — 雲端同步狀態指示器
   （由單檔版 index.html 原樣拆出，內容未更動；載入順序見 index.html） */
/* ── 雲端同步狀態指示器 ── */
window._onFbSyncStatusChange = function(){
  var badge = document.getElementById('fbSyncBadge');
  if(!badge) return;
  var pending = window._fbPending || 0;
  var failed = window._fbFailed;
  if(failed){
    badge.style.display='inline-flex';
    badge.style.background='#fecaca';
    badge.style.color='#991b1b';
    badge.textContent='⚠️ 同步失敗，請檢查網路';
  } else if(pending > 0){
    badge.style.display='inline-flex';
    badge.style.background='#fef9c3';
    badge.style.color='#92400e';
    badge.textContent='☁️ 同步中…（請勿關閉分頁）';
  } else {
    badge.style.display='inline-flex';
    badge.style.background='#dcfce7';
    badge.style.color='#166534';
    badge.textContent='✅ 已同步';
    // 已同步的提示閃一下就淡出，避免一直佔位
    clearTimeout(window._fbBadgeHideTimer);
    window._fbBadgeHideTimer=setTimeout(function(){
      if((window._fbPending||0)===0 && !window._fbFailed && badge) badge.style.display='none';
    },2500);
  }
};
// 還有資料同步中時，離開/關閉分頁前跳出瀏覽器原生警告
window.addEventListener('beforeunload', function(e){
  if((window._fbPending||0) > 0){
    e.preventDefault();
    e.returnValue = '還有資料正在同步到雲端，確定要離開嗎？未同步完成的內容可能會遺失。';
    return e.returnValue;
  }
});

function updateMonthDisplay(){
  const m=ls(KEY_MONTH);
  document.getElementById('topbarMonth').textContent=m?('📅 '+m.replace('-','年')+'月'):'';
  const mi=document.getElementById('monthInput');if(mi&&m)mi.value=m;
}

function saveTotalBeds(){var v=document.getElementById('totalBedsInput').value;if(!v)return;lsSet(KEY_TOTAL_BEDS,v);alert('總床數已設定為 '+v);}
function addBTag(type){
  var inp=document.getElementById(type==='tube'?'tubeBAddInput':'deptBAddInput');
  var val=inp.value.trim();if(!val)return;
  var key=type==='tube'?KEY_TUBE_CUSTOM:KEY_DEPT_B;
  var list=type==='tube'?getTubeList():getDeptBList();
  if(list.includes(val)){alert('已存在');return;}
  list.push(val);lsSet(key,JSON.stringify(list));inp.value='';renderBTagEditors();
}
function removeBTag(type,idx){
  var key=type==='tube'?KEY_TUBE_CUSTOM:KEY_DEPT_B;
  var list=type==='tube'?getTubeList():getDeptBList();
  list.splice(idx,1);lsSet(key,JSON.stringify(list));renderBTagEditors();
}
function renderBTagEditors(){
  var tEl=document.getElementById('tubeBTagEditor');
  var dEl=document.getElementById('deptBTagEditor');
  var tiEl=document.getElementById('totalBedsInput');
  if(tiEl)tiEl.value=getTotalBeds();
  if(tEl){var tl=getTubeList();tEl.innerHTML=tl.map(function(t,i){return '<span class="tag-item">'+t+'<button onclick="removeBTag(\x27tube\x27,'+i+')">×</button></span>';}).join('');}
  if(dEl){var dl=getDeptBList();dEl.innerHTML=dl.map(function(d,i){return '<span class="tag-item">'+d+'<button onclick="removeBTag(\x27dept\x27,'+i+')">×</button></span>';}).join('');}
  renderDeptDoctorEditor();
}
function saveMonth(){const v=document.getElementById('monthInput').value;if(!v)return;lsSet(KEY_MONTH,v);updateMonthDisplay();alert('月份已更新：'+v.replace('-','年')+'月');}
function saveAdminPass(){
  var v=document.getElementById('newAdminPassInput').value.trim();
  if(!v){alert('請輸入新管理者密碼');return;}
  showAdminConfirm('請先驗證目前的管理者密碼',function(ok){
    if(!ok)return;
    lsSet(KEY_ADMIN_PASS,v);
    document.getElementById('newAdminPassInput').value='';
    alert('管理者密碼已更新！');
  });
}
function updateAdminPassDisplay(){const el=document.getElementById('currentPassShow');if(el)el.textContent=ls(KEY_PASS)||'ward2024（預設）';}

