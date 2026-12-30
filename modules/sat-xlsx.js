/* modules/sat-xlsx.js — 成大滿意度調查：直接產生 .xlsx（含原生 Excel 圖表，A4 直式，分頁已排好）
   依賴 JSZip（vendor/jszip.min.js）。輸入是 sat-model.js 的 satModel() 結果。
   版面：A～G 欄是會印出的表單；I 欄以右是「圖表資料」（不列印），圖表直接吃這些儲存格，改了數字圖表會跟著變。 */
(function(G){
'use strict';
var FONT='標楷體';
var PAGE_H=810;          // 每頁可用高度（pt，以 100% 計；實際列印縮放 95%，A4 直式扣掉邊界約可放 820）
var PR_SCALE=95;
var DEF_H=18;            // 沒特別指定的列高（pt）
var PIE_ROWS=7,C1_ROWS=16,C7_ROWS=11;
function mxRows(n){return Math.max(14,Math.ceil((60+130+15*(n+1))/DEF_H));}   // 各圖佔幾列（每列 18pt）
var COLS=[12,15,15,15,15,15,11];
var COLPX=[84,105,105,105,105,105,77];   // 欄寬換成像素（Calibri 11 預設字型），用來算圖表左右縮進   // A～G 欄寬
var PCOL=['F79646','4F81BD','A5A5A5','FFC000','70AD47'];   // 第3～7題圓餅色（前兩色跟第一題的 是／否 顏色對調）
var YCOL=['4F81BD','C0504D','9BBB59','8064A2','4BACC6','F79646','7F7F7F','2C4D75'];

function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function colL(n){var s='';while(n>0){var m=(n-1)%26;s=String.fromCharCode(65+m)+s;n=Math.floor((n-1)/26);}return s;}
function A(c,r,abs){return abs?'$'+colL(c)+'$'+r:colL(c)+r;}
function qs(name){return "'"+String(name).replace(/'/g,"''")+"'";}

/* —— 樣式（cellXfs 的索引）—— */
var ST={def:0,title:1,sub:2,lab:3,qh:4,th:5,td:6,box:7,sec:8,hh:9,hn:10,hp:11,hl:12,sig:13,txt:14,note:15,subh:16,sigc:17,sigt:18};
function stylesXml(){
  var fonts='<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>'+[[12,0],[16,1],[14,1],[12,1],[10,0],[13,1],[9,0]].map(function(f){return '<font><sz val="'+f[0]+'"/>'+(f[1]?'<b/>':'')+'<name val="'+FONT+'"/><family val="1"/><charset val="136"/></font>';}).join('');
  var fills='<fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF2F2F2"/><bgColor indexed="64"/></patternFill></fill>';
  var bd='<border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color auto="1"/></left><right style="thin"><color auto="1"/></right><top style="thin"><color auto="1"/></top><bottom style="thin"><color auto="1"/></bottom><diagonal/></border>';
  function xf(font,fill,border,numFmt,h,v,wrap){return '<xf numFmtId="'+numFmt+'" fontId="'+(font+1)+'" fillId="'+fill+'" borderId="'+border+'" xfId="0" applyFont="1"'+(fill?' applyFill="1"':'')+(border?' applyBorder="1"':'')+(numFmt?' applyNumberFormat="1"':'')+' applyAlignment="1"><alignment horizontal="'+h+'" vertical="'+v+'"'+(wrap?' wrapText="1"':'')+'/></xf>';}
  var xfs=[
    xf(-1,0,0,0,'general','center',0),     // 0 def
    xf(1,0,0,0,'center','center',0),       // 1 title
    xf(2,0,0,0,'center','center',0),       // 2 sub
    xf(0,0,0,0,'left','center',0),         // 3 lab
    xf(3,0,0,0,'left','center',0),         // 4 qh 題目
    xf(0,0,1,0,'center','center',1),       // 5 th 選項
    xf(0,0,1,0,'center','center',0),       // 6 td 數字
    xf(0,0,1,0,'left','top',1),            // 7 box 意見
    xf(5,0,0,0,'left','center',0),         // 8 sec 九、各類別統計
    xf(4,2,1,0,'center','center',1),       // 9 hh 圖表資料表頭
    xf(4,0,1,0,'center','center',0),       // 10 hn 圖表資料數字
    xf(4,0,1,164,'center','center',0),     // 11 hp 圖表資料百分比
    xf(4,2,1,0,'left','center',1),         // 12 hl 圖表資料列名
    xf(0,0,1,0,'center','center',1),       // 13 sig
    xf(0,0,0,0,'left','center',1),         // 14 txt 一般文字（自動換行）
    xf(6,0,0,0,'left','center',0),         // 15 note
    xf(3,0,0,0,'left','center',0),         // 16 subh (一)(二)…
    xf(0,0,0,0,'center','center',0),       // 17 sigc 簽核欄（置中、無框）
    xf(0,0,0,0,'center','top',0)           // 18 sigt 長官職稱（置中、靠上）
  ];
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
   +'<numFmts count="1"><numFmt numFmtId="164" formatCode="0.0%"/></numFmts>'
   +'<fonts count="8">'+fonts+'</fonts><fills count="3">'+fills+'</fills><borders count="2">'+bd+'</borders>'
   +'<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
   +'<cellXfs count="'+xfs.length+'">'+xfs.join('')+'</cellXfs>'
   +'<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
}

/* —— 工作表 —— */
function Sheet(name){this.name=name;this.rows={};this.merges=[];this.breaks=[];this.charts=[];this.ph=0;this.r=1;}
Sheet.prototype.ht=function(r,h){(this.rows[r]=this.rows[r]||{cells:{}}).ht=h;};
Sheet.prototype.cell=function(r,c,v,s,o){var row=(this.rows[r]=this.rows[r]||{cells:{}});row.cells[c]=Object.assign({v:v,s:s==null?0:s},o||{});};
Sheet.prototype.merge=function(r1,c1,r2,c2){this.merges.push(A(c1,r1)+':'+A(c2,r2));};
Sheet.prototype.rowH=function(r){return this.rows[r]&&this.rows[r].ht?this.rows[r].ht:DEF_H;};
// 在 this.r 開一個「區塊」：高度 h（pt）放不下就先換頁
Sheet.prototype.block=function(h){
  if(this.ph>0&&this.ph+h>PAGE_H){this.breaks.push(this.r-1);this.ph=0;}
  this.ph+=h;};
Sheet.prototype.need=function(h){if(this.ph>0&&this.ph+h>PAGE_H){this.breaks.push(this.r-1);this.ph=0;}};
Sheet.prototype.xml=function(lastRow,printLast){
  var rows=Object.keys(this.rows).map(Number).sort(function(a,b){return a-b;});
  var sd=rows.map(function(r){var row=this.rows[r],cs=Object.keys(row.cells).map(Number).sort(function(a,b){return a-b;});
    return '<row r="'+r+'"'+(row.ht?' ht="'+row.ht+'" customHeight="1"':'')+'>'+cs.map(function(c){var x=row.cells[c],ref=colL(c)+r;
      if(x.f!=null){ // 公式（附快取值）
        if(typeof x.v==='string')return '<c r="'+ref+'" s="'+x.s+'" t="str"><f>'+esc(x.f)+'</f><v>'+esc(x.v)+'</v></c>';
        return '<c r="'+ref+'" s="'+x.s+'"><f>'+esc(x.f)+'</f><v>'+(x.v==null?'':x.v)+'</v></c>';}
      if(x.v===null||x.v===undefined||x.v==='')return '<c r="'+ref+'" s="'+x.s+'"/>';
      if(typeof x.v==='number')return '<c r="'+ref+'" s="'+x.s+'"><v>'+x.v+'</v></c>';
      return '<c r="'+ref+'" s="'+x.s+'" t="inlineStr"><is><t xml:space="preserve">'+esc(x.v)+'</t></is></c>';}).join('')+'</row>';},this).join('');
  var cols=COLS.map(function(w,i){return '<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>';}).join('')+'<col min="8" max="8" width="3" customWidth="1"/><col min="9" max="9" width="16" customWidth="1"/><col min="10" max="40" width="9.5" customWidth="1"/>';
  var mg=this.merges.length?'<mergeCells count="'+this.merges.length+'">'+this.merges.map(function(m){return '<mergeCell ref="'+m+'"/>';}).join('')+'</mergeCells>':'';
  var rb=this.breaks.length?'<rowBreaks count="'+this.breaks.length+'" manualBreakCount="'+this.breaks.length+'">'+this.breaks.map(function(b){return '<brk id="'+b+'" max="16383" man="1"/>';}).join('')+'</rowBreaks>':'';
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
   +'<sheetPr><pageSetUpPr fitToPage="0"/></sheetPr><dimension ref="A1:'+colL(40)+lastRow+'"/>'
   +'<sheetViews><sheetView workbookViewId="0" zoomScale="100"/></sheetViews>'
   +'<sheetFormatPr defaultRowHeight="'+DEF_H+'" customHeight="1"/><cols>'+cols+'</cols><sheetData>'+sd+'</sheetData>'+mg
   +'<printOptions horizontalCentered="1"/><pageMargins left="0.4" right="0.4" top="0.4" bottom="0.4" header="0.2" footer="0.2"/>'
   +'<pageSetup paperSize="9" scale="'+PR_SCALE+'" orientation="portrait"/>'+rb+'<drawing r:id="rId1"/></worksheet>';
};

/* —— 圖表 XML —— */
var NS='xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
function fontTx(sz,b,color){return '<a:defRPr sz="'+sz+'" b="'+(b?1:0)+'"><a:solidFill><a:srgbClr val="'+(color||'000000')+'"/></a:solidFill><a:latin typeface="'+FONT+'"/><a:ea typeface="'+FONT+'"/></a:defRPr>';}
function txPr(sz,b,color,rot){return '<c:txPr><a:bodyPr'+(rot!=null?' rot="'+rot+'" vert="horz"':'')+'/><a:lstStyle/><a:p><a:pPr>'+fontTx(sz,b,color)+'</a:pPr><a:endParaRPr lang="zh-TW"/></a:p></c:txPr>';}
function title(t,sz,rot,stack){return '<c:title><c:tx><c:rich><a:bodyPr'+(stack?' rot="0" vert="wordArtVert" wrap="square" anchor="ctr" anchorCtr="1"':(rot!=null?' rot="'+rot+'" vert="horz"':''))+'/><a:lstStyle/><a:p><a:pPr>'+fontTx(sz,1)+'</a:pPr><a:r><a:rPr lang="zh-TW" sz="'+sz+'" b="1"><a:latin typeface="'+FONT+'"/><a:ea typeface="'+FONT+'"/></a:rPr><a:t>'+esc(t)+'</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>';}
function fill(c){return '<a:solidFill><a:srgbClr val="'+c+'"/></a:solidFill>';}
function ln(c,w){return '<a:ln w="'+(w||9525)+'">'+(c?fill(c):'<a:noFill/>')+'</a:ln>';}
function sp(fl,line){return '<c:spPr>'+(fl?fill(fl):'<a:noFill/>')+(line!==undefined?line:'')+'</c:spPr>';}
function strRef(f,vals){return '<c:strRef><c:f>'+esc(f)+'</c:f><c:strCache><c:ptCount val="'+vals.length+'"/>'+vals.map(function(v,i){return '<c:pt idx="'+i+'"><c:v>'+esc(v)+'</c:v></c:pt>';}).join('')+'</c:strCache></c:strRef>';}
function numRef(f,vals,fmt){return '<c:numRef><c:f>'+esc(f)+'</c:f><c:numCache><c:formatCode>'+esc(fmt||'General')+'</c:formatCode><c:ptCount val="'+vals.length+'"/>'+vals.map(function(v,i){return v==null||v===''?'':'<c:pt idx="'+i+'"><c:v>'+v+'</c:v></c:pt>';}).join('')+'</c:numCache></c:numRef>';}
function lbls(o){o=o||{};return '<c:dLbls>'+(o.fmt?'<c:numFmt formatCode="'+esc(o.fmt)+'" sourceLinked="0"/>':'')+'<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>'+txPr(o.sz||1000,o.b,o.color)+(o.pos?'<c:dLblPos val="'+o.pos+'"/>':'')
  +'<c:showLegendKey val="0"/><c:showVal val="'+(o.val?1:0)+'"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="'+(o.pct?1:0)+'"/><c:showBubbleSize val="0"/>'+(o.noLeader?'<c:showLeaderLines val="0"/>':'')+'</c:dLbls>';}
function noLbls(){return '<c:dLbls><c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>';}
function wrapChart(inner,o){   // o.title, o.legend ('r'|'b'|none), o.plotFill, o.view3D
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><c:chartSpace '+NS+'><c:date1904 val="0"/><c:lang val="zh-TW"/><c:roundedCorners val="0"/><c:chart>'
   +(o.title?title(o.title,1400):'')+'<c:autoTitleDeleted val="'+(o.title?0:1)+'"/>'+(o.view3D||'')+'<c:plotArea>'+(o.plotLayout||'<c:layout/>')+inner+(o.plotFill?'<c:spPr>'+fill(o.plotFill)+ln('808080',9525)+'</c:spPr>':'')+'</c:plotArea>'
   +(o.legend?'<c:legend><c:legendPos val="'+o.legend+'"/>'+(o.legendLayout||'')+'<c:overlay val="0"/>'+txPr(1000,0)+'</c:legend>':'')
   +'<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>'
   +'<c:spPr>'+fill('FFFFFF')+ln(o.border||'808080',9525)+'</c:spPr>'+txPr(1000,0)+'<c:printSettings><c:headerFooter/><c:pageMargins b="0.75" l="0.7" r="0.7" t="0.75" header="0.3" footer="0.3"/><c:pageSetup/></c:printSettings></c:chartSpace>';}
function ax(kind,id,cross,pos,o){o=o||{};
  var sc='<c:scaling><c:orientation val="minMax"/>'+(o.max!=null?'<c:max val="'+o.max+'"/>':'')+(o.min!=null?'<c:min val="'+o.min+'"/>':'')+'</c:scaling>';
  var common='<c:axId val="'+id+'"/>'+sc+'<c:delete val="'+(o.del?1:0)+'"/><c:axPos val="'+pos+'"/>'+(o.grid?'<c:majorGridlines><c:spPr>'+ln(o.grid,6350)+'</c:spPr></c:majorGridlines>':'')+(o.title?title(o.title,1200,null,true):'')
   +'<c:numFmt formatCode="'+esc(o.fmt||'General')+'" sourceLinked="0"/><c:majorTickMark val="out"/><c:minorTickMark val="none"/><c:tickLblPos val="'+(o.lblPos||'nextTo')+'"/><c:spPr>'+ln('808080',9525)+'</c:spPr>'+txPr(o.sz||1000,0)+'<c:crossAx val="'+cross+'"/>';
  if(kind==='cat')return '<c:catAx>'+common+'<c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>';
  return '<c:valAx>'+common+'<c:crosses val="'+(o.crosses||'autoZero')+'"/><c:crossBetween val="between"/>'+(o.major?'<c:majorUnit val="'+o.major+'"/>':'')+'</c:valAx>';}
function dTable(sz,noKeys){return '<c:dTable><c:showHorzBorder val="1"/><c:showVertBorder val="1"/><c:showOutline val="1"/><c:showKeys val="'+(noKeys?0:1)+'"/><c:spPr>'+fill('FFFFFF')+ln('808080',9525)+'</c:spPr>'+txPr(sz||900,0)+'</c:dTable>';}
function barSer(i,nameRef,nameVal,catRef,cats,valRef,vals,color,fmt,lb){
  return '<c:ser><c:idx val="'+i+'"/><c:order val="'+i+'"/><c:tx>'+strRef(nameRef,[nameVal])+'</c:tx><c:spPr>'+fill(color)+ln('000000',6350)+'</c:spPr><c:invertIfNegative val="0"/>'+(lb||'')
   +'<c:cat>'+strRef(catRef,cats)+'</c:cat><c:val>'+numRef(valRef,vals,fmt)+'</c:val></c:ser>';}

// 圓餅（3D）：5 級滿意度或 是／否
function pieChart(sheetName,q,lblRow,valRow,col0){
  var n=q.labels.length,c1=col0,c2=col0+n-1,Q=qs(sheetName)+'!';
  var cols=q.lv?PCOL:['4F81BD','F79646'];
  var dpts=q.labels.map(function(_,i){return '<c:dPt><c:idx val="'+i+'"/><c:bubble3D val="0"/><c:spPr>'+fill(cols[i%cols.length])+ln('FFFFFF',9525)+'</c:spPr></c:dPt>';}).join('');
  var inner='<c:pie3DChart><c:varyColors val="1"/><c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>'+esc(q.ct)+'</c:v></c:tx>'+dpts
   +lbls({pct:1,fmt:'0%;;',sz:1100,b:1,color:'000000',pos:'bestFit',noLeader:1})
   +'<c:cat>'+strRef(Q+A(c1,lblRow,1)+':'+A(c2,lblRow,1),q.labels)+'</c:cat><c:val>'+numRef(Q+A(c1,valRow,1)+':'+A(c2,valRow,1),q.counts)+'</c:val></c:ser></c:pie3DChart>';
  return wrapChart(inner,{title:q.ct,legend:'r',plotLayout:'<c:layout><c:manualLayout><c:layoutTarget val="inner"/><c:xMode val="edge"/><c:yMode val="edge"/><c:x val="0.31"/><c:y val="0.27"/><c:w val="0.38"/><c:h val="0.66"/></c:manualLayout></c:layout>',legendLayout:'<c:layout><c:manualLayout><c:xMode val="edge"/><c:yMode val="edge"/><c:x val="0.77"/><c:y val="0.2"/><c:w val="0.21"/><c:h val="0.72"/></c:manualLayout></c:layout>',view3D:'<c:view3D><c:rotX val="30"/><c:rotY val="0"/><c:rAngAx val="0"/></c:view3D>'});}
// 第二題：長條圖
function colChart(sheetName,q,lblRow,valRow,col0){
  var n=q.labels.length,Q=qs(sheetName)+'!';
  var inner='<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/><c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>人數</c:v></c:tx><c:spPr>'+fill('4F81BD')+ln('000000',6350)+'</c:spPr><c:invertIfNegative val="0"/>'
   +lbls({val:1,sz:1100,b:1,pos:'outEnd'})+'<c:cat>'+strRef(Q+A(col0,lblRow,1)+':'+A(col0+n-1,lblRow,1),q.labels)+'</c:cat><c:val>'+numRef(Q+A(col0,valRow,1)+':'+A(col0+n-1,valRow,1),q.counts)+'</c:val></c:ser>'
   +'<c:gapWidth val="80"/><c:axId val="5001"/><c:axId val="5002"/></c:barChart>'
   +ax('cat',5001,5002,'b',{sz:1000})+ax('val',5002,5001,'l',{grid:'BFBFBF',fmt:'0',min:0,title:'人數'})+dTable(900,true);
  return wrapChart(inner,{title:q.ct});}
// 年 × 季 的群組長條圖（二～五）
function matrixChart(sheetName,m,hdrRow,r0,col0,fmt){
  var Q=qs(sheetName)+'!',cats=['Q1','Q2','Q3','Q4'],sers=m.rows.map(function(row,i){
    var rr=r0+i;return barSer(i,Q+A(col0-1,rr,1),row.year+'年',Q+A(col0,hdrRow,1)+':'+A(col0+3,hdrRow,1),cats,Q+A(col0,rr,1)+':'+A(col0+3,rr,1),row.v,YCOL[(((row.year-110)%YCOL.length)+YCOL.length)%YCOL.length],fmt);}).join('');
  var inner='<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>'+sers+'<c:gapWidth val="150"/><c:axId val="6001"/><c:axId val="6002"/></c:barChart>'
   +ax('cat',6001,6002,'b',{})+ax('val',6002,6001,'l',{grid:'BFBFBF',fmt:fmt==='0.0%'?'0%':'0',min:0,max:fmt==='0.0%'?1:null,title:fmt==='0.0%'?'百分比':'人數'})+dTable();
  return wrapChart(inner,{title:m.ct});}
// 圖（一）：三種人數的長條＋回診率折線（右軸）
function combo1(sheetName,hdrRow,c0,n,names,labels,vals,rates){
  var Q=qs(sheetName)+'!',cat=Q+A(c0,hdrRow,1)+':'+A(c0+n-1,hdrRow,1),colors=['9999FF','993366','FFFFCC'],sers='';
  for(var i=0;i<3;i++){var rr=hdrRow+1+i;sers+=barSer(i,Q+A(c0-1,rr,1),names[i],cat,labels,Q+A(c0,rr,1)+':'+A(c0+n-1,rr,1),vals[i],colors[i],'General');}
  var rr3=hdrRow+4,line='<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/><c:ser><c:idx val="3"/><c:order val="3"/><c:tx>'+strRef(Q+A(c0-1,rr3,1),[names[3]])+'</c:tx><c:spPr><a:ln w="28575" cap="rnd">'+fill('FF0000')+'<a:round/></a:ln></c:spPr>'
   +'<c:marker><c:symbol val="square"/><c:size val="6"/><c:spPr>'+fill('FF0000')+ln('FF0000',9525)+'</c:spPr></c:marker>'+lbls({val:1,fmt:'0.0%',sz:900,b:1,pos:'r'})
   +'<c:cat>'+strRef(cat,labels)+'</c:cat><c:val>'+numRef(Q+A(c0,rr3,1)+':'+A(c0+n-1,rr3,1),rates,'0.0%')+'</c:val><c:smooth val="0"/></c:ser><c:marker val="1"/><c:axId val="7003"/><c:axId val="7004"/></c:lineChart>';
  var inner='<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>'+sers+'<c:gapWidth val="60"/><c:axId val="7001"/><c:axId val="7002"/></c:barChart>'+line
   +ax('cat',7001,7002,'b',{sz:900})+ax('val',7002,7001,'l',{grid:'000000',fmt:'0',min:0,max:100,major:10,title:'（人數）'})
   +ax('cat',7003,7004,'b',{del:1})+ax('val',7004,7003,'r',{fmt:'0%',min:0,max:1,major:0.2,crosses:'max',title:'（回診率）'})+dTable(n>16?700:800);
  return wrapChart(inner,{plotFill:'CCFFFF',border:'000000'});}
// 圖（七）：兩種人次長條＋回診率圓點（右軸）
function combo7(sheetName,hdrRow,c0,n,names,labels,vals,rates){
  var Q=qs(sheetName)+'!',cat=Q+A(c0,hdrRow,1)+':'+A(c0+n-1,hdrRow,1),colors=['4F81BD','C0504D'],sers='';
  for(var i=0;i<2;i++){var rr=hdrRow+1+i;sers+=barSer(i,Q+A(c0-1,rr,1),names[i],cat,labels,Q+A(c0,rr,1)+':'+A(c0+n-1,rr,1),vals[i],colors[i],'General');}
  var rr2=hdrRow+3,line='<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/><c:ser><c:idx val="2"/><c:order val="2"/><c:tx>'+strRef(Q+A(c0-1,rr2,1),[names[2]])+'</c:tx><c:spPr><a:ln w="28575"><a:noFill/></a:ln></c:spPr>'
   +'<c:marker><c:symbol val="circle"/><c:size val="12"/><c:spPr>'+fill('9BBB59')+ln('9BBB59',9525)+'</c:spPr></c:marker><c:cat>'+strRef(cat,labels)+'</c:cat><c:val>'+numRef(Q+A(c0,rr2,1)+':'+A(c0+n-1,rr2,1),rates,'0%')+'</c:val><c:smooth val="0"/></c:ser><c:marker val="1"/><c:axId val="8003"/><c:axId val="8004"/></c:lineChart>';
  var inner='<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>'+sers+'<c:gapWidth val="150"/><c:axId val="8001"/><c:axId val="8002"/></c:barChart>'+line
   +ax('cat',8001,8002,'b',{})+ax('val',8002,8001,'l',{grid:'7F7F7F',fmt:'0',min:0,title:'人次'})
   +ax('cat',8003,8004,'b',{del:1})+ax('val',8004,8003,'r',{fmt:'0%',min:0,max:1,crosses:'max',title:'第二次回診率'})+dTable(n>16?700:800);
  return wrapChart(inner,{});}

/* —— 一張工作表的內容 —— */
function buildSheet(m){
  var S=new Sheet(m.name),r=1,sn=m.name,charts=S.charts;
  function anchor(r0,rows,fn,inset,hs){var pt=rows*DEF_H*(hs||1),k=Math.floor(pt/DEF_H+1e-9);charts.push({row0:r0-1,row1:r0-1+k,rowOff:Math.round((pt-k*DEF_H)*12700),inset:inset==null?6:inset,xml:fn});}
  function blk(h){S.r=r;S.block(h);}
  // 表頭
  S.ph=0;S.ht(1,30);S.cell(1,1,'衛生福利部臺南醫院',ST.title);S.merge(1,1,1,7);
  S.ht(2,28);S.cell(2,1,'A1成大合作病房滿意度調查',ST.sub);S.merge(2,1,2,7);
  S.ht(3,22);S.cell(3,1,'年月份：',ST.lab);S.cell(3,2,m.info.period,ST.lab);S.merge(3,2,3,3);S.cell(3,6,'轉入病人數：'+(m.info.moved==null?'—':m.info.moved+'人'),ST.lab);S.merge(3,6,3,7);
  S.ht(4,22);S.cell(4,6,'問卷回收：'+(m.info.recv==null?'—':m.info.recv+'份'),ST.lab);S.merge(4,6,4,7);
  S.ht(5,22);S.cell(5,6,'問卷回收率：'+m.info.rateTxt,ST.lab);S.merge(5,6,5,7);
  S.ht(6,22);S.cell(6,6,'滿意度%：'+m.info.satTxt,ST.lab);S.merge(6,6,6,7);
  S.ht(7,8);S.ph=30+28+22*4+8;r=8;
  // 第一～七題
  m.qs.forEach(function(q){
    var n=q.labels.length,labH=q.labels.some(function(l){return l.length>8;})?34:20,rows=q.kind==='col'?9:PIE_ROWS,h=20+labH+20+6+rows*DEF_H+6;
    blk(h);
    S.ht(r,20);S.cell(r,1,q.title,ST.qh);S.merge(r,1,r,7);r++;
    S.ht(r,labH);var lr=r;q.labels.forEach(function(l,i){S.cell(r,2+i,l,ST.th);});r++;
    S.ht(r,20);var vr=r;q.counts.forEach(function(v,i){S.cell(r,2+i,v,ST.td);});r++;
    S.ht(r,6);r++;   // 統計欄和圖之間空一小列
    var r0=r;anchor(r0,rows,q.kind==='col'?colChart(sn,q,lr,vr,2):pieChart(sn,q,lr,vr,2));
    r+=rows;S.ht(r,6);r++;});
  // 八、其他意見
  function textBlock(label,text){
    var one=text==='無',lines=Math.max(1,text.split('\n').reduce(function(s,p){return s+Math.max(1,Math.ceil(p.length/40));},0));
    if(one){blk(24);S.ht(r,24);S.cell(r,1,label+'：無。',ST.qh);S.merge(r,1,r,7);r++;}
    else{var bh=Math.max(40,lines*19+8);blk(24+bh);S.ht(r,24);S.cell(r,1,label+'：',ST.qh);S.merge(r,1,r,7);r++;S.ht(r,bh);S.cell(r,1,text,ST.box);for(var c=2;c<=7;c++)S.cell(r,c,'',ST.box);S.merge(r,1,r,7);r++;}}
  textBlock('八、其他意見',m.opinion);
  // 九、各類別統計
  blk(24+24+C1_ROWS*DEF_H);
  S.ht(r,24);S.cell(r,1,'九、各類別統計：',ST.sec);S.merge(r,1,r,7);r++;
  S.ht(r,22);S.cell(r,1,'(一)本月成大合作病人回診統計圖',ST.subh);S.merge(r,1,r,7);r++;
  // (一) 圖資料（橫向，放 I 欄以右）
  var HC=9,c1=m.c1,n1=c1.length;
  (function(){var hr=r;S.cell(hr-1,HC,'圖表資料（不列印，可直接改數字，圖會跟著變）',ST.note);
    S.cell(hr,HC,'期別',ST.hh);c1.forEach(function(p,i){S.cell(hr,HC+1+i,p.label,ST.hh);});
    var names=['轉入(人)','預約門診(人)','回診(人)','回診率(%)'],keys=['moved','appt','back'];
    keys.forEach(function(k,j){S.cell(hr+1+j,HC,names[j],ST.hl);c1.forEach(function(p,i){S.cell(hr+1+j,HC+1+i,p[k],ST.hn);});});
    S.cell(hr+4,HC,names[3],ST.hl);var rates=c1.map(function(p,i){var cl=colL(HC+1+i),rt=p.appt>0?p.back/p.appt:0;S.cell(hr+4,HC+1+i,rt,ST.hp,{f:'IF('+cl+(hr+2)+'=0,0,'+cl+(hr+3)+'/'+cl+(hr+2)+')'});return rt;});
    if(n1)anchor(r,C1_ROWS,combo1(sn,hr,HC+1,n1,names,c1.map(function(p){return p.label;}),keys.map(function(k){return c1.map(function(p){return p[k];});}),rates),17,0.95);
  })();
  r+=C1_ROWS;S.ht(r,6);r++;
  // (二)～(四)
  var YC=HC+1,MXR=mxRows(m.mx[0].rows.length);
  var mxPos={};
  m.mx.forEach(function(mx){
    blk(22+MXR*DEF_H+6);
    S.ht(r,22);S.cell(r,1,mx.title,ST.subh);S.merge(r,1,r,7);r++;
    var hr=r;mxPos[mx.f]={hr:hr,n:mx.rows.length};
    S.cell(hr-1,HC,'圖表資料（不列印）',ST.note);
    S.cell(hr,HC,'',ST.hh);['Q1','Q2','Q3','Q4'].forEach(function(t,i){S.cell(hr,YC+i,t,ST.hh);});
    mx.rows.forEach(function(row,j){S.cell(hr+1+j,HC,row.year+'年',ST.hl);row.v.forEach(function(v,i){if(v!=null)S.cell(hr+1+j,YC+i,v,ST.hn);else S.cell(hr+1+j,YC+i,null,ST.hn);});});
    anchor(r,MXR,matrixChart(sn,mx,hr,hr+1,YC,'General'));
    r+=MXR;S.ht(r,6);r++;});
  // (五) 回診率比較：用 (三)(四) 的格子算（公式）
  (function(){
    blk(22+MXR*DEF_H+6);
    S.ht(r,22);S.cell(r,1,'(五)回診率比較',ST.subh);S.merge(r,1,r,7);r++;
    var hr=r,ap=mxPos.appt,bk=mxPos.back,rows=m.mx[1].rows;
    S.cell(hr-1,HC,'圖表資料（不列印）回診率＝回診人數÷預約門診人數',ST.note);
    S.cell(hr,HC,'',ST.hh);['Q1','Q2','Q3','Q4'].forEach(function(t,i){S.cell(hr,YC+i,t,ST.hh);});
    var mr={f:'rate',ct:'回診率',rows:[]};
    rows.forEach(function(row,j){S.cell(hr+1+j,HC,row.year+'年',ST.hl);var vs=[];
      for(var i=0;i<4;i++){var a=row.v[i],b=m.mx[2].rows[j].v[i],cl=colL(YC+i),aa=cl+(ap.hr+1+j),bb=cl+(bk.hr+1+j);
        if(a==null||b==null){S.cell(hr+1+j,YC+i,'',ST.hp,{f:'IF(OR('+aa+'="",'+bb+'=""),"",IF('+aa+'=0,0,'+bb+'/'+aa+'))'});vs.push(null);}
        else{var rt=a>0?b/a:0;S.cell(hr+1+j,YC+i,rt,ST.hp,{f:'IF(OR('+aa+'="",'+bb+'=""),"",IF('+aa+'=0,0,'+bb+'/'+aa+'))'});vs.push(rt);}}
      mr.rows.push({year:row.year,v:vs});});
    anchor(r,MXR,matrixChart(sn,mr,hr,hr+1,YC,'0.0%'));
    r+=MXR;S.ht(r,6);r++;})();
  // (六) 未回診原因分析
  S.r=r;S.need(24+22+C7_ROWS*DEF_H+6+(m.noreturn==='無'?0:60));
  textBlock('(六)未回診原因分析',m.noreturn);
  // (七) 第二次回診率
  (function(){var c7=m.c7,n7=c7.length;
    blk(22+C7_ROWS*DEF_H+6);
    S.ht(r,22);S.cell(r,1,'(七)第二次回診率：',ST.subh);S.merge(r,1,r,7);r++;
    var hr=r;S.cell(hr-1,HC,'圖表資料（不列印）',ST.note);
    S.cell(hr,HC,'期別',ST.hh);c7.forEach(function(p,i){S.cell(hr,HC+1+i,p.label,ST.hh);});
    var names=['預約第二次回診人次','回診人次','回診率%'];
    S.cell(hr+1,HC,names[0],ST.hl);S.cell(hr+2,HC,names[1],ST.hl);S.cell(hr+3,HC,names[2],ST.hl);
    var rates=c7.map(function(p,i){var cl=colL(HC+1+i),rt=p.a2>0?p.b2/p.a2:0;S.cell(hr+1,HC+1+i,p.a2,ST.hn);S.cell(hr+2,HC+1+i,p.b2,ST.hn);S.cell(hr+3,HC+1+i,rt,ST.hp,{f:'IF('+cl+(hr+1)+'=0,0,'+cl+(hr+2)+'/'+cl+(hr+1)+')'});return rt;});
    if(n7)anchor(r,C7_ROWS,combo7(sn,hr,HC+1,n7,names,c7.map(function(p){return p.label;}),[c7.map(function(p){return p.a2;}),c7.map(function(p){return p.b2;})],rates));
    r+=C7_ROWS;S.ht(r,6);r++;})();
  // 簽核欄
  blk(22+3*60+10);
  S.ht(r,22);S.cell(r,3,'敬會',ST.sigc);S.cell(r,4,'',ST.sigc);S.merge(r,3,r,4);S.cell(r,5,'敬陳',ST.sigc);S.cell(r,6,'',ST.sigc);S.merge(r,5,r,6);r++;
  [['護理長','病房主任','秘書'],['護理督導長','內科主任','副院長'],['護理主任','品質中心','院長']].forEach(function(row){
    S.ht(r,60);row.forEach(function(t,i){var c=1+i*2;S.cell(r,c,t,ST.sigt);S.cell(r,c+1,'',ST.sigt);S.merge(r,c,r,c+1);});r++;});
  S.last=r;
  return S;}

/* —— 組成 xlsx —— */
function drawingXml(charts){
  var a=charts.map(function(c,i){return '<xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>0</xdr:col><xdr:colOff>'+(c.inset*9525)+'</xdr:colOff><xdr:row>'+c.row0+'</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>6</xdr:col><xdr:colOff>'+((COLPX[6]-c.inset)*9525)+'</xdr:colOff><xdr:row>'+c.row1+'</xdr:row><xdr:rowOff>'+(c.rowOff||0)+'</xdr:rowOff></xdr:to>'
    +'<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="'+(i+2)+'" name="圖表 '+(i+1)+'"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId'+(i+1)+'"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>';}).join('');
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'+a+'</xdr:wsDr>';}
var REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
function relXml(items){return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+items.map(function(x){return '<Relationship Id="'+x[0]+'" Type="'+REL+'/'+x[1]+'" Target="'+x[2]+'"/>';}).join('')+'</Relationships>';}

function satBuildXlsx(models,JSZipLib){
  var Z=JSZipLib||G.JSZip,zip=new Z(),sheets=models.map(buildSheet),ct='',nChart=0;
  var wbSheets='',wbRels=[],names='';
  sheets.forEach(function(S,i){
    var n=i+1,charts=S.charts;
    zip.file('xl/worksheets/sheet'+n+'.xml',S.xml(S.last,S.last));
    zip.file('xl/worksheets/_rels/sheet'+n+'.xml.rels',relXml([['rId1','drawing','../drawings/drawing'+n+'.xml']]));
    zip.file('xl/drawings/drawing'+n+'.xml',drawingXml(charts));
    var dr=[];charts.forEach(function(c,j){nChart++;zip.file('xl/charts/chart'+nChart+'.xml',c.xml);dr.push(['rId'+(j+1),'chart','../charts/chart'+nChart+'.xml']);ct+='<Override PartName="/xl/charts/chart'+nChart+'.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>';});
    zip.file('xl/drawings/_rels/drawing'+n+'.xml.rels',relXml(dr));
    ct+='<Override PartName="/xl/worksheets/sheet'+n+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/drawings/drawing'+n+'.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>';
    wbSheets+='<sheet name="'+esc(S.name)+'" sheetId="'+n+'" r:id="rId'+n+'"/>';wbRels.push(['rId'+n,'worksheet','worksheets/sheet'+n+'.xml']);
    names+='<definedName name="_xlnm.Print_Area" localSheetId="'+i+'">'+esc(qs(S.name))+'!$A$1:$G$'+(S.last-1)+'</definedName>';});
  wbRels.push(['rId'+(sheets.length+1),'styles','styles.xml']);
  zip.file('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+ct+'</Types>');
  zip.file('_rels/.rels',relXml([['rId1','officeDocument','xl/workbook.xml']]));
  zip.file('xl/workbook.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="'+REL+'"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="12000"/></bookViews><sheets>'+wbSheets+'</sheets><definedNames>'+names+'</definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>');
  zip.file('xl/_rels/workbook.xml.rels',relXml(wbRels));
  zip.file('xl/styles.xml',stylesXml());
  return zip.generateAsync({type:'uint8array',compression:'DEFLATE'});
}
G.satBuildXlsx=satBuildXlsx;G.SAT_XLSX_CFG={PAGE_H:PAGE_H};
})(typeof window!=='undefined'?window:globalThis);
