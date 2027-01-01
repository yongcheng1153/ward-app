/* modules/clinical-pricing-edit.js — 計價單：編輯器
   ‧ prPick：搜尋並選一個項目
   ‧ prComboEditor：連鎖組合（問題＋帶出項目的規則）——系統管理（公版）與「我的組合」（個人）共用
   ‧ 系統管理「計價單設定」：表單版面（欄／分組／項目／停用）、一整串設定（快捷鍵）、狀態對照、已停用項目
   依賴：clinical-pricing.js、clinical-notes-edit.js（nqDrag 拖曳排序） */

/* ───────── 項目挑選器 ───────── */
function prPick(cb,title){
  var old=document.getElementById('prPickRoot');if(old)old.remove();
  var r=document.createElement('div');r.id='prPickRoot';r.className='pr-pick';
  r.innerHTML='<div class="pr-pick-h"><b>'+prE(title||'選擇項目')+'</b><button class="pr-btn" data-pk="x" style="height:36px">取消</button></div><div class="pr-search" style="padding:8px 12px 0"><input type="text" id="prPickQ" placeholder="搜尋名稱或代碼"></div><div id="prPickL" class="pr-pick-l"></div>';
  document.body.appendChild(r);
  var items=prIdx().items;
  function list(){
    var q=document.getElementById('prPickQ').value.trim().toLowerCase();
    var hit=items.filter(function(i){return !i.stop&&(!q||(i.name+i.code).toLowerCase().indexOf(q)>=0);}).slice(0,120);
    document.getElementById('prPickL').innerHTML=hit.map(function(i){return '<button class="pr-pick-i" data-pk="'+prE(i.id)+'">'+prE(i.name)+'<small>'+prE(i.code)+'　第'+i.col+'欄・'+prE(i.gname)+'</small></button>';}).join('')||'<div class="pr-hint" style="padding:16px">找不到</div>';
  }
  r.oninput=list;
  r.onclick=function(e){var b=e.target.closest('[data-pk]');if(!b)return;var v=b.dataset.pk;r.remove();if(v!=='x')cb(v);};
  list();setTimeout(function(){var q=document.getElementById('prPickQ');if(q)q.focus();},50);
}
function prItemName(id){var it=prIdx().by[id];return it?it.name:'（項目已刪除）';}

/* ───────── 條件編輯（最多 2 個條件，同時成立才算） ───────── */
function prCondRows(cond){
  if(!cond)return [];
  if(cond.all)return cond.all;
  return [cond];
}
function prCondRowHtml(c,qs,i){
  var q=c&&qs.filter(function(x){return x.id===c.q;})[0];
  var h='<div class="pr-crow" data-i="'+i+'"><select data-f="q"><option value="">'+(i?'再加一個條件…':'一定成立（沒有條件）')+'</option>'+qs.map(function(x){return '<option value="'+prE(x.id)+'"'+(c&&c.q===x.id?' selected':'')+'>'+prE(x.label||'（未命名問題）')+'</option>';}).join('')+'</select>';
  if(q){
    if(q.type==='yn')h+='<select data-f="v"><option value="是"'+(c.is==='是'?' selected':'')+'>答「是」</option><option value="否"'+(c.is==='否'?' selected':'')+'>答「否」</option></select>';
    else if(q.type==='choice'){var neg=c.not!==undefined,val=neg?c.not:c.is;h+='<select data-f="op"><option value="is"'+(neg?'':' selected')+'>是</option><option value="not"'+(neg?' selected':'')+'>不是</option></select><select data-f="v">'+(q.opts||[]).map(function(o){return '<option value="'+prE(o)+'"'+(val===o?' selected':'')+'>'+prE(o)+'</option>';}).join('')+'</select>';}
    else if(q.type==='multi'){var no=c.nohas!==undefined,v2=no?c.nohas:c.has;h+='<select data-f="op"><option value="has"'+(no?'':' selected')+'>有選</option><option value="nohas"'+(no?' selected':'')+'>沒選</option></select><select data-f="v">'+(q.opts||[]).map(function(o){return '<option value="'+prE(o)+'"'+(v2===o?' selected':'')+'>'+prE(o)+'</option>';}).join('')+'</select>';}
    else if(q.type==='num'){var lt=c.lt!==undefined;h+='<select data-f="op"><option value="gte"'+(lt?'':' selected')+'>≥</option><option value="lt"'+(lt?' selected':'')+'>＜</option></select><input type="number" data-f="v" value="'+(lt?c.lt:c.gte)+'" style="width:70px">';}
  }
  return h+'</div>';
}
function prCondHtml(cond,qs,path,label){
  var rows=prCondRows(cond),h='<div class="pr-cond" data-path="'+path+'"><span class="pr-cl">'+prE(label)+'</span>';
  rows.forEach(function(c,i){h+=prCondRowHtml(c,qs,i);});
  if(rows.length<2)h+=prCondRowHtml(null,qs,rows.length);
  return h+'</div>';
}
function prCondRead(el,qs){
  var out=[];
  [].forEach.call(el.querySelectorAll('.pr-crow'),function(row){
    var qv=row.querySelector('[data-f=q]').value;if(!qv)return;
    var q=qs.filter(function(x){return x.id===qv;})[0];if(!q)return;
    var opE=row.querySelector('[data-f=op]'),vE=row.querySelector('[data-f=v]'),op=opE?opE.value:'',v=vE?vE.value:'';
    var c={q:qv};
    if(q.type==='yn')c.is=v||'是';
    else if(q.type==='choice'){v=v||(q.opts||[])[0]||'';if(op==='not')c.not=v;else c.is=v;}
    else if(q.type==='multi'){v=v||(q.opts||[])[0]||'';if(op==='nohas')c.nohas=v;else c.has=v;}
    else if(q.type==='num'){var n=+v||0;if(op==='lt')c.lt=n;else c.gte=n;}
    out.push(c);
  });
  return out.length===0?null:(out.length===1?out[0]:{all:out});
}

