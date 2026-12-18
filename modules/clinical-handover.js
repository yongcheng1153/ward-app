/* modules/clinical-handover.js — 臨床區：交班單（手機優先、全螢幕）
   設計重點：
   1. 與 A 組完全斷開：床號就代表病人。護理師每班自己選負責的床號，看護（選「設定」裡的看護清單）、GCS、氧氣、約束、筆記都自己填。
   2. 每位使用者的資料存雲端（ward_ho_u_<名字>，手機與電腦同步）；本機只記這個裝置目前是誰。
   3. 重新選床號後，原本有資料但不在新名單裡的病人，會放到「對不上床位的病人」，可指定新床號或刪除。
   4. 「更換床號」：把這位病人的整份資料搬到另一張床。
   5. 手風琴兩區：基本資料（預設展開）、筆記（預設收合）。
   6. 快捷片語：可拖動浮動圓點，兩層選單，插入游標處。 */

var HO_U_PREFIX='ward_ho_u_';        // 雲端（同步 Firebase）：每位使用者一個 key＝{name,cur,sheets:[{id,title,ts,roster,data,dismiss}],phrases,hidePublic,fab}
var HO_CUR_USER='local_ho_user';     // 本機：這個裝置目前是誰（不同裝置可各自登入同一個人）
var HO_PUB_KEY='ward_ho_phrases';    // 公版片語（設定頁維護，會同步 Firebase）
var HO={
  root:null,cur:null,drawer:false,picker:false,paint:false,dragging:false,dragMode:null,lastDrag:null,
  open:{basic:true,mon:false,notes:false},
  m:null,            // 目前開啟的設定視窗 {type, s:{...}}
  menu:null,         // 快捷片語選單 {level:0|1, g:index, q:''}
  edit:false,        // 片語編輯器是否開啟
  editOpen:null,
  lastField:null,lastSel:null,saveTimer:null,fab:{x:null,y:null},toastTimer:null
};

/* ───────── 小工具 ───────── */
function hoEsc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function hoGet(k,def){try{var s=ls(k);return s?JSON.parse(s):def;}catch(e){return def;}}
function hoSet(k,v){lsSet(k,JSON.stringify(v));}
function hoNow(){var d=new Date();return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');}
function hoId(){return 'v'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);}
function hoNatCmp(a,b){return String(a||'').localeCompare(String(b||''),undefined,{numeric:true,sensitivity:'base'});}

/* ───────── 固定床位 ───────── */
// 床號寫法統一換成固定床位 id（B_BEDS 的 id，例如 A103-1）；對不上回傳 ''
function hoBedKey(str){
  var t=String(str||'').trim().toUpperCase().replace(/\s+/g,'');
  var m=t.match(/A?(\d{3})(?:-(\d+))?/);
  if(!m)return '';
  var room=parseInt(m[1],10);
  if(room===101||room===102)return 'A'+room;
  var id='A'+room+'-'+(m[2]!=null?parseInt(m[2],10):0);
  return B_BEDS.some(function(b){return b.id===id;})?id:'';
}
function hoBedIdx(id){var i=B_BEDS.findIndex(function(b){return b.id===id;});return i<0?999:i;}
var HO_ORPH='o:';   // 「對不上床位的病人」的代號：o:xxxx
function hoIsOrphan(pid){return String(pid).indexOf(HO_ORPH)===0;}
function hoHasContent(d){
  return !!(d&&((d.nurse&&d.nurse.trim())||(d.note&&d.note.trim())||d.gcs||d.o2||d.rest));
}

/* ───────── 使用者與交班單（依使用者分開，存雲端：手機、電腦都看得到） ───────── */
function hoUKey(name){return HO_U_PREFIX+encodeURIComponent(name).replace(/\./g,'%2E');} // Firebase key 不可含 . / # $ [ ]
function hoUserList(){
  var out=[];
  for(var i=0;i<localStorage.length;i++){
    var k=localStorage.key(i);
    if(k&&k.indexOf(HO_U_PREFIX)===0){try{out.push(decodeURIComponent(k.slice(HO_U_PREFIX.length)));}catch(e){}}
  }
  return out.sort(hoNatCmp);
}
function hoUserName(){var n=localStorage.getItem(HO_CUR_USER)||'';return n&&ls(hoUKey(n))?n:'';}
function hoUserObj(){var n=hoUserName();return n?hoGet(hoUKey(n),{}):{};}
function hoSaveUser(u){var n=hoUserName();if(n)hoSet(hoUKey(n),u);}
function hoUserPatch(patch){var u=hoUserObj();if(!hoUserName())return;Object.keys(patch).forEach(function(k){u[k]=patch[k];});hoSaveUser(u);}
function hoNewSheetObj(title,from){
  title=title||hoDefaultTitle();
  return {id:hoId(),title:title,ts:Date.now(),
    roster:from?JSON.parse(JSON.stringify(from.roster||[])):[],
    data:from?JSON.parse(JSON.stringify(from.data||{})):{},dismiss:{}};
}
function hoDefaultTitle(sheets){
  var d=new Date(),base=String(d.getMonth()+1).padStart(2,'0')+'/'+String(d.getDate()).padStart(2,'0');
  var used={};(sheets||[]).forEach(function(z){used[z.title]=1;});
  if(!used[base])return base;
  for(var n=1;n<500;n++){if(!used[base+'-'+n])return base+'-'+n;}
  return base+'-'+Date.now();
}
// 取得目前使用者的目前交班單；fn(null,user,sheet) 可修改並自動存檔
function hoSheet(fn){
  if(!hoUserName())return {roster:[],data:{},dismiss:{}};
  var u=hoUserObj();
  if(!u.sheets)u.sheets=[];
  var sh=u.sheets.find(function(z){return z.id===u.cur;});
  if(!sh){sh=u.sheets[u.sheets.length-1];if(!sh){sh=hoNewSheetObj(hoDefaultTitle(u.sheets));u.sheets.push(sh);}u.cur=sh.id;}
  if(fn){fn(null,u,sh);hoSaveUser(u);}
  return sh;
}

function hoRoster(){return hoSheet().roster||[];}
function hoSaveRoster(r){hoSheet(function(x,u,sh){sh.roster=r;});}
function hoInRoster(pid){return hoRoster().some(function(e){return String(e.pid)===String(pid);});}
function hoEntry(pid){return hoRoster().find(function(e){return String(e.pid)===String(pid);})||null;}
function hoStatus(e){return hoIsOrphan(e.pid)?{k:'orphan',label:'對不上床位'}:{k:'ok',label:''};}
function hoSortedRoster(){
  var ro=hoRoster();
  var beds=ro.filter(function(e){return !hoIsOrphan(e.pid);}).sort(function(a,b){return hoBedIdx(a.pid)-hoBedIdx(b.pid)||hoNatCmp(a.pid,b.pid);});
  return beds.concat(ro.filter(function(e){return hoIsOrphan(e.pid);}));
}
function hoLabelOf(e){return hoIsOrphan(e.pid)?('舊 '+(e.from||'—')):e.pid;}
function hoAddBed(bed){
  var r=hoRoster();
  if(r.some(function(x){return String(x.pid)===String(bed);}))return;
  r.push({pid:bed});hoSaveRoster(r);
}
function hoRemoveEntry(pid){hoSaveRoster(hoRoster().filter(function(e){return String(e.pid)!==String(pid);}));}
// 重新選完床號後：有資料但不在名單裡的床 → 歸入「對不上床位的病人」；沒資料的直接清掉
function hoSweepOrphans(){
  var moved=0;
  hoSheet(function(x,u,sh){
    var inR={};(sh.roster||[]).forEach(function(e){inR[String(e.pid)]=1;});
    if(!sh.data)sh.data={};
    Object.keys(sh.data).forEach(function(k){
      if(hoIsOrphan(k)||inR[k])return;
      var d=sh.data[k];
      if(hoHasContent(d)){
        var oid=HO_ORPH+hoId();
        sh.data[oid]=d;sh.roster.push({pid:oid,from:k});moved++;
      }
      delete sh.data[k];
    });
  });
  return moved;
}
// 舊版（綁 A 組病人 id）留下的名單，轉成以床號為準
function hoMigrate(){
  hoMigrateVitals();
  var ro=hoRoster();
  var old=ro.filter(function(e){return !hoIsOrphan(e.pid)&&!B_BEDS.some(function(b){return b.id===e.pid;});});
  if(!old.length)return;
  hoSheet(function(x,u,sh){
    if(!sh.data)sh.data={};
    var out=[];
    (sh.roster||[]).forEach(function(e){
      var pid=String(e.pid);
      if(hoIsOrphan(pid)||B_BEDS.some(function(b){return b.id===pid;})){out.push(e);return;}
      var bed=hoBedKey(e.bed||(pid.indexOf('bed:')===0?pid.slice(4):''));
      var d=sh.data[pid]||{};
      delete sh.data[pid];
      if(bed&&!out.some(function(z){return z.pid===bed;})&&!sh.data[bed]){sh.data[bed]=d;out.push({pid:bed});}
      else if(hoHasContent(d)){var oid=HO_ORPH+hoId();sh.data[oid]=d;out.push({pid:oid,from:e.bed||pid});}
    });
    sh.roster=out;
  });
}

/* ───────── 交班資料（綁床號；對不上床位的用 o:代號） ───────── */
function hoAllData(){return hoSheet().data||{};}
function hoD(pid){var a=hoAllData();return a[String(pid)]||{nurse:'',note:'',gcs:null,o2:null,rest:null};}
function hoSaveD(pid,d){hoSheet(function(x,u,sh){if(!sh.data)sh.data={};sh.data[String(pid)]=d;});}
function hoPatch(pid,patch){var d=hoD(pid);Object.keys(patch).forEach(function(k){d[k]=patch[k];});hoSaveD(pid,d);}

/* ───────── 摘要文字（沿用原型的規則） ───────── */
function hoO2Sum(o){
  if(!o||!o.mode)return '未輸入';
  if(o.mode==='RA'||o.mode==='NRM')return o.mode;
  var t=o.mode;
  if(o.mode==='N/C'){if(o.flow)t+=' '+o.flow+'L';if(o.hasHumidifier)t+='+潮濕瓶';return t;}
  if(o.fiO2)t+=' '+o.fiO2+'%';
  if(o.flow)t+=' '+o.flow+'L';
  return t;
}
function hoRestSum(r){
  if(!r)return '';
  if(r.none)return '無約束';
  if(r.methods){ // 選項與 A 組約束細項相同：約束方式可複選、預防原因單選
    var mt=r.methods.join('、');
    if(!mt&&!r.reason)return '';
    return (mt||'約束')+(r.reason?'（'+r.reason+'）':'');
  }
  var limbs=(r.limbs||[]).slice(),tools=r.tools||[],reasons=r.reasons||[];
  if(!limbs.length&&!tools.length&&!reasons.length)return '';
  var has=function(x){return limbs.indexOf(x)>=0;};
  var rm=function(arr){limbs=limbs.filter(function(l){return arr.indexOf(l)<0;});};
  if(has('左手')&&has('右手')&&has('左腳')&&has('右腳')){rm(['左手','右手','左腳','右腳']);limbs.unshift('四肢');}
  else{
    if(has('左手')&&has('右手')){rm(['左手','右手']);limbs.unshift('雙手');}
    if(has('左腳')&&has('右腳')){rm(['左腳','右腳']);limbs.unshift('雙腳');}
  }
  return (limbs.join('')+tools.join('')+' '+(reasons.length?'預防'+reasons.join(''):'')).trim();
}
function hoGcsSum(g){return g?('E'+(g.e||'_')+'V'+(g.v||'_')+'M'+(g.m||'_')):'E_V_M_';}
function hoRestShow(d){var t=hoRestSum(d.rest);return t||'未輸入';}

