/* modules/clinical-pricing.js — 臨床區 3. 計價單
   核心觀念：
   ‧ 項目有固定編號（id）；表單版面（欄／分組／順序／代碼／名稱／停用）是「資料」，在系統管理改，院方改版時整份跟著變。
   ‧ 每位病人（以床號）有「常規」：每日要打 ✓ 的「上處置」，或短期每日記數量的項目，可設開始日、截止日、頻率。
   ‧ 計價紀錄依日期記：{q 數量, a 已上處置✓, m 應上處置但沒上（請行政補）}。
   ‧ 「我常用」＝連鎖組合（問幾個問題→依規則帶出一整組項目）＋釘選的單項。公版在系統管理維護；個人可以再加自己的。
   ‧ 列印：依紙本版面，每張 2 天（左格第 1 天、右格第 2 天），週一～四 2 張、週五～日 2 張（週日只用左格）。
   資料：公版 ward_pr_form／ward_pr_combos／ward_pr_stmap（雲端）；個人 ward_pr_u_<名字>＝{pins,combos,pts:{床號:{st,rt}},rec:{日期:{床號:{項目id:{q,a,m}}}}}（雲端）
   依賴：clinical.js、clinical-handover.js（使用者、負責名單、氧氣／約束狀態）、clinical-pricing-data.js */

