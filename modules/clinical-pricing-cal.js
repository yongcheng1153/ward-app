/* ═════════ 列印位置校正工具＋底紙版本 ═════════
   入口：系統管理 → 計價單設定 → 列印校正；列印計價單畫面的「開啟校正工具」。
   ‧ 灰色＝院方預印單的位置（固定不動）；黑色＝實際會印出來的床號／日期／記號（跟著校正值移動）
   ‧ 調整中的數值只是「草稿」；按「儲存為版本」才會上傳雲端（ward_pr_specs），之後所有人都能在列印畫面選這個版本
   ‧ 數值有改動時一定要填「底紙版本」名稱：同名＝更新該版本，不同名＝新增版本（院方換新底紙時用）
   ‧ 依賴 clinical-pricing.js：prSpecs / prSpecSel / prSpecVals / prSpecPick / prSpecSaveAll / prPrintParams / prForm / prTally / prMD2 / prToday / prAdd / prScanGet / prScanLoad / prPrintPreview */
var PRC={side:'f',sample:'some',show:true,op:40,cur:'f',scan:{f:'',b:''},draft:null,base:'',sid:''};
var PRC_CAL=[['offX','左右偏移 mm','＋往右',0.5],['offY','上下偏移 mm','＋往下',0.5],['scX','橫向縮放 %','',0.5],['scY','直向縮放 %','',0.5]];
var PRC_LAY=[['tblLeft','表格左邊界 mm','',0.1],['tblTop','表格上邊界 mm','',0.1],['colW','每欄寬度 mm','',0.1],['rowH','每列高度 mm','',0.05],['qtyW','數量格寬 mm','',0.1],['codeW','代碼格寬 mm','',0.1],['bedX','床號 左右位置 mm','',0.5],['bedY','床號 上下位置 mm','',0.5],['dtX','日期 左右位置 mm','',0.5],['dtY','日期 上下位置 mm','',0.5]];
function prCalNorm(d){var o={cal:{},lay:{}};PR_CAL_KEYS.forEach(function(k){o.cal[k]=d.cal[k];});PR_LAY_KEYS.forEach(function(k){o.lay[k]=d.lay[k];});return JSON.stringify(o);}
function prCalDirty(){return !!PRC.draft&&prCalNorm(PRC.draft)!==PRC.base;}
function prCalSum2(v){var f=function(x){return (x>0?'+':'')+(+x);},c=v.cal;
  return '左右 '+f(c.offX)+' mm、上下 '+f(c.offY)+' mm、縮放 '+(+c.scX)+'% × '+(+c.scY)+'%'+(c.sepBack?'、背面另調（'+f(c.bOffX)+' / '+f(c.bOffY)+' mm）':'');}
function prCalSummary(){return prCalSum2(prSpecVals(prSpecSel()));}
function prCalTime(ts){if(!ts)return '';var d=new Date(ts),z=function(n){return (n<10?'0':'')+n;};return d.getFullYear()+'/'+z(d.getMonth()+1)+'/'+z(d.getDate())+' '+z(d.getHours())+':'+z(d.getMinutes());}

/* —— 開啟／關閉 —— */
function prCalOpen(id){
  var r0=document.getElementById('prCalRoot');if(r0)r0.remove();
  var o=prSpecs(),sp=null;if(id)o.list.forEach(function(x){if(x.id===id)sp=x;});if(!sp)sp=prSpecSel();
  PRC.sid=sp?sp.id:'';PRC.draft=JSON.parse(JSON.stringify(prSpecVals(sp)));PRC.base=prCalNorm(PRC.draft);
  PRC.scan={f:prScanGet('f'),b:prScanGet('b')};
  var r=document.createElement('div');r.id='prCalRoot';r.className='pr-caltool';document.body.appendChild(r);
  r.addEventListener('click',prCalClick);r.addEventListener('input',prCalInput);r.addEventListener('change',prCalInput);
  document.addEventListener('keydown',prCalKey);
  prCalPanel();prCalPreview();
}
function prCalClose(force){
  if(!force&&prCalDirty()&&!confirm('調整後的數值還沒有儲存為版本，離開會放棄這些修改。\n要離開嗎？'))return;
  var r=document.getElementById('prCalRoot');if(r)r.remove();document.removeEventListener('keydown',prCalKey);PRC.draft=null;
  if(typeof PR!=='undefined'&&PR.root&&PR.screen==='print'&&r)prRender();
  var s=document.getElementById('prAdminTab');if(s&&typeof PRA!=='undefined'&&PRA.tab==='cal')prCalAdmin(s);
}
function prCalKey(e){if(e.key==='Escape'&&!document.getElementById('prPrintRoot')&&!document.getElementById('prCalDlg'))prCalClose();}