/* ───────── 預設片語 ───────── */
function hoDefaultPhrases(){
  return [
    {name:'同意書',items:[{label:'MRI',text:'MRI同意書'},{label:'CT',text:'CT同意書'},{label:'手術',text:'手術同意書'},{label:'輸血',text:'輸血同意書'},{label:'麻醉',text:'麻醉同意書'},{label:'侵入性檢查',text:'侵入性檢查同意書'}]},
    {name:'檢查',items:[{label:'抽血',text:'待抽血'},{label:'心電圖',text:'待做心電圖'},{label:'X光',text:'待照X光'},{label:'超音波',text:'待做超音波'},{label:'內視鏡',text:'待做內視鏡'},{label:'NPO',text:'NPO'}]},
    {name:'會診',items:[{label:'待會診',text:'待會診'},{label:'會診已回覆',text:'會診已回覆'},{label:'通知醫師',text:'已通知醫師'},{label:'待醫囑',text:'待醫囑'}]},
    {name:'交班提醒',items:[{label:'防跌',text:'注意跌倒'},{label:'意識',text:'觀察意識變化'},{label:'管路',text:'注意管路滑脫'},{label:'隔離',text:'接觸隔離'},{label:'家屬說明',text:'需與家屬說明'}]},
    {name:'給藥',items:[{label:'待給藥',text:'待給藥'},{label:'胰島素',text:'依血糖給予胰島素'},{label:'藥物調整',text:'藥物已調整'}]}
  ];
}
function hoPublicPhrases(){try{var x=ls(HO_PUB_KEY),p=x?JSON.parse(x):null;return Array.isArray(p)&&p.length?p:hoDefaultPhrases();}catch(e){return hoDefaultPhrases();}}
function hoPersonalPhrases(){return hoUserObj().phrases||[];}
// 選單看到的 = 個人片語（在前）＋公版片語（可在個人設定裡隱藏）
function hoPhrases(){
  var ok=function(g){g.items=(g.items||[]).filter(function(i){return (i.text||'').trim()||(i.label||'').trim();});return (g.name||'').trim()&&g.items.length;};
  var out=hoPersonalPhrases().map(function(g){return {name:g.name,items:g.items||[],mine:true};}).filter(ok);
  if(!hoUserObj().hidePublic)hoPublicPhrases().filter(ok).forEach(function(g){out.push(g);});
  return out;
}

/* ───────── 入口（由 clinical.js 的註冊表呼叫） ───────── */
CLINICAL_VIEWS.handover=function(box){
  box.innerHTML='';
  hoOpen();
};

function hoOpen(){
  var needUser=!hoUserName();
  if(!needUser){hoSheet(function(){});hoMigrate();}
  var uf=hoUserObj().fab;
  if(uf&&typeof uf.x==='number')HO.fab={x:uf.x,y:uf.y};
  var old=document.getElementById('hoRoot');if(old)old.remove();
  var root=document.createElement('div');
  root.id='hoRoot';root.className='ho-root';
  root.innerHTML='<div id="hoHeader" class="ho-header"></div>'
    +'<div id="hoBody" class="ho-body"></div>'
    +'<div id="hoDrawerWrap" class="ho-drawer-wrap"></div>'
    +'<div id="hoPicker" class="ho-layer" style="display:none"></div>'
    +'<div id="hoModal" class="ho-modal-wrap" style="display:none"></div>'
    +'<div id="hoEditor" class="ho-layer" style="display:none"></div>'
    +'<div id="hoPage" class="ho-layer" style="display:none"></div>'
    +'<div id="hoFab" class="ho-fab" style="display:none" aria-label="快捷片語"><span></span></div>'
    +'<div id="hoMenu" class="ho-menu" style="display:none"></div>'
    +'<div id="hoToast" class="ho-toast"></div>'
    +'<input type="file" id="hoImport" accept="application/json,.json" style="display:none">';
  document.body.appendChild(root);
  HO.root=root;HO.drawer=false;HO.picker=false;HO.m=null;HO.menu=null;HO.edit=false;
  // 目前病人：沿用上次，否則第一位
  var ro=hoSortedRoster();
  if(!HO.cur||!ro.some(function(e){return String(e.pid)===String(HO.cur);}))HO.cur=ro.length?ro[0].pid:null;
  hoBind();
  hoRender();
  if(needUser){hoShowUserPage(true);return;}
  if(!ro.length)hoOpenPicker();
}
function hoClose(){
  hoFlushNote();
  if(HO.root){HO.root.remove();HO.root=null;}
  document.removeEventListener('visibilitychange',hoOnVisible);
  if(typeof backToClinicalHome==='function')backToClinicalHome();
}
function hoOnVisible(){
  if(document.hidden){hoFlushNote();return;}
  if(HO.root)hoRender();
}

/* ───────── 繪製 ───────── */
function hoRender(){
  if(!HO.root)return;
  hoRenderHeader();hoRenderBody();hoRenderDrawer();hoRenderModal();hoRenderFab();
}
function hoCur(){var e=HO.cur?hoEntry(HO.cur):null;return e;}

function hoRenderHeader(){
  var e=hoCur(),st=e?hoStatus(e):null;
  var title='交班單',sub='';
  if(e){
    title=hoEsc(hoLabelOf(e));
    sub=st.k==='ok'?'':'<span class="ho-tag ho-tag-'+st.k+'">'+hoEsc(st.label)+'</span>';
  }
  var ro=hoSortedRoster(),idx=ro.findIndex(function(x){return String(x.pid)===String(HO.cur);});
  var nav=ro.length>1&&idx>=0;
  document.getElementById('hoHeader').innerHTML=
    '<button class="ho-ib" data-act="drawer" aria-label="我的病人">☰</button>'
    +'<div class="ho-title">'
      +'<button class="ho-ib ho-nav" data-act="prev"'+(nav?'':' disabled')+' aria-label="上一位">‹</button>'
      +'<button class="ho-title-main" data-act="drawer"><span class="ho-title-t">'+title+'</span>'+sub+'</button>'
      +'<button class="ho-ib ho-nav" data-act="next"'+(nav?'':' disabled')+' aria-label="下一位">›</button>'
    +'</div>'
    +'<button class="ho-ib" data-act="close" aria-label="離開交班單">✕</button>';
}

function hoAcc(key,icon,title,summary,inner){
  var open=!!HO.open[key];
  return '<section class="ho-acc'+(open?' open':'')+'">'
    +'<button class="ho-acc-h" data-act="acc" data-k="'+key+'"><span class="ho-acc-i">'+icon+'</span><span class="ho-acc-t">'+title+'</span>'
    +'<span class="ho-acc-s">'+(summary||'')+'</span><span class="ho-acc-a">'+(open?'▾':'▸')+'</span></button>'
    +(open?'<div class="ho-acc-b">'+inner+'</div>':'')
    +'</section>';
}

function hoRenderBody(){
  hoFlushNote(); // 重繪前先存筆記，避免輸入中的文字被舊資料蓋掉
  var body=document.getElementById('hoBody');
  var keepScroll=body.scrollTop;
  var e=hoCur();
  if(!e){
    body.innerHTML='<div class="ho-empty"><div style="font-size:44px">🩺</div>'
      +'<div class="ho-empty-t">還沒有選負責的床號</div>'
      +'<div class="ho-empty-s">選這一班你負責的床位，再自己填入病人資料</div>'
      +'<button class="ho-btn ho-btn-p" data-act="picker-open">選擇負責床號</button></div>';
    return;
  }
  var st=hoStatus(e),d=hoD(e.pid);
  var h='';
  if(st.k==='orphan')h+='<div class="ho-warn ho-warn-mv">這位病人原本在 <b>'+hoEsc(e.from||'—')+'</b>，但你重新選的床號裡沒有這張床。請指定新床號，或不需要時刪除。'
    +'<div class="ho-warn-a"><button class="ho-mini ho-mini-p" data-act="bed-move">指定床號</button><button class="ho-mini" data-act="orph-del">刪除這位</button></div></div>';

  // 基本資料（全部自己填）
  var rs=hoRestShow(d);
  var basic='<div class="ho-brow">'
    +'<button class="ho-bed" data-act="bed-move" aria-label="'+(st.k==='orphan'?'指定床號':'更換床號')+'"><b>'+hoEsc(hoLabelOf(e))+'</b><i>⇄</i></button>'
    +'<button class="ho-tile ho-t-gcs" data-act="tile" data-k="gcs"><span class="ho-tl">GCS</span><span class="ho-tv">'+hoEsc(hoGcsSum(d.gcs))+'</span></button>'
    +'<button class="ho-tile ho-t-o2" data-act="tile" data-k="o2"><span class="ho-tl">氧氣</span><span class="ho-tv">'+hoEsc(hoO2Sum(d.o2))+'</span></button>'
    +'<button class="ho-tile ho-t-nurse" data-act="tile" data-k="nurse"><span class="ho-tl">看護</span><span class="ho-tv">'+(d.nurse?hoEsc(d.nurse):'<em class="ho-none">—</em>')+'</span></button>'
    +'</div>'
    +'<button class="ho-tile ho-t-rest ho-rest-row" data-act="tile" data-k="rest"><span class="ho-tl">約束</span><span class="ho-tv">'+hoEsc(rs)+'</span></button>';
  h+=hoAcc('basic','📋','基本資料/狀態',HO.open.basic?'':hoEsc(hoGcsSum(d.gcs)+'　'+hoO2Sum(d.o2)),basic);

  // 筆記
  // 監測：點下去直接把要測的項目加到「交班內容」最上面（文字，可自己改）
  var mon='<div class="ho-hint3">點一下加到「交班內容」最上面，再點格子填數字</div><div class="ho-mgrid">'
    +HO_MON.map(function(m){return '<button class="ho-mbtn" data-act="mon" data-k="'+m.k+'">'+m.t+'</button>';}).join('')+'</div>';
  h+=hoAcc('mon','⏱️','監測','',mon);

  // 交班內容
  var notes='<div class="ho-symrow">'
    +hoSyms().map(function(x,i){return '<button class="ho-sym" data-act="sym" data-i="'+i+'">'+hoEsc(x)+'</button>';}).join('')
    +'<button class="ho-sym ho-sym-e" data-act="sym-edit" aria-label="調整符號">✎</button></div>'
    +'<div id="hoNote" class="ho-note" contenteditable="true" spellcheck="false" autocapitalize="off" autocorrect="off" data-ph="在此輸入交班內容…" data-empty="'+(d.note?'0':'1')+'" data-pid="'+hoEsc(e.pid)+'" data-dirty="0">'+hoNoteHtml(d.note)+'</div>';
  var vsum=(!HO.open.notes&&d.note)?'有內容':'';
  h+=hoAcc('notes','📝','交班內容',vsum,notes);

  body.innerHTML=h;
  body.scrollTop=keepScroll;
}
/* ───────── 側邊抽屜 ───────── */
function hoRenderDrawer(){
  var w=document.getElementById('hoDrawerWrap');
  if(!HO.drawer){w.className='ho-drawer-wrap';w.innerHTML='';return;}
  var ro=hoSortedRoster();
  var h='<div class="ho-backdrop" data-act="drawer-close"></div><aside class="ho-drawer">';
  h+='<div class="ho-dh"><div class="ho-dt">我的病人<span>'+ro.length+' 位</span></div><button class="ho-ib" data-act="drawer-close" aria-label="關閉">✕</button></div>';
  h+='<div class="ho-dl">';
  if(!ro.length)h+='<div class="ho-dempty">尚未選擇床號</div>';
  var orphHead=false;
  ro.forEach(function(e){
    var d=hoD(e.pid),orph=hoIsOrphan(e.pid);
    if(orph&&!orphHead){orphHead=true;h+='<div class="ho-dgroup">對不上床位的病人</div>';}
    h+='<button class="ho-di'+(String(e.pid)===String(HO.cur)?' on':'')+'" data-act="pick" data-pid="'+hoEsc(e.pid)+'">'
      +'<span class="ho-di-bed">'+hoEsc(hoLabelOf(e))+'</span>'
      +'<span class="ho-di-name">'+hoEsc(d.nurse?('看護：'+d.nurse):'')+'</span>'
      +(hoHasContent(d)?'<span class="ho-dot" title="已有資料"></span>':'')
      +'</button>';
  });
  h+='</div>';
  var sh=hoSheet();
  h+='<div class="ho-df">'
    +'<div class="ho-who"><button class="ho-who-b" data-act="user-page">👤 '+hoEsc(hoUserName())+' <small>切換</small></button>'
    +'<button class="ho-who-b" data-act="sheets">📄 '+hoEsc(sh.title||'')+' <small>紀錄</small></button></div>'
    +'<button class="ho-btn ho-btn-p" data-act="picker-open">＋ 重新選擇床號</button>'
    +'<button class="ho-btn" data-act="newshift">📋 新班次</button>'
    +'<div class="ho-df-row"><button class="ho-btn" data-act="phr-edit">✎ 個人片語</button><button class="ho-btn" data-act="export">⬇ 備份</button></div>'
    +'<button class="ho-btn" data-act="import">⬆ 匯入備份</button>'
    +'<button class="ho-btn ho-btn-g" data-act="close">← 回臨床區</button>'
    +'</div></aside>';
  w.className='ho-drawer-wrap open';
  w.innerHTML=h;
}

