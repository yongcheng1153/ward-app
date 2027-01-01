/* core/login.js — 登入、初始化、分頁切換
   （由單檔版 index.html 拆出；doLogin 加了 4 秒逾時保護） */
/* ── LOGIN ── */
function showForgotPass(){
  var fa=document.getElementById('forgotArea');
  if(fa)fa.style.display=fa.style.display==='none'?'block':'none';
  var ai=document.getElementById('adminPassInput');
  if(ai){ai.value='';setTimeout(function(){ai.focus();},50);}
  document.getElementById('adminLoginError').textContent='';
}
function doAdminLogin(){
  var inp=document.getElementById('adminPassInput');
  if(!inp)return;
  var entered=inp.value.trim();
  if(!entered){document.getElementById('adminLoginError').textContent='請輸入管理者密碼';return;}
  if(entered===getAdminPass()){
    // Admin login: go to app and open admin module
    document.getElementById('login-screen').style.display='none';
    document.getElementById('app').style.display='block';
    setTimeout(function(){showModule('admin');},100);
  } else {
    document.getElementById('adminLoginError').textContent='管理者密碼錯誤';
    inp.value='';inp.focus();
  }
}
function doLogin(){
  const inp=document.getElementById('passInput');
  if(!inp)return;
  const entered=inp.value.trim();
  if(!entered){document.getElementById('loginError').textContent='請輸入暗號';return;}

  function verify(stored){
    var pass=stored||'ward2024';
    if(entered===pass){
      document.getElementById('login-screen').style.display='none';
      document.getElementById('app').style.display='block';
      renderA(); renderAStats();
    } else {
      document.getElementById('loginError').textContent='暗號錯誤，請重新輸入';
      inp.value=''; inp.focus();
    }
  }

  // 優先從 Firebase 即時取得最新密碼；4 秒內沒回應就改用本機密碼，避免按了沒反應
  if(window._fbGet){
    var _done=false;
    var _t=setTimeout(function(){if(_done)return;_done=true;verify(ls(KEY_PASS));},4000);
    window._fbGet(KEY_PASS, function(val){
      if(_done)return;_done=true;clearTimeout(_t);
      if(val) lsSet(KEY_PASS, val);
      verify(val||ls(KEY_PASS));
    });
  } else {
    verify(ls(KEY_PASS));
  }
}
function doLogout(){
  document.getElementById('app').style.display='none';
  document.getElementById('login-screen').style.display='flex';
  showHome();
  const pi=document.getElementById('passInput');
  if(pi){pi.value='';pi.focus();}
  document.getElementById('loginError').textContent='';
}

/* ── INIT ── */
function doInit(){
  try{const s=ls(KEY_PATIENTS);patients=s?JSON.parse(s):[];}catch(e){patients=[];}
  if(!ls(KEY_NURSE_LIST))lsSet(KEY_NURSE_LIST,JSON.stringify(DEFAULT_NURSES));
  if(!ls(KEY_DX_LIST))lsSet(KEY_DX_LIST,JSON.stringify(DEFAULT_DX));
  updateMonthDisplay(); updateAdminPassDisplay(); updateDischargedCount(); initPasteHandlers();
  if(typeof renderBulletin==='function')renderBulletin();
  window.addEventListener('resize', updateAHeaderTop);
  var pi=document.getElementById('passInput');
  if(pi){pi.addEventListener('keydown',function(e){if(e.key==='Enter')doLogin();});pi.focus();}
  var ai=document.getElementById('adminPassInput');
  if(ai)ai.addEventListener('keydown',function(e){if(e.key==='Enter')doAdminLogin();});
}

/* ── TABS ── */
function showTab(t){
  ['a','b'].forEach(function(x){
    document.getElementById('pane-'+x).style.display=x===t?'':'none';
    document.getElementById('tab-'+x).classList.toggle('active',x===t);
  });
  if(t==='a'){renderA();renderAStats();setTimeout(updateAHeaderTop,50);}
  if(t==='b'){renderBAnnouncementBoard();}
}



