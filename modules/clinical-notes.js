/* modules/clinical-notes.js — 臨床區 2. 紀錄快速生成（DART）
   流程：選病人（來自交班單負責名單）→ 選焦點 → 回答該焦點的問題 → 產生 D／A／R／T，各自一顆「複製」。
   ‧ D（Data）當下由「積木」組出：GCS、氧氣（取自交班單）＋ 該焦點的問題答案，
     排列順序與連接詞（每個積木的「前文字／後文字」）在設定的公版裡調整。D 不存檔。
   ‧ A／R／T 是條列式預設句（首行不加「1.」，第二行起自動加「2.」「3.」…），
     公版在設定，每位使用者可以自己改，存在自己的雲端資料裡（和交班單同一份使用者資料 nqArt）。
   ‧ 焦點與問題寫在 NQ_FOCI（程式裡），要新增焦點／問題請改這裡。
   依賴：clinical.js（註冊表）、clinical-handover.js（使用者、負責名單、GCS／氧氣）。 */

var NQ_KEY_D='ward_nq_d';       // 公版：各焦點的 D 積木排列  { 焦點id: [ {c,pre,post} ] }
var NQ_KEY_ART='ward_nq_art';   // 公版：各焦點的 ART 預設句  { 焦點id: {A:[],R:[],T:[]} }

/* ───────── 焦點與問題（目前是「範例」，正式內容之後換成醫院的焦點） ─────────
   q 題型：num 數字（unit 單位）｜text 文字｜choice 單選｜multi 複選
   phrase：答案放進 D 時的寫法，{v} 會換成答案（數字會自動加上單位）
   d：D 積木預設排列。c 可以是 'gcs'、'o2'、'q:題目id'；pre／post 是前後的文字，這個積木沒資料時會整塊略過
   art：A／R／T 預設句 */
var NQ_FOCI=[
  {id:'pain',name:'疼痛（範例）',
   q:[
    {id:'site',label:'疼痛部位',type:'multi',opts:['頭','頸','胸','腹','腰背','上肢','下肢'],sample:'腹'},
    {id:'score',label:'疼痛指數（0–10）',type:'num',unit:'分',sample:'7分'},
    {id:'kind',label:'疼痛性質',type:'choice',opts:['刺痛','悶痛','抽痛','絞痛','灼熱痛'],sample:'絞痛'}
   ],
   d:[{c:'gcs',pre:'意識',post:'，'},{c:'o2',pre:'氧氣使用',post:'，'},{c:'q:site',pre:'主訴',post:'疼痛，'},{c:'q:kind',pre:'為',post:'，'},{c:'q:score',pre:'疼痛指數',post:'。'}],
   art:{A:['評估疼痛部位、性質及強度','依醫囑給予止痛藥並觀察藥效'],R:['疼痛指數降至＿分'],T:['指導疼痛時主動告知護理人員']}},
  {id:'fever',name:'發燒（範例）',
   q:[
    {id:'temp',label:'體溫',type:'num',unit:'℃',sample:'38.5℃'},
    {id:'chill',label:'畏寒／寒顫',type:'choice',opts:['有畏寒','有寒顫','無'],sample:'有畏寒'}
   ],
   d:[{c:'gcs',pre:'意識',post:'，'},{c:'q:temp',pre:'測得體溫',post:'，'},{c:'q:chill',pre:'',post:'。'}],
   art:{A:['依醫囑給予退燒藥','予溫水拭浴並鼓勵多喝水'],R:['體溫降至＿℃'],T:['衛教發燒時注意水分補充']}}
];
function nqFocus(id){return NQ_FOCI.filter(function(f){return f.id===id;})[0]||null;}

