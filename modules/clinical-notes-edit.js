/* modules/clinical-notes-edit.js — 紀錄快速生成：編輯器
   ‧ nqSecEditor：編輯 D／A／R／T 的句子（文字、出現條件、拖曳排序）——系統管理（公版）與「我的 A／R／T」共用
   ‧ 系統管理：焦點（新增／改名／刪除／還原）、問題（問句、類型、選項、出現條件）、句子
   依賴：clinical-notes.js */

/* ───────── 拖曳排序：按住 ⋮⋮ 上下拖，放開後呼叫 done(清單元素, 原位置, 新位置)；只能在同一清單內移動 ───────── */
function nqDrag(box,done,opt){
  /* opt（選填）：{h:把手選擇器, r:列的 class, key:識別名}。給 key 時用 addEventListener（同一個 box 可以有好幾組拖曳，例如清單＋側邊群組），不給就維持原本的 box.onpointerdown */
  var H=(opt&&opt.h)||'.nq-dh',R=(opt&&opt.r)||'nq-sr';
  var fn=function(e){
    var hd=e.target.closest&&e.target.closest(H);if(!hd||!box.contains(hd))return;
    e.preventDefault();
    var row=hd.closest('.'+R),list=row.parentNode;
    var rows=[].slice.call(list.children).filter(function(c){return c.classList.contains(R);});
    var from=rows.indexOf(row),others=rows.filter(function(r){return r!==row;});
    var startY=e.clientY,lastY=startY,scrolled=0,pos=from,timer=null,sp=null;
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
  if(opt&&opt.key){box._nqk=box._nqk||{};if(box._nqk[opt.key])box.removeEventListener('pointerdown',box._nqk[opt.key]);box._nqk[opt.key]=fn;box.addEventListener('pointerdown',fn);}
  else box.onpointerdown=fn;
}

/* ───────── 「出現條件」小介面（單一條件：某題 是／不是 某答案） ───────── */
function nqCondHtml(cond,qs,owner){
  var h='<div class="nq-cond" data-owner="'+nqEsc(owner)+'"><span class="nq-cl">出現條件</span>';
  if(cond&&(cond.all||cond.any))return h+'<i class="nq-cx">複合條件（目前不能在畫面上改）</i></div>';
  h+='<select class="nq-cs" data-c="q"><option value="">一定出現</option>'
    +qs.map(function(q){return '<option value="'+nqEsc(q.id)+'"'+(cond&&cond.q===q.id?' selected':'')+'>'+nqEsc(q.label)+'</option>';}).join('')+'</select>';
  if(cond&&cond.q){
    var q=qs.filter(function(x){return x.id===cond.q;})[0],op=cond.not!==undefined?'not':'is',val=cond.not!==undefined?cond.not:cond.is;
    h+='<select class="nq-cs nq-cs-s" data-c="op"><option value="is"'+(op==='is'?' selected':'')+'>是</option><option value="not"'+(op==='not'?' selected':'')+'>不是</option></select>';
    if(q&&q.type==='yn')h+='<select class="nq-cs nq-cs-s" data-c="v"><option value="是"'+(val==='是'?' selected':'')+'>'+nqEsc(q.yes||'是')+'</option><option value="否"'+(val==='否'?' selected':'')+'>'+nqEsc(q.no||'否')+'</option></select>';
    else if(q&&(q.type==='choice'||q.type==='multi'))h+='<select class="nq-cs" data-c="v">'+(q.opts||[]).map(function(o){var t=nqOptT(o);return '<option value="'+nqEsc(t)+'"'+(val===t?' selected':'')+'>'+nqEsc(t)+'</option>';}).join('')+'</select>';
    else h+='<input class="nq-pi" data-c="v" value="'+nqEsc(val||'')+'" placeholder="答案">';
  }
  return h+'</div>';
}
function nqCondRead(el,qs){
  var qv=el.querySelector('[data-c=q]').value;if(!qv)return null;
  var q=qs.filter(function(x){return x.id===qv;})[0],opEl=el.querySelector('[data-c=op]'),vEl=el.querySelector('[data-c=v]');
  var op=opEl?opEl.value:'is',v=vEl?vEl.value:'';
  if(!vEl){ // 剛選了題目：給一個預設答案
    if(q&&q.type==='yn')v='是';else if(q&&(q.type==='choice'||q.type==='multi'))v=nqOptT((q.opts||[])[0]||'');
  }
  var c={q:qv};if(op==='not')c.not=v;else c.is=v;return c;
}

/* ───────── 編輯器：D／A／R／T 句子 ─────────
   cfg: {secs:['A','R','T'], qs():問題陣列, get():{A:[{t,if}],…}, set(obj), reset?(), resetText?, note?} */
function nqSecEditor(box,cfg){
  var TITLE={D:'D　Data（資料）',A:'A　Action（措施）',R:'R　Response（反應）',T:'T　Teaching（衛教）'},lastTa=null;
  function qs(){return cfg.qs()||[];}
  function render(){
    var o=cfg.get(),Q=qs(),h='<div class="nq-hint">'+(cfg.note?nqEsc(cfg.note)+'<br>':'')+'每一句可以設「出現條件」（例如：病人有用抗生素才出現）。第一句不用編號，產生時會自動在第二句起加上「2.」「3.」。按住 ⋮⋮ 上下拖曳調整順序。</div>';
    h+='<div class="nq-chips"><small>點一下插入到游標處：</small>';
    Q.forEach(function(q){h+='<button type="button" class="nq-chipb" data-ins="{'+nqEsc(q.id)+'}">'+nqEsc(q.id)+'</button>';});
    h+='<button type="button" class="nq-chipb nq-sys" data-ins="{gcs}">GCS</button><button type="button" class="nq-chipb nq-sys" data-ins="{o2}">氧氣</button>'
      +'<button type="button" class="nq-chipb nq-fn" data-ins="[[意識{gcs}，]]">〔整段可略〕</button>'
      +(Q.length?'<button type="button" class="nq-chipb nq-fn" data-ins="&lt;if '+nqEsc(Q[0].id)+'=是&gt;文字&lt;/if&gt;">〔條件文字〕</button>':'')+'</div>';
    cfg.secs.forEach(function(k){
      var lines=o[k]||[];
      h+='<div class="nq-asec"><div class="nq-ash">'+TITLE[k]+'</div><div class="nq-alist" data-list="sec:'+k+'">';
      lines.forEach(function(l,i){
        l=nqLineObj(l);
        h+='<div class="nq-sr nq-card2"><div class="nq-lt"><span class="nq-dh" aria-label="拖曳排序">⋮⋮</span><textarea class="nq-at" rows="2" data-k="'+k+'" data-i="'+i+'" spellcheck="false">'+nqEsc(l.t)+'</textarea>'
          +'<button type="button" class="nq-x" data-a="del" data-k="'+k+'" data-i="'+i+'" aria-label="刪除">✕</button></div>'
          +(Q.length?nqCondHtml(l['if'],Q,k+':'+i):'')+'</div>';
      });
      h+='</div><button type="button" class="nq-add" data-a="add" data-k="'+k+'">＋新增一句</button></div>';
    });
    if(cfg.reset)h+='<button type="button" class="nq-link" data-a="reset">'+nqEsc(cfg.resetText||'還原')+'</button>';
    box.innerHTML=h;
  }
  box.addEventListener('focusin',function(e){if(e.target.classList&&e.target.classList.contains('nq-at'))lastTa=e.target;});
  box.addEventListener('mousedown',function(e){if(e.target.closest&&e.target.closest('.nq-chipb'))e.preventDefault();});
  box.onclick=function(e){
    var ch=e.target.closest('[data-ins]');
    if(ch&&box.contains(ch)){
      if(!lastTa||!box.contains(lastTa)){nqToast&&nqToast('先點一下要插入的那一句');return;}
      var t=lastTa,s=t.selectionStart==null?t.value.length:t.selectionStart,en=t.selectionEnd==null?s:t.selectionEnd,ins=ch.dataset.ins;
      t.value=t.value.slice(0,s)+ins+t.value.slice(en);t.focus();t.setSelectionRange(s+ins.length,s+ins.length);
      t.dispatchEvent(new Event('input',{bubbles:true}));return;
    }
    var b=e.target.closest('[data-a]');if(!b||!box.contains(b))return;
    var o=cfg.get(),d=b.dataset.a,k=b.dataset.k;
    if(d==='add'){(o[k]=o[k]||[]).push({t:''});}
    else if(d==='del')o[k].splice(+b.dataset.i,1);
    else if(d==='reset'){if(!confirm('還原？目前這份的修改會被覆蓋。'))return;cfg.reset();render();return;}
    cfg.set(o);render();
  };
  box.oninput=function(e){
    var t=e.target;
    if(t.classList&&t.classList.contains('nq-at')){var o=cfg.get();if(o[t.dataset.k]&&o[t.dataset.k][+t.dataset.i]){o[t.dataset.k][+t.dataset.i]=Object.assign(nqLineObj(o[t.dataset.k][+t.dataset.i]),{t:t.value});cfg.set(o);}return;}
    if(t.matches&&t.matches('.nq-cond input[data-c=v]'))condChanged(t.closest('.nq-cond'),false);
  };
  box.onchange=function(e){
    var t=e.target;if(t.closest&&t.closest('.nq-cond')&&!(t.matches('input')))condChanged(t.closest('.nq-cond'),true);
  };
  function condChanged(el,rerender){
    var p=el.dataset.owner.split(':'),k=p[0],i=+p[1],o=cfg.get();if(!o[k]||!o[k][i])return;
    var l=nqLineObj(o[k][i]),c=nqCondRead(el,qs());
    if(c)l['if']=c;else delete l['if'];
    o[k][i]=l;cfg.set(o);if(rerender)render();
  }
  nqDrag(box,function(list,from,pos){
    var k=list.dataset.list.split(':')[1],o=cfg.get(),m=o[k].splice(from,1)[0];o[k].splice(pos,0,m);cfg.set(o);render();
  });
  render();
}

/* ───────── 系統管理：紀錄快速生成公版 ───────── */
var NQA={fid:null};
function toggleNqAdmin(){
  var b=document.getElementById('nqAdminBody'),ar=document.getElementById('nqAdminArrow');if(!b)return;
  var open=b.style.display==='none';
  b.style.display=open?'block':'none';if(ar)ar.textContent=open?'▾':'▸';
  if(open)nqAdminRender(NQA.fid||(nqFoci()[0]||{}).id);
}
function nqIdOk(id){return id&&!/[{}<>=!|\[\]\.\s]/.test(id);}
// 改問題代號時，句子、條件裡用到的地方一起改
function nqRenameRef(F,oldId,newId){
  var re1=new RegExp('\\{'+oldId.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(\\.p)?\\}','g'),re2=new RegExp('<if\\s+'+oldId.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(!?=)','g');
  function cond(c){if(!c)return;if(c.all)c.all.forEach(cond);else if(c.any)c.any.forEach(cond);else if(c.q===oldId)c.q=newId;}
  ['D','A','R','T'].forEach(function(k){
    F[k]=(F[k]||[]).map(function(l){l=nqLineObj(l);l.t=String(l.t||'').replace(re1,function(m,p){return '{'+newId+(p||'')+'}';}).replace(re2,function(m,op){return '<if '+newId+op;});cond(l['if']);return l;});
  });
  (F.qs||[]).forEach(function(q){cond(q.show);});
}
function nqAdminRender(fid){
  var b=document.getElementById('nqAdminBody');if(!b)return;
  var foci=nqFoci();if(!fid||!foci.some(function(f){return f.id===fid;}))fid=(foci[0]||{}).id;NQA.fid=fid;
  var F=foci.filter(function(f){return f.id===fid;})[0];
  var h='<div class="nq-hint">這裡是「公版」：每個焦點要問哪些問題、每一句 D／A／R／T 的文字與出現條件。每位使用者另外可以改自己的 A／R／T。</div>'
    +'<div class="nq-frow"><select id="nqAdminFocus" class="nq-sel">'+foci.map(function(f){return '<option value="'+nqEsc(f.id)+'"'+(f.id===fid?' selected':'')+'>'+nqEsc(f.name)+'</option>';}).join('')+'</select>'
    +'<button type="button" class="nq-add" data-fa="new">＋新增焦點</button></div>';
  if(F){
    h+='<div class="nq-frow"><input id="nqFname" class="nq-pi" value="'+nqEsc(F.name)+'" placeholder="焦點名稱">'
      +'<button type="button" class="nq-add" data-fa="reset"'+(nqDefaultFocus(F.id)?'':' disabled style="opacity:.4"')+'>還原此焦點</button>'
      +'<button type="button" class="nq-add" data-fa="del" style="color:#dc2626">刪除</button></div>'
      +'<div class="nq-asec"><div class="nq-ash">問題（回答這些，句子才知道要不要出現）</div><div id="nqQBox"></div></div>'
      +'<div id="nqSBox"></div>'
      +'<details class="nq-syn"><summary>句子語法說明</summary><div>'
      +'<b>{代號}</b>：換成這題的答案，沒回答就顯示括號提示，例如 (日期)，給新人看要填什麼。<br><b>{gcs}</b>、<b>{o2}</b>：交班單裡這位病人的 GCS、氧氣。<br>'
      +'<b>[[ … {代號} … ]]</b>：這一段裡只要有一個答案是空的，整段都不出現。<br>'
      +'<b>&lt;if 代號=答案&gt; … &lt;/if&gt;</b>：答案符合才出現（不等於寫 !=）。是非題的答案是「是」或「否」。<br>'
      +'<b>{代號.p}</b>：複選題選項如果設了「部位寫法」（選項寫成 磁釦=胸部），就用部位寫法，重複的會合併。</div></details>';
  } else h+='<div class="nq-empty">還沒有焦點，請按「＋新增焦點」。</div>';
  h+='<button type="button" class="nq-link" data-fa="resetall">還原全部焦點成程式預設</button>';
  b.innerHTML=h;
  b.querySelector('#nqAdminFocus').onchange=function(){nqAdminRender(this.value);};
  b.onclick=function(e){
    var a=e.target.closest('[data-fa]');if(!a)return;
    var fs=nqFoci(),act=a.dataset.fa;
    if(act==='new'){
      var nm=prompt('新焦點的名稱：');if(!nm||!nm.trim())return;
      var nid='f'+Date.now().toString(36);
      fs.push({id:nid,name:nm.trim(),qs:[],D:nqClone(NQ_DEFAULT_D),A:[],R:[],T:[]});nqSaveFoci(fs);nqAdminRender(nid);return;
    }
    if(act==='del'){
      if(!confirm('刪除焦點「'+F.name+'」？（使用者自己改過的 A／R／T 也會一起失效）'))return;
      nqSaveFoci(fs.filter(function(f){return f.id!==fid;}));nqAdminRender();return;
    }
    if(act==='reset'){
      var df=nqDefaultFocus(fid);if(!df)return;
      if(!confirm('把「'+F.name+'」還原成程式預設？你改過的問題和句子會被覆蓋。'))return;
      nqSaveFoci(fs.map(function(f){return f.id===fid?df:f;}));nqAdminRender(fid);return;
    }
    if(act==='resetall'){
      if(!confirm('把所有焦點還原成程式預設？你新增和修改的都會消失。'))return;
      lsRemove(NQ_KEY_F);nqAdminRender();
    }
  };
  b.oninput=function(e){
    if(e.target.id==='nqFname'){var fs=nqFoci();fs.forEach(function(f){if(f.id===fid)f.name=e.target.value;});nqSaveFoci(fs);}
  };
  if(F){
    nqQEditor(b.querySelector('#nqQBox'),fid,function(){nqAdminSecRender(b,fid);});
    nqAdminSecRender(b,fid);
  }
}
function nqAdminSecRender(b,fid){
  var box=b.querySelector('#nqSBox');if(!box)return;
  nqSecEditor(box,{
    secs:['D','A','R','T'],
    qs:function(){return (nqFocus(fid)||{}).qs||[];},
    get:function(){var F=nqFocus(fid),o={};['D','A','R','T'].forEach(function(k){o[k]=(F[k]||[]).map(nqLineObj);});return o;},
    set:function(o){var fs=nqFoci();fs.forEach(function(f){if(f.id===fid)['D','A','R','T'].forEach(function(k){f[k]=o[k]||[];});});nqSaveFoci(fs);}
  });
}