/* ───────── 選擇負責病人 ───────── */
function hoOpenPicker(){
  HO.picker=true;HO.drawer=false;hoRenderDrawer();
  var el=document.getElementById('hoPicker');el.style.display='flex';
  hoRenderPicker();
}
function hoRenderPicker(){
  var el=document.getElementById('hoPicker');
  var n=hoRoster().filter(function(e){return !hoIsOrphan(e.pid);}).length;
  var h='<div class="ho-ph"><div class="ho-pt">選擇負責床號<span id="hoPCount">已選 '+n+' 床</span></div>'
    +'<label class="ho-paint"><input type="checkbox" id="hoPaint"'+(HO.paint?' checked':'')+'> 滑動連選</label></div>'
    +'<div class="ho-pwrap"><div class="ho-pnote">點選你這一班負責的床。已有資料但這次沒選的病人，會放到「對不上床位的病人」。</div>'
    +'<div class="ho-pg'+(HO.paint?' paint':'')+'" id="hoPGrid">';
  var data=hoAllData();
  B_BEDS.forEach(function(b){
    var nm=hoHasContent(data[b.id])?'已填':'';
    h+='<div class="ho-pc'+(hoInRoster(b.id)?' on':'')+'" data-pcell="'+hoEsc(b.id)+'"><b>'+hoEsc(b.id)+'</b><span>'+(nm?hoEsc(nm):'&nbsp;')+'</span><i>✓</i></div>';
  });
  h+='</div></div><div class="ho-pf"><button class="ho-btn ho-btn-p ho-btn-lg" data-act="picker-done">完成</button></div>';
  el.innerHTML=h;
}
function hoTogglePick(key,mode){
  var inR=hoInRoster(key);
  if(mode==='add'&&inR)return;
  if(mode==='remove'&&!inR)return;
  if(inR)hoRemoveEntry(key);else hoAddBed(key);
  var c=document.querySelector('#hoPGrid [data-pcell="'+String(key).replace(/"/g,'')+'"]');
  if(c)c.classList.toggle('on',!inR);
  var cnt=document.getElementById('hoPCount');if(cnt)cnt.textContent='已選 '+hoRoster().filter(function(e){return !hoIsOrphan(e.pid);}).length+' 床';
}
function hoClosePicker(){
  var mv=hoSweepOrphans();
  HO.picker=false;
  document.getElementById('hoPicker').style.display='none';
  var ro=hoSortedRoster();
  if(!HO.cur||!ro.some(function(e){return String(e.pid)===String(HO.cur);}))HO.cur=ro.length?ro[0].pid:null;
  hoRender();
  if(mv)hoToast(mv+' 位病人對不上床位，已放到「對不上床位的病人」');
}

/* ───────── 設定視窗：GCS / 氧氣 / 約束 ───────── */
// 約束選項：與 A 組「約束—細項」視窗相同（modules/a-detail.js）
var HO_REST_METHODS=['L手','R手','L腳','R腳','四肢','手套','胸約','磁扣'];
var HO_REST_REASONS=['防跌倒','防拔管','協助治療','防自傷'];
var HO_O2={
  modes:['RA','N/C','V/M','S/M','潮濕瓶','NRM','HFNC','NIPPV'],
  nc:['1','2','3','4'],
  vmFi:['24','28','31','35','40','50'],vmFlow:['4','8','10','12'],
  smFlow:['6','7','8','9','10','15'],
  huFi:['31','35','40','50','70','100'],huFlow:['6','8','10','15']
};
var HO_SYMS_DEF=['(',')','↑','↓','→','+','-','*','/','?','%'];
function hoSyms(){var u=hoUserObj().syms;return (Array.isArray(u)&&u.length)?u:HO_SYMS_DEF.slice();}
function hoOpenModal(type){
  var e=hoCur();if(!e)return;
  HO.mFresh=true;  // 只有剛開啟時才做滑入動畫，之後點選項目只換內容
  var d=hoD(e.pid);
  if(type==='bed'){HO.m={type:'bed'};hoRenderModal();hoRenderFab();return;}
  if(type==='sym'){HO.m={type:'sym',s:{list:hoSyms().slice(),inp:''}};hoRenderModal();hoRenderFab();return;}
  if(type==='nurse'){HO.m={type:'nurse',s:{sel:String(d.nurse||'').split('、').filter(Boolean)}};hoRenderModal();hoRenderFab();return;}
  if(type==='gcs')HO.m={type:type,s:Object.assign({e:'4',v:'5',m:'6'},d.gcs||{})};
  if(type==='o2')HO.m={type:type,s:Object.assign({mode:'',flow:'',fiO2:'',hasHumidifier:false},d.o2||{})};
  if(type==='rest'){
    var r=d.rest&&!d.rest.none?d.rest:{};
    var ms=r.methods?r.methods.slice():(r.limbs||[]).concat(r.tools||[]);   // 舊格式自動轉換
    HO.m={type:type,s:{methods:ms,reason:r.reason||((r.reasons||[])[0]||''),none:!!(d.rest&&d.rest.none)}};
  }
  hoRenderModal();hoRenderFab();
}
function hoCloseModal(){HO.m=null;hoRenderModal();hoRenderFab();}
function hoOpt(cls,field,val,cur,label){
  return '<button class="ho-o'+(cls?' '+cls:'')+(cur===val?' on':'')+'" data-act="mo" data-f="'+field+'" data-v="'+hoEsc(val)+'">'+hoEsc(label||val)+'</button>';
}
function hoMulti(field,val,arr){
  return '<button class="ho-o'+(arr.indexOf(val)>=0?' on':'')+'" data-act="mt" data-f="'+field+'" data-v="'+hoEsc(val)+'">'+hoEsc(val)+'</button>';
}
function hoRenderModal(){
  var w=document.getElementById('hoModal');
  if(!HO.m){w.style.display='none';w.innerHTML='';return;}
  var oldMb=w.querySelector('.ho-mb'),keepTop=oldMb?oldMb.scrollTop:0;
  var m=HO.m,s=m.s,h='';
  var anim=!!HO.mFresh;HO.mFresh=false;
  if(m.type==='mon'){
    var cfg=HO_MON.find(function(x){return x.k===m.k;}),done=m.done||{};
    h+='<div class="ho-mh"><b>'+cfg.t+'</b><button class="ho-ib" data-act="m-close">✕</button></div><div class="ho-mb"><div class="ho-hint2">'+cfg.hint+'</div><div class="ho-og">';
    cfg.opts.forEach(function(o){h+='<button class="ho-o'+(done[o.v]?' on':'')+'" data-act="mon-go" data-k="'+m.k+'" data-v="'+hoEsc(o.v)+'">'+hoEsc(o.t)+(done[o.v]?(cfg.rep&&done[o.v]>1?' ×'+done[o.v]:' ✓'):'')+'</button>';});
    if(m.k==='bg')h+='<button class="ho-o'+(m.other?' on':'')+'" data-act="mon-other">其他時間'+(m.other?' ▾':'')+'</button>';
    h+='</div>';
    if(m.k==='bg'&&m.other){
      h+='<div class="ho-gl">其他時間（點整點）</div><div class="ho-hgrid">';
      for(var hh=1;hh<=24;hh++)h+='<button class="ho-o'+(done[String(hh)]?' on':'')+'" data-act="mon-go" data-k="bg" data-v="'+hh+'">'+hh+'</button>';
      h+='</div>';
    }
    h+='</div><div class="ho-mf"><button class="ho-btn ho-btn-p" data-act="m-close">關閉</button></div>';
    w.innerHTML='<div class="ho-mback" data-act="m-close"></div><div class="ho-sheet ho-sheet-mon'+(m.k==='bg'?' ho-sheet-mon-bg':'')+(anim?' ho-anim':'')+'">'+h+'</div>';
    w.style.display='block';var nb1=w.querySelector('.ho-mb');if(nb1)nb1.scrollTop=keepTop;return;
  }
  if(m.type==='bed'){
    var cure=hoCur(),dat=hoAllData(),inR={};hoRoster().forEach(function(x){inR[x.pid]=1;});
    h+='<div class="ho-mh"><b>選擇新床號</b><button class="ho-ib" data-act="m-close">✕</button></div><div class="ho-mb"><div class="ho-hint2">這位病人的全部資料會搬到你選的床。選到已有資料的床會先問你要不要覆蓋。</div><div class="ho-bgrid">';
    B_BEDS.forEach(function(b){var nm=hoHasContent(dat[b.id])?'有資料':'';h+='<button class="ho-o'+(cure&&cure.pid===b.id?' on':'')+(inR[b.id]?' ho-in-r':'')+'" data-act="bed-go" data-b="'+b.id+'"><span>'+b.id+'</span><small>'+hoEsc(nm)+'</small></button>';});
    h+='</div></div><div class="ho-mf"><button class="ho-btn" data-act="m-close">取消</button></div>';
    w.innerHTML='<div class="ho-mback" data-act="m-close"></div><div class="ho-sheet ho-sheet-'+m.type+(anim?' ho-anim':'')+'">'+h+'</div>';w.style.display='block';var nb0=w.querySelector('.ho-mb');if(nb0)nb0.scrollTop=keepTop;return;
  }
  if(m.type==='sym'){
    h+='<div class="ho-mh"><b>調整符號按鈕</b><button class="ho-ib" data-act="m-close">✕</button></div><div class="ho-mb"><div class="ho-hint2">這排按鈕就是交班內容上方的符號。◀ 往前移、✕ 刪除；下面可以新增（最多 6 個字，可以是 mmHg、→→ 這類）。</div><div class="ho-symed">';
    s.list.forEach(function(x,i){h+='<div class="ho-syme"><b>'+hoEsc(x)+'</b><span>'+(i>0?'<button data-act="sym-left" data-i="'+i+'" aria-label="往前移">◀</button>':'')+'<button data-act="sym-del" data-i="'+i+'" aria-label="刪除">✕</button></span></div>';});
    h+='</div><div class="ho-symadd"><input data-mi="inp" maxlength="6" placeholder="輸入要新增的符號" value="'+hoEsc(s.inp||'')+'" autocomplete="off"><button class="ho-btn ho-btn-p" data-act="sym-add">新增</button></div></div>';
    h+='<div class="ho-mf"><button class="ho-btn" data-act="sym-reset">還原預設</button><button class="ho-btn ho-btn-p" data-act="m-save">完成</button></div>';
  }
  if(m.type==='nurse'){
    var lst=getNurseList().slice();s.sel.forEach(function(x){if(lst.indexOf(x)<0)lst.push(x);});
    h+='<div class="ho-mh"><b>看護</b><button class="ho-ib" data-act="m-close">✕</button></div><div class="ho-mb"><div class="ho-hint2">清單來自「系統管理 → 看護選項清單」，可複選。</div><div class="ho-og">'+lst.map(function(o){return hoMulti('sel',o,s.sel);}).join('')+'</div></div>';
    h+='<div class="ho-mf"><button class="ho-btn" data-act="m-clear">清除</button><button class="ho-btn ho-btn-p" data-act="m-save">確認</button></div>';
  }
  if(m.type==='gcs'){
    h+='<div class="ho-mh"><b>GCS 昏迷指數</b><button class="ho-ib" data-act="m-close">✕</button></div><div class="ho-mb">';
    [['E','e',['C','1','2','3','4']],['V','v',['T','A','1','2','3','4','5']],['M','m',['1','2','3','4','5','6']]].forEach(function(r){
      h+='<div class="ho-mrow"><span class="ho-ml">'+r[0]+'</span><div class="ho-og">'+r[2].map(function(o){return hoOpt('',r[1],o,s[r[1]]);}).join('')+'</div></div>';
    });
    h+='<div class="ho-gsum">E'+hoEsc(s.e)+' V'+hoEsc(s.v)+' M'+hoEsc(s.m)+'</div></div>';
    h+='<div class="ho-mf"><button class="ho-btn" data-act="m-clear">清除</button><button class="ho-btn ho-btn-p" data-act="m-save">確認</button></div>';
  }
  if(m.type==='o2'){
    h+='<div class="ho-mh"><b>氧氣設定</b><button class="ho-ib" data-act="m-close">✕</button></div><div class="ho-mb ho-o2">';
    h+='<div class="ho-o2m">'+HO_O2.modes.map(function(o){return hoOpt('',  'mode',o,s.mode);}).join('')+'</div><div class="ho-o2c">';
    var grp=function(title,field,arr,cur){return '<div class="ho-gl">'+title+'</div><div class="ho-og">'+arr.map(function(o){return hoOpt('',field,o,cur);}).join('')+'</div>';};
    if(!s.mode)h+='<div class="ho-hint">請先選擇模式</div>';
    else if(s.mode==='RA')h+='<div class="ho-hint">Room Air，不需設定</div>';
    else if(s.mode==='NRM')h+='<div class="ho-hint">Non-Rebreathing Mask<br>不需設定數值</div>';
    else if(s.mode==='N/C'){
      h+=grp('Flow (L/min)','flow',HO_O2.nc,s.flow);
      h+='<button class="ho-o ho-wide'+(s.hasHumidifier?' on':'')+'" data-act="mhum">'+(s.hasHumidifier?'☑':'☐')+' 加潮濕瓶</button>';
    }
    else if(s.mode==='V/M'){h+=grp('FiO2 (%)','fiO2',HO_O2.vmFi,s.fiO2)+grp('Flow (L/min)','flow',HO_O2.vmFlow,s.flow);}
    else if(s.mode==='S/M'){h+=grp('Flow (L/min)','flow',HO_O2.smFlow,s.flow);}
    else if(s.mode==='潮濕瓶'){h+=grp('FiO2 (%)','fiO2',HO_O2.huFi,s.fiO2)+grp('Flow (L/min)','flow',HO_O2.huFlow,s.flow);}
    else {
      h+='<div class="ho-gl">FiO2 (%)</div><input class="ho-in" type="number" inputmode="decimal" data-mi="fiO2" value="'+hoEsc(s.fiO2)+'" placeholder="%">'
        +'<div class="ho-gl">Flow (L/min)</div><input class="ho-in" type="number" inputmode="decimal" data-mi="flow" value="'+hoEsc(s.flow)+'" placeholder="L/min">';
    }
    h+='</div></div><div class="ho-mf"><button class="ho-btn" data-act="m-clear">清除</button><button class="ho-btn ho-btn-p" data-act="m-save">確認</button></div>';
  }
  if(m.type==='rest'){
    h+='<div class="ho-mh"><b>約束設定</b><button class="ho-ib" data-act="m-close">✕</button></div><div class="ho-mb">';
    h+='<button class="ho-o ho-wide'+(s.none?' on':'')+'" data-act="mnone">'+(s.none?'☑':'☐')+' 無約束</button>';
    if(!s.none){
      h+='<div class="ho-gl">約束方式（可複選）</div><div class="ho-og">'+HO_REST_METHODS.map(function(o){return hoMulti('methods',o,s.methods);}).join('')+'</div>';
      h+='<div class="ho-gl">預防原因</div><div class="ho-og">'+HO_REST_REASONS.map(function(o){return '<button class="ho-o'+(s.reason===o?' on':'')+'" data-act="mr" data-v="'+o+'">'+o+'</button>';}).join('')+'</div>';
    }
    h+='<div class="ho-gsum">'+hoEsc(hoRestSum(s.none?{none:true}:s)||'（未選）')+'</div></div>';
    h+='<div class="ho-mf"><button class="ho-btn" data-act="m-clear">清除</button><button class="ho-btn ho-btn-p" data-act="m-save">確認</button></div>';
  }
  w.innerHTML='<div class="ho-mback" data-act="m-close"></div><div class="ho-sheet ho-sheet-'+m.type+(anim?' ho-anim':'')+'">'+h+'</div>';
  w.style.display='block';
  var nb=w.querySelector('.ho-mb');if(nb)nb.scrollTop=keepTop;
}
function hoModalSave(){
  var e=hoCur();if(!e||!HO.m)return;
  var m=HO.m,s=m.s;
  if(m.type==='sym'){hoUserPatch({syms:s.list.slice()});}
  if(m.type==='nurse')hoPatch(e.pid,{nurse:s.sel.join('、')});
  if(m.type==='gcs')hoPatch(e.pid,{gcs:{e:s.e,v:s.v,m:s.m}});
  if(m.type==='o2'){
    if(!s.mode){hoPatch(e.pid,{o2:null});}
    else hoPatch(e.pid,{o2:{mode:s.mode,
      flow:(s.mode==='NRM'||s.mode==='RA')?'':s.flow,
      fiO2:(s.mode==='N/C'||s.mode==='S/M'||s.mode==='NRM'||s.mode==='RA')?'':s.fiO2,
      hasHumidifier:s.mode==='N/C'?!!s.hasHumidifier:false}});
  }
  if(m.type==='rest'){
    if(s.none)hoPatch(e.pid,{rest:{none:true}});
    else if(!s.methods.length&&!s.reason)hoPatch(e.pid,{rest:null});
    else hoPatch(e.pid,{rest:{methods:s.methods,reason:s.reason}});
  }
  hoCloseModal();hoRenderBody();hoRenderHeader();
}

/* ───────── 筆記儲存 ───────── */
function hoFlushNote(){
  if(HO.saveTimer){clearTimeout(HO.saveTimer);HO.saveTimer=null;}
  var ta=document.getElementById('hoNote');
  if(ta&&ta.dataset.pid&&ta.dataset.dirty==='1'){ // 只存「屬於這位病人、且確實被修改過」的文字
    var d=hoD(ta.dataset.pid),tx=hoNoteText(ta);if((d.note||'')!==tx){d.note=tx;hoSaveD(ta.dataset.pid,d);}
    ta.dataset.dirty='0';
  }
}
/* ───────── 交班內容編輯器：文字裡的「__」會變成可直接填數字的格子 ───────── */
var HO_CELL='<span class="ho-fw" contenteditable="false"><input class="ho-cell" inputmode="decimal" enterkeyhint="next" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="填入數值"></span>';
function hoNoteHtml(text){
  return String(text||'').split('\n').map(function(l){
    return l===''?'<div><br></div>':'<div>'+l.split('__').map(hoEsc).join(HO_CELL)+'</div>';
  }).join('');
}
// 把編輯器內容轉回純文字：空格子＝「__」，填了數字就是那個數字
function hoNoteText(root){
  var out='';
  (function w(n){
    for(var c=n.firstChild;c;c=c.nextSibling){
      if(c.nodeType===3){out+=c.nodeValue.replace(/\u200b/g,'');}
      else if(c.nodeType===1){
        if(c.classList.contains('ho-fw')){var i=c.querySelector('input'),v=i?i.value.trim():'';out+=v===''?'__':v;}
        else if(c.nodeName==='BR'){var nx=c.nextSibling;if(nx&&!(nx.nodeType===3&&nx.nodeValue===''))out+='\n';}
        else if(c.nodeName==='DIV'||c.nodeName==='P'){if(out!==''||c.previousSibling)out+='\n';w(c);}
        else w(c);
      }
    }
  })(root);
  return out;
}
function hoCellify(ed){
  var w=document.createTreeWalker(ed,NodeFilter.SHOW_TEXT,null),list=[],n;
  while((n=w.nextNode())){if(n.nodeValue.indexOf('__')>=0&&!(n.parentNode.closest&&n.parentNode.closest('.ho-fw')))list.push(n);}
  list.forEach(function(t){
    var frag=document.createDocumentFragment();
    t.nodeValue.split('__').forEach(function(sv,i){
      if(i){var tmp=document.createElement('div');tmp.innerHTML=HO_CELL;frag.appendChild(tmp.firstChild);}
      if(sv)frag.appendChild(document.createTextNode(sv));
    });
    t.parentNode.replaceChild(frag,t);
  });
}
function hoNoteSel(){
  var ed=document.getElementById('hoNote'),sel=window.getSelection();
  if(!ed||!sel||!sel.rangeCount)return;
  var r=sel.getRangeAt(0),a=r.startContainer,el=a.nodeType===1?a:a.parentNode;
  if(ed.contains(a)&&ed.contains(r.endContainer)&&!(el.closest&&el.closest('.ho-fw')))HO.lastRange=r.cloneRange();
}
function hoNoteEndRange(ed){
  var r=document.createRange(),ld=ed.lastElementChild;
  if(!ld){r.selectNodeContents(ed);r.collapse(false);return r;}
  if(ld.childNodes.length===1&&ld.firstChild.nodeName==='BR'){r.setStart(ld,0);r.collapse(true);return r;}
  r.selectNodeContents(ld);r.collapse(false);return r;
}

function hoNoteInput(){
  var ta=document.getElementById('hoNote');if(!ta||!HO.cur)return;
  ta.dataset.dirty='1';ta.dataset.empty=hoNoteText(ta).trim()===''?'1':'0';
  if(HO.saveTimer)clearTimeout(HO.saveTimer);
  HO.saveTimer=setTimeout(hoFlushNote,300);
}

/* ───────── Toast ───────── */
function hoToast(msg){
  var t=document.getElementById('hoToast');if(!t)return;
  t.textContent=msg;t.classList.add('show');
  clearTimeout(HO.toastTimer);HO.toastTimer=setTimeout(function(){t.classList.remove('show');},2200);
}

/* ───────── 新班次／備份 ───────── */
function hoNewShift(){
  showConfirm('「新班次」會把目前這份交班單複製成一份新的（內容一樣，讓你接著修改）。\n目前這份會留在「交班單紀錄」，需要時可以回去看。',function(ok){
    if(!ok)return;
    hoFlushNote();
    hoSheet(function(x,u,sh){
      var n=hoNewSheetObj(hoDefaultTitle(u.sheets),sh);
      u.sheets.push(n);u.cur=n.id;
    });
    
    var sorted=hoSortedRoster();HO.cur=sorted.length?sorted[0].pid:null;
    HO.drawer=false;hoRender();hoToast('已建立新班次（舊的在「交班單紀錄」）');
  },'建立');
}
function hoExport(){
  hoFlushNote();
  var u=hoUserObj();
  var obj={v:2,ts:new Date().toISOString(),user:hoUserName(),sheets:u.sheets||[],phrases:u.phrases||[]};
  var blob=new Blob([JSON.stringify(obj)],{type:'application/json'});
  var a=document.createElement('a'),d=new Date();
  a.href=URL.createObjectURL(blob);
  a.download='交班單備份_'+hoUserName()+'_'+d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0')+'.json';
  document.body.appendChild(a);a.click();document.body.removeChild(a);
  setTimeout(function(){URL.revokeObjectURL(a.href);},1000);
  hoToast('已下載備份檔');
}
function hoImportFile(file){
  var rd=new FileReader();
  rd.onload=function(){
    try{
      var o=JSON.parse(rd.result);
      if(!o||o.v!==2||!Array.isArray(o.sheets))throw new Error('bad');
      showConfirm('把備份檔中的 '+o.sheets.length+' 份交班單加入「'+hoUserName()+'」的紀錄？（不會覆蓋現有的）',function(ok){
        if(!ok)return;
        hoSheet(function(x,u,sh){
          o.sheets.forEach(function(z){z.id=hoId();u.sheets.push(z);});
          if(Array.isArray(o.phrases)&&o.phrases.length&&!(u.phrases||[]).length)u.phrases=o.phrases;
        });
        HO.drawer=false;hoRender();hoToast('已匯入到交班單紀錄');
      },'匯入');
    }catch(e){showAlert('⚠️ 這不是有效的交班單備份檔');}
  };
  rd.readAsText(file);
}

/* ───────── 使用者／交班單紀錄頁 ───────── */
function hoPage(html){var el=document.getElementById('hoPage');el.innerHTML=html;el.style.display='flex';}
function hoPageClose(){var el=document.getElementById('hoPage');el.style.display='none';el.innerHTML='';HO.page=null;}
function hoShowUserPage(force){
  HO.page='user';
  var names=hoUserList(),curName=hoUserName();
  var h='<div class="ho-ph"><div class="ho-pt">你是誰？</div></div><div class="ho-eb">'
    +'<div class="ho-hint2">點選你的名字即可。交班單、片語依使用者分開，手機與電腦同步。</div>';
  if(!names.length)h+='<div class="ho-dempty">還沒有任何使用者<br>請管理員到「系統管理 → 交班單使用者」新增</div>';
  h+='<div class="ho-ugrid">';
  names.forEach(function(n){h+='<button class="ho-un'+(n===curName?' on':'')+'" data-act="user-pick" data-n="'+hoEsc(n)+'" title="'+hoEsc(n)+'">'+hoEsc(n)+'</button>';});
  h+='</div>';
  h+='</div><div class="ho-pf"><button class="ho-btn ho-btn-lg" data-act="'+(force?'close':'page-close')+'">'+(force?'← 回臨床區':'取消')+'</button></div>';
  hoPage(h);
}
function hoSetUser(name){
  name=String(name||'').trim();if(!name)return false;
  hoFlushNote();
  if(!ls(hoUKey(name)))hoSet(hoUKey(name),{name:name,cur:'',sheets:[],phrases:[],hidePublic:false});
  localStorage.setItem(HO_CUR_USER,name);
  hoSheet(function(){});   // 確保至少有一份交班單
  var uf=hoUserObj().fab;HO.fab=(uf&&typeof uf.x==='number')?{x:uf.x,y:uf.y}:{x:null,y:null};
  var s=hoSortedRoster();HO.cur=s.length?s[0].pid:null;
  return true;
}
function hoShowSheets(){
  HO.page='sheets';
  var u=hoUserObj(),list=(u.sheets||[]).slice().reverse();
  var h='<div class="ho-ph"><div class="ho-pt">交班單紀錄<span>'+hoEsc(hoUserName())+'</span></div></div><div class="ho-eb">'
    +'<div class="ho-hint2">每次「新班次」都會留下一份。點「開啟」可回頭查看或繼續編輯那一份。</div>';
  list.forEach(function(z){
    var on=z.id===u.cur,n=(z.roster||[]).length;
    h+='<div class="ho-sh'+(on?' on':'')+'"><input class="ho-in ho-sh-t" data-sh="'+hoEsc(z.id)+'" value="'+hoEsc(z.title)+'" aria-label="名稱">'
      +'<div class="ho-sh-m">'+hoEsc(new Date(z.ts).toLocaleString('zh-TW',{hour12:false}))+'　'+n+' 位病人'+(on?'　<b>目前使用中</b>':'')+'</div>'
      +'<div class="ho-sh-a">'+(on?'':'<button class="ho-mini ho-mini-p" data-act="sheet-open" data-id="'+hoEsc(z.id)+'">開啟</button>')
      +'<button class="ho-mini" data-act="sheet-del" data-id="'+hoEsc(z.id)+'">刪除</button></div></div>';
  });
  h+='</div><div class="ho-pf"><button class="ho-btn ho-btn-p ho-btn-lg" data-act="page-close">完成</button></div>';
  hoPage(h);
}

/* ───────── 快捷片語：浮動圓點 ───────── */
function hoRenderFab(){
  var f=document.getElementById('hoFab');if(!f)return;
  var show=HO.open.notes&&HO.cur&&!HO.picker&&!HO.m&&!HO.drawer&&!HO.edit;
  f.style.display=show?'block':'none';
  if(!show){hoCloseMenu();return;}
  var W=window.innerWidth,H=window.innerHeight,S=52;
  if(HO.fab.x==null){HO.fab={x:W-S-14,y:Math.round(H*0.55)};}
  HO.fab.x=Math.max(6,Math.min(W-S-6,HO.fab.x));
  HO.fab.y=Math.max(60,Math.min(H-S-6,HO.fab.y));
  f.style.left=HO.fab.x+'px';f.style.top=HO.fab.y+'px';
}
function hoCloseMenu(){HO.menu=null;var m=document.getElementById('hoMenu');if(m){m.style.display='none';m.innerHTML='';}}
function hoToggleMenu(){
  if(HO.menu){hoCloseMenu();return;}
  HO.menu={level:0,g:null,q:'',view:hoUserObj().mview==='list'?'list':'wheel',sel:0,gsel:0};hoRenderMenu();
}
function hoRenderMenu(){
  var m=document.getElementById('hoMenu');if(!m||!HO.menu)return;
  if(HO.menu.view!=='list'){hoRenderWheel(m);return;}
  m.className='ho-menu';m.style.cssText='';
  var ph=hoPhrases(),q=HO.menu.q.trim().toLowerCase(),h='';
  h+='<div class="ho-mnh">'
    +(HO.menu.level===1&&!q?'<button class="ho-mnb" data-act="fab-back">‹ '+hoEsc(ph[HO.menu.g].name)+'</button>':'<div class="ho-mnt">快捷片語</div>')
    +'<button class="ho-mnv" data-act="fab-view" data-v="wheel">◎ 轉盤</button><button class="ho-mnx" data-act="fab-close" aria-label="關閉">✕</button></div>';
  h+='<input id="hoMenuQ" class="ho-mq" type="search" placeholder="搜尋片語…" value="'+hoEsc(HO.menu.q)+'" autocomplete="off">';
  h+='<div class="ho-mnl">';
  if(q){
    var any=false;
    ph.forEach(function(g,gi){g.items.forEach(function(it,ii){
      if((g.name+it.label+it.text).toLowerCase().indexOf(q)<0)return;
      any=true;
      h+='<button class="ho-mni" data-act="fab-pick" data-g="'+gi+'" data-i="'+ii+'"><span>'+hoEsc(it.label)+'</span><small>'+hoEsc(g.name)+'</small></button>';
    });});
    if(!any)h+='<div class="ho-dempty">找不到符合的片語</div>';
  } else if(HO.menu.level===0){
    ph.forEach(function(g,gi){h+='<button class="ho-mni" data-act="fab-group" data-g="'+gi+'"><span>'+hoEsc(g.name)+'</span><small>'+g.items.length+' ›</small></button>';});
  } else {
    var g=ph[HO.menu.g];
    g.items.forEach(function(it,ii){h+='<button class="ho-mni" data-act="fab-pick" data-g="'+HO.menu.g+'" data-i="'+ii+'"><span>'+hoEsc(it.label)+'</span><small>'+hoEsc(it.text)+'</small></button>';});
  }
  h+='</div><button class="ho-mne" data-act="phr-edit">✎ 編輯片語</button>';
  m.innerHTML=h;m.style.display='block';
  // 定位：靠近圓點，並限制在畫面內
  var W=window.innerWidth,H=window.innerHeight,mw=Math.min(300,W-20);
  m.style.width=mw+'px';
  var left=Math.max(10,Math.min(W-mw-10,HO.fab.x+26-mw/2));
  var below=HO.fab.y<H/2;
  m.style.left=left+'px';
  if(below){m.style.top=(HO.fab.y+60)+'px';m.style.bottom='auto';m.style.maxHeight=(H-HO.fab.y-70)+'px';}
  else{m.style.bottom=(H-HO.fab.y+8)+'px';m.style.top='auto';m.style.maxHeight=(HO.fab.y-16)+'px';}
}
/* ───────── 轉盤式片語選單（右側半圓，像相機焦距轉盤） ───────── */
function hoWheelItems(){
  var ph=hoPhrases(),mn=HO.menu;
  if(mn.level===0)return ph.map(function(g,i){return {t:g.name,sub:g.items.length+' 個片語',g:i,i:i};});
  var g=ph[mn.g];if(!g)return [];
  return g.items.map(function(it,i){return {t:it.label,sub:it.text,g:mn.g,i:i};});
}
function hoRenderWheel(m){
  var mn=HO.menu,items=hoWheelItems(),n=items.length,ph=hoPhrases(),STEP=15;
  var W=window.innerWidth,H=window.innerHeight;
  var R=Math.round(Math.min(250,W*0.62,H*0.44)),cy=Math.round(H/2);
  m.className='ho-menu ho-wheel';m.style.cssText='';
  var sel=Math.max(0,Math.min(n-1,mn.sel||0));mn.sel=sel;
  var title=mn.level===0?'快捷片語':(ph[mn.g]?ph[mn.g].name:'');
  var h='<div class="ho-wback" data-act="fab-close"></div>'
    +'<div class="ho-wdisc" style="width:'+(2*R)+'px;height:'+(2*R)+'px;top:'+(cy-R)+'px;right:'+(-R)+'px"></div>'
    +'<div class="ho-wptr" style="top:'+(cy-8)+'px;right:'+R+'px"></div>'
    +'<div class="ho-wdial fd" style="top:'+cy+'px">';
  if(n){
    for(var k=-18;k<=(n-1)*3+18;k++)h+='<i class="ho-wt'+(k%3===0?' mj':'')+'" style="left:'+(-R)+'px;width:'+R+'px;transform:rotate('+(-k*STEP/3)+'deg)"></i>';
    items.forEach(function(it,i){h+='<div class="ho-wi" style="left:'+(-R)+'px;width:'+R+'px;transform:rotate('+(-i*STEP)+'deg)"><span style="max-width:'+(R-96)+'px">'+hoEsc(it.t)+'</span></div>';});
  }
  h+='</div>'
    +'<div class="ho-wdisc ho-whit" style="width:'+(2*R)+'px;height:'+(2*R)+'px;top:'+(cy-R)+'px;right:'+(-R)+'px"></div>'
    +'<div class="ho-wbub" style="top:'+cy+'px;right:'+(R+22)+'px;width:'+Math.max(104,Math.min(220,W-R-40))+'px"></div>'
    +'<div class="ho-wbar top">'+(mn.level===1?'<button class="ho-wpill" data-act="fab-back">‹ '+hoEsc(title)+'</button>':'<span class="ho-wpill ho-wttl">'+hoEsc(title)+'</span>')+'<button class="ho-wx" data-act="fab-close" aria-label="關閉">✕</button></div>'
    +'<div class="ho-wbar bot"><button class="ho-wpill" data-act="fab-view" data-v="list">☰ 清單/搜尋</button><button class="ho-wpill" data-act="phr-edit">✎ 編輯</button></div>';
  m.innerHTML=h;m.style.display='block';
  var dial=m.querySelector('.ho-wdial'),hit=m.querySelector('.ho-whit'),bub=m.querySelector('.ho-wbub'),els=dial.querySelectorAll('.ho-wi');
  var phi=sel*STEP,cur=sel;
  function showBub(){
    if(!n){bub.innerHTML='<b>這一組還沒有片語</b><em>點右下「✎ 編輯」新增</em>';return;}
    var it=items[cur];
    bub.innerHTML='<b>'+hoEsc(it.t)+'</b>'+(mn.level===1?'<div>'+hoEsc(it.sub)+'</div>':'<div>'+hoEsc(it.sub)+'</div>')+'<em>'+(mn.level===0?'點黃色項目打開':'點黃色項目插入')+'</em>';
  }
  function paint(p,anim){
    dial.style.transition=anim?'transform .26s cubic-bezier(.2,.8,.2,1)':'none';
    dial.style.transform='rotate('+p+'deg)';
    var s=Math.max(0,Math.min(n-1,Math.round(p/STEP)));
    for(var i=0;i<n;i++){var a=Math.abs(p-i*STEP);els[i].style.opacity=a>84?0:(1-a/84*.75).toFixed(2);els[i].classList.toggle('on',i===s);}
    if(s!==cur){cur=s;mn.sel=s;showBub();try{if(navigator.vibrate)navigator.vibrate(6);}catch(_){}}
  }
  function confirm(i){
    if(mn.level===0){mn.gsel=i;mn.g=items[i].g;mn.level=1;mn.sel=0;hoRenderMenu();}
    else{var it=ph[mn.g].items[i];hoCloseMenu();hoInsert(it.text);}
  }
  function clampP(p){return Math.max(-8,Math.min((n-1)*STEP+8,p));}
  if(n){
    paint(phi,false);
    var d=null;
    hit.addEventListener('pointerdown',function(e){
      d={y:e.clientY,p:phi,moved:false,ly:e.clientY,lt:e.timeStamp,v:0};
      try{hit.setPointerCapture(e.pointerId);}catch(_){}
    });
    hit.addEventListener('pointermove',function(e){
      if(!d)return;
      var dy=e.clientY-d.y;
      if(!d.moved&&Math.abs(dy)<6)return;
      d.moved=true;
      var dt=e.timeStamp-d.lt;
      if(dt>0){d.v=d.v*.6+(-(e.clientY-d.ly)/R*57.3/dt)*.4;d.ly=e.clientY;d.lt=e.timeStamp;}
      phi=clampP(d.p-dy/R*57.3);paint(phi,false);
    });
    var up=function(e){
      if(!d)return;var dd=d;d=null;
      if(dd.moved){
        var v=(e.timeStamp-dd.lt>80)?0:dd.v;
        var s=Math.max(0,Math.min(n-1,Math.round((phi+v*180)/STEP)));
        phi=s*STEP;paint(phi,true);return;
      }
      var rc=m.getBoundingClientRect(),dx=rc.right-e.clientX,dy2=e.clientY-(rc.top+cy);
      var dist=Math.sqrt(dx*dx+dy2*dy2);if(dist>R||dist<50)return;
      var th=Math.atan2(-dy2,dx)*57.3,idx=Math.round((phi-th)/STEP);
      if(idx<0||idx>=n)return;
      if(idx===cur)confirm(idx);else{phi=idx*STEP;paint(phi,true);}
    };
    hit.addEventListener('pointerup',up);
    hit.addEventListener('pointercancel',function(){d=null;});
    hit.addEventListener('wheel',function(e){
      e.preventDefault();
      var s=Math.max(0,Math.min(n-1,cur+(e.deltaY>0?1:-1)));phi=s*STEP;paint(phi,true);
    },{passive:false});
  }
  showBub();
}
function hoInsert(text){
  var ed=document.getElementById('hoNote');
  if(!ed){hoToast('請先展開「交班內容」');return;}
  try{ed.focus({preventScroll:true});}catch(_){}
  var sel=window.getSelection(),r=HO.lastRange;
  if(!(r&&ed.contains(r.startContainer)))r=hoNoteEndRange(ed);
  sel.removeAllRanges();sel.addRange(r);
  var ok=false;try{ok=document.execCommand('insertText',false,text);}catch(_){}
  if(!ok){r.deleteContents();var tn=document.createTextNode(text);r.insertNode(tn);r.setStartAfter(tn);r.collapse(true);sel.removeAllRanges();sel.addRange(r);}
  hoCellify(ed);hoNoteInput();hoNoteSel();
}

/* ───────── 片語編輯器（通用：個人設定／系統設定的公版共用） ───────── */
// cfg: {get:()=>groups, set:(groups)=>void, extra:(box)=>html（可選）, onExtra:(act,box,re)=>void}
function hoPhraseEditor(box,cfg){
  var openIdx=null;
  function render(){
    var ph=cfg.get();
    var h=(cfg.extra?cfg.extra():'')+'<div class="ho-pe">';
    ph.forEach(function(g,gi){
      var open=openIdx===gi;
      h+='<div class="ho-eg'+(open?' open':'')+'"><button type="button" class="ho-eg-h" data-pe="toggle" data-g="'+gi+'"><b>'+hoEsc(g.name)+'</b><small>'+g.items.length+' 個</small><span>'+(open?'▾':'▸')+'</span></button>';
      if(open){
        h+='<div class="ho-eg-b"><label class="ho-el">群組名稱（第一層）<input class="ho-in" data-pi="gname" data-g="'+gi+'" value="'+hoEsc(g.name)+'"></label>';
        g.items.forEach(function(it,ii){
          h+='<div class="ho-ei"><input class="ho-in" data-pi="label" data-g="'+gi+'" data-i="'+ii+'" value="'+hoEsc(it.label)+'" placeholder="選項名稱（第二層）">'
            +'<input class="ho-in" data-pi="text" data-g="'+gi+'" data-i="'+ii+'" value="'+hoEsc(it.text)+'" placeholder="插入的文字">'
            +'<button type="button" class="ho-x" data-pe="del-item" data-g="'+gi+'" data-i="'+ii+'" aria-label="刪除">✕</button></div>';
        });
        h+='<div class="ho-eact"><button type="button" class="ho-btn" data-pe="add-item" data-g="'+gi+'">＋新增選項</button><button type="button" class="ho-btn ho-btn-d" data-pe="del-group" data-g="'+gi+'">刪除群組</button></div></div>';
      }
      h+='</div>';
    });
    h+='<button type="button" class="ho-btn" data-pe="add-group" style="margin:10px 0;width:100%">＋新增群組</button></div>';
    box.innerHTML=h;
  }
  box.onclick=function(e){
    var a=e.target.closest('[data-pe],[data-px]');if(!a||!box.contains(a))return;
    var ds=a.dataset;
    if(ds.px){if(cfg.onExtra)cfg.onExtra(ds.px,render);return;}
    var ph=cfg.get(),g=ph[+ds.g];
    switch(ds.pe){
      case 'toggle':openIdx=(openIdx===+ds.g)?null:+ds.g;break;
      case 'add-group':ph.push({name:'新群組',items:[{label:'',text:''}]});openIdx=ph.length-1;cfg.set(ph);break;
      case 'add-item':g.items.push({label:'',text:''});cfg.set(ph);break;
      case 'del-item':g.items.splice(+ds.i,1);cfg.set(ph);break;
      case 'del-group':
        showConfirm('刪除「'+g.name+'」群組與其中所有選項？',function(ok){if(!ok)return;ph.splice(+ds.g,1);openIdx=null;cfg.set(ph);render();},'刪除');
        return;
    }
    render();
  };
  box.oninput=function(e){
    var t=e.target;if(!t.dataset||!t.dataset.pi)return;
    var ph=cfg.get(),g=ph[+t.dataset.g];if(!g)return;
    if(t.dataset.pi==='gname')g.name=t.value;
    else if(g.items[+t.dataset.i])g.items[+t.dataset.i][t.dataset.pi]=t.value;
    cfg.set(ph);
  };
  render();
}
// 整理：去掉空白項目與沒名稱的群組
function hoCleanPhrases(ph){
  return (ph||[]).map(function(g){
    g.items=(g.items||[]).filter(function(i){return (i.label||'').trim()||(i.text||'').trim();}).map(function(i){if(!i.text)i.text=i.label;if(!i.label)i.label=i.text;return i;});
    return g;
  }).filter(function(g){return (g.name||'').trim();});
}
// 個人片語（交班單內）
function hoOpenEditor(){
  hoCloseMenu();HO.drawer=false;HO.edit=true;hoRenderDrawer();hoRenderFab();
  var el=document.getElementById('hoEditor');el.style.display='flex';
  el.innerHTML='<div class="ho-ph"><div class="ho-pt">個人片語<span>'+hoEsc(hoUserName())+'</span></div></div>'
    +'<div class="ho-eb"><div class="ho-hint2">這裡只影響你自己。公版片語由護理長在「系統管理」統一維護。</div><div id="hoPEBox"></div></div>'
    +'<div class="ho-pf"><button class="ho-btn ho-btn-p ho-btn-lg" data-act="e-done">完成</button></div>';
  hoPhraseEditor(document.getElementById('hoPEBox'),{
    get:function(){return JSON.parse(JSON.stringify(hoPersonalPhrases()));},
    set:function(ph){hoUserPatch({phrases:ph});},
    extra:function(){
      return '<div class="ho-eact" style="margin:0 0 10px"><button type="button" class="ho-btn" data-px="copy">複製公版到個人</button>'
        +'<button type="button" class="ho-btn'+(hoUserObj().hidePublic?' ho-btn-p':'')+'" data-px="hide">'+(hoUserObj().hidePublic?'☑ 已隱藏公版':'☐ 隱藏公版')+'</button></div>';
    },
    onExtra:function(act,re){
      if(act==='copy'){
        showConfirm('把全部公版片語複製成你的個人片語（之後可自由修改）？建議同時勾選「隱藏公版」避免重複。',function(ok){
          if(!ok)return;
          hoUserPatch({phrases:hoPersonalPhrases().concat(JSON.parse(JSON.stringify(hoPublicPhrases())))});re();
        },'複製');
      }
      if(act==='hide'){hoUserPatch({hidePublic:!hoUserObj().hidePublic});re();}
    }
  });
}

/* ───────── 事件 ───────── */
function hoSelect(pid){
  hoFlushNote();
  HO.cur=String(pid);
  var b=document.getElementById('hoBody');if(b)b.scrollTop=0;
}
function hoBind(){
  var root=HO.root;
  root.addEventListener('click',hoOnClick);
  document.addEventListener('selectionchange',hoNoteSel);
  // 格子按 Enter → 跳到下一個格子；沒有下一個就回到文字
  root.addEventListener('keydown',function(e){
    var t=e.target;
    if(!(t.classList&&t.classList.contains('ho-cell'))||e.key!=='Enter')return;
    e.preventDefault();
    var ed=document.getElementById('hoNote'),all=ed?Array.prototype.slice.call(ed.querySelectorAll('.ho-cell')):[],ix=all.indexOf(t);
    if(ix>=0&&ix<all.length-1)all[ix+1].focus();else{t.blur();}
  });
  // 貼上一律當純文字
  root.addEventListener('paste',function(e){
    var t=e.target;if(!t.closest||!t.closest('#hoNote')||(t.classList&&t.classList.contains('ho-cell')))return;
    e.preventDefault();
    var tx=(e.clipboardData||window.clipboardData).getData('text/plain');
    if(tx)hoInsert(tx.replace(/\r/g,''));
  });
  // 點符號按鈕時不要讓輸入框失去焦點（鍵盤才不會收起來）
  root.addEventListener('mousedown',function(e){if(e.target.closest&&e.target.closest('.ho-sym'))e.preventDefault();});
  root.addEventListener('input',hoOnInput);
  root.addEventListener('change',hoOnChange);
  root.addEventListener('focusin',hoTrackField);
  ['keyup','mouseup','touchend','select','input','blur'].forEach(function(ev){root.addEventListener(ev,hoTrackSel,true);});
  // 片語圓點：拖動＋點擊
  var f=document.getElementById('hoFab'),st=null;
  f.addEventListener('pointerdown',function(e){
    e.preventDefault(); // 不讓輸入框失去焦點／游標位置
    try{f.setPointerCapture(e.pointerId);}catch(_){}
    st={x:e.clientX,y:e.clientY,fx:HO.fab.x,fy:HO.fab.y,moved:false};
  });
  f.addEventListener('pointermove',function(e){
    if(!st)return;
    var dx=e.clientX-st.x,dy=e.clientY-st.y;
    if(!st.moved&&Math.abs(dx)+Math.abs(dy)<8)return;
    st.moved=true;hoCloseMenu();
    HO.fab.x=st.fx+dx;HO.fab.y=st.fy+dy;hoRenderFab();
  });
  var end=function(e){
    if(!st)return;
    var moved=st.moved;st=null;
    if(moved){
      // 靠邊吸附，並記住位置
      var W=window.innerWidth;HO.fab.x=HO.fab.x+26<W/2?8:W-52-8;hoRenderFab();
      hoUserPatch({fab:{x:HO.fab.x,y:HO.fab.y}});
    } else hoToggleMenu();
  };
  f.addEventListener('pointerup',end);
  f.addEventListener('pointercancel',function(){st=null;});
  // 選擇名單：滑動連選
  var pk=document.getElementById('hoPicker');
  pk.addEventListener('pointerdown',function(e){
    if(!HO.paint)return;
    var c=e.target.closest('[data-pcell]');if(!c)return;
    HO.dragging=true;HO.dragMode=hoInRoster(c.dataset.pcell)?'remove':'add';
    hoTogglePick(c.dataset.pcell,HO.dragMode);HO.lastDrag=c.dataset.pcell;
    try{e.target.releasePointerCapture(e.pointerId);}catch(_){}
  });
  pk.addEventListener('pointermove',function(e){
    if(!HO.dragging||!HO.paint)return;
    var el=document.elementFromPoint(e.clientX,e.clientY),c=el&&el.closest('[data-pcell]');
    if(c&&c.dataset.pcell!==HO.lastDrag){hoTogglePick(c.dataset.pcell,HO.dragMode);HO.lastDrag=c.dataset.pcell;}
  });
  var stop=function(){HO.dragging=false;HO.lastDrag=null;};
  pk.addEventListener('pointerup',stop);pk.addEventListener('pointercancel',stop);
  document.getElementById('hoImport').addEventListener('change',function(e){
    var fl=e.target.files&&e.target.files[0];if(fl)hoImportFile(fl);e.target.value='';
  });
  document.addEventListener('visibilitychange',hoOnVisible);
  window.addEventListener('resize',function(){if(HO.root)hoRenderFab();});
}
function hoTrackField(e){
  return;
  var t=e.target;
  if((t.tagName==='TEXTAREA'||t.tagName==='INPUT')&&t.dataset&&t.dataset.phrase){HO.lastField=t;hoTrackSel(e);}
}
function hoTrackSel(e){
  var t=e.target;
  if(t&&t===HO.lastField&&typeof t.selectionStart==='number'){HO.lastSel=[t.selectionStart,t.selectionEnd];}
}
function hoOnInput(e){
  var t=e.target;
  if(t.classList&&t.classList.contains('ho-cell')){t.style.width=Math.max(46,t.value.length*11+20)+'px';hoNoteInput();return;}
  if(t.id==='hoNote'){hoNoteInput();return;}
  if(t.id==='hoMenuQ'){HO.menu.q=t.value;var pos=t.selectionStart;hoRenderMenu();var q=document.getElementById('hoMenuQ');if(q){q.focus();try{q.setSelectionRange(pos,pos);}catch(_){}}return;}
  if(t.dataset&&t.dataset.sh){hoSheet(function(x,u){var z=u.sheets.find(function(q){return q.id===t.dataset.sh;});if(z)z.title=t.value;});return;}
  if(t.dataset&&t.dataset.mi&&HO.m){HO.m.s[t.dataset.mi]=t.value;return;}
  
}
function hoOnChange(e){
  var t=e.target;
  if(t.id==='hoPaint'){HO.paint=t.checked;var g=document.getElementById('hoPGrid');if(g)g.classList.toggle('paint',HO.paint);}
}
function hoOnClick(e){
  var pc=e.target.closest('[data-pcell]');
  if(pc&&!HO.paint){hoTogglePick(pc.dataset.pcell,hoInRoster(pc.dataset.pcell)?'remove':'add');return;}
  var a=e.target.closest('[data-act]');if(!a||!HO.root||!HO.root.contains(a))return;
  var act=a.dataset.act,ds=a.dataset;
  switch(act){
    case 'close':hoClose();break;
    case 'drawer':hoFlushNote();HO.drawer=!HO.drawer;hoRender();break;
    case 'drawer-close':HO.drawer=false;hoRender();break;
    case 'prev':case 'next':{
      var ro=hoSortedRoster(),i=ro.findIndex(function(x){return String(x.pid)===String(HO.cur);});if(i<0)break;
      i=act==='next'?(i+1)%ro.length:(i-1+ro.length)%ro.length;
      hoSelect(ro[i].pid);hoRender();break;}
    case 'pick':hoSelect(ds.pid);HO.drawer=false;hoRender();break;
    case 'acc':HO.open[ds.k]=!HO.open[ds.k];hoFlushNote();hoRenderBody();hoRenderFab();break;
    case 'tile':hoOpenModal(ds.k);break;
    case 'picker-open':hoOpenPicker();break;
    case 'picker-done':hoClosePicker();break;
    case 'newshift':hoNewShift();break;
    case 'undo':hoUndo();break;
    case 'export':hoExport();break;
    case 'import':document.getElementById('hoImport').click();break;
    case 'bed-move':hoFlushNote();hoOpenModal('bed');break;
    case 'bed-go':hoMoveTo(ds.b);break;
    case 'orph-del':{
      var oe=hoCur();if(!oe)break;
      showConfirm('刪除「'+hoLabelOf(oe)+'」這位病人的全部資料？無法復原。',function(ok){
        if(!ok)return;
        hoSheet(function(x,u,sh){delete sh.data[oe.pid];sh.roster=sh.roster.filter(function(z){return String(z.pid)!==String(oe.pid);});});
        var sr=hoSortedRoster();HO.cur=sr.length?sr[0].pid:null;hoRender();
      },'刪除');break;}
    // 監測
    case 'mon':hoMonOpen(ds.k);break;
    case 'mon-go':hoMonGo(ds.k,ds.v);break;
    case 'mon-other':HO.m.other=!HO.m.other;hoRenderModal();break;
    // 設定視窗
    case 'm-close':hoCloseModal();break;
    case 'm-save':hoModalSave();break;
    case 'sym':{var sy=hoSyms()[+ds.i];if(sy!=null)hoInsert(sy);break;}
    case 'sym-edit':hoOpenModal('sym');break;
    case 'sym-del':HO.m.s.list.splice(+ds.i,1);hoRenderModal();break;
    case 'sym-left':{var L=HO.m.s.list,i0=+ds.i;if(i0>0){var t0=L[i0];L[i0]=L[i0-1];L[i0-1]=t0;}hoRenderModal();break;}
    case 'sym-reset':HO.m.s.list=HO_SYMS_DEF.slice();hoRenderModal();break;
    case 'sym-add':{var v0=String(HO.m.s.inp||'').trim();
      if(!v0){hoToast('先輸入要新增的符號');break;}
      if(HO.m.s.list.indexOf(v0)>=0){hoToast('已經有「'+v0+'」了');break;}
      if(HO.m.s.list.length>=24){hoToast('最多 24 個');break;}
      HO.m.s.list.push(v0);HO.m.s.inp='';hoRenderModal();break;}
    case 'm-clear':{
      if(HO.m.type==='nurse')hoPatch(HO.cur,{nurse:''});
      if(HO.m.type==='gcs')hoPatch(HO.cur,{gcs:null});
      if(HO.m.type==='o2')hoPatch(HO.cur,{o2:null});
      if(HO.m.type==='rest')hoPatch(HO.cur,{rest:null});
      hoCloseModal();hoRenderBody();break;}
    case 'mo':{
      var s2=HO.m.s;s2[ds.f]=ds.v;
      if(HO.m.type==='o2'&&ds.f==='mode'){s2.flow='';s2.fiO2='';s2.hasHumidifier=false;}
      hoRenderModal();break;}
    case 'mt':{var arr=HO.m.s[ds.f],ix=arr.indexOf(ds.v);if(ix>=0)arr.splice(ix,1);else arr.push(ds.v);hoRenderModal();break;}
    case 'mhum':HO.m.s.hasHumidifier=!HO.m.s.hasHumidifier;hoRenderModal();break;
    case 'mr':HO.m.s.reason=(HO.m.s.reason===ds.v)?'':ds.v;hoRenderModal();break;
    case 'mnone':HO.m.s.none=!HO.m.s.none;hoRenderModal();break;
    // 片語選單
    case 'fab-close':hoCloseMenu();break;
    case 'fab-group':HO.menu.level=1;HO.menu.g=+ds.g;hoRenderMenu();break;
    case 'fab-back':HO.menu.level=0;HO.menu.sel=HO.menu.gsel||0;hoRenderMenu();break;
    case 'fab-view':HO.menu.view=ds.v==='list'?'list':'wheel';hoUserPatch({mview:HO.menu.view});hoRenderMenu();break;
    case 'fab-pick':{var it=hoPhrases()[+ds.g].items[+ds.i];hoCloseMenu();hoInsert(it.text);break;}
    case 'phr-edit':hoOpenEditor();break;
    // 片語編輯器
    case 'e-done':{
      hoUserPatch({phrases:hoCleanPhrases(hoPersonalPhrases())});
      HO.edit=false;document.getElementById('hoEditor').style.display='none';hoRender();break;}
    case 'user-page':hoShowUserPage(false);break;
    case 'user-pick':if(hoSetUser(ds.n)){hoPageClose();HO.drawer=false;hoRender();hoToast('已切換：'+ds.n);if(!hoRoster().length)hoOpenPicker();}break;
    case 'page-close':hoFlushNote();hoPageClose();hoRender();break;
    case 'sheets':HO.drawer=false;hoRenderDrawer();hoShowSheets();break;
    case 'sheet-open':hoFlushNote();hoSheet(function(x,u){u.cur=ds.id;});hoPageClose();{var sr=hoSortedRoster();HO.cur=sr.length?sr[0].pid:null;}hoRender();hoToast('已開啟這份交班單');break;
    case 'sheet-del':{
      var u0=hoUserObj();
      if((u0.sheets||[]).length<=1){hoToast('至少要保留一份');break;}
      showConfirm('刪除這份交班單紀錄？刪除後無法復原。',function(ok){
        if(!ok)return;
        hoSheet(function(x,u){u.sheets=u.sheets.filter(function(z){return z.id!==ds.id;});if(u.cur===ds.id)u.cur=u.sheets[u.sheets.length-1].id;});
        var sr=hoSortedRoster();HO.cur=sr.length?sr[0].pid:null;
        hoShowSheets();hoRender();
      },'刪除');break;}
  }
}

/* ───────── 系統管理：公版片語（所有人共用，會同步 Firebase） ───────── */
var _hoAdminInit=false;
function toggleHoPhrases(){
  var b=document.getElementById('hoPhraseBody'),a=document.getElementById('hoPhraseArrow');if(!b)return;
  var open=b.style.display==='none';
  b.style.display=open?'block':'none';if(a)a.textContent=open?'▾':'▸';
  if(open){
    hoPhraseEditor(b,{
      get:function(){return JSON.parse(JSON.stringify(hoPublicPhrases()));},
      set:function(ph){lsSet(HO_PUB_KEY,JSON.stringify(ph));},
      extra:function(){return '<div style="font-size:12px;color:#64748b;margin-bottom:8px">這是「公版」，所有人的交班單都會看到。每個人另有自己的個人片語。</div>'
        +'<button type="button" class="ho-btn ho-btn-d" data-px="reset" style="margin-bottom:10px">還原成預設公版</button>';},
      onExtra:function(act,re){
        if(act==='reset')showConfirm('把公版片語還原成預設內容？目前的修改會被覆蓋。',function(ok){if(!ok)return;lsSet(HO_PUB_KEY,JSON.stringify(hoDefaultPhrases()));re();},'還原');
      }
    });
  }
}

/* ───────── 其他裝置改了資料（例如手機改、電腦同步看到） ───────── */
var _hoPrevSync=window._fbOnSync;
window._fbOnSync=function(){
  try{hoOnSync();}catch(e){}
  if(typeof _hoPrevSync==='function')_hoPrevSync.apply(this,arguments);
};
function hoOnSync(){
  if(!HO.root)return;
  var ta=document.getElementById('hoNote');
  var typing=document.activeElement&&(/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)||document.activeElement===ta);
  if((ta&&ta.dataset.dirty==='1')||typing||HO.m||HO.page||HO.picker||HO.edit)return; // 使用者正在操作就不打斷
  hoRender();
}