/* ───────── 公版／個人資料 ───────── */
function nqLoad(key){try{var x=ls(key);var o=x?JSON.parse(x):{};return (o&&typeof o==='object')?o:{};}catch(e){return {};}}
function nqClone(x){return JSON.parse(JSON.stringify(x));}
function nqGetD(fid){var p=nqLoad(NQ_KEY_D)[fid],f=nqFocus(fid);return nqClone((Array.isArray(p)&&p.length)?p:(f?f.d:[]));}
function nqSaveD(fid,parts){var o=nqLoad(NQ_KEY_D);o[fid]=parts;lsSet(NQ_KEY_D,JSON.stringify(o));}
function nqResetD(fid){var o=nqLoad(NQ_KEY_D);delete o[fid];lsSet(NQ_KEY_D,JSON.stringify(o));}
function nqNormArt(a){a=a||{};return {A:(a.A||[]).slice(),R:(a.R||[]).slice(),T:(a.T||[]).slice()};}
function nqPubArt(fid){var p=nqLoad(NQ_KEY_ART)[fid],f=nqFocus(fid);return nqNormArt(p||(f?f.art:null));}
function nqSavePubArt(fid,a){var o=nqLoad(NQ_KEY_ART);o[fid]=nqNormArt(a);lsSet(NQ_KEY_ART,JSON.stringify(o));}
function nqResetPubArt(fid){var o=nqLoad(NQ_KEY_ART);delete o[fid];lsSet(NQ_KEY_ART,JSON.stringify(o));}
function nqMyArt(fid){var u=(hoUserObj().nqArt)||{};return u[fid]?nqNormArt(u[fid]):null;}
function nqGetArt(fid){return nqMyArt(fid)||nqPubArt(fid);}
function nqSaveMyArt(fid,a){var u=nqClone(hoUserObj().nqArt||{});u[fid]=nqNormArt(a);hoUserPatch({nqArt:u});}
function nqResetMyArt(fid){var u=nqClone(hoUserObj().nqArt||{});delete u[fid];hoUserPatch({nqArt:u});}

/* ───────── 產生文字 ───────── */
function nqComps(fid){
  var f=nqFocus(fid),o=[{c:'gcs',n:'GCS'},{c:'o2',n:'氧氣'}];
  if(f)f.q.forEach(function(q){o.push({c:'q:'+q.id,n:q.label.replace(/（.*?）/g,'')});});
  return o;
}
function nqCompName(fid,c){var r=nqComps(fid).filter(function(x){return x.c===c;})[0];return r?r.n:c;}
// 把積木依排列組成一段 D：沒資料的積木整塊略過；結尾的逗號改成句號
function nqBuildD(parts,vals){
  var out='';
  parts.forEach(function(p){var v=vals[p.c];if(!v)return;out+=(p.pre||'')+v+(p.post||'');});
  return out.replace(/[，、；,;\s]+$/,'。');
}
function nqNumber(lines){return lines.map(function(t){return String(t).trim();}).filter(Boolean).map(function(t,i){return i===0?t:(i+1)+'.'+t;}).join('\n');}
function nqAnsText(q,v){
  if(Array.isArray(v))v=v.join('、');
  v=String(v==null?'':v).trim();if(!v)return '';
  if(q.type==='num'&&q.unit)v+=q.unit;
  return (q.phrase||'{v}').replace('{v}',v);
}
function nqSampleVals(fid){
  var f=nqFocus(fid),v={gcs:'E4V5M6',o2:'N/C 3L/min'};
  if(f)f.q.forEach(function(q){v['q:'+q.id]=q.sample||q.label;});
  return v;
}
// 病人的交班單資料 → 積木值（交班單沒填的就沒有）
function nqPatientVals(pid){
  var d=hoD(pid),v={},g=d.gcs;
  if(g&&(g.e||g.v||g.m))v.gcs=hoGcsSum(g);
  if(d.o2&&d.o2.mode)v.o2=hoO2Sum(d.o2);
  return v;
}

/* ───────── 畫面 ───────── */
var NQ={root:null,step:'pt',pid:null,fid:null,qi:0,ans:{},txt:null,toastTimer:null};
function nqEsc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}

