/* modules/clinical-notes.js — 臨床區 2. 紀錄快速生成（DART）
   流程：選病人（交班單負責名單）→ 選焦點 → 回答該焦點的問題（依回答會增減題目）→ 產生 D／A／R／T，各自一顆「複製」。
   ‧ 焦點、問題、句子、條件全部是「資料」（格式說明見 clinical-notes-data.js），不寫死在程式裡；
     在「系統管理 → 紀錄快速生成公版」可以直接改（clinical-notes-edit.js），存在雲端 ward_nq_foci。
   ‧ 每一句可以有「出現條件」（例如：病人有用抗生素才出現），句子裡可以放答案、整段可略的文字、條件文字。
   ‧ 每個段落產生後自動編號：第一句不加「1.」（醫院系統會自動補），第二句起加「2.」「3.」…
   ‧ A／R／T 每位使用者可以改成自己的版本（user.nqArt，存在自己的雲端資料）；D 不存檔，當下產生。
   依賴：clinical.js、clinical-handover.js（使用者、負責名單、GCS／氧氣）、clinical-notes-data.js。 */

var NQ_KEY_F='ward_nq_foci';

/* ───────── 資料存取 ───────── */
function nqClone(x){return JSON.parse(JSON.stringify(x));}
function nqFoci(){
  try{var x=ls(NQ_KEY_F);if(x){var a=JSON.parse(x);if(Array.isArray(a)&&a.length)return a;}}catch(e){}
  return nqClone(NQ_DEFAULT_FOCI);
}
function nqSaveFoci(a){lsSet(NQ_KEY_F,JSON.stringify(a));}
function nqFocus(id){return nqFoci().filter(function(f){return f.id===id;})[0]||null;}
function nqDefaultFocus(id){return nqClone(NQ_DEFAULT_FOCI.filter(function(f){return f.id===id;})[0]||null);}
function nqLineObj(l){return (typeof l==='string')?{t:l}:l;}
function nqMyArt(fid){
  var u=(hoUserObj().nqArt)||{},m=u[fid];if(!m||typeof m!=='object')return null;
  var o={};['A','R','T'].forEach(function(k){o[k]=(m[k]||[]).map(nqLineObj);});return o;
}
function nqSaveMyArt(fid,a){var u=nqClone(hoUserObj().nqArt||{});u[fid]=a;hoUserPatch({nqArt:u});}
function nqResetMyArt(fid){var u=nqClone(hoUserObj().nqArt||{});delete u[fid];hoUserPatch({nqArt:u});}
// 這個焦點目前要用的四個段落（A／R／T 若使用者有自己的版本就用他的）
function nqSecs(F){
  var mine=nqMyArt(F.id);
  return {D:(F.D&&F.D.length?F.D:nqClone(NQ_DEFAULT_D)).map(nqLineObj),A:(mine?mine.A:(F.A||[]).map(nqLineObj)),R:(mine?mine.R:(F.R||[]).map(nqLineObj)),T:(mine?mine.T:(F.T||[]).map(nqLineObj))};
}