/* ───────── 組合編輯器 ───────── */
var PR_QTYPES=[['yn','是／否'],['choice','單選'],['multi','複選'],['num','數字']];
function prNewId(prefix,list){var n=1;while(list.some(function(x){return x.id===prefix+n;}))n++;return prefix+n;}
/* 重畫編輯區時保持捲動位置（避免整頁跳回最上方） */
function prSetHtml(box,h,after){   // after：還原捲動位置之後再執行（例如把某一列對齊到原本在畫面上的位置）
  var sp=[],n=box;while(n){if(n.scrollTop>0)sp.push([n,n.scrollTop]);n=n.parentNode;}
  var wy=window.pageYOffset,wx=window.pageXOffset,mh=box.offsetHeight;
  box.style.minHeight=mh+'px';box.innerHTML=h;
  sp.forEach(function(x){x[0].scrollTop=x[1];});window.scrollTo(wx,wy);if(after)after();
  requestAnimationFrame(function(){box.style.minHeight='';sp.forEach(function(x){x[0].scrollTop=x[1];});window.scrollTo(wx,wy);if(after)after();});
}
/* 編輯器的浮動提示（系統管理頁沒有計價頁的 prToast） */
function prEdMsg(t){
  var m=document.getElementById('prEdMsg');if(!m){m=document.createElement('div');m.id='prEdMsg';m.className='pr-edmsg';document.body.appendChild(m);}
  m.textContent=t;m.classList.add('show');clearTimeout(prEdMsg._t);prEdMsg._t=setTimeout(function(){m.classList.remove('show');},2600);
}
var PR_EDBLK=null;   // 目前的連動規則編輯器有「選了數量卻沒填」的規則時，回傳提示文字（切換分頁前要先問）
function prComboEditor(box,cfg){
  var lk=!!cfg.link;   // 一整串設定（公版快捷鍵）：每一項有固定計價＋條件計價，標題列直接編輯；否則是「我的組合」那種簡單組合
  var open=null,anchor=null,post=null;   // anchor＝{ci,top}：重畫後，第 ci 個的標題列要回到畫面上離頂端 top 的位置（展開／新增時，上方內容高度會變，不然畫面會亂跳）
  var gcol=(function(){try{return JSON.parse(ls('local_pr_gcol')||'{}')||{};}catch(_){return {};}})();   // 側邊群組的收合狀態（只存在這台裝置）
  function gcolSet(id,v){if(v)gcol[id]=1;else delete gcol[id];lsSet('local_pr_gcol',JSON.stringify(gcol));}
  var gf=lk?(PRA.gf||'all'):'all';       // 群組篩選：all＝全部、none＝未分組、其他＝群組 id
  function arr(){return cfg.get()||[];}
  function fls(){return cfg.folders?(cfg.folders.get()||[]):[];}
  function fall(){return fls().map(function(f){return {id:f.id,name:f.name,own:1};}).concat(cfg.folders&&cfg.folders.extra?cfg.folders.extra().map(function(f){return {id:f.id,name:f.name};}):[]);}
  function fname(id){var r=fall().filter(function(f){return f.id===id;})[0];return r?r.name:'';}
  function setGf(v){gf=v;if(lk)PRA.gf=v;}
  function vis(c){if(!lk||gf==='all')return true;if(gf==='none')return !c.gid||!fname(c.gid);return c.gid===gf;}
  function syncFd(){   // 改群組名稱時，直接更新畫面上的文字（不重繪，才不會打字被打斷、也不會吃掉剛點的按鈕）
    var fl=fall();
    box.querySelectorAll('select[data-f=cgid]').forEach(function(sel){for(var i=0;i<sel.options.length;i++){var o=sel.options[i];if(!o.value)continue;var f=fl.filter(function(x){return x.id===o.value;})[0];if(f)o.textContent=(f.own?'':'公版：')+(f.name||'（未命名）');}});
    box.querySelectorAll('[data-gn]').forEach(function(el){var n=fname(el.getAttribute('data-gn'));el.textContent='📁 '+(n||'（未命名）');});
  }
  function grpHtml(a){   // 左邊「群組」欄：每個群組列出所屬的快捷鍵，點群組＝只看那一組，點快捷鍵＝直接展開編輯
    var fl=fls(),h='<div class="pr-grph"><b>群組</b><button class="pr-add" data-a="addfd">＋新增群組</button></div>';
    var nNone=a.filter(function(c){return !c.gid||!fname(c.gid);}).length;
    h+='<button class="pr-gr'+(gf==='all'?' on':'')+'" data-a="gf" data-g="all"><span>全部</span><i>'+a.length+'</i></button>';
    fl.forEach(function(f,fi){
      var ms=a.map(function(c,ci){return {c:c,ci:ci};}).filter(function(x){return x.c.gid===f.id;});
      var cl=!!gcol[f.id];
      h+='<div class="pr-gbox'+(gf===f.id?' on':'')+(cl?' cl':'')+'"><div class="pr-grow"><span class="pr-gdh" title="按住上下拖曳，調整群組順序" aria-label="拖曳調整順序">⋮⋮</span><button class="pr-gtri" data-a="gtog" data-g="'+prE(f.id)+'" aria-expanded="'+(cl?'false':'true')+'" aria-label="'+(cl?'展開':'收合')+'群組">'+(cl?'▸':'▾')+'</button><button class="pr-gic" data-a="gf" data-g="'+prE(f.id)+'" aria-label="只看這個群組">📁</button><input class="pr-pi" data-f="fdname" data-fi="'+fi+'" value="'+prE(f.name||'')+'" placeholder="群組名稱"><i>'+ms.length+'</i><button class="pr-x" data-a="delfd" data-fi="'+fi+'" aria-label="刪除群組">✕</button></div>';
      if(!cl&&ms.length){h+='<div class="pr-gmem">'+ms.map(function(x){return '<div class="pr-gm"><button data-a="gopen" data-c="'+x.ci+'">'+prE(x.c.icon||'🧾')+' '+prE(x.c.name||'（未命名）')+'</button><button class="pr-x" data-a="gout" data-c="'+x.ci+'" aria-label="移出群組" title="移出這個群組">✕</button></div>';}).join('')+'</div>';}
      var rest=a.map(function(c,ci){return {c:c,ci:ci};}).filter(function(x){return x.c.gid!==f.id;});
      if(!cl&&rest.length)h+='<select class="pr-cs pr-gadd" data-f="gadd" data-g="'+prE(f.id)+'"><option value="">＋加入快捷鍵…</option>'+rest.map(function(x){return '<option value="'+x.ci+'">'+prE(x.c.name||'（未命名）')+'</option>';}).join('')+'</select>';
      h+='</div>';
    });
    h+='<button class="pr-gr'+(gf==='none'?' on':'')+'" data-a="gf" data-g="none"><span>（未分組）</span><i>'+nNone+'</i></button>';
    return h;
  }
  function folderSec(a){   // 「我的組合」編輯頁用的群組區
    var fl=fls(),h='<div class="pr-fsec"><div class="pr-ash">📁 群組</div>';
    fl.forEach(function(f,fi){
      var n=a.filter(function(c){return c.gid===f.id;}).length;
      h+='<div class="pr-frow"><span class="pr-gdh" title="按住上下拖曳，調整群組順序" aria-label="拖曳調整順序">⋮⋮</span><span class="pr-fico">📁</span><input class="pr-pi" style="flex:1" data-f="fdname" data-fi="'+fi+'" value="'+prE(f.name||'')+'" placeholder="群組名稱，例如：管路"><span class="pr-fcnt">'+n+' 個組合</span><button class="pr-x" data-a="delfd" data-fi="'+fi+'" aria-label="刪除群組">✕</button></div>';
    });
    return h+'<button class="pr-add" data-a="addfd">＋新增群組</button></div>';
  }
  /* —— 「選了數量卻沒填」：連動規則裡，選「數量」就一定要填數字（存成 qty:0 當作還沒填完），沒填完之前擋掉其他操作 —— */
  function isBad(r){return typeof r.qty==='number'&&!(r.qty>0)&&!(r.item&&prCq(r.item));}
  function firstBad(){
    var a=arr();
    for(var ci=0;ci<a.length;ci++){
      var Ls=['fixed','rules'];
      for(var li=0;li<2;li++){var rs=a[ci][Ls[li]]||[];for(var ri=0;ri<rs.length;ri++)if(isBad(rs[ri]))return {ci:ci,L:Ls[li],ri:ri};}
    }
    return null;
  }
  function blocked(own){
    var bd=lk&&firstBad();if(!bd)return false;
    if(own&&own(bd))return false;
    prEdMsg('請先把「數量」的數字填好（不想要這一列就按它的 ✕），才能做其他操作');
    var el=box.querySelector('.pr-lnum.bad');if(el)el.focus();
    return true;
  }
  function gsel(c,ci){return '<select class="pr-cs pr-hg" data-f="cgid" data-c="'+ci+'" aria-label="群組"><option value="">（未分組）</option>'+fall().map(function(f){return '<option value="'+prE(f.id)+'"'+(c.gid===f.id?' selected':'')+'>'+(f.own?'':'公版：')+prE(f.name||'（未命名）')+'</option>';}).join('')+'</select>';}
  function render(){
    var a=arr(),h='';
    if(lk)PR_EDBLK=function(){return firstBad()?'「數量」還沒填數字，請先填好再切換':'';};
    if(cfg.note)h+='<div class="pr-hint">'+prE(cfg.note)+'</div>';
    if(lk)h+='<div class="pr-setwrap"><aside class="pr-grp">'+grpHtml(a)+'</aside><div class="pr-setmain">';
    else h+='<div class="pr-hint">組合＝「問幾個問題 → 依答案帶出一整組要計價的項目」。每個組合是一顆按鈕，會出現在計價頁的「我常用」。按住 ⋮⋮ 上下拖曳調整順序。</div>'+(cfg.folders?folderSec(a):'');
    h+='<div class="pr-alist" data-list="combos">';
    var shown=0;
    a.forEach(function(c,ci){
      if(!vis(c))return;shown++;
      var o=open===c.id;
      h+='<div class="pr-ce nq-sr" data-ci="'+ci+'"><div class="pr-ceh'+(lk&&o?' ed':'')+'">'+((lk&&gf!=='all')?'<span class="pr-dhx"></span>':'<span class="nq-dh">⋮⋮</span>');
      if(lk&&o){   // 展開＝標題列就是編輯列：圖示／名稱／群組／常用按鈕／觸發項目
        h+='<div class="pr-hmain"><input class="pr-pi pr-hic" data-f="icon" data-c="'+ci+'" value="'+prE(c.icon||'')+'" placeholder="🧾" maxlength="4" aria-label="圖示">'
          +'<input class="pr-pi pr-hnm" data-f="name" data-c="'+ci+'" value="'+prE(c.name||'')+'" placeholder="名稱" aria-label="名稱">'
          +gsel(c,ci)
          +'<label class="pr-ck2 pr-hk1" title="病人頁「常用」那排會出現這顆按鈕，點一下把固定計價的項目列入這位病人的常規"><input type="checkbox" data-f="lchip" data-c="'+ci+'"'+(c.chip?' checked':'')+'>常用按鈕</label>'
          +'<label class="pr-ck2 pr-hk1" title="在計價頁第一次記到「觸發項目」時自動啟動（固定計價直接加、條件計價跳出問題）"><input type="checkbox" data-f="ltr" data-c="'+ci+'"'+(c.tr?' checked':'')+'>觸發項目'+((c.trig||[]).length?'('+c.trig.length+')':'')+'</label></div>'
          +'<button class="pr-ceb pr-ctog" data-a="tog" data-c="'+ci+'" aria-label="收合">▾</button>';
      }else if(lk){   // 收合＝唯讀（只看摘要）
        h+='<button class="pr-ceb" data-a="tog" data-c="'+ci+'"><span class="pr-cename"><span class="pr-ico">'+prE(c.icon||'🧾')+'</span> '+prE(c.name||'（未命名）')+'</span><span class="pr-bdgs">'
          +(c.gid&&fname(c.gid)?'<small class="pr-bdg" data-gn="'+prE(c.gid)+'">📁 '+prE(fname(c.gid))+'</small>':'')
          +(c.qk?'<small class="pr-bdg">我常用</small>':'')+(c.chip?'<small class="pr-bdg">常用按鈕</small>':'')+(c.tr?'<small class="pr-bdg">觸發項目'+((c.trig||[]).length?'×'+c.trig.length:'')+'</small>':'')
          +'</span><i>▸</i></button>';
      }else{
        h+='<button class="pr-ceb" data-a="tog" data-c="'+ci+'">'+prE(c.icon||'🧾')+' '+prE(c.name||'（未命名）')+(cfg.folders&&c.gid&&fname(c.gid)?'<small class="pr-cfd" data-gn="'+prE(c.gid)+'">📁 '+prE(fname(c.gid))+'</small>':'')+'<i>'+(o?'▾':'▸')+'</i></button>';
      }
      h+='<button class="pr-x" data-a="dupc" data-c="'+ci+'" aria-label="複製">⧉</button><button class="pr-x" data-a="delc" data-c="'+ci+'" aria-label="刪除">✕</button></div>';
      if(o)h+=comboBody(c,ci);
      h+='</div>';
    });
    if(lk&&!shown)h+='<div class="pr-hint" style="margin:8px 2px">這個群組還沒有快捷鍵：在左邊用「＋加入快捷鍵…」加入，或按下面新增。</div>';
    h+='</div><button class="pr-add" data-a="addc">'+(lk?'＋新增快捷鍵':'＋新增組合')+'</button>';
    if(cfg.reset)h+='<button class="pr-link" data-a="reset">還原成程式預設</button>';
    if(lk)h+='</div></div>';
    var an=anchor,pp=post;anchor=null;post=null;
    prSetHtml(box,h,(an||pp)?function(){
      if(an){var el=box.querySelector('.pr-ce[data-ci="'+an.ci+'"]');if(el){var d=el.getBoundingClientRect().top-an.top;if(Math.abs(d)>1)window.scrollBy(0,d);}}
      if(pp)pp();
    }:null);
  }
  function qsHtml(c,ci){   // 問題卡片
    var h='';
    (c.qs||[]).forEach(function(q,qi){
      h+='<div class="pr-qcard"><div class="pr-qh"><input class="pr-pi" style="flex:1" placeholder="問句，例如：尿管尺寸？" data-f="qlabel" data-c="'+ci+'" data-q="'+qi+'" value="'+prE(q.label||'')+'">'
        +'<select class="pr-cs" data-f="qtype" data-c="'+ci+'" data-q="'+qi+'">'+PR_QTYPES.map(function(t){return '<option value="'+t[0]+'"'+(q.type===t[0]?' selected':'')+'>'+t[1]+'</option>';}).join('')+'</select>'
        +'<button class="pr-x" data-a="delq" data-c="'+ci+'" data-q="'+qi+'">✕</button></div>';
      if(q.type==='choice'||q.type==='multi')h+='<input class="pr-pi" style="width:100%;margin-top:6px" placeholder="選項，用「、」分開，例如：16Fr、18Fr" data-f="qopts" data-c="'+ci+'" data-q="'+qi+'" value="'+prE((q.opts||[]).join('、'))+'">';
      h+=prCondHtml(q.show,c.qs.slice(0,qi),'q:'+ci+':'+qi,'什麼時候問')+'</div>';
    });
    return h;
  }
  function lkRow(c,ci,r,ri,L){   // 一列：［項目（縮短）］［勾/數量］［數字］［詢問數量 開關］✕（同一行，省空間）
    var it=r.item,rcq=!!(it&&prCq(it)),isAns=typeof r.qty==='string'&&r.qty.charAt(0)==='@',cond=L==='rules';
    var mode=isAns?r.qty:((r.qty==='auto'||rcq)?'ck':'n'),nv=(isAns||r.qty==='auto')?'':(r.qty>0?r.qty:''),bad=isBad(r);
    var nums=cond?(c.qs||[]).filter(function(q){return q.type==='num';}):[];
    var opts=[['ck','勾'],['n','數量']];
    if(cond||c.tr||r.qty==='@qty')opts.push(['@qty','＝觸發項目數量']);
    nums.forEach(function(q){opts.push(['@'+q.id,'＝「'+(q.label||'數字題')+'」的答案']);});
    var cap=function(t){return ri===0?'<span class="pr-cap">'+t+'</span>':'';},ds='data-l="'+L+'" data-c="'+ci+'" data-r="'+ri+'"';
    return '<div class="pr-qcard pr-lrow"><div class="pr-lr1">'
      +'<label class="pr-lri">'+cap('項目')+'<button class="pr-pickbtn" data-a="pickr" '+ds+'>'+(it?prE(prItemName(it)):'＋選擇項目')+'</button></label>'
      +'<label>'+cap('勾/數量')+'<select class="pr-cs" data-f="lmode" '+ds+'>'+opts.map(function(o){return '<option value="'+prE(o[0])+'"'+(mode===o[0]?' selected':'')+'>'+prE(o[1])+'</option>';}).join('')+'</select></label>'
      +'<label>'+cap(isAns?'數字':'預設數字')+'<input type="number" class="pr-pi pr-lnum'+(bad?' bad':'')+'" data-f="lnum" '+ds+' min="1" value="'+nv+'"'+(isAns?' disabled placeholder="—"':' placeholder="'+(mode==='n'?'必填':'選填')+'"')+'></label>'
      +(isAns?'':'<button type="button" class="pr-sw sm'+(r.ask?' on':'')+'" data-a="lask" '+ds+' role="switch" aria-checked="'+(r.ask?'true':'false')+'" title="開啟後，計價時會另外問這個項目要幾個（1～10，可略過；略過就用左邊的預設數字）"><i></i><span>詢問數量</span></button>')
      +'<span class="pr-cqt" style="'+(rcq?'':'display:none')+'" title="這個項目記成「勾＋數字」（✓2）。這是整個項目的設定，全系統一致">✓＋數字</span>'
      +'<button class="pr-x" data-a="delr" '+ds+' aria-label="刪除">✕</button></div>'
      +'<div class="pr-lbad"'+(bad?'':' style="display:none"')+'>選了「數量」就一定要填數字</div>'
      +(cond?prCondHtml(r['if'],c.qs||[],'r:'+ci+':'+ri,'什麼時候帶出'):'')+'</div>';
  }
  function comboBody(c,ci){
    var h='<div class="pr-cebody">';
    if(!lk){
      h+='<div class="pr-qrow"><label>圖示 <input class="pr-pi" style="width:56px" data-f="icon" data-c="'+ci+'" value="'+prE(c.icon||'')+'"></label><label style="flex:1">名稱 <input class="pr-pi" data-f="name" data-c="'+ci+'" value="'+prE(c.name||'')+'"></label></div>';
      if(cfg.folders){
        h+='<div class="pr-qrow"><label style="flex:1">放進群組 '+gsel(c,ci)+'</label></div>';
      }
    }
    if(lk){
      var hasCond=(c.qs||[]).length||(c.rules||[]).length;
      h+='<label class="pr-ck2 pr-qkrow" title="勾了，這一項會是計價視窗「我常用」裡的一顆按鈕（固定計價＋條件計價一起帶出）"><input type="checkbox" data-f="lqk" data-c="'+ci+'"'+(c.qk?' checked':'')+'>顯示在計價頁「我常用」當按鈕</label>';
      if(c.tr)h+='<div class="pr-ash">觸發項目（記到其中任何一個就啟動）</div><div class="pr-trigs">'+(c.trig||[]).map(function(id,i){return '<span class="pr-tag">'+prE(prItemName(id))+'<button data-a="deltrig" data-c="'+ci+'" data-i="'+i+'">✕</button></span>';}).join('')+'<button class="pr-add" style="min-height:32px" data-a="addtrig" data-c="'+ci+'">＋加觸發項目</button></div>';
      if(!c.qk&&!c.chip&&!c.tr)h+='<div class="pr-hint pr-lkw">還沒有啟動方式：勾「顯示在我常用」、標題列的「常用按鈕」或「觸發項目」其中一個，這一項才會用到。</div>';
      h+='<div class="pr-lkh2"><b>📌 固定計價</b><small>不用詢問，選了直接計價。「勾」＝打勾；「勾」＋填數字＝✓2；「數量」＝記數量（要填）</small></div>';
      (c.fixed||[]).forEach(function(r,ri){h+=lkRow(c,ci,r,ri,'fixed');});
      h+='<button class="pr-add" data-a="addr" data-l="fixed" data-c="'+ci+'">＋加計價項目</button>';
      if(c.tr&&(c.fixed||[]).length)h+='<label class="pr-ck2" style="margin-top:8px;display:flex;gap:6px;align-items:center"><input type="checkbox" data-f="lconfirm" data-c="'+ci+'"'+(c.confirm?' checked':'')+'>觸發時，固定計價加入前先讓我確認（不勾＝直接自動加，可按「復原」）</label>';
      h+='<div class="pr-lkh2"><b>🔗 條件計價</b><small>後續要確認的其他耗材：跳出問題，答完再帶出</small></div>';
      if(hasCond&&!c.tr&&!c.qk)h+='<div class="pr-hint pr-lkw">條件計價要靠「我常用」按鈕或「觸發項目」才會問。</div>';
      h+='<div class="pr-ash">① 問題（要跟護理師確認什麼）</div>'+qsHtml(c,ci)+'<button class="pr-add" data-a="addq" data-c="'+ci+'">＋新增問題</button>';
      h+='<div class="pr-ash">② 規則（依答案帶出哪些項目、幾個）</div>';
      (c.rules||[]).forEach(function(r,ri){h+=lkRow(c,ci,r,ri,'rules');});
      h+='<button class="pr-add" data-a="addr" data-l="rules" data-c="'+ci+'">＋新增規則</button>';
      return h+'</div>';
    }
    h+='<div class="pr-ash">① 問題（依序詢問；可設「什麼時候才問」）</div>'+qsHtml(c,ci)+'<button class="pr-add" data-a="addq" data-c="'+ci+'">＋新增問題</button>';
    h+='<div class="pr-ash">② 規則（依答案帶出哪些項目、幾個）</div>';
    (c.rules||[]).forEach(function(r,ri){
      var nums=(c.qs||[]).filter(function(q){return q.type==='num';}),isAns=typeof r.qty==='string'&&r.qty.charAt(0)==='@',rcq=!!(r.item&&prCq(r.item)),au=(r.qty==='auto'&&!rcq);
      h+='<div class="pr-qcard"><div class="pr-qh"><button class="pr-pickbtn" data-a="pickr" data-c="'+ci+'" data-r="'+ri+'">'+(r.item?prE(prItemName(r.item)):'＋選擇項目')+'</button><button class="pr-x" data-a="delr" data-c="'+ci+'" data-r="'+ri+'">✕</button></div>'
        +'<div class="pr-qrow" style="margin-top:6px"><label>'+(rcq?'✓＋數字 ':'數量 ')+'<select class="pr-cs" data-f="rmode" data-c="'+ci+'" data-r="'+ri+'"><option value="n"'+((isAns||au)?'':' selected')+'>'+(rcq?'固定數字':'固定數量')+'</option>'+(rcq?'':'<option value="auto"'+(au?' selected':'')+'>打勾（不填數量）</option>')+nums.map(function(q){return '<option value="@'+prE(q.id)+'"'+(r.qty==='@'+q.id?' selected':'')+'>＝「'+prE(q.label||'數字題')+'」的答案</option>';}).join('')+'</select></label>'
        +((isAns||au)?'':'<input type="number" class="pr-pi" style="width:70px" data-f="rqty" data-c="'+ci+'" data-r="'+ri+'" value="'+(+r.qty||1)+'" min="1">')
        +(r.item?'<label class="pr-ck2 pr-rcq" title="這是整個項目的設定（所有地方都一樣），也可以在「表單版面」改"><input type="checkbox" data-f="rcq" data-c="'+ci+'" data-r="'+ri+'"'+(rcq?' checked':'')+'>勾＋數字</label>':'')+'</div>'
        +(rcq?'<div class="pr-hint" style="margin:4px 0 0">這個項目是「勾＋數字」：記出來是 ✓ 加數字（例如 ✓2），數字就是左邊的數量。</div>':'')
        +prCondHtml(r['if'],c.qs||[],'r:'+ci+':'+ri,'什麼時候帶出')+'</div>';
    });
    h+='<button class="pr-add" data-a="addr" data-c="'+ci+'">＋新增規則</button>';
    return h+'</div>';
  }
  function save(a){cfg.set(a);}
  function RL(c,L){var k=(L==='fixed')?'fixed':'rules';c[k]=c[k]||[];return c[k];}
  function openEntry(ci){   // 從左邊群組欄點快捷鍵：展開並捲到那一項
    var a=arr(),c=a[ci];if(!c)return;
    open=c.id;if(!vis(c))setGf(c.gid&&fname(c.gid)?c.gid:'all');
    post=function(){var el=box.querySelector('.pr-ce[data-ci="'+ci+'"]');if(el)el.scrollIntoView({block:'start',behavior:'smooth'});};
    render();
  }
  box.onclick=function(e){
    var b=e.target.closest('[data-a]');if(!b||!box.contains(b))return;
    var d=b.dataset,act=d.a;
    if(blocked(function(bd){return act==='delr'&&(d.l||'rules')===bd.L&&+d.c===bd.ci&&+d.r===bd.ri;}))return;
    var a=arr(),ci=+d.c;
    if(act==='gf'){setGf((gf===d.g&&d.g!=='all')?'all':d.g);render();return;}
    if(act==='gtog'){gcolSet(d.g,!gcol[d.g]);render();return;}
    if(act==='gopen'){openEntry(ci);return;}
    if(act==='gout'){delete a[ci].gid;save(a);render();return;}
    if(act==='addfd'){var fl=fls().slice();fl.push({id:prNewId(cfg.folders.prefix||'f',fl),name:'新群組'});cfg.folders.set(fl);render();return;}
    if(act==='delfd'){var fl2=fls().slice(),fd=fl2[+d.fi];if(!fd)return;if(!confirm('刪除群組「'+fd.name+'」？\n裡面的'+(lk?'快捷鍵':'組合')+'不會被刪除，會變成未分組。'))return;
      fl2.splice(+d.fi,1);a.forEach(function(c){if(c.gid===fd.id)delete c.gid;});cfg.folders.set(fl2);save(a);if(gf===fd.id)setGf('all');render();return;}
    if(act==='tog'){var hd=b.closest('.pr-ce');anchor=hd?{ci:ci,top:hd.getBoundingClientRect().top}:null;open=open===a[ci].id?null:a[ci].id;render();return;}
    if(act==='addc'){
      var nc=lk?{id:prNewId('l',a),name:'新快捷鍵',icon:'🧾',qk:1,trig:[],fixed:[],qs:[],rules:[]}:{id:prNewId('c',a.concat(cfg.pub||[])),name:'新組合',icon:'🧾',qs:[],rules:[]};
      if(lk&&gf!=='all'&&gf!=='none')nc.gid=gf;
      a.push(nc);open=nc.id;anchor={ci:a.length-1,top:90};save(a);render();return;}
    if(act==='delc'){if(!confirm('刪除'+(lk?'快捷鍵':'組合')+'「'+a[ci].name+'」？'))return;a.splice(ci,1);save(a);render();return;}
    if(act==='dupc'){var cp=prClone(a[ci]);cp.id=prNewId(lk?'l':'c',a.concat(cfg.pub||[]));cp.name+='（複製）';a.splice(ci+1,0,cp);save(a);render();return;}
    if(act==='reset'){if(!confirm('還原成程式預設？目前的組合都會被覆蓋。'))return;cfg.reset();render();return;}
    var c=a[ci];
    if(act==='addtrig'){prPick(function(id){var a2=arr(),cc=a2[ci];cc.trig=cc.trig||[];if(cc.trig.indexOf(id)<0)cc.trig.push(id);cc.tr=1;save(a2);render();},'選擇觸發項目（記到它就啟動）');return;}
    if(act==='deltrig'){c.trig.splice(+d.i,1);save(a);render();return;}
    if(act==='lask'){   // 「詢問數量」開關：開＝計價時另外問這項要幾個（1～10，可略過）；勾模式要問數字，所以項目記成「勾＋數字」
      var lr0=RL(c,d.l)[+d.r];if(!lr0)return;
      if(lr0.ask)delete lr0.ask;else lr0.ask=1;
      if(lr0.item&&(lr0.qty==='auto'||prCq(lr0.item)))prSetCq(lr0.item,!!lr0.ask||(typeof lr0.qty==='number'&&lr0.qty>0));
      save(a);render();return;
    }
    if(act==='addq'){c.qs=c.qs||[];c.qs.push({id:prNewId('q',c.qs),label:'',type:'yn'});}
    else if(act==='delq'){var qid=c.qs[+d.q].id;c.qs.splice(+d.q,1);(c.rules||[]).forEach(function(r){stripQ(r['if'],qid,r);});c.qs.forEach(function(q){if(q.show)stripQ2(q,qid);});}
    else if(act==='addr'){RL(c,d.l).push({item:'',qty:lk?'auto':1});}
    else if(act==='delr')RL(c,d.l).splice(+d.r,1);
    else if(act==='pickr'){var L0=d.l;prPick(function(id){var a2=arr(),pr=RL(a2[ci],L0)[+d.r];pr.item=id;if(lk&&pr.ask&&(pr.qty==='auto'||prCq(id)))prSetCq(id,true);save(a2);render();});return;}
    save(a);render();
  };
  // 刪問題時，把用到該問題的條件一併拿掉
  function stripQ(cond,qid,r){if(!cond)return;var rows=prCondRows(cond).filter(function(x){return x.q!==qid;});r['if']=rows.length===0?undefined:(rows.length===1?rows[0]:{all:rows});if(r['if']===undefined)delete r['if'];}
  function stripQ2(q,qid){var rows=prCondRows(q.show).filter(function(x){return x.q!==qid;});if(!rows.length)delete q.show;else q.show=rows.length===1?rows[0]:{all:rows};}
  box.oninput=function(e){
    var t=e.target,f=t.dataset&&t.dataset.f;if(!f)return;
    if(f==='fdname'){var fl3=fls().slice();if(fl3[+t.dataset.fi]){fl3[+t.dataset.fi].name=t.value;cfg.folders.set(fl3);syncFd();}return;}
    if(f==='lnum'){   // 勾/數量旁邊的數字：「勾」沒填＝只有勾、有填＝勾＋數字；「數量」一定要填（沒填先存成 0）
      var a1=arr(),rr=RL(a1[+t.dataset.c],t.dataset.l)[+t.dataset.r],row=t.closest('.pr-lr1'),md=row.querySelector('[data-f=lmode]').value,n=Math.max(0,Math.round(+t.value)||0);
      if(md==='ck')rr.qty=n>0?n:'auto';else if(md==='n')rr.qty=n>0?n:0;
      save(a1);
      var bd=(md==='n'&&!(n>0));t.classList.toggle('bad',bd);var bm=row.parentNode.querySelector('.pr-lbad');if(bm)bm.style.display=bd?'':'none';
      return;
    }
    if(f==='icon'||f==='name'||f==='qlabel'||f==='qopts'||f==='rqty'){
      var a=arr(),c=a[+t.dataset.c];
      if(f==='icon')c.icon=t.value;else if(f==='name')c.name=t.value;
      else if(f==='qlabel')c.qs[+t.dataset.q].label=t.value;
      else if(f==='qopts')c.qs[+t.dataset.q].opts=t.value.split(/[、,，\n]+/).map(function(x){return x.trim();}).filter(Boolean);
      else if(f==='rqty')c.rules[+t.dataset.r].qty=Math.max(1,+t.value||1);
      save(a);
    }
  };
  // 改問題文字／選項後，只就地更新相關下拉選單（不重畫整個編輯器，才不會吃掉使用者下一個點擊）
  function patch(c,ci,qi){
    var q=c.qs[qi],ce=box.querySelector('.pr-ce[data-ci="'+ci+'"]');if(!ce)return;
    [].forEach.call(ce.querySelectorAll('select[data-f=q] option'),function(o){if(o.value===q.id)o.textContent=q.label||'（未命名問題）';});
    [].forEach.call(ce.querySelectorAll('select[data-f=rmode] option,select[data-f=lmode] option'),function(o){if(o.value==='@'+q.id)o.textContent='＝「'+(q.label||'數字題')+'」的答案';});
    if(q.type==='choice'||q.type==='multi'){
      [].forEach.call(ce.querySelectorAll('.pr-crow'),function(row){
        var qs=row.querySelector('select[data-f=q]'),v=row.querySelector('select[data-f=v]');
        if(!qs||!v||qs.value!==q.id)return;var cur=v.value;
        v.innerHTML=(q.opts||[]).map(function(o){return '<option value="'+prE(o)+'"'+(o===cur?' selected':'')+'>'+prE(o)+'</option>';}).join('');
      });
    }
  }
  box.onchange=function(e){
    var t=e.target,f=t.dataset&&t.dataset.f,a=arr();
    if(blocked(function(bd){return f==='lnum'&&(t.dataset.l||'rules')===bd.L&&+t.dataset.c===bd.ci&&+t.dataset.r===bd.ri;})){render();return;}
    if(f==='cgid'){var cc=a[+t.dataset.c];if(t.value)cc.gid=t.value;else delete cc.gid;save(a);var ac=box.querySelector('.pr-ce[data-ci="'+t.dataset.c+'"]');anchor=ac?{ci:+t.dataset.c,top:ac.getBoundingClientRect().top}:null;render();return;}
    if(f==='gadd'){var gi=+t.value;if(a[gi]){a[gi].gid=t.dataset.g;save(a);}render();return;}
    if(f==='lqk'){var lq=a[+t.dataset.c];lq.qk=t.checked?1:0;save(a);render();return;}
    if(f==='lchip'){var lc2=a[+t.dataset.c];if(t.checked)lc2.chip=1;else delete lc2.chip;save(a);render();return;}
    if(f==='ltr'){   // 標題列「觸發項目」：勾了才出現「＋加觸發項目」；取消會清掉已加的觸發項目
      var lt=a[+t.dataset.c];
      if(t.checked){lt.tr=1;open=lt.id;}
      else{if((lt.trig||[]).length&&!confirm('取消「觸發項目」會清掉已加的 '+lt.trig.length+' 個觸發項目，確定嗎？')){render();return;}delete lt.tr;lt.trig=[];}
      save(a);render();return;
    }
    if(f==='lmode'){   // 勾／數量／跟著觸發數量
      var lr=RL(a[+t.dataset.c],t.dataset.l)[+t.dataset.r],v=t.value,ne=t.closest('.pr-lr1').querySelector('[data-f=lnum]'),n=Math.max(0,Math.round(+ne.value)||0);
      if(v==='ck'){lr.qty=n>0?n:'auto';if(lr.item)prSetCq(lr.item,n>0||!!lr.ask);}
      else if(v==='n'){lr.qty=n>0?n:0;if(lr.item)prSetCq(lr.item,false);}
      else{lr.qty=v;delete lr.ask;}
      save(a);render();var bad=box.querySelector('.pr-lnum.bad');if(bad)bad.focus();return;
    }
    if(f==='lnum'){   // 離開數字格：「勾」有填數字＝這個項目記成 ✓＋數字（全系統一致）；沒填＝只有勾
      var nr=RL(a[+t.dataset.c],t.dataset.l)[+t.dataset.r],row=t.closest('.pr-lr1'),md=row.querySelector('[data-f=lmode]').value;
      if(md==='ck'&&nr.item)prSetCq(nr.item,(typeof nr.qty==='number'&&nr.qty>0)||!!nr.ask);
      var tg=row.querySelector('.pr-cqt');if(tg)tg.style.display=(nr.item&&prCq(nr.item))?'':'none';
      return;
    }
    if(f==='rcq'){var rr=a[+t.dataset.c].rules[+t.dataset.r];if(rr&&rr.item){prSetCq(rr.item,t.checked);if(t.checked&&rr.qty==='auto')rr.qty=1;save(a);}render();return;}
    if(f==='lconfirm'){var lc=a[+t.dataset.c];if(t.checked)lc.confirm=1;else delete lc.confirm;save(a);return;}
    if(f==='qtype'){var q=a[+t.dataset.c].qs[+t.dataset.q];q.type=t.value;if((q.type==='choice'||q.type==='multi')&&!q.opts)q.opts=[];save(a);render();return;}
    if(f==='rmode'){var r=a[+t.dataset.c].rules[+t.dataset.r];r.qty=t.value==='n'?1:t.value;save(a);render();return;}
    if(f==='qlabel'||f==='qopts'){patch(a[+t.dataset.c],+t.dataset.c,+t.dataset.q);return;}
    var cd=t.closest&&t.closest('.pr-cond');
    if(cd){
      var p=cd.dataset.path.split(':'),c=a[+p[1]];
      if(p[0]==='q'){var qs=c.qs.slice(0,+p[2]),v=prCondRead(cd,qs);if(v)c.qs[+p[2]].show=v;else delete c.qs[+p[2]].show;}
      else{var v2=prCondRead(cd,c.qs||[]);if(v2)c.rules[+p[2]]['if']=v2;else delete c.rules[+p[2]]['if'];}
      save(a);render();
    }
  };
  box.addEventListener('focusin',function(e){   // 數量沒填的時候，不讓游標跑去別的欄位
    var bd=lk&&firstBad();if(!bd)return;var t=e.target;
    if(!t.tagName||!/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)||(t.classList.contains('pr-lnum')&&t.classList.contains('bad')))return;
    blocked(null);
  });
  nqDrag(box,function(list,from,pos){if(blocked(null))return;var a=arr(),m=a.splice(from,1)[0];a.splice(pos,0,m);save(a);render();});
  if(cfg.folders||lk)nqDrag(box,function(list,from,pos){   // 群組也能拖曳調整順序（順序同時影響計價頁「我常用」裡的群組排列）
    if(blocked(null))return;var fl=fls().slice(),m=fl.splice(from,1)[0];if(!m)return;fl.splice(pos,0,m);cfg.folders.set(fl);render();
  },{h:'.pr-gdh',r:lk?'pr-gbox':'pr-frow',key:'grp'});
  render();
}

