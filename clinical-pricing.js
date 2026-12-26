/* modules/clinical-pricing.js — 臨床區 3. 計價單
   核心觀念：
   ‧ 項目有固定編號（id）；表單版面（欄／分組／順序／代碼／名稱／停用）是「資料」，在系統管理改，院方改版時整份跟著變。
   ‧ 每位病人（以床號）有「常規」：每日要打 ✓ 的「上處置」，或短期每日記數量的項目，可設開始日、截止日、頻率。
   ‧ 計價紀錄依日期記：{q 數量, a 已上處置✓, m 應上處置但沒上（請行政補）}。
   ‧ 「我常用」＝連鎖組合（問幾個問題→依規則帶出一整組項目）＋釘選的單項。公版在系統管理維護；個人可以再加自己的。
   ‧ 列印：依紙本版面，每張 2 天（左格第 1 天、右格第 2 天），週一～四 2 張、週五～日 2 張（週日只用左格）。
   資料：公版 ward_pr_form／ward_pr_combos／ward_pr_common（雲端）；個人 ward_pr_u_<名字>＝{pins,combos,sel,snap,pts:{病人鍵:{rt}},rec:{日期:{病人鍵:{項目id:{q,a,m}}}}}（雲端）。病人鍵＝病歷號（沒有病歷號用 b:床號）
   依賴：clinical.js、clinical-handover.js（使用者、負責名單、氧氣／約束狀態）、clinical-pricing-data.js */

var PR_FORM_KEY='ward_pr_form',PR_COMBO_KEY='ward_pr_combos',PR_COMMON_KEY='ward_pr_common',PR_U_PREFIX='ward_pr_u_';
function prClone(x){return JSON.parse(JSON.stringify(x));}
function prE(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}

/* ───────── 日期 ───────── */
function prDs(d){var z=function(n){return (n<10?'0':'')+n;};return d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate());}
function prParse(s){var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s);return m?new Date(+m[1],+m[2]-1,+m[3]):new Date();}
function prToday(){return prDs(new Date());}
function prAdd(s,n){var d=prParse(s);d.setDate(d.getDate()+n);return prDs(d);}
function prDow(s){return prParse(s).getDay();}
function prDiff(a,b){return Math.round((prParse(a)-prParse(b))/86400000);}
var PR_DN=['日','一','二','三','四','五','六'];
function prMD(s){var d=prParse(s);return (d.getMonth()+1)+'/'+d.getDate();}
function prMDW(s){return prMD(s)+'('+PR_DN[prDow(s)]+')';}

/* ───────── 公版資料（表單版面、組合、狀態對照） ───────── */
var _prFC={raw:null,obj:null,idx:null};
/* 舊版儲存的版面沒有「欄頂空列／無標題列／空白列」資訊：補上（項目與編號不動；存檔後帶 lay 標記） */
function prMigrateLayout(o){
  var d=prClone(PR_DEFAULT_FORM),c=o.cols;
  if(c[0]&&c[0].lead==null)c[0].lead=d.cols[0].lead||0;
  [1,2].forEach(function(i){if(c[i]&&c[i].groups[0]&&c[i].groups[0].nohead==null)c[i].groups[0].nohead=1;});
  var all=[];c.forEach(function(x){x.groups.forEach(function(g){all.push(g);});});
  function nid(){var n=1;while(all.some(function(g){return g.id==='k'+n;}))n++;return 'k'+n;}
  function blank(col,at,n){var g={id:nid(),name:'',blank:n,items:[]};all.push(g);col.groups.splice(Math.min(at,col.groups.length),0,g);}
  if(c[1])blank(c[1],1,2);
  if(c[2]){blank(c[2],1,2);blank(c[2],c[2].groups.length,2);}
  o.lay=2;return o;
}
function prForm(){
  var raw=ls(PR_FORM_KEY)||'';
  if(raw!==_prFC.raw||!_prFC.obj){
    var o=null;try{o=raw?JSON.parse(raw):null;}catch(e){}
    if(!o||!o.cols)o=prClone(PR_DEFAULT_FORM);
    else if(!o.lay)o=prMigrateLayout(o);
    _prFC={raw:raw,obj:o,idx:null};
  }
  return _prFC.obj;
}
function prBuildIdx(form){
  var items=[],by={},groups=[],pos={};
  form.cols.forEach(function(c,ci){c.groups.forEach(function(g){
    if(g.blank)return;
    groups.push({g:g,col:ci+1});
    g.items.forEach(function(it){var w={id:it.id,code:it.code,name:it.name,stop:!!it.stop,gname:g.name,gid:g.id,col:ci+1};pos[it.id]=items.length;items.push(w);by[it.id]=w;});
  });});
  return {items:items,by:by,groups:groups,pos:pos};
}
function prIdx(){prForm();if(!_prFC.idx)_prFC.idx=prBuildIdx(_prFC.obj);return _prFC.idx;}
var _prDI=null;
function prDefIdx(){if(!_prDI)_prDI=prBuildIdx(PR_DEFAULT_FORM);return _prDI;}
function prResolve(ref){
  var p=String(ref).split('|'),code=p[0],nm=p[1];
  var hit=prDefIdx().items.filter(function(i){return i.code===code&&(!nm||i.name.indexOf(nm)>=0);})[0];
  return hit?hit.id:'';
}
function prDefaultCombos(){
  var a=prClone(PR_DEFAULT_COMBOS);
  a.forEach(function(c){c.rules.forEach(function(r){r.item=prResolve(r.item);});});
  return a;
}
function prDefaultStmap(){var o={};Object.keys(PR_DEFAULT_STMAP).forEach(function(k){o[k]=PR_DEFAULT_STMAP[k].map(prResolve).filter(Boolean);});return o;}
function prPubCombos(){try{var x=ls(PR_COMBO_KEY);if(x){var a=JSON.parse(x);if(Array.isArray(a))return a;}}catch(e){}return prDefaultCombos();}
function prDefaultCommon(){var sm=prDefaultStmap();return PR_STATUSES.map(function(s,i){return {id:'cm'+(i+1),name:s,items:sm[s]||[]};});}
function prCommon(){try{var x=ls(PR_COMMON_KEY);if(x){var a=JSON.parse(x);if(Array.isArray(a))return a;}}catch(e){}return prDefaultCommon();}

