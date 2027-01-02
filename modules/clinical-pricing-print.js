/* modules/clinical-pricing-print.js — 計價單列印版面（照院方紙本：A4 直式、3 欄 × 68 列對齊的格線表）
   純函式、不依賴系統其他部分，測試頁（dev/pricing/print-test.html）與正式程式共用。
   ‧ PR_PRINT_DEF：所有位置、尺寸、字級（單位 mm／pt）。測試頁可即時調整，確定後把數值貼回這裡即可。
   ‧ prSheetRender(o)：產生一張的 HTML。 o={form,bed,d1,d2,t1:{項目id:'✓'|數量},t2:{…},P:參數}
   ‧ prPrintCss(P)：對應的 CSS。 ‧ prSheetFit(root)：太長的字自動橫向壓縮到放得進格子。 */
var PR_PRINT_DEF={
  fontBody:'"DFKai-SB","標楷體","BiauKai","Kaiti TC","Noto Serif TC",serif',
  fontTitle:'"DFKai-SB","標楷體","BiauKai","Kaiti TC","Noto Serif TC",serif',
  tblLeft:16.4, tblTop:23.3, rowH:3.867, colW:62.33, qtyW:5.95, codeW:11.7,
  lineW:0.28, outerW:0.5,
  hospSz:15.5, hospX:107, hospY:10.4, hospSpacing:1.2,
  titleSz:20, titleX:107, titleY:18.2,
  lblSz:11, lblX:172.5, lblY:8.7,
  stkX:171.7, stkY:12.1, stkW:31, stkH:10.4, stkSz:7.8,
  leadSz:9, ykX:11, ykY:28, bedX:29, bedY:12, bedSz:24, dtX:29, dtY:19.5, dtSz:12,
  thSz:8, qtySz:10, codeSz:7, nameSz:9, groupSz:9.2, groupW:76, dateSz:6.2,
  footSz:8, footLX:17.3, footLY:290.2, footRX:133.5,
  dateMode:'under', // under＝日期印在床號下方（框外）　hdr＝印在第一欄表頭兩個數量格　lead＝印在第一欄上方空白方塊
  leadText:true,    // 第一欄上方方塊是否印原本的約束文字
  fit:true,
  /* ── 套印／校正（各台電腦＋印表機自己存在本機 local_pr_cal，不上雲） ── */
  mode:'over',      // over＝套印（只印床號、日期、數量記號，印在院方預印單上）　full＝整張重印（含表格線與文字）
  duplex:true,      // 雙面列印：只有背面有內容時，正面補一張空白，避免正反面錯位
  offX:0, offY:0,   // 整體位置偏移（mm，正＝往右／往下）
  scX:100, scY:100, // 整體縮放（%）
  sepBack:false, bOffX:0, bOffY:0,   // 背面再額外偏移（雙面印表機正反面常差一點點）
  ink:'black',      // black／blue／red
  markPct:100,      // 數量記號大小（%）
  grid:false        // 校正測試頁：把表格線用紅色印出來，疊在預印單上看有沒有對齊
};
var PR_INK={black:'#111827',blue:'#1d4ed8',red:'#dc2626'};
function prPrintCss(P){
  var L=P.lineW+'mm solid #000',ink=PR_INK[P.ink]||PR_INK.black;
  return '.prs-in{position:absolute;left:0;top:0;width:210mm;height:297mm;transform-origin:0 0}'
   +'.prs.over{color:'+ink+';background:transparent}'
   +'.prs.over .pv,.prs.over th,.prs.over td.c,.prs.over td.n,.prs.over .gt,.prs.over td.lead *,.prs.over td.stp{visibility:hidden}'
   +'.prs.over td,.prs.over th,.prs.over table{border-color:transparent!important}'
   +'.prs.over .prs-stk{border-color:transparent}'
   +'.prs.over.grid td,.prs.over.grid th,.prs.over.grid table{border-color:#e11d48!important}.prs.over.grid .prs-stk{border-color:#e11d48}'
   +'.prs-cx{position:absolute;width:6mm;height:6mm;transform:translate(-50%,-50%);color:#e11d48}.prs-cx:before,.prs-cx:after{content:"";position:absolute;background:#e11d48}.prs-cx:before{left:0;right:0;top:50%;height:.25mm}.prs-cx:after{top:0;bottom:0;left:50%;width:.25mm}'
   +'.prs-bn{position:absolute;left:0;right:0;top:45%;text-align:center;color:#94a3b8;font:14px sans-serif}'
   +'.prs-scan{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none}'
   +'@media print{.prs-bn,.prs-scan{display:none!important}}'
   +'.prs-ghost{position:absolute;left:0;top:0;width:210mm;height:297mm;visibility:hidden;opacity:.38;pointer-events:none}'
   +'.prs.over .prs-ghost *{visibility:inherit!important}'
   +'.prs.over .prs-ghost td,.prs.over .prs-ghost th,.prs.over .prs-ghost table{border-color:#000!important}.prs.over .prs-ghost .prs-stk{border-color:#000}'
   +'@media screen{.showform .prs-ghost{visibility:visible}}'
   + '.prs{position:relative;width:210mm;height:297mm;background:#fff;color:#000;overflow:hidden;font-family:'+P.fontBody+';box-sizing:border-box;page-break-after:always;break-after:page}'
   +'.prs .a{position:absolute;white-space:nowrap;transform:translate(-50%,-50%)}'
   +'.prs-hosp{font-family:'+P.fontTitle+';font-size:'+P.hospSz+'pt;letter-spacing:'+P.hospSpacing+'mm;left:'+P.hospX+'mm;top:'+P.hospY+'mm;font-weight:700}'
   +'.prs-title{font-family:'+P.fontTitle+';font-size:'+P.titleSz+'pt;left:'+P.titleX+'mm;top:'+P.titleY+'mm;font-weight:700}'
   +'.prs-lbl{font-family:'+P.fontTitle+';font-size:'+P.lblSz+'pt;left:'+P.lblX+'mm;top:'+P.lblY+'mm}'
   +'.prs-stk{position:absolute;left:'+P.stkX+'mm;top:'+P.stkY+'mm;width:'+P.stkW+'mm;height:'+P.stkH+'mm;border:0.45mm solid #000;border-radius:2.2mm;box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-family:'+P.fontTitle+';font-size:'+P.stkSz+'pt;text-align:center}'
   +'.prs-bed{font-family:'+P.fontTitle+';font-size:'+P.bedSz+'pt;left:'+P.bedX+'mm;top:'+P.bedY+'mm;font-weight:700}'
   +'.prs-dt{font-family:'+P.fontBody+';font-size:'+P.dtSz+'pt;left:'+P.dtX+'mm;top:'+P.dtY+'mm;font-weight:700}'
   +'.prs-col{position:absolute;top:'+P.tblTop+'mm;width:'+P.colW+'mm}'
   +'.prs table{border-collapse:collapse;table-layout:fixed;width:'+P.colW+'mm;font-family:'+P.fontBody+'}'
   +'.prs td,.prs th{border:'+L+';padding:0 .35mm;height:'+P.rowH+'mm;line-height:1;overflow:hidden;white-space:nowrap;box-sizing:border-box;font-weight:400}'
   +'.prs tr{height:'+P.rowH+'mm}'
   +'.prs col.q{width:'+P.qtyW+'mm}.prs col.c{width:'+P.codeW+'mm}'
   +'.prs th{font-size:'+P.thSz+'pt;text-align:center;letter-spacing:.3mm}'
   +'.prs td.q{text-align:center;font-size:'+(P.qtySz*(P.markPct||100)/100)+'pt;font-weight:700;padding:0}'
   +'.prs td.q .ckn b{font-size:.78em;font-weight:700;margin-left:-.06em}.prs td.q .ckn b.n2{font-size:.6em;margin-left:-.08em}'
   +'.prs td.q .ckn.mix i{font-style:normal;font-size:.72em;font-weight:700;margin-left:.04em}'   // ✓＋數量並存：後面接縮小的正字／數字，太寬時由 prSheetFit 橫向壓縮   // ✓＋數字：數字縮小接在 ✓ 後面，兩位數再縮小，才放得進一格
   +'.prs td.c{font-size:'+P.codeSz+'pt;text-align:left!important}'
   +'.prs td.n{font-size:'+P.nameSz+'pt;text-align:left!important}.prs td.n .fit,.prs td.c .fit{text-align:left;margin-left:0}'
   +'.prs td.stp{text-align:center;font-size:'+(P.nameSz)+'pt}'
   +'.prs tr.gr td{padding:0}'
   +'.prs .gt{width:'+P.groupW+'%;margin:0 auto;text-align:justify;text-align-last:justify;font-size:'+P.groupSz+'pt;white-space:nowrap;letter-spacing:0}'
   +'.prs th.dt{font-size:'+P.dateSz+'pt;padding:0;text-align:left;font-weight:700}'
   +'.prs td.lead{position:relative;padding:0;font-family:'+P.fontTitle+';font-size:'+P.leadSz+'pt;font-weight:700}'
   +'.prs .ld1{position:absolute;left:1.5mm;top:'+(P.rowH*0.55)+'mm;white-space:nowrap}'
   +'.prs .ld2{position:absolute;left:'+(P.colW*0.46)+'mm;top:'+(P.rowH*0.2)+'mm;line-height:1.5;white-space:nowrap}'
   +'.prs .bx{display:inline-block;width:3.4mm;height:3.4mm;border:0.3mm solid #000;vertical-align:-0.6mm;margin:0 .6mm}'
   +'.prs .ul{display:inline-block;width:'+(P.colW*0.34)+'mm;border-bottom:0.3mm solid #000;height:0;vertical-align:baseline}'
   +'.prs-yk{font-weight:700;font-family:'+P.fontTitle+';font-size:'+P.leadSz+'pt;left:'+P.ykX+'mm;top:'+P.ykY+'mm}'
   +'.prs .fit{display:inline-block;transform-origin:left center}'
   +'.prs-fl{position:absolute;left:'+P.footLX+'mm;top:'+P.footLY+'mm;font-size:'+P.footSz+'pt;transform:translateY(-50%);white-space:nowrap}'
   +'.prs-fr{position:absolute;left:'+P.footRX+'mm;top:'+P.footLY+'mm;font-size:'+P.footSz+'pt;transform:translateY(-50%);white-space:nowrap}'
   +'.prs-dl{position:absolute;font-size:'+(P.dateSz+2)+'pt;font-weight:700;transform:translateY(-50%);white-space:nowrap}';
}
// 把一欄展開成「列」清單：{t:'lead',n}｜{t:'hdr'}｜{t:'grp',name}｜{t:'item',it}｜{t:'blank'}
function prColRows(c){
  var r=[];
  if(c.lead)r.push({t:'lead',n:c.lead});
  r.push({t:'hdr'});
  c.groups.forEach(function(g){
    if(g.blank){for(var i=0;i<g.blank;i++)r.push({t:'blank'});return;}
    if(!g.nohead)r.push({t:'grp',name:g.name});
    g.items.forEach(function(it){r.push({t:'item',it:it});});
  });
  return r;
}
function prRowCount(rows){return rows.reduce(function(n,x){return n+(x.t==='lead'?x.n:1);},0);}
function prCellHtml(v){   // 格子內容：「✓2」（打勾＋數字）→ ✓ 加一個縮小的數字；「✓2+丅」（✓＋數量並存）→ ✓2 後面再接縮小的正字／數字；其他照原樣
  v=String(v==null?'':v);
  var mx=/^✓(\d*)\+(.+)$/.exec(v);
  if(mx)return '<span class="ckn mix fit">✓'+(mx[1]?'<b'+(mx[1].length>1?' class="n2"':'')+'>'+mx[1]+'</b>':'')+'<i>'+prE2(mx[2])+'</i></span>';
  var m=/^✓(\d+)$/.exec(v);
  return m?'<span class="ckn">✓<b'+(m[1].length>1?' class="n2"':'')+'>'+m[1]+'</b></span>':prE2(v);
}
function prE2(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
function prSheetBlank(msg){return '<div class="prs"><div class="prs-bn">'+prE2(msg||'此面空白（雙面列印用，不印任何內容）')+'</div></div>';}
function prSheetRender(o){
  var P=o.P,over=P.mode!=='full',back=o.side==='b',ox=(+P.offX||0)+((back&&P.sepBack)?(+P.bOffX||0):0),oy=(+P.offY||0)+((back&&P.sepBack)?(+P.bOffY||0):0);
  var tf='translate('+ox+'mm,'+oy+'mm) scale('+((+P.scX||100)/100)+','+((+P.scY||100)/100)+')';
  var h='<div class="prs'+(over?' over':'')+(over&&P.grid?' grid':'')+'" data-side="'+(o.side||'f')+'">'
   +(over&&!P.grid?'<div class="prs-ghost"><div class="prs-in">'+prSheetInner(Object.assign({},o,{bed:'',d1:'',d2:'',t1:{},t2:{},P:Object.assign({},P,{mode:'full',grid:false})}))+'</div></div>':'')
   +'<div class="prs-in" style="transform:'+tf+'">'+prSheetInner(o)+'</div></div>';
  return h;
}
function prSheetInner(o){
  var P=o.P,f=o.form,cols=f.cols.map(prColRows),N=Math.max.apply(null,cols.map(prRowCount)),over=P.mode!=='full';
  var h='<div class="a prs-hosp pv">衛生福利部臺南醫院</div><div class="a prs-title pv">內科病房治療費用及衛材使用紀錄單</div>'
   +'<div class="a prs-lbl pv">床號：</div><div class="prs-stk pv">病患名條貼紙黏貼處</div>'
   +'<div class="a prs-yk pv">約束→</div>'+'<div class="a prs-bed">'+prE2(o.bed)+'</div>'
   +(P.dateMode==='under'?'<div class="a prs-dt">'+prE2(o.d1||'')+(o.d2?'　'+prE2(o.d2):'')+'</div>':'');
  if(over&&P.grid){var tw=3*P.colW,th=N*P.rowH;[[0,0],[tw,0],[0,th],[tw,th]].forEach(function(c){h+='<div class="prs-cx" style="left:'+(P.tblLeft+c[0])+'mm;top:'+(P.tblTop+c[1])+'mm"></div>';});}
  cols.forEach(function(rows,ci){
    var n=prRowCount(rows);for(;n<N;n++)rows.push({t:'blank'});
    h+='<div class="prs-col" style="left:'+(P.tblLeft+ci*P.colW)+'mm"><table style="border:'+P.outerW+'mm solid #000"><colgroup><col class="q"><col class="q"><col class="c"><col></colgroup>';
    rows.forEach(function(r){
      if(r.t==='lead'){h+='<tr style="height:'+(r.n*P.rowH)+'mm"><td colspan="4" class="lead">'+((P.leadText&&ci===0)?'<div class="ld1">※約束：<span class="bx"></span>是</div><div class="ld2">解約：<br>日期：<span class="ul"></span></div>':'')+'</td></tr>';}
      else if(r.t==='hdr'){
        if(ci===0&&P.dateMode==='hdr')h+='<tr class="hd"><th class="dt"><span class="fit">'+prE2(o.d1||'')+'</span></th><th class="dt"><span class="fit">'+prE2(o.d2||'')+'</span></th>';
        else h+='<tr class="hd"><th colspan="2">數量</th>';
        h+='<th>代　碼</th><th>項　　　　目</th></tr>';
      }
      else if(r.t==='grp')h+='<tr class="gr"><td colspan="4"><div class="gt">'+prE2(r.name)+'</div></td></tr>';
      else if(r.t==='blank')h+='<tr><td class="q"></td><td class="q"></td><td class="c"></td><td class="n"></td></tr>';
      else{
        var it=r.it;
        h+='<tr>'+(it.stop?'<td class="q stp" colspan="2">停用</td>':'<td class="q">'+prCellHtml((o.t1||{})[it.id])+'</td><td class="q">'+prCellHtml((o.t2||{})[it.id])+'</td>')
          +'<td class="c"><span class="fit">'+prE2(it.code)+'</span></td><td class="n"><span class="fit">'+prE2(it.name)+'</span></td></tr>';
      }
    });
    h+='</table></div>';
  });
  h+='<div class="prs-fl pv">'+prE2(f.version||'')+'</div><div class="prs-fr pv">日期序號：</div>';
  return h;
}
// 太長的字：橫向壓縮到放得進格子（像原版的窄體字）
function prSheetFit(root,P){
  if(P&&P.fit===false)return;
  [].forEach.call(root.querySelectorAll('.fit'),function(sp){
    sp.style.transform='';sp.style.marginLeft='';sp.style.transformOrigin='left center';
    var td=sp.parentNode;if(!td||!td.clientWidth)return;
    var cs=getComputedStyle(td),avail=td.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight),nat=sp.offsetWidth,ctr=(td.tagName==='TH'||td.classList.contains('q'));
    if(avail<=0||!nat)return;
    var k=nat>avail?avail/nat:1;if(k<1)sp.style.transform='scaleX('+k+')';
    if(ctr)sp.style.marginLeft=Math.max(0,(avail-nat*k)/2)+'px';
  });
}