/* —— 系統管理的「列印校正」分頁：版本清單 —— */
function prCalAdmin(box){
  var o=prSpecs(),L=o.list.slice().sort(function(a,b){return (b.ts||0)-(a.ts||0);}),sel=prSpecSel();
  box.innerHTML='<div class="pr-hint">每個「底紙版本」存一組版面尺寸＋校正值，存在雲端，所有人都能在列印畫面選用。院方換新版底紙時，開校正工具調好後存成新版本即可，舊版本會保留。</div>'
   +(L.length?L.map(function(x){var v=prSpecVals(x);
     return '<div class="pr-spc"><div class="pr-spch"><b>'+prE(x.ver)+'</b>'+(x.id===o.cur?'<span class="pr-spb">預設</span>':'')+(sel&&sel.id===x.id?'<span class="pr-spb on">這台電腦使用中</span>':'')+'</div>'
       +'<div class="pr-spd">'+prE(prCalSum2(v))+'</div>'+(x.note?'<div class="pr-spd">備註：'+prE(x.note)+'</div>':'')
       +'<div class="pr-spd" style="color:#94a3b8">'+prE(prCalTime(x.ts))+(x.by?'　'+prE(x.by):'')+'</div>'
       +'<div class="pr-row" style="margin-top:6px"><button class="pr-btn" style="flex:1;height:36px" data-sa="open" data-id="'+prE(x.id)+'">校正</button>'
       +(x.id!==o.cur?'<button class="pr-btn" style="flex:1;height:36px" data-sa="def" data-id="'+prE(x.id)+'">設為預設</button>':'')
       +'<button class="pr-btn" style="flex:1;height:36px;color:#dc2626" data-sa="del" data-id="'+prE(x.id)+'">刪除</button></div></div>';}).join('')
     :'<div class="pr-hint" style="padding:10px 0">還沒有任何底紙版本，目前用系統預設值列印。</div>')
   +'<button class="pr-btn p" style="height:44px;width:100%;margin-top:8px" data-sa="new">'+(L.length?'開啟校正工具':'開啟校正工具，建立第一個版本')+'</button>';
  box.onclick=function(e){var b=e.target.closest('[data-sa]');if(!b)return;var a=b.dataset.sa,id=b.dataset.id,o2=prSpecs();
    if(a==='new')prCalOpen();else if(a==='open')prCalOpen(id);
    else if(a==='def'){o2.cur=id;prSpecSaveAll(o2);prCalAdmin(box);}
    else if(a==='del'){var x=o2.list.filter(function(s){return s.id===id;})[0];if(!x||!confirm('刪除底紙版本「'+x.ver+'」？\n所有人都不能再選用它。'))return;
      o2.list=o2.list.filter(function(s){return s.id!==id;});if(o2.cur===id)o2.cur=o2.list.length?o2.list.slice().sort(function(a,b){return (b.ts||0)-(a.ts||0);})[0].id:'';
      prSpecSaveAll(o2);prCalAdmin(box);}};
}