/* ───────── 規則引擎 ───────── */
function nqQ(F,id){return (F.qs||[]).filter(function(q){return q.id===id;})[0]||null;}
function nqIsHoliday(){var g=new Date().getDay();return g===0||g===6;}
function nqYnDef(q){return q.def==='holiday'?(nqIsHoliday()?'是':'否'):'否';}
function nqOptT(o){return typeof o==='string'?o:o.t;}
// 回答的「標準值」：是非題 → 是／否（沒回答＝預設，一般是「否」）；複選 → 陣列；其他 → 字串
function nqCanon(F,id,ans){
  var q=nqQ(F,id);if(!q)return '';var a=ans[id];
  if(q.type==='yn')return a==='是'?'是':(a==='否'?'否':nqYnDef(q));
  if(q.type==='multi')return Array.isArray(a)?a:[];
  return a==null?'':String(a).trim();
}
function nqCond(F,c,ans){
  if(!c)return true;
  if(c.all)return c.all.every(function(x){return nqCond(F,x,ans);});
  if(c.any)return c.any.some(function(x){return nqCond(F,x,ans);});
  var a=nqCanon(F,c.q,ans);
  if(Array.isArray(a)){
    if(c.is!==undefined)return a.indexOf(c.is)>=0;
    if(c.not!==undefined)return a.indexOf(c.not)<0;
    return a.length>0;
  }
  if(c.is!==undefined)return a===c.is;
  if(c.not!==undefined)return a!==c.not;
  return a!=='';
}
// 依目前的回答，哪些題目要問（有 show 條件的題目，條件不成立就不問；不問的題目，答案也不算）
function nqVisible(F,ans){
  var list=[],a2={};
  (F.qs||[]).forEach(function(q){
    if(nqCond(F,q.show,a2)){list.push(q);if(ans[q.id]!==undefined)a2[q.id]=ans[q.id];}
  });
  return {list:list,ans:a2};
}
function nqFmtDate(v){var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(v);return m?m[2]+'/'+m[3]:v;}
function nqVar(F,name,ans,sys){
  var p=false;if(/\.p$/.test(name)){p=true;name=name.slice(0,-2);}
  if(name==='gcs')return sys.gcs||'';
  if(name==='o2')return sys.o2||'';
  var q=nqQ(F,name);if(!q)return '';
  var a=ans[name];
  if(q.type==='yn')return nqCanon(F,name,ans)==='是'?(q.yes||'是'):(q.no||'否');
  if(q.type==='multi'){
    if(!Array.isArray(a)||!a.length)return '';
    var seen={},o=[];
    (q.opts||[]).forEach(function(op){
      var t=nqOptT(op);if(a.indexOf(t)<0)return;
      var s=(p&&typeof op==='object'&&op.p)?op.p:t;
      if(!seen[s]){seen[s]=1;o.push(s);}
    });
    return o.join('、');
  }
  a=a==null?'':String(a).trim();if(!a)return '';
  if(q.type==='num'&&q.unit)a+=q.unit;
  if(q.type==='date')a=nqFmtDate(a);
  return a;
}
var NQ_UNFILLED=0;
// 沒回答時顯示的「括號提示」，給新人看要填什麼：例如 (日期)、(完全/中度/輕微)
function nqHint(q,name){
  if(q&&q.ph)return q.ph;
  if(q&&q.hint)return '('+q.hint+')';
  if(q&&(q.type==='choice'||q.type==='multi')&&(q.opts||[]).length)return '('+q.opts.map(nqOptT).join('/')+')';
  return '('+((q&&q.hint)||name)+')';
}
// 範本 → 文字：①<if 代號=值>…</if> ②[[…]]（有空答案整段不出現）③{代號}（沒答案顯示「＿＿」）
function nqTpl(F,t,ans,sys){
  t=String(t||'');
  t=t.replace(/<if\s+([^>]+?)>([\s\S]*?)<\/if>/g,function(_,c,inner){
    var m=/^(.+?)(!=|=)(.*)$/.exec(c.trim());if(!m)return '';
    var cond=m[2]==='='?{q:m[1].trim(),is:m[3].trim()}:{q:m[1].trim(),not:m[3].trim()};
    return nqCond(F,cond,ans)?inner:'';
  });
  t=t.replace(/\[\[([\s\S]*?)\]\]/g,function(_,inner){
    var ok=true;inner.replace(/\{([^{}]+)\}/g,function(__,n){if(!nqVar(F,n.trim(),ans,sys))ok=false;return '';});
    return ok?inner:'';
  });
  t=t.replace(/\{([^{}]+)\}/g,function(_,n){
    n=n.trim();var v=nqVar(F,n,ans,sys);if(v)return v;
    var q=nqQ(F,n.replace(/\.p$/,''));NQ_UNFILLED++;return nqHint(q,n);
  });
  return t;
}
function nqBuildLines(F,lines,ans,sys){
  var out=[];
  (lines||[]).forEach(function(l){
    l=nqLineObj(l);if(!nqCond(F,l['if'],ans))return;
    var s=nqTpl(F,l.t,ans,sys).trim().replace(/[，、；]+$/,'。');
    if(s)out.push(s);
  });
  return out;
}
function nqNumber(arr){return arr.map(function(t,i){return i===0?t:(i+1)+'.'+t;}).join('\n');}
function nqPatientSys(pid){
  var d=hoD(pid),v={},g=d.gcs;
  if(g&&(g.e||g.v||g.m))v.gcs=hoGcsSum(g);
  if(d.o2&&d.o2.mode)v.o2=hoO2Sum(d.o2);
  return v;
}
function nqUses(F,secs,name){return JSON.stringify(secs.D||[]).indexOf('{'+name+'}')>=0;}