/* ───────── 系統管理：計價單設定 ───────── */
var PRA={tab:'form',col:0,openG:null,gf:'all'};
function togglePrAdmin(){
  var b=document.getElementById('prAdminBody'),ar=document.getElementById('prAdminArrow');if(!b)return;
  var open=b.style.display==='none';b.style.display=open?'block':'none';if(ar)ar.textContent=open?'▾':'▸';
  if(open)prAdminRender();
}
function prAdminRender(){
  var b=document.getElementById('prAdminBody');if(!b)return;
  PR_EDBLK=null;
  var tabs=[['form','表單版面'],['set','一整串設定'],['stop','已停用項目'],['cal','列印校正']];
  b.innerHTML='<div class="pr-seg" style="margin-bottom:12px;flex-wrap:wrap">'+tabs.map(function(t){return '<button data-adm="'+t[0]+'" class="'+(PRA.tab===t[0]?'on':'')+'">'+t[1]+'</button>';}).join('')+'</div><div id="prAdminTab"></div>';
  b.onclick=function(e){var x=e.target.closest('[data-adm]');if(x){var m=PR_EDBLK&&PR_EDBLK();if(m){prEdMsg(m);return;}PRA.tab=x.dataset.adm;prAdminRender();}};
  var box=document.getElementById('prAdminTab');
  if(PRA.tab==='form')prFormEditor(box);
  else if(PRA.tab==='set')prSetAdmin(box);
  else if(PRA.tab==='cal')prCalAdmin(box);
  else prStopList(box);
}

