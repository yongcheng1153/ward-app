/* modules/clinical-handover.js — 臨床區：交班單（手機優先、全螢幕）
   設計重點：
   1. 資料綁「病人 id」，不綁床號：轉床會跟著人；原床位換新病人不會繼承舊筆記。
   2. 每位使用者的資料存雲端（ward_ho_u_<名字>，手機與電腦同步）；本機只記這個裝置目前是誰。
   3. 基本資料（床號、姓名、主治醫師、看護、約束）讀 A 組；GCS、氧氣、約束(可覆蓋) 由護理師自行填。
   4. 手風琴兩區：基本資料（預設展開）、筆記（預設收合）。
   5. 快捷片語：可拖動浮動圓點，兩層選單，插入游標處。 */

var HO_U_PREFIX='ward_ho_u_';        // 雲端（同步 Firebase）：每位使用者一個 key＝{name,cur,sheets:[{id,title,ts,roster,data,dismiss}],phrases,hidePublic,fab}
var HO_CUR_USER='local_ho_user';     // 本機：這個裝置目前是誰（不同裝置可各自登入同一個人）
var HO_PUB_KEY='ward_ho_phrases';    // 公版片語（設定頁維護，會同步 Firebase）
var HO={
  root:null,cur:null,drawer:false,picker:false,paint:false,dragging:false,dragMode:null,lastDrag:null,
  open:{basic:true,notes:false},
  m:null,            // 目前開啟的設定視窗 {type, s:{...}}
  vform:null,        // 生命徵象輸入 {type:'wt'|'bg'|'io', io:'I'|'O'}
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

/* ───────── 病人資料（讀 A 組） ───────── */
function hoRefreshPatients(){
  // 其他裝置同步下來的資料只會先寫進 localStorage，這裡重新讀一次，確保床位是最新的
  try{var s=ls(KEY_PATIENTS);if(s)patients=JSON.parse(s);}catch(e){}
}
function hoPatient(id){return patients.find(function(p){return String(p.id).trim()===String(id).trim();})||null;}
function hoInHouse(){return patients.filter(function(p){return !p.discharge;}).slice().sort(function(a,b){return hoNatCmp(a.bed,b.bed);});}
function hoDoctorName(p){var d=p.doctor||'';if(!d||d==='未分科')return '';var i=d.indexOf('-');return i>=0?d.slice(i+1):d;}
function hoCaregivers(p){
  var names=[];
  try{
    getNurseListData().forEach(function(r){
      if(String(r.patientId).trim()!==String(p.id).trim())return;
      if(r.endDate&&String(r.endDate).trim())return;
      var n=(r.nurseName||'').trim();if(n&&names.indexOf(n)<0)names.push(n);
    });
  }catch(e){}
  if(names.length)return names.join('、');
  if(!p.nurse)return '';
  return p.nurse==='外傭'?(p.nurseExtraName||'外傭'):p.nurse;
}
function hoARest(p){
  if(!p||!p.rest)return '';
  var d=(p.details&&p.details.rest)||{};
  var act=(d.restBlocks||[]).filter(function(b){return !(b.endTime&&String(b.endTime).trim());});
  if(!act.length)return '';
  return act.map(function(b){
    var m=(b.methods||[]).join('、');
    return (m||'約束')+(b.reason?'（'+b.reason+'）':'');
  }).join('；');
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
function hoStatus(e){
  var p=hoPatient(e.pid);
  if(!p)return {k:'missing',label:'已不在名單',p:null};
  if(p.discharge)return {k:'dc',label:'已出院',p:p};
  if(e.seen&&p.bed!==e.seen)return {k:'moved',label:'由 '+e.seen+' 轉入',p:p};
  return {k:'ok',label:'',p:p};
}
function hoBedOf(e){var p=hoPatient(e.pid);return p?p.bed:(e.bed||'');}
function hoSortedRoster(){return hoRoster().slice().sort(function(a,b){return hoNatCmp(hoBedOf(a),hoBedOf(b));});}
function hoAddPatient(pid){
  var p=hoPatient(pid);if(!p)return;
  var r=hoRoster();
  if(r.some(function(e){return String(e.pid)===String(p.id);}))return;
  r.push({pid:String(p.id),bed:p.bed,seen:p.bed,name:p.name});
  hoSaveRoster(r);
}
function hoRemovePatient(pid){
  hoSaveRoster(hoRoster().filter(function(e){return String(e.pid)!==String(pid);}));
  // 資料保留一段時間不處理；「新班次」時會一併清除
}
// 原床位換了新病人：提示是否加入（不會自動加入，也不會繼承舊資料）
function hoNewcomers(){
  var ro=hoRoster(),ids={},out=[],seen={};
  ro.forEach(function(e){ids[String(e.pid)]=1;});
  var dis=hoSheet().dismiss||{};
  ro.forEach(function(e){
    var p=hoPatient(e.pid);
    var gone=!p||p.discharge||p.bed!==e.bed;
    if(!gone)return;
    var q=patients.find(function(x){return !x.discharge&&x.bed===e.bed&&!ids[String(x.id)];});
    if(!q||seen[q.id]||dis[String(q.id)])return;
    seen[q.id]=1;out.push({q:q,from:e});
  });
  return out;
}

/* ───────── 交班資料（綁病人 id） ───────── */
function hoAllData(){return hoSheet().data||{};}
function hoD(pid){var a=hoAllData();return a[String(pid)]||{note:'',gcs:null,o2:null,rest:null,vitals:[]};}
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
function hoRestShow(p,d){ // 約束顯示：手動設定優先，否則帶入 A 組
  var man=hoRestSum(d.rest);
  if(d.rest&&man)return {text:man,src:'manual'};
  var a=hoARest(p);
  if(a)return {text:a,src:'a'};
  return {text:'未輸入',src:'none'};
}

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
  hoRefreshPatients();
  var needUser=!hoUserName();
  if(!needUser)hoSheet(function(){});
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
  HO.root=root;HO.drawer=false;HO.picker=false;HO.m=null;HO.vform=null;HO.menu=null;HO.edit=false;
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
  if(HO.root){hoRefreshPatients();hoRender();}
}

/* ───────── 繪製 ───────── */
function hoRender(){
  if(!HO.root)return;
  hoRenderHeader();hoRenderBody();hoRenderDrawer();hoRenderModal();hoRenderFab();
}
function hoCur(){var e=HO.cur?hoEntry(HO.cur):null;return e;}

function hoRenderHeader(){
  var e=hoCur(),st=e?hoStatus(e):null,p=st&&st.p;
  var title='交班單',sub='';
  if(e){
    title=hoEsc(p?p.bed:(e.bed||''))+' '+hoEsc(p?p.name:(e.name||''));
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
      +'<div class="ho-empty-t">還沒有選負責的病人</div>'
      +'<div class="ho-empty-s">從住院中的病人挑選這一班要照顧的人</div>'
      +'<button class="ho-btn ho-btn-p" data-act="picker-open">選擇負責病人</button></div>';
    return;
  }
  var st=hoStatus(e),p=st.p,d=hoD(e.pid);
  var h='';
  // 狀態提示
  if(st.k==='dc')h+='<div class="ho-warn ho-warn-dc">這位病人已出院。筆記先保留給你交班參考，不需要時請按「移除」。<button class="ho-link" data-act="remove" data-pid="'+hoEsc(e.pid)+'">移除</button></div>';
  if(st.k==='missing')h+='<div class="ho-warn ho-warn-dc">這位病人已不在 A 組名單中。<button class="ho-link" data-act="remove" data-pid="'+hoEsc(e.pid)+'">移除</button></div>';
  if(st.k==='moved')h+='<div class="ho-warn ho-warn-mv">已由 '+hoEsc(e.seen)+' 轉到 '+hoEsc(p.bed)+'，資料已跟著病人。</div>';

  // 基本資料
  var rs=p?hoRestShow(p,d):{text:'未輸入',src:'none'};
  var basic='';
  if(p){
    basic+='<div class="ho-info">'
      +'<div><span>床位</span><b>'+hoEsc(p.bed)+'</b></div>'
      +'<div><span>姓名</span><b>'+hoEsc(p.name)+'</b></div>'
      +'<div><span>主治醫師</span><b>'+(hoEsc(hoDoctorName(p))||'—')+'</b></div>'
      +'<div><span>看護</span><b>'+(hoEsc(hoCaregivers(p))||'—')+'</b></div>'
      +'</div>';
  } else basic+='<div class="ho-info"><div><span>床位</span><b>'+hoEsc(e.bed||'—')+'</b></div><div><span>姓名</span><b>'+hoEsc(e.name||'—')+'</b></div></div>';
  basic+='<div class="ho-tiles">'
    +'<button class="ho-tile ho-t-gcs" data-act="tile" data-k="gcs"><span class="ho-tl">GCS</span><span class="ho-tv">'+hoEsc(hoGcsSum(d.gcs))+'</span></button>'
    +'<button class="ho-tile ho-t-o2" data-act="tile" data-k="o2"><span class="ho-tl">氧氣</span><span class="ho-tv">'+hoEsc(hoO2Sum(d.o2))+'</span></button>'
    +'<button class="ho-tile ho-t-rest" data-act="tile" data-k="rest"><span class="ho-tl">約束'+(rs.src==='a'?'<em>A組</em>':'')+'</span><span class="ho-tv">'+hoEsc(rs.text)+'</span></button>'
    +'</div>';
  h+=hoAcc('basic','📋','基本資料',HO.open.basic?'':hoEsc(hoGcsSum(d.gcs)+'　'+hoO2Sum(d.o2)),basic);

  // 筆記
  var vit=(d.vitals||[]);
  var notes='<div class="ho-vchips">'
    +'<button class="ho-chip'+(HO.vform&&HO.vform.type==='wt'?' on':'')+'" data-act="vchip" data-t="wt">＋體重</button>'
    +'<button class="ho-chip'+(HO.vform&&HO.vform.type==='bg'?' on':'')+'" data-act="vchip" data-t="bg">＋血糖</button>'
    +'<button class="ho-chip'+(HO.vform&&HO.vform.type==='io'?' on':'')+'" data-act="vchip" data-t="io">＋I/O</button>'
    +'</div>';
  if(HO.vform)notes+=hoVForm();
  if(vit.length){
    notes+='<ul class="ho-vlist">'+vit.slice().reverse().map(function(v){
      return '<li><span class="ho-vt">'+hoEsc(v.t)+'</span><span class="ho-vv">'+hoEsc(hoVText(v))+'</span><button class="ho-x" data-act="vdel" data-id="'+hoEsc(v.id)+'" aria-label="刪除">✕</button></li>';
    }).join('')+'</ul>';
  }
  notes+='<textarea id="hoNote" class="ho-note" data-phrase="1" data-pid="'+hoEsc(e.pid)+'" data-dirty="0" placeholder="在此輸入病況、需要注意的事或班內待辦…" rows="8">'+hoEsc(d.note||'')+'</textarea>';
  var vsum=vit.length?('生命徵象 '+vit.length+' 筆'):'';
  if(!HO.open.notes&&d.note)vsum+=(vsum?'　':'')+'有筆記';
  h+=hoAcc('notes','📝','筆記',vsum,notes);

  body.innerHTML=h;
  body.scrollTop=keepScroll;
}
function hoVText(v){
  if(v.type==='wt')return '體重 '+v.val+' kg';
  if(v.type==='bg')return '血糖 '+v.val+' mg/dL';
  return 'I/O　'+(v.io==='O'?'出 ':'入 ')+v.val+' ml'+(v.way?'（'+v.way+'）':'');
}
function hoVForm(){
  var f=HO.vform,lab=f.type==='wt'?'體重 (kg)':f.type==='bg'?'血糖 (mg/dL)':'量 (ml)';
  var h='<div class="ho-vform">';
  if(f.type==='io')h+='<div class="ho-seg"><button class="'+(f.io==='I'?'on':'')+'" data-act="vio" data-v="I">入 (Intake)</button><button class="'+(f.io==='O'?'on':'')+'" data-act="vio" data-v="O">出 (Output)</button></div>';
  h+='<div class="ho-vrow"><label>'+lab+'<input id="hoVVal" type="number" inputmode="decimal" step="any" placeholder="數值"></label>'
    +'<label>時間<input id="hoVTime" type="time" value="'+hoNow()+'"></label></div>';
  if(f.type==='io')h+='<label class="ho-vway">方式（選填）<input id="hoVWay" type="text" data-phrase="1" placeholder="例如：管灌、口服、尿、引流"></label>';
  h+='<div class="ho-vact"><button class="ho-btn" data-act="vcancel">取消</button><button class="ho-btn ho-btn-p" data-act="vsave">加入</button></div></div>';
  return h;
}

/* ───────── 側邊抽屜 ───────── */
function hoRenderDrawer(){
  var w=document.getElementById('hoDrawerWrap');
  if(!HO.drawer){w.className='ho-drawer-wrap';w.innerHTML='';return;}
  hoRefreshPatients();
  var ro=hoSortedRoster(),nc=hoNewcomers();
  var h='<div class="ho-backdrop" data-act="drawer-close"></div><aside class="ho-drawer">';
  h+='<div class="ho-dh"><div class="ho-dt">我的病人<span>'+ro.length+' 位</span></div><button class="ho-ib" data-act="drawer-close" aria-label="關閉">✕</button></div>';
  h+='<div class="ho-dl">';
  if(!ro.length)h+='<div class="ho-dempty">尚未選擇病人</div>';
  ro.forEach(function(e){
    var st=hoStatus(e),p=st.p,d=hoD(e.pid);
    var filled=(d.note&&d.note.trim())||d.gcs||d.o2||d.rest||(d.vitals&&d.vitals.length);
    h+='<button class="ho-di'+(String(e.pid)===String(HO.cur)?' on':'')+(st.k==='dc'||st.k==='missing'?' dim':'')+'" data-act="pick" data-pid="'+hoEsc(e.pid)+'">'
      +'<span class="ho-di-bed">'+hoEsc(p?p.bed:e.bed)+'</span>'
      +'<span class="ho-di-name">'+hoEsc(p?p.name:e.name)+'</span>'
      +(st.k!=='ok'?'<span class="ho-tag ho-tag-'+st.k+'">'+hoEsc(st.label)+'</span>':'')
      +(filled?'<span class="ho-dot" title="已有資料"></span>':'')
      +'</button>';
  });
  h+='</div>';
  if(nc.length){
    h+='<div class="ho-nc"><div class="ho-nc-t">床位有新病人</div>';
    nc.forEach(function(n){
      h+='<div class="ho-nc-i"><span><b>'+hoEsc(n.q.bed)+'</b> '+hoEsc(n.q.name)+'</span>'
        +'<button class="ho-mini ho-mini-p" data-act="nc-add" data-pid="'+hoEsc(n.q.id)+'">加入</button>'
        +'<button class="ho-mini" data-act="nc-skip" data-pid="'+hoEsc(n.q.id)+'">略過</button></div>';
    });
    h+='</div>';
  }
  var sh=hoSheet();
  h+='<div class="ho-df">'
    +'<div class="ho-who"><button class="ho-who-b" data-act="user-page">👤 '+hoEsc(hoUserName())+' <small>切換</small></button>'
    +'<button class="ho-who-b" data-act="sheets">📄 '+hoEsc(sh.title||'')+' <small>紀錄</small></button></div>'
    +'<button class="ho-btn ho-btn-p" data-act="picker-open">＋ 編輯負責名單</button>'
    +'<div class="ho-df-row"><button class="ho-btn" data-act="refresh">↻ 重新整理</button><button class="ho-btn" data-act="newshift">📋 新班次</button></div>'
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
  hoRefreshPatients();
  var el=document.getElementById('hoPicker');el.style.display='flex';
  hoRenderPicker();
}
function hoRenderPicker(){
  var el=document.getElementById('hoPicker');
  var list=hoInHouse(),n=hoRoster().length;
  var h='<div class="ho-ph"><div class="ho-pt">選擇負責病人<span id="hoPCount">已選 '+n+' 位</span></div>'
    +'<label class="ho-paint"><input type="checkbox" id="hoPaint"'+(HO.paint?' checked':'')+'> 滑動連選</label></div>'
    +'<div class="ho-pg'+(HO.paint?' paint':'')+'" id="hoPGrid">';
  if(!list.length)h+='<div class="ho-dempty" style="grid-column:1/-1">A 組目前沒有住院中的病人</div>';
  list.forEach(function(p){
    var on=hoInRoster(p.id);
    h+='<div class="ho-pc'+(on?' on':'')+'" data-pcell="'+hoEsc(p.id)+'"><b>'+hoEsc(p.bed)+'</b><span>'+hoEsc(p.name)+'</span><i>✓</i></div>';
  });
  h+='</div><div class="ho-pf"><button class="ho-btn ho-btn-p ho-btn-lg" data-act="picker-done">完成</button></div>';
  el.innerHTML=h;
}
function hoTogglePick(pid,mode){
  var inR=hoInRoster(pid);
  if(mode==='add'&&inR)return;
  if(mode==='remove'&&!inR)return;
  if(inR)hoRemovePatient(pid);else hoAddPatient(pid);
  var c=document.querySelector('#hoPGrid [data-pcell="'+String(pid).replace(/"/g,'')+'"]');
  if(c)c.classList.toggle('on',!inR);
  var cnt=document.getElementById('hoPCount');if(cnt)cnt.textContent='已選 '+hoRoster().length+' 位';
}
function hoClosePicker(){
  HO.picker=false;
  document.getElementById('hoPicker').style.display='none';
  var ro=hoSortedRoster();
  if(!HO.cur||!ro.some(function(e){return String(e.pid)===String(HO.cur);}))HO.cur=ro.length?ro[0].pid:null;
  hoRender();
}

/* ───────── 設定視窗：GCS / 氧氣 / 約束 ───────── */
var HO_O2={
  modes:['RA','N/C','V/M','S/M','潮濕瓶','NRM','HFNC','NIPPV'],
  nc:['1','2','3','4'],
  vmFi:['24','28','31','35','40','50'],vmFlow:['4','8','10','12'],
  smFlow:['6','7','8','9','10','15'],
  huFi:['31','35','40','50','70','100'],huFlow:['6','8','10','15']
};
function hoOpenModal(type){
  var e=hoCur();if(!e)return;
  var d=hoD(e.pid),p=hoPatient(e.pid);
  if(type==='gcs')HO.m={type:type,s:Object.assign({e:'4',v:'5',m:'6'},d.gcs||{})};
  if(type==='o2')HO.m={type:type,s:Object.assign({mode:'',flow:'',fiO2:'',hasHumidifier:false},d.o2||{})};
  if(type==='rest'){
    var r=d.rest&&!d.rest.none?d.rest:{limbs:[],tools:[],reasons:[]};
    HO.m={type:type,s:{limbs:(r.limbs||[]).slice(),tools:(r.tools||[]).slice(),reasons:(r.reasons||[]).slice(),none:!!(d.rest&&d.rest.none),a:p?hoARest(p):''}};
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
  var m=HO.m,s=m.s,h='';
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
    h+='<div class="ho-asrc">A 組目前：<b>'+(m.s.a?hoEsc(m.s.a):'無進行中的約束')+'</b></div>';
    h+='<button class="ho-o ho-wide'+(s.none?' on':'')+'" data-act="mnone">'+(s.none?'☑':'☐')+' 無約束（覆蓋 A 組）</button>';
    if(!s.none){
      h+='<div class="ho-gl">部位</div><div class="ho-og">'+['左手','右手','左腳','右腳','胸部'].map(function(o){return hoMulti('limbs',o,s.limbs);}).join('')+'</div>';
      h+='<div class="ho-gl">工具</div><div class="ho-og">'+['拍','胸約','磁扣','腕'].map(function(o){return hoMulti('tools',o,s.tools);}).join('')+'</div>';
      h+='<div class="ho-gl">預防</div><div class="ho-og">'+['拔管','跌倒','協助治療','自傷'].map(function(o){return hoMulti('reasons',o,s.reasons);}).join('')+'</div>';
    }
    h+='<div class="ho-gsum">'+hoEsc(hoRestSum(s.none?{none:true}:s)||'（未選）')+'</div></div>';
    h+='<div class="ho-mf"><button class="ho-btn" data-act="m-follow">改用 A 組資料</button><button class="ho-btn ho-btn-p" data-act="m-save">確認</button></div>';
  }
  w.innerHTML='<div class="ho-mback" data-act="m-close"></div><div class="ho-sheet">'+h+'</div>';
  w.style.display='block';
}
function hoModalSave(){
  var e=hoCur();if(!e||!HO.m)return;
  var m=HO.m,s=m.s;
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
    else if(!s.limbs.length&&!s.tools.length&&!s.reasons.length)hoPatch(e.pid,{rest:null});
    else hoPatch(e.pid,{rest:{limbs:s.limbs,tools:s.tools,reasons:s.reasons}});
  }
  hoCloseModal();hoRenderBody();hoRenderHeader();
}

/* ───────── 筆記儲存 ───────── */
function hoFlushNote(){
  if(HO.saveTimer){clearTimeout(HO.saveTimer);HO.saveTimer=null;}
  var ta=document.getElementById('hoNote');
  if(ta&&ta.dataset.pid&&ta.dataset.dirty==='1'){ // 只存「屬於這位病人、且確實被修改過」的文字
    var d=hoD(ta.dataset.pid);if(d.note!==ta.value){d.note=ta.value;hoSaveD(ta.dataset.pid,d);}
    ta.dataset.dirty='0';
  }
}
function hoNoteInput(){
  var ta=document.getElementById('hoNote');if(!ta||!HO.cur)return;
  ta.dataset.dirty='1';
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
      // 沿用病人目前所在床位，避免「由…轉入」提示重複出現
      (n.roster||[]).forEach(function(e){var p=hoPatient(e.pid);if(p)e.seen=p.bed;});
      u.sheets.push(n);u.cur=n.id;
    });
    HO.vform=null;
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
  names.forEach(function(n){h+='<button class="ho-di'+(n===curName?' on':'')+'" data-act="user-pick" data-n="'+hoEsc(n)+'"><span class="ho-di-name">👤 '+hoEsc(n)+'</span>'+(n===curName?'<span class="ho-tag ho-tag-moved">目前</span>':'')+'</button>';});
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
  HO.menu={level:0,g:null,q:''};hoRenderMenu();
}
function hoRenderMenu(){
  var m=document.getElementById('hoMenu');if(!m||!HO.menu)return;
  var ph=hoPhrases(),q=HO.menu.q.trim().toLowerCase(),h='';
  h+='<div class="ho-mnh">'
    +(HO.menu.level===1&&!q?'<button class="ho-mnb" data-act="fab-back">‹ '+hoEsc(ph[HO.menu.g].name)+'</button>':'<div class="ho-mnt">快捷片語</div>')
    +'<button class="ho-mnx" data-act="fab-close" aria-label="關閉">✕</button></div>';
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
function hoInsert(text){
  var el=HO.lastField;
  if(!el||!document.body.contains(el))el=document.getElementById('hoNote');
  if(!el){hoToast('請先展開「筆記」');return;}
  var s=el.value.length,e=el.value.length;
  if(HO.lastSel&&el===HO.lastField){s=HO.lastSel[0];e=HO.lastSel[1];}
  el.value=el.value.slice(0,s)+text+el.value.slice(e);
  var pos=s+text.length;
  try{el.focus({preventScroll:true});el.setSelectionRange(pos,pos);}catch(_){}
  HO.lastField=el;HO.lastSel=[pos,pos];
  if(el.id==='hoNote')hoNoteInput();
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
  HO.cur=String(pid);HO.vform=null;
  var r=hoRoster(),e=r.find(function(x){return String(x.pid)===String(pid);});
  var p=hoPatient(pid);
  if(e&&p&&e.seen!==p.bed){e.seen=p.bed;hoSaveRoster(r);}
  var b=document.getElementById('hoBody');if(b)b.scrollTop=0;
}
function hoBind(){
  var root=HO.root;
  root.addEventListener('click',hoOnClick);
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
  var t=e.target;
  if((t.tagName==='TEXTAREA'||t.tagName==='INPUT')&&t.dataset&&t.dataset.phrase){HO.lastField=t;hoTrackSel(e);}
}
function hoTrackSel(e){
  var t=e.target;
  if(t&&t===HO.lastField&&typeof t.selectionStart==='number'){HO.lastSel=[t.selectionStart,t.selectionEnd];}
}
function hoOnInput(e){
  var t=e.target;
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
    case 'refresh':hoRefreshPatients();hoRender();hoToast('已更新病人資料');break;
    case 'newshift':hoNewShift();break;
    case 'undo':hoUndo();break;
    case 'export':hoExport();break;
    case 'import':document.getElementById('hoImport').click();break;
    case 'remove':hoRemovePatient(ds.pid);{var s=hoSortedRoster();HO.cur=s.length?s[0].pid:null;}hoRender();break;
    case 'nc-add':hoAddPatient(ds.pid);hoRender();hoToast('已加入負責名單');break;
    case 'nc-skip':hoSheet(function(x,u,sh){if(!sh.dismiss)sh.dismiss={};sh.dismiss[String(ds.pid)]=1;});hoRender();break;
    // 生命徵象
    case 'vchip':HO.vform=(HO.vform&&HO.vform.type===ds.t)?null:{type:ds.t,io:'I'};hoRenderBody();
      if(HO.vform){var vi=document.getElementById('hoVVal');if(vi)vi.focus();}break;
    case 'vio':HO.vform.io=ds.v;hoRenderBody();break;
    case 'vcancel':HO.vform=null;hoRenderBody();break;
    case 'vsave':{
      var val=(document.getElementById('hoVVal')||{}).value;
      if(val===''||val==null||isNaN(parseFloat(val))){hoToast('請輸入數值');break;}
      var d=hoD(HO.cur);d.vitals=d.vitals||[];
      d.vitals.push({id:hoId(),t:(document.getElementById('hoVTime')||{}).value||hoNow(),type:HO.vform.type,val:String(parseFloat(val)),io:HO.vform.io,way:((document.getElementById('hoVWay')||{}).value||'').trim()});
      hoSaveD(HO.cur,d);HO.vform=null;hoRenderBody();hoToast('已加入');break;}
    case 'vdel':{var dd=hoD(HO.cur);dd.vitals=(dd.vitals||[]).filter(function(v){return v.id!==ds.id;});hoSaveD(HO.cur,dd);hoRenderBody();break;}
    // 設定視窗
    case 'm-close':hoCloseModal();break;
    case 'm-save':hoModalSave();break;
    case 'm-clear':{
      if(HO.m.type==='gcs')hoPatch(HO.cur,{gcs:null});
      if(HO.m.type==='o2')hoPatch(HO.cur,{o2:null});
      hoCloseModal();hoRenderBody();break;}
    case 'm-follow':hoPatch(HO.cur,{rest:null});hoCloseModal();hoRenderBody();break;
    case 'mo':{
      var s2=HO.m.s;s2[ds.f]=ds.v;
      if(HO.m.type==='o2'&&ds.f==='mode'){s2.flow='';s2.fiO2='';s2.hasHumidifier=false;}
      hoRenderModal();break;}
    case 'mt':{var arr=HO.m.s[ds.f],ix=arr.indexOf(ds.v);if(ix>=0)arr.splice(ix,1);else arr.push(ds.v);hoRenderModal();break;}
    case 'mhum':HO.m.s.hasHumidifier=!HO.m.s.hasHumidifier;hoRenderModal();break;
    case 'mnone':HO.m.s.none=!HO.m.s.none;hoRenderModal();break;
    // 片語選單
    case 'fab-close':hoCloseMenu();break;
    case 'fab-group':HO.menu.level=1;HO.menu.g=+ds.g;hoRenderMenu();break;
    case 'fab-back':HO.menu.level=0;hoRenderMenu();break;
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
    case 'sheet-open':hoFlushNote();hoSheet(function(x,u){u.cur=ds.id;});hoPageClose();{var sr=hoSortedRoster();HO.cur=sr.length?sr[0].pid:null;}HO.vform=null;hoRender();hoToast('已開啟這份交班單');break;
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
  var typing=document.activeElement&&/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
  if((ta&&ta.dataset.dirty==='1')||typing||HO.m||HO.vform||HO.page||HO.picker||HO.edit)return; // 使用者正在操作就不打斷
  hoRefreshPatients();hoRender();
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