CLINICAL_VIEWS.notes=function(box){
  box.innerHTML='';
  nqOpen();
};
function nqOpen(){
  var old=document.getElementById('nqRoot');if(old)old.remove();
  var r=document.createElement('div');r.id='nqRoot';r.className='nq-root';
  r.innerHTML='<div id="nqHeader" class="nq-header"></div><div id="nqBody" class="nq-body"></div><div id="nqFoot" class="nq-foot"></div><div id="nqToast" class="nq-toast"></div>';
  document.body.appendChild(r);NQ.root=r;
  r.addEventListener('click',nqOnClick);
  r.addEventListener('input',nqOnInput);
  r.addEventListener('keydown',function(e){if(e.key==='Enter'&&e.target.id==='nqIn'){e.preventDefault();nqNext();}});
  NQ.step=hoUserName()?'pt':'user';NQ.pid=null;NQ.fid=null;NQ.qi=0;NQ.ans={};NQ.txt=null;
  nqRender();
}
function nqClose(){
  if(NQ.root){NQ.root.remove();NQ.root=null;}
  if(typeof backToClinicalHome==='function')backToClinicalHome();
}
function nqToast(m){
  var t=document.getElementById('nqToast');if(!t)return;
  t.textContent=m;t.classList.add('show');clearTimeout(NQ.toastTimer);NQ.toastTimer=setTimeout(function(){t.classList.remove('show');},1800);
}
function nqHeader(title,sub,hasBack){
  document.getElementById('nqHeader').innerHTML=
    '<button class="nq-ib" data-act="'+(hasBack?'back':'close')+'" aria-label="'+(hasBack?'上一步':'關閉')+'">'+(hasBack?'‹':'✕')+'</button>'
    +'<div class="nq-title"><b>'+nqEsc(title)+'</b>'+(sub?'<small>'+nqEsc(sub)+'</small>':'')+'</div>'
    +(hasBack?'<button class="nq-ib" data-act="close" aria-label="關閉">✕</button>':'<span class="nq-ib"></span>');
}
function nqPtLabel(){return hoLabelOf(hoEntry(NQ.pid)||{pid:NQ.pid});}
function nqRender(){
  var foot=document.getElementById('nqFoot');foot.innerHTML='';foot.style.display='none';
  if(NQ.step==='user')nqRUser();
  else if(NQ.step==='pt')nqRPatients();
  else if(NQ.step==='focus')nqRFocus();
  else if(NQ.step==='q')nqRQ();
  else if(NQ.step==='out')nqROut();
  else if(NQ.step==='art')nqRArt();
}
function nqBody(h){var b=document.getElementById('nqBody');b.innerHTML=h;b.scrollTop=0;return b;}
function nqBack(){
  var f=nqFocus(NQ.fid);
  if(NQ.step==='focus')NQ.step='pt';
  else if(NQ.step==='q'){nqSaveInput();if(NQ.qi>0)NQ.qi--;else NQ.step='focus';}
  else if(NQ.step==='out'){if(f&&f.q.length){NQ.step='q';NQ.qi=f.q.length-1;}else NQ.step='focus';}
  else if(NQ.step==='art'){
    var art=nqGetArt(NQ.fid);NQ.txt.A=nqNumber(art.A);NQ.txt.R=nqNumber(art.R);NQ.txt.T=nqNumber(art.T);
    NQ.step='out';
  }
  nqRender();
}