/* ───────── 畫面 ───────── */
var NQ={root:null,step:'pt',pid:null,fid:null,qid:null,ans:{},txt:null,toastTimer:null};
function nqEsc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}

CLINICAL_VIEWS.notes=function(box){box.innerHTML='';nqOpen();};
function nqOpen(){
  var old=document.getElementById('nqRoot');if(old)old.remove();
  var r=document.createElement('div');r.id='nqRoot';r.className='nq-root';
  r.innerHTML='<div id="nqHeader" class="nq-header"></div><div id="nqBody" class="nq-body"></div><div id="nqFoot" class="nq-foot"></div><div id="nqToast" class="nq-toast"></div>';
  document.body.appendChild(r);NQ.root=r;
  r.addEventListener('click',nqOnClick);
  r.addEventListener('input',nqOnInput);
  r.addEventListener('keydown',function(e){if(e.key==='Enter'&&e.target.id==='nqIn'){e.preventDefault();nqNext();}});
  NQ.step=hoUserName()?'pt':'user';NQ.pid=null;NQ.fid=null;NQ.qid=null;NQ.ans={};NQ.txt=null;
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
function nqVisList(){var F=nqFocus(NQ.fid);return F?nqVisible(F,NQ.ans).list:[];}
function nqBack(){
  var vis=nqVisList();
  if(NQ.step==='focus')NQ.step='pt';
  else if(NQ.step==='q'){
    nqSaveInput();vis=nqVisList();
    var i=vis.map(function(q){return q.id;}).indexOf(NQ.qid);
    if(i>0)NQ.qid=vis[i-1].id;else NQ.step='focus';
  }
  else if(NQ.step==='out'){if(vis.length){NQ.qid=vis[vis.length-1].id;NQ.step='q';}else NQ.step='focus';}
  else if(NQ.step==='art'){nqRebuildArt();NQ.step='out';}
  nqRender();
}

function nqRUser(){
  nqHeader('紀錄快速生成','選擇使用者');
  var us=hoUserList(),h='<div class="nq-hint">紀錄要用你的交班單負責名單，請先選擇使用者。</div>';
  if(!us.length)h+='<div class="nq-empty">還沒有使用者。請先到「交班單」或「系統管理 → 交班單設定」新增。</div>';
  else h+='<div class="nq-ugrid">'+us.map(function(n){return '<button class="nq-u" data-act="user" data-n="'+nqEsc(n)+'">'+nqEsc(n)+'</button>';}).join('')+'</div>';
  nqBody(h);
}
function nqRPatients(){
  nqHeader('紀錄快速生成','選擇病人　使用者：'+hoUserName());
  var ro=hoSortedRoster(),h='';
  if(!ro.length)h='<div class="nq-empty">交班單裡還沒有負責的床號。<br>請先到「交班單」選擇床號。</div>';
  else{
    h='<div class="nq-hint">來自你的交班單負責名單，點選要寫紀錄的病人。</div><div class="nq-list">';
    ro.forEach(function(e){
      var v=nqPatientSys(e.pid);
      h+='<button class="nq-card" data-act="pt" data-pid="'+nqEsc(e.pid)+'"><b>'+nqEsc(hoLabelOf(e))+'</b><span>GCS '+nqEsc(v.gcs||'—')+'　氧氣 '+nqEsc(v.o2||'—')+'</span><i>›</i></button>';
    });
    h+='</div>';
  }
  nqBody(h+'<button class="nq-link" data-act="switch-user">換使用者</button>');
}
function nqRFocus(){
  nqHeader(nqPtLabel(),'選擇焦點',true);
  var h='<div class="nq-hint">選擇這次要針對哪一項做紀錄。</div><div class="nq-fgrid">';
  nqFoci().forEach(function(f){h+='<button class="nq-f" data-act="focus" data-fid="'+nqEsc(f.id)+'">'+nqEsc(f.name)+'</button>';});
  nqBody(h+'</div>');
}
// 回答問題（一次一題；依前面的回答決定後面問不問）
function nqRQ(){
  var F=nqFocus(NQ.fid),vis=nqVisList(),ids=vis.map(function(q){return q.id;}),i=ids.indexOf(NQ.qid);
  if(i<0){i=0;NQ.qid=ids[0];}
  var q=vis[i],cur=NQ.ans[q.id];
  nqHeader(nqPtLabel()+'　'+F.name,'第 '+(i+1)+' 題'+(i===vis.length-1?'（最後一題）':''),true);
  var h='<div class="nq-q"><div class="nq-ql">'+nqEsc(q.label)+'</div>';
  if(q.type==='yn'){
    var sel=(cur==='是'||cur==='否')?cur:'',df=nqYnDef(q);
    h+='<div class="nq-opts">'
      +'<button class="nq-opt'+(sel==='是'?' on':'')+((!sel&&q.def&&df==='是')?' def':'')+'" data-act="opt" data-v="是">'+nqEsc(q.yes||'是')+'</button>'
      +'<button class="nq-opt'+(sel==='否'?' on':'')+((!sel&&q.def&&df==='否')?' def':'')+'" data-act="opt" data-v="否">'+nqEsc(q.no||'否')+'</button></div>';
    if(q.def)h+='<div class="nq-hint" style="margin-top:10px">虛線框是系統依今天日期預設的答案。</div>';
  } else if(q.type==='choice'||q.type==='multi'){
    var s2=Array.isArray(cur)?cur:(cur?[cur]:[]);
    h+='<div class="nq-opts">'+(q.opts||[]).map(function(o){var t=nqOptT(o);return '<button class="nq-opt'+(s2.indexOf(t)>=0?' on':'')+'" data-act="opt" data-v="'+nqEsc(t)+'">'+nqEsc(t)+'</button>';}).join('')+'</div>';
    if(q.type==='multi')h+='<div class="nq-hint" style="margin-top:10px">可以複選，選好按「下一題」。</div>';
  } else if(q.type==='longtext'){
    h+='<textarea id="nqIn" class="nq-ta nq-big" rows="6" placeholder="貼上或輸入">'+nqEsc(cur||'')+'</textarea>';
  } else if(q.type==='date'){
    var today=new Date(),z=function(n){return (n<10?'0':'')+n;};
    h+='<div class="nq-inwrap"><input id="nqIn" class="nq-in" type="date" value="'+nqEsc(cur||(today.getFullYear()+'-'+z(today.getMonth()+1)+'-'+z(today.getDate())))+'"></div>';
  } else {
    h+='<div class="nq-inwrap"><input id="nqIn" class="nq-in" '+(q.type==='num'?'inputmode="decimal"':'')+' autocomplete="off" value="'+nqEsc(cur||'')+'" placeholder="'+(q.type==='num'?'輸入數字':'輸入文字')+'">'+(q.unit?'<span class="nq-unit">'+nqEsc(q.unit)+'</span>':'')+'</div>';
  }
  nqBody(h+'</div>');
  var foot=document.getElementById('nqFoot');foot.style.display='flex';
  foot.innerHTML='<button class="nq-btn" data-act="skip">略過</button><button class="nq-btn nq-btn-p" data-act="next">'+(i===vis.length-1?'完成，產生紀錄':'下一題 ›')+'</button>';
  var inp=document.getElementById('nqIn');if(inp&&q.type!=='date'&&q.type!=='longtext')inp.focus();
}
function nqSaveInput(){
  var q=nqQ(nqFocus(NQ.fid)||{},NQ.qid),inp=document.getElementById('nqIn');
  if(q&&inp)NQ.ans[q.id]=inp.value.trim();
}
function nqNext(){
  nqSaveInput();
  var vis=nqVisList(),ids=vis.map(function(q){return q.id;}),i=ids.indexOf(NQ.qid);
  if(i<vis.length-1){NQ.qid=vis[i+1].id;nqRender();}else nqMakeOut();
}
function nqMakeOut(){
  NQ_UNFILLED=0;
  var F=nqFocus(NQ.fid),v=nqVisible(F,NQ.ans),sys=nqPatientSys(NQ.pid),S=nqSecs(F);
  NQ.txt={};['D','A','R','T'].forEach(function(k){NQ.txt[k]=nqNumber(nqBuildLines(F,S[k],v.ans,sys));});
  NQ.step='out';nqRender();
}
function nqRebuildArt(){   // 從「我的 A／R／T」回來：只重組 A／R／T，D 和手動改過的 D 保留
  var F=nqFocus(NQ.fid),v=nqVisible(F,NQ.ans),sys=nqPatientSys(NQ.pid),S=nqSecs(F);
  ['A','R','T'].forEach(function(k){NQ.txt[k]=nqNumber(nqBuildLines(F,S[k],v.ans,sys));});
}
function nqROut(){
  var F=nqFocus(NQ.fid),sys=nqPatientSys(NQ.pid),S=nqSecs(F);
  nqHeader(nqPtLabel()+'　'+F.name,'產生結果，可以直接修改',true);
  var T={D:'D　Data（資料）',A:'A　Action（措施）',R:'R　Response（反應）',T:'T　Teaching（衛教）'},h='';
  ['D','A','R','T'].forEach(function(k){
    h+='<section class="nq-out"><div class="nq-oh"><b>'+T[k]+'</b><button class="nq-copy" data-act="copy" data-k="'+k+'">複製</button></div>'
      +'<textarea class="nq-ta" data-k="'+k+'" rows="'+Math.max(3,Math.min(10,(NQ.txt[k]||'').split('\n').length+1))+'" spellcheck="false" placeholder="'+(k==='R'?'（這個焦點沒有 R 預設句，可以自己輸入）':'')+'">'+nqEsc(NQ.txt[k])+'</textarea></section>';
  });
  if(nqUses(F,S,'gcs')&&!sys.gcs)h+='<div class="nq-warn">交班單這位病人還沒填 GCS，D 裡已略過。</div>';
  if(nqUses(F,S,'o2')&&!sys.o2)h+='<div class="nq-warn">交班單這位病人還沒填氧氣，D 裡已略過。</div>';
  if(NQ_UNFILLED>0||/＿＿/.test(NQ.txt.D+NQ.txt.A+NQ.txt.R+NQ.txt.T))h+='<div class="nq-warn">文字裡 ( ) 括號的是「提示」，代表這裡還沒填，複製後請自己把括號換成實際內容。</div>';
  h+='<button class="nq-link" data-act="art-edit">⚙ 調整「我的 A／R／T 句子」</button>';
  nqBody(h);
  var foot=document.getElementById('nqFoot');foot.style.display='flex';
  foot.innerHTML='<button class="nq-btn" data-act="pt-again">換病人</button><button class="nq-btn" data-act="focus-again">換焦點</button><button class="nq-btn nq-btn-p" data-act="copy" data-k="ALL">全部複製</button>';
}
function nqRArt(){
  var F=nqFocus(NQ.fid);
  nqHeader('我的 A／R／T',F.name+'　只影響你自己',true);
  nqBody('<div id="nqArtBox"></div>');
  nqSecEditor(document.getElementById('nqArtBox'),{
    secs:['A','R','T'],
    qs:function(){return (nqFocus(NQ.fid)||{}).qs||[];},
    get:function(){var m=nqMyArt(NQ.fid),F2=nqFocus(NQ.fid);return m||{A:(F2.A||[]).map(nqLineObj),R:(F2.R||[]).map(nqLineObj),T:(F2.T||[]).map(nqLineObj)};},
    set:function(o){nqSaveMyArt(NQ.fid,o);},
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
  if(t.classList&&t.classList.contains('nq-ta')&&t.dataset.k&&NQ.txt)NQ.txt[t.dataset.k]=t.value;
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
      NQ.fid=ds.fid;NQ.ans={};
      var vis=nqVisList();
      if(vis.length){NQ.qid=vis[0].id;NQ.step='q';nqRender();}else nqMakeOut();
      break;}
    case 'opt':{
      var q=nqQ(nqFocus(NQ.fid),NQ.qid);
      if(q.type==='multi'){
        var arr=Array.isArray(NQ.ans[q.id])?NQ.ans[q.id]:[],i=arr.indexOf(ds.v);
        if(i>=0)arr.splice(i,1);else arr.push(ds.v);
        NQ.ans[q.id]=arr;a.classList.toggle('on');
      } else {NQ.ans[q.id]=ds.v;nqNext();}
      break;}
    case 'next':nqNext();break;
    case 'skip':{
      var q3=nqQ(nqFocus(NQ.fid),NQ.qid);
      NQ.ans[q3.id]=(q3.type==='multi')?[]:'';
      var vis3=nqVisList(),ids=vis3.map(function(x){return x.id;}),k=ids.indexOf(NQ.qid);
      if(k<vis3.length-1){NQ.qid=vis3[k+1].id;nqRender();}else nqMakeOut();
      break;}
    case 'copy':{
      if(ds.k==='ALL')nqCopyText(['D','A','R','T'].map(function(k2){return k2+'：'+(NQ.txt[k2]||'');}).join('\n'),'D／A／R／T');
      else nqCopyText(NQ.txt[ds.k]||'',ds.k);
      break;}
    case 'art-edit':NQ.step='art';nqRender();break;
  }
}
