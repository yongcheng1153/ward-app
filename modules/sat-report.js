/* modules/sat-report.js — 報表形成專區：成大滿意度調查（輸入畫面＋匯出 Excel）
   資料結構與計算在 sat-model.js，Excel 產生在 sat-xlsx.js（需要 vendor/jszip.min.js，匯出時才載入）。
   手機優先：數字用 −／＋ 按鈕，輸入後自動儲存（雲端 key＝ward_sat，全部人共用）。 */
var _satD=null,_satView='home',_satTab='q',_satOpen=null,_satY=0,_satQ=1,_satTimer=null,_satSel={};

function satEsc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function satRocYear(){return new Date().getFullYear()-1911;}
function satLoad(){
  if(_satD)return _satD;
  try{var s=ls(SAT_KEY);_satD=s?JSON.parse(s):null;}catch(e){_satD=null;}
  if(!_satD||!_satD.rec)_satD=satSeed();
  if(!_satD.p1)_satD.p1=[];if(!_satD.p7)_satD.p7=[];if(!_satD.yex)_satD.yex=[];
  satPSort(_satD.p1);satPSort(_satD.p7);
  return _satD;}
function satSaveNow(){if(_satTimer){clearTimeout(_satTimer);_satTimer=null;}if(_satD)lsSet(SAT_KEY,JSON.stringify(_satD));}
function satSave(){if(_satTimer)clearTimeout(_satTimer);_satTimer=setTimeout(satSaveNow,500);}
function satFlush(){if(_satTimer)satSaveNow();}
function satYearRange(){var d=satLoad(),ys=Object.keys(d.rec).map(function(k){return satParseQk(k).y;});var mn=Math.min.apply(null,ys.concat([satRocYear()])),mx=Math.max.apply(null,ys.concat([satRocYear()]));return {mn:mn,mx:mx};}

/* 本季存檔後，自動把這季加進圖（一）／圖（七）的期別名單（只加一次；之後在左側分層表可取消打勾） */
function satEnsure(qk){
  var d=satLoad(),r=d.rec[qk];if(!r)return;var p=satParseQk(qk),label=p.y+'年Q'+p.q;
  if(r.moved!=null&&r.appt!=null&&r.back!=null&&!d.p1.some(function(x){return x.qk===qk;}))d.p1.push({id:'n'+Date.now()+'a',label:label,qk:qk,inc:1});
  if(r.appt2>0&&r.back2!=null&&!d.p7.some(function(x){return x.qk===qk;}))d.p7.push({id:'n'+Date.now()+'b',label:label,qk:qk,inc:1});}

/* ══════ 入口 ══════ */
function renderSatReport(){
  _satD=null;_satView='home';_satTab='q';
  if(!_satY)_satY=satRocYear();
  satRender();}
function satRender(){
  var el=document.getElementById('stats-content');if(!el)return;
  var t0=document.getElementById('sat-tree'),sc=t0?t0.scrollTop:0,h;
  if(_satView==='edit')h='<div class="sat-wrap">'+satEditHtml()+'</div>';
  else h='<div class="sat-wrap sat-home">'+satHomeHtml()+'</div>';
  el.innerHTML=h;
  if(_satView==='edit')satLive();
  else{var t1=document.getElementById('sat-tree');if(t1){t1.scrollTop=sc;satTreeAfter();}}}

/* ══════ 首頁：分頁（季度區／評鑑區） ══════ */
function satHomeHtml(){
  var h='<div class="sat-toptabs"><button class="'+(_satTab==='q'?'on':'')+'" onclick="satTab(\'q\')">季度區</button><button class="'+(_satTab==='e'?'on':'')+'" onclick="satTab(\'e\')">評鑑區</button></div>';
  if(_satTab==='e')return h+'<div class="sat-wip"><div class="sat-wip-i">🚧</div><div>施工中</div></div>';
  return h+'<div class="sat-cols"><div class="sat-tree" id="sat-tree">'+satTreeInner()+'</div><div class="sat-ctr">'+satSeasonHtml()+'</div><div class="sat-prev" id="sat-prev">'+satPreviewInner()+'</div></div>';}
