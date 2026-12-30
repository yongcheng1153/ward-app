/* modules/sat-model.js — 成大滿意度調查：資料結構、計算、歷史資料種子、組成 Excel 模型（不碰 DOM，Node 也能跑）
   資料存在雲端 key「ward_sat」（全部人共用，只有統計數字，沒有病人資料）：
   { v:1,
     rec:{ '115Q1':{ moved,recv,appt,back,appt2,back2, q1..q7:[各選項人數], opinion, noreturn }, ... },
     p1:[ {id,label,inc, qk?  | moved,appt,back} ],     // 圖（一）的期別：qk＝連到某季資料；沒有 qk＝舊的月份資料
     p7:[ {id,label,inc, qk?  | a2,b2} ] }              // 圖（七）第二次回診
   回診率＝回診人數÷預約門診人數（預約為 0 時算 0%）；有填資料但人數沒填的格子留空。 */
var SAT_KEY='ward_sat';
var SAT_LV=['非常滿意','滿意','普通','不滿意','非常不滿意'];
var SAT_QS=[
  {k:'q1',no:'一',t:'您是否為長期在成大醫院就醫之病人',labels:['是','否'],ct:'長期在成大醫院就醫病人',kind:'pie'},
  {k:'q2',no:'二',t:'您是因為下列哪些原因，同意轉至此合作病房住院？(可複選)',labels:['成大醫院沒有床位','可以縮短等候時間','合作病房之病房差額較便宜','其他'],ct:'同意轉合作病房原因',kind:'col',multi:true},
  {k:'q3',no:'三',t:'您是否滿意這次轉院服務?',labels:SAT_LV,ct:'轉院服務',kind:'pie',lv:true},
  {k:'q4',no:'四',t:'您是否滿意合作病房之醫療照護?',labels:SAT_LV,ct:'醫療照護',kind:'pie',lv:true},
  {k:'q5',no:'五',t:'您是否滿意合作病房之護理服務?',labels:SAT_LV,ct:'護理服務',kind:'pie',lv:true},
  {k:'q6',no:'六',t:'您是否滿意合作病房之硬體環境?',labels:SAT_LV,ct:'硬體環境',kind:'pie',lv:true},
  {k:'q7',no:'七',t:'您是否滿意合作病房為您服務之預約門診?',labels:SAT_LV,ct:'預約門診',kind:'pie',lv:true}
];
var SAT_QR=['1-3月','4-6月','7-9月','10-12月'],SAT_QN=['一','二','三','四'];

function satNum(v){if(v===''||v==null)return null;var n=+v;return isFinite(n)?n:null;}
function satQk(y,q){return y+'Q'+q;}
function satParseQk(k){var m=/^(\d+)Q([1-4])$/.exec(k||'');return m?{y:+m[1],q:+m[2]}:null;}
function satQLabel(y,q){return y+'年第'+SAT_QN[q-1]+'季('+SAT_QR[q-1]+')';}
function satRate(back,appt){if(appt==null||back==null)return null;return appt>0?back/appt:0;}
function satPct(x){if(x==null)return '';var p=Math.round(x*1000)/10;return (p%1===0?p.toFixed(0):p.toFixed(1))+'%';}
function satSum(a){return (a||[]).reduce(function(s,v){return s+(+v||0);},0);}
function satSatisfy(rec){   // 滿意度％＝第3～7題（非常滿意＋滿意）÷ 全部回答
  var ok=0,all=0;['q3','q4','q5','q6','q7'].forEach(function(k){var a=rec[k]||[];ok+=(+a[0]||0)+(+a[1]||0);all+=satSum(a);});
  return all>0?ok/all:null;}
function satHasSurvey(rec){return !!rec&&rec.recv!=null;}