/* ───────── 使用者資料 ───────── */
function prUKey(n){return PR_U_PREFIX+encodeURIComponent(n).replace(/\./g,'%2E');}
function prU(){
  var n=hoUserName(),u=n?(hoGet(prUKey(n),null)||{}):{};
  u.pins=u.pins||[];u.combos=u.combos||[];u.pts=u.pts||{};u.rec=u.rec||{};u.sel=u.sel||[];u.snap=u.snap||null;return u;
}
function prUpd(fn){var n=hoUserName();if(!n)return;var u=prU();fn(u);hoSet(prUKey(n),u);}
function prPrune(){ // 紀錄只留 120 天
  var cut=prAdd(prToday(),-120),u=prU(),del=Object.keys(u.rec).filter(function(d){return d<cut;});
  if(del.length)prUpd(function(x){del.forEach(function(d){delete x.rec[d];});});
}
function prRt(u,pid){return ((u.pts[pid]||{}).rt)||[];}
function prRecOf(u,pid,date){return ((u.rec[date]||{})[pid])||{};}
function prRecSet(pid,date,id,val){
  prUpd(function(u){
    var d=u.rec[date]=u.rec[date]||{},p=d[pid]=d[pid]||{};
    if(val&&(val.q>0||val.a||val.m))p[id]=val;else delete p[id];
    if(!Object.keys(p).length)delete d[pid];
    if(!Object.keys(d).length)delete u.rec[date];
  });
}
function prSched(rt,date){
  if(rt.from&&date<rt.from)return false;
  if(rt.until&&date>rt.until)return false;
  if(rt.dows&&rt.dows.length)return rt.dows.indexOf(prDow(date))>=0;
  if(rt.every>1)return prDiff(date,rt.from||date)%rt.every===0;
  return true;
}
function prSchedList(u,pid,date){return prRt(u,pid).filter(function(r){return prSched(r,date);});}
function prFreqText(r){
  var t=(r.dows&&r.dows.length)?('每週'+r.dows.slice().sort().map(function(d){return PR_DN[d];}).join('、')):(r.every>1?('每 '+r.every+' 天'):'每天');
  if(r.until)t+='，到 '+prMD(r.until);return t;
}
/* ───────── 組合引擎（規則積木：問題＋「帶出項目」規則，全是資料） ───────── */
function prCond(c,a){
  if(!c)return true;
  if(c.all)return c.all.every(function(x){return prCond(x,a);});
  if(c.any)return c.any.some(function(x){return prCond(x,a);});
  var v=a[c.q];
  if(c.is!==undefined)return v===c.is;
  if(c.not!==undefined)return v!==c.not;
  if(c.has!==undefined)return (v||[]).indexOf(c.has)>=0;
  if(c.nohas!==undefined)return (v||[]).indexOf(c.nohas)<0;
  if(c.gte!==undefined)return (+v||0)>=c.gte;
  if(c.lt!==undefined)return (+v||0)<c.lt;
  return true;
}
function prVisQs(c,a){return (c.qs||[]).filter(function(q){return prCond(q.show,a);});}
function prRunCombo(c,a){
  var out=[],seen={},ix=prIdx().by;
  (c.rules||[]).forEach(function(r){
    if(!r.item||!prCond(r['if'],a))return;
    var au=r.qty==='auto',q=au?1:(typeof r.qty==='string'&&r.qty.charAt(0)==='@'?(+a[r.qty.slice(1)]||0):(+r.qty||0));   // qty:'auto' ＝ 上常規（打勾，不填數量）
    if(q<=0)return;
    if(seen[r.item]){if(au)seen[r.item].auto=true;else seen[r.item].qty+=q;return;}
    var o={id:r.item,qty:q,auto:au,gone:!ix[r.item]};seen[r.item]=o;out.push(o);
  });
  return out;
}


/* ───────── 病人名單（A 組住院中病人）與更新比對 ───────── */
function prKey(p){var c=String(p.pid||'').trim();return c||('b:'+String(p.bed||'').trim());}
function prLive(){
  var arr=[];try{arr=JSON.parse(ls(KEY_PATIENTS)||'[]');}catch(e){}
  var out=arr.filter(function(p){return p&&!p.discharge;}).map(function(p){return {k:prKey(p),bed:String(p.bed||''),pid:String(p.pid||''),name:String(p.name||''),admit:String(p.admit||'')};});
  out.sort(function(a,b){return String(a.bed).localeCompare(String(b.bed),undefined,{numeric:true,sensitivity:'base'});});
  return out;
}
function prSig(a){return (a||[]).map(function(x){return x.k+'@'+x.bed+'@'+x.name;}).join('|');}
function prSnap(){return prU().snap||[];}
function prSnapOf(k){return prSnap().filter(function(x){return x.k===k;})[0]||null;}
// 更新名單：以病歷號比對新舊。舊名單的病歷號不在新名單＝已出院，資料刪除；病歷號相同（含換床）資料保留；新的空白。
function prDiffList(){
  var live=prLive(),old=prSnap(),lk={},ok={};
  live.forEach(function(x){lk[x.k]=1;});old.forEach(function(x){ok[x.k]=1;});
  return {live:live,gone:old.filter(function(x){return !lk[x.k];}),added:live.filter(function(x){return !ok[x.k];}),moved:live.filter(function(x){var o=old.filter(function(y){return y.k===x.k;})[0];return o&&o.bed!==x.bed;})};
}
function prApplyList(d){
  prUpd(function(u){
    var gk={};d.gone.forEach(function(x){gk[x.k]=1;delete u.pts[x.k];});
    Object.keys(u.rec).forEach(function(dt){d.gone.forEach(function(x){if(u.rec[dt])delete u.rec[dt][x.k];});if(u.rec[dt]&&!Object.keys(u.rec[dt]).length)delete u.rec[dt];});
    u.sel=(u.sel||[]).filter(function(k){return !gk[k];});
    u.snap=d.live;u.snapTs=Date.now();
  });
}
function prUpdateList(silentFirst){
  var d=prDiffList(),first=!prU().snap;
  if(first&&silentFirst){prApplyList(d);return;}
  var msg='';
  if(d.gone.length)msg+='以下病人已不在住院名單（視為出院），他們的計價資料會刪除：\n'+d.gone.map(function(x){return '　'+x.bed+' '+x.name+'（'+x.pid+'）';}).join('\n')+'\n\n';
  if(d.added.length)msg+='新增病人（空白）：'+d.added.map(function(x){return x.bed+' '+x.name;}).join('、')+'\n';
  if(d.moved.length)msg+='換床（資料跟著人走）：'+d.moved.map(function(x){return x.name+'→'+x.bed;}).join('、')+'\n';
  if(d.gone.length){if(!confirm(msg+'\n確定更新？'))return false;}
  prApplyList(d);
  prToast(d.gone.length||d.added.length||d.moved.length?'名單已更新':'名單沒有變動');
  return true;
}

/* ───────── 畫面狀態 ───────── */
var PR={root:null,screen:'list',pid:null,date:prToday(),open:{},q:'',act:null,m:null,pop:false,sel:null,toastTimer:null,pr:{grp:'',sel:null},shut:{}};

CLINICAL_VIEWS.billing=function(box){box.innerHTML='';prOpen();};
function prOpen(){
  var old=document.getElementById('prRoot');if(old)old.remove();
  var r=document.createElement('div');r.id='prRoot';r.className='pr-root';
  r.innerHTML='<div id="prHeader" class="pr-header"></div><div id="prBody" class="pr-body"></div><div id="prFoot" class="pr-foot"></div><div id="prFab"></div><div id="prPop"></div><div id="prModal"></div><div id="prToast" class="pr-toast"></div>';
  document.body.appendChild(r);PR.root=r;
  r.addEventListener('click',prOnClick);
  r.addEventListener('input',prOnInput);
  r.addEventListener('compositionend',function(e){if(e.target.id==='prQ'){PR.q=e.target.value;prPopRes();}});
  r.addEventListener('change',prOnChange);
  PR.screen=hoUserName()?'list':'user';PR.pid=null;PR.date=prToday();PR.act=null;PR.m=null;PR.pop=false;PR.q='';PR.sel=null;
  if(hoUserName()){prPrune();if(!prU().snap)prUpdateList(true);}
  prRender();
}
function prClose(){
  if(PR.root){PR.root.remove();PR.root=null;}
  if(typeof backToClinicalHome==='function')backToClinicalHome();
}
function prToast(m){var t=document.getElementById('prToast');if(!t)return;t.textContent=m;t.classList.add('show');clearTimeout(PR.toastTimer);PR.toastTimer=setTimeout(function(){t.classList.remove('show');},1700);}
function prHead(title,sub,back,right){
  document.getElementById('prHeader').innerHTML=
    '<button class="pr-ib pr-bk" data-act="'+(back||'close')+'" aria-label="返回">‹ 返回</button>'
    +'<div class="pr-title"><b>'+prE(title)+'</b>'+(sub?'<small>'+prE(sub)+'</small>':'')+'</div>'
    +(back?'<button class="pr-ib" data-act="close" aria-label="關閉">✕</button>':'<span class="pr-ib"></span>');
}
function prBody(h){var b=document.getElementById('prBody');b.innerHTML=h;return b;}
function prFoot(h){var f=document.getElementById('prFoot');f.innerHTML=h||'';f.style.display=h?'flex':'none';}
function prRender(){
  var keep=document.getElementById('prBody'),y=keep?keep.scrollTop:0;
  prFoot('');document.getElementById('prFab').innerHTML='';
  var s=PR.screen;
  if(s==='user')prRUser();else if(s==='list')prRList();else if(s==='mine')prRMine();else if(s==='p')prRPatient();
  else if(s==='combos')prRCombos();else if(s==='print')prRPrintOpt();
  if(PR._keepScroll){document.getElementById('prBody').scrollTop=y;PR._keepScroll=false;}
  prRenderModal();prPopFull();
}
function prNqShow(){
  var old=document.getElementById('prNq');if(old)old.remove();
  var n=PR.nq;if(!n||!PR.root)return;
  var it=prIdx().by[n.id]||{name:''},d=document.createElement('div');d.id='prNq';d.className='pr-nq';
  d.innerHTML='<div class="pr-nqb"><b>'+prE(it.name)+'</b><div class="pr-hint" style="margin:4px 0 10px">'+prE(prMD2(n.date))+' 這項沒上處置，改以數量計價。<br>請確認要記的數量：</div>'
    +'<div class="pr-nqn"><button class="pr-qb" data-act="nq-m">−</button><input id="prNqV" type="number" inputmode="numeric" min="1" value="'+n.q+'"><button class="pr-qb" data-act="nq-p">＋</button></div>'
    +'<div class="pr-row" style="margin-top:12px"><button class="pr-btn" style="flex:1;height:44px" data-act="nq-x">取消</button>'+(n.had?'<button class="pr-btn" style="flex:1;height:44px" data-act="nq-clear">清除標記</button>':'')+'<button class="pr-btn p" style="flex:1;height:44px" data-act="nq-ok">確定</button></div></div>';
  PR.root.appendChild(d);
}
function prKeep(){PR._keepScroll=true;}