function satTab(t){satFlush();_satTab=t;satRender();}

/* ══════ 季度區中央：年度＋四個季別＋匯出 ══════ */
function satSeasonHtml(){
  var d=satLoad(),y=_satY,rg=satYearRange(),h='';
  h+='<div class="sat-yearbar"><button class="sat-nav" onclick="satYear(-1)"'+(y<=rg.mn?' disabled':'')+'>‹</button><div class="sat-year">'+y+' 年</div><button class="sat-nav" onclick="satYear(1)"'+(y>=rg.mx?' disabled':'')+'>›</button></div>';
  var can=[];
  for(var q=1;q<=4;q++){
    var k=satQk(y,q),r=d.rec[k]||{},has=satHasSurvey(r),any=Object.keys(r).length>0;
    var sat=satSatisfy(r),rate=satRate(r.back,r.appt);
    h+='<div class="sat-qcard'+(has?' has':'')+'"><div class="sat-qtop" onclick="satEdit('+q+')"><div><div class="sat-qname">第'+SAT_QN[q-1]+'季 <span>('+SAT_QR[q-1]+')</span></div>';
    if(any){
      h+='<div class="sat-qline">轉入 <b>'+(r.moved==null?'—':r.moved)+'</b>　問卷 <b>'+(r.recv==null?'—':r.recv)+'</b>　預約 <b>'+(r.appt==null?'—':r.appt)+'</b>　回診 <b>'+(r.back==null?'—':r.back)+'</b></div>';
      h+='<div class="sat-qline">'+(has?'滿意度 <b>'+(sat==null?'—':satPct(sat))+'</b>　':'<span class="sat-warn">尚無問卷資料</span>　')+(rate==null?'':'回診率 <b>'+satPct(rate)+'</b>')+'</div>';
    }else h+='<div class="sat-qline sat-mute">尚未輸入</div>';
    h+='</div><div class="sat-go">✏️</div></div>';
    if(has){can.push(q);var on=_satSel[y+'_'+q]!==false;h+='<label class="sat-exp"><input type="checkbox" '+(on?'checked ':'')+'onchange="satSel('+q+',this.checked)"> 匯出這一季</label>';}
    h+='</div>';}
  var n=can.filter(function(q){return _satSel[y+'_'+q]!==false;}).length;
  h+='<div class="sat-actions"><button class="btn btn-primary sat-big" onclick="satExport()"'+(n?'':' disabled')+'>📊 匯出 '+y+'年 Excel（'+n+' 張工作表）</button></div>';
  return h;}
function satYear(dx){satFlush();_satY+=dx;satRender();}
function satSel(q,on){_satSel[_satY+'_'+q]=on;satRender();}
function satEdit(q){_satQ=q;_satView='edit';satRender();window.scrollTo(0,0);}
function satHome(){satFlush();_satD=null;_satView='home';satRender();window.scrollTo(0,0);}

/* ══════ 輸入畫面 ══════ */
function satStep(id,label,val,extra){
  return '<div class="sat-row"><div class="sat-rl">'+label+(extra||'')+'</div><div class="sat-step"><button type="button" class="sat-pm" data-t="'+id+'" data-d="-1">−</button>'
   +'<input id="'+id+'" type="number" inputmode="numeric" min="0" step="1" value="'+(val==null?'':val)+'" placeholder="0"><button type="button" class="sat-pm" data-t="'+id+'" data-d="1">＋</button></div></div>';}