/* —— 表單版面編輯 —— */
function prFormSave(f){f.lay=2;lsSet(PR_FORM_KEY,JSON.stringify(f));}
function prRefs(id){
  var r={combos:[],links:[],st:[],rt:0};
  prSetAll().forEach(function(e){
    var inR=function(x){return x.item===id;};
    if((e.fixed||[]).some(inR)||(e.rules||[]).some(inR))r.combos.push(e.name);
    if((e.trig||[]).indexOf(id)>=0)r.links.push(e.name);
  });
  for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k&&k.indexOf(PR_U_PREFIX)===0){try{var u=JSON.parse(localStorage.getItem(k));Object.keys(u.pts||{}).forEach(function(p){if(((u.pts[p].rt)||[]).some(function(x){return x.id===id;}))r.rt++;});}catch(e){}}}
  return r;
}
function prRefText(r){var t=[];if(r.combos.length)t.push('快捷鍵：'+r.combos.join('、'));if(r.links&&r.links.length)t.push('觸發項目：'+r.links.join('、'));if(r.st.length)t.push('常用：'+r.st.join('、'));if(r.rt)t.push(r.rt+' 位病人的常規');return t.join('；');}
function prFormEditor(box){
  function F(){return prClone(prForm());}
  function render(){
    var f=prForm(),ci=Math.min(PRA.col,f.cols.length-1),col=f.cols[ci];
    var h='<div class="pr-hint">這裡的版面就是紙本的樣子：欄、分組、項目順序。院方改版時，在這裡照新的紙本調整，畫面和列印都會跟著變；已經設好的常規、組合不會壞（項目有固定編號）。</div>'
      +'<div class="pr-qrow"><label style="flex:1">表單版本 <input class="pr-pi" id="prFver" value="'+prE(f.version||'')+'"></label></div>'
      +'<div class="pr-seg" style="margin:10px 0">'+f.cols.map(function(c,i){return '<button data-fa="col" data-c="'+i+'" class="'+(i===ci?'on':'')+'">第 '+(i+1)+' 欄</button>';}).join('')+'</div>'
      +'<div class="pr-alist" data-list="grp">';
    h+='<div class="pr-qrow" style="margin-bottom:6px"><label>這一欄頂端空出幾列（第 1 欄放「約束」方塊用） <input type="number" class="pr-pi" style="width:64px" data-f="lead" min="0" max="10" value="'+(col.lead||0)+'"></label></div>';
    col.groups.forEach(function(g,gi){
      var o=PRA.openG===g.id;
      if(g.blank){h+='<div class="pr-ce nq-sr"><div class="pr-ceh"><span class="nq-dh">⋮⋮</span><b style="flex:1">▭ 空白列（紙本上留白的格子）</b><input type="number" class="pr-pi" style="width:60px;flex:none" data-f="gblank" data-g="'+gi+'" min="1" max="20" value="'+g.blank+'"> 列<button class="pr-x" data-fa="gdel" data-g="'+gi+'">✕</button></div></div>';return;}
      h+='<div class="pr-ce nq-sr"><div class="pr-ceh"><span class="nq-dh">⋮⋮</span><input class="pr-pi" style="flex:1" data-f="gname" data-g="'+gi+'" value="'+prE(g.name)+'"><button class="pr-ceb" style="flex:0 0 auto;padding:0 8px" data-fa="gtog" data-g="'+gi+'">'+g.items.length+' 項 '+(o?'▾':'▸')+'</button><button class="pr-x" data-fa="gdel" data-g="'+gi+'">✕</button></div>';
      if(o){
        h+='<div class="pr-cebody"><div class="pr-qrow"><label>搬到 <select class="pr-cs" data-f="gmove" data-g="'+gi+'">'+f.cols.map(function(c,i){return '<option value="'+i+'"'+(i===ci?' selected':'')+'>第 '+(i+1)+' 欄</option>';}).join('')+'</select></label></div><div class="pr-alist" data-list="it:'+gi+'">';
        g.items.forEach(function(it,ii){
          h+='<div class="pr-itrow nq-sr'+(it.stop?' stop':'')+'"><span class="nq-dh">⋮⋮</span><div class="pr-itf"><input class="pr-pi" style="width:96px;flex:none" data-f="icode" data-g="'+gi+'" data-i="'+ii+'" value="'+prE(it.code)+'" placeholder="代碼"><input class="pr-pi" style="flex:1" data-f="iname" data-g="'+gi+'" data-i="'+ii+'" value="'+prE(it.name)+'" placeholder="項目名稱"></div>'
            +'<div class="pr-ita"><label class="pr-ck2" title="打勾時要在 ✓ 旁邊寫一個數字（印成 ✓2）"><input type="checkbox" data-f="icq" data-g="'+gi+'" data-i="'+ii+'"'+(it.cq?' checked':'')+'>勾＋數字</label><label class="pr-ck2"><input type="checkbox" data-f="istop" data-g="'+gi+'" data-i="'+ii+'"'+(it.stop?' checked':'')+'>停用</label>'
            +'<select class="pr-cs" data-f="imove" data-g="'+gi+'" data-i="'+ii+'"><option value="">搬到分組…</option>'+f.cols.map(function(c,k){return c.groups.map(function(gg){return gg.id===g.id?'':'<option value="'+prE(gg.id)+'">第'+(k+1)+'欄・'+prE(gg.name)+'</option>';}).join('');}).join('')+'</select>'
            +'<button class="pr-x" data-fa="idel" data-g="'+gi+'" data-i="'+ii+'">✕</button></div></div>';
        });
        h+='</div><button class="pr-add" data-fa="iadd" data-g="'+gi+'">＋新增項目</button></div>';
      }
      h+='</div>';
    });
    h+='</div><button class="pr-add" data-fa="gadd">＋新增分組（加在這一欄最後）</button><button class="pr-add" data-fa="gblankadd">＋新增空白列（拖曳到想要的位置）</button><button class="pr-link" data-fa="reset">還原成程式預設版面</button>';
    prSetHtml(box,h);
  }
  function stamp(){var f=prForm();return f;}
  box.onclick=function(e){
    var b=e.target.closest('[data-fa]');if(!b||!box.contains(b))return;
    var d=b.dataset,act=d.fa,f=F(),ci=Math.min(PRA.col,f.cols.length-1),col=f.cols[ci];
    if(act==='col'){PRA.col=+d.c;PRA.openG=null;render();return;}
    if(act==='gtog'){var gid=col.groups[+d.g].id;PRA.openG=PRA.openG===gid?null:gid;render();return;}
    if(act==='gadd'){var all=[];f.cols.forEach(function(c){c.groups.forEach(function(g){all.push(g);});});var g={id:prNewId('g',all),name:'新分組',items:[]};col.groups.push(g);PRA.openG=g.id;prFormSave(f);render();return;}
    if(act==='gblankadd'){var al=[];f.cols.forEach(function(c){c.groups.forEach(function(g){al.push(g);});});col.groups.push({id:prNewId('k',al),name:'',blank:1,items:[]});prFormSave(f);render();return;}
    if(act==='gdel'){var gg=col.groups[+d.g];if(gg.items.length&&!confirm('分組「'+gg.name+'」裡還有 '+gg.items.length+' 個項目，要一起刪除？\n（建議改成「停用」或搬到別的分組）'))return;if(!gg.items.length&&!confirm('刪除分組「'+gg.name+'」？'))return;col.groups.splice(+d.g,1);prFormSave(f);render();return;}
    if(act==='iadd'){var g2=col.groups[+d.g],aid=[];f.cols.forEach(function(c){c.groups.forEach(function(x){x.items.forEach(function(i){aid.push(i);});});});g2.items.push({id:prNewId('n',aid.map(function(i){return {id:i.id};})),code:'',name:''});prFormSave(f);render();return;}
    if(act==='idel'){var it=col.groups[+d.g].items[+d.i],rf=prRefs(it.id);if(!confirm('刪除「'+it.name+'」？\n'+(prRefText(rf)?'它還被使用：'+prRefText(rf)+'\n刪除後那些地方會顯示「項目已刪除」。\n建議改用「停用」。':'（如果只是院方不再收費，建議改用「停用」，紙本位置才會保留。）')))return;col.groups[+d.g].items.splice(+d.i,1);prFormSave(f);render();return;}
    if(act==='reset'){if(!confirm('還原成程式預設版面？你調整過的版面、新增的項目會消失。'))return;lsRemove(PR_FORM_KEY);render();}
  };
  box.oninput=function(e){
    var t=e.target;
    if(t.id==='prFver'){var f=F();f.version=t.value;prFormSave(f);return;}
    var fl=t.dataset&&t.dataset.f;if(!fl)return;
    if(fl==='gblank'||fl==='lead'){var f3=F(),c3=f3.cols[Math.min(PRA.col,f3.cols.length-1)],n3=Math.max(fl==='lead'?0:1,Math.round(+t.value)||0);if(fl==='lead')c3.lead=n3;else c3.groups[+t.dataset.g].blank=n3;prFormSave(f3);return;}
    if(fl==='gname'||fl==='icode'||fl==='iname'){
      var f2=F(),col=f2.cols[Math.min(PRA.col,f2.cols.length-1)],g=col.groups[+t.dataset.g];
      if(fl==='gname')g.name=t.value;else if(fl==='icode')g.items[+t.dataset.i].code=t.value;else g.items[+t.dataset.i].name=t.value;
      prFormSave(f2);
    }
  };
  box.onchange=function(e){
    var t=e.target,fl=t.dataset&&t.dataset.f;if(!fl)return;
    var f=F(),ci=Math.min(PRA.col,f.cols.length-1),col=f.cols[ci];
    if(fl==='istop'){var it=col.groups[+t.dataset.g].items[+t.dataset.i];if(t.checked)it.stop=1;else delete it.stop;prFormSave(f);render();}
    else if(fl==='icq'){var it3=col.groups[+t.dataset.g].items[+t.dataset.i];if(t.checked)it3.cq=1;else delete it3.cq;prFormSave(f);render();}
    else if(fl==='gmove'){var to=+t.value;if(to===ci)return;var g=col.groups.splice(+t.dataset.g,1)[0];f.cols[to].groups.push(g);PRA.col=to;prFormSave(f);render();}
    else if(fl==='imove'&&t.value){var it2=col.groups[+t.dataset.g].items.splice(+t.dataset.i,1)[0];f.cols.forEach(function(c){c.groups.forEach(function(g){if(g.id===t.value)g.items.push(it2);});});prFormSave(f);render();}
  };
  nqDrag(box,function(list,from,pos){
    var f=F(),col=f.cols[Math.min(PRA.col,f.cols.length-1)],k=list.dataset.list;
    if(k==='grp'){var m=col.groups.splice(from,1)[0];col.groups.splice(pos,0,m);}
    else if(k.indexOf('it:')===0){var items=col.groups[+k.slice(3)].items,x=items.splice(from,1)[0];items.splice(pos,0,x);}
    prFormSave(f);render();
  });
  render();
}

