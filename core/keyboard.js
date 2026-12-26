/* core/keyboard.js — 手機軟鍵盤出現時，畫面不被擠上去／推走
   原理：用 visualViewport 取得「鍵盤上方真正看得到的區域」，寫入 --vvh（高）、--vvt（上緣位移），
   並在 <html> 加上 .kb。全螢幕畫面（登入、交班、紀錄、計價…）在 .kb 時改成貼齊這塊可見區域：
   標題列固定在最上方，只有內容區縮短，不會整頁被往上頂。 */
(function(){
  var vv=window.visualViewport,root=document.documentElement;
  if(!vv)return;
  function upd(){
    var kb=(window.innerHeight-vv.height)>120;   // 高度少 120px 以上視為鍵盤
    root.style.setProperty('--vvh',vv.height+'px');
    root.style.setProperty('--vvt',vv.offsetTop+'px');
    root.classList.toggle('kb',kb);
    if(kb&&vv.offsetTop>0){}                      // 位移由 CSS 的 --vvt 補償
  }
  vv.addEventListener('resize',upd);vv.addEventListener('scroll',upd);
  document.addEventListener('focusout',function(){setTimeout(function(){upd();if(!root.classList.contains('kb'))window.scrollTo(0,0);},120);});
  upd();
})();
