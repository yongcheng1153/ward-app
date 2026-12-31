/* core/keyboard.js — 手機軟鍵盤出現時，畫面不被擠上去／推走
   原理：用 visualViewport 取得「鍵盤上方真正看得到的區域」，寫入 --vvh（高）、--vvt（上緣位移），
   並在 <html> 加上 .kb。全螢幕畫面（登入、交班、紀錄、計價…）在 .kb 時改成貼齊這塊可見區域：
   標題列固定在最上方，只有內容區縮短，不會整頁被往上頂。 */
(function(){
  var vv=window.visualViewport,root=document.documentElement,kbSeen=false;
  if(!vv)return;
  function upd(){
    var kb=(window.innerHeight-vv.height)>120;   // 高度少 120px 以上視為鍵盤
    root.style.setProperty('--vvh',vv.height+'px');
    root.style.setProperty('--vvt',vv.offsetTop+'px');
    root.classList.toggle('kb',kb);
    if(kb)kbSeen=true;                            // 這一輪聚焦期間，軟鍵盤真的開過
    if(kb&&vv.offsetTop>0){}                      // 位移由 CSS 的 --vvt 補償
  }
  vv.addEventListener('resize',upd);vv.addEventListener('scroll',upd);
  /* 軟鍵盤收起後的捲動處理（只處理 iOS 這類「鍵盤開過、收起後頁面位置被頂走」的情況）。
     以前這裡一律 scrollTo(0,0)：只要任何輸入框、下拉選單、按鈕失焦，整頁就被拉回最上面
     （表單更新、報表形成專區、臨床區、管理區只要往下捲過、操作一下就會跳回頂端；系統管理新增組合也會）。
     現在：必須「這一輪聚焦期間軟鍵盤真的開過」且「使用者沒有自己捲動」，才回到『點輸入框之前』的位置（不是頂端）。
     電腦、沒有軟鍵盤的情況完全不動捲動位置。 */
  var y0=0,userScrolled=false;
  function mark(){userScrolled=true;}
  document.addEventListener('touchmove',mark,{passive:true});
  document.addEventListener('wheel',mark,{passive:true});
  document.addEventListener('keydown',function(e){if(e.key==='PageDown'||e.key==='PageUp'||e.key===' '||e.key==='ArrowDown'||e.key==='ArrowUp'||e.key==='Home'||e.key==='End')mark();});
  document.addEventListener('focusin',function(){
    if(!root.classList.contains('kb')){y0=window.pageYOffset||0;userScrolled=false;kbSeen=false;}   // 鍵盤已開（欄位間切換）不重記
  });
  document.addEventListener('focusout',function(){
    setTimeout(function(){
      upd();
      if(root.classList.contains('kb')||userScrolled||!kbSeen)return;
      kbSeen=false;
      var cur=window.pageYOffset||0;
      if(cur!==y0&&!(document.activeElement&&/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)))window.scrollTo(window.pageXOffset||0,y0);
    },120);
  });
  upd();
})();