/* —— 連動規則（含原本的「常用內含」）：固定計價＝不問問題、選了就直接計價；條件計價＝記到觸發項目後問問題、確認其他耗材 —— */
function prSetCq(id,on){   // 項目層級的「勾＋數字」開關（存在表單版面裡，所有地方共用）
  if(prCq(id)===!!on)return;   // 沒有變化就不要存（不然會把預設版面凍結成雲端的自訂版面）
  var f=prClone(prForm());
  f.cols.forEach(function(c){c.groups.forEach(function(g){(g.items||[]).forEach(function(it){if(it.id===id){if(on)it.cq=1;else delete it.cq;}});});});
  prFormSave(f);
}
function prSetAdmin(box){
  box.innerHTML='<div class="pr-hint">這是「公版」，所有使用者共用。每一個<b>快捷鍵</b>（例如「大量」「抽痰」）可以是計價頁「我常用」的按鈕、病人頁「常用」的按鈕，也可以在記到「觸發項目」時自動啟動。點開才能編輯；裡面分 <b>固定計價</b>（不用詢問，選了直接計價）和 <b>條件計價</b>（後續要確認的其他耗材）。</div>'
    +'<div id="prLkBox"></div>'
    +'<button class="pr-link" id="prSetReset">還原成程式預設（目前所有快捷鍵都會被覆蓋）</button>';
  prComboEditor(document.getElementById('prLkBox'),{link:true,pub:[],get:prSetAll,set:prSetSave,folders:{prefix:'f',get:prPubFolders,set:function(a){lsSet(PR_FOLDER_KEY,JSON.stringify(a));}}});
  document.getElementById('prSetReset').onclick=function(){if(PR_EDBLK&&PR_EDBLK()){prEdMsg(PR_EDBLK());return;}if(!confirm('還原成程式預設？目前所有快捷鍵（含常用按鈕、觸發項目）都會被覆蓋。'))return;prSetReset();prAdminRender();};
}