// 1a. 還沒選使用者
function nqRUser(){
  nqHeader('紀錄快速生成','選擇使用者');
  var us=hoUserList(),h='<div class="nq-hint">紀錄要用你的交班單負責名單，請先選擇使用者。</div>';
  if(!us.length)h+='<div class="nq-empty">還沒有使用者。請先到「交班單」或「系統管理 → 交班單使用者」新增。</div>';
  else h+='<div class="nq-ugrid">'+us.map(function(n){return '<button class="nq-u" data-act="user" data-n="'+nqEsc(n)+'">'+nqEsc(n)+'</button>';}).join('')+'</div>';
  nqBody(h);
}
// 1. 選病人
function nqRPatients(){
  nqHeader('紀錄快速生成','選擇病人　使用者：'+hoUserName());
  var ro=hoSortedRoster(),h='';
  if(!ro.length)h='<div class="nq-empty">交班單裡還沒有負責的床號。<br>請先到「交班單」選擇床號。</div>';
  else{
    h='<div class="nq-hint">來自你的交班單負責名單，點選要寫紀錄的病人。</div><div class="nq-list">';
    ro.forEach(function(e){
      var v=nqPatientVals(e.pid);
      h+='<button class="nq-card" data-act="pt" data-pid="'+nqEsc(e.pid)+'"><b>'+nqEsc(hoLabelOf(e))+'</b><span>GCS '+nqEsc(v.gcs||'—')+'　氧氣 '+nqEsc(v.o2||'—')+'</span><i>›</i></button>';
    });
    h+='</div>';
  }
  h+='<button class="nq-link" data-act="switch-user">換使用者</button>';
  nqBody(h);
}
// 2. 選焦點
function nqRFocus(){
  nqHeader(nqPtLabel(),'選擇焦點',true);
  var h='<div class="nq-hint">選擇這次要針對哪一項做紀錄。</div><div class="nq-fgrid">';
  NQ_FOCI.forEach(function(f){h+='<button class="nq-f" data-act="focus" data-fid="'+f.id+'">'+nqEsc(f.name)+'</button>';});
  nqBody(h+'</div>');
}
// 3. 回答問題（一次一題）
function nqRQ(){
  var f=nqFocus(NQ.fid),q=f.q[NQ.qi],n=f.q.length,cur=NQ.ans[q.id];
  nqHeader(nqPtLabel()+'　'+f.name.replace(/（範例）/,''),'第 '+(NQ.qi+1)+' 題 ／ 共 '+n+' 題',true);
  var h='<div class="nq-q"><div class="nq-ql">'+nqEsc(q.label)+'</div>';
  if(q.type==='num'||q.type==='text'){
    h+='<div class="nq-inwrap"><input id="nqIn" class="nq-in" '+(q.type==='num'?'inputmode="decimal"':'')+' autocomplete="off" value="'+nqEsc(cur||'')+'" placeholder="'+(q.type==='num'?'輸入數字':'輸入文字')+'">'+(q.unit?'<span class="nq-unit">'+nqEsc(q.unit)+'</span>':'')+'</div>';
  } else {
    var sel=Array.isArray(cur)?cur:(cur?[cur]:[]);
    h+='<div class="nq-opts">'+q.opts.map(function(o){return '<button class="nq-opt'+(sel.indexOf(o)>=0?' on':'')+'" data-act="opt" data-v="'+nqEsc(o)+'">'+nqEsc(o)+'</button>';}).join('')+'</div>';
    if(q.type==='multi')h+='<div class="nq-hint" style="margin-top:10px">可以複選，選好按「下一題」。</div>';
  }
  nqBody(h+'</div>');
  var foot=document.getElementById('nqFoot');foot.style.display='flex';
  foot.innerHTML='<button class="nq-btn" data-act="skip">略過</button><button class="nq-btn nq-btn-p" data-act="next">'+(NQ.qi===n-1?'完成，產生紀錄':'下一題 ›')+'</button>';
  var inp=document.getElementById('nqIn');if(inp)inp.focus();
}
function nqSaveInput(){
  var f=nqFocus(NQ.fid),q=f&&f.q[NQ.qi],inp=document.getElementById('nqIn');
  if(q&&inp)NQ.ans[q.id]=inp.value.trim();
}
function nqNext(){
  nqSaveInput();
  var f=nqFocus(NQ.fid);
  if(NQ.qi<f.q.length-1){NQ.qi++;nqRender();}
  else nqMakeOut();
}
// 4. 產生
function nqMakeOut(){
  var f=nqFocus(NQ.fid),vals=nqPatientVals(NQ.pid);
  f.q.forEach(function(q){var t=nqAnsText(q,NQ.ans[q.id]);if(t)vals['q:'+q.id]=t;});
  var art=nqGetArt(NQ.fid);
  NQ.txt={D:nqBuildD(nqGetD(NQ.fid),vals),A:nqNumber(art.A),R:nqNumber(art.R),T:nqNumber(art.T)};
  NQ.step='out';nqRender();
}
function nqROut(){
  var f=nqFocus(NQ.fid),v=nqPatientVals(NQ.pid);
  nqHeader(nqPtLabel()+'　'+f.name.replace(/（範例）/,''),'產生結果，可以直接修改',true);
  var T={D:'D　Data（資料）',A:'A　Action（措施）',R:'R　Response（反應）',T:'T　Teaching（衛教）'},h='';
  ['D','A','R','T'].forEach(function(k){
    h+='<section class="nq-out"><div class="nq-oh"><b>'+T[k]+'</b><button class="nq-copy" data-act="copy" data-k="'+k+'">複製</button></div>'
      +'<textarea class="nq-ta" data-k="'+k+'" rows="'+Math.max(3,Math.min(9,(NQ.txt[k]||'').split('\n').length+1))+'" spellcheck="false">'+nqEsc(NQ.txt[k])+'</textarea></section>';
  });
  if(!v.gcs)h+='<div class="nq-warn">交班單這位病人還沒填 GCS，D 裡已略過。</div>';
  if(!v.o2)h+='<div class="nq-warn">交班單這位病人還沒填氧氣，D 裡已略過。</div>';
  h+='<button class="nq-link" data-act="art-edit">⚙ 調整「我的 A／R／T 預設句」</button>';
  nqBody(h);
  var foot=document.getElementById('nqFoot');foot.style.display='flex';
  foot.innerHTML='<button class="nq-btn" data-act="pt-again">換病人</button><button class="nq-btn" data-act="focus-again">換焦點</button><button class="nq-btn nq-btn-p" data-act="copy" data-k="ALL">全部複製</button>';
}
// 我的 A／R／T（個人）
function nqRArt(){
  var f=nqFocus(NQ.fid);
  nqHeader('我的 A／R／T',f.name.replace(/（範例）/,'')+'　只影響你自己',true);
  nqBody('<div id="nqArtBox"></div>');
  nqArtEditor(document.getElementById('nqArtBox'),{
    get:function(){return nqGetArt(NQ.fid);},
    set:function(a){nqSaveMyArt(NQ.fid,a);},
    reset:function(){nqResetMyArt(NQ.fid);},
    resetText:'還原成公版',
    note:nqMyArt(NQ.fid)?'你目前使用自己調整過的版本。':'目前使用公版；你一改就會另存成你自己的版本。'
  });
}