/* ───────── 系統管理：交班單使用者（新增／刪除） ───────── */
function toggleHoUsers(){
  var b=document.getElementById('hoUserBody'),a=document.getElementById('hoUserArrow');if(!b)return;
  var open=b.style.display==='none';
  b.style.display=open?'block':'none';if(a)a.textContent=open?'▾':'▸';
  if(open)hoAdminUsersRender();
}
function hoAdminUsersRender(){
  var b=document.getElementById('hoUserBody');if(!b)return;
  var names=hoUserList();
  var h='<div style="font-size:12px;color:#64748b;margin-bottom:8px">這裡的人員會出現在交班單的「你是誰？」，點選即可使用。刪除會連同該人所有交班單紀錄與個人片語一起刪除。</div>'
    +'<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px">';
  if(!names.length)h+='<span style="color:#94a3b8;font-size:13px">尚無使用者</span>';
  names.forEach(function(n,i){
    h+='<span style="display:inline-flex;align-items:center;gap:6px;background:#fff;border:1px solid #bbf7d0;border-radius:20px;padding:6px 6px 6px 14px;font-size:14px">👤 '+hoEsc(n)
      +'<button type="button" onclick="hoAdminDelUser('+i+')" style="border:none;background:#fee2e2;color:#dc2626;border-radius:50%;width:24px;height:24px;cursor:pointer;font-size:12px" aria-label="刪除">✕</button></span>';
  });
  h+='</div><div style="display:flex;gap:8px"><input id="hoAdminNewUser" maxlength="20" placeholder="新增人員名字" autocomplete="off" '
    +'onkeydown="if(event.key===\'Enter\')hoAdminAddUser()" style="flex:1;height:38px;border:1px solid #cbd5e1;border-radius:8px;padding:0 10px;font-size:14px">'
    +'<button type="button" class="btn btn-primary" onclick="hoAdminAddUser()">＋新增</button></div>';
  b.innerHTML=h;
}
function hoAdminAddUser(){
  var el=document.getElementById('hoAdminNewUser'),n=String((el&&el.value)||'').trim();
  if(!n){showAlert('請輸入名字');return;}
  if(hoUserList().indexOf(n)>=0){showAlert('「'+n+'」已經存在');return;}
  hoSet(hoUKey(n),{name:n,cur:'',sheets:[],phrases:[],hidePublic:false});
  hoAdminUsersRender();
}
function hoAdminDelUser(i){
  var n=hoUserList()[i];if(!n)return;
  showConfirm('刪除「'+n+'」？該人所有交班單紀錄與個人片語都會一併刪除，無法復原。',function(ok){
    if(!ok)return;
    lsRemove(hoUKey(n));
    if(localStorage.getItem(HO_CUR_USER)===n)localStorage.removeItem(HO_CUR_USER);
    hoAdminUsersRender();
  },'刪除');
}

