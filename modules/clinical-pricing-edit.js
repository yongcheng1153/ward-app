/* modules/clinical-pricing-edit.js — 計價單：編輯器
   ‧ prPick：搜尋並選一個項目
   ‧ prComboEditor：連鎖組合（問題＋帶出項目的規則）——系統管理（公版）與「我的組合」（個人）共用
   ‧ 系統管理「計價單設定」：表單版面（欄／分組／項目／停用）、公版組合、狀態對照、已停用項目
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
function prComboEditor(box,cfg){
  var fx=cfg.kind==='f';   // 連動規則頁裡的「固定計價」（不問問題、選了直接計價）；否則是「條件計價」或一般公版組合／我的組合
  var open=null,anchor=null;   // anchor＝{ci,top}：重畫後，第 ci 個組合的標題列要回到畫面上離頂端 top 的位置（展開／新增組合時，上方內容高度會變，不然畫面會亂跳）
  function arr(){return cfg.get()||[];}
  function fls(){return cfg.folders?(cfg.folders.get()||[]):[];}
  function fall(){return fls().map(function(f){return {id:f.id,name:f.name,own:1};}).concat(cfg.folders&&cfg.folders.extra?cfg.folders.extra().map(function(f){return {id:f.id,name:f.name};}):[]);}
  function fname(id){var r=fall().filter(function(f){return f.id===id;})[0];return r?r.name:'';}
  function syncFd(){   // 改資料夾名稱時，直接更新畫面上的文字（不重繪，才不會打字被打斷、也不會吃掉剛點的按鈕）
    var fl=fall(),a=arr();
    box.querySelectorAll('select[data-f=cgid]').forEach(function(sel){for(var i=0;i<sel.options.length;i++){var o=sel.options[i];if(!o.value)continue;var f=fl.filter(function(x){return x.id===o.value;})[0];if(f)o.textContent=(f.own?'':'公版：')+(f.name||'（未命名）');}});
    box.querySelectorAll('.pr-ce').forEach(function(el,i){var c=a[i],s=el.querySelector('.pr-cfd');if(s&&c&&c.gid)s.textContent='📁 '+fname(c.gid);});
  }
  function folderSec(a){
    var fl=fls(),h='<div class="pr-fsec"><div class="pr-ash">📁 資料夾（「我常用」裡像 iPhone 資料夾一樣收納組合，點開才看到裡面的組合）</div>';
    if(!fl.length)h+='<div class="pr-hint" style="margin:4px 0 8px">還沒有資料夾。新增後，在下面每個組合裡選「放進資料夾」。</div>';
    fl.forEach(function(f,fi){
      var n=a.filter(function(c){return c.gid===f.id;}).length;
      h+='<div class="pr-frow"><span class="pr-fico">📁</span><input class="pr-pi" style="flex:1" data-f="fdname" data-fi="'+fi+'" value="'+prE(f.name||'')+'" placeholder="資料夾名稱，例如：管路"><span class="pr-fcnt">'+n+' 個組合</span><button class="pr-x" data-a="delfd" data-fi="'+fi+'" aria-label="刪除資料夾">✕</button></div>';
    });
    return h+'<button class="pr-add" data-a="addfd">＋新增資料夾</button></div>';
  }
  function render(){
    var a=arr(),h='';
    if(cfg.note)h+='<div class="pr-hint">'+prE(cfg.note)+'</div>';
    if(cfg.link&&fx)h+='<div class="pr-hint">啟動方式有兩種，可以只用一種、也可以兩種都用：<br>① 常用按鈕：病人頁「常用」那排會出現這顆按鈕，點一下就把下面的項目列入這位病人的常規。<br>② 觸發項目：在計價頁第一次記到它時，下面的項目自動加入（畫面會出現「復原」）。例如：記了氣切護理就自動加一包 Y 紗。</div><div class="pr-alist" data-list="combos">';
    else if(cfg.link)h+='<div class="pr-hint">條件計價＝記到觸發項目時，跳出視窗問幾個問題，答完再確認帶出哪些其他耗材。例如：記了抽痰就問用 12Fr 還是 14Fr 抽痰包。只有在計價頁按 ＋ 或 ✓ 第一次記該項目時才會觸發。</div><div class="pr-alist" data-list="combos">';
    else h+='<div class="pr-hint">組合＝「問幾個問題 → 依答案帶出一整組要計價的項目」。每個組合是一顆按鈕，會出現在計價頁的「我常用」。按住 ⋮⋮ 上下拖曳調整順序。</div>'+(cfg.folders?folderSec(a):'')+'<div class="pr-alist" data-list="combos">';
    a.forEach(function(c,ci){
      var o=open===c.id;
      h+='<div class="pr-ce nq-sr"><div class="pr-ceh"><span class="nq-dh">⋮⋮</span><button class="pr-ceb" data-a="tog" data-c="'+ci+'">'+(cfg.link?(fx?'📌':'🔗'):prE(c.icon||'🧾'))+' '+prE(c.name||'（未命名）')+(fx&&c.chip?'<small class="pr-cfd">常用按鈕</small>':'')+(cfg.folders&&c.gid&&fname(c.gid)?'<small class="pr-cfd">📁 '+prE(fname(c.gid))+'</small>':'')+'<i>'+(o?'▾':'▸')+'</i></button><button class="pr-x" data-a="dupc" data-c="'+ci+'" aria-label="複製">⧉</button><button class="pr-x" data-a="delc" data-c="'+ci+'" aria-label="刪除">✕</button></div>';
      if(o)h+=comboBody(c,ci);
      h+='</div>';
    });
    h+='</div><button class="pr-add" data-a="addc">'+(cfg.link?(fx?'＋新增固定計價':'＋新增條件計價'):'＋新增組合')+'</button>';
    if(cfg.reset)h+='<button class="pr-link" data-a="reset">還原成程式預設</button>';
    var an=anchor;anchor=null;
    prSetHtml(box,h,an?function(){var el=box.querySelectorAll('.pr-ce')[an.ci];if(el){var d=el.getBoundingClientRect().top-an.top;if(Math.abs(d)>1)window.scrollBy(0,d);}}:null);
  }
  function comboBody(c,ci){
    var h='<div class="pr-cebody"><div class="pr-qrow">'+(cfg.link?'':'<label>圖示 <input class="pr-pi" style="width:56px" data-f="icon" data-c="'+ci+'" value="'+prE(c.icon||'')+'"></label>')+'<label style="flex:1">名稱 <input class="pr-pi" data-f="name" data-c="'+ci+'" value="'+prE(c.name||'')+'"></label></div>';
    if(cfg.folders){
      var fo=fall();
      h+='<div class="pr-qrow"><label style="flex:1">放進資料夾 <select class="pr-cs" data-f="cgid" data-c="'+ci+'"><option value="">（不放資料夾）</option>'+fo.map(function(f){return '<option value="'+prE(f.id)+'"'+(c.gid===f.id?' selected':'')+'>'+(f.own?'':'公版：')+prE(f.name||'（未命名）')+'</option>';}).join('')+'</select></label></div>';
    }
    if(fx){
      h+='<div class="pr-ash">啟動方式</div><label class="pr-ck2" style="display:flex;gap:6px;align-items:center;margin:2px 0 6px"><input type="checkbox" data-f="lchip" data-c="'+ci+'"'+(c.chip?' checked':'')+'>① 常用按鈕：病人頁「常用」那排出現「'+prE(c.name||'名稱')+'」，點一下列入這位病人的常規</label>'
        +'<div class="pr-hint" style="margin:0 0 4px">② 觸發項目：記到其中任何一個就自動加入下面的項目</div><div class="pr-trigs">'+(c.trig||[]).map(function(id,i){return '<span class="pr-tag">'+prE(prItemName(id))+'<button data-a="deltrig" data-c="'+ci+'" data-i="'+i+'">✕</button></span>';}).join('')+'<button class="pr-add" style="min-height:32px" data-a="addtrig" data-c="'+ci+'">＋加觸發項目</button></div>';
      if(!c.chip&&!(c.trig||[]).length)h+='<div class="pr-hint" style="color:#b45309;margin-top:4px">還沒有啟動方式：勾「常用按鈕」，或加一個觸發項目，這一組才會用到。</div>';
    }
    else if(cfg.link){
      h+='<div class="pr-ash">⓪ 觸發項目（記到其中任何一個就啟動）</div><div class="pr-trigs">'+(c.trig||[]).map(function(id,i){return '<span class="pr-tag">'+prE(prItemName(id))+'<button data-a="deltrig" data-c="'+ci+'" data-i="'+i+'">✕</button></span>';}).join('')+'<button class="pr-add" style="min-height:32px" data-a="addtrig" data-c="'+ci+'">＋加觸發項目</button></div>';
    }
    if(!fx)h+='<div class="pr-ash">'+(cfg.link?'① 問題（要跟護理師確認什麼）':'① 問題（依序詢問；可設「什麼時候才問」）')+'</div>';
    (fx?[]:(c.qs||[])).forEach(function(q,qi){
      h+='<div class="pr-qcard"><div class="pr-qh"><input class="pr-pi" style="flex:1" placeholder="問句，例如：尿管尺寸？" data-f="qlabel" data-c="'+ci+'" data-q="'+qi+'" value="'+prE(q.label||'')+'">'
        +'<select class="pr-cs" data-f="qtype" data-c="'+ci+'" data-q="'+qi+'">'+PR_QTYPES.map(function(t){return '<option value="'+t[0]+'"'+(q.type===t[0]?' selected':'')+'>'+t[1]+'</option>';}).join('')+'</select>'
        +'<button class="pr-x" data-a="delq" data-c="'+ci+'" data-q="'+qi+'">✕</button></div>';
      if(q.type==='choice'||q.type==='multi')h+='<input class="pr-pi" style="width:100%;margin-top:6px" placeholder="選項，用「、」分開，例如：16Fr、18Fr" data-f="qopts" data-c="'+ci+'" data-q="'+qi+'" value="'+prE((q.opts||[]).join('、'))+'">';
      h+=prCondHtml(q.show,c.qs.slice(0,qi),'q:'+ci+':'+qi,'什麼時候問')+'</div>';
    });
    if(!fx)h+='<button class="pr-add" data-a="addq" data-c="'+ci+'">＋新增問題</button>';
    h+='<div class="pr-ash">'+(fx?'固定計價的項目':'② 規則（依答案帶出哪些項目、幾個）')+'</div>';
    (c.rules||[]).forEach(function(r,ri){
      var nums=fx?[]:(c.qs||[]).filter(function(q){return q.type==='num';}),isAns=typeof r.qty==='string'&&r.qty.charAt(0)==='@',rcq=!!(r.item&&prCq(r.item)),au=(r.qty==='auto'&&!rcq),hasTrig=(c.trig||[]).length>0;
      h+='<div class="pr-qcard"><div class="pr-qh"><button class="pr-pickbtn" data-a="pickr" data-c="'+ci+'" data-r="'+ri+'">'+(r.item?prE(prItemName(r.item)):'＋選擇項目')+'</button><button class="pr-x" data-a="delr" data-c="'+ci+'" data-r="'+ri+'">✕</button></div>'
        +'<div class="pr-qrow" style="margin-top:6px"><label>'+(rcq?'✓＋數字 ':'數量 ')+'<select class="pr-cs" data-f="rmode" data-c="'+ci+'" data-r="'+ri+'"><option value="n"'+((isAns||au)?'':' selected')+'>'+(rcq?'固定數字':'固定數量')+'</option>'+(rcq?'':'<option value="auto"'+(au?' selected':'')+'>打勾（不填數量）</option>')+((cfg.link&&(!fx||hasTrig))?'<option value="@qty"'+(r.qty==='@qty'?' selected':'')+'>＝觸發項目記的數量（會跟著增減）</option>':'')+nums.map(function(q){return '<option value="@'+prE(q.id)+'"'+(r.qty==='@'+q.id?' selected':'')+'>＝「'+prE(q.label||'數字題')+'」的答案</option>';}).join('')+'</select></label>'
        +((isAns||au)?'':'<input type="number" class="pr-pi" style="width:70px" data-f="rqty" data-c="'+ci+'" data-r="'+ri+'" value="'+(+r.qty||1)+'" min="1">')
        +(r.item?'<label class="pr-ck2 pr-rcq" title="這是整個項目的設定（所有地方都一樣），也可以在「表單版面」改"><input type="checkbox" data-f="rcq" data-c="'+ci+'" data-r="'+ri+'"'+(rcq?' checked':'')+'>勾＋數字</label>':'')+'</div>'
        +(rcq?'<div class="pr-hint" style="margin:4px 0 0">這個項目是「勾＋數字」：記出來是 ✓ 加數字（例如 ✓2），數字就是左邊的數量。</div>':'')
        +(fx?'':prCondHtml(r['if'],c.qs||[],'r:'+ci+':'+ri,'什麼時候帶出'))+'</div>';
    });
    h+='<button class="pr-add" data-a="addr" data-c="'+ci+'">'+(fx?'＋新增項目':'＋新增規則')+'</button>';
    if(cfg.link&&(fx?(c.trig||[]).length>0:!(c.qs||[]).length))h+='<label class="pr-ck2" style="margin-top:10px;display:flex;gap:6px;align-items:center"><input type="checkbox" data-f="lconfirm" data-c="'+ci+'"'+(c.confirm?' checked':'')+'>觸發時，加入前先讓我確認（不勾＝直接自動加，可按「復原」）</label>';
    return h+'</div>';
  }
  function save(a){cfg.set(a);}
  box.onclick=function(e){
    var b=e.target.closest('[data-a]');if(!b||!box.contains(b))return;
    var a=arr(),d=b.dataset,ci=+d.c,act=d.a;
    if(act==='addfd'){var fl=fls().slice();fl.push({id:prNewId(cfg.folders.prefix||'f',fl),name:'新資料夾'});cfg.folders.set(fl);render();return;}
    if(act==='delfd'){var fl2=fls().slice(),fd=fl2[+d.fi];if(!fd)return;if(!confirm('刪除資料夾「'+fd.name+'」？\n裡面的組合不會被刪除，會回到「我常用」最外層。'))return;
      fl2.splice(+d.fi,1);a.forEach(function(c){if(c.gid===fd.id)delete c.gid;});cfg.folders.set(fl2);save(a);render();return;}
    if(act==='tog'){var hd=b.closest('.pr-ce');anchor=hd?{ci:ci,top:hd.getBoundingClientRect().top}:null;open=open===a[ci].id?null:a[ci].id;render();return;}
    if(act==='addc'){var nc=cfg.link?{id:prNewId('l',cfg.allIds?cfg.allIds():a),name:fx?'新固定計價':'新條件計價',t:fx?'f':'c',chip:fx?1:undefined,trig:[],qs:[],rules:[]}:{id:prNewId('c',a.concat(cfg.pub||[])),name:'新組合',icon:'🧾',qs:[],rules:[]};a.push(nc);open=nc.id;anchor={ci:a.length-1,top:90};save(a);render();return;}
    if(act==='delc'){if(!confirm('刪除'+(cfg.link?'連動規則':'組合')+'「'+a[ci].name+'」？'))return;a.splice(ci,1);save(a);render();return;}
    if(act==='dupc'){var cp=prClone(a[ci]);cp.id=prNewId(cfg.link?'l':'c',cfg.allIds?cfg.allIds():a.concat(cfg.pub||[]));cp.name+='（複製）';a.splice(ci+1,0,cp);save(a);render();return;}
    if(act==='reset'){if(!confirm('還原成程式預設？目前的組合都會被覆蓋。'))return;cfg.reset();render();return;}
    var c=a[ci];
    if(act==='addtrig'){prPick(function(id){var a2=arr(),cc=a2[ci];cc.trig=cc.trig||[];if(cc.trig.indexOf(id)<0)cc.trig.push(id);save(a2);render();},'選擇觸發項目（記到它就啟動）');return;}
    if(act==='deltrig'){c.trig.splice(+d.i,1);save(a);render();return;}
    if(act==='addq'){c.qs=c.qs||[];c.qs.push({id:prNewId('q',c.qs),label:'',type:'yn'});}
    else if(act==='delq'){var qid=c.qs[+d.q].id;c.qs.splice(+d.q,1);(c.rules||[]).forEach(function(r){stripQ(r['if'],qid,r);});c.qs.forEach(function(q){if(q.show)stripQ2(q,qid);});}
    else if(act==='addr'){c.rules=c.rules||[];c.rules.push({item:'',qty:1});}
    else if(act==='delr')c.rules.splice(+d.r,1);
    else if(act==='pickr'){prPick(function(id){var a2=arr();a2[ci].rules[+d.r].item=id;save(a2);render();});return;}
    save(a);render();
  };
  // 刪問題時，把用到該問題的條件一併拿掉
  function stripQ(cond,qid,r){if(!cond)return;var rows=prCondRows(cond).filter(function(x){return x.q!==qid;});r['if']=rows.length===0?undefined:(rows.length===1?rows[0]:{all:rows});if(r['if']===undefined)delete r['if'];}
  function stripQ2(q,qid){var rows=prCondRows(q.show).filter(function(x){return x.q!==qid;});if(!rows.length)delete q.show;else q.show=rows.length===1?rows[0]:{all:rows};}
  box.oninput=function(e){
    var t=e.target,f=t.dataset&&t.dataset.f;if(!f)return;
    if(f==='fdname'){var fl3=fls().slice();if(fl3[+t.dataset.fi]){fl3[+t.dataset.fi].name=t.value;cfg.folders.set(fl3);syncFd();}return;}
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
    var q=c.qs[qi],ce=box.querySelectorAll('.pr-ce')[ci];if(!ce)return;
    [].forEach.call(ce.querySelectorAll('select[data-f=q] option'),function(o){if(o.value===q.id)o.textContent=q.label||'（未命名問題）';});
    [].forEach.call(ce.querySelectorAll('select[data-f=rmode] option'),function(o){if(o.value==='@'+q.id)o.textContent='＝「'+(q.label||'數字題')+'」的答案';});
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
    if(f==='cgid'){var cc=a[+t.dataset.c];if(t.value)cc.gid=t.value;else delete cc.gid;save(a);render();return;}
    if(f==='lchip'){var lc2=a[+t.dataset.c];if(t.checked)lc2.chip=1;else delete lc2.chip;save(a);render();return;}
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
  nqDrag(box,function(list,from,pos){var a=arr(),m=a.splice(from,1)[0];a.splice(pos,0,m);save(a);render();});
  render();
}

/* ───────── 系統管理：計價單設定 ───────── */
var PRA={tab:'form',col:0,openG:null};
function togglePrAdmin(){
  var b=document.getElementById('prAdminBody'),ar=document.getElementById('prAdminArrow');if(!b)return;
  var open=b.style.display==='none';b.style.display=open?'block':'none';if(ar)ar.textContent=open?'▾':'▸';
  if(open)prAdminRender();
}
function prAdminRender(){
  var b=document.getElementById('prAdminBody');if(!b)return;
  var tabs=[['form','表單版面'],['combo','公版組合'],['link','連動規則'],['stop','已停用項目'],['cal','列印校正']];
  b.innerHTML='<div class="pr-seg" style="margin-bottom:12px;flex-wrap:wrap">'+tabs.map(function(t){return '<button data-adm="'+t[0]+'" class="'+(PRA.tab===t[0]?'on':'')+'">'+t[1]+'</button>';}).join('')+'</div><div id="prAdminTab"></div>';
  b.onclick=function(e){var x=e.target.closest('[data-adm]');if(x){PRA.tab=x.dataset.adm;prAdminRender();}};
  var box=document.getElementById('prAdminTab');
  if(PRA.tab==='form')prFormEditor(box);
  else if(PRA.tab==='combo')prComboEditor(box,{get:prPubCombos,set:function(a){lsSet(PR_COMBO_KEY,JSON.stringify(a));},reset:function(){lsRemove(PR_COMBO_KEY);},pub:[],folders:{prefix:'f',get:prPubFolders,set:function(a){lsSet(PR_FOLDER_KEY,JSON.stringify(a));}},note:'這是「公版」，所有使用者共用；每個人還可以在自己的計價頁再加自己的組合。'});
  else if(PRA.tab==='link')prLinkAdmin(box);
  else if(PRA.tab==='cal')prCalAdmin(box);
  else prStopList(box);
}