/* ───────── 事件 ───────── */
function nqCopyText(text,label){
  var done=function(){nqToast('已複製 '+label);};
  var fb=function(){
    var ta=document.createElement('textarea');ta.value=text;ta.style.cssText='position:fixed;left:-999px;top:0;opacity:0';
    document.body.appendChild(ta);ta.focus();ta.select();ta.setSelectionRange(0,text.length);
    var ok=false;try{ok=document.execCommand('copy');}catch(e){}
    ta.remove();ok?done():nqToast('無法自動複製，請長按文字手動複製');
  };
  if(navigator.clipboard&&window.isSecureContext)navigator.clipboard.writeText(text).then(done,fb);else fb();
}
function nqOnInput(e){
  var t=e.target;
  if(t.classList&&t.classList.contains('nq-ta')&&NQ.txt)NQ.txt[t.dataset.k]=t.value;
}
function nqOnClick(e){
  var a=e.target.closest('[data-act]');if(!a||!NQ.root||!NQ.root.contains(a))return;
  var ds=a.dataset;
  switch(ds.act){
    case 'close':nqClose();break;
    case 'back':nqBack();break;
    case 'user':hoSetUser(ds.n);NQ.step='pt';nqRender();break;
    case 'switch-user':NQ.step='user';nqRender();break;
    case 'pt':NQ.pid=ds.pid;NQ.step='focus';nqRender();break;
    case 'pt-again':NQ.step='pt';nqRender();break;
    case 'focus-again':NQ.step='focus';nqRender();break;
    case 'focus':{
      NQ.fid=ds.fid;NQ.qi=0;NQ.ans={};
      var f=nqFocus(NQ.fid);
      if(f.q.length){NQ.step='q';nqRender();}else nqMakeOut();
      break;}
    case 'opt':{
      var q=nqFocus(NQ.fid).q[NQ.qi];
      if(q.type==='multi'){
        var arr=Array.isArray(NQ.ans[q.id])?NQ.ans[q.id]:[],i=arr.indexOf(ds.v);
        if(i>=0)arr.splice(i,1);else arr.push(ds.v);
        NQ.ans[q.id]=arr;a.classList.toggle('on');
      } else {NQ.ans[q.id]=ds.v;nqNext();}
      break;}
    case 'next':nqNext();break;
    case 'skip':{
      var f3=nqFocus(NQ.fid),q3=f3.q[NQ.qi];
      NQ.ans[q3.id]=(q3.type==='multi')?[]:'';
      if(NQ.qi<f3.q.length-1){NQ.qi++;nqRender();}else nqMakeOut();
      break;}
    case 'copy':{
      if(ds.k==='ALL')nqCopyText(['D','A','R','T'].map(function(k){return k+'：'+(NQ.txt[k]||'');}).join('\n'),'D／A／R／T');
      else nqCopyText(NQ.txt[ds.k]||'',ds.k);
      break;}
    case 'art-edit':NQ.step='art';nqRender();break;
  }
}