/* ───────── 更換床號／指定床號：把整份資料搬到另一張床 ───────── */
function hoMoveTo(target){
  var e=hoCur();if(!e||!target)return;
  if(String(e.pid)===String(target)){hoCloseModal();return;}
  var dat=hoAllData(),tgt=dat[target];
  var go=function(){
    hoSheet(function(x,u,sh){
      if(!sh.data)sh.data={};
      var d=sh.data[e.pid]||{};
      sh.data[target]=d;delete sh.data[e.pid];
      sh.roster=sh.roster.filter(function(z){return String(z.pid)!==String(e.pid)&&String(z.pid)!==String(target);});
      sh.roster.push({pid:target});
    });
    HO.cur=target;HO.m=null;hoRender();hoToast('已搬到 '+target);
  };
  if(hoHasContent(tgt)){
    showConfirm(target+' 已經有資料，搬過去會覆蓋掉。確定嗎？',function(ok){if(ok)go();},'覆蓋');
  } else go();
}

/* ───────── 監測：點選後直接把項目加到「交班內容」最上面 ───────── */
// k＝按鈕代號；direct＝點一下直接加入；opts＝需要先選的項目（點到就加入，視窗不關，可連續點）
var HO_MON=[
  {k:'stool',t:'大便',direct:{key:'大便',line:'大便:__'}},
  {k:'wt',t:'體重',direct:{key:'體重',line:'體重:__Kg'}},
  {k:'bg',t:'血糖',hint:'選要測血糖的時間，點到就加入。醫師指定別的時間請選「其他時間」。',
    opts:[{v:'6',t:'6'},{v:'10',t:'10'},{v:'15',t:'15'},{v:'21',t:'21'}]},
  {k:'io',t:'I/O',direct:{key:'I/O',line:'I/O:__/__'}},
  {k:'uo',t:'U/O',direct:{key:'U/O',line:'U/O:__'}},
  {k:'hip',t:'臀圍',hint:'選左或右，點到就加入。',opts:[{v:'左',t:'左'},{v:'右',t:'右'}],key:function(v){return v+'臀';},line:function(v){return v+'臀:__cm';}},
  {k:'arm',t:'臂圍',hint:'選左或右，點到就加入。',opts:[{v:'左',t:'左'},{v:'右',t:'右'}],key:function(v){return v+'臂';},line:function(v){return v+'臂:__cm';}},
  {k:'waist',t:'腰圍',direct:{key:'腰圍',line:'腰圍:__cm'}},
  {k:'drain',t:'引流',rep:true,hint:'選引流管的種類，點一次加一行；同一種有好幾條就多點幾次。',opts:[{v:'pigtail',t:'pigtail'},{v:'胸管',t:'胸管'},{v:'H/V',t:'H/V'},{v:'J-P',t:'J-P'}],key:function(v){return v;},line:function(v){return v+':__ml';}},
];
// 交班內容最上面那一段「監測行」的辨識（新加入的排在它們後面，維持點選順序）
var HO_MON_LEAD=/^(體重|血糖|I\/O|U\/O|[左右][臀臂]|腰圍|大便|pigtail|胸管|H\/V|J-P)/;
function hoMonOpen(k){
  var cfg=HO_MON.find(function(x){return x.k===k;});if(!cfg||!HO.cur)return;
  if(cfg.direct){hoMonInsert(cfg.direct.key,cfg.direct.line);return;}
  HO.mFresh=true;HO.m={type:'mon',k:k,other:false,done:{}};hoRenderModal();hoRenderFab();
}
function hoMonGo(k,v){
  var cfg=HO_MON.find(function(x){return x.k===k;});if(!cfg||!HO.m||HO.m.type!=='mon')return;
  var ok;
  if(k==='bg')ok=hoMonBg(v);
  else ok=hoMonInsert(cfg.key(v),cfg.line(v),cfg.rep);
  if(ok!==false){HO.m.done[v]=(HO.m.done[v]||0)+1;hoRenderModal();}
}
// 回傳 false＝沒有新增（已經有了）
function hoMonInsert(key,line,rep){
  hoFlushNote();
  var d=hoD(HO.cur),lines=d.note?String(d.note).split('\n'):[];
  if(!rep&&lines.some(function(l){return l.indexOf(key)===0;})){hoToast('交班內容已經有「'+key+'」了');return false;}
  var at=0;while(at<lines.length&&HO_MON_LEAD.test(lines[at]))at++;
  lines.splice(at,0,line);
  hoPatch(HO.cur,{note:lines.join('\n')});
  hoRenderBody();hoToast('已加入：'+line);
  return true;
}
// 血糖：第一個時間 → 「血糖6:__」；再點別的時間 → 接在同一行「血糖6:__15:__」
function hoMonBg(h){
  hoFlushNote();
  var d=hoD(HO.cur),lines=d.note?String(d.note).split('\n'):[];
  var idx=lines.findIndex(function(l){return l.indexOf('血糖')===0;});
  if(idx>=0){
    if(new RegExp('(^|[^0-9])'+h+':').test(lines[idx].slice(2))){hoToast('血糖 '+h+' 點已經加過了');return false;}
    lines[idx]+=h+':__';
  } else {
    var at=0;while(at<lines.length&&HO_MON_LEAD.test(lines[at]))at++;
    lines.splice(at,0,'血糖'+h+':__');
  }
  hoPatch(HO.cur,{note:lines.join('\n')});
  hoRenderBody();hoToast('已加入血糖 '+h+' 點');
  return true;
}
// 跳到下一個 __ 並選取，直接輸入數字就會取代
// 舊版「體重／血糖／I/O」紀錄 → 轉成交班內容裡的文字，不遺失
function hoMigrateVitals(){
  var d0=hoAllData(),need=Object.keys(d0).some(function(k){return d0[k]&&d0[k].vitals&&d0[k].vitals.length;});
  if(!need)return;
  hoSheet(function(x,u,sh){
    Object.keys(sh.data||{}).forEach(function(k){
      var d=sh.data[k];if(!d||!d.vitals||!d.vitals.length)return;
      var ls_=d.vitals.map(function(v){
        if(v.type==='wt')return '體重:'+v.val+'Kg（'+v.t+'）';
        if(v.type==='bg')return '血糖:'+v.val+'（'+v.t+'）';
        return 'I/O:'+(v.io==='O'?'/'+v.val:v.val+'/')+(v.way?'（'+v.way+'）':'');
      });
      d.note=ls_.join('\n')+(d.note?'\n'+d.note:'');delete d.vitals;
    });
  });
}