var PR_FORM_KEY='ward_pr_form',PR_COMBO_KEY='ward_pr_combos',PR_STMAP_KEY='ward_pr_stmap',PR_U_PREFIX='ward_pr_u_';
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
function prForm(){
  var raw=ls(PR_FORM_KEY)||'';
  if(raw!==_prFC.raw||!_prFC.obj){
    var o=null;try{o=raw?JSON.parse(raw):null;}catch(e){}
    if(!o||!o.cols)o=prClone(PR_DEFAULT_FORM);
    _prFC={raw:raw,obj:o,idx:null};
  }
  return _prFC.obj;
}
function prBuildIdx(form){
  var items=[],by={},groups=[],pos={};
  form.cols.forEach(function(c,ci){c.groups.forEach(function(g){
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
function prStmap(){try{var x=ls(PR_STMAP_KEY);if(x){var o=JSON.parse(x);if(o&&typeof o==='object')return o;}}catch(e){}return prDefaultStmap();}

/* ───────── 使用者資料 ───────── */
function prUKey(n){return PR_U_PREFIX+encodeURIComponent(n).replace(/\./g,'%2E');}
function prU(){
  var n=hoUserName(),u=n?(hoGet(prUKey(n),null)||{}):{};
  u.pins=u.pins||[];u.combos=u.combos||[];u.pts=u.pts||{};u.rec=u.rec||{};return u;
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
// 病人狀態：使用者按過就以按的為準；沒按過，氧氣、約束由交班單推測
function prStDerived(pid,s){
  var d=hoD(pid);
  if(s==='氧氣')return !!(d.o2&&d.o2.mode&&d.o2.mode!=='RA');
  if(s==='約束'){var r=d.rest;return !!(r&&!r.none&&((r.methods&&r.methods.length)||(r.limbs&&r.limbs.length)||(r.tools&&r.tools.length)));}
  return false;
}
function prStOn(u,pid,s){var st=((u.pts[pid]||{}).st)||{};return st[s]!==undefined?!!st[s]:prStDerived(pid,s);}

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
    var q=typeof r.qty==='string'&&r.qty.charAt(0)==='@'?(+a[r.qty.slice(1)]||0):(+r.qty||0);
    if(q<=0)return;
    if(seen[r.item]){seen[r.item].qty+=q;return;}
    var o={id:r.item,qty:q,gone:!ix[r.item]};seen[r.item]=o;out.push(o);
  });
  return out;
}

/* ───────── 畫面狀態 ───────── */
var PR={root:null,screen:'pt',pid:null,tab:'bill',date:prToday(),open:{},q:'',act:null,m:null,toastTimer:null,pr:{grp:'',scope:'one'}};
function $pr(s){return PR.root?PR.root.querySelector(s):null;}

CLINICAL_VIEWS.billing=function(box){box.innerHTML='';prOpen();};
function prOpen(){
  var old=document.getElementById('prRoot');if(old)old.remove();
  var r=document.createElement('div');r.id='prRoot';r.className='pr-root';
  r.innerHTML='<div id="prHeader" class="pr-header"></div><div id="prBody" class="pr-body"></div><div id="prFoot" class="pr-foot"></div><div id="prModal"></div><div id="prToast" class="pr-toast"></div>';
  document.body.appendChild(r);PR.root=r;
  r.addEventListener('click',prOnClick);
  r.addEventListener('input',prOnInput);
  r.addEventListener('change',prOnChange);
  PR.screen=hoUserName()?'pt':'user';PR.pid=null;PR.tab='bill';PR.date=prToday();PR.act=null;PR.m=null;PR.q='';
  if(hoUserName())prPrune();
  prRender();
}
function prClose(){
  if(PR.root){PR.root.remove();PR.root=null;}
  if(typeof backToClinicalHome==='function')backToClinicalHome();
}
function prToast(m){var t=document.getElementById('prToast');if(!t)return;t.textContent=m;t.classList.add('show');clearTimeout(PR.toastTimer);PR.toastTimer=setTimeout(function(){t.classList.remove('show');},1700);}
function prHead(title,sub,back){
  document.getElementById('prHeader').innerHTML=
    '<button class="pr-ib" data-act="'+(back||'close')+'" aria-label="'+(back?'上一步':'關閉')+'">'+(back?'‹':'✕')+'</button>'
    +'<div class="pr-title"><b>'+prE(title)+'</b>'+(sub?'<small>'+prE(sub)+'</small>':'')+'</div>'
    +(back?'<button class="pr-ib" data-act="close" aria-label="關閉">✕</button>':'<span class="pr-ib"></span>');
}
function prBody(h){var b=document.getElementById('prBody');b.innerHTML=h;return b;}
function prFoot(h){var f=document.getElementById('prFoot');f.innerHTML=h||'';f.style.display=h?'flex':'none';}
function prRender(){
  var keep=document.getElementById('prBody');var y=keep?keep.scrollTop:0;
  prFoot('');
  var s=PR.screen;
  if(s==='user')prRUser();else if(s==='pt')prRPatients();else if(s==='p')prRPatient();
  else if(s==='combos')prRCombos();else if(s==='print')prRPrintOpt();
  if(keep&&PR._keepScroll){document.getElementById('prBody').scrollTop=y;PR._keepScroll=false;}
  prRenderModal();
}
function prKeep(){PR._keepScroll=true;}

/* ───────── 選使用者／病人 ───────── */
function prRUser(){
  prHead('計價單','選擇使用者');
  var us=hoUserList(),h='<div class="pr-hint">計價單用你的交班單負責名單，請先選擇使用者。</div>';
  if(!us.length)h+='<div class="pr-empty">還沒有使用者。請先到「交班單」新增。</div>';
  else h+='<div class="pr-ugrid">'+us.map(function(n){return '<button class="pr-u" data-act="user" data-n="'+prE(n)+'">'+prE(n)+'</button>';}).join('')+'</div>';
  prBody(h);
}
function prDateBar(){
  return '<div class="pr-datebar"><button class="pr-db" data-act="dprev">‹</button><button class="pr-dt" data-act="dpick">'+prE(prMDW(PR.date))+(PR.date===prToday()?'　今天':'')+'</button><button class="pr-db" data-act="dnext">›</button>'
    +'<input type="date" id="prDateIn" value="'+PR.date+'" style="position:absolute;opacity:0;pointer-events:none;width:1px;height:1px"></div>';
}
function prRPatients(){
  prHead('計價單','使用者：'+hoUserName());
  var u=prU(),ro=hoSortedRoster(),h=prDateBar();
  if(!ro.length)h+='<div class="pr-empty">交班單裡還沒有負責的床號。<br>請先到「交班單」選擇床號。</div>';
  else{
    h+='<div class="pr-list">';
    ro.forEach(function(e){
      var rec=prRecOf(u,e.pid,PR.date),n=Object.keys(rec).length,sc=prSchedList(u,e.pid,PR.date),done=sc.filter(function(r){var x=rec[r.id]||{};return x.a||x.m||x.q>0;}).length;
      h+='<button class="pr-card" data-act="pt" data-pid="'+prE(e.pid)+'"><b>'+prE(hoLabelOf(e))+'</b><span>已記 '+n+' 項'+(sc.length?'　核對 '+done+'/'+sc.length:'')+'</span><i>›</i></button>';
    });
    h+='</div>';
  }
  h+='<div class="pr-linkrow"><button class="pr-link" data-act="print">🖨 列印計價單</button><button class="pr-link" data-act="switch-user">換使用者</button></div>';
  prBody(h);
}

/* ───────── 病人頁 ───────── */
function prRPatient(){
  var e=hoEntry(PR.pid);if(!e){PR.screen='pt';return prRPatients();}
  prHead('床 '+hoLabelOf(e),prMDW(PR.date),'back');
  var u=prU(),n=Object.keys(prRecOf(u,PR.pid,PR.date)).length;
  var h=prDateBar()+'<div class="pr-tabs"><button data-act="tab" data-t="bill" class="'+(PR.tab==='bill'?'on':'')+'">計價</button><button data-act="tab" data-t="check" class="'+(PR.tab==='check'?'on':'')+'">夜班核對</button><button data-act="tab" data-t="sum" class="'+(PR.tab==='sum'?'on':'')+'">本日清單'+(n?'（'+n+'）':'')+'</button></div>';
  if(PR.tab==='bill')h+=PR.act?prWizard(u):prTabBill(u);
  else if(PR.tab==='check')h+=prTabCheck(u);
  else h+=prTabSum(u);
  var b=prBody(h);
  if(PR.tab==='bill'&&!PR.act){var qi=document.getElementById('prQ');if(qi&&PR._focusQ){qi.focus();var p=PR._focusQ;qi.setSelectionRange(p,p);PR._focusQ=0;}}
}

/* —— 計價頁籤（甲） —— */
function prRow(it,u){
  var r=prRecOf(u,PR.pid,PR.date)[it.id]||{},dis=it.stop;
  var mark=r.a?'✓':(r.m?'✗':(r.q||0));
  return '<div class="pr-it'+(dis?' stop':'')+'" data-id="'+prE(it.id)+'"><button class="pr-star'+(u.pins.indexOf(it.id)>=0?' on':'')+'" data-act="pin" aria-label="釘選">★</button>'
    +'<div class="pr-nm">'+prE(it.name)+(dis?'（停用）':'')+'<span class="pr-cd">'+prE(it.code)+'</span></div>'
    +(dis?'':'<button class="pr-ck'+(r.a?' on':'')+(r.m?' bad':'')+'" data-act="auto" aria-label="上處置">✓</button>'
      +'<button class="pr-qb" data-act="m">−</button><span class="pr-qn'+((r.q||r.a||r.m)?'':' z')+(r.m?' bad':'')+'">'+mark+'</span><button class="pr-qb" data-act="p">＋</button>'
      +'<button class="pr-more" data-act="rt" aria-label="設為常規">⋯</button>')
    +'</div>';
}
function prTabBill(u){
  var ix=prIdx(),h='<div class="pr-search"><input type="text" id="prQ" placeholder="搜尋項目名稱或代碼" value="'+prE(PR.q)+'"></div>';
  var q=PR.q.trim().toLowerCase();
  if(q){
    var hit=ix.items.filter(function(i){return (i.name+i.code).toLowerCase().indexOf(q)>=0;});
    return h+'<div class="pr-grp">'+(hit.map(function(i){return prRow(i,u);}).join('')||'<div class="pr-hint" style="padding:12px">找不到</div>')+'</div>';
  }
  var combos=prPubCombos().concat(u.combos.map(function(c){c._mine=1;return c;}));
  var pins=u.pins.map(function(i){return ix.by[i];}).filter(Boolean);
  var op=PR.open.fav!==false;
  h+='<div class="pr-grp"><div class="pr-gh" data-act="gtoggle" data-g="fav">⭐ 我常用<small>連鎖組合＋釘選項目</small></div>';
  if(op){
    h+='<div class="pr-cgrid">'+combos.map(function(c){return '<button class="pr-cb'+(c._mine?' mine':'')+'" data-act="combo" data-id="'+prE(c.id)+'"><span>'+prE(c.icon||'🧾')+'</span>'+prE(c.name)+'</button>';}).join('')+'</div>'
      +'<div class="pr-hint" style="padding:0 12px">點組合：回答幾個問題，一次帶出相關項目。點項目左邊的 ★ 可釘選單項。</div>'
      +(pins.length?pins.map(function(i){return prRow(i,u);}).join(''):'')
      +'<div style="padding:4px 12px 12px"><button class="pr-link" style="margin:0" data-act="mycombos">⚙ 管理我的組合</button></div>';
  }
  h+='</div>';
  ix.groups.forEach(function(gg,gi){
    var g=gg.g,c=g.items.filter(function(it){var r=prRecOf(u,PR.pid,PR.date)[it.id];return r&&(r.q||r.a||r.m);}).length,o=!!PR.open[g.id];
    h+='<div class="pr-grp"><div class="pr-gh" data-act="gtoggle" data-g="'+prE(g.id)+'">'+(o?'▾':'▸')+' '+prE(g.name)+'<small>第'+gg.col+'欄</small><span class="pr-cnt'+(c?'':' z')+'">'+(c||g.items.length)+'</span></div>';
    if(o)h+=g.items.map(function(it){return prRow(ix.by[it.id],u);}).join('');
    h+='</div>';
  });
  return h;
}
function prRowClick(act,id){
  var u=prU(),r=prRecOf(u,PR.pid,PR.date)[id]||{},it=prIdx().by[id];
  if(act==='p'){if(r.a){prToast('這項已上處置，不用再記數量');return;}prRecSet(PR.pid,PR.date,id,{q:(r.q||0)+1});}
  else if(act==='m'){if(r.q>0)prRecSet(PR.pid,PR.date,id,{q:r.q-1});else if(r.m||r.a)prRecSet(PR.pid,PR.date,id,null);}
  else if(act==='auto'){prRecSet(PR.pid,PR.date,id,r.a?null:{a:true});}
  else if(act==='pin'){prUpd(function(x){var i=x.pins.indexOf(id);if(i>=0)x.pins.splice(i,1);else x.pins.push(id);});}
  else if(act==='rt'){prOpenRt(id);return;}
  prKeep();prRender();
}

/* —— 連鎖組合精靈 —— */
function prFindCombo(id){return prPubCombos().concat(prU().combos).filter(function(c){return c.id===id;})[0];}
function prWizard(u){
  var A=PR.act,c=A.c,qs=prVisQs(c,A.a);
  if(!c.qs||!c.qs.length||A.s>=qs.length){
    if(!A.out)A.out=prRunCombo(c,A.a).map(function(o){return {id:o.id,qty:o.qty,auto:false,gone:o.gone};});
    var h='<div class="pr-card2"><div class="pr-ql">'+prE(c.icon||'')+' '+prE(c.name)+'　建議計價</div>';
    if(!A.out.length)h+='<div class="pr-hint">這組答案沒有帶出任何項目。</div>';
    A.out.forEach(function(o,i){
      var it=prIdx().by[o.id];
      if(!it){h+='<div class="pr-sug gone"><div class="pr-nm">（項目已被刪除）</div></div>';return;}
      h+='<div class="pr-sug"><div class="pr-nm">'+prE(it.name)+(it.stop?'（已停用）':'')+'<span class="pr-cd">'+prE(it.code)+'　第'+it.col+'欄・'+prE(it.gname)+'</span></div>'
        +(it.stop?'':'<button class="pr-ck'+(o.auto?' on':'')+'" data-act="sug-auto" data-i="'+i+'" aria-label="上處置">✓</button>')
        +'<input type="number" inputmode="numeric" class="pr-sugq" data-i="'+i+'" value="'+o.qty+'" min="0"></div>';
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
  PR.act=null;prToast('已加入 '+n+' 項');prRender();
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
  var h='<div class="pr-mask" data-act="m-close"></div><div class="pr-sheet"><div class="pr-sh"><span>設為常規（每天自動出現）</span><button class="pr-btn" style="height:34px" data-act="m-close">關閉</button></div><div class="pr-sb">'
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
  prUpd(function(u){var p=u.pts[PR.pid]=u.pts[PR.pid]||{st:{},rt:[]};p.rt=(p.rt||[]).filter(function(r){return r.id!==m.id;});p.rt.push(rt);});
  PR.m=null;prToast('已設為常規');prKeep();prRender();
}

/* —— 夜班核對頁籤 —— */
function prTabCheck(u){
  var ix=prIdx(),pid=PR.pid,h='';
  h+='<div class="pr-sec">病人狀態<small>點選切換；氧氣、約束會參考交班單</small></div><div class="pr-chips">';
  PR_STATUSES.forEach(function(s){
    var on=prStOn(u,pid,s),exp=((u.pts[pid]||{}).st||{})[s]!==undefined;
    h+='<button class="pr-chip'+(on?' on':'')+'" data-act="st" data-s="'+prE(s)+'">'+prE(s)+(on&&!exp&&prStDerived(pid,s)?'<i>交班單</i>':'')+'</button>';
  });
  h+='</div>';
  var sm=prStmap(),sug=[],rtIds={};prRt(u,pid).forEach(function(r){rtIds[r.id]=1;});
  PR_STATUSES.forEach(function(s){if(prStOn(u,pid,s))(sm[s]||[]).forEach(function(id){if(ix.by[id]&&!rtIds[id]&&!sug.some(function(x){return x.id===id;}))sug.push({id:id,s:s});});});
  if(sug.length){
    h+='<div class="pr-sec">依狀態，通常會上處置<small>還沒列入這位病人的常規</small></div><div class="pr-grp">';
    sug.forEach(function(x){var it=ix.by[x.id];h+='<div class="pr-it"><div class="pr-nm">'+prE(it.name)+'<span class="pr-cd">'+prE(it.code)+'　'+prE(x.s)+'</span></div><button class="pr-btn p" style="height:34px;padding:0 12px" data-act="rt-add" data-id="'+prE(x.id)+'">＋列入常規</button></div>';});
    h+='<div style="padding:8px 12px"><button class="pr-btn" style="height:38px;width:100%" data-act="rt-addall">全部列入常規（上處置）</button></div></div>';
  }
  var sc=prSchedList(u,pid,PR.date),rec=prRecOf(u,pid,PR.date),done=sc.filter(function(r){var x=rec[r.id]||{};return x.a||x.m||x.q>0;}).length;
  h+='<div class="pr-sec">'+prE(prMDW(PR.date))+' 要核對的項目<small>'+(sc.length?('已核對 '+done+'/'+sc.length):'尚無常規')+'</small></div><div class="pr-grp">';
  if(!sc.length)h+='<div class="pr-hint" style="padding:12px">這位病人還沒有常規項目。在「計價」頁籤點項目右邊的 ⋯ ，或用上面的狀態帶入。</div>';
  sc.sort(function(a,b){return (ix.pos[a.id]||0)-(ix.pos[b.id]||0);}).forEach(function(r){
    var it=ix.by[r.id],x=rec[r.id]||{};
    if(!it){h+='<div class="pr-it"><div class="pr-nm" style="color:#dc2626">（項目已被刪除）</div><button class="pr-btn" data-act="rt-edit" data-id="'+prE(r.id)+'">移除</button></div>';return;}
    h+='<div class="pr-it" data-id="'+prE(r.id)+'"><div class="pr-nm">'+prE(it.name)+(it.stop?'<b class="pr-warn">已停用</b>':'')+'<span class="pr-cd">'+prE(it.code)+'　'+(r.k==='qty'?'每日 ×'+r.q:'上處置')+'　'+prE(prFreqText(r))+'</span></div>';
    if(r.k==='auto')h+='<button class="pr-vb'+(x.a?' ok':'')+'" data-act="chk-ok">✓ 有上</button><button class="pr-vb'+(x.m?' bad':'')+'" data-act="chk-no">✗ 沒上</button>';
    else if(x.q>0)h+='<button class="pr-qb" data-act="m">−</button><span class="pr-qn">'+x.q+'</span><button class="pr-qb" data-act="p">＋</button>';
    else h+='<button class="pr-vb" data-act="chk-q" data-q="'+r.q+'">確認 ×'+r.q+'</button>';
    h+='<button class="pr-more" data-act="rt-edit" data-id="'+prE(r.id)+'" aria-label="編輯常規">⋯</button></div>';
  });
  h+='</div>';
  var all=prRt(u,pid);
  if(all.length){
    h+='<div class="pr-sec">這位病人的所有常規<small>點 ⋯ 編輯或移除</small></div><div class="pr-grp">';
    all.slice().sort(function(a,b){return (ix.pos[a.id]||0)-(ix.pos[b.id]||0);}).forEach(function(r){var it=ix.by[r.id];h+='<div class="pr-it"><div class="pr-nm">'+prE(it?it.name:'（已刪除）')+'<span class="pr-cd">'+(r.k==='qty'?'每日 ×'+r.q:'上處置')+'　'+prE(prFreqText(r))+'　自 '+prMD(r.from||PR.date)+'</span></div><button class="pr-more" data-act="rt-edit" data-id="'+prE(r.id)+'">⋯</button></div>';});
    h+='<div style="padding:8px 12px"><button class="pr-link" style="margin:0;color:#dc2626" data-act="rt-clear">病人換人了？清除這床全部常規</button></div></div>';
  }
  return h;
}
function prAddRt(ids){
  prUpd(function(u){
    var p=u.pts[PR.pid]=u.pts[PR.pid]||{st:{},rt:[]};p.rt=p.rt||[];
    ids.forEach(function(id){if(!p.rt.some(function(r){return r.id===id;}))p.rt.push({id:id,k:'auto',from:PR.date});});
  });
}

/* —— 本日清單 —— */
function prSumData(u){
  var ix=prIdx(),pid=PR.pid,rec=prRecOf(u,pid,PR.date),ids=Object.keys(rec).filter(function(i){return ix.by[i];});
  ids.sort(function(a,b){return ix.pos[a]-ix.pos[b];});
  var sc=prSchedList(u,pid,PR.date).filter(function(r){var x=rec[r.id]||{};return ix.by[r.id]&&!(x.a||x.m||x.q>0);});
  sc.sort(function(a,b){return ix.pos[a.id]-ix.pos[b.id];});
  return {a:ids.filter(function(i){return rec[i].a;}),m:ids.filter(function(i){return rec[i].m;}),q:ids.filter(function(i){return rec[i].q>0&&!rec[i].a&&!rec[i].m;}),todo:sc,rec:rec};
}
function prSumLine(id,right){var it=prIdx().by[id];return '<div class="pr-sl"><div>'+prE(it.name)+'<i>'+prE(it.code)+'　第'+it.col+'欄・'+prE(it.gname)+'</i></div><div class="pr-sq">'+right+'</div></div>';}
function prTabSum(u){
  var D=prSumData(u),h='',any=D.a.length+D.m.length+D.q.length;
  if(D.todo.length){h+='<div class="pr-sec warn">還沒核對的常規（'+D.todo.length+'）</div><div class="pr-grp pr-padg">'+D.todo.map(function(r){return prSumLine(r.id,r.k==='qty'?'×'+r.q:'?');}).join('')+'</div>';}
  if(D.m.length)h+='<div class="pr-sec bad">沒上處置，請行政人員補上（'+D.m.length+'）</div><div class="pr-grp pr-padg">'+D.m.map(function(i){return prSumLine(i,'✗');}).join('')+'</div>';
  if(D.q.length)h+='<div class="pr-sec">需手動入帳：記數量（'+D.q.length+'）</div><div class="pr-grp pr-padg">'+D.q.map(function(i){return prSumLine(i,D.rec[i].q);}).join('')+'</div>';
  if(D.a.length)h+='<div class="pr-sec ok">已上處置，打 ✓（'+D.a.length+'）</div><div class="pr-grp pr-padg">'+D.a.map(function(i){return prSumLine(i,'✓');}).join('')+'</div>';
  if(!any&&!D.todo.length)h+='<div class="pr-empty">這一天還沒有計價項目。</div>';
  else h+='<div class="pr-hint" style="padding:8px 4px">排序依紙本位置（第幾欄・哪個分組），行政人員對帳時可照紙本找。</div><div style="padding:0 0 12px"><button class="pr-btn" style="width:100%" data-act="copy">複製成文字</button></div>';
  return h;
}
function prCopyText(){
  var u=prU(),D=prSumData(u),ix=prIdx().by,e=hoEntry(PR.pid),L=['床 '+(e?hoLabelOf(e):PR.pid)+'　'+prMDW(PR.date)];
  var add=function(t,ids,f){if(ids.length){L.push('【'+t+'】');ids.forEach(function(i){L.push(ix[i].code+' '+ix[i].name+f(i));});}};
  add('沒上處置，請補上',D.m,function(){return '';});add('數量',D.q,function(i){return ' ×'+D.rec[i].q;});add('已上處置 ✓',D.a,function(){return '';});
  return L.join('\n');
}

/* ───────── 我的組合（個人）管理頁 ───────── */
function prRCombos(){
  prHead('我的常用組合','只有你看得到','back');
  prBody('<div id="prComboBox"></div>');
  prComboEditor(document.getElementById('prComboBox'),{
    get:function(){return prU().combos;},
    set:function(a){prUpd(function(u){u.combos=a;});},
    pub:prPubCombos(),
    note:'公版組合由系統管理維護，這裡是你自己的。'
  });
}

/* ───────── 列印 ───────── */
function prDefaultGroup(){var d=prDow(PR.date);return (d>=1&&d<=4)?'wk1':'wk2';}
function prRPrintOpt(){
  prHead('列印計價單','','back-pt');
  if(!PR.pr.grp)PR.pr.grp=prDefaultGroup();
  var h='<div class="pr-hint">紙本每張記 2 天：左格第 1 天、右格第 2 天。「上處置」常規會預先印 ✓，每日數量的常規印數量。</div>'
    +'<div class="pr-lb">哪一週的哪一組</div>'+prDateBar()
    +'<div class="pr-seg"><button data-act="pg" data-v="wk1" class="'+(PR.pr.grp==='wk1'?'on':'')+'">週一～週四（2 張）</button><button data-act="pg" data-v="wk2" class="'+(PR.pr.grp==='wk2'?'on':'')+'">週五～週日（2 張）</button></div>'
    +'<div class="pr-lb">病人</div><div class="pr-seg"><button data-act="ps" data-v="one" class="'+(PR.pr.scope==='one'?'on':'')+'"'+(PR.pid?'':' disabled')+'>只印這床'+(PR.pid?'（'+prE(PR.pid)+'）':'')+'</button><button data-act="ps" data-v="all" class="'+(PR.pr.scope==='all'?'on':'')+'">我的全部病人</button></div>'
    +'<div style="margin-top:18px"><button class="pr-btn p" style="width:100%;height:52px" data-act="pgo">產生預覽</button></div>';
  prBody(h);
}
function prWeekStart(date,grp){ // 回傳該組的第一天
  var dow=prDow(date),mon=prAdd(date,-((dow+6)%7));  // 該週一
  return grp==='wk1'?mon:prAdd(mon,4);
}
function prSheetHtml(u,pid,d1,d2){
  var f=prForm(),ix=prIdx(),e=hoEntry(pid),sc1={},sc2={};
  prSchedList(u,pid,d1).forEach(function(r){sc1[r.id]=r;});if(d2)prSchedList(u,pid,d2).forEach(function(r){sc2[r.id]=r;});
  var cell=function(m,id){var r=m[id];return r?(r.k==='qty'?r.q:'✓'):'';};
  var h='<div class="pr-ps"><div class="pr-psh"><b>內科病房治療費用及衛材使用紀錄單</b><span>床號：<u>'+prE(e?hoLabelOf(e):pid)+'</u></span></div><div class="pr-pcols">';
  f.cols.forEach(function(c){
    h+='<table class="pr-pc"><colgroup><col class="q"><col class="q"><col class="c"><col></colgroup><tr class="hd"><th>'+prMD(d1)+'</th><th>'+(d2?prMD(d2):'')+'</th><th>代碼</th><th>項　目</th></tr>';
    c.groups.forEach(function(g){
      h+='<tr class="gn"><td colspan="4">'+prE(g.name)+'</td></tr>';
      g.items.forEach(function(it){
        h+='<tr'+(it.stop?' class="st"':'')+'><td>'+(it.stop?'':cell(sc1,it.id))+'</td><td>'+(it.stop||!d2?'':cell(sc2,it.id))+'</td><td>'+prE(it.code)+'</td><td>'+prE(it.name)+(it.stop?'（停用）':'')+'</td></tr>';
      });
    });
    h+='</table>';
  });
  h+='</div><div class="pr-psf"><span>日期：'+prMDW(d1)+(d2?'　'+prMDW(d2):'')+'</span><span>'+prE(f.version||PR_DEFAULT_FORM.version||'')+'</span></div></div>';
  return h;
}
function prPrintPreview(){
  var u=prU(),start=prWeekStart(PR.date,PR.pr.grp),pids=PR.pr.scope==='all'?hoSortedRoster().map(function(e){return e.pid;}):[PR.pid];
  pids=pids.filter(Boolean);if(!pids.length){prToast('沒有病人可以列印');return;}
  var pairs=PR.pr.grp==='wk1'?[[start,prAdd(start,1)],[prAdd(start,2),prAdd(start,3)]]:[[start,prAdd(start,1)],[prAdd(start,2),null]];
  var h='';pids.forEach(function(pid){pairs.forEach(function(p){h+=prSheetHtml(u,pid,p[0],p[1]);});});
  var old=document.getElementById('prPrintRoot');if(old)old.remove();
  var r=document.createElement('div');r.id='prPrintRoot';r.className='pr-printroot';
  r.innerHTML='<div class="pr-pbar"><button class="pr-btn" data-pact="close">關閉</button><span>共 '+(pids.length*2)+' 張</span><button class="pr-btn p" data-pact="print">列印</button></div><div class="pr-pwrap">'+h+'</div>';
  r.addEventListener('click',function(e){var b=e.target.closest('[data-pact]');if(!b)return;if(b.dataset.pact==='close')r.remove();else window.print();});
  document.body.appendChild(r);document.body.classList.add('pr-printing');
  var obs=new MutationObserver(function(){if(!document.getElementById('prPrintRoot')){document.body.classList.remove('pr-printing');obs.disconnect();}});obs.observe(document.body,{childList:true});
}

/* ───────── 事件 ───────── */
function prOnInput(e){
  var t=e.target;
  if(t.id==='prQ'){PR.q=t.value;PR._focusQ=t.selectionStart||t.value.length;prRender();return;}
  if(t.classList&&t.classList.contains('pr-sugq')&&PR.act&&PR.act.out){PR.act.out[+t.dataset.i].qty=Math.max(0,+t.value||0);}
}
function prOnChange(e){
  var t=e.target;
  if(t.id==='prDateIn'&&t.value){PR.date=t.value;prRender();}
}
function prOnClick(e){
  var a=e.target.closest('[data-act]');if(!a||!PR.root||!PR.root.contains(a))return;
  var ds=a.dataset,act=ds.act,row=a.closest('[data-id]');
  switch(act){
    case 'close':prClose();break;
    case 'back':PR.screen='pt';PR.pid=null;PR.act=null;PR.q='';prRender();break;
    case 'back-pt':PR.screen=PR.pid?'p':'pt';prRender();break;
    case 'user':hoSetUser(ds.n);PR.screen='pt';prPrune();prRender();break;
    case 'switch-user':PR.screen='user';prRender();break;
    case 'dprev':PR.date=prAdd(PR.date,-1);prRender();break;
    case 'dnext':PR.date=prAdd(PR.date,1);prRender();break;
    case 'dpick':{var di=document.getElementById('prDateIn');if(di){try{di.showPicker();}catch(_){di.focus();di.click();}}break;}
    case 'pt':PR.pid=ds.pid;PR.screen='p';PR.tab='bill';PR.act=null;PR.q='';prRender();break;
    case 'tab':PR.tab=ds.t;PR.act=null;prRender();break;
    case 'gtoggle':{var g=ds.g;PR.open[g]=(g==='fav')?(PR.open.fav===false):!PR.open[g];prKeep();prRender();break;}
    case 'p':case 'm':case 'auto':case 'pin':case 'rt':
      if(row)prRowClick(act==='rt'?'rt':act,row.dataset.id);break;
    case 'combo':{var c=prFindCombo(ds.id);if(c){PR.act={c:c,a:{},s:0,out:null};prRender();}break;}
    case 'mycombos':PR.screen='combos';prRender();break;
    case 'wz-opt':{
      var A=PR.act,qs=prVisQs(A.c,A.a),q=qs[A.s];
      if(q.type==='multi'){var arr=A.a[q.id]=A.a[q.id]||[],i=arr.indexOf(ds.v);if(i>=0)arr.splice(i,1);else arr.push(ds.v);a.classList.toggle('on');}
      else{A.a[q.id]=ds.v;A.s++;A.out=null;prRender();}
      break;}
    case 'wz-next':{var A2=PR.act,q2=prVisQs(A2.c,A2.a)[A2.s],w=document.getElementById('prWn');if(w)A2.a[q2.id]=w.value;A2.s++;A2.out=null;prRender();break;}
    case 'wz-back':{if(PR.act.out){PR.act.out=null;PR.act.s=Math.max(0,prVisQs(PR.act.c,PR.act.a).length-1);if(!PR.act.c.qs.length)PR.act=null;}else if(PR.act.s>0)PR.act.s--;else PR.act=null;prRender();break;}
    case 'sug-auto':{var o=PR.act.out[+ds.i];o.auto=!o.auto;a.classList.toggle('on',o.auto);break;}
    case 'wz-ok':prWzOk();break;
    case 'st':{prUpd(function(u){var p=u.pts[PR.pid]=u.pts[PR.pid]||{st:{},rt:[]};p.st=p.st||{};p.st[ds.s]=!prStOn(u,PR.pid,ds.s);});prKeep();prRender();break;}
    case 'rt-add':prAddRt([ds.id]);prToast('已列入常規');prKeep();prRender();break;
    case 'rt-addall':{var u2=prU(),sm=prStmap(),ids=[];PR_STATUSES.forEach(function(s){if(prStOn(u2,PR.pid,s))(sm[s]||[]).forEach(function(i){if(prIdx().by[i]&&ids.indexOf(i)<0)ids.push(i);});});prAddRt(ids);prToast('已列入 '+ids.length+' 項');prKeep();prRender();break;}
    case 'rt-edit':prOpenRt(ds.id);break;
    case 'rt-clear':if(confirm('清除這床全部常規？（不會動已記的計價紀錄）')){prUpd(function(u){if(u.pts[PR.pid])u.pts[PR.pid].rt=[];});prKeep();prRender();}break;
    case 'chk-ok':{var id1=row.dataset.id,r1=prRecOf(prU(),PR.pid,PR.date)[id1]||{};prRecSet(PR.pid,PR.date,id1,r1.a?null:{a:true});prKeep();prRender();break;}
    case 'chk-no':{var id2=row.dataset.id,r2=prRecOf(prU(),PR.pid,PR.date)[id2]||{};prRecSet(PR.pid,PR.date,id2,r2.m?null:{m:true});prKeep();prRender();break;}
    case 'chk-q':prRecSet(PR.pid,PR.date,row.dataset.id,{q:+ds.q||1});prKeep();prRender();break;
    case 'copy':prCopyTextTo(prCopyText());break;
    case 'm-close':PR.m=null;prRenderModal();break;
    case 'm-k':prMRead();PR.m.k=ds.v;prRenderModal();break;
    case 'm-f':prMRead();PR.m.freq=ds.v;prRenderModal();break;
    case 'm-dow':{prMRead();var d=+ds.d,i3=PR.m.dows.indexOf(d);if(i3>=0)PR.m.dows.splice(i3,1);else PR.m.dows.push(d);prRenderModal();break;}
    case 'm-save':prMSave();break;
    case 'm-del':{var mid=PR.m.id;prUpd(function(u){var p=u.pts[PR.pid];if(p)p.rt=(p.rt||[]).filter(function(r){return r.id!==mid;});});PR.m=null;prKeep();prRender();break;}
    case 'print':PR.screen='print';PR.pr.grp='';PR.pr.scope=PR.pid?'one':'all';prRender();break;
    case 'pg':PR.pr.grp=ds.v;prKeep();prRender();break;
    case 'ps':PR.pr.scope=ds.v;prKeep();prRender();break;
    case 'pgo':prPrintPreview();break;
  }
}
function prCopyTextTo(text){
  var done=function(){prToast('已複製');};
  var fb=function(){var ta=document.createElement('textarea');ta.value=text;ta.style.cssText='position:fixed;left:-999px;top:0;opacity:0';document.body.appendChild(ta);ta.focus();ta.select();var ok=false;try{ok=document.execCommand('copy');}catch(e){}ta.remove();ok?done():prToast('無法自動複製');};
  if(navigator.clipboard&&window.isSecureContext)navigator.clipboard.writeText(text).then(done,fb);else fb();
}