/* ───────── 編輯器：問題 ───────── */
var NQ_TYPES=[['yn','是非題（兩個按鈕）'],['choice','單選'],['multi','複選'],['text','文字'],['num','數字'],['date','日期'],['longtext','多行文字（貼上）']];
function nqOptsToText(opts){return (opts||[]).map(function(o){return typeof o==='string'?o:(o.p&&o.p!==o.t?o.t+'='+o.p:o.t);}).join('、');}
function nqTextToOpts(t){
  return String(t||'').split(/[、,，\n]+/).map(function(x){return x.trim();}).filter(Boolean).map(function(x){
    var m=/^(.+?)=(.+)$/.exec(x);return m?{t:m[1].trim(),p:m[2].trim()}:x;
  });
}
function nqQEditor(box,fid,onChange){
  function getF(){return nqFocus(fid);}
  function save(F){var fs=nqFoci();fs.forEach(function(f,i){if(f.id===fid)fs[i]=F;});nqSaveFoci(fs);}
  function render(){
    var F=getF(),qs=F.qs||[],h='<div class="nq-alist" data-list="qs">';
    qs.forEach(function(q,i){
      h+='<div class="nq-sr nq-card2"><div class="nq-lt"><span class="nq-dh" aria-label="拖曳排序">⋮⋮</span><input class="nq-pi nq-qlabel" data-f="label" data-i="'+i+'" value="'+nqEsc(q.label)+'" placeholder="問句，例如：病人有用抗生素嗎？">'
        +'<button type="button" class="nq-x" data-q="del" data-i="'+i+'" aria-label="刪除">✕</button></div>'
        +'<div class="nq-qrow"><label>代號 <input class="nq-pi nq-qid" data-f="id" data-i="'+i+'" value="'+nqEsc(q.id)+'"></label>'
        +'<label>類型 <select class="nq-cs" data-f="type" data-i="'+i+'">'+NQ_TYPES.map(function(t){return '<option value="'+t[0]+'"'+(q.type===t[0]?' selected':'')+'>'+t[1]+'</option>';}).join('')+'</select></label></div>';
      if(q.type==='yn')h+='<div class="nq-qrow"><label>「是」按鈕 <input class="nq-pi" data-f="yes" data-i="'+i+'" value="'+nqEsc(q.yes||'')+'" placeholder="是"></label><label>「否」按鈕 <input class="nq-pi" data-f="no" data-i="'+i+'" value="'+nqEsc(q.no||'')+'" placeholder="否"></label>'
        +'<label class="nq-ck"><input type="checkbox" data-f="def" data-i="'+i+'"'+(q.def==='holiday'?' checked':'')+'> 預設依今天是否週末</label></div>';
      if(q.type==='choice'||q.type==='multi')h+='<div class="nq-qrow"><label style="flex:1">選項（用「、」分開；部位寫法：磁釦=胸部）<input class="nq-pi" data-f="opts" data-i="'+i+'" value="'+nqEsc(nqOptsToText(q.opts))+'"></label></div>';
      if(q.type==='num')h+='<div class="nq-qrow"><label>單位 <input class="nq-pi" data-f="unit" data-i="'+i+'" value="'+nqEsc(q.unit||'')+'" placeholder="例如 mg/dl"></label></div>';
      if(q.type!=='yn'&&q.type!=='choice'&&q.type!=='multi')h+='<div class="nq-qrow"><label>沒回答時顯示的提示 <input class="nq-pi" data-f="ph" data-i="'+i+'" value="'+nqEsc(q.ph||'')+'" placeholder="(提示字)"></label></div>';
      h+=nqCondHtml(q.show,qs.slice(0,i),'q:'+i).replace('出現條件','這題什麼時候問')+'</div>';
    });
    h+='</div><button type="button" class="nq-add" data-q="add">＋新增問題</button>';
    box.innerHTML=h;
  }
  box.onclick=function(e){
    var a=e.target.closest('[data-q]');if(!a||!box.contains(a))return;
    var F=getF();F.qs=F.qs||[];
    if(a.dataset.q==='add'){
      var n=1;while(F.qs.some(function(q){return q.id==='問題'+n;}))n++;
      F.qs.push({id:'問題'+n,label:'',type:'yn',yes:'是',no:'否'});
    } else if(a.dataset.q==='del'){
      var q=F.qs[+a.dataset.i];if(!confirm('刪除問題「'+(q.label||q.id)+'」？用到它的句子會顯示括號提示。'))return;
      F.qs.splice(+a.dataset.i,1);
    }
    save(F);render();onChange&&onChange();
  };
  function apply(t,final){
    var F=getF(),q=(F.qs||[])[+t.dataset.i];if(!q)return;var f=t.dataset.f;
    if(f==='id'){
      if(!final)return;
      var nv=t.value.trim();
      if(nv===q.id)return;
      if(!nqIdOk(nv)||F.qs.some(function(x){return x.id===nv;})){alert('代號不能空白、不能重複，也不能含  { } < > = ! | [ ] . 或空白');t.value=q.id;return;}
      nqRenameRef(F,q.id,nv);q.id=nv;save(F);render();onChange&&onChange();return;
    }
    if(f==='type'){q.type=t.value;if(q.type==='yn'){q.yes=q.yes||'是';q.no=q.no||'否';}if((q.type==='choice'||q.type==='multi')&&!q.opts)q.opts=[];save(F);render();onChange&&onChange();return;}
    if(f==='def'){if(t.checked)q.def='holiday';else delete q.def;save(F);return;}
    if(f==='opts'){q.opts=nqTextToOpts(t.value);save(F);if(final)onChange&&onChange();return;}
    q[f]=t.value;save(F);
  }
  box.oninput=function(e){
    var t=e.target;if(t.dataset&&t.dataset.f&&t.dataset.f!=='type'&&t.dataset.f!=='def'&&t.dataset.f!=='id')apply(t,false);
    if(t.matches&&t.matches('.nq-cond input[data-c=v]'))condQ(t.closest('.nq-cond'),false);
  };
  box.onchange=function(e){
    var t=e.target;
    if(t.dataset&&t.dataset.f){apply(t,true);return;}
    if(t.closest&&t.closest('.nq-cond')&&!t.matches('input'))condQ(t.closest('.nq-cond'),true);
  };
  function condQ(el,rerender){
    var i=+el.dataset.owner.split(':')[1],F=getF(),q=(F.qs||[])[i];if(!q)return;
    var c=nqCondRead(el,F.qs.slice(0,i));if(c)q.show=c;else delete q.show;
    save(F);if(rerender){render();onChange&&onChange();}
  }
  nqDrag(box,function(list,from,pos){
    var F=getF(),m=F.qs.splice(from,1)[0];F.qs.splice(pos,0,m);save(F);render();onChange&&onChange();
  });
  render();
}