/* ───────── 拖曳排序（共用於 D 積木與 ART 條列） ─────────
   按住 .nq-dh 上下拖，放開後呼叫 done(清單元素, 原位置, 新位置)；只能在同一個清單內移動 */
function nqDrag(box,done){
  box.onpointerdown=function(e){
    var hd=e.target.closest&&e.target.closest('.nq-dh');if(!hd||!box.contains(hd))return;
    e.preventDefault();
    var row=hd.closest('.nq-sr'),list=row.parentNode;
    var rows=[].slice.call(list.children).filter(function(c){return c.classList.contains('nq-sr');});
    var from=rows.indexOf(row),others=rows.filter(function(r){return r!==row;});
    var startY=e.clientY,lastY=startY,scrolled=0,pos=from,timer=null;
    var sp=null;
    for(var n=list.parentNode;n&&n!==document.body;n=n.parentNode){var o=getComputedStyle(n).overflowY;if((o==='auto'||o==='scroll')&&n.scrollHeight>n.clientHeight){sp=n;break;}}
    row.classList.add('nq-dragging');
    try{hd.setPointerCapture(e.pointerId);}catch(_){}
    function mark(){
      others.forEach(function(r){r.classList.remove('nq-drop','nq-drop-end');});
      var c=0;others.forEach(function(r){var b=r.getBoundingClientRect();if(lastY>b.top+b.height/2)c++;});
      pos=c;
      if(c<others.length)others[c].classList.add('nq-drop');else if(others.length)others[others.length-1].classList.add('nq-drop-end');
    }
    function upd(){row.style.transform='translateY('+(lastY-startY+scrolled)+'px)';mark();}
    timer=setInterval(function(){
      var top=sp?sp.getBoundingClientRect().top:0,bot=sp?sp.getBoundingClientRect().bottom:window.innerHeight,dy=0;
      if(lastY<top+70)dy=-12;else if(lastY>bot-70)dy=12;
      if(!dy)return;
      var b0=sp?sp.scrollTop:window.pageYOffset;
      if(sp)sp.scrollTop+=dy;else window.scrollBy(0,dy);
      scrolled+=(sp?sp.scrollTop:window.pageYOffset)-b0;upd();
    },30);
    function mv(ev){lastY=ev.clientY;upd();}
    function end(ev){
      clearInterval(timer);
      hd.removeEventListener('pointermove',mv);hd.removeEventListener('pointerup',end);hd.removeEventListener('pointercancel',end);
      row.classList.remove('nq-dragging');row.style.transform='';
      others.forEach(function(r){r.classList.remove('nq-drop','nq-drop-end');});
      if(ev.type!=='pointercancel'&&pos!==from)done(list,from,pos);
    }
    hd.addEventListener('pointermove',mv);hd.addEventListener('pointerup',end);hd.addEventListener('pointercancel',end);
    upd();
  };
}