/* —— 工具畫面 —— */
function prCalPanel(){
  var D=PRC.draft,r=document.getElementById('prCalRoot'),o=prSpecs(),L=o.list.slice().sort(function(a,b){return (b.ts||0)-(a.ts||0);});
  var num=function(g,x){return '<div class="pr-calrow"><span>'+x[1]+(x[2]?'<i>'+x[2]+'</i>':'')+'</span><span class="pr-calnum"><button data-cstep="'+x[0]+'" data-g="'+g+'" data-d="-'+x[3]+'">−</button><input type="number" step="'+x[3]+'" data-g="'+g+'" data-k="'+x[0]+'" value="'+D[g][x[0]]+'"><button data-cstep="'+x[0]+'" data-g="'+g+'" data-d="'+x[3]+'">＋</button></span></div>';};
  var seg=function(id,items,cur){return '<div class="pr-seg" id="'+id+'">'+items.map(function(x){return '<button data-cseg="'+id+'" data-v="'+x[0]+'" class="'+(cur===x[0]?'on':'')+'">'+x[1]+'</button>';}).join('')+'</div>';};
  var cal=D.cal;
  r.innerHTML='<div class="pr-calctl"><div class="pr-calhd"><b>列印位置校正</b><button class="pr-btn" data-cact="close">離開</button></div>'
   +'<div class="pr-hint"><b>灰色</b>是預印單的位置（不動），<b>黑色</b>是會印出來的床號、日期和記號。調到黑色記號落在灰色格子正中央即可。調好後按最下面的「儲存為版本」，大家就能用。</div>'
   +'<div class="pr-callb">底紙版本</div>'
   +'<select class="pr-cs" id="prCalSpec" style="width:100%;height:40px;font-size:14px">'+(PRC.sid?'':'<option value="">（尚未儲存的新設定）</option>')+L.map(function(x){return '<option value="'+prE(x.id)+'"'+(PRC.sid===x.id?' selected':'')+'>'+prE(x.ver)+(x.id===o.cur?'（預設）':'')+'</option>';}).join('')+'</select>'
   +'<div class="pr-callb">預覽哪一面</div>'+seg('side',[['f','正面'],['b','背面'],['fb','正＋背']],PRC.side)
   +'<div class="pr-callb">位置</div>'+PRC_CAL.map(function(x){return num('cal',x);}).join('')
   +'<label class="pr-calrow"><span>背面另外微調（正反面常差一點）</span><input type="checkbox" data-g="cal" data-k="sepBack"'+(cal.sepBack?' checked':'')+'></label>'
   +(cal.sepBack?num('cal',['bOffX','背面左右額外 mm','',0.5])+num('cal',['bOffY','背面上下額外 mm','',0.5]):'')
   +'<div class="pr-callb">記號</div>'
   +'<div class="pr-calrow"><span>墨水顏色</span><select data-g="cal" data-k="ink"><option value="black"'+(cal.ink==='black'?' selected':'')+'>黑</option><option value="blue"'+(cal.ink==='blue'?' selected':'')+'>藍</option><option value="red"'+(cal.ink==='red'?' selected':'')+'>紅</option></select></div>'
   +num('cal',['markPct','記號大小 %','',5])
   +'<details class="pr-det"><summary>進階：版面尺寸（新底紙格子大小不一樣時才調）</summary>'+PRC_LAY.map(function(x){return num('lay',x);}).join('')+'</details>'
   +'<div class="pr-callb">預覽顯示</div>'
   +'<label class="pr-calrow"><span>預印單底圖（灰色，不會印出）</span><input type="checkbox" id="prCalShow"'+(PRC.show?' checked':'')+'></label>'
   +'<div class="pr-calrow"><span>範例記號</span><select id="prCalSample"><option value="some"'+(PRC.sample==='some'?' selected':'')+'>一部分項目</option><option value="all"'+(PRC.sample==='all'?' selected':'')+'>全部打勾</option><option value="none"'+(PRC.sample==='none'?' selected':'')+'>不放記號</option></select></div>'
   +'<div class="pr-callb">疊掃描圖對位（只用來看，不會印出）</div>'
   +'<div class="pr-hint" style="margin:0 0 6px">把空白的預印單用掃描器掃成圖（A4、100%），上傳後會疊在預覽上。掃描圖只存在這台電腦。</div>'
   +'<div class="pr-calrow"><button class="pr-btn" data-cact="scan" data-s="f">正面掃描圖</button><button class="pr-btn" data-cact="scan" data-s="b">背面掃描圖</button><button class="pr-btn" data-cact="scanclr">清除</button></div>'
   +'<div class="pr-calrow"><span>透明度</span><input type="range" id="prCalOp" min="10" max="90" value="'+PRC.op+'"></div>'
   +'<input type="file" accept="image/*" id="prCalFile" style="display:none">'
   +'<div class="pr-callb">用印出來的紙量</div>'
   +'<div class="pr-hint" style="margin:0 0 6px">印「校正測試頁」（紅色表格線＋四角十字）到白紙上，疊在預印單上對著光看，量出差幾 mm，再填到上面的偏移。測試頁用的是目前畫面上的數值。</div>'
   +'<button class="pr-btn" style="width:100%;height:40px" data-cact="test">預覽／列印校正測試頁</button>'
   +'<button class="pr-btn" style="width:100%;height:40px;margin-top:8px" data-cact="reset">數值還原成系統預設</button>'
   +'<div class="pr-calbar" id="prCalBar"></div></div>'
   +'<div class="pr-calpv" id="prCalPv"></div>';
  prCalBar();
}
function prCalBar(){var e=document.getElementById('prCalBar');if(!e)return;var d=prCalDirty(),key=(d?1:0)+'|'+PRC.sid;
  if(e.dataset.k===key)return;e.dataset.k=key;   // 狀態沒變就不重畫：避免輸入框失焦(change)時把正要按的按鈕換掉，造成這一下點擊失效
  e.innerHTML='<div class="pr-calst '+(d?'dirty':'ok')+'">'+(d?'有尚未儲存的修改':(PRC.sid?'與雲端版本一致':'目前是系統預設值'))+'</div>'
   +'<button class="pr-btn p" style="width:100%;height:44px" data-cact="save"'+(d||!PRC.sid?'':' disabled')+'>儲存為版本…</button>';}