function satEditHtml(){
  var d=satLoad(),y=_satY,q=_satQ,k=satQk(y,q),r=d.rec[k]||{},h='';
  h+='<div class="sat-edtop"><button class="btn" onclick="satHome()">← 回季別</button><div class="sat-edtitle">'+satQLabel(y,q)+'</div></div>';
  h+='<div class="sat-live" id="sat-live"></div>';
  h+='<div class="sat-sec">本季人數</div><div class="sat-box">'
    +satStep('sf-moved','轉入病人數',r.moved)+satStep('sf-recv','問卷回收份數',r.recv,'<small>沒做問卷就留空</small>')+'</div>';
  h+='<div class="sat-sec">回診（圖二～五、圖一用）</div><div class="sat-box">'
    +satStep('sf-appt','預約門診人數',r.appt)+satStep('sf-back','回診人數',r.back)
    +satStep('sf-appt2','預約第二次回診人次',r.appt2,'<small>圖七用</small>')+satStep('sf-back2','第二次回診人次',r.back2)+'</div>';
  h+='<div class="sat-sec">問卷統計（輸入已經劃記好的人數）</div>';
  SAT_QS.forEach(function(s){
    var a=r[s.k]||[];
    h+='<details class="sat-q" open><summary><span class="sat-qt">'+s.no+'、'+satEsc(s.t.replace(/^您是否/,'是否'))+'</span><span class="sat-sum" id="ss-'+s.k+'"></span></summary><div class="sat-box">';
    s.labels.forEach(function(l,i){h+=satStep('sq-'+s.k+'-'+i,l,a[i]);});
    h+='</div></details>';});
  h+='<div class="sat-sec">八、其他意見</div><textarea class="sat-ta" id="st-opinion" rows="3" placeholder="無">'+satEsc(r.opinion==null?'無':r.opinion)+'</textarea>';
  h+='<div class="sat-sec">(六)未回診原因分析</div><textarea class="sat-ta" id="st-noreturn" rows="3" placeholder="無">'+satEsc(r.noreturn==null?'無':r.noreturn)+'</textarea>';
  h+='<div class="sat-actions"><button class="btn btn-primary sat-big" onclick="satHome()">✓ 完成（已自動儲存）</button></div>';
  h+='<div class="sat-hint">輸入的數字會自動儲存並同步給其他人。</div>';
  return h;}
function satRec(){var d=satLoad(),k=satQk(_satY,_satQ);if(!d.rec[k])d.rec[k]={};return d.rec[k];}
function satNumVal(el){var v=el.value;if(v==='')return null;var n=Math.max(0,Math.round(+v));return isFinite(n)?n:null;}
function satOnInput(el){
  var id=el.id||'',r=satRec(),m;
  if(m=/^sf-(\w+)$/.exec(id))r[m[1]]=satNumVal(el);
  else if(m=/^sq-(q\d)-(\d)$/.exec(id)){var a=r[m[1]]||(r[m[1]]=[]),n=SAT_QS.filter(function(s){return s.k===m[1];})[0].labels.length;while(a.length<n)a.push(0);var v=satNumVal(el);a[+m[2]]=v==null?0:v;}
  else if(id==='st-opinion')r.opinion=el.value;
  else if(id==='st-noreturn')r.noreturn=el.value;
  else return;
  satEnsure(satQk(_satY,_satQ));satLive();satSave();}
function satLive(){
  var el=document.getElementById('sat-live');if(!el)return;
  var r=satRec(),has=satHasSurvey(r),sat=satSatisfy(r),rate=satRate(r.back,r.appt),rate2=satRate(r.back2,r.appt2),rr=(r.moved>0&&r.recv!=null)?r.recv/r.moved:null;
  function c(t,v){return '<div class="sat-lc"><div>'+t+'</div><b>'+(v==null?'—':v)+'</b></div>';}
  el.innerHTML=c('問卷回收率',rr==null?null:satPct(rr))+c('滿意度',has&&sat!=null?satPct(sat):null)+c('回診率',rate==null?null:satPct(rate))+c('第二次回診率',rate2==null?null:satPct(rate2));
  SAT_QS.forEach(function(s){
    var b=document.getElementById('ss-'+s.k);if(!b)return;
    var t=satSum(r[s.k]);if(!t&&r.recv==null){b.textContent='';b.className='sat-sum';return;}
    if(s.multi){b.textContent='合計 '+t+'（可複選）';b.className='sat-sum';return;}
    var ok=r.recv!=null&&t===r.recv;
    b.textContent='合計 '+t+(r.recv==null?'':(ok?' ✓':' ／回收 '+r.recv));
    b.className='sat-sum'+(r.recv!=null&&!ok?' bad':ok?' ok':'');});}
