/* modules/clinical-pricing.js — 臨床區 3. 計價單
   核心觀念：
   ‧ 項目有固定編號（id）；表單版面（欄／分組／順序／代碼／名稱／停用）是「資料」，在系統管理改，院方改版時整份跟著變。
   ‧ 每位病人（以床號）有「常規」：每日要打 ✓ 的「上處置」，或短期每日記數量的項目，可設開始日、截止日、頻率。
   ‧ 計價紀錄依日期記：{q 數量, a 已上處置✓, m 應上處置但沒上（請行政補）}。
   ‧ 「我常用」＝連鎖組合（問幾個問題→依規則帶出一整組項目）＋釘選的單項。公版在系統管理維護；個人可以再加自己的。
   ‧ 列印：依紙本版面，每張 2 天（左格第 1 天、右格第 2 天），週一～四 2 張、週五～日 2 張（週日只用左格）。
   資料：公版 ward_pr_form／ward_pr_combos／ward_pr_common（雲端）；個人 ward_pr_u_<名字>＝{pins,combos,sel,snap,pts:{病人鍵:{rt}},rec:{日期:{病人鍵:{項目id:{q,a,m}}}}}（雲端）。病人鍵＝病歷號（沒有病歷號用 b:床號）
   依賴：clinical.js、clinical-handover.js（使用者、負責名單、氧氣／約束狀態）、clinical-pricing-data.js */

var PR_FORM_KEY='ward_pr_form',PR_COMBO_KEY='ward_pr_combos',PR_COMMON_KEY='ward_pr_common',PR_U_PREFIX='ward_pr_u_',PR_LINK_KEY='ward_pr_links',PR_FOLDER_KEY='ward_pr_folders',PR_SET_KEY='ward_pr_set';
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
    g.items.forEach(function(it){var w={id:it.id,code:it.code,name:it.name,stop:!!it.stop,cq:!!it.cq,gname:g.name,gid:g.id,col:ci+1};pos[it.id]=items.length;items.push(w);by[it.id]=w;});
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
function prDefaultCommon(){var sm=prDefaultStmap();return PR_STATUSES.map(function(s,i){return {id:'cm'+(i+1),name:s,items:sm[s]||[]};});}
function prCommon(){try{var x=ls(PR_COMMON_KEY);if(x){var a=JSON.parse(x);if(Array.isArray(a))return a;}}catch(e){}return prDefaultCommon();}
function prDefaultLinks(){
  var a=prClone(PR_DEFAULT_LINKS);
  a.forEach(function(l){l.trig=(l.trig||[]).map(prResolve).filter(Boolean);(l.rules||[]).forEach(function(r){r.item=prResolve(r.item);});});
  return a;
}
/* 我常用的資料夾（像 iPhone 資料夾）：公版 ward_pr_folders＝[{id,name}]（系統管理維護）；個人 u.folders。組合用 gid 指到資料夾。 */
function prPubFolders(){try{var x=ls(PR_FOLDER_KEY);if(x){var a=JSON.parse(x);if(Array.isArray(a))return a;}}catch(e){}return [];}
function prAllFolders(u){return prPubFolders().map(function(f){return {id:f.id,name:f.name,pub:1};}).concat((u.folders||[]).map(function(f){return {id:f.id,name:f.name};}));}
function prComboTiles(u){   // 我常用要顯示的格子：資料夾放在它第一個組合的位置，沒放資料夾的組合照原順序
  var combos=prPubCombos().concat((u.combos||[]).map(function(c){c._mine=1;return c;})),fm={},out=[],seen={};
  prAllFolders(u).forEach(function(f){fm[f.id]=f;});
  combos.forEach(function(c){
    var f=c.gid&&fm[c.gid];
    if(!f){out.push({t:'c',c:c});return;}
    if(seen[f.id])return;seen[f.id]=1;
    out.push({t:'f',f:f,cs:combos.filter(function(x){return x.gid===f.id;})});
  });
  return out;
}
function prComboBtn(c){return '<button class="pr-cb'+(c._mine?' mine':'')+'" data-act="combo" data-id="'+prE(c.id)+'"><span>'+prE(c.icon||'🧾')+'</span>'+prE(c.name)+'</button>';}
function prFolderBtn(o){
  var n=o.cs.length,cols=n>4?3:2;
  return '<button class="pr-cb pr-fd" data-act="fd-open" data-id="'+prE(o.f.id)+'" aria-label="群組 '+prE(o.f.name)+'"><div class="pr-fdi c'+cols+'">'+o.cs.slice(0,9).map(function(c){return '<i>'+prE(c.icon||'🧾')+'</i>';}).join('')+'</div>'+prE(o.f.name||'群組')+'</button>';
}
function prFolderOverlay(u){   // 點開資料夾：浮出面板（背景模糊變暗），點面板外面關閉
  var o=prComboTiles(u).filter(function(x){return x.t==='f'&&x.f.id===PR.fd;})[0];
  if(!o){PR.fd=null;return '';}
  return '<div class="pr-fdov" data-act="fd-close"><div class="pr-fdt" data-act="noop">'+prE(o.f.name||'群組')+'</div><div class="pr-fdp" data-act="noop"><div class="pr-fdg">'+o.cs.map(prComboBtn).join('')+'</div></div><div class="pr-fdh">點外面回到我常用</div></div>';
}
/* ───────── 一整串設定（公版，ward_pr_set）：以「快捷鍵」為底 ─────────
   原本分開的「公版組合（ward_pr_combos）」「連動規則（ward_pr_links）」「常用內含（ward_pr_common）」合成一份清單。每一項（快捷鍵）：
   id／name／icon／gid（群組，指到 ward_pr_folders）／qk（顯示在計價頁「我常用」當按鈕）／chip（病人頁「常用」那排出現按鈕，點一下把固定計價列入常規）
   ／tr＋trig（觸發項目：計價頁記到其中任何一個就自動啟動）／fixed 固定計價＝[{item,qty,ask?}]：不用詢問、直接計價
   ／qs＋rules 條件計價＝問題＋依答案帶出的其他耗材／confirm（觸發時固定計價先讓人確認）。
   rule.ask＝1：要另外詢問數量（1～10，可略過；略過就用 rule.qty 當預設數量）。
   還沒存過「一整串設定」時，用舊資料現場合併（舊組合 qk:1、舊連動規則／常用內含 qk:0），第一次在系統管理存檔才寫進 ward_pr_set。 */
function prSetNorm(l){
  l.trig=l.trig||[];l.qs=l.qs||[];l.rules=l.rules||[];
  if(!l.fixed){if(l.t==='c'||l.qs.length)l.fixed=[];else{l.fixed=l.rules;l.rules=[];}}
  delete l.t;
  if(l.trig.length)l.tr=1;
  l.qk=(l.qk===0||l.qk===false)?0:1;
  return l;
}
function prLinksRaw(){var a=null;try{var x=ls(PR_LINK_KEY);if(x){var p=JSON.parse(x);if(Array.isArray(p))a=p;}}catch(e){}return a||prDefaultLinks();}
function prLegacyAsLinks(){return prCommon().map(function(c){return {id:c.id,name:c.name,chip:1,trig:[],qs:[],rules:[],fixed:(c.items||[]).map(function(i){return {item:i,qty:'auto'};})};});}
function prSetLegacy(){
  var out=[],ids={},cb=null;
  try{var x=ls(PR_COMBO_KEY);if(x){var p=JSON.parse(x);if(Array.isArray(p))cb=p;}}catch(e){}
  (cb||prDefaultCombos()).forEach(function(c){var e=prSetNorm(prClone(c));e.qk=1;ids[e.id]=1;out.push(e);});
  prLegacyAsLinks().concat(prLinksRaw()).forEach(function(l){
    var e=prSetNorm(prClone(l));e.qk=0;
    while(ids[e.id])e.id+='x';
    ids[e.id]=1;out.push(e);
  });
  return out;
}
function prSetAll(){
  try{var x=ls(PR_SET_KEY);if(x){var a=JSON.parse(x);if(Array.isArray(a))return a.map(prSetNorm);}}catch(e){}
  return prSetLegacy();
}
function prSetSave(a){lsSet(PR_SET_KEY,JSON.stringify(a));}
function prSetReset(){[PR_SET_KEY,PR_COMBO_KEY,PR_LINK_KEY,PR_COMMON_KEY].forEach(lsRemove);}
function prAsCombo(e){return {id:e.id,name:e.name,icon:e.icon,gid:e.gid,qs:e.qs||[],rules:prClone(e.fixed||[]).concat(prClone(e.rules||[]))};}   // 計價頁「我常用」的按鈕：固定計價＋條件計價一起走問答
function prPubCombos(){return prSetAll().filter(function(e){return e.qk;}).map(prAsCombo);}
function prPubLinks(){return prSetAll().filter(function(e){return (e.trig||[]).length;});}   // 有觸發項目的（記到觸發項目自動啟動）
function prChips(){return prSetAll().filter(function(l){return l.chip&&(l.fixed||[]).length;});}   // 病人頁「常用」那排的按鈕（要有固定計價的項目才會出現）
function prChipItems(c){   // 這顆常用按鈕要列入常規的項目：[{id,qty}]（同一項只算一次，已刪除的項目、還沒填數量的略過）
  var ix=prIdx().by,seen={},out=[];
  (c.fixed||[]).forEach(function(r){if(!r.item||!ix[r.item]||seen[r.item]||r.qty===0)return;seen[r.item]=1;out.push({id:r.item,qty:(typeof r.qty==='string'&&r.qty!=='auto')?'auto':r.qty});});
  return out;
}
/* 「詢問數量」：規則勾了 ask → 在問題最後面多問一題「○○ 要幾個？」（1～10，可略過；略過＝用規則裡的數字當預設）。
   執行時才展開成虛擬問題（type:'qty'），規則數量改成「＝那題的答案」並帶預設值 dflt。 */
function prAskify(c){
  var qs=(c.qs||[]).slice(),rules=[],n=0,ix=prIdx().by,any=false;
  (c.rules||[]).forEach(function(r){
    if(!r.ask||!r.item||(typeof r.qty==='string'&&r.qty!=='auto')){rules.push(r);return;}
    var id='_ask'+(n++),r2=prClone(r);any=true;
    qs.push({id:id,type:'qty',label:((ix[r.item]||{}).name||'項目')+' 要幾個？',dflt:r.qty==='auto'?'auto':(+r.qty||1),show:r['if']});
    r2.qty='@'+id;r2.dflt=(r.qty==='auto')?'auto':(+r.qty||1);rules.push(r2);
  });
  if(!any)return c;
  var o={};Object.keys(c).forEach(function(k){o[k]=c[k];});o.qs=qs;o.rules=rules;return o;
}

/* ───────── 使用者資料 ───────── */
function prUKey(n){return PR_U_PREFIX+encodeURIComponent(n).replace(/\./g,'%2E');}
function prU(){
  var n=hoUserName(),u=n?(hoGet(prUKey(n),null)||{}):{};
  u.pins=u.pins||[];u.combos=u.combos||[];u.pts=u.pts||{};u.rec=u.rec||{};u.lk=u.lk||{};u.ord=u.ord||{};u.sel=u.sel||[];u.snap=u.snap||null;return u;
}
/* 計價視窗的暫存狀態：準計價名單（PR.stage＝{項目id:{a,q}}，key 順序＝名單順序）、連動記錄（PR.stLk）、沒勾選的（PR.stOff）、「常規?」開關、「已記」要看／轉到哪一天（PR.pd，空＝目前這天） */
function prStReset(){PR.stage={};PR.stLk={};PR.stOff={};PR.rtOn=false;PR.pd=null;}
function prPd(){return PR.pd||PR.date;}
function prUpd(fn){var n=hoUserName();if(!n)return;var u=prU();fn(u);hoSet(prUKey(n),u);}
function prPrune(){ // 紀錄只留 120 天
  var cut=prAdd(prToday(),-120),u=prU(),del=Object.keys(u.rec).filter(function(d){return d<cut;}),dlk=Object.keys(u.lk).filter(function(d){return d<cut;}),dod=Object.keys(u.ord).filter(function(d){return d<cut;});
  if(del.length||dlk.length||dod.length)prUpd(function(x){del.forEach(function(d){delete x.rec[d];});dlk.forEach(function(d){delete x.lk[d];});dod.forEach(function(d){delete (x.ord||{})[d];});});
}
/* 每天的顯示順序：在「今天已記」拖曳過的順序（u.ord[日期][病人]＝[項目id…]）；沒排過的照紙本位置排在後面。核對清單也用這個順序 */
function prOrdSort(ids,u,pid,date){
  var ix=prIdx(),o=(((u.ord||{})[date]||{})[pid])||[],m={};o.forEach(function(id,i){m[id]=i;});
  return ids.slice().sort(function(a,b){var ma=m[a]!==undefined,mb=m[b]!==undefined;if(ma&&mb)return m[a]-m[b];if(ma)return -1;if(mb)return 1;return (ix.pos[a]||0)-(ix.pos[b]||0);});
}
function prOrdSave(pid,date,ids){prUpd(function(u){u.ord=u.ord||{};var d=u.ord[date]=u.ord[date]||{};if(ids&&ids.length)d[pid]=ids.slice();else delete d[pid];if(!Object.keys(d).length)delete u.ord[date];});}
function prRt(u,pid){return ((u.pts[pid]||{}).rt)||[];}
function prRecOf(u,pid,date){return ((u.rec[date]||{})[pid])||{};}
function prCnt(x){return x?(x.q>0?x.q:(x.a?1:0)):0;}
function prTot(x){if(!x)return 0;var v=prVOf(x);return v.c+v.n;}   // 這筆紀錄總共幾次（✓ 的次數＋數量）：連動項目看這個，所以 ✓2＋數量3 算 5 次   // 這筆紀錄算幾次（數量優先，其次上處置＝1）
/* 「打勾＋數字」項目（item.cq，系統管理 → 表單版面勾選「勾＋數字」）：紀錄同時有 a（✓）和 q（數字），列印成 ✓2。
   其他項目維持原本：打勾（a）或數量（q）二選一。下面這些小函式讓所有寫入的地方（＋／−／✓、組合、連動規則、常規）一致處理。 */
function prCq(id){var it=prIdx().by[id];return !!(it&&it.cq);}
function prCkOnly(id,r){return !!(r&&r.a)&&!prCq(id);}   // 單純打勾的項目：已經打勾就不能再加數量
function prBase(id,r){r=r||{};return prCq(id)?prCnt(r):(r.q||0);}   // 目前記了幾個（打勾＋數字的項目，只有 ✓ 算 1）
function prValCk(id,n,r){   // 「打勾」要寫的紀錄：一般項目＝✓；打勾＋數字的項目＝✓ 加數字（已經有數字就保留）
  if(!prCq(id))return {a:true};
  return {a:true,q:(r&&r.a&&r.q>0)?r.q:Math.max(1,Math.round(+n)||1)};
}
function prValQty(id,q,m,r){   // 「數量 q」要寫的紀錄（m＝沒上改記數量，維持原樣；r＝目前這筆紀錄，有給就跟著它的型態：已打勾＝✓＋數字、純數量＝數量，空的才看項目預設）
  var ck=(r&&r.a)?true:((r&&r.q>0)?false:prCq(id));
  var v=(ck&&!m)?{a:true,q:q}:{q:q};if(m)v.m=true;
  if(ck&&!m&&r&&r.n>0)v.n=r.n;   // ✓＋數量的紀錄：改 ✓ 的次數時，另一個成分（數量）留著
  return v;
}
/* 「✓」「數量」「常規」是三個各自獨立的要件：✓＝上處置、數量＝數字、常規＝頻率。任何項目都可以 ✓＋數字（✓2）、純數量（×2）、只有 ✓；
   ✓＋數字 1 在計價單上只印 ✓。prSpecVal 把「✓ 開不開、數字」轉成紀錄值。 */