/* —— 已停用項目（另外列表，並顯示哪裡還在用） —— */
function prStopList(box){
  var items=prIdx().items.filter(function(i){return i.stop;});
  var h='<div class="pr-hint">已停用的項目：在紙本版面上仍留在原位並標「停用」（行政人員靠位置辨認），計價時不能再選。這裡列出它們還被哪些地方使用，方便你清理。</div>';
  if(!items.length)h+='<div class="pr-empty">目前沒有停用的項目。</div>';
  items.forEach(function(i){var rf=prRefText(prRefs(i.id));h+='<div class="pr-stopi"><div><b>'+prE(i.name)+'</b><small>'+prE(i.code)+'　第'+i.col+'欄・'+prE(i.gname)+'</small>'+(rf?'<small style="color:#b45309">仍被使用：'+prE(rf)+'</small>':'<small style="color:#16a34a">沒有地方在用</small>')+'</div><button class="pr-btn" style="height:34px" data-id="'+prE(i.id)+'">恢復啟用</button></div>';});
  prSetHtml(box,h);
  box.onclick=function(e){var b=e.target.closest('[data-id]');if(!b)return;var f=prClone(prForm());f.cols.forEach(function(c){c.groups.forEach(function(g){g.items.forEach(function(it){if(it.id===b.dataset.id)delete it.stop;});});});prFormSave(f);prStopList(box);};
}