/* —— 歷史資料種子：照「成大滿意度115.xlsx」第3季工作表裡的圖表數字抄入，使用者可在畫面上核對修正 —— */
function satSeed(){
  var M={ // 年: [Q1,Q2,Q3,Q4] 每季 [轉入,預約門診,回診]
    110:[[87,74,51],[61,53,39],[73,66,50],[34,38,33]],
    111:[[8,6,5],[1,1,1],[0,0,0],[9,6,4]],
    112:[[31,23,15],[2,2,1],[0,0,0],[17,12,10]],
    113:[[17,15,10],[5,5,4],[5,4,4],[0,0,0]],
    114:[[4,2,2],[1,0,0],[3,2,2],[1,1,1]],
    115:[[1,1,0],[2,0,0],[3,3,3],null]};
  var d={v:1,rec:{},p1:[],p7:[]};
  Object.keys(M).forEach(function(y){M[y].forEach(function(r,i){if(!r)return;d.rec[satQk(y,i+1)]={moved:r[0],appt:r[1],back:r[2]};});});
  var S={ // 115 年三季問卷（範本第 1～3 個工作表）
    '115Q1':{recv:1,q1:[0,1],q2:[0,1,0,0],q3:[1,0,0,0,0],q4:[1,0,0,0,0],q5:[1,0,0,0,0],q6:[0,1,0,0,0],q7:[1,0,0,0,0],appt2:0,back2:0},
    '115Q2':{recv:2,q1:[1,1],q2:[1,1,0,0],q3:[2,0,0,0,0],q4:[2,0,0,0,0],q5:[1,0,0,0,0],q6:[1,1,0,0,0],q7:[0,2,0,0,0]},
    '115Q3':{recv:3,q1:[0,3],q2:[2,1,0,0],q3:[3,0,0,0,0],q4:[3,0,0,0,0],q5:[3,0,0,0,0],q6:[2,1,0,0,0],q7:[3,0,0,0,0],appt2:3,back2:3}};
  Object.keys(S).forEach(function(k){var r=d.rec[k];Object.keys(S[k]).forEach(function(f){r[f]=S[k][f];});r.opinion='無';r.noreturn='無';});
  d.rec['114Q3'].appt2=1;d.rec['114Q3'].back2=1;d.rec['114Q4'].appt2=1;d.rec['114Q4'].back2=1;
  var id=0,nid=function(){return 's'+(++id);};
  // 圖（一）舊的月份資料：[標籤,轉入,預約,回診,是否納入]（前面 6 筆是舊檔案最後版本已拿掉的月份）
  [['111年05月',1,1,1,0],['111年06月',0,0,0,0],['111年12月',9,6,4,0],['112年01月',10,9,5,0],['112年02月',15,9,7,0],['112年03月',6,5,3,0],
   ['112年04月',2,2,1,1],['112年11月',6,2,2,1],['112年12月',11,10,8,1],['113年1月',10,6,5,1],['113年2月',1,1,0,1],['113年3月',6,3,2,1],
   ['113年4月',3,3,3,1],['113年6月',1,1,1,1],['113年7月',5,4,4,1]].forEach(function(x){
    d.p1.push({id:nid(),label:x[0],moved:x[1],appt:x[2],back:x[3],inc:x[4]?1:0});});
  ['114Q1','114Q2','114Q3','114Q4','115Q1','115Q2','115Q3'].forEach(function(k){var p=satParseQk(k);d.p1.push({id:nid(),label:p.y+'年Q'+p.q,qk:k,inc:1});});
  // 圖（七）第二次回診
  [['110年12月',3,3],['111年1月',2,2],['111年5月',1,1],['112年2月',1,1],['112年3月',1,1],['113年3月',1,1],['113年4月',1,1]].forEach(function(x){
    d.p7.push({id:nid(),label:x[0],a2:x[1],b2:x[2],inc:1});});
  [['114Q3',1],['114Q4',1],['115Q1',0],['115Q3',1]].forEach(function(x){var p=satParseQk(x[0]);d.p7.push({id:nid(),label:p.y+'年Q'+p.q,qk:x[0],inc:x[1]});});
  return d;
}

/* —— 圖(一)(七) 的期別一律依時間排序（月份資料用該月，季別資料用該季最後一個月）—— */
function satPKey(p){
  var q=satParseQk(p.qk);if(q)return q.y*12+q.q*3;
  var m=/(\d+)\s*年\s*(?:0?(\d{1,2})\s*月|Q\s*([1-4]))/i.exec(p.label||'');
  if(m)return (+m[1])*12+(m[2]?Math.min(+m[2],12):(+m[3])*3);
  return 1e9;}
