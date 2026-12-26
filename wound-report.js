/* modules/wound-report.js — 報表：壓瘡統計表
   （由單檔版 index.html 原樣拆出，內容未更動；載入順序見 index.html） */
/* ══════════════════════════════════════════
   壓瘡統計表
══════════════════════════════════════════ */
function renderWoundReport(){
  var list=patients.filter(function(p){return p.wound;});
  var h='<div style="background:#fff;border:1px solid var(--border);border-radius:var(--radius);padding:16px 20px;margin-bottom:16px;box-shadow:var(--shadow);">';
  h+='<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">';
  h+='<div><div style="font-size:18px;font-weight:800;color:#0e7490;">🩹 壓瘡統計表</div>';
  h+='<div style="font-size:13px;color:var(--text-muted);margin-top:2px;">共 '+list.length+' 位病人 ／ 輸出為橫向 Word 檔</div></div>';
  h+='<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;">';
  h+='<label style="display:flex;align-items:center;gap:6px;font-size:13px;font-weight:600;color:'+(getReportCheck().wound?'#16a34a':'#64748b')+';cursor:pointer;user-select:none;white-space:nowrap;">'
    +'<input type="checkbox" id="reportCheck_wound" '+(getReportCheck().wound?'checked':'')+' onchange="setReportCheck(\'wound\',this.checked)" style="width:16px;height:16px;">已下載，可清除</label>';
  h+='<button class="btn btn-primary" onclick="exportWoundDocx()">📄 匯出 Word</button>';
  h+='<button class="btn" onclick="exportWoundPrint()">🖨️ 列印／另存PDF</button>';
  h+='</div>';
  h+='</div></div>';

  h+='<div class="table-wrap" style="overflow-x:auto;font-size:11px;">';
  h+='<table style="min-width:1200px;border-collapse:collapse;">';
  h+='<thead><tr style="background:#0e7490;color:#fff;">';
  h+='<th>病人資料</th><th>住院主診斷</th><th>主要照顧者</th><th>住院日期/轉入日期</th>';
  h+='<th>案別<br>舊案</th><th>案別<br>新個案</th><th>新案來源<br>院外</th><th>新案來源<br>單位內</th><th>新個案發生日期</th>';
  h+='<th>呼吸器</th><th>營養不良</th><th>活動減少</th><th>知覺改變</th><th>潮濕浸潤</th><th>慢性病</th><th>醫療器材</th>';
  h+='<th>部位/等級/大小/改善狀況（其他欄：備註）</th>';
  h+='</tr></thead><tbody>';

  if(!list.length) h+='<tr><td colspan="17" style="text-align:center;padding:20px;color:var(--text-muted);">目前無壓瘡病人</td></tr>';
  list.forEach(function(p,ri){
    var d=p.details&&p.details.wound||{};
    var age=calcAge(p.birth);
    var pid=String(p.pid||'');
    var pidMasked=pid.length<=4?pid:pid.slice(0,pid.length-4)+'****';
    var v=function(f){return f?'✓':'';};
    var blocks=d.woundBlocks&&d.woundBlocks.length?d.woundBlocks:[d];
    var basicHtml='<td style="padding:6px;border:1px solid #cbd5e1;min-width:100px;">'+esc(p.name)+'<br>'+esc(p.bed)+'<br>'+esc(pidMasked)+'<br>'+esc((p.gender||'')+'/'+(age?age+'歲':''))+'</td>'
      +'<td style="padding:6px;border:1px solid #cbd5e1;">'+esc(p.dx||'')+'</td>'
      +'<td style="padding:6px;border:1px solid #cbd5e1;">'+esc(p.nurse||'')+'</td>';
    blocks.forEach(function(b,bi){
      var risks=b.riskFactors||[];
      var note=b.note||'';
      var bg=ri%2===0?'#fff':'#f0f9ff';
      var hasEnd=!!(b.endDate&&b.endDate.trim());
      // 有結案日期 → 顯示結束日期（不論病人是否已出院）；否則沿用出院日期
      var admitHtml='<td style="padding:6px;border:1px solid #cbd5e1;">'+esc(p.admit||'')
        +(hasEnd?'<br>'+esc(b.endDate)+'結案':(p.discharge?'<br>出院:'+esc(p.discharge):''))+'</td>';
      h+='<tr style="background:'+bg+';vertical-align:top;">';
      h+=basicHtml+admitHtml;
      h+='<td style="text-align:center;border:1px solid #cbd5e1;">'+v(b.caseType==='舊案（續上個月）')+'</td>';
      h+='<td style="text-align:center;border:1px solid #cbd5e1;">'+v(b.caseType==='本月新個案')+'</td>';
      h+='<td style="text-align:center;border:1px solid #cbd5e1;">'+v(b.newSource==='院外帶入')+'</td>';
      h+='<td style="text-align:center;border:1px solid #cbd5e1;">'+v(b.newSource==='單位內發生')+'</td>';
      h+='<td style="text-align:center;border:1px solid #cbd5e1;">'+esc(b.newDate||'')+'</td>';
      h+='<td style="text-align:center;border:1px solid #cbd5e1;">'+v(b.vent==='是')+'</td>';
      h+='<td style="text-align:center;border:1px solid #cbd5e1;">'+v(risks.includes('營養不良'))+'</td>';
      h+='<td style="text-align:center;border:1px solid #cbd5e1;">'+v(risks.includes('活動減少'))+'</td>';
      h+='<td style="text-align:center;border:1px solid #cbd5e1;">'+v(risks.includes('知覺改變'))+'</td>';
      h+='<td style="text-align:center;border:1px solid #cbd5e1;">'+v(risks.includes('潮濕浸潤'))+'</td>';
      h+='<td style="text-align:center;border:1px solid #cbd5e1;">'+v(risks.includes('慢性病'))+'</td>';
      h+='<td style="text-align:center;border:1px solid #cbd5e1;">'+v(risks.includes('醫療器材'))+'</td>';
      var noteDisp=note+(b.endDate?'\n'+b.endDate+'結案':'');
      h+='<td style="padding:6px;border:1px solid #cbd5e1;min-width:200px;white-space:pre-wrap;text-align:left;">'+esc(noteDisp)+'</td>';
      h+='</tr>';
    });
  });
  h+='</tbody></table></div>';
  document.getElementById('stats-content').innerHTML=h;
}