/* ───────── 編輯器：D 積木排列 ───────── */
// cfg: {get():parts, set(parts), reset?()}
function nqDEditor(box,fid,cfg){
  function prev(){
    var el=box.querySelector('.nq-prev');
    if(el)el.textContent=nqBuildD(cfg.get(),nqSampleVals(fid))||'（空）';
  }
  function render(){
    var parts=cfg.get(),used={};parts.forEach(function(p){used[p.c]=1;});
    var h='<div class="nq-hint">D 由「積木」依順序串起來：每塊有「前文字」「後文字」，沒資料的積木會整塊略過。按住 ⋮⋮ 上下拖曳調整順序。</div>'
      +'<div class="nq-prevbox"><small>預覽（用範例資料）</small><div class="nq-prev"></div></div>'
      +'<div class="nq-dlist" data-list="d">';
    parts.forEach(function(p,i){
      h+='<div class="nq-sr nq-drow"><span class="nq-dh" aria-label="拖曳排序">⋮⋮</span>'
        +'<input class="nq-pi" data-f="pre" data-i="'+i+'" value="'+nqEsc(p.pre||'')+'" placeholder="前文字">'
        +'<b class="nq-chip">'+nqEsc(nqCompName(fid,p.c))+'</b>'
        +'<input class="nq-pi" data-f="post" data-i="'+i+'" value="'+nqEsc(p.post||'')+'" placeholder="後文字">'
        +'<button type="button" class="nq-x" data-d="del" data-i="'+i+'" aria-label="移除">✕</button></div>';
    });
    h+='</div><div class="nq-addrow">';
    var left=nqComps(fid).filter(function(c){return !used[c.c];});
    left.forEach(function(c){h+='<button type="button" class="nq-add" data-d="add" data-c="'+nqEsc(c.c)+'">＋'+nqEsc(c.n)+'</button>';});
    if(!left.length)h+='<small style="color:#94a3b8">所有積木都已加入</small>';
    h+='</div>'+(cfg.reset?'<button type="button" class="nq-link" data-d="reset">還原成程式預設排列</button>':'');
    box.innerHTML=h;prev();
  }
  box.onclick=function(e){
    var a=e.target.closest('[data-d]');if(!a||!box.contains(a))return;
    var parts=cfg.get(),d=a.dataset.d;
    if(d==='del')parts.splice(+a.dataset.i,1);
    else if(d==='add')parts.push({c:a.dataset.c,pre:'',post:'，'});
    else if(d==='reset'){if(!confirm('把這個焦點的 D 排列還原成程式預設？'))return;cfg.reset();render();return;}
    cfg.set(parts);render();
  };
  box.oninput=function(e){
    var t=e.target;if(!t.dataset||!t.dataset.f)return;
    var parts=cfg.get();if(!parts[+t.dataset.i])return;
    parts[+t.dataset.i][t.dataset.f]=t.value;cfg.set(parts);prev();
  };
  nqDrag(box,function(list,from,pos){
    var parts=cfg.get(),m=parts.splice(from,1)[0];parts.splice(pos,0,m);cfg.set(parts);render();
  });
  render();
}