function prCalTicks(kind){var f=prForm(),t={},n=0;
  f.cols.forEach(function(c){c.groups.forEach(function(g){(g.items||[]).forEach(function(it){n++;
    if(kind==='all')t[it.id]=it.cq?'✓2':'✓';   // 「打勾＋數字」的項目也印 ✓2，才看得出數字有沒有放得進格子
    else if(kind==='some'){if(n%7===2)t[it.id]='✓';else if(n%11===3)t[it.id]=prTally(1+n%6);else if(n%13===5)t[it.id]=(n%2?'✓2':'✓12');}});});});return t;}
function prCalPreview(){
  var pv=document.getElementById('prCalPv');if(!pv)return;
  var P=Object.assign(prPrintParams(PRC.draft),{mode:'over',grid:false}),f=prForm(),d0=prToday(),
      ds={f:[prMD2(d0),prMD2(prAdd(d0,1))],b:[prMD2(prAdd(d0,2)),prMD2(prAdd(d0,3))]},
      sides=PRC.side==='fb'?['f','b']:[PRC.side],tk=prCalTicks(PRC.sample);
  pv.className='pr-calpv'+(PRC.show?' showform':'');
  pv.innerHTML='<style>'+prPrintCss(P)+'</style>'+sides.map(function(sd){
    return '<div class="pr-calsheet">'+prSheetRender({form:f,bed:'A12',d1:ds[sd][0],d2:ds[sd][1],t1:tk,t2:tk,P:P,side:sd})+'</div>';}).join('');
  prSheetFit(pv,P);prCalOverlay();
}
function prCalOverlay(){var op=PRC.op/100;[].forEach.call(document.querySelectorAll('#prCalPv .prs'),function(sh){var u=PRC.scan[sh.dataset.side||'f'];if(!u)return;
  var im=document.createElement('img');im.className='prs-scan';im.src=u;im.style.opacity=op;sh.appendChild(im);});}
function prCalSet(g,k,v){PRC.draft[g][k]=v;prCalBar();prCalPreview();}

/* —— 儲存為版本 —— */
function prCalSaveDlg(){
  var o=prSpecs(),cur=null;o.list.forEach(function(x){if(x.id===PRC.sid)cur=x;});
  var d=document.createElement('div');d.id='prCalDlg';d.className='pr-calmask';
  d.innerHTML='<div class="pr-caldlg"><b style="font-size:16px">儲存為底紙版本</b>'
   +'<div class="pr-hint" style="margin:6px 0 10px">這組數值會上傳雲端，所有人之後都能在列印畫面選用。<br>版本名稱請照底紙右下角的版本字樣填，例如「'+prE(prForm().version||'115.08.50本')+'」。</div>'
   +'<label class="pr-cf">底紙版本（必填）<input id="prSpV" list="prSpL" autocomplete="off" value="'+prE(cur?cur.ver:'')+'" placeholder="例如 '+prE(prForm().version||'115.08.50本')+'"></label>'
   +'<datalist id="prSpL">'+o.list.map(function(x){return '<option value="'+prE(x.ver)+'">';}).join('')+'</datalist>'
   +'<label class="pr-cf" style="margin-top:8px">備註（選填，例如哪一批紙）<input id="prSpN" autocomplete="off" value="'+prE(cur&&cur.note||'')+'"></label>'
   +'<div class="pr-spmsg" id="prSpM"></div>'
   +'<div class="pr-row" style="margin-top:12px"><button class="pr-btn" style="flex:1;height:44px" data-cact="dlgx">取消</button><button class="pr-btn p" style="flex:1;height:44px" id="prSpOk" data-cact="dlgok">儲存到雲端</button></div></div>';
  document.getElementById('prCalRoot').appendChild(d);
  var inp=d.querySelector('#prSpV');inp.oninput=prCalDlgMsg;prCalDlgMsg();inp.focus();inp.select();
}
function prCalDlgMsg(){var v=(document.getElementById('prSpV').value||'').trim(),o=prSpecs(),ex=null;o.list.forEach(function(x){if(x.ver===v)ex=x;});
  var m=document.getElementById('prSpM'),ok=document.getElementById('prSpOk');
  ok.disabled=!v;
  m.className='pr-spmsg'+(ex?' warn':'');
  m.textContent=!v?'請先填版本名稱。':ex?'已有「'+ex.ver+'」這個版本，儲存會覆蓋它：所有人之後印的都是新數值。':'會新增為新版本，原本的版本不受影響，並設為預設版本。';}