/* —— 表單版面編輯 —— */
function prFormSave(f){f.lay=2;lsSet(PR_FORM_KEY,JSON.stringify(f));}
function prRefs(id){
  var r={combos:[],links:[],st:[],rt:0};
  prPubCombos().forEach(function(c){if((c.rules||[]).some(function(x){return x.item===id;}))r.combos.push(c.name);});
  prPubLinks().forEach(function(l){if((l.trig||[]).indexOf(id)>=0||(l.rules||[]).some(function(x){return x.item===id;}))r.links.push(l.name);});
  prCommon().forEach(function(c){if((c.items||[]).indexOf(id)>=0)r.st.push(c.name);});
  for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k&&k.indexOf(PR_U_PREFIX)===0){try{var u=JSON.parse(localStorage.getItem(k));Object.keys(u.pts||{}).forEach(function(p){if(((u.pts[p].rt)||[]).some(function(x){return x.id===id;}))r.rt++;});}catch(e){}}}
  return r;
}
function prRefText(r){var t=[];if(r.combos.length)t.push('組合：'+r.combos.join('、'));if(r.links&&r.links.length)t.push('連動規則：'+r.links.join('、'));if(r.st.length)t.push('常用：'+r.st.join('、'));if(r.rt)t.push(r.rt+' 位病人的常規');return t.join('；');}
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
  var f=prClone(prForm());
  f.cols.forEach(function(c){c.groups.forEach(function(g){(g.items||[]).forEach(function(it){if(it.id===id){if(on)it.cq=1;else delete it.cq;}});});});
  prFormSave(f);
}
function prLinkAdmin(box){
  var kinds=function(k){return prLkAll().filter(function(l){return l.t===k;});};
  var other=function(k){return prLkAll().filter(function(l){return l.t!==k;});};
  box.innerHTML='<div class="pr-hint">這是「公版」，所有使用者共用。「常用按鈕」和「連動規則」合在這一頁：<b>固定計價</b>不用詢問、選了就直接計價；<b>條件計價</b>要先確認問題再帶出其他耗材。每一項的 ✓ 都可以勾「勾＋數字」，記出來就是 ✓ 加數字。</div>'
    +'<div class="pr-lksec"><div class="pr-lkh">📌 固定計價<small>不用詢問，選擇後直接計價</small></div><div id="prLkFixed"></div></div>'
    +'<div class="pr-lksec"><div class="pr-lkh">🔗 條件計價<small>後續要確認的其他耗材（跳出問題，答完再確認）</small></div><div id="prLkCond"></div></div>'
    +'<button class="pr-link" id="prLkReset">還原成程式預設（固定計價與條件計價都會被覆蓋）</button>';
  var ids=function(){return prLkAll();};
  prComboEditor(document.getElementById('prLkFixed'),{kind:'f',link:true,pub:[],allIds:ids,
    get:function(){return kinds('f');},set:function(a){prLkSaveAll(a.concat(other('f')));}});
  prComboEditor(document.getElementById('prLkCond'),{kind:'c',link:true,pub:[],allIds:ids,
    get:function(){return kinds('c');},set:function(a){prLkSaveAll(other('c').concat(a));}});
  document.getElementById('prLkReset').onclick=function(){if(!confirm('還原成程式預設？目前的固定計價（含常用按鈕）與條件計價都會被覆蓋。'))return;lsRemove(PR_LINK_KEY);lsRemove(PR_COMMON_KEY);prAdminRender();};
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