function exportWoundDocx(){
  function loadDocxAndExport(){
    var docx=window.docx;
    var FONT_KAI='標楷體';
    var thin={style:'single',size:4,color:'000000'};
    var CB={top:thin,bottom:thin,left:thin,right:thin};
    var W={basic:964,dx:380,nurse:500,admit:1100,case:397,src:425,newDate:500,vent:283,risk:310,loc:459,other:459};

    function cvCell(text,rowSpan,colSpan,width){
      rowSpan=rowSpan||1;colSpan=colSpan||1;
      return new docx.TableCell({
        width:width?{size:width,type:docx.WidthType.DXA}:undefined,
        children:String(text||'').split('').map(function(c){return new docx.Paragraph({children:[new docx.TextRun({text:c,font:FONT_KAI,size:18})],alignment:docx.AlignmentType.CENTER,spacing:{before:0,after:0,line:220}});}),
        verticalAlign:docx.VerticalAlign.CENTER,borders:CB,rowSpan:rowSpan,columnSpan:colSpan,
      });
    }
    function chCell(text,rowSpan,colSpan,bold,size){
      rowSpan=rowSpan||1;colSpan=colSpan||1;bold=bold||false;size=size||18;
      return new docx.TableCell({
        children:[new docx.Paragraph({children:[new docx.TextRun({text:String(text||''),font:FONT_KAI,size:size,bold:bold})],alignment:docx.AlignmentType.CENTER})],
        verticalAlign:docx.VerticalAlign.CENTER,borders:CB,rowSpan:rowSpan,columnSpan:colSpan,
      });
    }
    function vCell(text,width){
      return new docx.TableCell({
        width:width?{size:width,type:docx.WidthType.DXA}:undefined,
        children:[new docx.Paragraph({children:[new docx.TextRun({text:String(text||''),font:FONT_KAI,size:18})],alignment:docx.AlignmentType.CENTER,spacing:{before:0,after:0}})],
        verticalAlign:docx.VerticalAlign.CENTER,borders:CB,
      });
    }
    function maskPid(pid){var s=String(pid||'').replace(/^0+/,'');return s.length<=4?'****':s.slice(0,s.length-4)+'****';}
    function toRoc(d){if(!d)return '';var m=d.match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);return m?(parseInt(m[1])-1911)+'/'+m[2].padStart(2,'0')+'/'+m[3].padStart(2,'0'):d;}
    function toRocMD(d){if(!d)return '';var m=d.match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);return m?m[2].padStart(2,'0')+'/'+m[3].padStart(2,'0'):d;}
    function mapCaregiver(nurse){
      if(!nurse)return '合約/非';
      if(nurse.includes('第一'))return '看護/合';
      if(nurse.includes('外傭'))return '外傭';
      if(nurse.includes('家屬'))return '家屬';
      return '合約/非';
    }

    var ym=ls(KEY_MONTH)||'';
    var ySplit=ym.split('-');
    var year=ym?String(parseInt(ySplit[0])-1911):'';
    var month=ySplit[1]||'';

    function makeTableHeader(){
      var h1=new docx.TableRow({tableHeader:true,children:[
        new docx.TableCell({width:{size:W.basic,type:docx.WidthType.DXA},
          children:[
            new docx.Paragraph({children:[new docx.TextRun({text:'項目',font:FONT_KAI,size:18,bold:true})],alignment:docx.AlignmentType.RIGHT}),
            new docx.Paragraph({children:[new docx.TextRun({text:''})]}),
            new docx.Paragraph({children:[new docx.TextRun({text:'姓名',font:FONT_KAI,size:18})],alignment:docx.AlignmentType.LEFT}),
            new docx.Paragraph({children:[new docx.TextRun({text:'床號',font:FONT_KAI,size:18})],alignment:docx.AlignmentType.LEFT}),
            new docx.Paragraph({children:[new docx.TextRun({text:'病歷號',font:FONT_KAI,size:18})],alignment:docx.AlignmentType.LEFT}),
            new docx.Paragraph({children:[new docx.TextRun({text:'性別',font:FONT_KAI,size:18})],alignment:docx.AlignmentType.LEFT}),
            new docx.Paragraph({children:[new docx.TextRun({text:'年齡',font:FONT_KAI,size:18})],alignment:docx.AlignmentType.LEFT}),
          ],verticalAlign:docx.VerticalAlign.CENTER,borders:CB,rowSpan:2}),
        cvCell('住院主診斷',2,1,W.dx),
        new docx.TableCell({width:{size:W.nurse,type:docx.WidthType.DXA},children:[new docx.Paragraph({children:[new docx.TextRun({text:'主要照顧者',font:FONT_KAI,size:18})],alignment:docx.AlignmentType.CENTER})],verticalAlign:docx.VerticalAlign.CENTER,borders:CB,rowSpan:2}),
        new docx.TableCell({width:{size:W.admit,type:docx.WidthType.DXA},children:[new docx.Paragraph({children:[new docx.TextRun({text:'住院日期/轉入日期',font:FONT_KAI,size:18})],alignment:docx.AlignmentType.CENTER})],verticalAlign:docx.VerticalAlign.CENTER,borders:CB,rowSpan:2}),
        chCell('案別',1,2,true,18),chCell('新案來源',1,2,true,18),
        new docx.TableCell({width:{size:W.newDate,type:docx.WidthType.DXA},children:['新個案','發生日期'].map(function(l){return new docx.Paragraph({children:[new docx.TextRun({text:l,font:FONT_KAI,size:18,bold:true})],alignment:docx.AlignmentType.CENTER});}),verticalAlign:docx.VerticalAlign.CENTER,borders:CB,rowSpan:2}),
        cvCell('呼吸器使用',2,1,W.vent),
        chCell('危險因子',1,6,true,18),
        chCell('部位 / 等 級 / 大 小（cm²）/改善狀況',1,17,true,18),
      ]});
      var h2=new docx.TableRow({tableHeader:true,children:[
        cvCell('舊案(續上月)',1,1,W.case),cvCell('本月新個案',1,1,W.case),
        cvCell('院外帶入',1,1,W.src),cvCell('單位內發生',1,1,W.src),
        cvCell('營養不良',1,1,W.risk),cvCell('活動力減少',1,1,W.risk),
        cvCell('知覺認知改變',1,1,W.risk),cvCell('潮濕浸潤',1,1,W.risk),
        cvCell('慢性病',1,1,W.risk),cvCell('醫療器材',1,1,W.risk),
        cvCell('A頭臉',1,1,W.loc),cvCell('B右手肘',1,1,W.loc),
        cvCell('C左手肘',1,1,W.loc),cvCell('D右上背',1,1,W.loc),
        cvCell('E左上背',1,1,W.loc),cvCell('F右下背',1,1,W.loc),
        cvCell('G左下背',1,1,W.loc),cvCell('H尾骶',1,1,W.loc),
        cvCell('I右髖',1,1,W.loc),cvCell('J左髖',1,1,W.loc),
        cvCell('K臀部',1,1,W.loc),cvCell('L右足踝',1,1,W.loc),
        cvCell('M左足踝',1,1,W.loc),cvCell('N右足跟',1,1,W.loc),
        cvCell('O左足跟',1,1,W.loc),cvCell('P黏膜',1,1,W.loc),
        cvCell('其他',1,1,W.other),
      ]});
      return [h1,h2];
    }

    function makeDataRow(p,b){
      var risks=b.riskFactors||[];
      var age=calcAge(p.birth);
      var vf=function(f){return f?'V':'';};
      var hasEnd=!!(b.endDate&&b.endDate.trim());
      var note=b.note||'';
      var noteDisp=note+(hasEnd?'\n'+b.endDate+'結案':''); // 比照畫面版，結案加註記
      return new docx.TableRow({
        height:{value:1200,rule:docx.HeightRule.ATLEAST},
        children:[
          new docx.TableCell({width:{size:W.basic,type:docx.WidthType.DXA},
            children:[p.name||'',p.bed||'',maskPid(p.pid),(p.gender||'')+'/'+(age?age+'歲':'')].map(function(t){return new docx.Paragraph({children:[new docx.TextRun({text:t,font:FONT_KAI,size:18})],alignment:docx.AlignmentType.LEFT,spacing:{before:0,after:0}});}),
            verticalAlign:docx.VerticalAlign.CENTER,borders:CB}),
          new docx.TableCell({width:{size:W.dx,type:docx.WidthType.DXA},
            children:(getFormalDx(p.dx||'')).split('').map(function(c){return new docx.Paragraph({children:[new docx.TextRun({text:c,font:FONT_KAI,size:18})],alignment:docx.AlignmentType.CENTER,spacing:{before:0,after:0,line:220}});}),
            verticalAlign:docx.VerticalAlign.CENTER,borders:CB}),
          new docx.TableCell({width:{size:W.nurse,type:docx.WidthType.DXA},
            children:mapCaregiver(p.nurse).split('').map(function(c){return new docx.Paragraph({children:[new docx.TextRun({text:c,font:FONT_KAI,size:18})],alignment:docx.AlignmentType.CENTER,spacing:{before:0,after:0,line:220}});}),
            verticalAlign:docx.VerticalAlign.CENTER,borders:CB}),
          new docx.TableCell({width:{size:W.admit,type:docx.WidthType.DXA},
            children:[toRoc(p.admit)+' 入A1W'].concat(hasEnd?[toRocMD(b.endDate)+' 結案']:(p.discharge?[toRoc(p.discharge)+' 出院']:[])).map(function(t){return new docx.Paragraph({children:[new docx.TextRun({text:t,font:FONT_KAI,size:18})],alignment:docx.AlignmentType.LEFT,spacing:{before:0,after:0}});}),
            verticalAlign:docx.VerticalAlign.CENTER,borders:CB}),
          vCell(vf(b.caseType==='舊案（續上個月）'),W.case),vCell(vf(b.caseType==='本月新個案'),W.case),
          vCell(vf(b.newSource==='院外帶入'),W.src),vCell(vf(b.newSource==='單位內發生'),W.src),
          vCell(b.newDate?toRocMD(b.newDate):'',W.newDate),
          vCell(vf(b.vent==='是'),W.vent),
          vCell(vf(risks.includes('營養不良')),W.risk),vCell(vf(risks.includes('活動減少')),W.risk),
          vCell(vf(risks.includes('知覺改變')),W.risk),vCell(vf(risks.includes('潮濕浸潤')),W.risk),
          vCell(vf(risks.includes('慢性病')),W.risk),vCell(vf(risks.includes('醫療器材')),W.risk),
          new docx.TableCell({columnSpan:17,
            children:noteDisp.split('\n').map(function(t){return new docx.Paragraph({children:[new docx.TextRun({text:t,font:FONT_KAI,size:18})],alignment:docx.AlignmentType.LEFT,spacing:{before:0,after:0}});}),
            verticalAlign:docx.VerticalAlign.TOP,borders:CB}),
        ],
      });
    }
    function expandWoundRows(p){
      var d=(p.details&&p.details.wound)||{};
      var blocks=d.woundBlocks&&d.woundBlocks.length?d.woundBlocks:[d];
      return blocks.map(function(b){return makeDataRow(p,b);});
    }

    function makeFooter(){
      var lines=[
        '一、單位內新發生壓力性損傷總處數 ____ 處    單位總住院人日數：____ 日    單位呼吸器個案總住院人日數：____ 人日',
        '    壓力性損傷發生率（發生密度）：____ %',
        '二、單位內所有壓力性損傷總處數：____ 處    壓力性損傷盛行率：____ %',
        '【備註】',
        '1. 發生率（發生密度）計算法：該月住院病人新發生所有級數之壓力性損傷總處數/單位總住院人日數 x100%',
        '2. 盛行率計算法：該月住院病人所有級數之壓力性損傷總處數/單位總住院人日數 x100%',
        '3. 非 A-P 部位應列入其他一併統計',
        '4. 「醫療器材引起之壓力性損傷」應於部位說明。',
      ];
      return lines.map(function(t){return new docx.Paragraph({children:[new docx.TextRun({text:t,font:FONT_KAI,size:22})],spacing:{before:(t.startsWith('一')||t.startsWith('二'))?200:0,after:0}});}).concat([
        new docx.Paragraph({children:[new docx.TextRun({text:'填表人：                        護理長：                        護理督導長：                        護理主任：',font:FONT_KAI,size:22})],spacing:{before:600}}),
      ]);
    }

    var CHUNK=4;
    var woundPts=patients.filter(function(p){return p.wound;});
    var chunks=[];
    for(var i=0;i<woundPts.length;i+=CHUNK)chunks.push(woundPts.slice(i,i+CHUNK));
    if(!chunks.length)chunks.push([]);

    var colWidths=[W.basic,W.dx,W.nurse,W.admit,W.case,W.case,W.src,W.src,W.newDate,W.vent,W.risk,W.risk,W.risk,W.risk,W.risk,W.risk].concat(Array(16).fill(W.loc)).concat([W.other]);

    var sections=chunks.map(function(chunk,idx){
      var isLast=idx===chunks.length-1;
      var table=new docx.Table({
        width:{size:colWidths.reduce(function(a,b){return a+b;},0),type:docx.WidthType.DXA},
        columnWidths:colWidths,
        rows:makeTableHeader().concat(chunk.reduce(function(acc,p){return acc.concat(expandWoundRows(p));},[])),
      });
      return {
        properties:{page:{size:{width:12240,height:15840,orientation:docx.PageOrientation.LANDSCAPE},margin:{top:400,right:400,bottom:400,left:400}}},
        children:[
          new docx.Paragraph({children:[new docx.TextRun({text:'衛生福利部臺南醫院護理科',font:FONT_KAI,size:28})],alignment:docx.AlignmentType.CENTER}),
          new docx.Paragraph({children:[new docx.TextRun({text:year+' 年 '+month+' 月 A1 病房病人壓力性損傷每月分析統計表                   修訂日期：109 年 03 月',font:FONT_KAI,size:24})],alignment:docx.AlignmentType.RIGHT,spacing:{after:150}}),
          table,
        ].concat(isLast?makeFooter():[]),
      };
    });

    var doc=new docx.Document({sections:sections});
    docx.Packer.toBlob(doc).then(function(blob){
      var url=URL.createObjectURL(blob);
      var a=document.createElement('a');
      a.href=url;a.download='A1壓瘡統計表'+(ym?'_'+year+'年'+month+'月':'')+'.docx';
      document.body.appendChild(a);a.click();
      setTimeout(function(){URL.revokeObjectURL(url);document.body.removeChild(a);},1000);
    }).catch(function(e){alert('匯出失敗：'+e.message);});
  }

  if(window.docx&&window.docx.Document){
    loadDocxAndExport();
  } else {
    showAlert('⚠️ docx 套件未載入，請重新整理頁面後再試。');
  }
}