/* ───────── 選使用者 ───────── */
function prRUser(){
  prHead('計價單','選擇使用者');
  var us=hoUserList(),h='<div class="pr-hint">請先選擇使用者（選取的病人、常規都存在你自己的資料裡）。</div>';
  if(!us.length)h+='<div class="pr-empty">還沒有使用者。請先到「交班單」新增。</div>';
  else h+='<div class="pr-ugrid">'+us.map(function(n){return '<button class="pr-u" data-act="user" data-n="'+prE(n)+'">'+prE(n)+'</button>';}).join('')+'</div>';
  prBody(h);
}
function prDateBar(){
  return '<div class="pr-datebar"><button class="pr-db" data-act="dprev">‹</button><button class="pr-dt" data-act="dpick">'+prE(prMDW(PR.date))+(PR.date===prToday()?'　今天':'')+'</button><button class="pr-db" data-act="dnext">›</button>'
    +'<input type="date" id="prDateIn" value="'+PR.date+'" style="position:absolute;opacity:0;pointer-events:none;width:1px;height:1px"></div>';
}

/* ───────── 1. 住院病人名單（划過去＝選取） ───────── */
function prTile(x,sel,cls){
  return '<div class="pr-pt'+(sel?' sel':'')+(cls?' '+cls:'')+'" data-k="'+prE(x.k)+'"><div class="r1">'+prE(x.bed)+'</div><div class="r4">'+prE(x.pid||'—')+'</div><div class="r2"><b>'+prE(x.name||'—')+'</b></div><div class="r5">'+prE(x.admit||'')+'</div></div>';
}
function prSelSet(){var m={};(PR.sel||prU().sel||[]).forEach(function(k){m[k]=1;});return m;}
function prRList(){
  prHead('計價單','使用者：'+hoUserName());
  if(!PR.sel)PR.sel=prU().sel.slice();
  var u=prU(),snap=u.snap||[],d=prDiffList(),dirty=prSig(d.live)!==prSig(snap),sm=prSelSet();
  var h='<div class="pr-updbar"><button class="pr-btn p" data-act="upd" style="height:42px">🔄 更新病人名單</button><span>'+(u.snapTs?'上次更新 '+new Date(u.snapTs).toLocaleString('zh-TW',{hour12:false,month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'')+'</span></div>';
  if(dirty)h+='<div class="pr-banner">A 組住院名單有異動，請先按「更新病人名單」再選病人。</div>';
  if(!snap.length)h+='<div class="pr-empty">A 組目前沒有住院中的病人。</div>';
  else h+='<div class="pr-hint">點一下選取／取消；<b>手指按住再划過去</b>可以一次選很多格（電腦：按住滑鼠拖曳）。選好就自動記住，不用再確認。</div><div class="pr-pgrid" id="prGrid">'+snap.map(function(x){return prTile(x,!!sm[x.k]);}).join('')+'</div>';
  prBody(h);prListBar();prBindPaint();
}
function prListBar(){
  var n=Object.keys(prSelSet()).length;
  prFoot('<span style="flex:1;align-self:center;font-weight:800">已選 '+n+' 位</span><button class="pr-btn p" data-act="go-mine"'+(n?'':' disabled style="opacity:.4"')+'>進入計價 ›</button>');
}
function prSelSave(){var arr=Object.keys(prSelSet());prUpd(function(u){u.sel=arr;});}
function prBindPaint(){
  var grid=document.getElementById('prGrid');if(!grid)return;
  var scroller=document.getElementById('prBody');
  var S={timer:null,paint:false,val:false,sx:0,sy:0,startK:null,touch:false,moved:false};
  function tileAt(x,y){var el=document.elementFromPoint(x,y);return el&&el.closest?el.closest('.pr-pt'):null;}
  function apply(t){
    if(!t)return;var k=t.dataset.k,m=prSelSet(),cur=!!m[k];if(cur===S.val)return;
    if(S.val)m[k]=1;else delete m[k];PR.sel=Object.keys(m);t.classList.toggle('sel',S.val);prListBar();
  }
  function startPaint(t){S.paint=true;S.val=!prSelSet()[t.dataset.k];apply(t);if(navigator.vibrate)try{navigator.vibrate(12);}catch(_){}}
  function edgeScroll(y){var r=scroller.getBoundingClientRect();if(y<r.top+60)scroller.scrollTop-=14;else if(y>r.bottom-60)scroller.scrollTop+=14;}
  grid.addEventListener('touchstart',function(e){
    var t=e.target.closest('.pr-pt');if(!t)return;var p=e.touches[0];S.touch=true;S.sx=p.clientX;S.sy=p.clientY;S.moved=false;S.paint=false;S.startT=t;
    clearTimeout(S.timer);S.timer=setTimeout(function(){startPaint(t);},260);
  },{passive:true});
  grid.addEventListener('touchmove',function(e){
    var p=e.touches[0];
    if(!S.paint){if(Math.hypot(p.clientX-S.sx,p.clientY-S.sy)>10){S.moved=true;clearTimeout(S.timer);}return;}
    e.preventDefault();apply(tileAt(p.clientX,p.clientY));edgeScroll(p.clientY);
  },{passive:false});
  grid.addEventListener('touchend',function(e){
    clearTimeout(S.timer);
    if(!S.paint&&!S.moved&&S.startT){S.val=!prSelSet()[S.startT.dataset.k];apply(S.startT);if(e.cancelable)e.preventDefault();}
    else if(S.paint&&e.cancelable)e.preventDefault();
    if(S.paint||(!S.moved&&S.startT))prSelSave();
    S.paint=false;S.startT=null;
  });
  grid.addEventListener('touchcancel',function(){clearTimeout(S.timer);S.paint=false;S.startT=null;});
  grid.addEventListener('mousedown',function(e){
    if(S.touch&&e.sourceCapabilities&&e.sourceCapabilities.firesTouchEvents)return;
    var t=e.target.closest('.pr-pt');if(!t||e.button)return;e.preventDefault();startPaint(t);
    var mv=function(ev){apply(tileAt(ev.clientX,ev.clientY));edgeScroll(ev.clientY);};
    var up=function(){document.removeEventListener('mousemove',mv);document.removeEventListener('mouseup',up);S.paint=false;prSelSave();};
    document.addEventListener('mousemove',mv);document.addEventListener('mouseup',up);
  });
}

/* ───────── 2. 我的病人（選取的） ───────── */
function prRMine(){
  prHead('我的病人',hoUserName(),'back-list');
  var u=prU(),sm={};u.sel.forEach(function(k){sm[k]=1;});
  var mine=(u.snap||[]).filter(function(x){return sm[x.k];});
  var h='';
  if(!mine.length)h+='<div class="pr-empty">還沒有選取病人。<br>回上一頁，按住划過要處理的病人。</div>';
  else h+='<div class="pr-hint">點病人進入。</div><div class="pr-pgrid">'+mine.map(function(x){
    var rt=prRt(u,x.k).length,sc=prSchedList(u,x.k,PR.date),rec=prRecOf(u,x.k,PR.date),done=sc.filter(function(r){var z=rec[r.id]||{};return z.a||z.m||z.q>0;}).length;
    return '<div class="pr-pt go" data-act="pt" data-k="'+prE(x.k)+'"><div class="r1">'+prE(x.bed)+'</div><div class="r4">'+prE(x.pid||'—')+'</div><div class="r2"><b>'+prE(x.name||'—')+'</b></div><div class="r5">'+prE(x.admit||'')+'</div>'+(sc.length?'<div class="r3'+(done===sc.length?' ok':'')+'">今日核對 '+done+'/'+sc.length+'</div>':'')+'</div>';
  }).join('')+'</div>';
  h+='<div class="pr-linkrow"><button class="pr-link" data-act="print">🖨 列印計價單</button></div>';
  prBody(h);
}

/* ───────── 3. 病人頁：常用／所有常規／5 天核對，＋ 呼叫計價 ───────── */
function prRPatient(){
  var s=prSnapOf(PR.pid);if(!s){PR.screen='mine';return prRMine();}
  prHead('床 '+s.bed+'　'+s.name,prMDW(PR.date)+(PR.date===prToday()?'　今天':''),'back-mine');
  var u=prU(),mine=prMineList(u),i=mine.indexOf(PR.pid);
  var h=prDateBar()+'<div class="pr-pnav"><button data-act="pprev"'+(i>0?'':' disabled')+'>‹ 上一位</button><span>'+(i+1)+' / '+mine.length+'　'+prE(s.pid)+'</span><button data-act="pnext"'+(i<mine.length-1?'':' disabled')+'>下一位 ›</button></div>';
  h+=prSecCommon(u)+prSecRoutine(u)+prSecDays(u);
  prBody(h);
  document.getElementById('prFab').innerHTML='<button class="pr-fab" data-act="pop" aria-label="計價">＋</button>';
}
function prMineList(u){var sm={};u.sel.forEach(function(k){sm[k]=1;});return (u.snap||[]).filter(function(x){return sm[x.k];}).map(function(x){return x.k;});}
// 常用：點一下，把內含項目列入這床的常規（上處置）
function prSecCommon(u){
  var ix=prIdx(),rt={};prRt(u,PR.pid).forEach(function(r){rt[r.id]=1;});
  var h='<div class="pr-sec">常用<small>點一下，內含項目列入這位病人的常規</small></div><div class="pr-chips">';
  prCommon().forEach(function(c){
    var its=(c.items||[]).filter(function(i){return ix.by[i];}),on=its.length&&its.every(function(i){return rt[i];});
    h+='<button class="pr-chip'+(on?' on':'')+'" data-act="cm" data-id="'+prE(c.id)+'">'+prE(c.name)+'</button>';
  });
  return h+'</div>';
}
function prSecRoutine(u){
  var ix=prIdx(),all=prRt(u,PR.pid);
  var shut=!!PR.shut.rt;
  var h='<div class="pr-sec pr-acc" data-act="acc" data-k="rt"><span class="pr-arw">'+(shut?'▸':'▾')+'</span>這位病人的所有常規<small>'+(shut?'共 '+all.length+' 項，點一下展開':'點一項可編輯、改頻率或移除')+'</small></div><div class="pr-grp"'+(shut?' style="display:none"':'')+'>';
  if(!all.length)h+='<div class="pr-hint" style="padding:12px">還沒有常規。點上面的「常用」，或按右下角 ＋ 選項目再按 ⋯ 設為常規。</div>';
  all.slice().sort(function(a,b){return (ix.pos[a.id]||0)-(ix.pos[b.id]||0);}).forEach(function(r){
    var it=ix.by[r.id];
    h+='<div class="pr-it" data-act="rt-edit" data-id="'+prE(r.id)+'" style="cursor:pointer"><div class="pr-nm">'+prE(it?it.name:'（項目已刪除）')+(it&&it.stop?'<b class="pr-warn">已停用</b>':'')+'<span class="pr-cd">'+prE(it?it.code:'')+'　'+(r.k==='qty'?'每日 ×'+r.q:'上處置')+'　'+prE(prFreqText(r))+'　自 '+prMD(r.from||PR.date)+'</span></div><span class="pr-cal" aria-hidden="true">📅</span></div>';
  });
  h+='<div style="padding:4px 12px 8px"><button class="pr-link" style="margin:0;color:#dc2626;font-size:12px" data-act="rt-clear">病人資料有誤？清除這位病人全部常規</button></div></div>';
  return h;
}
function prSecDays(u){
  var ix=prIdx(),h='<div class="pr-sec">當日要核對的項目<small>前後各 2 天，共 5 天；點日期可收合</small></div>';
  for(var o=-2;o<=2;o++){
    var d=prAdd(PR.date,o),sc=prSchedList(u,PR.pid,d).sort(function(a,b){return (ix.pos[a.id]||0)-(ix.pos[b.id]||0);}),rec=prRecOf(u,PR.pid,d);
    var sk={};sc.forEach(function(r){sk[r.id]=1;});
    var extra=Object.keys(rec).filter(function(i){return !sk[i]&&ix.by[i];}).sort(function(a,b){return ix.pos[a]-ix.pos[b];});
    var done=sc.filter(function(r){var x=rec[r.id]||{};return x.a||x.m||x.q>0;}).length;
    h+='<div class="pr-day'+(o===0?' cur':'')+'" data-date="'+d+'"><div class="pr-dayh pr-acc" data-act="acc" data-k="d'+d+'"><b><span class="pr-arw">'+(PR.shut['d'+d]?'▸':'▾')+'</span>'+prE(prMDW(d))+(o===0?'　當天':'')+'</b><small>'+(sc.length?'已核對 '+done+'/'+sc.length:'無常規')+'</small></div>';
    h+='<div class="pr-daybody"'+(PR.shut['d'+d]?' style="display:none"':'')+'>';
    sc.forEach(function(r){
      var it=ix.by[r.id],x=rec[r.id]||{};
      if(!it){h+='<div class="pr-it"><div class="pr-nm" style="color:#dc2626">（項目已被刪除）</div></div>';return;}
      h+='<div class="pr-it" data-id="'+prE(r.id)+'"><div class="pr-nm">'+prE(it.name)+(it.stop?'<b class="pr-warn">已停用</b>':'')+'<span class="pr-cd">'+prE(it.code)+'　'+(r.k==='qty'?'每日 ×'+r.q:'上處置')+'</span></div>';
      if(r.k==='auto')h+='<button class="pr-vb'+(x.m?' bad':'')+'" data-act="chk-no">✗ 沒上'+(x.m&&x.q>0?'　改記 ×'+x.q:'')+'</button>';
      else if(x.q>0)h+='<button class="pr-qb" data-act="m">−</button><span class="pr-qn">'+x.q+'</span><button class="pr-qb" data-act="p">＋</button>';
      else h+='<button class="pr-vb" data-act="chk-q" data-q="'+r.q+'">確認 ×'+r.q+'</button>';
      h+='</div>';
    });
    if(extra.length){
      h+='<div class="pr-xl">額外計價</div>';
      extra.forEach(function(id){
        var it=ix.by[id],x=rec[id];
        h+='<div class="pr-it" data-id="'+prE(id)+'"><div class="pr-nm">'+prE(it.name)+'<span class="pr-cd">'+prE(it.code)+'</span></div>'
          +(x.a?'<span class="pr-qn" style="color:#16a34a">✓</span>':(x.m?'<span class="pr-qn bad">✗'+(x.q>0?'×'+x.q:'')+'</span>':'<button class="pr-qb" data-act="m">−</button><span class="pr-qn">'+x.q+'</span><button class="pr-qb" data-act="p">＋</button>'))
          +'<button class="pr-more" data-act="rec-del" aria-label="移除">✕</button></div>';
      });
    }
    h+='</div></div>';
  }
  return h;
}

/* ───────── ＋ 計價彈窗（甲：分組清單；我常用＝組合＋釘選） ───────── */
function prRow(it,u){
  var r=prRecOf(u,PR.pid,PR.date)[it.id]||{},dis=it.stop;
  var mark=r.a?'✓':(r.m?'✗':(r.q||0));
  var isRt=prRt(u,PR.pid).some(function(x){return x.id===it.id;});
  return '<div class="pr-it'+(dis?' stop':'')+'" data-id="'+prE(it.id)+'" data-act="rt-edit" style="cursor:pointer"><button class="pr-star'+(u.pins.indexOf(it.id)>=0?' on':'')+'" data-act="pin" aria-label="釘選">★</button>'
    +'<div class="pr-nm">'+prE(it.name)+(dis?'（停用）':'')+'<span class="pr-cd">'+prE(it.code)+'</span></div>'
    +(dis?'':'<button class="pr-cal'+(isRt?' on':'')+'" data-act="rt" aria-label="納入常規">📅</button><button class="pr-ck'+(r.a?' on':'')+(r.m?' bad':'')+'" data-act="auto" aria-label="上處置">✓</button>'
      +'<button class="pr-qb" data-act="m">−</button><span class="pr-qn'+((r.q||r.a||r.m)?'':' z')+(r.m?' bad':'')+'">'+mark+'</span><button class="pr-qb" data-act="p">＋</button>')
    +'</div>';
}
function prBillRes(u){
  var ix=prIdx(),q=PR.q.trim().toLowerCase(),h='';
  if(q){
    var hit=ix.items.filter(function(i){return (i.name+i.code).toLowerCase().indexOf(q)>=0;}).slice(0,80);
    return '<div class="pr-grp">'+(hit.map(function(i){return prRow(i,u);}).join('')||'<div class="pr-hint" style="padding:12px">找不到</div>')+'</div>';
  }
  var combos=prPubCombos().concat(u.combos.map(function(c){c._mine=1;return c;}));
  var pins=u.pins.map(function(i){return ix.by[i];}).filter(Boolean),op=PR.open.fav!==false;
  h+='<div class="pr-grp"><div class="pr-gh" data-act="gtoggle" data-g="fav">⭐ 我常用<small>連鎖組合＋釘選項目</small></div>';
  if(op){
    h+='<div class="pr-cgrid">'+combos.map(function(c){return '<button class="pr-cb'+(c._mine?' mine':'')+'" data-act="combo" data-id="'+prE(c.id)+'"><span>'+prE(c.icon||'🧾')+'</span>'+prE(c.name)+'</button>';}).join('')+'</div>'
      +'<div class="pr-hint" style="padding:0 12px">點組合：回答幾個問題，一次帶出相關項目。點項目左邊的 ★ 可釘選單項。</div>'
      +pins.map(function(i){return prRow(i,u);}).join('')
      +'<div style="padding:4px 12px 12px"><button class="pr-link" style="margin:0" data-act="mycombos">⚙ 管理我的組合</button></div>';
  }
  h+='</div>';
  var rec=prRecOf(u,PR.pid,PR.date);
  // 準計價名單：這天已選擇、準備計價的項目（有數量、已上處置或標了沒上）
  var prep=Object.keys(rec).filter(function(i){var r=rec[i];return ix.by[i]&&r&&(r.q>0||r.a||r.m);}).sort(function(a,b){return (ix.pos[a]||0)-(ix.pos[b]||0);}),opP=PR.open.prep!==false;
  h+='<div class="pr-grp"><div class="pr-gh" data-act="gtoggle" data-g="prep">'+(opP?'▾':'▸')+' 📝 準計價名單<small>這天已選擇、準備計價的項目</small><span class="pr-cnt'+(prep.length?'':' z')+'">'+prep.length+'</span></div>';
  if(opP)h+=prep.length?prep.map(function(i){return prRow(ix.by[i],u);}).join(''):'<div class="pr-hint" style="padding:10px 12px">還沒有。從上面的組合、或下方「總清單」選項目，會列在這裡。</div>';
  h+='</div>';
  // 總清單：依紙本分類的全部項目（預設收合）
  var opA=!!PR.open.all,tot=0;ix.groups.forEach(function(gg){tot+=gg.g.items.length;});
  h+='<div class="pr-grp"><div class="pr-gh" data-act="gtoggle" data-g="all">'+(opA?'▾':'▸')+' 📚 總清單<small>依紙本分類，共 '+tot+' 項</small></div>';
  if(opA)ix.groups.forEach(function(gg){
    var g=gg.g,c=g.items.filter(function(it){var r=rec[it.id];return r&&(r.q||r.a||r.m);}).length,o=!!PR.open[g.id];
    h+='<div class="pr-sub"><div class="pr-gh" data-act="gtoggle" data-g="'+prE(g.id)+'">'+(o?'▾':'▸')+' '+prE(g.name)+'<small>第'+gg.col+'欄</small><span class="pr-cnt'+(c?'':' z')+'">'+(c||g.items.length)+'</span></div>';
    if(o)h+=g.items.map(function(it){return prRow(ix.by[it.id],u);}).join('');
    h+='</div>';
  });
  h+='</div>';
  return h;
}
function prPopRes(){var r=document.getElementById('prRes');if(r&&PR.pop&&!PR.act)r.innerHTML=prBillRes(prU());}
function prPopFull(){
  var pop=document.getElementById('prPop');if(!pop)return;
  if(!PR.pop){pop.innerHTML='';pop.style.display='none';return;}
  pop.style.display='flex';
  var s=prSnapOf(PR.pid)||{bed:'',name:''},u=prU();
  var h='<div class="pr-pophd"><button class="pr-btn p" style="height:38px" data-act="pop-close">完成</button><div class="pr-title"><b>計價</b><small>床 '+prE(s.bed)+'　'+prE(s.name)+'　'+prE(prMDW(PR.date))+'</small></div><span style="width:70px"></span></div>';
  if(PR.act)h+='<div class="pr-popbody" id="prPopBody">'+prWizard(u)+'</div>';
  else h+='<div class="pr-popbody" id="prPopBody"><div class="pr-search"><input type="text" id="prQ" placeholder="搜尋項目名稱或代碼" value="'+prE(PR.q)+'" autocomplete="off"></div><div id="prRes">'+prBillRes(u)+'</div></div>';
  pop.innerHTML=h;
}
function prRowClick(act,id,date){
  var u=prU(),r=prRecOf(u,PR.pid,date)[id]||{};
  if(act==='p'){if(r.a){prToast('這項已上處置，不用再記數量');return false;}prRecSet(PR.pid,date,id,{q:(r.q||0)+1});}
  else if(act==='m'){if(r.q>0)prRecSet(PR.pid,date,id,{q:r.q-1});else if(r.m||r.a)prRecSet(PR.pid,date,id,null);}
  else if(act==='auto'){prRecSet(PR.pid,date,id,r.a?null:{a:true});}
  else if(act==='pin'){prUpd(function(x){var i=x.pins.indexOf(id);if(i>=0)x.pins.splice(i,1);else x.pins.push(id);});}
  return true;
}

/* —— 連鎖組合精靈 —— */
function prFindCombo(id){return prPubCombos().concat(prU().combos).filter(function(c){return c.id===id;})[0];}
function prWizard(u){
  var A=PR.act,c=A.c,qs=prVisQs(c,A.a);
  if(!c.qs||!c.qs.length||A.s>=qs.length){
    if(!A.out)A.out=prRunCombo(c,A.a).map(function(o){return {id:o.id,qty:o.qty,auto:!!o.auto,gone:o.gone};});
    var h='<div class="pr-card2"><div class="pr-ql">'+prE(c.icon||'')+' '+prE(c.name)+'　建議計價</div>';
    if(!A.out.length)h+='<div class="pr-hint">這組答案沒有帶出任何項目。</div>';
    A.out.forEach(function(o,i){
      var it=prIdx().by[o.id];
      if(!it){h+='<div class="pr-sug gone"><div class="pr-nm">（項目已被刪除）</div></div>';return;}
      h+='<div class="pr-sug"><div class="pr-nm">'+prE(it.name)+(it.stop?'（已停用）':'')+'<span class="pr-cd">'+prE(it.code)+'　第'+it.col+'欄・'+prE(it.gname)+'</span></div>'
        +(it.stop?'':'<button class="pr-ck'+(o.auto?' on':'')+'" data-act="sug-auto" data-i="'+i+'" aria-label="上處置">✓</button>')
        +'<input type="number" inputmode="numeric" class="pr-sugq" data-i="'+i+'" value="'+o.qty+'" min="0"'+(o.auto?' style="visibility:hidden"':'')+'></div>';
    });
    h+='<div class="pr-row" style="margin-top:14px"><button class="pr-btn" data-act="wz-back">‹ 上一步</button><button class="pr-btn p" style="flex:1" data-act="wz-ok">加入本日計價</button></div></div>';
    return h;
  }
  var q=qs[A.s],h2='<div class="pr-card2"><div class="pr-ql">'+prE(c.icon||'')+' '+prE(c.name)+'　'+(A.s+1)+'/'+qs.length+'<br><span style="color:#0f172a">'+prE(q.label)+'</span></div>';
  if(q.type==='num')h2+='<input type="number" id="prWn" inputmode="decimal" class="pr-bigin" value="'+prE(A.a[q.id]==null?'':A.a[q.id])+'">';
  else{
    var os=q.type==='yn'?['是','否']:(q.opts||[]);
    h2+='<div class="pr-opts">'+os.map(function(o){var on=q.type==='multi'?(A.a[q.id]||[]).indexOf(o)>=0:A.a[q.id]===o;return '<button class="pr-opt'+(on?' on':'')+'" data-act="wz-opt" data-v="'+prE(o)+'">'+prE(o)+'</button>';}).join('')+'</div>';
  }
  h2+='<div class="pr-row" style="margin-top:14px"><button class="pr-btn" data-act="wz-back">‹ 上一步</button>'+((q.type==='multi'||q.type==='num')?'<button class="pr-btn p" style="flex:1" data-act="wz-next">下一步 ›</button>':'')+'</div></div>';
  return h2;
}
function prWzOk(){
  var A=PR.act,n=0;
  A.out.forEach(function(o){
    var it=prIdx().by[o.id];if(!it||it.stop)return;
    var r=prRecOf(prU(),PR.pid,PR.date)[o.id]||{};
    if(o.auto){prRecSet(PR.pid,PR.date,o.id,{a:true});n++;}
    else if(o.qty>0&&!r.a){prRecSet(PR.pid,PR.date,o.id,{q:(r.q||0)+o.qty});n++;}
  });
  PR.act=null;prToast('已加入 '+n+' 項');prPopFull();
}

/* —— 常規編輯（上處置／每日數量） —— */
function prOpenRt(id){
  var u=prU(),ex=prRt(u,PR.pid).filter(function(r){return r.id===id;})[0];
  PR.m=ex?{id:id,k:ex.k,q:ex.q||1,from:ex.from||PR.date,until:ex.until||'',freq:(ex.dows&&ex.dows.length)?'dows':(ex.every>1?'every':'daily'),every:ex.every>1?ex.every:2,dows:(ex.dows||[]).slice(),exists:true}
    :{id:id,k:'auto',q:1,from:PR.date,until:'',freq:'daily',every:2,dows:[],exists:false};
  prRenderModal();
}
function prRenderModal(){
  var box=document.getElementById('prModal');if(!box)return;
  var m=PR.m;if(!m){box.innerHTML='';return;}
  var it=prIdx().by[m.id]||{name:'（已刪除）',code:''};
  var h='<div class="pr-mask" data-act="m-close"></div><div class="pr-sheet"><div class="pr-sh"><span>常規（每天自動出現）</span><button class="pr-btn" style="height:34px" data-act="m-close">關閉</button></div><div class="pr-sb">'
    +'<div class="pr-ql" style="margin:4px 0 10px;font-size:16px">'+prE(it.name)+'<small style="display:block;font-weight:500;color:#94a3b8">'+prE(it.code)+'</small></div>'
    +'<div class="pr-lb">類型</div><div class="pr-seg"><button data-act="m-k" data-v="auto" class="'+(m.k==='auto'?'on':'')+'">上處置（每日打 ✓）</button><button data-act="m-k" data-v="qty" class="'+(m.k==='qty'?'on':'')+'">每日記數量</button></div>';
  if(m.k==='qty')h+='<div class="pr-lb">每天數量</div><input type="number" inputmode="numeric" class="pr-in" id="prMq" value="'+m.q+'" min="1">';
  h+='<div class="pr-lb">頻率</div><div class="pr-seg"><button data-act="m-f" data-v="daily" class="'+(m.freq==='daily'?'on':'')+'">每天</button><button data-act="m-f" data-v="every" class="'+(m.freq==='every'?'on':'')+'">每 N 天</button><button data-act="m-f" data-v="dows" class="'+(m.freq==='dows'?'on':'')+'">指定星期</button></div>';
  if(m.freq==='every')h+='<div class="pr-lb">每幾天一次（從開始日算起）</div><input type="number" inputmode="numeric" class="pr-in" id="prMe" value="'+m.every+'" min="2">';
  if(m.freq==='dows')h+='<div class="pr-dows">'+[1,2,3,4,5,6,0].map(function(d){return '<button data-act="m-dow" data-d="'+d+'" class="'+(m.dows.indexOf(d)>=0?'on':'')+'">'+PR_DN[d]+'</button>';}).join('')+'</div>';
  h+='<div class="pr-lb">開始日</div><input type="date" class="pr-in" id="prMf" value="'+m.from+'"><div class="pr-lb">截止日（沒有就留空，會一直每天出現）</div><input type="date" class="pr-in" id="prMu" value="'+m.until+'">'
    +'<div class="pr-row" style="margin-top:16px">'+(m.exists?'<button class="pr-btn" style="color:#dc2626" data-act="m-del">移除常規</button>':'')+'<button class="pr-btn p" style="flex:1" data-act="m-save">儲存</button></div></div></div>';
  box.innerHTML=h;
}
function prMRead(){
  var m=PR.m;if(!m)return;var g=function(i){var e=document.getElementById(i);return e?e.value:null;};
  if(g('prMq')!==null)m.q=Math.max(1,+g('prMq')||1);
  if(g('prMe')!==null)m.every=Math.max(2,+g('prMe')||2);
  if(g('prMf')!==null)m.from=g('prMf')||PR.date;
  if(g('prMu')!==null)m.until=g('prMu')||'';
}
function prMSave(){
  prMRead();var m=PR.m;
  if(m.freq==='dows'&&!m.dows.length){prToast('請選至少一個星期');return;}
  if(m.until&&m.until<m.from){prToast('截止日不能早於開始日');return;}
  var rt={id:m.id,k:m.k,from:m.from};
  if(m.k==='qty')rt.q=m.q;if(m.until)rt.until=m.until;
  if(m.freq==='every')rt.every=m.every;if(m.freq==='dows')rt.dows=m.dows.slice();
  prUpd(function(u){var p=u.pts[PR.pid]=u.pts[PR.pid]||{rt:[]};p.rt=(p.rt||[]).filter(function(r){return r.id!==m.id;});p.rt.push(rt);});
  PR.m=null;prToast('已儲存常規');prKeep();prRender();
}
function prAddRt(ids){
  prUpd(function(u){
    var p=u.pts[PR.pid]=u.pts[PR.pid]||{rt:[]};p.rt=p.rt||[];
    ids.forEach(function(id){if(!p.rt.some(function(r){return r.id===id;}))p.rt.push({id:id,k:'auto',from:PR.date});});
  });
}

/* ───────── 我的組合（個人）管理頁 ───────── */
function prRCombos(){
  prHead('我的常用組合','只有你看得到','back-p');
  prBody('<div id="prComboBox"></div>');
  prComboEditor(document.getElementById('prComboBox'),{
    get:function(){return prU().combos;},
    set:function(a){prUpd(function(u){u.combos=a;});},
    pub:prPubCombos(),
    note:'公版組合由系統管理維護，這裡是你自己的。'
  });
}

/* ───────── 列印：選擇要印的病人 → 預覽 → 列印（版面見 clinical-pricing-print.js） ───────── */
function prDefaultGroup(){var d=prDow(PR.date);return (d>=1&&d<=4)?'wk1':'wk2';}
function prMD2(s){var d=prParse(s),z=function(n){return (n<10?'0':'')+n;};return z(d.getMonth()+1)+'/'+z(d.getDate());}   // MM/DD，不印星期
function prRPrintOpt(){
  prHead('列印計價單','','back-print');
  if(!PR.pr.grp)PR.pr.grp=prDefaultGroup();
  var u=prU(),snap=prSnap(),sm={};u.sel.forEach(function(k){sm[k]=1;});
  if(!PR.pr.sel)PR.pr.sel=PR.pid?[PR.pid]:u.sel.slice();
  var on={};PR.pr.sel.forEach(function(k){on[k]=1;});
  var h='<div class="pr-hint">每張紙記 2 天（左格第 1 天、右格第 2 天）；「上處置」常規預先印 ✓，每日數量的常規印數量。</div>'
    +'<div class="pr-lb">起始日期（從這天開始印，同一組的後面幾天一起印）</div>'+prDateBar()
    +'<div class="pr-hint" style="margin:6px 0">'+prPagePlanText()+'</div>'
    +'<div class="pr-lb">要列印的病人（已選 '+PR.pr.sel.filter(function(k){return snap.some(function(x){return x.k===k;});}).length+' 位）</div>'
    +'<div class="pr-row" style="margin-bottom:8px"><button class="pr-btn" style="flex:1;height:40px" data-act="pall">全選（我的病人）</button><button class="pr-btn" style="flex:1;height:40px" data-act="pall-all">全選（全部住院）</button><button class="pr-btn" style="flex:1;height:40px" data-act="pnone">全不選</button></div>'
    +'<div class="pr-pgrid" id="prPG">'+snap.map(function(x){return prTile(x,!!on[x.k],(sm[x.k]?'':'dim')).replace('<div class="pr-pt','<div data-act="ptog" data-k="'+prE(x.k)+'" class="pr-pt')+'';}).join('')+'</div>'
    +'<div class="pr-hint" style="margin-top:6px">淡色的是你沒有選取的病人，也可以點選來印。</div>'
    ;
  prBody(h);
  prFoot('<button class="pr-btn p" style="flex:1;height:48px" data-act="pgo">產生預覽</button>');
}
function prPagePlan(start){   // 週一～四一組（2張：一/二、三/四）、週五～日一組（2張：五/六、日）；起始日之前的日期不印，空的面跳過
  var dow=prDow(start),mon=prAdd(start,-((dow+6)%7)),g1=dow>=1&&dow<=4,b=g1?mon:prAdd(mon,4);
  var pairs=g1?[[0,1],[2,3]]:[[0,1],[2]],pages=[];
  pairs.forEach(function(pr){var ds=pr.map(function(i){return prAdd(b,i);}).filter(function(d){return d>=start;});if(ds.length)pages.push(ds);});
  return pages;}
function prPagePlanText(){var pg=prPagePlan(PR.date);return '每位病人 '+pg.length+' 張：'+pg.map(function(p,i){return (i?'背面 ':'正面 ')+p.map(prMD2).join('、');}).join('；');}
function prWeekStart(date,grp){var dow=prDow(date),mon=prAdd(date,-((dow+6)%7));return grp==='wk1'?mon:prAdd(mon,4);}
function prTally(n){n=Math.round(+n)||0;return n<=0?'':(n<=5?['一','丅','下','止','正'][n-1]:String(n));}   // ≤5 用正字筆畫，>5 用數字
function prTicks(u,pid,date){   // 常規的類型為準：上處置→✓（有「沒上」改記數量才印數量）；每日記數量→實際數量（沒動過就印預設）；常規以外的額外計價→實際數量
  var m={},sk={},rc=prRecOf(u,pid,date);
  prSchedList(u,pid,date).forEach(function(r){
    var x=rc[r.id]||{};sk[r.id]=1;
    if(r.k==='qty')m[r.id]=prTally(x.q>0?x.q:r.q);
    else m[r.id]=(x.m&&x.q>0)?prTally(x.q):'✓';
  });
  Object.keys(rc).forEach(function(id){if(sk[id])return;var x=rc[id]||{};
    if(x.q>0)m[id]=prTally(x.q);else if(x.a)m[id]='✓';});
  return m;}
function prSheetHtml(u,pid,d1,d2){
  var s=prSnapOf(pid)||{bed:pid};
  return prSheetRender({form:prForm(),bed:s.bed,d1:prMD2(d1),d2:d2?prMD2(d2):'',t1:prTicks(u,pid,d1),t2:d2?prTicks(u,pid,d2):{},P:prPrintParams()});
}
function prPrintParams(){var P=prClone(PR_PRINT_DEF);try{var o=JSON.parse(ls('ward_pr_print')||'null');if(o)Object.keys(o).forEach(function(k){P[k]=o[k];});}catch(e){}return P;}
function prPrintPreview(){
  var u=prU(),snap=prSnap();
  var pids=snap.filter(function(x){return PR.pr.sel.indexOf(x.k)>=0;}).map(function(x){return x.k;});   // 依床號順序
  if(!pids.length){prToast('請先選擇要列印的病人');return;}
  var pairs=prPagePlan(PR.date);
  var P=prPrintParams(),h='';pids.forEach(function(pid){pairs.forEach(function(p){h+=prSheetHtml(u,pid,p[0],p[1]||null);});});
  var old=document.getElementById('prPrintRoot');if(old)old.remove();
  var r=document.createElement('div');r.id='prPrintRoot';r.className='pr-printroot';
  r.innerHTML='<style>'+prPrintCss(P)+'</style><div class="pr-pbar"><button class="pr-btn" data-pact="close">關閉</button><span>'+pids.length+' 位病人，共 '+(pids.length*pairs.length)+' 張</span><button class="pr-btn p" data-pact="print">列印</button></div><div class="pr-pwrap">'+h+'</div>';
  r.addEventListener('click',function(e){var b=e.target.closest('[data-pact]');if(!b)return;if(b.dataset.pact==='close')r.remove();else window.print();});
  document.body.appendChild(r);document.body.classList.add('pr-printing');
  prSheetFit(r,P);
  var obs=new MutationObserver(function(){if(!document.getElementById('prPrintRoot')){document.body.classList.remove('pr-printing');obs.disconnect();}});obs.observe(document.body,{childList:true});
}

/* ───────── 事件 ───────── */
function prOnInput(e){
  var t=e.target;
  if(t.id==='prQ'){if(e.isComposing)return;PR.q=t.value;prPopRes();return;}   // 輸入中文（注音）時不重畫，組字完成後才更新
  if(t.classList&&t.classList.contains('pr-sugq')&&PR.act&&PR.act.out){PR.act.out[+t.dataset.i].qty=Math.max(0,+t.value||0);}
}
function prOnChange(e){
  var t=e.target;
  if(t.id==='prDateIn'&&t.value){PR.date=t.value;prRender();}
}
function prDateOf(a){var d=a.closest('[data-date]');return d?d.dataset.date:PR.date;}
function prAfterRow(){if(PR.pop){prPopRes();}else{prKeep();prRender();}}
function prOnClick(e){
  var a=e.target.closest('[data-act]');if(!a||!PR.root||!PR.root.contains(a))return;
  var ds=a.dataset,act=ds.act,row=a.closest('[data-id]');
  switch(act){
    case 'close':prClose();break;
    case 'acc':PR.shut[ds.k]=!PR.shut[ds.k];prKeep();prRender();break;
    case 'back-list':PR.screen='list';PR.sel=null;prRender();break;
    case 'back-mine':PR.screen='mine';PR.pid=null;PR.act=null;PR.pop=false;prRender();break;
    case 'back-p':PR.screen='p';prRender();break;
    case 'back-print':PR.screen=PR.pid?'p':'mine';prRender();break;
    case 'user':hoSetUser(ds.n);PR.screen='list';PR.sel=null;prPrune();if(!prU().snap)prUpdateList(true);prRender();break;
    case 'upd':if(prUpdateList(false)!==false){PR.sel=null;prRender();}break;
    case 'go-mine':PR.screen='mine';prRender();break;
    case 'dprev':PR.date=prAdd(PR.date,-1);prKeep();prRender();break;
    case 'dnext':PR.date=prAdd(PR.date,1);prKeep();prRender();break;
    case 'dpick':{var di=document.getElementById('prDateIn');if(di){try{di.showPicker();}catch(_){di.focus();di.click();}}break;}
    case 'pt':PR.pid=ds.k;PR.screen='p';PR.act=null;PR.q='';prRender();break;
    case 'pprev':case 'pnext':{var ml=prMineList(prU()),i=ml.indexOf(PR.pid)+(act==='pnext'?1:-1);if(ml[i]){PR.pid=ml[i];prRender();var bd=document.getElementById('prBody');if(bd)bd.scrollTop=0;}break;}
    case 'pop':PR.pop=true;PR.act=null;PR.q='';prPopFull();break;
    case 'pop-close':PR.pop=false;PR.act=null;prKeep();prRender();break;
    case 'gtoggle':{var g=ds.g;PR.open[g]=(g==='fav'||g==='prep')?(PR.open[g]===false):!PR.open[g];prPopRes();break;}
    case 'p':case 'm':case 'auto':case 'pin':
      if(row&&prRowClick(act,row.dataset.id,prDateOf(a))!==false)prAfterRow();break;
    case 'rt':if(row){   // 📅：直接納入／取消常規（不跳編輯；要改頻率、日期請點整列）
      var rid=row.dataset.id,uu=prU(),ex=prRt(uu,PR.pid).filter(function(r){return r.id===rid;})[0],rr=prRecOf(uu,PR.pid,PR.date)[rid]||{};
      if(ex){prUpd(function(x){var pp=x.pts[PR.pid];if(pp)pp.rt=(pp.rt||[]).filter(function(r){return r.id!==rid;});});prToast('已取消常規');}
      else{var nr=(rr.q>0&&!rr.a)?{id:rid,k:'qty',q:rr.q,from:PR.date}:{id:rid,k:'auto',from:PR.date};
        prUpd(function(x){var pp=x.pts[PR.pid]=x.pts[PR.pid]||{rt:[]};pp.rt=pp.rt||[];pp.rt.push(nr);});prToast('已納入常規（每天）；點整列可改頻率／日期');}
      prAfterRow();}break;
    case 'rec-del':{prRecSet(PR.pid,prDateOf(a),row.dataset.id,null);prKeep();prRender();break;}
    case 'combo':{var c=prFindCombo(ds.id);if(c){PR.act={c:c,a:{},s:0,out:null};prPopFull();}break;}
    case 'mycombos':PR.pop=false;PR.screen='combos';prRender();break;
    case 'wz-opt':{
      var A=PR.act,qs=prVisQs(A.c,A.a),q=qs[A.s];
      if(q.type==='multi'){var arr=A.a[q.id]=A.a[q.id]||[],i=arr.indexOf(ds.v);if(i>=0)arr.splice(i,1);else arr.push(ds.v);a.classList.toggle('on');}
      else{A.a[q.id]=ds.v;A.s++;A.out=null;prPopFull();}
      break;}
    case 'wz-next':{var A2=PR.act,q2=prVisQs(A2.c,A2.a)[A2.s],w=document.getElementById('prWn');if(w)A2.a[q2.id]=w.value;A2.s++;A2.out=null;prPopFull();break;}
    case 'wz-back':{if(PR.act.out){PR.act.out=null;PR.act.s=Math.max(0,prVisQs(PR.act.c,PR.act.a).length-1);if(!PR.act.c.qs.length)PR.act=null;}else if(PR.act.s>0)PR.act.s--;else PR.act=null;prPopFull();break;}
    case 'sug-auto':{var o=PR.act.out[+ds.i];o.auto=!o.auto;a.classList.toggle('on',o.auto);var sq=a.parentNode.querySelector('.pr-sugq');if(sq)sq.style.visibility=o.auto?'hidden':'';break;}
    case 'wz-ok':prWzOk();break;
    case 'cm':{
      var cm=prCommon().filter(function(x){return x.id===ds.id;})[0];if(!cm)break;
      var ix=prIdx(),its=(cm.items||[]).filter(function(i){return ix.by[i];}),have={};prRt(prU(),PR.pid).forEach(function(r){have[r.id]=1;});
      var missing=its.filter(function(i){return !have[i];});
      if(!its.length){prToast('「'+cm.name+'」還沒有內含項目（系統管理 → 常用內含）');break;}
      if(missing.length){prAddRt(missing);prToast('已列入 '+missing.length+' 項常規');}
      else if(confirm('「'+cm.name+'」的 '+its.length+' 項常規都已列入。要從這位病人移除它們嗎？')){prUpd(function(u){var p=u.pts[PR.pid];if(p)p.rt=(p.rt||[]).filter(function(r){return its.indexOf(r.id)<0;});});}
      prKeep();prRender();break;}
    case 'rt-edit':prOpenRt(ds.id);break;
    case 'rt-clear':if(confirm('清除這位病人全部常規？（不會動已記的計價紀錄）')){prUpd(function(u){if(u.pts[PR.pid])u.pts[PR.pid].rt=[];});prKeep();prRender();}break;
    case 'chk-ok':{var d1=prDateOf(a),r1=prRecOf(prU(),PR.pid,d1)[row.dataset.id]||{};prRecSet(PR.pid,d1,row.dataset.id,r1.a?null:{a:true});prKeep();prRender();break;}
    case 'chk-no':{var d2=prDateOf(a),id2=row.dataset.id,r2=prRecOf(prU(),PR.pid,d2)[id2]||{};PR.nq={date:d2,id:id2,q:(r2.m&&r2.q>0)?r2.q:1,had:!!r2.m};prNqShow();break;}
    case 'nq-p':PR.nq.q=Math.min(99,PR.nq.q+1);prNqShow();break;
    case 'nq-m':PR.nq.q=Math.max(1,PR.nq.q-1);prNqShow();break;
    case 'nq-ok':{var v=document.getElementById('prNqV'),qq=v?Math.round(+v.value):PR.nq.q;if(!(qq>0)){prToast('請填入數量');break;}prRecSet(PR.pid,PR.nq.date,PR.nq.id,{m:true,q:qq});PR.nq=null;prNqShow();prKeep();prRender();break;}
    case 'nq-clear':prRecSet(PR.pid,PR.nq.date,PR.nq.id,null);PR.nq=null;prNqShow();prKeep();prRender();break;
    case 'nq-x':PR.nq=null;prNqShow();break;
    case 'chk-q':prRecSet(PR.pid,prDateOf(a),row.dataset.id,{q:+ds.q||1});prKeep();prRender();break;
    case 'm-close':PR.m=null;prRenderModal();break;
    case 'm-k':prMRead();PR.m.k=ds.v;prRenderModal();break;
    case 'm-f':prMRead();PR.m.freq=ds.v;prRenderModal();break;
    case 'm-dow':{prMRead();var d=+ds.d,i3=PR.m.dows.indexOf(d);if(i3>=0)PR.m.dows.splice(i3,1);else PR.m.dows.push(d);prRenderModal();break;}
    case 'm-save':prMSave();break;
    case 'm-del':{var mid=PR.m.id;prUpd(function(u){var p=u.pts[PR.pid];if(p)p.rt=(p.rt||[]).filter(function(r){return r.id!==mid;});});PR.m=null;prKeep();prRender();break;}
    case 'print':PR.screen='print';PR.pr.grp='';PR.pr.sel=null;prRender();break;
    case 'pg':PR.pr.grp=ds.v;prKeep();prRender();break;
    case 'pall':PR.pr.sel=prU().sel.slice();prKeep();prRender();break;
    case 'pall-all':PR.pr.sel=prSnap().map(function(x){return x.k;});prKeep();prRender();break;
    case 'pnone':PR.pr.sel=[];prKeep();prRender();break;
    case 'ptog':{var i4=PR.pr.sel.indexOf(ds.k);if(i4>=0)PR.pr.sel.splice(i4,1);else PR.pr.sel.push(ds.k);prKeep();prRender();break;}
    case 'pgo':prPrintPreview();break;
  }
}