document.addEventListener('input',function(e){if(_satView==='edit'&&e.target&&/^s[fqt]-/.test(e.target.id||''))satOnInput(e.target);});
document.addEventListener('click',function(e){
  var b=e.target&&e.target.closest?e.target.closest('.sat-pm'):null;if(!b||_satView!=='edit')return;
  var inp=document.getElementById(b.getAttribute('data-t'));if(!inp)return;
  var v=inp.value===''?0:+inp.value;v=Math.max(0,v+(+b.getAttribute('data-d')));inp.value=v;satOnInput(inp);});

/* ══════ 左側分層表：圖(一)期別、圖(七)期別、圖(二)～(五)年度（打勾＝畫進調查表；右側即時預覽） ══════ */
var SAT_GRP={p1:{t:'圖(一) 期別',pv:'pv-c1'},p7:{t:'圖(七) 期別',pv:'pv-c7'},yr:{t:'圖(二)～(五) 年度',pv:'pv-c2'}};
function satIsWide(){return window.innerWidth>=1100;}
function satYearList(d){var ys=satAllYears(d).slice();if(ys.indexOf(_satY)<0){ys.push(_satY);ys.sort(function(a,b){return a-b;});}return ys;}
/* 預覽畫到哪一季：這一年最後一份「匯出中」的季別，沒有就取最後有資料的季，再沒有就第 4 季（跟匯出的截止規則一致） */
function satPrevQ(d){
  var y=_satY,best=0,q,r;
  for(q=1;q<=4;q++)if(satHasSurvey(d.rec[satQk(y,q)])&&_satSel[y+'_'+q]!==false)best=q;
  if(best)return best;
  for(q=1;q<=4;q++){r=d.rec[satQk(y,q)];if(r&&Object.keys(r).length)best=q;}
  return best||4;}
function satTreeInner(){
  var d=satLoad(),pq=satPrevQ(d),h='';
  if(!_satOpen){var w=satIsWide();_satOpen={p1:w,p7:w,yr:w};}
  ['p1','p7'].forEach(function(g){
    var list=d[g],n=list.filter(function(p){return p.inc;}).length,rows='';
    list.forEach(function(p){
      var q=p.qk?d.rec[p.qk]:null,vals,later=!!(p.qk&&!satBefore(p.qk,_satY,pq));
      if(g==='p1'){var m=q?q.moved:p.moved,a=q?q.appt:p.appt,b=q?q.back:p.back;vals='轉入 '+(m==null?'—':m)+'　預約 '+(a==null?'—':a)+'　回診 '+(b==null?'—':b);}
      else{var a2=q?q.appt2:p.a2,b2=q?q.back2:p.b2;vals='預約第二次 '+(a2==null?'—':a2)+'　回診 '+(b2==null?'—':b2);}
      rows+='<div class="sat-tr'+(p.inc?'':' off')+(later?' later':'')+'"><label class="sat-trl"><input type="checkbox" data-fk="'+g+':'+p.id+'" '+(p.inc?'checked ':'')+'onchange="satPickInc(\''+g+'\',\''+p.id+'\',this.checked)"><span class="sat-trn">'+satEsc(p.label)+'</span></label>'
        +'<span class="sat-tra">'+(p.qk?'':'<button class="sat-mini" title="修改" onclick="satPickEdit(\''+g+'\',\''+p.id+'\')">✏️</button>')+'<button class="sat-mini del" title="刪除" onclick="satPickDel(\''+g+'\',\''+p.id+'\')">🗑</button></span>'
        +'<div class="sat-trv">'+vals+(p.qk?'　<em>季別資料</em>':'')+(later?'　<em class="lt">晚於預覽季別，不畫</em>':'')+'</div></div>';});
    if(!list.length)rows='<div class="sat-tre">（還沒有期別）</div>';
    rows+='<button class="sat-tadd" onclick="satPickAdd(\''+g+'\')">＋ 新增期別</button>';
    h+=satGrpHtml(g,n,list.length,rows);});
  var ys=satYearList(d),ex=d.yex||[],yrows='',yn=0;
  ys.forEach(function(y){
    var cur=y===_satY,on=cur||ex.indexOf(y)<0,later=y>_satY;if(on)yn++;
    var mv=0,ap=0,bk=0;for(var q=1;q<=4;q++){var r=d.rec[satQk(y,q)];if(r){mv+=+r.moved||0;ap+=+r.appt||0;bk+=+r.back||0;}}
    yrows+='<div class="sat-tr'+(on?'':' off')+(later?' later':'')+'"><label class="sat-trl"><input type="checkbox" data-fk="yr:'+y+'" '+(on?'checked ':'')+(cur?'disabled ':'')+'onchange="satYearInc('+y+',this.checked)"><span class="sat-trn">'+y+' 年</span></label>'
      +'<div class="sat-trv">全年　轉入 '+mv+'　預約 '+ap+'　回診 '+bk+(cur?'　<em>目前年度，一定會畫</em>':'')+(later?'　<em class="lt">晚於 '+_satY+' 年，不畫</em>':'')+'</div></div>';});
  h+=satGrpHtml('yr',yn,ys.length,yrows);
  return h;}