function satPSort(list){   // 就地排序（穩定：同時間維持原本先後）
  var a=list.map(function(p,i){return {p:p,i:i,k:satPKey(p)};});
  a.sort(function(x,y){return x.k-y.k||x.i-y.i;});
  a.forEach(function(x,i){list[i]=x.p;});return list;}

/* —— 組成 Excel 要用的資料（某一年、截到第 q 季）—— */
function satBefore(k,y,q){var p=satParseQk(k);return !!p&&(p.y<y||(p.y===y&&p.q<=q));}
function satPeriods1(d,y,q){
  var out=[];satPSort(d.p1.slice()).forEach(function(p){
    if(!p.inc)return;
    if(p.qk){if(!satBefore(p.qk,y,q))return;var r=d.rec[p.qk];if(!r||r.moved==null||r.appt==null||r.back==null)return;
      out.push({label:p.label,moved:r.moved,appt:r.appt,back:r.back});}
    else out.push({label:p.label,moved:p.moved,appt:p.appt,back:p.back});});
  return out;}
function satPeriods7(d,y,q){
  var out=[];satPSort(d.p7.slice()).forEach(function(p){
    if(!p.inc)return;
    if(p.qk){if(!satBefore(p.qk,y,q))return;var r=d.rec[p.qk];if(!r||r.appt2==null||r.back2==null)return;out.push({label:p.label,a2:r.appt2,b2:r.back2});}
    else out.push({label:p.label,a2:p.a2,b2:p.b2});});
  return out;}
function satAllYears(d){var ys=[];Object.keys(d.rec).forEach(function(k){var p=satParseQk(k);if(p&&ys.indexOf(p.y)<0)ys.push(p.y);});return ys.sort(function(a,b){return a-b;});}
function satYears(d,y){   // 圖(二)～(五) 要畫的年度：有資料、不超過 y、沒被取消勾選（y 本身一定會畫）
  var ys=[];Object.keys(d.rec).forEach(function(k){var p=satParseQk(k);if(p&&p.y<=y&&ys.indexOf(p.y)<0)ys.push(p.y);});
  if(ys.indexOf(y)<0)ys.push(y);
  var ex=d.yex||[];return ys.filter(function(yy){return yy===y||ex.indexOf(yy)<0;}).sort(function(a,b){return a-b;});}
function satMatrix(d,y,q,f){   // 年 × 季 的數字，目前這一年的後面幾季留空
  var rows=[];satYears(d,y).forEach(function(yy){var r=[];for(var i=1;i<=4;i++){var rec=(yy===y&&i>q)?null:d.rec[satQk(yy,i)];r.push(rec&&rec[f]!=null?rec[f]:null);}rows.push({year:yy,v:r});});
  return rows;}

function satModel(d,y,q){
  var rec=d.rec[satQk(y,q)]||{},sh={name:y+'Q'+q,year:y,q:q};
  var recv=rec.recv,moved=rec.moved,sat=satSatisfy(rec);
  sh.info={period:satQLabel(y,q),moved:moved,recv:recv,
    rateTxt:(moved>0&&recv!=null)?(satPct(recv/moved)+' ('+recv+'/'+moved+')'):'—',satTxt:sat==null?'—':satPct(sat)};
  sh.qs=SAT_QS.map(function(s){return {no:s.no,title:s.no+'.'+s.t,labels:s.labels,counts:(rec[s.k]||[]).concat([0,0,0,0,0]).slice(0,s.labels.length).map(function(v){return +v||0;}),ct:s.ct,kind:s.kind,lv:!!s.lv};});
  sh.opinion=(rec.opinion==null||String(rec.opinion).trim()==='')?'無':String(rec.opinion).trim();
  sh.noreturn=(rec.noreturn==null||String(rec.noreturn).trim()==='')?'無':String(rec.noreturn).trim();
  sh.c1=satPeriods1(d,y,q);sh.c7=satPeriods7(d,y,q);
  sh.mx=[['moved','(二)轉入人數比較','轉入人數'],['appt','(三)預約門診人數比較','預約門診人數'],['back','(四)回診人數比較','回診人數']].map(function(a){return {f:a[0],title:a[1],ct:a[2],rows:satMatrix(d,y,q,a[0])};});
  return sh;}