function prCalDoSave(){
  var v=(document.getElementById('prSpV').value||'').trim();if(!v)return;
  var note=(document.getElementById('prSpN').value||'').trim(),o=prSpecs(),ex=null;o.list.forEach(function(x){if(x.ver===v)ex=x;});
  var rec={id:ex?ex.id:'s'+Date.now().toString(36),ver:v,note:note,ts:Date.now(),by:(typeof hoUserName==='function'&&hoUserName())||'',
    cal:JSON.parse(JSON.stringify(PRC.draft.cal)),lay:JSON.parse(JSON.stringify(PRC.draft.lay))};
  if(ex)o.list=o.list.map(function(x){return x.id===ex.id?rec:x;});else{o.list.push(rec);o.cur=rec.id;}
  prSpecSaveAll(o);prSpecPick(rec.id);PRC.sid=rec.id;PRC.base=prCalNorm(PRC.draft);
  var d=document.getElementById('prCalDlg');if(d)d.remove();
  prCalPanel();prCalPreview();
  var e=document.getElementById('prCalBar');if(e){var t=document.createElement('div');t.className='pr-calst ok';t.textContent='已上傳雲端：'+v;e.insertBefore(t,e.firstChild);e.firstChild.nextSibling&&e.firstChild.nextSibling.remove();}
}

/* —— 事件 —— */
function prCalInput(e){var t=e.target;
  if(t.dataset&&t.dataset.g&&t.dataset.k){var g=t.dataset.g,k=t.dataset.k,v;
    if(t.type==='checkbox')v=t.checked;else if(t.tagName==='SELECT')v=t.value;else{v=parseFloat(t.value);if(!isFinite(v))return;}
    PRC.draft[g][k]=v;if(k==='sepBack'){prCalPanel();}prCalBar();prCalPreview();return;}
  if(t.id==='prCalSpec'){
    if(prCalDirty()&&!confirm('目前調整的數值還沒儲存，切換版本會放棄這些修改。\n要切換嗎？')){prCalPanel();prCalPreview();return;}
    var o=prSpecs(),sp=null;o.list.forEach(function(x){if(x.id===t.value)sp=x;});
    PRC.sid=sp?sp.id:'';PRC.draft=JSON.parse(JSON.stringify(prSpecVals(sp)));PRC.base=prCalNorm(PRC.draft);prCalPanel();prCalPreview();return;}
  if(t.id==='prCalShow'){PRC.show=t.checked;prCalPreview();}
  else if(t.id==='prCalSample'){PRC.sample=t.value;prCalPreview();}
  else if(t.id==='prCalOp'){PRC.op=+t.value;[].forEach.call(document.querySelectorAll('#prCalPv .prs-scan'),function(im){im.style.opacity=PRC.op/100;});}
  else if(t.id==='prCalFile'&&t.files&&t.files[0]){var sd=PRC.cur;
    prScanLoad(t.files[0],function(url){PRC.scan[sd]=url;try{localStorage.setItem('local_pr_scan_'+sd,url);}catch(x){}prCalPreview();});t.value='';}
}
function prCalClick(e){var t=e.target.closest('button');if(!t)return;
  if(t.dataset.cstep){var inp=document.querySelector('#prCalRoot [data-g="'+t.dataset.g+'"][data-k="'+t.dataset.cstep+'"]'),v=Math.round(((parseFloat(inp.value)||0)+parseFloat(t.dataset.d))*100)/100;
    inp.value=v;prCalSet(t.dataset.g,t.dataset.cstep,v);return;}
  if(t.dataset.cseg==='side'){PRC.side=t.dataset.v;[].forEach.call(document.querySelectorAll('#side button'),function(b){b.classList.toggle('on',b===t);});prCalPreview();return;}
  var a=t.dataset.cact;
  if(a==='close')prCalClose();
  else if(a==='save')prCalSaveDlg();
  else if(a==='dlgx'){var d=document.getElementById('prCalDlg');if(d)d.remove();}
  else if(a==='dlgok')prCalDoSave();
  else if(a==='scan'){PRC.cur=t.dataset.s;document.getElementById('prCalFile').click();}
  else if(a==='scanclr'){PRC.scan={f:'',b:''};['f','b'].forEach(function(s){try{localStorage.removeItem('local_pr_scan_'+s);}catch(x){}});prCalPreview();}
  else if(a==='test')prPrintPreview(true,PRC.draft);
  else if(a==='reset'){PRC.draft=JSON.parse(JSON.stringify(prSpecVals({})));prCalPanel();prCalPreview();}
}
