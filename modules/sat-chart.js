/* modules/sat-chart.js — 成大滿意度調查：畫面右邊「圖表預覽」用的圖（SVG 字串；不碰 DOM，Node 也能跑）
   畫的是 Excel 裡的圖(一)～(五)、(七)：同樣的資料、同樣的配色，方便在匯出前先看長什麼樣。
   資料來源：sat-model.js 的 satModel（c1／c7／mx），圖(五)回診率由圖(三)(四)算出。 */
(function(G){
var YCOL=['4F81BD','C0504D','9BBB59','8064A2','4BACC6','F79646','7F7F7F','2C4D75'];   // 圖(二)～(五)每個年度的顏色（跟 Excel 一樣，年度固定顏色）
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function yc(y){return '#'+YCOL[(((y-110)%YCOL.length)+YCOL.length)%YCOL.length];}
function nice(max){   // 人數軸：好看的上限與刻度（刻度不超過 6 個）
  if(!(max>0))return {max:5,step:1};
  var p=Math.pow(10,Math.floor(Math.log(max)/Math.LN10)),f=[1,2,5,10],st=p;
  for(var i=0;i<f.length;i++){st=f[i]*p;if(Math.ceil(max/st)<=6)break;}
  return {max:Math.ceil(max/st)*st,step:st};}
function pct(v){return (Math.round(v*1000)/10).toFixed(1)+'%';}
function frame(W,H,title,inner,minw){
  return '<svg class="sat-svg" viewBox="0 0 '+W+' '+H+'"'+(minw?' style="min-width:'+minw+'px"':'')+' xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+esc(title)+'"><rect x=".5" y=".5" width="'+(W-1)+'" height="'+(H-1)+'" rx="6" fill="#fff" stroke="#cbd5e1"/>'
    +'<text x="'+(minw?16:W/2)+'" y="24" text-anchor="'+(minw?'start':'middle')+'" font-size="15" font-weight="700" fill="#0f172a">'+esc(title)+'</text>'+inner+'</svg>';}   // 會橫向捲動的寬圖（一）（七）標題靠左，捲動時才看得到
function empty(W,H,title,msg,minw){return frame(W,H,title,'<text x="'+(W/2)+'" y="'+(H/2+8)+'" text-anchor="middle" font-size="13" fill="#94a3b8">'+esc(msg||'沒有資料')+'</text>',minw);}
function axisL(L,T,pw,ph,sc,fmt,title){   // 左軸＋橫向格線
  var s='',n=Math.round(sc.max/sc.step);
  for(var i=0;i<=n;i++){var v=i*sc.step,y=T+ph-ph*v/sc.max;
    s+='<line x1="'+L+'" x2="'+(L+pw)+'" y1="'+y+'" y2="'+y+'" stroke="#000" stroke-opacity="'+(i?'.18':'.5')+'" stroke-width="1"/>'
      +'<text x="'+(L-6)+'" y="'+(y+3.5)+'" text-anchor="end" font-size="10" fill="#334155">'+(fmt?fmt(v):v)+'</text>';}
  if(title)s+='<text transform="translate(12,'+(T+ph/2)+') rotate(-90)" text-anchor="middle" font-size="11" font-weight="700" fill="#334155">'+esc(title)+'</text>';
  return s;}
function axisR(L,T,pw,ph,title){   // 右軸 0～100%
  var s='';for(var i=0;i<=5;i++){var y=T+ph-ph*i/5;s+='<text x="'+(L+pw+6)+'" y="'+(y+3.5)+'" font-size="10" fill="#334155">'+(i*20)+'%</text>';}
  if(title)s+='<text transform="translate('+(L+pw+42)+','+(T+ph/2)+') rotate(90)" text-anchor="middle" font-size="11" font-weight="700" fill="#334155">'+esc(title)+'</text>';
  return s;}
function cats(labels,L,T,pw,ph,fs){   // 橫軸文字（太多時斜著排）
  var n=labels.length,gw=pw/n,rot=n>8,s='';
  labels.forEach(function(t,i){var x=L+gw*(i+.5),y=T+ph+14;
    s+=rot?'<text transform="translate('+x+','+y+') rotate(-40)" text-anchor="end" font-size="'+(fs||10)+'" fill="#334155">'+esc(t)+'</text>'
          :'<text x="'+x+'" y="'+y+'" text-anchor="middle" font-size="'+(fs||11)+'" fill="#334155">'+esc(t)+'</text>';});
  return s;}
function legend(items,W,y){   // items：[{t,c,line,dot}]
  var w=items.map(function(it){return 26+it.t.length*12;}),tot=w.reduce(function(a,b){return a+b;},0),x=(W-tot)/2,s='';
  items.forEach(function(it,i){
    if(it.line)s+='<line x1="'+x+'" x2="'+(x+16)+'" y1="'+(y-4)+'" y2="'+(y-4)+'" stroke="'+it.c+'" stroke-width="2.5"/><rect x="'+(x+5)+'" y="'+(y-7)+'" width="6" height="6" fill="'+it.c+'"/>';
    else if(it.dot)s+='<circle cx="'+(x+8)+'" cy="'+(y-4)+'" r="5" fill="'+it.c+'"/>';
    else s+='<rect x="'+x+'" y="'+(y-10)+'" width="12" height="12" fill="'+it.c+'" stroke="#000" stroke-width=".5"/>';
    s+='<text x="'+(x+20)+'" y="'+y+'" font-size="11" fill="#0f172a">'+esc(it.t)+'</text>';x+=w[i];});
  return s;}
function bars(vals,colors,L,T,pw,ph,max,opt){   // 群組長條：vals[j][i]＝第 j 組第 i 類；回傳 svg
  var n=vals[0].length,k=vals.length,gw=pw/n,bw=gw*(opt.fill||.78)/k,s='';
  vals.forEach(function(row,j){row.forEach(function(v,i){
    if(v==null)return;var h=ph*v/max,x=L+gw*i+gw*((1-(opt.fill||.78))/2)+bw*j,y=T+ph-h;
    s+='<rect x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+Math.max(h,0).toFixed(1)+'" fill="'+(typeof colors==='function'?colors(j):colors[j])+'" stroke="#000" stroke-width=".5"/>';
    if(opt.lab&&bw>=(opt.minw||9))s+='<text x="'+(x+bw/2).toFixed(1)+'" y="'+(y-3).toFixed(1)+'" text-anchor="middle" font-size="'+(opt.fs||9)+'" font-weight="700" fill="#0f172a">'+(opt.fmt?opt.fmt(v):v)+'</text>';});});
  return s;}

/* 圖(一)：轉入／預約門診／回診（長條，左軸人數）＋回診率（紅線，右軸） */
function satChartC1(list){
  var ti='(一)本月成大合作病人回診統計圖',n=list?list.length:0,W=Math.max(640,110+n*54),H=400,mw=Math.round(W*.75);
  if(!n)return empty(W,H,ti,'沒有勾選的期別');
  var L=56,R=58,T=44,B=92,pw=W-L-R,ph=H-T-B,mx=0;
  list.forEach(function(p){mx=Math.max(mx,+p.moved||0,+p.appt||0,+p.back||0);});
  var sc={max:Math.max(100,Math.ceil(mx/10)*10),step:10};
  if(sc.max>100)sc=nice(mx);
  var s='<rect x="'+L+'" y="'+T+'" width="'+pw+'" height="'+ph+'" fill="#CCFFFF" stroke="#000"/>'+axisL(L,T,pw,ph,sc,null,'（人數）')+axisR(L,T,pw,ph,'（回診率）');
  s+=bars([list.map(function(p){return +p.moved||0;}),list.map(function(p){return +p.appt||0;}),list.map(function(p){return +p.back||0;})],['#9999FF','#993366','#FFFFCC'],L,T,pw,ph,sc.max,{fill:.8,lab:1,fs:8,minw:8.5});
  var pts=list.map(function(p,i){var r=p.appt>0?p.back/p.appt:0;return {x:L+pw/n*(i+.5),y:T+ph-ph*r,r:r};});
  s+='<polyline fill="none" stroke="#FF0000" stroke-width="2.5" points="'+pts.map(function(q){return q.x.toFixed(1)+','+q.y.toFixed(1);}).join(' ')+'"/>';
  pts.forEach(function(q){s+='<rect x="'+(q.x-3).toFixed(1)+'" y="'+(q.y-3).toFixed(1)+'" width="6" height="6" fill="#FF0000"/><text x="'+(q.x+6).toFixed(1)+'" y="'+(q.y-5).toFixed(1)+'" font-size="9" font-weight="700" fill="#FF0000">'+pct(q.r)+'</text>';});
  s+=cats(list.map(function(p){return p.label;}),L,T,pw,ph,10)+legend([{t:'轉入(人)',c:'#9999FF'},{t:'預約門診(人)',c:'#993366'},{t:'回診(人)',c:'#FFFFCC'},{t:'回診率(%)',c:'#FF0000',line:1}],W,H-12);
  return frame(W,H,ti,s,mw);}

/* 圖(二)～(四)：年度 × 季（群組長條，每個年度一種顏色）；rate＝圖(五)回診率（0～100%） */
function satChartMx(title,rows,rate){
  var W=520,H=360;
  if(!rows||!rows.length)return empty(W,H,title);
  var L=48,R=16,T=44,B=78,pw=W-L-R,ph=H-T-B,mx=0;
  rows.forEach(function(r){r.v.forEach(function(v){if(v!=null)mx=Math.max(mx,v);});});
  var sc=rate?{max:1,step:.2}:nice(mx),s='<rect x="'+L+'" y="'+T+'" width="'+pw+'" height="'+ph+'" fill="#fff" stroke="#808080"/>'+axisL(L,T,pw,ph,sc,rate?function(v){return Math.round(v*100)+'%';}:null,rate?'百分比':'人數');
  s+=bars(rows.map(function(r){return r.v;}),function(j){return yc(rows[j].year);},L,T,pw,ph,sc.max,{fill:.78,lab:rows.length<=6,fs:9,minw:rate?22:9,fmt:rate?function(v){return Math.round(v*100)+'%';}:null});
  s+=cats(['Q1','Q2','Q3','Q4'],L,T,pw,ph,11);
  s+=legend(rows.map(function(r){return {t:r.year+'年',c:yc(r.year)};}),W,H-14);
  return frame(W,H,title,s);}

/* 圖(七)：預約第二次回診人次／回診人次（長條）＋第二次回診率（綠點，右軸） */
function satChartC7(list){
  var ti='(七)第二次回診率',n=list?list.length:0,W=Math.max(640,110+n*54),H=380,mw=Math.round(W*.75);
  if(!n)return empty(W,H,ti,'沒有勾選的期別');
  var L=56,R=58,T=44,B=92,pw=W-L-R,ph=H-T-B,mx=0;
  list.forEach(function(p){mx=Math.max(mx,+p.a2||0,+p.b2||0);});
  var sc=nice(Math.max(mx,3));
  var s='<rect x="'+L+'" y="'+T+'" width="'+pw+'" height="'+ph+'" fill="#fff" stroke="#808080"/>'+axisL(L,T,pw,ph,sc,null,'人次')+axisR(L,T,pw,ph,'第二次回診率');
  s+=bars([list.map(function(p){return +p.a2||0;}),list.map(function(p){return +p.b2||0;})],['#4F81BD','#C0504D'],L,T,pw,ph,sc.max,{fill:.7,lab:1,fs:9,minw:9});
  list.forEach(function(p,i){var r=p.a2>0?p.b2/p.a2:0,x=L+pw/n*(i+.5),y=T+ph-ph*r;s+='<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="6" fill="#9BBB59"/>';});
  s+=cats(list.map(function(p){return p.label;}),L,T,pw,ph,10)+legend([{t:'預約第二次回診人次',c:'#4F81BD'},{t:'回診人次',c:'#C0504D'},{t:'回診率%',c:'#9BBB59',dot:1}],W,H-12);
  return frame(W,H,ti,s,mw);}

/* 一次畫全部：m＝satModel() 的結果（m.mx 的第 2、3 個是預約門診、回診人數；圖(五)由它們算） */
function satChartsAll(m){
  var ap=m.mx[1].rows,bk=m.mx[2].rows;
  var rt=ap.map(function(row,j){return {year:row.year,v:row.v.map(function(a,i){var b=bk[j]&&bk[j].v[i];return (a==null||b==null)?null:(a>0?b/a:0);})};});
  return {
    c1:satChartC1(m.c1),
    mx:[satChartMx('(二)轉入人數比較',m.mx[0].rows,false),satChartMx('(三)預約門診人數比較',m.mx[1].rows,false),satChartMx('(四)回診人數比較',m.mx[2].rows,false),satChartMx('(五)回診率比較',rt,true)],
    c7:satChartC7(m.c7)};}

G.satChartC1=satChartC1;G.satChartMx=satChartMx;G.satChartC7=satChartC7;G.satChartsAll=satChartsAll;
})(typeof window!=='undefined'?window:globalThis);