/* ───────── 編輯器：A／R／T 預設句 ───────── */
// cfg: {get():{A,R,T}, set(obj), reset?(), resetText?, note?}
function nqArtEditor(box,cfg){
  var TITLE={A:'A　Action（措施）',R:'R　Response（反應）',T:'T　Teaching（衛教）'};
  function render(){
    var a=cfg.get(),h='<div class="nq-hint">'+(cfg.note?nqEsc(cfg.note)+'<br>':'')+'每一條就是一句；第一條不用編號，產生紀錄時系統會自動在第二條起加上「2.」「3.」。按住 ⋮⋮ 上下拖曳調整順序。</div>';
    ['A','R','T'].forEach(function(k){
      h+='<div class="nq-asec"><div class="nq-ash">'+TITLE[k]+'</div><div class="nq-alist" data-list="'+k+'">';
      a[k].forEach(function(t,i){
        h+='<div class="nq-sr nq-arow"><span class="nq-dh" aria-label="拖曳排序">⋮⋮</span><textarea class="nq-at" rows="2" data-k="'+k+'" data-i="'+i+'" spellcheck="false">'+nqEsc(t)+'</textarea>'
          +'<button type="button" class="nq-x" data-a="del" data-k="'+k+'" data-i="'+i+'" aria-label="刪除">✕</button></div>';
      });
      h+='</div><button type="button" class="nq-add" data-a="add" data-k="'+k+'">＋新增一條</button></div>';
    });
    if(cfg.reset)h+='<button type="button" class="nq-link" data-a="reset">'+nqEsc(cfg.resetText||'還原')+'</button>';
    box.innerHTML=h;
  }
  box.onclick=function(e){
    var b=e.target.closest('[data-a]');if(!b||!box.contains(b))return;
    var a=cfg.get(),d=b.dataset.a,k=b.dataset.k;
    if(d==='add')a[k].push('');
    else if(d==='del')a[k].splice(+b.dataset.i,1);
    else if(d==='reset'){if(!confirm('這個焦點的 A／R／T 還原？你自己的修改會被覆蓋。'))return;cfg.reset();render();return;}
    cfg.set(a);render();
  };
  box.oninput=function(e){
    var t=e.target;if(!t.classList||!t.classList.contains('nq-at'))return;
    var a=cfg.get();a[t.dataset.k][+t.dataset.i]=t.value;cfg.set(a);
  };
  nqDrag(box,function(list,from,pos){
    var a=cfg.get(),k=list.dataset.list,m=a[k].splice(from,1)[0];a[k].splice(pos,0,m);cfg.set(a);render();
  });
  render();
}

/* ───────── 系統管理：紀錄快速生成公版 ───────── */
function toggleNqAdmin(){
  var b=document.getElementById('nqAdminBody'),ar=document.getElementById('nqAdminArrow');if(!b)return;
  var open=b.style.display==='none';
  b.style.display=open?'block':'none';if(ar)ar.textContent=open?'▾':'▸';
  if(open)nqAdminRender(NQ_FOCI[0]?NQ_FOCI[0].id:null);
}
function nqAdminRender(fid){
  var b=document.getElementById('nqAdminBody');if(!b)return;
  var h='<div style="font-size:12px;color:#64748b;margin-bottom:10px">這裡是「公版」：D 的積木排列、A／R／T 的預設句。每位使用者另外可以調整自己的 A／R／T（存在自己的雲端資料）。焦點與問題由程式提供。</div>'
    +'<select id="nqAdminFocus" class="nq-sel">'+NQ_FOCI.map(function(f){return '<option value="'+f.id+'"'+(f.id===fid?' selected':'')+'>'+nqEsc(f.name)+'</option>';}).join('')+'</select>'
    +'<div class="nq-asec"><div class="nq-ash">D 積木排列與連接詞</div><div id="nqAdminD"></div></div>'
    +'<div class="nq-asec"><div class="nq-ash">A／R／T 公版預設句</div><div id="nqAdminA"></div></div>';
  b.innerHTML=h;
  document.getElementById('nqAdminFocus').onchange=function(){nqAdminRender(this.value);};
  if(!fid)return;
  nqDEditor(document.getElementById('nqAdminD'),fid,{
    get:function(){return nqGetD(fid);},set:function(p){nqSaveD(fid,p);},reset:function(){nqResetD(fid);}
  });
  nqArtEditor(document.getElementById('nqAdminA'),{
    get:function(){return nqPubArt(fid);},set:function(a){nqSavePubArt(fid,a);},reset:function(){nqResetPubArt(fid);},resetText:'還原成程式預設'
  });
}