function satGrpHtml(g,n,total,rows){
  var st=n===0?'none':(n===total?'all':'some'),open=_satOpen[g];
  return '<div class="sat-tg'+(open?' open':'')+'" id="sat-tg-'+g+'"><div class="sat-tgh" onclick="satTog(\''+g+'\')"><span class="sat-chev">▸</span>'
    +'<input type="checkbox" class="sat-tgc" data-fk="g:'+g+'" data-st="'+st+'" '+(st==='all'?'checked ':'')+'onclick="event.stopPropagation()" onchange="satGrpAll(\''+g+'\',this.checked)" title="全選／全不選">'
    +'<span class="sat-tgt">'+SAT_GRP[g].t+'</span><span class="sat-cnt">'+n+' / '+total+'</span></div><div class="sat-tgb">'+rows+'</div></div>';}
function satTreeAfter(){   // 群組核取方塊的「部分選取」狀態只能用程式設定
  var l=document.querySelectorAll('#sat-tree .sat-tgc');
  for(var i=0;i<l.length;i++)l[i].indeterminate=l[i].getAttribute('data-st')==='some';}
function satPreviewInner(){
  var d=satLoad(),c;
  try{c=satChartsAll(satModel(d,_satY,satPrevQ(d)));}catch(e){console.error(e);return '<div class="sat-tre">圖表預覽載入失敗</div>';}
  function w(id,svg,wide){return '<div class="sat-pv'+(wide?' wide':'')+'" id="'+id+'">'+svg+'</div>';}
  return w('pv-c1',c.c1,1)+w('pv-c2',c.mx[0])+w('pv-c3',c.mx[1])+w('pv-c4',c.mx[2])+w('pv-c5',c.mx[3])+w('pv-c7',c.c7,1);}
/* 改了勾選／名單之後，只更新左表和右側預覽（捲動位置與焦點保留） */
function satRefresh(fk){
  var tr=document.getElementById('sat-tree'),pv=document.getElementById('sat-prev');
  if(!tr||!pv){satRender();return;}
  var sc=tr.scrollTop;tr.innerHTML=satTreeInner();pv.innerHTML=satPreviewInner();tr.scrollTop=sc;satTreeAfter();
  if(fk){var e=tr.querySelector('[data-fk="'+fk+'"]');if(e&&e.focus)try{e.focus({preventScroll:true});}catch(x){}}}
function satTog(g){
  if(!_satOpen)_satOpen={};_satOpen[g]=!_satOpen[g];
  var el=document.getElementById('sat-tg-'+g);if(el)el.classList.toggle('open',!!_satOpen[g]);
  if(_satOpen[g]&&satIsWide()){var pv=document.getElementById(SAT_GRP[g].pv);if(pv&&pv.scrollIntoView)pv.scrollIntoView({behavior:'smooth',block:'nearest'});}}
function satGrpAll(g,on){
  var d=satLoad();
  if(g==='yr')d.yex=on?[]:satYearList(d).filter(function(y){return y!==_satY;});
  else d[g].forEach(function(p){p.inc=on?1:0;});
  satSaveNow();satRefresh('g:'+g);}