function prSpecVal(a,q,id){q=Math.max(1,Math.round(+q)||1);if(a)return (q>1||(id&&prCq(id)))?{a:true,q:q}:{a:true};return {q:q};}
/* 值的「相遇」規則：一筆值有兩個各自獨立的成分——✓（上處置的次數 c）和 數量 n。
   ✓2 ＋ ✓2 ＝ ✓4；數量 ＋ 數量 ＝ 數量（相加）；✓2 ＋ 數量3 ＝ ✓2＋數量3（反過來也一樣，兩個成分並存）。
   紀錄寫法：{a:true,q:c}＝✓c（c=1 可省略 q）、{q:n}＝數量、{a:true,q:c,n:n}＝✓c＋數量 n、{m:true,q:n}＝沒上、改記數量 n。 */
function prVOf(x){   // 紀錄 → {c:✓ 次數, n:數量}
  if(!x)return {c:0,n:0};
  if(x.m)return {c:0,n:x.q>0?x.q:0};
  if(x.a)return {c:x.q>0?x.q:1,n:x.n>0?x.n:0};
  return {c:0,n:x.q>0?x.q:0};
}
function prVAdd(a,b){return {c:a.c+b.c,n:a.n+b.n};}
function prVRec(v,id){   // {c,n} → 紀錄（空的回傳 null）
  if(v.c>0&&v.n>0)return {a:true,q:v.c,n:v.n};
  if(v.c>0)return prSpecVal(true,v.c,id);
  if(v.n>0)return {q:v.n};
  return null;
}
function prRtBase(r){return r?(r.k==='qty'?{c:0,n:Math.max(1,+r.q||1)}:{c:Math.max(1,+r.q||1),n:0}):{c:0,n:0};}   // 常規每次的值 → {c,n}
function prDayVal(r,x){   /* 計價單上這一天這一項印什麼：這天有紀錄＝紀錄就是「這天的總數」（從名單／精靈／連動加東西時，prSeedRec 已經把常規的值先算進去，所以 ✓2＋✓2＝✓4）；
   沒有紀錄＝照常規。沒上（m）＝取消 ✓，只剩改記的數量（沒填＝這天什麼都不印）。 */
  if(!x)return prRtBase(r);
  if(x.m)return {c:0,n:x.q>0?x.q:0};
  return prVOf(x);
}
function prSeedRec(pid,date,id){   /* 這天這項有常規、而且還沒有紀錄：常規的值就是這天的底，換成紀錄的寫法（之後再加東西，才會變成「常規＋新增」）。沒常規回傳 null */
  var rt=prSchedList(prU(),pid,date).filter(function(r){return r.id===id;})[0];
  return rt?prVRec(prRtBase(rt),id):null;
}
function prHasRtOn(pid,date,id){return prSchedList(prU(),pid,date).some(function(r){return r.id===id;});}
function prCellStr(v){   // {c,n} → 計價單格子裡的字串：✓／✓2／正字或數字／✓2+正字
  var ck=v.c>0?'✓'+(v.c>1?v.c:''):'',qn=v.n>0?prTally(v.n):'';
  return ck&&qn?ck+'+'+qn:(ck||qn);
}
function prApplyRv(id,ex,v){   // 把暫存值 v（{a?,q?,n?}）加進某天已有的紀錄 ex，算出新的紀錄（照「相遇」規則相加）；v 是空的回傳 null
  if(!(v&&(v.a||v.q>0)))return null;
  var vv=prVOf(v),base=prVOf(ex||null);
  if(vv.c<=0&&vv.n<=0)return null;
  return prVRec(prVAdd(base,vv),id);
}
function prMarkTxt(id,x){   // 畫面上這筆記錄顯示什麼：✓／✓2／✗×2／數量
  if(!x)return '0';
  if(x.m)return '✗'+(x.q>0?'×'+x.q:'');
  if(x.a){var n=prCnt(x);return (n>1?'✓'+n:'✓')+(x.n>0?'＋×'+x.n:'');}   // ✓1 只印 ✓；✓＋數量：✓2＋×3
  return String(x.q||0);
}
function prRecSet(pid,date,id,val){
  var pv=prRecOf(prU(),pid,date)[id],prev=pv?{q:pv.q,a:pv.a,m:pv.m}:null;
  prUpd(function(u){
    var d=u.rec[date]=u.rec[date]||{},p=d[pid]=d[pid]||{};
    if(val&&(val.q>0||val.a||val.m))p[id]=val;else delete p[id];
    if(!Object.keys(p).length)delete d[pid];
    if(!Object.keys(d).length)delete u.rec[date];
  });
  var nxt=(val&&(val.q>0||val.a||val.m))?val:null;
  if(!PR._lkBusy)prLkAfter(pid,date,id,prev,nxt);   // 連動規則：觸發項目變動時同步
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
    var rq=r.qty;
    if(typeof rq==='string'&&rq.charAt(0)==='@'){var raw=a[rq.slice(1)];if((raw===undefined||raw===null||raw==='')&&r.dflt!==undefined)rq=r.dflt;else rq=+raw||0;}   // 「詢問數量」略過 → 用預設數量
    var au=rq==='auto'&&!prCq(r.item),q=(rq==='auto')?1:(+rq||0);   // qty:'auto' ＝ 上常規（打勾，不填數量）
    if(q<=0)return;
    var fo=(r.qty==='@qty');   // 數量＝觸發項目的數量：之後觸發項目增減時，這項跟著增減
    if(seen[r.item]){if(au)seen[r.item].auto=true;else seen[r.item].qty+=q;if(fo)seen[r.item].f=true;return;}
    var o={id:r.item,qty:q,auto:au,gone:!ix[r.item],f:fo};seen[r.item]=o;out.push(o);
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
    Object.keys(u.lk||{}).forEach(function(dt){d.gone.forEach(function(x){if(u.lk[dt])delete u.lk[dt][x.k];});if(u.lk[dt]&&!Object.keys(u.lk[dt]).length)delete u.lk[dt];});
    Object.keys(u.ord||{}).forEach(function(dt){d.gone.forEach(function(x){if(u.ord[dt])delete u.ord[dt][x.k];});if(u.ord[dt]&&!Object.keys(u.ord[dt]).length)delete u.ord[dt];});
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
var PR={root:null,screen:'list',pid:null,date:prToday(),open:{},q:'',act:null,m:null,pop:false,stage:{},stLk:{},stOff:{},pd:null,rtOn:false,sel:null,toastTimer:null,pr:{grp:'',sel:null},shut:{}};

CLINICAL_VIEWS.billing=function(box){box.innerHTML='';prOpen();};
function prOpen(){
  var old=document.getElementById('prRoot');if(old)old.remove();
  var r=document.createElement('div');r.id='prRoot';r.className='pr-root';
  r.innerHTML='<div id="prHeader" class="pr-header"></div><div class="pr-main"><div id="prBody" class="pr-body"></div><div id="prPv" class="pr-pv"></div></div><div id="prFoot" class="pr-foot"></div><div id="prFab"></div><div id="prPop"></div><div id="prModal"></div><div id="prLink"></div><div id="prDpBox"></div><div id="prLkToast" class="pr-lkt"></div><div id="prToast" class="pr-toast"></div>';
  document.body.appendChild(r);PR.root=r;
  r.addEventListener('click',prOnClick);
  r.addEventListener('input',prOnInput);
  r.addEventListener('compositionend',function(e){if(e.target.id==='prQ'){PR.q=e.target.value;prPopRes();}});
  r.addEventListener('change',prOnChange);
  if(PR._esc)document.removeEventListener('keydown',PR._esc);
  PR._esc=function(e){   // Esc：由最上層的視窗開始，一層一層關
    if(e.key!=='Escape'||!PR.root)return;
    if(document.getElementById('prPickRoot')||document.getElementById('prPrintRoot'))return;
    if(PR.cl){PR.cl=null;prDpDraw();}else if(PR.lk)prLkSkip();else if(PR.pop&&PR.fd&&!PR.act&&!PR.m&&!PR.nq){PR.fd=null;prPopFull();}else if(PR.nq){PR.nq=null;prNqShow();}else if(PR.m){PR.m=null;prRenderModal();}else if(PR.pop){var ns2=prStageList().length;if(ns2&&!confirm('準計價名單裡還有 '+ns2+' 項還沒轉到「已記」，要放棄嗎？'))return;PR.pop=false;PR.act=null;prStReset();prKeep();prRender();}
  };
  document.addEventListener('keydown',PR._esc);
  if(PR._rz)window.removeEventListener('resize',PR._rz);PR._rz=function(){if(PR.root)prPvScale();};window.addEventListener('resize',PR._rz);
  PR.screen=hoUserName()?'list':'user';PR.pid=null;PR.date=prToday();PR.act=null;PR.m=null;PR.pop=false;prStReset();PR.q='';PR.sel=null;
  if(hoUserName()){prPrune();if(!prU().snap)prUpdateList(true);}
  prRender();
}
function prClose(){
  if(PR._esc){document.removeEventListener('keydown',PR._esc);PR._esc=null;}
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
  PR.root.classList.toggle('split',s==='p');   // 病人頁：左 3 右 7（右邊是計價單預覽）；其他畫面維持單欄
  if(s!=='p'){var pv0=document.getElementById('prPv');if(pv0)pv0.innerHTML='';}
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
/* ───────── 置中小月曆（取代瀏覽器內建日期選單，內建的會跳在畫面角落） ─────────
   PR.cl＝{y,m,tag,sel,clear}：tag 'bar'＝上方日期列、'from'／'until'＝常規的開始日／截止日 */
function prDpOpen(tag,date,clear){
  var d=prParse(date||PR.date);
  PR.cl={y:d.getFullYear(),m:d.getMonth(),tag:tag,sel:date||'',clear:!!clear};prDpDraw();
}
function prDpDraw(){
  var box=document.getElementById('prDpBox');if(!box)return;
  var C=PR.cl;if(!C){box.innerHTML='';box.style.display='none';return;}
  box.style.display='flex';box.setAttribute('data-act','dc-close');
  var first=new Date(C.y,C.m,1),today=prToday(),mark={};
  if(C.tag==='bar'&&PR.pid){var rec=prU().rec;Object.keys(rec).forEach(function(dt){if(rec[dt]&&rec[dt][PR.pid])mark[dt]=1;});}
  var h='<div class="pr-dpcard" data-act="noop"><div class="pr-dph"><button data-act="dc-yprev" aria-label="上一年">«</button><button data-act="dc-prev" aria-label="上個月">‹</button><b>'+C.y+' 年 '+(C.m+1)+' 月</b><button data-act="dc-next" aria-label="下個月">›</button><button data-act="dc-ynext" aria-label="下一年">»</button></div>'
    +'<div class="pr-dpg pr-dpw">'+['日','一','二','三','四','五','六'].map(function(x){return '<span>'+x+'</span>';}).join('')+'</div><div class="pr-dpg">';
  for(var i=0;i<42;i++){
    var dt=prDs(new Date(C.y,C.m,1-first.getDay()+i)),inM=prParse(dt).getMonth()===C.m;
    h+='<button class="pr-dpd'+(inM?'':' out')+(dt===today?' today':'')+(dt===C.sel?' sel':'')+'" data-act="dc-day" data-d="'+dt+'">'+prParse(dt).getDate()+(mark[dt]?'<i></i>':'')+'</button>';
  }
  h+='</div><div class="pr-dpf"><button class="pr-btn" data-act="dc-today">今天</button>'+(C.clear?'<button class="pr-btn" data-act="dc-clear">清除</button>':'')+'<button class="pr-btn" data-act="dc-close">關閉</button></div>'
    +(C.tag==='bar'?'<div class="pr-dphint"><i></i> 有計價紀錄的日子</div>':'')+'</div>';
  box.innerHTML=h;
}
function prDpPick(d){
  var C=PR.cl;if(!C)return;PR.cl=null;prDpDraw();
  if(C.tag==='bar'){PR.date=d;prKeep();prRender();}
  else if(C.tag==='wz'){if(PR.act&&PR.act.out)prWzOk(d||PR.date);}
  else if(C.tag==='pd'){PR.pd=(d&&d!==PR.date)?d:null;prPopCart();}   // 「已記」換一天看（轉移、精靈「加入本日」也跟著這一天）   // 精靈「加入特定日」：選完日期就直接按那天記帳
  else if(PR.m){prMRead();if(C.tag==='from')PR.m.from=d||PR.date;else if(C.tag==='on')PR.m.on=d||PR.date;else PR.m.until=d||'';prRenderModal();}
}
function prDpMove(dm,dy){var C=PR.cl;if(!C)return;var t=new Date(C.y+dy,C.m+dm,1);C.y=t.getFullYear();C.m=t.getMonth();prDpDraw();}
function prDateBar(){
  return '<div class="pr-datebar"><button class="pr-db" data-act="dprev">‹</button><button class="pr-dt" data-act="dpick">'+prE(prMDW(PR.date))+(PR.date===prToday()?'　今天':'')+'</button><button class="pr-db" data-act="dnext">›</button></div>';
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
  var h='<div class="pr-stick">'+prDateBar()+'<div class="pr-pnav"><button data-act="pprev"'+(i>0?'':' disabled')+'>‹ 上一位</button><span>'+(i+1)+' / '+mine.length+'　'+prE(s.pid)+'</span><button data-act="pnext"'+(i<mine.length-1?'':' disabled')+'>下一位 ›</button></div></div>';   // 日期列＋上一位／下一位（含病歷號）釘在上方，往下捲也能隨時換日期
  h+=prSecCommon(u)+prSecRoutine(u)+prSecDays(u);
  prBody(h);
  document.getElementById('prFab').innerHTML='<button class="pr-fab" data-act="pop" aria-label="計價">＋</button>';
  prPvRender();
}
/* ───────── 右邊：計價單預覽（唯讀；跟著左邊即時更新；可換底紙版本） ───────── */
function prPvPlan(){   // 這一天所在的那組紙：週一～四（正面 一/二、背面 三/四）、週五～日（正面 五/六、背面 日）
  var dow=prDow(PR.date),mon=prAdd(PR.date,-((dow+6)%7)),g1=dow>=1&&dow<=4,start=g1?mon:prAdd(mon,4);
  return {start:start,pages:prPagePlan(start,true)};
}
function prPvRender(){
  var box=document.getElementById('prPv');if(!box)return;
  if(PR.screen!=='p'||!PR.pid||!prSnapOf(PR.pid)){box.innerHTML='';return;}
  var u=prU(),P=prPrintParams(),pl=prPvPlan(),pages=pl.pages,auto=0;
  pages.forEach(function(pg,i){if(pg.ds.indexOf(PR.date)>=0)auto=i;});
  if(PR.pvDate!==PR.date){PR.pvDate=PR.date;PR.pvSide=null;}   // 換日期 → 自動翻到有這一天的那面
  var si=PR.pvSide==null?auto:Math.min(PR.pvSide,pages.length-1),pg=pages[si],old=box.querySelector('.pr-pvwrap'),oy=old?old.scrollTop:0;
  var seg=pages.map(function(x,i){return '<button class="'+(i===si?'on':'')+'" data-act="pv-side" data-i="'+i+'">'+(x.side==='b'?'背面':'正面')+'　'+x.ds.map(prMD2).join('、')+'</button>';}).join('');
  var sp=prSpecs().list.length?'<select class="pr-cs pr-pvsel" data-spec title="底紙版本">'+prSpecOpts()+'</select>':'<span class="pr-hint" style="margin:0">預設版面（還沒有存過底紙版本）</span>';
  box.innerHTML='<div class="pr-pvbar"><div class="pr-pvt"><b>計價單預覽</b><small>唯讀，跟著左邊即時更新</small></div>'
    +'<div class="pr-seg pr-pvseg">'+seg+'</div><div class="pr-pvtool">'+sp+'<button class="pr-btn" data-act="pv-fit">'+(PR.pvFit==='page'?'符合寬度':'整頁')+'</button></div></div>'
    +'<div class="pr-pvwrap"><div class="pr-pvbox"><div class="pr-pvsc showform"><style>'+prPrintCss(P)+'</style>'+prSheetHtml(u,PR.pid,pg.ds[0],pg.ds[1]||null,pg.side,P)+'</div></div></div>';
  var sc=box.querySelector('.pr-pvsc');prSheetFit(sc,P);prPvScale();
  var nw=box.querySelector('.pr-pvwrap');if(nw&&oy)nw.scrollTop=oy;
}
function prPvScale(){
  var box=document.getElementById('prPv'),wrap=box&&box.querySelector('.pr-pvwrap');if(!wrap)return;
  var W=wrap.clientWidth-28,H=wrap.clientHeight-20,w0=793.7,h0=1122.5,k=PR.pvFit==='page'?Math.min(W/w0,H/h0):W/w0;
  k=Math.max(0.3,Math.min(k,1.6));
  var bx=wrap.querySelector('.pr-pvbox'),sc=wrap.querySelector('.pr-pvsc');
  bx.style.width=(w0*k)+'px';bx.style.height=(h0*k)+'px';sc.style.transform='scale('+k+')';
}
function prMineList(u){var sm={};u.sel.forEach(function(k){sm[k]=1;});return (u.snap||[]).filter(function(x){return sm[x.k];}).map(function(x){return x.k;});}
// 常用：點一下，把內含項目列入這床的常規（上處置）
function prSecCommon(u){
  var ix=prIdx(),rt={};prRt(u,PR.pid).forEach(function(r){rt[r.id]=1;});
  var h='<div class="pr-sec">常用<small>點一下，內含項目列入這位病人的常規</small></div><div class="pr-chips">';
  prChips().forEach(function(c){
    var its=prChipItems(c),on=its.length&&its.every(function(i){return rt[i.id];});
    h+='<button class="pr-chip'+(on?' on':'')+'" data-act="cm" data-id="'+prE(c.id)+'">'+prE(c.name)+'</button>';
  });
  return h+'</div>';
}
function prSecRoutine(u){
  var ix=prIdx(),all=prRt(u,PR.pid);
  var shut=!!PR.shut.rt,cmp=(PR.cmp===PR.pid&&!shut);   // 對照模式只針對目前這位病人，換人或回名單就自動回到常規清單
  var h='<div class="pr-sec pr-acc" data-act="acc" data-k="rt"><span class="pr-arw">'+(shut?'▸':'▾')+'</span>這位病人的所有常規<small>'+(shut?'共 '+all.length+' 項，點一下展開':(cmp?'對照 HIS 醫囑':'點一項可編輯、改頻率或移除'))+'</small><button class="pr-cmpbtn'+(cmp?' on':'')+'" data-act="cmp" aria-label="對照 HIS 醫囑">🔍 對照</button></div>';
  if(cmp)return h+'<div class="pr-grp"><div class="pr-cmpwip"><div class="pr-cmpic">🚧</div><b>施工中</b><span>之後會在這裡放 HIS 醫囑截圖，判讀後跟這位病人的常規對照，列出哪裡不一樣。</span><button class="pr-btn" data-act="cmp">‹ 回常規清單</button></div></div>';
  h+='<div class="pr-grp"'+(shut?' style="display:none"':'')+'>';
  if(!all.length)h+='<div class="pr-hint" style="padding:12px">還沒有常規。點上面的「常用」，或按右下角 ＋，把項目放進右邊的名單，按「完成」選每天／每 N 天／指定星期。</div>';
  all.slice().sort(function(a,b){return (ix.pos[a.id]||0)-(ix.pos[b.id]||0);}).forEach(function(r){
    var it=ix.by[r.id];
    h+='<div class="pr-it" data-act="rt-edit" data-id="'+prE(r.id)+'" style="cursor:pointer"><div class="pr-nm">'+prE(it?it.name:'（項目已刪除）')+(it&&it.stop?'<b class="pr-warn">已停用</b>':'')+'<span class="pr-cd">'+prE(it?it.code:'')+'　'+(r.k==='qty'?'每次 ×'+(+r.q||1):(+r.q>1?'上處置 ✓'+r.q:'上處置'))+'　'+prE(prFreqText(r))+'　自 '+prMD(r.from||PR.date)+'</span></div><span class="pr-dp" aria-hidden="true">📅</span></div>';
  });
  h+='<div style="padding:4px 12px 8px"><button class="pr-link" style="margin:0;color:#dc2626;font-size:12px" data-act="rt-clear">病人資料有誤？清除這位病人全部常規</button></div></div>';
  return h;
}
function prSecDays(u){
  var ix=prIdx(),h='<div class="pr-sec">當日要核對的項目<small>前後各 2 天，共 5 天；點日期可收合</small></div>';
  for(var o=-2;o<=2;o++){
    var d=prAdd(PR.date,o),sc=prSchedList(u,PR.pid,d),rec=prRecOf(u,PR.pid,d),scM={};
    sc.forEach(function(r){scM[r.id]=r;});
    var all=sc.map(function(r){return r.id;});
    Object.keys(rec).forEach(function(i){if(!scM[i]&&ix.by[i])all.push(i);});
    all=prOrdSort(all,u,PR.pid,d);   // 常規和額外計價合成一份清單，照「今天已記」拖曳過的順序（沒排過的照紙本位置）
    var done=sc.filter(function(r){var x=rec[r.id]||{};return x.a||x.m||x.q>0;}).length;
    h+='<div class="pr-day'+(o===0?' cur':'')+'" data-date="'+d+'"><div class="pr-dayh pr-acc" data-act="acc" data-k="d'+d+'"><b><span class="pr-arw">'+(PR.shut['d'+d]?'▸':'▾')+'</span>'+prE(prMDW(d))+(o===0?'　當天':'')+'</b><small>'+(sc.length?'已核對 '+done+'/'+sc.length:'無常規')+'</small></div>';
    h+='<div class="pr-daybody"'+(PR.shut['d'+d]?' style="display:none"':'')+'>';
    all.forEach(function(id){
      var r=scM[id],it=ix.by[id],x=rec[id]||{},e=prDayVal(r||null,rec[id]);   // e＝這天這項實際的值（有紀錄＝紀錄；沒有＝常規）
      if(!r){   // 額外計價（沒有常規，只有這天的紀錄）
        h+='<div class="pr-it" data-id="'+prE(id)+'" data-act="day-edit" title="點一下開細項"><div class="pr-nm">'+prE(it.name)+'<span class="pr-cd">'+prE(it.code)+'　額外計價</span></div>'
          +prStepHtml(e,x.m?'<span class="pr-qn bad" title="這天沒上">✗</span>':'','<button class="pr-more" data-act="rec-del" aria-label="移除">✕</button>')+'</div>';
        return;
      }
      if(!it){h+='<div class="pr-it"><div class="pr-nm" style="color:#dc2626">（項目已被刪除）</div></div>';return;}
      h+='<div class="pr-it" data-id="'+prE(r.id)+'" data-act="day-edit" title="點一下開細項"><div class="pr-nm">'+prE(it.name)+(it.stop?'<b class="pr-warn">已停用</b>':'')+'<span class="pr-cd">'+prE(it.code)+'　'+(r.k==='qty'?'每日 ×'+r.q:((it.cq||+r.q>1)?'上處置　✓＋數字':'上處置'))+'</span></div>'
        +prStepHtml(e,'',(r.k==='auto')
          ?'<button class="pr-vb'+(x.m?' bad':'')+'" data-act="chk-no">✗ 沒上'+(x.m&&x.q>0?'　改記 ×'+x.q:'')+'</button>'
          :((!rec[id]||(e.n===0&&!x.m))?'<button class="pr-vb" data-act="chk-q" data-q="'+r.q+'">確認 ×'+r.q+'</button>':''));   // ✓、數量各自 −／＋（常規的值當底，動了就記成這天的紀錄）；常規是數量：這天還沒有紀錄（核對）或紀錄裡沒有數量（例如只記了 ✓）→ 一鍵記上常規的數量
      h+='</div>';
    });
    if(!all.length)h+='<div class="pr-dayempty" aria-label="這天沒有要核對的計價項目"></div>';   // 範圍內沒有計價項目：展開後顯示一塊空白（不然高度是 0，看起來像沒展開）
    h+='</div></div>';
  }
  return h;
}

/* ───────── ＋ 計價彈窗（甲：分組清單；我常用＝組合＋釘選） ───────── */
function prRow(it,u,mode){
  /* mode：
     'stage'＝右邊「準計價名單」的列（⋮⋮ 拖曳、✓／−／數字／＋、✕；還沒寫進紀錄）
     'rec'＝右邊「今天已經記了的項目」的列（已經寫進紀錄，可直接調整）
     'pick'＝左邊總清單的列（只有 ★、名稱，點整列放進名單）；'pickq'＝釘選／搜尋結果的列（多兩個按鈕：✓ 放進名單當上處置、＋ 放進名單當數量） */
  var dis=it.stop,pin='<button class="pr-star'+(u.pins.indexOf(it.id)>=0?' on':'')+'" data-act="pin" aria-label="釘選">★</button>';
  if(mode==='stage'||mode==='rec'){
    var isS=mode==='stage',r=(isS?PR.stage[it.id]:prRecOf(u,PR.pid,prPd())[it.id])||{};
    var xb='<button class="pr-more" data-act="'+(isS?'stg-x':'rec-x')+'" aria-label="移除">✕</button>';
    var ctl=(dis&&isS)?xb:prStepHtml(prVOf(r),r.m?'<span class="pr-qn bad" title="這天沒上">✗</span>':'',xb);   // ✓ 和數量各自有 −／＋；✕ 跟著它們一起換行
    var on=!PR.stOff[it.id];
    return '<div class="pr-it '+(isS?'pr-stgr':'pr-recr')+(dis?' stop':'')+'" data-id="'+prE(it.id)+'">'
      +(isS?'<button class="pr-cbx'+(on?' on':'')+'" data-act="stg-chk" role="checkbox" aria-checked="'+(on?'true':'false')+'" aria-label="選取"></button>':'')
      +'<span class="pr-drh" title="拖曳調整順序" aria-label="拖曳">⋮⋮</span>'
      +'<div class="pr-nm"'+(isS?'':' data-act="day-edit" style="cursor:pointer" title="點一下開細項"')+'>'+prE(it.name)+(dis?'（停用）':'')+'<span class="pr-cd">'+prE(it.code)+'</span></div>'
      +(!isS&&prRt(u,PR.pid).some(function(x){return x.id===it.id;})?'<span class="pr-rtag" title="這位病人有這項的常規">📅 常規</span>':'')   // 已記的列也標「常規」（跟左邊貨架一樣）
      +ctl+'</div>';
  }
  var isRt=prRt(u,PR.pid).some(function(x){return x.id===it.id;}),sg=PR.stage[it.id];
  return '<div class="pr-it pick'+(dis?' stop':'')+'" data-id="'+prE(it.id)+'"'+(dis?'':' data-act="cart-add" style="cursor:pointer"')+'>'+pin
    +'<div class="pr-nm">'+prE(it.name)+(dis?'（停用）':'')+'<span class="pr-cd">'+prE(it.code)+'</span></div>'
    +(isRt?'<span class="pr-rtag">📅 常規</span>':'')+(sg?'<span class="pr-rtag in">🛒 '+prE(sg.a?prMarkTxt(it.id,sg):'×'+prCnt(sg))+'</span>':'')
    +((mode==='pickq'&&!dis)?'<button class="pr-ck" data-act="cart-ck" aria-label="放進名單：已上處置">✓</button><button class="pr-qb" data-act="cart-qty" aria-label="放進名單：數量">＋</button>':'')+'</div>';
}
/* 左邊「貨架」：搜尋結果，或 我常用＋總清單。點項目＝放進右邊的準計價名單（還沒儲存） */
function prBillRes(u){
  var ix=prIdx(),q=PR.q.trim().toLowerCase(),h='';
  if(q){
    var hit=ix.items.filter(function(i){return (i.name+i.code).toLowerCase().indexOf(q)>=0;}).slice(0,80);
    return '<div class="pr-grp">'+(hit.map(function(i){return prRow(i,u,'pickq');}).join('')||'<div class="pr-hint" style="padding:12px">找不到</div>')+'</div>';
  }
  var tiles=prComboTiles(u);
  var pins=u.pins.map(function(i){return ix.by[i];}).filter(Boolean),op=PR.open.fav!==false;
  h+='<div class="pr-grp"><div class="pr-gh" data-act="gtoggle" data-g="fav">⭐ 我常用<small>連鎖組合＋釘選項目</small></div>';
  if(op){
    h+='<div class="pr-cgrid">'+tiles.map(function(o){return o.t==='f'?prFolderBtn(o):prComboBtn(o.c);}).join('')+'</div>'
      +'<div class="pr-hint" style="padding:0 12px">點組合：回答幾個問題，一次帶出相關項目。點項目左邊的 ★ 可釘選單項。</div>'
      +pins.map(function(i){return prRow(i,u,'pickq');}).join('')
      +'<div style="padding:4px 12px 12px"><button class="pr-link" style="margin:0" data-act="mycombos">⚙ 管理我的組合</button></div>';
  }
  h+='</div>';
  var rec=prRecOf(u,PR.pid,PR.date);
  // 總清單：依紙本分類的全部項目（預設收合）
  var opA=!!PR.open.all,tot=0;ix.groups.forEach(function(gg){tot+=gg.g.items.length;});
  h+='<div class="pr-grp"><div class="pr-gh" data-act="gtoggle" data-g="all">'+(opA?'▾':'▸')+' 📚 總清單<small>依紙本分類，共 '+tot+' 項</small></div>';
  if(opA)ix.groups.forEach(function(gg){
    var g=gg.g,c=g.items.filter(function(it){var r=rec[it.id];return r&&(r.q||r.a||r.m);}).length,o=!!PR.open[g.id];
    h+='<div class="pr-sub"><div class="pr-gh" data-act="gtoggle" data-g="'+prE(g.id)+'">'+(o?'▾':'▸')+' '+prE(g.name)+'<small>第'+gg.col+'欄</small><span class="pr-cnt'+(c?'':' z')+'">'+(c||g.items.length)+'</span></div>';
    if(o)h+=g.items.map(function(it){return prRow(ix.by[it.id],u,'pick');}).join('');
    h+='</div>';
  });
  h+='</div>';
  return h;
}
/* 右邊「購物籃」：準計價名單（暫存，可拖曳排序）＋ 這天已經記了的項目（已寫進紀錄） */
function prCartHtml(u){
  var ix=prIdx(),S=PR.stage||{},ids=Object.keys(S).filter(function(i){var r=S[i];return ix.by[i]&&r&&(r.q>0||r.a);});
  var on=ids.filter(function(i){return !PR.stOff[i];}).length,st=on===ids.length?'on':(on?'part':'');
  var h='<div class="pr-grp pr-stg"><div class="pr-gh pr-gh2">🛒 準計價名單<small>請確認計價方式、已上處置、設定常規?</small><span class="pr-cnt'+(ids.length?'':' z')+'">'+ids.length+'</span></div>';
  if(ids.length)h+='<div class="pr-stall"><button class="pr-cbx '+st+'" data-act="stg-all" role="checkbox" aria-checked="'+(st==='on'?'true':(st==='part'?'mixed':'false'))+'" aria-label="全選"></button><span>全選</span><small>已選 '+on+'／'+ids.length+' 項</small></div>';
  h+='<div class="pr-stgl">'+(ids.length?ids.map(function(i){return prRow(ix.by[i],u,'stage');}).join(''):'<div class="pr-hint" style="padding:10px 12px">還沒有。從左邊選項目，會先放在這裡。</div>')+'</div></div>';
  var pd=prPd(),rec=prRecOf(u,PR.pid,pd),rids=prOrdSort(Object.keys(rec).filter(function(i){var r=rec[i];return ix.by[i]&&r&&(r.a||r.q>0||r.m);}),u,PR.pid,pd);
  // 轉移列：勾選的項目按 ↓ 轉到下面的「已記」；「常規?」開著＝同時納入常規（先確認頻率）
  h+='<div class="pr-xbar"><span class="pr-xinfo">勾選後按 ↓，轉到下面的已記</span>'
    +'<button type="button" class="pr-sw'+(PR.rtOn?' on':'')+'" id="prPopRtSw" role="switch" aria-checked="'+(PR.rtOn?'true':'false')+'" data-act="pop-rt" title="開啟後，轉移時同時納入常規（會先問頻率）"><i></i><span>常規?</span></button>'
    +'<button type="button" class="pr-xbtn" data-act="xfer" aria-label="轉到已記" title="把勾選的項目轉到下面的「已經記了的項目」"'+(on?'':' disabled')+'><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v15M5 13l7 7 7-7"/></svg></button></div>';
  h+='<div class="pr-grp pr-recd"><div class="pr-gh pr-gh2">📋 <button type="button" class="pr-dchip" data-act="pd-open" title="換一天">'+(pd===prToday()?'今天':prE(prMDW(pd)))+'</button>已經記了的項目<small>可拖曳排序</small><span class="pr-cnt'+(rids.length?'':' z')+'">'+rids.length+'</span></div>'
    +'<div class="pr-recl" data-date="'+pd+'">'+(rids.length?rids.map(function(i){return prRow(ix.by[i],u,'rec');}).join(''):'<div class="pr-hint" style="padding:10px 12px">這天還沒有記任何項目。</div>')+'</div></div>';
  return h;
}
function prPopRes(){var r=document.getElementById('prRes');if(r&&PR.pop&&!PR.act)r.innerHTML=prBillRes(prU());}
function prPopCart(){var c=document.getElementById('prCart');if(!c||!PR.pop)return;c.innerHTML=prCartHtml(prU());prCartDrag();}
function prAfterCart(){prPopRes();prPopCart();}   // 名單（暫存）變動：左邊的「🛒」標籤和右邊一起更新，背景不用動
function prCartAdd(id,mode){   // 左邊點項目／按 ✓／按 ＋：放進準計價名單（第一次放進去時，如果是連動規則的觸發項目，會馬上追問）。點項目、✓＝放進去當「已上處置」（已經有就不重複）；＋＝數字加 1
  var it=prIdx().by[id];if(!it||it.stop)return;
  var r=PR.stage[id];
  if(mode==='qty')prStSet(id,prApplyRv(id,r,prCq(id)?{a:true,q:1}:{q:1}),!r);   // ＋＝數量加 1（已經有 ✓ 就並存：✓2＋×1）
  else if(!r)prStSet(id,prSpecVal(true,1,id),true);
  else if(!prVOf(r).c)prStSet(id,prApplyRv(id,r,{a:true}),false);   // 名單裡只有數量 → 加上 ✓（數量留著）
  else{prToast('「'+it.name+'」已經在名單裡了（要改數字請在右邊調整）');return;}
  prToast('放進名單：'+it.name);
}
/* 名單 → 已記：勾選的項目轉到「已經記了的項目」（那一天的紀錄，數量累加）；「常規?」開著＝同時納入常規（先確認頻率）。視窗不會關 */
function prXfer(){
  var all=prStageList(),L=all.filter(function(x){return !PR.stOff[x.id];});
  if(!L.length){prToast(all.length?'請先勾選要轉移的項目':'名單是空的，先從左邊選項目');return;}
  if(PR.rtOn){prOpenStageDone(L);return;}
  var d=prPd(),n=0,skip=0,moved={};
  PR._lkBusy=true;
  try{L.forEach(function(x){if(prApplyVal(d,x.id,PR.stage[x.id])){n++;moved[x.id]=1;}else skip++;});}finally{PR._lkBusy=false;}
  prStMove(moved,d);
  prToast('已轉到「'+(d===prToday()?'今天':prMDW(d))+'已記」：'+n+' 項'+(skip?'；'+skip+' 項沒有內容':''));
  prAfterRow();
}
function prStMove(moved,date){   // 轉移完成：連動記錄跟著搬到那天的紀錄（只保留也一起轉移的項目），然後把它們從名單拿掉
  Object.keys(moved).forEach(function(id){
    var lk=PR.stLk[id];
    if(lk){
      var outs=(lk.out||[]).filter(function(o){return moved[o.id];});
      if(outs.length){var ex=prLkOf(prU(),date,PR.pid,id);prLkPut(date,PR.pid,id,ex&&ex.out?{l:ex.l,out:ex.out.concat(outs)}:{l:lk.l,out:outs});}
    }
    delete PR.stage[id];delete PR.stLk[id];delete PR.stOff[id];
  });
}
/* 右邊購物籃的兩個列表都能拖曳：名單（暫存順序）；已記（順序存起來，核對清單也照這個順序） */
function prCartDrag(){
  if(typeof nqDrag!=='function')return;
  var a=document.querySelector('#prCart .pr-stgl'),b=document.querySelector('#prCart .pr-recl');
  var order=function(list,cls,from,pos){var ids=[].slice.call(list.children).filter(function(c){return c.classList.contains(cls);}).map(function(c){return c.dataset.id;});var m=ids.splice(from,1)[0];ids.splice(pos,0,m);return ids;};
  if(a)nqDrag(a,function(list,from,pos){
    var ids=order(list,'pr-stgr',from,pos),S=PR.stage,ns={};ids.forEach(function(i){if(S[i])ns[i]=S[i];});Object.keys(S).forEach(function(i){if(!ns[i])ns[i]=S[i];});PR.stage=ns;prPopCart();
  },{h:'.pr-drh',r:'pr-stgr',key:'stg'});
  if(b)nqDrag(b,function(list,from,pos){
    prOrdSave(PR.pid,prPd(),order(list,'pr-recr',from,pos));prAfterRow();
  },{h:'.pr-drh',r:'pr-recr',key:'rec'});
}
function prPopFull(){
  var pop=document.getElementById('prPop');if(!pop)return;
  if(!PR.pop){pop.innerHTML='';pop.style.display='none';return;}
  pop.style.display='flex';
  var s=prSnapOf(PR.pid)||{bed:'',name:''},u=prU(),oldB=document.getElementById('prPopBody'),oldY=oldB?oldB.scrollTop:0,oldC=document.getElementById('prCartPane'),oldCY=oldC?oldC.scrollTop:0;
  // 彈出視窗：左邊「貨架」（我常用＋總清單，或問答精靈）、右邊「購物籃」（準計價名單＋今天已記）；左邊選的先放右邊，按「完成」才儲存
  var h='<div class="pr-pbox two" role="dialog" aria-label="計價"><div class="pr-pophd"><div class="pr-title"><b>🧾 計價</b><small>床 '+prE(s.bed)+'　'+prE(s.name)+'　'+prE(prMDW(PR.date))+'</small></div><button class="pr-pclose" data-act="pop-close" aria-label="關閉">✕</button></div>'
    +'<div class="pr-pcols">';
  if(PR.act)h+='<div class="pr-popbody pr-pl" id="prPopBody">'+prWizard(u)+'</div>';
  else h+='<div class="pr-popbody pr-pl" id="prPopBody"><div class="pr-search"><input type="text" id="prQ" placeholder="搜尋項目名稱或代碼" value="'+prE(PR.q)+'" autocomplete="off"></div><div id="prRes">'+prBillRes(u)+'</div></div>';
  h+='<div class="pr-pr" id="prCartPane"><div id="prCart">'+prCartHtml(u)+'</div></div></div></div>';   // 沒有頁尾：關閉只靠右上角的 ✕；右邊的 ↓ 負責把名單轉到「已記」
  if(!PR.act&&PR.fd)h=h.slice(0,-6)+prFolderOverlay(u)+'</div>';   // 資料夾面板放在視窗（pr-pbox）裡面
  if(!PR.act&&PR.fd)pop.setAttribute('data-act','fd-close');else pop.removeAttribute('data-act');   // 資料夾打開時，點視窗外的暗處也能關
  pop.innerHTML=h;
  var nb=document.getElementById('prPopBody');if(nb&&oldY)nb.scrollTop=oldY;
  var nc=document.getElementById('prCartPane');if(nc&&oldCY)nc.scrollTop=oldCY;
  prCartDrag();
}
function prStepHtml(v,pre,post){   // 列上的兩組控制：✓ 的次數、數量，各自有 −／＋（v＝{c,n}）。另一個成分不受影響
  var one=function(k,sym,cnt,cls){return '<span class="pr-stp '+cls+(cnt>0?' on':'')+'"><i>'+sym+'</i><button class="pr-qb" data-act="'+k+'-m" aria-label="'+(k==='ck'?'✓ 減一':'數量減一')+'">−</button><b>'+cnt+'</b><button class="pr-qb" data-act="'+k+'-p" aria-label="'+(k==='ck'?'✓ 加一':'數量加一')+'">＋</button></span>';};
  return '<span class="pr-ctl">'+(pre||'')+one('ck','✓',v.c,'ck')+one('qn','×',v.n,'qn')+(post||'')+'</span>';   // pre／post＝同一組的前後小東西（沒上標記、✕、確認），一起換行
}
function prCompStep(id,date,comp,dl,S){   /* 列上 ✓ 或 數量 的 −／＋：只動那個成分，另一個成分不動。S＝改準計價名單（PR.stage）；沒給＝改那天的紀錄
   （這天有常規、還沒有紀錄＝常規的值當底）。兩個都歸零：名單＝移出；紀錄＝這天有常規就記「沒上」（才不會又變回常規的值），沒常規就清掉。 */
  var cur=S?S[id]:prRecOf(prU(),PR.pid,date)[id];
  var rt=S?null:prSchedList(prU(),PR.pid,date).filter(function(r){return r.id===id;})[0];
  var v=S?prVOf(cur||null):prDayVal(rt||null,cur||null);
  v[comp]=Math.max(0,Math.min(99,v[comp]+dl));
  var nv=prVRec(v,id);
  if(nv&&!nv.a&&((cur&&cur.m)||(rt&&rt.k==='auto')))nv.m=true;   // 常規是 ✓、✓ 被減掉了＝「沒上」（只剩數量也是）
  if(!nv)nv=(!S&&rt)?{m:true}:null;
  if(S)prStSet(id,nv,false);else prRecSet(PR.pid,date,id,nv);
}
function prRowClick(act,id,date,S){   // S：有給＝改準計價名單（PR.stage）；沒給＝直接寫進紀錄。✓、數字各管各的：✓ 只開關上處置，＋／− 只改數字
  var u=prU(),r=(S?S[id]:prRecOf(u,PR.pid,date)[id])||{};
  var set=S?function(v){prStSet(id,v,false);}:function(v){prRecSet(PR.pid,date,id,v);};
  if(act==='p'){set(prValQty(id,prCnt(r)+1,false,r));}
  else if(act==='m'){var b=prCnt(r);if(b>1)set(prValQty(id,b-1,r.m,r));else if(b>0||r.m)set(null);}
  else if(act==='auto'){
    var n=Math.max(1,prCnt(r));
    if(r.a)set({q:Math.max(1,n+(r.n>0?r.n:0))});   // 關掉 ✓：數字留著，變成純數量（✓＋數量的紀錄：兩個加起來）
    else set(prSpecVal(true,n,id));   // 開 ✓：數字留著
  }
  else if(act==='pin'){prUpd(function(x){var i=x.pins.indexOf(id);if(i>=0)x.pins.splice(i,1);else x.pins.push(id);});}
  return true;
}

/* —— 連鎖組合精靈 —— */
function prFindCombo(id){var c=prPubCombos().concat(prU().combos).filter(function(c){return c.id===id;})[0];return c?prAskify(c):c;}
function prWizard(u){return prWizHtml(PR.act,'wz');}
/* 問答精靈的畫面。pre＝'wz'（＋計價視窗裡的組合）或 'lk'（連動規則的追問視窗），決定按鈕的 data-act 前綴。 */
function prWizHtml(A,pre){
  var c=A.c,qs=prVisQs(c,A.a),lk=pre==='lk',dt=A.date||PR.date;
  if(!c.qs||!c.qs.length||A.s>=qs.length){
    if(!A.out)A.out=prRunCombo(c,A.a).map(function(o){return {id:o.id,qty:o.qty,auto:!!o.auto,gone:o.gone,f:!!o.f};});
    var h='<div class="pr-card2"><div class="pr-ql">'+(lk?'':prE(c.icon||'')+' '+prE(c.name)+'　')+'建議計價</div>';
    if(!A.out.length)h+='<div class="pr-hint">這組答案沒有帶出任何項目。</div>';
    A.out.forEach(function(o,i){
      var it=prIdx().by[o.id];
      if(!it){h+='<div class="pr-sug gone"><div class="pr-nm">（項目已被刪除）</div></div>';return;}
      var have=prCnt(prRecOf(prU(),PR.pid,dt)[o.id]);
      h+='<div class="pr-sug"><div class="pr-nm">'+prE(it.name)+(it.stop?'（已停用）':'')+'<span class="pr-cd">'+prE(it.code)+'　第'+it.col+'欄・'+prE(it.gname)+(have?'<b class="pr-have">　這天已記 ×'+have+'</b>':'')+'</span></div>'
        +(it.stop?'':(it.cq?'<span class="pr-ckq" title="打勾＋數字">✓＋</span>':'<button class="pr-ck'+(o.auto?' on':'')+'" data-act="'+(lk?'lk-auto':'sug-auto')+'" data-i="'+i+'" aria-label="上處置">✓</button>'))
        +'<input type="number" inputmode="numeric" class="pr-sugq" data-i="'+i+'" value="'+o.qty+'" min="0"'+(o.auto?' style="visibility:hidden"':'')+'></div>';
    });
    var first=lk&&!(c.qs&&c.qs.length);
    if(lk)h+='<div class="pr-row" style="margin-top:14px"><button class="pr-btn" data-act="'+pre+'-back">'+(first?'略過':'‹ 上一步')+'</button><button class="pr-btn p" style="flex:1" data-act="'+pre+'-ok">'+prE(A.okTxt||'加入本日計價')+'</button></div></div>';
    else h+='<div class="pr-wzb"><button class="pr-btn" data-act="wz-back">‹ 上一步</button><button class="pr-btn p" data-act="wz-ok">加入本日</button><button class="pr-btn" data-act="wz-date">加入特定日</button><button class="pr-btn" data-act="wz-list">加入名單</button></div></div>';
    return h;
  }
  var q=qs[A.s],h2='<div class="pr-card2"><div class="pr-ql">'+(lk?(qs.length>1?(A.s+1)+'/'+qs.length+'　':''):prE(c.icon||'')+' '+prE(c.name)+'　'+(A.s+1)+'/'+qs.length+'<br>')+'<span style="color:#0f172a">'+prE(q.label)+'</span></div>';
  if(q.type==='qty'){   // 「詢問數量」：1～10，可略過（略過＝用預設數量）
    var dl=q.dflt==='auto'?'打勾':(q.dflt+' 個'),nn=[1,2,3,4,5,6,7,8,9,10];
    h2+='<div class="pr-opts pr-qopts">'+nn.map(function(n){return '<button class="pr-opt'+(String(A.a[q.id])===String(n)?' on':'')+'" data-act="'+pre+'-opt" data-v="'+n+'">'+n+'</button>';}).join('')+'</div>'
      +'<button class="pr-btn pr-skipq" data-act="'+pre+'-opt" data-v="">略過（用預設：'+prE(dl)+'）</button>';
  }
  else if(q.type==='num')h2+='<input type="number" id="prWn" inputmode="decimal" class="pr-bigin" value="'+prE(A.a[q.id]==null?'':A.a[q.id])+'">';
  else{
    var os=q.type==='yn'?['是','否']:(q.opts||[]);
    h2+='<div class="pr-opts">'+os.map(function(o){var on=q.type==='multi'?(A.a[q.id]||[]).indexOf(o)>=0:A.a[q.id]===o;return '<button class="pr-opt'+(on?' on':'')+'" data-act="'+pre+'-opt" data-v="'+prE(o)+'">'+prE(o)+'</button>';}).join('')+'</div>';
  }
  h2+='<div class="pr-row" style="margin-top:14px"><button class="pr-btn" data-act="'+pre+'-back">'+((lk&&A.s===0)?'略過':'‹ 上一步')+'</button>'+((q.type==='multi'||q.type==='num')?'<button class="pr-btn p" style="flex:1" data-act="'+pre+'-next">下一步 ›</button>':'')+'</div></div>';
  return h2;
}
function prWzVal(o){return o.auto?{a:true}:(o.qty>0?(prCq(o.id)?{a:true,q:o.qty}:{q:o.qty}):null);}   // 精靈結果的一項 → {a?,q?}（✓＋數字型的項目，數字跟在 ✓ 後面）
function prWzOk(date){   // 加入本日（沒給日期）／加入特定日：直接記進那天的「已記」，不經過準計價名單（同一天已有的會累加）
  var A=PR.act,n=0,dt=date||prPd();
  A.out.forEach(function(o){
    var it=prIdx().by[o.id];if(!it||it.stop)return;
    if(prApplyVal(dt,o.id,prWzVal(o)))n++;
  });
  if(date)PR.pd=(date!==PR.date)?date:null;   // 加入特定日：右邊「已記」跟著切到那一天，看得到剛加進去的
  PR.act=null;prToast('已加入 '+n+' 項（'+(dt===prToday()?'今天':prMDW(dt))+'）');prPopFull();prBgRefresh();
}
function prWzList(){   // 加入名單：項目先放進右邊的「準計價名單」，在那裡再調整 ✓／數字，勾選後按 ↓ 才轉到「已記」
  var A=PR.act,S=PR.stage,n=0;
  A.out.forEach(function(o){
    var it=prIdx().by[o.id];if(!it||it.stop)return;
    var v=prWzVal(o);if(!v)return;
    prStSet(o.id,prApplyRv(o.id,S[o.id],v),false);n++;
  });
  PR.act=null;prToast(n?'已加入名單 '+n+' 項':'沒有加入項目');prPopFull();
  var nc=document.getElementById('prCartPane');if(n&&nc)nc.scrollTop=0;
}

/* —— 連動規則（項目連動追問）——
   記到「觸發項目」（第一次＋或✓）→ 依規則追問或自動加項目。規則是公版資料（ward_pr_links，系統管理維護）。
   連動加入的項目記在 u.lk[日期][病人][觸發項目]＝{l:規則id, out:[{id,q:加了幾個,a:是否上處置,f:是否跟著觸發項目數量}]}，
   之後觸發項目增減 → f 的項目同步增減；觸發項目被清掉 → 一併移除連動加入的。 */
function prLkOf(u,date,pid,id){return (((u.lk||{})[date]||{})[pid]||{})[id]||null;}
function prLkPut(date,pid,id,rec){
  prUpd(function(u){u.lk=u.lk||{};
    var d=u.lk[date]=u.lk[date]||{},p=d[pid]=d[pid]||{};
    if(rec)p[id]=rec;else delete p[id];
    if(!Object.keys(p).length)delete d[pid];
    if(!Object.keys(d).length)delete u.lk[date];});
}
/* 連動規則作用的地方（ctx）：{stage:true}＝準計價名單（暫存，連動記錄放在 PR.stLk）；{pid,date}＝某天的紀錄（連動記錄放在 u.lk）。
   下面四個小函式讓 prLkFollow／prLkUndo／prLkApply 兩邊共用同一套邏輯。 */
function prLkGet(c,id){return c.stage?(PR.stLk[id]||null):prLkOf(prU(),c.date,c.pid,id);}
function prLkSave(c,id,rec){if(c.stage){if(rec)PR.stLk[id]=rec;else delete PR.stLk[id];}else prLkPut(c.date,c.pid,id,rec);}
function prLkRd(c,id){return c.stage?(PR.stage[id]||{}):(prRecOf(prU(),c.pid,c.date)[id]||{});}
function prLkWr(c,id,v){if(c.stage)prStRaw(id,v);else prRecSet(c.pid,c.date,id,v);}
function prStRaw(id,v){if(v&&(v.q>0||v.a||v.m))PR.stage[id]=v;else delete PR.stage[id];}   // 只改名單，不處理連動
function prStSet(id,v,allow){   // 準計價名單的寫入口（加入、改數字、開關 ✓、移出）：順便處理連動。allow＝這是使用者「點項目放進名單」，第一次放進去時才追問
  var prev=PR.stage[id]||null;prStRaw(id,v);var nxt=PR.stage[id]||null;
  var lk=PR.stLk[id],c0=prTot(prev),c1=prTot(nxt);
  if(lk){if(c1===0)prLkUndo({stage:true},id,true);else if(c1!==c0)prLkFollow({stage:true},id,c1-c0);return;}
  if(c0===0&&c1>0&&allow)(PR._stPends=PR._stPends||[]).push({stage:true,pid:PR.pid,date:prPd(),id:id,cnt:c1});
}
function prLkAfter(pid,date,id,prev,next){   // 每次 prRecSet 之後呼叫
  var lk=prLkOf(prU(),date,pid,id),c0=prTot(prev),c1=prTot(next);
  if(lk){
    if(c1===0)prLkUndo({pid:pid,date:date},id,true);
    else if(c1!==c0)prLkFollow({pid:pid,date:date},id,c1-c0);
    return;
  }
  if(c0===0&&c1>0&&PR._lkAllow){var pd={pid:pid,date:date,id:id,cnt:c1};PR._lkPend=pd;(PR._lkPends=PR._lkPends||[]).push(pd);}   // 直接改紀錄時的追問（現在只剩極少數路徑）
}
function prLkComp(id){return prCq(id)?'c':'n';}   // 連動加減的是哪個成分：打勾＋數字的項目＝✓ 的次數；其他＝數量
function prLkCur(c,id,seed){   // 連動項目現在的值：準計價名單／這天的紀錄；要加東西（seed）而且這天有常規、還沒有紀錄＝常規的值當底
  var r=prLkRd(c,id);
  if(seed&&!c.stage&&!Object.keys(r).length){var sd=prSeedRec(c.pid,c.date,id);if(sd)return sd;}
  return r;
}
function prLkBump(c,id,ap,comp){   // 連動項目的某個成分（✓／數量）加 ap（負數＝減），其他成分不動；全空＝清掉（原本是「沒上」就維持）
  var r=prLkCur(c,id,ap>0),v=prVOf(r),k=comp||prLkComp(id);
  v[k]=Math.max(0,v[k]+ap);
  var nv=prVRec(v,id);
  if(nv&&r.m&&!nv.a)nv.m=true;
  prLkWr(c,id,nv||(r.m?{m:true}:null));
}
function prLkFollow(c,id,dl){
  var lk=prLkGet(c,id);if(!lk)return;
  PR._lkBusy=true;
  try{
    lk.out.forEach(function(o){
      if(!o.f||o.a)return;
      var nq=Math.max(0,o.q+dl),ap=nq-o.q;o.q=nq;if(!ap)return;
      prLkBump(c,o.id,ap);
    });
  }finally{PR._lkBusy=false;}
  prLkSave(c,id,lk);
}
function prLkUndo(c,id,silent){
  var lk=prLkGet(c,id);if(!lk)return;
  PR._lkBusy=true;
  try{
    lk.out.forEach(function(o){
      if(o.a){prLkBump(c,o.id,-1,'c');return;}
      if(!(o.q>0))return;
      prLkBump(c,o.id,-o.q);
    });
  }finally{PR._lkBusy=false;}
  prLkSave(c,id,null);
  if(silent)prToast('已一併移除連動加入的項目');
}
function prLkApply(pd,link,out){   // 把規則帶出的項目寫進紀錄（或準計價名單）；回傳加了哪些（文字）。照「相遇」規則：✓ 加 ✓、數量加數量、✓ 和數量並存；這天有常規就先把常規的值算進去
  var rec={l:link.id,out:[]},names=[];
  PR._lkBusy=true;
  try{
    (out||[]).forEach(function(o){
      var it=prIdx().by[o.id];if(!it||it.stop)return;
      var r=prLkCur(pd,o.id,true);
      if(o.auto){if(prVOf(r).c===0){prLkBump(pd,o.id,1,'c');rec.out.push({id:o.id,q:0,a:1,f:0});names.push(it.name);}return;}
      if(!(o.qty>0))return;
      prLkBump(pd,o.id,o.qty);
      rec.out.push({id:o.id,q:o.qty,a:0,f:o.f?1:0});names.push(it.name+' ×'+o.qty);
    });
  }finally{PR._lkBusy=false;}
  if(rec.out.length){
    var ex=prLkGet(pd,pd.id);   // 同一個觸發項目有多筆規則（例如條件＋固定）：復原紀錄合併，不互相蓋掉
    if(ex&&ex.out){ex.out=ex.out.concat(rec.out);rec=ex;}
    prLkSave(pd,pd.id,rec);
  }
  return names;
}
function prLkStart(pds){   // 每一項規則先處理固定計價（不問，直接加），再處理條件計價（跳問題）。pds＝一個或多個觸發項目
  var q=[];
  (Array.isArray(pds)?pds:[pds]).forEach(function(pd){
    prPubLinks().forEach(function(l){
      if((l.trig||[]).indexOf(pd.id)<0)return;
      if((l.fixed||[]).length)q.push({pd:pd,link:prAskify({id:l.id,name:l.name,qs:[],rules:l.fixed,confirm:l.confirm})});
      if((l.rules||[]).length)q.push({pd:pd,link:prAskify({id:l.id,name:l.name,qs:l.qs||[],rules:l.rules})});
    });
  });
  if(!q.length)return;
  PR.lkq=q;prLkNext();
}
function prLkNext(){
  var n=PR.lkq&&PR.lkq.shift();
  if(!n){PR.lk=null;prLkRender();return;}
  var l=n.link,pd=n.pd,A={c:l,a:{qty:pd.cnt},s:0,out:null,date:pd.date};
  if(!prVisQs(l,A.a).length&&!l.confirm){   // 沒有問題＝直接自動加，給一個「復原」
    var names=prLkApply(pd,l,prRunCombo(l,A.a));
    if(names.length){PR.lkUndo={stage:!!pd.stage,pid:pd.pid,date:pd.date,id:pd.id};prLkToast(names);prAfterRow();}
    prLkNext();return;
  }
  PR.lk={A:A,pd:pd,link:l};prLkRender();
}
function prLkRender(){
  var box=document.getElementById('prLink');if(!box)return;
  var L=PR.lk;if(!L){box.innerHTML='';box.style.display='none';return;}
  var it=prIdx().by[L.pd.id]||{name:''};
  box.style.display='flex';
  box.innerHTML='<div class="pr-lkb"><div class="pr-lkh">'+(L.rt?'📅 '+prE(L.rt)+'<small>列入這位病人的常規</small>':'🔗 '+prE(it.name)+'　'+(L.pd.stage?'已選 ×':'已記 ×')+L.pd.cnt+'<small>'+prE(L.link.name||'連動項目')+'</small>')+'</div>'+prWizHtml(L.A,'lk')+'</div>';
}
function prLkSkip(){PR.lk=null;prLkRender();prLkNext();}
function prLkOk(){
  if(PR.lk&&PR.lk.rt){   // 常用按鈕（病人頁）有「詢問數量」：答完把項目列入常規
    var o2=(PR.lk.A.out||[]).filter(function(o){return o.auto||o.qty>0;});
    prAddRt(o2.map(function(o){return {id:o.id,qty:o.auto?'auto':o.qty};}));
    PR.lk=null;prLkRender();prToast('已列入 '+o2.length+' 項常規');prKeep();prRender();return;
  }
  var L=PR.lk,names=prLkApply(L.pd,L.link,L.A.out||[]);
  PR.lk=null;prLkRender();
  if(names.length){PR.lkUndo={stage:!!L.pd.stage,pid:L.pd.pid,date:L.pd.date,id:L.pd.id};prLkToast(names);}else prToast('沒有加入項目');
  prAfterRow();prLkNext();
}
function prLkToast(names){
  var t=document.getElementById('prLkToast');if(!t)return;
  t.innerHTML='<span>🔗 已連動加入：'+prE(names.join('、'))+'</span><button data-act="lk-undo">復原</button>';
  t.classList.add('show');clearTimeout(PR.lkTimer);PR.lkTimer=setTimeout(function(){t.classList.remove('show');},7000);
}
function prWzS(act){return act.charAt(0)==='l'?PR.lk.A:PR.act;}   // 取得目前的問答狀態（wz＝組合、lk＝連動）
function prWzDraw(act){if(act.charAt(0)==='l')prLkRender();else prPopFull();}

/* —— 計價視窗「常規?」：把這次新增的項目一起納入常規（共用同一個頻率） —— */
function prRtSpec(id,r){   // 名單／紀錄的這一筆 → 常規要怎麼記（✓＋數字／每次數量）
  var n=Math.max(1,prCnt(r));
  if(r&&r.a)return {k:'auto',q:n,txt:n>1?'✓'+n:'✓'};
  return {k:'qty',q:n,txt:'×'+n};
}
function prApplyVal(date,id,v,noSeed){   // 把一筆暫存值（{a?,q?}）記到某一天：跟這天已有的值相加（✓2＋✓2＝✓4）；這天有常規、還沒有紀錄＝常規的值當底（noSeed＝剛建立常規的那一刻，不重複算）。回傳有沒有寫入
  var ex=prRecOf(prU(),PR.pid,date)[id];if(!ex&&!noSeed)ex=prSeedRec(PR.pid,date,id);
  var rv=prApplyRv(id,ex,v);
  if(!rv)return false;
  if(rv.q===undefined)delete rv.q;
  prRecSet(PR.pid,date,id,rv);return true;
}
function prStageList(){   // 準計價名單裡目前有效的項目（照名單的順序）：[{id,k,q,txt}]（k／q＝要是納入常規的類型與數字）
  var ix=prIdx(),S=PR.stage||{};
  return Object.keys(S).filter(function(i){var r=S[i];return ix.by[i]&&!ix.by[i].stop&&r&&(r.q>0||r.a);})
    .map(function(i){var sp=prRtSpec(i,S[i]);return {id:i,k:sp.k,q:sp.q,txt:sp.txt};});
}
function prOpenStageDone(list){   // 轉移時「常規?」開著：勾選的項目一起確認頻率（每天／每 N 天／指定星期；單日＝把「常規?」關掉直接轉移）
  PR.m={batch:list,from:prPd(),until:'',on:prPd(),freq:'daily',every:2,dows:[],exists:false,noOnce:true};
  prRenderModal();
}
function prMSaveBatch(){   // 勾選的項目納入常規；這一天輪得到的順便記一筆（才看得到它們轉到「已記」）
  prMRead();var m=PR.m,L=m.batch,d=prPd();
  if(m.freq==='dows'&&!m.dows.length){prToast('請選至少一個星期');return;}
  if(m.until&&m.until<m.from){prToast('截止日不能早於開始日');return;}
  var rts={};
  prUpd(function(u){
    var p=u.pts[PR.pid]=u.pts[PR.pid]||{rt:[]};p.rt=p.rt||[];
    L.forEach(function(x){
      var rt={id:x.id,k:x.k,from:m.from,q:x.q};
      if(m.until)rt.until=m.until;
      if(m.freq==='every')rt.every=m.every;if(m.freq==='dows')rt.dows=m.dows.slice();
      p.rt=p.rt.filter(function(r){return r.id!==x.id;});p.rt.push(rt);rts[x.id]=rt;
    });
  });
  var n=0,moved={};
  PR._lkBusy=true;
  try{L.forEach(function(x){if(prSched(rts[x.id],d)&&prApplyVal(d,x.id,PR.stage[x.id],true)){n++;moved[x.id]=1;}});}finally{PR._lkBusy=false;}
  prStMove(moved,d);
  L.forEach(function(x){delete PR.stage[x.id];delete PR.stLk[x.id];delete PR.stOff[x.id];});
  PR.m=null;PR.rtOn=false;prRenderModal();
  prToast('已納入常規：'+L.length+' 項'+(n<L.length?'（'+(L.length-n)+' 項這天沒有排程，沒記在「已記」）':''));
  prKeep();prRender();
}
/* —— 細項（選擇計價的方式：已上處置✓／數量，頻率：單日／每天／每 N 天／指定星期） —— */
function prOpenRt(id){   // 編輯這位病人已有的常規（「這位病人的所有常規」點一項）；沒有常規就當新的（單日）
  var u=prU(),ex=prRt(u,PR.pid).filter(function(r){return r.id===id;})[0];
  if(!ex){prOpenItem(id);return;}
  PR.m={id:id,k:ex.k,q:ex.q||1,from:ex.from||PR.date,until:ex.until||'',on:PR.date,freq:(ex.dows&&ex.dows.length)?'dows':(ex.every>1?'every':'daily'),every:ex.every>1?ex.every:2,dows:(ex.dows||[]).slice(),exists:true};
  prRenderModal();
}
function prOpenDayItem(id,date){   // 核對清單（或「已記」）點一個項目：開「細項」各自調整。有常規→改常規本身；只有這天的紀錄→改這筆紀錄（取代，不是再加上去；也可以改成常規）
  var u=prU();
  var hasRt=prRt(u,PR.pid).some(function(r){return r.id===id;}),r=prRecOf(u,PR.pid,date)[id];
  if(!r){if(hasRt)prOpenRt(id);return;}   // 這天沒有紀錄、只靠常規帶出來 → 改常規本身
  PR.m={id:id,k:r.a?'auto':'qty',q:Math.max(1,prCnt(r)),n:(r.a&&r.n>0)?r.n:0,from:date,until:'',on:date,odate:date,freq:'once',every:2,dows:[],exists:false,edit:true,hasRt:hasRt};   // 這天有紀錄（畫面上顯示的是它）→ 改這筆紀錄
  prRenderModal();
}
function prOpenItem(id){   // 總清單／釘選／搜尋結果點一項：預設「單日」（記在目前這一天），要常規就改頻率
  var ex=prRt(prU(),PR.pid).filter(function(r){return r.id===id;})[0];
  PR.m={id:id,k:'auto',q:1,from:PR.date,until:'',on:PR.date,freq:'once',every:2,dows:[],exists:false,old:ex?prFreqText(ex):''};
  prRenderModal();
}
function prMFreqHtml(m){   // 頻率＋日期（單一項目的細項視窗、按「完成」的頻率視窗共用）。單日只選一天；其他有開始日／截止日。已存在的常規沒有「單日」
  var fs=((m.exists||m.noOnce)?[]:[['once','單日']]).concat([['daily','每天'],['every','每 N 天'],['dows','指定星期']]);
  var h='<div class="pr-lb">頻率</div><div class="pr-seg">'+fs.map(function(f){return '<button data-act="m-f" data-v="'+f[0]+'" class="'+(m.freq===f[0]?'on':'')+'">'+f[1]+'</button>';}).join('')+'</div>';
  if(m.freq==='once')return h+'<div class="pr-lb">日期</div><button class="pr-dtb" data-act="m-date" data-w="on"><span>'+prE(prMDW(m.on))+'　'+prE(m.on)+'</span><i>📅</i></button>';
  if(m.freq==='every')h+='<div class="pr-lb">每幾天一次（從開始日算起）</div><input type="number" inputmode="numeric" class="pr-in" id="prMe" value="'+m.every+'" min="2">';
  if(m.freq==='dows')h+='<div class="pr-dows">'+[1,2,3,4,5,6,0].map(function(d){return '<button data-act="m-dow" data-d="'+d+'" class="'+(m.dows.indexOf(d)>=0?'on':'')+'">'+PR_DN[d]+'</button>';}).join('')+'</div>';
  return h+'<div class="pr-lb">開始日</div><button class="pr-dtb" data-act="m-date" data-w="from"><span>'+prE(prMDW(m.from))+'　'+prE(m.from)+'</span><i>📅</i></button>'
    +'<div class="pr-lb">截止日（沒有就留空，會一直出現）</div><button class="pr-dtb'+(m.until?'':' empty')+'" data-act="m-date" data-w="until"><span>'+(m.until?prE(prMDW(m.until))+'　'+prE(m.until):'沒有截止日')+'</span><i>📅</i></button>';
}
function prRenderModal(){
  var box=document.getElementById('prModal');if(!box)return;
  var m=PR.m;if(!m){box.innerHTML='';return;}
  if(m.batch){   // 計價視窗按「完成」：準計價名單有項目 → 確認頻率
    box.innerHTML='<div class="pr-mask"></div><div class="pr-sheet" role="dialog" aria-label="確認頻率"><div class="pr-sh"><div class="pr-title"><b>🧾 確認頻率</b><small>勾選的 '+m.batch.length+' 項，一起納入常規</small></div><button class="pr-pclose" data-act="m-close" aria-label="關閉">✕</button></div><div class="pr-sb">'
      +'<div class="pr-lb" style="margin-top:2px">勾選的項目</div>'+m.batch.map(function(x){var it=prIdx().by[x.id]||{name:'（已刪除）'};var hv=prSched({from:m.from,until:m.until,every:m.freq==='every'?m.every:0,dows:m.freq==='dows'?m.dows:[]},prPd())?prCnt((prRecOf(prU(),PR.pid,prPd())||{})[x.id]):0;return '<div class="pr-bi"><span>'+prE(it.name)+(hv>0?'<em>這天已記 ×'+hv+'，會再加上去</em>':'')+'</span><small>'+prE(x.txt)+'</small></div>';}).join('')
      +prMFreqHtml(m)
      +'</div><div class="pr-sf"><button class="pr-btn" style="height:44px" data-act="m-close">取消</button><button class="pr-btn p" style="flex:1;height:44px" data-act="m-save">完成（'+m.batch.length+' 項）</button></div></div>';
    return;
  }
  var it=prIdx().by[m.id]||{name:'（已刪除）',code:''},once=(m.freq==='once');
  var h='<div class="pr-mask"></div><div class="pr-sheet" role="dialog" aria-label="細項"><div class="pr-sh"><div class="pr-title"><b>🧾 細項</b><small>選擇計價的方式</small></div><button class="pr-pclose" data-act="m-close" aria-label="關閉">✕</button></div><div class="pr-sb">'
    +'<div class="pr-ql" style="margin:4px 0 10px;font-size:16px">'+prE(it.name)+'<small style="display:block;font-weight:500;color:#94a3b8">'+prE(it.code)+'</small></div>'
    +'<div class="pr-lb">類型</div><div class="pr-seg"><button data-act="m-k" data-v="auto" class="'+(m.k==='auto'?'on':'')+'">已上處置(✓)</button><button data-act="m-k" data-v="qty" class="'+(m.k==='qty'?'on':'')+'">數量</button></div>';
  var ql=(m.k==='auto')?(once?'✓ 旁邊的數字（1＝只打 ✓）':'每次 ✓ 旁邊的數字（1＝只打 ✓）'):(once?'數量':'每次數量');
  h+='<div class="pr-lb">'+ql+'</div><input type="number" inputmode="numeric" class="pr-in" id="prMq" value="'+m.q+'" min="1">';
  if(m.edit&&once&&m.k==='auto')h+='<div class="pr-lb">另外再記的數量（✓＋數量並存；沒有就填 0）</div><input type="number" inputmode="numeric" class="pr-in" id="prMn" value="'+(m.n||0)+'" min="0">';
  h+=prMFreqHtml(m);
  if(m.edit&&once)h+='<div class="pr-hint" style="margin-top:8px">改這一筆紀錄（取代原本的，不是再加上去）。要變成常規，把頻率改成每天／每 N 天／指定星期。</div>';
  if(m.edit&&once&&m.hasRt)h+='<div class="pr-hint" style="margin-top:6px">這項另外還有常規。<button class="pr-lnk" data-act="m-torule">改常規本身 ›</button></div>';
  else if(once){var rec0=prRecOf(prU(),PR.pid,m.on)[m.id],ex0=rec0||prSeedRec(PR.pid,m.on,m.id);if(prTot(ex0)>0){   // 這天已有的值（紀錄，或還沒有紀錄時的常規）：這次會加上去
    var nv=prApplyRv(m.id,ex0,m.k==='qty'?{q:m.q}:{a:true,q:m.q});
    h+='<div class="pr-hint" style="margin-top:8px">'+(rec0?'這天已記 ':'這天的常規已有 ')+prE(prMarkTxt(m.id,ex0))+'，這次會再加上去，變成 '+prE(prMarkTxt(m.id,nv))+'。</div>';}}
  if(m.old&&!m.exists)h+='<div class="pr-hint" style="margin-top:8px">這位病人已有這項常規（'+prE(m.old)+'）。選「單日」只記這一天、不動常規；改選其他頻率儲存，會取代原本的常規。</div>';
  h+='</div><div class="pr-sf">'+(m.exists?'<button class="pr-btn" style="color:#dc2626;height:44px" data-act="m-del">移除常規</button>':'')+'<button class="pr-btn" style="height:44px" data-act="m-close">取消</button><button class="pr-btn p" style="flex:1;height:44px" data-act="m-save">儲存</button></div></div>';
  box.innerHTML=h;
}
function prMRead(){
  var m=PR.m;if(!m)return;var g=function(i){var e=document.getElementById(i);return e?e.value:null;};
  if(g('prMq')!==null)m.q=Math.max(1,Math.round(+g('prMq'))||1);
  if(g('prMn')!==null)m.n=Math.max(0,Math.round(+g('prMn'))||0);
  if(g('prMe')!==null)m.every=Math.max(2,+g('prMe')||2);
}
function prMSave(){
  if(PR.m&&PR.m.batch){prMSaveBatch();return;}
  prMRead();var m=PR.m,it=prIdx().by[m.id]||{name:''};
  if(m.freq==='once'&&m.edit){   // 改一筆已記的紀錄：取代（換日期＝搬到新日期）
    var nv=prSpecVal(m.k==='auto',m.q,m.id);if(m.k==='auto'&&!(nv.q>0)&&m.q>1)nv.q=m.q;
    if(m.k==='auto'&&m.n>0)nv={a:true,q:Math.max(1,m.q),n:m.n};   // ✓＋數量並存
    if(m.odate&&m.odate!==m.on)prRecSet(PR.pid,m.odate,m.id,null);
    prRecSet(PR.pid,m.on,m.id,nv);
    PR.m=null;prToast('已更新：'+it.name+' '+prMarkTxt(m.id,nv)+'（'+prMDW(m.on)+'）');prKeep();prRender();return;
  }
  if(m.freq==='once'){   // 單日：直接按那天記帳（不建立常規）
    var v=(m.k==='qty')?{q:m.q}:{a:true,q:m.q};
    if(!prApplyVal(m.on,m.id,v)){prToast('沒有內容可以記');return;}
    var rr=prRecOf(prU(),PR.pid,m.on)[m.id];
    PR.m=null;prToast('已記錄：'+it.name+' '+prMarkTxt(m.id,rr)+'（'+prMDW(m.on)+'）');prKeep();prRender();return;
  }
  if(m.freq==='dows'&&!m.dows.length){prToast('請選至少一個星期');return;}
  if(m.until&&m.until<m.from){prToast('截止日不能早於開始日');return;}
  var rt={id:m.id,k:m.k,from:m.from,q:m.q};
  if(m.until)rt.until=m.until;
  if(m.freq==='every')rt.every=m.every;if(m.freq==='dows')rt.dows=m.dows.slice();
  prUpd(function(u){var p=u.pts[PR.pid]=u.pts[PR.pid]||{rt:[]};p.rt=(p.rt||[]).filter(function(r){return r.id!==m.id;});p.rt.push(rt);});
  PR.m=null;prToast('已儲存常規');prKeep();prRender();
}
function prAddRt(ids){
  prUpd(function(u){
    var p=u.pts[PR.pid]=u.pts[PR.pid]||{rt:[]};p.rt=p.rt||[];
    ids.forEach(function(x){   // x＝項目 id，或 {id,qty}（常用按鈕的設定：數字＝每日數量／✓＋數字的數字；auto 或其他＝上處置）
      var id=x&&x.id?x.id:x,n=(x&&x.id&&+x.qty>0)?Math.round(+x.qty):0;
      if(p.rt.some(function(r){return r.id===id;}))return;
      var nr={id:id,k:'auto',from:PR.date};
      if(prCq(id))nr.q=n||1;else if(n>0){nr.k='qty';nr.q=n;}   // 固定計價的數字：✓＋數字的項目＝✓ 旁邊的數字；其他＝每日數量
      p.rt.push(nr);});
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
    folders:{prefix:'uf',get:function(){return prU().folders||[];},set:function(a){prUpd(function(u){u.folders=a;});},extra:prPubFolders},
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
    +prPrintCalHtml()
    +'<div class="pr-lb">要列印的病人（已選 '+PR.pr.sel.filter(function(k){return snap.some(function(x){return x.k===k;});}).length+' 位）</div>'
    +'<div class="pr-row" style="margin-bottom:8px"><button class="pr-btn" style="flex:1;height:40px" data-act="pall">全選（我的病人）</button><button class="pr-btn" style="flex:1;height:40px" data-act="pall-all">全選（全部住院）</button><button class="pr-btn" style="flex:1;height:40px" data-act="pnone">全不選</button></div>'
    +'<div class="pr-pgrid" id="prPG">'+snap.map(function(x){return prTile(x,!!on[x.k],(sm[x.k]?'':'dim')).replace('<div class="pr-pt','<div data-act="ptog" data-k="'+prE(x.k)+'" class="pr-pt')+'';}).join('')+'</div>'
    +'<div class="pr-hint" style="margin-top:6px">淡色的是你沒有選取的病人，也可以點選來印。</div>'
    ;
  prBody(h);
  prFoot('<button class="pr-btn p" style="flex:1;height:48px" data-act="pgo">產生預覽</button>');
}
function prSpecOpts(){var o=prSpecs(),sel=prSpecSel(),L=o.list.slice().sort(function(a,b){return (b.ts||0)-(a.ts||0);});
  return L.map(function(x){return '<option value="'+prE(x.id)+'"'+(sel&&sel.id===x.id?' selected':'')+'>'+prE(x.ver)+(x.id===o.cur?'（預設）':'')+'</option>';}).join('');}
function prPrintCalHtml(){
  var C=prCal(),sp=prSpecSel();
  return '<div class="pr-lb">列印方式</div><div class="pr-seg"><button data-act="cal-mode" data-v="over" class="'+(C.mode!=='full'?'on':'')+'">套印（用院方預印單，只印記號）</button><button data-act="cal-mode" data-v="full" class="'+(C.mode==='full'?'on':'')+'">整張重印（含表格）</button></div>'
   +'<label class="pr-chk"><input type="checkbox" data-cal="duplex"'+(C.duplex?' checked':'')+'> 雙面列印（只有背面有內容時，正面補空白面）</label>'
   +'<div class="pr-lb">底紙版本（院方換新版底紙時，選對應的版本）</div>'
   +(prSpecs().list.length?'<select class="pr-cs" style="width:100%;height:42px;font-size:15px" data-spec>'+prSpecOpts()+'</select>':'<div class="pr-hint">還沒有儲存過底紙版本，目前用預設值。到校正工具調好後存成版本，大家就都能選。</div>')
   +'<div class="pr-calsum"><span>'+(sp?'<b>'+prE(sp.ver)+'</b>　':'')+prE(prCalSummary())+'</span><button class="pr-btn" data-act="cal-open">開啟校正工具</button></div>';
}
function prPagePlan(start,duplex){   // 週一～四一組（正面：一/二、背面：三/四）、週五～日一組（正面：五/六、背面：日）；起始日之前的日期不印
  var dow=prDow(start),mon=prAdd(start,-((dow+6)%7)),g1=dow>=1&&dow<=4,b=g1?mon:prAdd(mon,4);
  var pairs=g1?[[0,1],[2,3]]:[[0,1],[2]],pages=[];
  pairs.forEach(function(pr,i){var ds=pr.map(function(k){return prAdd(b,k);}).filter(function(d){return d>=start;});
    pages.push({side:i?'b':'f',ds:ds});});
  if(!pages[1].ds.length)pages.pop();                       // 背面沒內容：不印
  if(!pages[0].ds.length&&!duplex)pages.shift();            // 正面沒內容：單面列印時略過；雙面列印要留一張空白面
  return pages;}
function prPagePlanText(){var C=prCal(),pg=prPagePlan(PR.date,C.duplex);
  return '每位病人 '+pg.length+' 張：'+pg.map(function(p){return (p.side==='b'?'背面 ':'正面 ')+(p.ds.length?p.ds.map(prMD2).join('、'):'（空白，不印）');}).join('；');}
function prWeekStart(date,grp){var dow=prDow(date),mon=prAdd(date,-((dow+6)%7));return grp==='wk1'?mon:prAdd(mon,4);}
function prTally(n){n=Math.round(+n)||0;return n<=0?'':(n<=5?['一','丅','下','止','正'][n-1]:String(n));}   // ≤5 用正字筆畫，>5 用數字
function prTicks(u,pid,date){   /* 這一天的計價單格子：常規當底、當天紀錄蓋上去（prDayVal）。✓ 的次數 1 只印 ✓、≥2 印 ✓2；數量 ≤5 印正字、>5 印數字；
     兩種並存印 ✓2+正字（例如常規是「數量」、當天又記了 ✓2）。常規以外的額外計價＝只看紀錄。 */
  var m={},sk={},rc=prRecOf(u,pid,date);
  prSchedList(u,pid,date).forEach(function(r){sk[r.id]=1;m[r.id]=prCellStr(prDayVal(r,rc[r.id]));});
  Object.keys(rc).forEach(function(id){if(sk[id])return;var s2=prCellStr(prDayVal(null,rc[id]));if(s2)m[id]=s2;});
  return m;}
function prSheetHtml(u,pid,d1,d2,side,P){
  var s=prSnapOf(pid)||{bed:pid};
  return prSheetRender({form:prForm(),bed:s.bed,d1:prMD2(d1),d2:d2?prMD2(d2):'',t1:prTicks(u,pid,d1),t2:d2?prTicks(u,pid,d2):{},P:P||prPrintParams(),side:side});
}
/* —— 底紙版本（共用規格）：每個版本＝版面尺寸＋校正值，存雲端 ward_pr_specs，大家共用；各電腦自己記「現在選哪個版本」與「套印／雙面」 —— */
var PR_SPEC_KEY='ward_pr_specs';
var PR_CAL_KEYS=['offX','offY','scX','scY','sepBack','bOffX','bOffY','ink','markPct'];    // 校正值
var PR_LAY_KEYS=['tblLeft','tblTop','rowH','colW','qtyW','codeW','bedX','bedY','dtX','dtY'];   // 版面尺寸（不同版本的底紙常常不一樣）
function prSpecs(){var o=null;try{o=JSON.parse(ls(PR_SPEC_KEY)||'null');}catch(e){}if(!o||!o.list)o={list:[],cur:''};return o;}
function prSpecSaveAll(o){lsSet(PR_SPEC_KEY,JSON.stringify(o));}
function prSpecSel(){var o=prSpecs(),id='';try{id=localStorage.getItem('local_pr_spec')||'';}catch(e){}
  var f=function(i){for(var k=0;k<o.list.length;k++)if(o.list[k].id===i)return o.list[k];return null;};
  return f(id)||f(o.cur)||null;}
function prSpecPick(id){try{localStorage.setItem('local_pr_spec',id||'');}catch(e){}}
function prSpecVals(sp){   // 該版本的 {cal,lay}；沒有版本時用預設值（舊的本機校正值當作起點）
  var cal={},lay={},D=PR_PRINT_DEF,leg={};
  if(!sp){try{leg=JSON.parse(localStorage.getItem('local_pr_cal')||'null')||{};}catch(e){}}
  PR_CAL_KEYS.forEach(function(k){cal[k]=sp&&sp.cal&&sp.cal[k]!==undefined?sp.cal[k]:(leg[k]!==undefined?leg[k]:D[k]);});
  PR_LAY_KEYS.forEach(function(k){lay[k]=sp&&sp.lay&&sp.lay[k]!==undefined?sp.lay[k]:D[k];});
  return {cal:cal,lay:lay};}
function prLocalOpt(){var o={mode:PR_PRINT_DEF.mode,duplex:PR_PRINT_DEF.duplex};
  try{var c=JSON.parse(localStorage.getItem('local_pr_cal')||'null');if(c){if(c.mode!==undefined)o.mode=c.mode;if(c.duplex!==undefined)o.duplex=c.duplex;}}catch(e){}return o;}
function prCal(){var v=prSpecVals(prSpecSel()),o=Object.assign({},v.cal),l=prLocalOpt();o.mode=l.mode;o.duplex=l.duplex;return o;}   // 目前生效的校正值＋本機選項
function prCalSave(o){var l=prLocalOpt();if(o.mode!==undefined)l.mode=o.mode;if(o.duplex!==undefined)l.duplex=o.duplex;try{localStorage.setItem('local_pr_cal',JSON.stringify(l));}catch(e){}}   // 只存本機選項（套印／雙面）
function prPrintParams(ov){var P=prClone(PR_PRINT_DEF);try{var o=JSON.parse(ls('ward_pr_print')||'null');if(o)Object.keys(o).forEach(function(k){P[k]=o[k];});}catch(e){}
  var v=ov||prSpecVals(prSpecSel());PR_LAY_KEYS.forEach(function(k){P[k]=v.lay[k];});PR_CAL_KEYS.forEach(function(k){P[k]=v.cal[k];});
  var l=prLocalOpt();P.mode=l.mode;P.duplex=l.duplex;return P;}
function prScanGet(side){try{return localStorage.getItem('local_pr_scan_'+side)||'';}catch(e){return '';}}
function prTestSheets(P){   // 校正測試頁：正面、背面各一張，表格線用紅色、四角十字
  var f=prForm(),t={};f.cols.forEach(function(c){var n=0;c.groups.forEach(function(g){(g.items||[]).forEach(function(it){if(n++<4)t[it.id]='✓';});});});
  var Q=Object.assign({},P,{mode:'over',grid:true}),d=prMD2(prToday());
  return ['f','b'].map(function(sd){return prSheetRender({form:f,bed:'測試',d1:d,d2:d,t1:t,t2:t,P:Q,side:sd});}).join('');
}
function prPrintPreview(test,ov){
  var u=prU(),snap=prSnap(),P=prPrintParams(ov),h='',nSheets=0,nP=0,sp=prSpecSel();
  if(test===true){h=prTestSheets(P);nSheets=2;nP=0;}
  else{
    var pids=snap.filter(function(x){return PR.pr.sel.indexOf(x.k)>=0;}).map(function(x){return x.k;});   // 依床號順序
    if(!pids.length){prToast('請先選擇要列印的病人');return;}
    var pages=prPagePlan(PR.date,P.duplex);nP=pids.length;
    pids.forEach(function(pid){pages.forEach(function(p){
      h+=p.ds.length?prSheetHtml(u,pid,p.ds[0],p.ds[1]||null,p.side,P):prSheetBlank();nSheets++;});});
  }
  var old=document.getElementById('prPrintRoot');if(old)old.remove();
  var r=document.createElement('div');r.id='prPrintRoot';r.className='pr-printroot'+(P.mode!=='full'?' showform':'');
  var scan={f:prScanGet('f'),b:prScanGet('b')};
  r.innerHTML='<style>'+prPrintCss(P)+'</style><div class="pr-pbar"><button class="pr-btn" data-pact="close">關閉</button><span class="pr-pinfo">'+(test===true?'校正測試頁（正面＋背面）':nP+' 位病人，共 '+nSheets+' 張')+'　'+(P.mode==='full'?'整張重印':'套印')+(test!==true&&sp?'　底紙：'+prE(sp.ver):'')+'</span><button class="pr-btn p" data-pact="print">列印</button></div>'
    +'<div class="pr-pbar2"><label><input type="checkbox" data-pact="showform"'+(P.mode!=='full'?' checked':'')+'> 預覽時顯示表格（不會印出）</label>'
    +'<label>疊上掃描圖：<button class="pr-btn" data-pact="scan" data-s="f">正面</button><button class="pr-btn" data-pact="scan" data-s="b">背面</button><input type="file" accept="image/*" id="prScanIn" style="display:none"></label>'
    +'<label>透明度 <input type="range" min="10" max="90" value="40" data-pact="op"></label><span class="pr-hint" style="margin:0">掃描圖只用來對位，不會印出</span></div>'
    +'<div class="pr-pwrap">'+h+'</div>';
  var curSide='f';
  function overlay(op){[].forEach.call(r.querySelectorAll('.prs'),function(sh){var old2=sh.querySelector('.prs-scan');if(old2)old2.remove();var u2=scan[sh.dataset.side||'f'];if(!u2)return;var im=document.createElement('img');im.className='prs-scan';im.src=u2;im.style.opacity=op;sh.appendChild(im);});}
  var op=0.4;
  r.addEventListener('click',function(e){var b=e.target.closest('[data-pact]');if(!b)return;var a2=b.dataset.pact;
    if(a2==='close')r.remove();else if(a2==='print')window.print();
    else if(a2==='scan'){curSide=b.dataset.s;document.getElementById('prScanIn').click();}});
  r.addEventListener('input',function(e){var t=e.target;if(t.dataset.pact==='op'){op=t.value/100;overlay(op);}});
  r.addEventListener('change',function(e){var t=e.target;
    if(t.dataset&&t.dataset.pact==='showform'){r.classList.toggle('showform',t.checked);return;}
    if(t.id==='prScanIn'&&t.files&&t.files[0]){prScanLoad(t.files[0],function(url){scan[curSide]=url;try{localStorage.setItem('local_pr_scan_'+curSide,url);}catch(e2){prToast('掃描圖太大，只在這次預覽使用');}overlay(op);});t.value='';}});
  document.body.appendChild(r);document.body.classList.add('pr-printing');
  prSheetFit(r,P);overlay(op);
  var obs=new MutationObserver(function(){if(!document.getElementById('prPrintRoot')){document.body.classList.remove('pr-printing');obs.disconnect();}});obs.observe(document.body,{childList:true});
}
function prScanLoad(file,cb){   // 掃描圖縮到寬 1400px 以內再存，省空間
  var fr=new FileReader();fr.onload=function(){var im=new Image();im.onload=function(){var k=Math.min(1,1400/im.width),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);cb(c.toDataURL('image/jpeg',0.8));};im.src=fr.result;};fr.readAsDataURL(file);}

/* ───────── 事件 ───────── */
function prOnInput(e){
  var t=e.target;
  if(t.id==='prQ'){if(e.isComposing)return;PR.q=t.value;prPopRes();return;}   // 輸入中文（注音）時不重畫，組字完成後才更新
  if(t.classList&&t.classList.contains('pr-sugq')){var A0=(t.closest&&t.closest('#prLink'))?(PR.lk&&PR.lk.A):PR.act;if(A0&&A0.out)A0.out[+t.dataset.i].qty=Math.max(0,+t.value||0);}
}
function prCalRead(t){var C={},k=t.dataset.cal;C[k]=t.checked;prCalSave(C);prKeep();prRender();}   // 套印／雙面：只存這台電腦
function prOnChange(e){
  var t=e.target;
  if(t.dataset&&t.dataset.cal){prCalRead(t);return;}
  if(t.dataset&&t.dataset.spec!==undefined){prSpecPick(t.value);prKeep();prRender();return;}
}
function prDateOf(a){var d=a.closest('[data-date]');return d?d.dataset.date:PR.date;}
function prBgRefresh(){   // 彈出視窗開著時，背景的病人頁也同步更新（不碰視窗本身，捲動位置保留）
  if(PR.screen!=='p')return;
  var bd=document.getElementById('prBody'),y=bd?bd.scrollTop:0;
  prRPatient();
  var nb=document.getElementById('prBody');if(nb)nb.scrollTop=y;
}
function prAfterRow(){if(PR.pop){prPopRes();prPopCart();prBgRefresh();}else{prKeep();prRender();}}
function prOnClick(e){
  var a=e.target.closest('[data-act]');if(!a||!PR.root||!PR.root.contains(a))return;
  var ds=a.dataset,act=ds.act,row=a.closest('[data-id]');
  PR._lkAllow=(act==='p'||act==='auto'||act==='chk-q'||act==='chk-ok'||act==='qn-p'||act==='ck-p');PR._lkPend=null;PR._lkPends=null;PR._stPends=null;   // 這幾種「使用者記一筆」的點擊才會觸發連動追問
  switch(act){
    case 'close':prClose();break;
    case 'acc':PR.shut[ds.k]=!PR.shut[ds.k];prKeep();prRender();break;
    case 'cmp':PR.cmp=(PR.cmp===PR.pid)?null:PR.pid;if(PR.cmp)PR.shut.rt=false;prKeep();prRender();break;
    case 'back-list':PR.screen='list';PR.sel=null;prRender();break;
    case 'back-mine':PR.screen='mine';PR.pid=null;PR.act=null;PR.pop=false;PR.fd=null;prStReset();prRender();break;
    case 'back-p':PR.screen='p';prRender();break;
    case 'back-print':PR.screen=PR.pid?'p':'mine';prRender();break;
    case 'user':hoSetUser(ds.n);PR.screen='list';PR.sel=null;prPrune();if(!prU().snap)prUpdateList(true);prRender();break;
    case 'upd':if(prUpdateList(false)!==false){PR.sel=null;prRender();}break;
    case 'go-mine':PR.screen='mine';prRender();break;
    case 'dprev':PR.date=prAdd(PR.date,-1);prKeep();prRender();break;
    case 'dnext':PR.date=prAdd(PR.date,1);prKeep();prRender();break;
    case 'dpick':prDpOpen('bar',PR.date,false);break;
    case 'dc-day':prDpPick(ds.d);break;
    case 'dc-today':prDpPick(prToday());break;
    case 'dc-clear':prDpPick('');break;
    case 'dc-close':PR.cl=null;prDpDraw();break;
    case 'dc-prev':prDpMove(-1,0);break;
    case 'dc-next':prDpMove(1,0);break;
    case 'dc-yprev':prDpMove(0,-1);break;
    case 'dc-ynext':prDpMove(0,1);break;
    case 'noop':break;
    case 'fd-open':PR.fd=ds.id;prPopFull();break;
    case 'fd-close':PR.fd=null;prPopFull();break;
    case 'm-date':prMRead();prDpOpen(ds.w,ds.w==='from'?PR.m.from:(ds.w==='on'?PR.m.on:PR.m.until),ds.w==='until');break;
    case 'pt':PR.pid=ds.k;PR.screen='p';PR.act=null;PR.q='';prRender();break;
    case 'pprev':case 'pnext':{var ml=prMineList(prU()),i=ml.indexOf(PR.pid)+(act==='pnext'?1:-1);if(ml[i]){PR.pid=ml[i];prRender();var bd=document.getElementById('prBody');if(bd)bd.scrollTop=0;}break;}
    case 'pop':PR.pop=true;PR.act=null;PR.fd=null;PR.q='';prStReset();prPopFull();try{if(window.matchMedia&&matchMedia('(pointer:fine)').matches){var qi=document.getElementById('prQ');if(qi)qi.focus({preventScroll:true});}}catch(_){}break;
    case 'pop-close':{var ns=prStageList().length;if(ns&&!confirm('準計價名單裡還有 '+ns+' 項還沒轉到「已記」，要放棄嗎？'))break;PR.pop=false;PR.act=null;PR.fd=null;prStReset();prKeep();prRender();break;}
    case 'pop-rt':{PR.rtOn=!PR.rtOn;var sw=document.getElementById('prPopRtSw');if(sw){sw.classList.toggle('on',!!PR.rtOn);sw.setAttribute('aria-checked',PR.rtOn?'true':'false');}break;}
    case 'xfer':prXfer();break;
    case 'pv-side':PR.pvSide=+ds.i;prPvRender();break;
    case 'pv-fit':PR.pvFit=(PR.pvFit==='page')?'w':'page';prPvRender();break;
    case 'm-torule':if(PR.m&&PR.m.id){var tid=PR.m.id;PR.m=null;prOpenRt(tid);}break;
    case 'stg-chk':if(row){var ci=row.dataset.id;if(PR.stOff[ci])delete PR.stOff[ci];else PR.stOff[ci]=1;prPopCart();}break;
    case 'stg-all':{var ai=prStageList().map(function(x){return x.id;}),allOn=ai.every(function(i){return !PR.stOff[i];});ai.forEach(function(i){if(allOn)PR.stOff[i]=1;else delete PR.stOff[i];});prPopCart();break;}
    case 'pd-open':prDpOpen('pd',prPd(),false);break;
    case 'day-edit':if(row)prOpenDayItem(row.dataset.id,prDateOf(a));break;
    case 'gtoggle':{var g=ds.g;PR.open[g]=(g==='fav'||g==='prep')?(PR.open[g]===false):!PR.open[g];prPopRes();break;}
    case 'p':case 'm':case 'auto':case 'pin':{
      var inS=!!a.closest('.pr-stg');
      if(row&&prRowClick(act,row.dataset.id,prDateOf(a),inS?PR.stage:null)!==false){if(inS||act==='pin'){if(PR.pop)prAfterCart();else{prKeep();prRender();}}else prAfterRow();}
      break;}
    case 'cart-add':case 'cart-ck':if(row){prCartAdd(row.dataset.id,'ck');prAfterCart();}break;
    case 'cart-qty':if(row){prCartAdd(row.dataset.id,'qty');prAfterCart();}break;
    case 'stg-x':if(row){prStSet(row.dataset.id,null,false);delete PR.stOff[row.dataset.id];prAfterCart();}break;
    case 'rec-x':if(row){prRecSet(PR.pid,prPd(),row.dataset.id,null);prAfterRow();}break;
    case 'rec-del':{prRecSet(PR.pid,prDateOf(a),row.dataset.id,null);prKeep();prRender();break;}
    case 'combo':{var c=prFindCombo(ds.id);if(c){PR.fd=null;PR.act={c:c,a:{qty:1},s:0,out:null};prPopFull();}break;}
    case 'mycombos':PR.pop=false;prStReset();PR.screen='combos';prRender();break;
    case 'wz-opt':case 'lk-opt':{
      var A=prWzS(act),qs=prVisQs(A.c,A.a),q=qs[A.s];
      if(q.type==='multi'){var arr=A.a[q.id]=A.a[q.id]||[],i=arr.indexOf(ds.v);if(i>=0)arr.splice(i,1);else arr.push(ds.v);a.classList.toggle('on');}
      else{A.a[q.id]=ds.v;A.s++;A.out=null;prWzDraw(act);}
      break;}
    case 'wz-next':case 'lk-next':{var A2=prWzS(act),q2=prVisQs(A2.c,A2.a)[A2.s],w=document.getElementById('prWn');if(w)A2.a[q2.id]=w.value;A2.s++;A2.out=null;prWzDraw(act);break;}
    case 'wz-back':case 'lk-back':{
      var A3=prWzS(act),isLk=act==='lk-back',noQ=!(A3.c.qs&&A3.c.qs.length);
      if(A3.out){A3.out=null;A3.s=Math.max(0,prVisQs(A3.c,A3.a).length-1);if(noQ){if(isLk){prLkSkip();break;}PR.act=null;}}
      else if(A3.s>0)A3.s--;
      else{if(isLk){prLkSkip();break;}PR.act=null;}
      prWzDraw(act);break;}
    case 'sug-auto':case 'lk-auto':{var o=prWzS(act).out[+ds.i];o.auto=!o.auto;a.classList.toggle('on',o.auto);var sq=a.parentNode.querySelector('.pr-sugq');if(sq)sq.style.visibility=o.auto?'hidden':'';break;}
    case 'wz-ok':prWzOk();break;
    case 'wz-date':prDpOpen('wz',prPd(),false);break;
    case 'wz-list':prWzList();break;
    case 'lk-ok':prLkOk();break;
    case 'lk-skip':prLkSkip();break;
    case 'lk-undo':{var uo=PR.lkUndo;if(uo){prLkUndo(uo,uo.id,false);PR.lkUndo=null;prToast('已復原連動加入的項目');prAfterRow();}var lt=document.getElementById('prLkToast');if(lt)lt.classList.remove('show');break;}
    case 'cm':{
      var cm=prChips().filter(function(x){return x.id===ds.id;})[0];if(!cm)break;
      var its=prChipItems(cm),have={},ids=its.map(function(i){return i.id;});prRt(prU(),PR.pid).forEach(function(r){have[r.id]=1;});
      var missing=its.filter(function(i){return !have[i.id];});
      if(!its.length){prToast('「'+cm.name+'」還沒有項目（系統管理 → 一整串設定）');break;}
      if(missing.length){
        var pc=prAskify({id:cm.id,name:cm.name,qs:[],rules:(cm.fixed||[]).filter(function(r){return missing.some(function(m){return m.id===r.item;});})});
        if(pc.qs.length){PR.lkq=[];PR.lk={A:{c:pc,a:{qty:1},s:0,out:null,date:PR.date,okTxt:'列入常規'},pd:{id:'',cnt:0,pid:PR.pid,date:PR.date},link:pc,rt:cm.name};prLkRender();break;}   // 有「詢問數量」：先問數量
        prAddRt(missing);prToast('已列入 '+missing.length+' 項常規');}
      else if(confirm('「'+cm.name+'」的 '+its.length+' 項常規都已列入。要從這位病人移除它們嗎？')){prUpd(function(u){var p=u.pts[PR.pid];if(p)p.rt=(p.rt||[]).filter(function(r){return ids.indexOf(r.id)<0;});});}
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
    case 'ck-p':case 'ck-m':case 'qn-p':case 'qn-m':{   // 列上 ✓／數量 各自的 −／＋（準計價名單、今天已記、核對清單共用）
      if(!row)break;var inS2=!!a.closest('.pr-stg');
      prCompStep(row.dataset.id,prDateOf(a),act.charAt(0)==='c'?'c':'n',act.slice(-1)==='p'?1:-1,inS2?PR.stage:null);
      if(inS2){if(PR.pop)prAfterCart();else{prKeep();prRender();}}else prAfterRow();
      break;}
    case 'chk-q':{var dq=prDateOf(a),idq=row.dataset.id;prRecSet(PR.pid,dq,idq,prApplyRv(idq,prRecOf(prU(),PR.pid,dq)[idq],{q:+ds.q||1}));prKeep();prRender();break;}   // 確認 ×N：跟這天已有的 ✓ 並存（✓2＋數量）
    case 'm-close':PR.m=null;prRenderModal();break;
    case 'm-k':prMRead();PR.m.k=ds.v;prRenderModal();break;
    case 'm-f':prMRead();PR.m.freq=ds.v;prRenderModal();break;
    case 'm-dow':{prMRead();var d=+ds.d,i3=PR.m.dows.indexOf(d);if(i3>=0)PR.m.dows.splice(i3,1);else PR.m.dows.push(d);prRenderModal();break;}
    case 'm-save':prMSave();break;
    case 'm-del':{var mid=PR.m.id;prUpd(function(u){var p=u.pts[PR.pid];if(p)p.rt=(p.rt||[]).filter(function(r){return r.id!==mid;});});PR.m=null;prKeep();prRender();break;}
    case 'print':PR.screen='print';PR.pr.grp='';PR.pr.sel=null;prRender();break;
    case 'pg':PR.pr.grp=ds.v;prKeep();prRender();break;
    case 'cal-mode':{var C=prCal();C.mode=ds.v;prCalSave(C);PR.pr.calOpen=true;prKeep();prRender();break;}
    case 'cal-open':prCalOpen();break;
    case 'pall':PR.pr.sel=prU().sel.slice();prKeep();prRender();break;
    case 'pall-all':PR.pr.sel=prSnap().map(function(x){return x.k;});prKeep();prRender();break;
    case 'pnone':PR.pr.sel=[];prKeep();prRender();break;
    case 'ptog':{var i4=PR.pr.sel.indexOf(ds.k);if(i4>=0)PR.pr.sel.splice(i4,1);else PR.pr.sel.push(ds.k);prKeep();prRender();break;}
    case 'pgo':prPrintPreview();break;
  }
  PR._lkAllow=false;
  if(PR._lkPend){var pd0=PR._lkPends||[PR._lkPend];PR._lkPend=null;PR._lkPends=null;prLkStart(pd0);}
  if(PR._stPends){var sp0=PR._stPends;PR._stPends=null;prLkStart(sp0);}   // 點項目放進準計價名單：馬上追問連動項目
}