function satYearInc(y,on){var d=satLoad();d.yex=(d.yex||[]).filter(function(v){return v!==y;});if(!on)d.yex.push(y);satSaveNow();satRefresh('yr:'+y);}
function satPickFind(g,id){var l=satLoad()[g];if(!l)return null;for(var i=0;i<l.length;i++)if(l[i].id===id)return {l:l,i:i,p:l[i]};return null;}
function satPickInc(g,id,on){var f=satPickFind(g,id);if(f){f.p.inc=on?1:0;satSaveNow();satRefresh(g+':'+id);}}
function satPickDel(g,id){var f=satPickFind(g,id);if(!f)return;if(!confirm('刪除期別「'+f.p.label+'」？'+(f.p.qk?'\n（季別資料不會刪除，只是從圖的名單移除；之後重新儲存該季才會再自動加入）':'')))return;f.l.splice(f.i,1);satSaveNow();satRefresh();}
function satPickAdd(g){
  var lab=prompt('期別名稱（例如 114年08月，請寫成「年」＋「月」才會自動排到正確位置）：');if(lab==null||!lab.trim())return;
  var o={id:'n'+Date.now(),label:lab.trim(),inc:1};
  if(g==='p1'){var m=prompt('轉入人數：','0'),a=prompt('預約門診人數：','0'),b=prompt('回診人數：','0');if(m==null||a==null||b==null)return;o.moved=+m||0;o.appt=+a||0;o.back=+b||0;}
  else{var a2=prompt('預約第二次回診人次：','0'),b2=prompt('回診人次：','0');if(a2==null||b2==null)return;o.a2=+a2||0;o.b2=+b2||0;}
  var l=satLoad()[g];l.push(o);satPSort(l);if(_satOpen)_satOpen[g]=true;satSaveNow();satRefresh(g+':'+o.id);}
function satPickEdit(g,id){
  var f=satPickFind(g,id);if(!f)return;var p=f.p;
  var lab=prompt('期別名稱：',p.label);if(lab==null)return;p.label=lab.trim()||p.label;
  if(g==='p1'){var m=prompt('轉入人數：',p.moved),a=prompt('預約門診人數：',p.appt),b=prompt('回診人數：',p.back);if(m!=null)p.moved=+m||0;if(a!=null)p.appt=+a||0;if(b!=null)p.back=+b||0;}
  else{var a2=prompt('預約第二次回診人次：',p.a2),b2=prompt('回診人次：',p.b2);if(a2!=null)p.a2=+a2||0;if(b2!=null)p.b2=+b2||0;}
  satPSort(f.l);satSaveNow();satRefresh(g+':'+id);}

/* ══════ 匯出 ══════ */
function satLoadZip(cb){
  if(window.JSZip)return cb();
  var s=document.createElement('script');s.src='vendor/jszip.min.js?v=27';
  s.onload=cb;s.onerror=function(){alert('載入匯出元件失敗（vendor/jszip.min.js），請確認檔案已上傳並重新整理');};
  document.head.appendChild(s);}
function satExport(){
  satFlush();_satD=null;
  var d=satLoad(),y=_satY,qs=[1,2,3,4].filter(function(q){return satHasSurvey(d.rec[satQk(y,q)])&&_satSel[y+'_'+q]!==false;});
  if(!qs.length){alert('這一年還沒有可匯出的季別（要先輸入問卷回收份數）');return;}
  satLoadZip(function(){
    var models=qs.map(function(q){return satModel(d,y,q);});
    satBuildXlsx(models,window.JSZip).then(function(u8){
      var name='成大滿意度'+y+'.xlsx',type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',blob=new Blob([u8],{type:type});
      var mobile=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
      if(mobile&&navigator.canShare&&navigator.share){
        try{var f=new File([u8],name,{type:type});if(navigator.canShare({files:[f]})){navigator.share({files:[f],title:name}).catch(function(err){if(err&&err.name!=='AbortError')satDownload(blob,name);});return;}}catch(e){}}
      satDownload(blob,name);
    }).catch(function(e){alert('匯出失敗：'+(e&&e.message||e));console.error(e);});});}
function satDownload(blob,name){
  var a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download=name;document.body.appendChild(a);a.click();
  setTimeout(function(){document.body.removeChild(a);URL.revokeObjectURL(u);},1500);}
