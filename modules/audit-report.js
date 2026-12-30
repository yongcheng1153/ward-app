/* modules/audit-report.js — 報表：今辦明出查核表
   （由單檔版 index.html 原樣拆出，內容未更動；載入順序見 index.html） */
/* ══════════════════════════════════════════
   報表形成專區
══════════════════════════════════════════ */
/* ══════════════════════════════════════════
   今辦明出查核表（由 React 版移植；資料存 ward_audit_records，隨 Firebase 同步）
══════════════════════════════════════════ */
const KEY_AUDIT='ward_audit_records';
// 科別／醫師：直接使用「設定」裡的科別與醫師清單（getDeptBList / getDoctorsByDept）
function auditDeptList(extra){
  var list=getDeptBList().filter(function(d){return d!=='未分科';});
  if(extra&&list.indexOf(extra)===-1)list.push(extra); // 修改舊紀錄時，保留該筆原本的科別
  return list;
}
function auditDoctorList(dept,extra){
  var list=dept?getDoctorsByDept(dept).slice():[];
  if(extra&&list.indexOf(extra)===-1)list.push(extra);
  return list;
}
const AUDIT_ITEMS=[
  {label:'核對醫囑',key:'check_order',tag:'醫囑'},
  {label:'診斷書',key:'diagnosis_cert',tag:'診斷書'},
  {label:'病摘',key:'summary',tag:'病摘'},
  {label:'出院帶藥',key:'medicine_check',tag:'帶藥'},
  {label:'預約掛號',key:'appointment',tag:'掛號'},
  {label:'醫師查房',key:'dr_round',tag:'醫'},
  {label:'護理師送出',key:'ns_round',tag:'護理'},
  {label:'書記結帳',key:'clerk_work',tag:'書記'},
  {label:'出院通知',key:'result_notice',tag:'出院'}
];
const AUDIT_BADGE={
  v:'background:#DEF7EC;color:#03543F;border:1px solid #BCF0DA;font-weight:700;',
  x:'background:#FDE8E8;color:#9B1C1C;border:1px solid #FBD5D5;font-weight:700;',
  o:'background:#F3F4F6;color:#4B5563;border:1px solid #E5E7EB;'
};
var _auditView='list', _auditMonth='', _auditEditId=null, _auditForm=null;

function escAttr(s){return esc(String(s==null?'':s)).replace(/"/g,'&quot;');}
function getAuditRecords(){
  try{var s=ls(KEY_AUDIT);var a=s?JSON.parse(s):[];return Array.isArray(a)?a:[];}catch(e){return[];}
}
function saveAuditRecords(a){lsSet(KEY_AUDIT,JSON.stringify(a));}
function _auditToday(){
  var d=new Date();
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function _auditBlankForm(){
  var f={doctor_name:'',department:'',discharge_date:_auditToday(),leave_time:'10:30',institution:'',remarks:''};
  AUDIT_ITEMS.forEach(function(it){f[it.key]='v';});
  return f;
}
function auditFmtDate(d){
  if(!d)return '';
  if(String(d).indexOf('月')>=0)return d;
  var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(d);
  return m?m[2]+'月'+m[3]+'日':d;
}
function auditStats(records){
  return {
    total:records.length,
    byItem:AUDIT_ITEMS.map(function(it){
      var v=records.filter(function(r){return r[it.key]==='v';}).length;
      var x=records.filter(function(r){return r[it.key]==='x';}).length;
      var o=records.filter(function(r){return r[it.key]==='o';}).length;
      var rate=v+x>0?parseFloat((v/(v+x)*100).toFixed(1)):0;
      return {name:it.label,key:it.key,v:v,x:x,o:o,rate:rate};
    })
  };
}

function renderAuditReport(){
  if(!_auditMonth)_auditMonth=getReportMonth();
  var recs=getAuditRecords();
  var st=auditStats(recs);
  var h='<div style="max-width:760px;margin:0 auto;">';
  // 標題列
  h+='<div style="background:#fff;border:1px solid var(--border);border-radius:var(--radius);padding:14px 18px;margin-bottom:14px;box-shadow:var(--shadow);display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">';
  h+='<div><div style="font-size:18px;font-weight:800;color:#0e7490;">📋 今辦明出查核表</div>';
  h+='<input type="month" value="'+escAttr(_auditMonth)+'" onchange="_auditMonth=this.value;renderAuditReport()" style="margin-top:6px;padding:4px 8px;border:1px solid var(--border);border-radius:6px;font-size:12px;font-weight:700;color:#64748b;"></div>';
  h+='<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">';
  h+='<button class="btn" onclick="clearAuditRecords()" title="清空全部紀錄" style="color:#dc2626;">🗑 清空</button>';
  h+='<button class="btn btn-primary" onclick="exportAuditExcel()" style="background:#059669;border-color:#059669;">📊 匯出 Excel</button>';
  h+='</div></div>';
  // 切換
  h+='<div style="display:flex;background:#e2e8f0;padding:4px;border-radius:10px;margin-bottom:14px;">';
  ['list','stats'].forEach(function(v){
    var on=_auditView===v;
    h+='<button onclick="_auditView=\''+v+'\';renderAuditReport()" style="flex:1;padding:8px;border:none;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;'+(on?'background:#fff;color:#047857;box-shadow:0 1px 2px rgba(0,0,0,.1);':'background:transparent;color:#475569;')+'">'+(v==='list'?'清單':'統計')+'</button>';
  });
  h+='</div>';

  if(_auditView==='list'){
    if(!recs.length){
      h+='<div style="text-align:center;padding:60px 0;background:#fff;border:1px dashed #cbd5e1;border-radius:14px;color:#94a3b8;">尚無紀錄</div>';
    } else {
      recs.slice().sort(function(a,b){return new Date(b.discharge_date)-new Date(a.discharge_date);}).forEach(function(r){
        h+='<div onclick="openAuditForm('+Number(r.id)+')" style="background:#fff;border:1px solid #f1f5f9;border-radius:14px;padding:14px;margin-bottom:10px;box-shadow:var(--shadow);display:flex;justify-content:space-between;align-items:flex-start;gap:10px;cursor:pointer;">';
        h+='<div style="display:flex;gap:12px;align-items:flex-start;">';
        h+='<div style="width:40px;height:40px;border-radius:50%;background:#ecfdf5;color:#059669;font-weight:700;display:flex;align-items:center;justify-content:center;flex-shrink:0;">'+esc((r.doctor_name||'')[0]||'')+'</div>';
        h+='<div><div style="font-weight:700;color:#1e293b;">'+esc(r.doctor_name)+'</div>';
        h+='<div style="font-size:12px;color:#64748b;margin-bottom:8px;">'+esc(r.department)+' | '+esc(auditFmtDate(r.discharge_date))+'</div>';
        h+='<div style="display:flex;flex-wrap:wrap;gap:4px;">';
        AUDIT_ITEMS.forEach(function(it){
          var v=r[it.key]||'o';
          h+='<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:12px;'+(AUDIT_BADGE[v]||AUDIT_BADGE.o)+'">'+it.tag+':'+esc(v)+'</span>';
        });
        var late=(r.leave_time||'')>'11:00';
        h+='<span style="display:inline-block;padding:2px 8px;border-radius:8px;font-size:11px;'+(late?'background:#fef3c7;color:#b45309;border:1px solid #fde68a;':'background:#f8fafc;color:#64748b;')+'">離院:'+esc(r.leave_time||'')+'</span>';
        h+='</div></div></div>';
        h+='<button onclick="event.stopPropagation();deleteAuditRecord('+Number(r.id)+')" title="刪除" style="border:none;background:none;color:#cbd5e1;cursor:pointer;font-size:16px;padding:4px;">🗑</button>';
        h+='</div>';
      });
    }
  } else {
    var avg=st.byItem.length?(st.byItem.reduce(function(a,b){return a+b.rate;},0)/st.byItem.length):0;
    h+='<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px;">';
    h+='<div style="background:#fff;border:1px solid #f1f5f9;border-radius:14px;padding:14px;text-align:center;box-shadow:var(--shadow);"><div style="font-size:12px;font-weight:700;color:#94a3b8;">總樣本</div><div style="font-size:30px;font-weight:800;">'+st.total+'</div></div>';
    h+='<div style="background:#fff;border:1px solid #f1f5f9;border-radius:14px;padding:14px;text-align:center;box-shadow:var(--shadow);"><div style="font-size:12px;font-weight:700;color:#94a3b8;">達成率</div><div style="font-size:30px;font-weight:800;color:#059669;">'+avg.toFixed(1)+'%</div></div>';
    h+='</div>';
    h+='<div style="background:#fff;border:1px solid #f1f5f9;border-radius:14px;padding:16px;box-shadow:var(--shadow);">';
    st.byItem.forEach(function(s){
      h+='<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;font-size:13px;">'
        +'<div style="width:80px;flex-shrink:0;">'+esc(s.name)+'</div>'
        +'<div style="flex:1;background:#f1f5f9;border-radius:6px;height:18px;overflow:hidden;"><div style="width:'+s.rate+'%;height:100%;background:#10b981;"></div></div>'
        +'<div style="width:130px;flex-shrink:0;color:#475569;">'+s.rate.toFixed(1)+'%（v'+s.v+' x'+s.x+' o'+s.o+'）</div></div>';
    });
    h+='</div>';
  }
  h+='</div>';
  // 右下角懸浮「＋」新增按鈕（離開此報表時，stats-content 會被清空，按鈕一併消失）
  h+='<button onclick="openAuditForm(null)" title="新增紀錄" aria-label="新增紀錄" style="position:fixed;right:24px;bottom:24px;width:56px;height:56px;border-radius:50%;border:none;background:#059669;color:#fff;font-size:32px;line-height:1;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 18px rgba(5,150,105,.45);cursor:pointer;z-index:700;padding:0;">+</button>';
  document.getElementById('stats-content').innerHTML=h;
}

/* ── 新增／修改 彈窗 ── */
function openAuditForm(id){
  var rec=null;
  if(id!==null&&id!==undefined){
    rec=getAuditRecords().find(function(r){return String(r.id).trim()===String(id).trim();});
    if(!rec)return;
  }
  if(rec){
    _auditEditId=rec.id;
    _auditForm=Object.assign(_auditBlankForm(),rec);
  } else {
    _auditEditId=null;
    // 保留上一次的日期、勾選與離院時間；只清空醫師／機構／備註（與原版行為相同）
    _auditForm=Object.assign(_auditForm||_auditBlankForm(),{doctor_name:'',department:'',institution:'',remarks:''});
  }
  var ov=document.getElementById('auditFormOverlay');
  if(!ov){
    ov=document.createElement('div');
    ov.id='auditFormOverlay';
    ov.style.cssText='position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:800;display:flex;align-items:center;justify-content:center;padding:16px;';
    ov.addEventListener('click',function(e){if(e.target===ov)closeAuditForm();});
    auditBindGuards(ov);
    document.body.appendChild(ov);
  }
  ov.style.display='flex';
  document.documentElement.classList.add('aud-lock');   // 彈窗開啟時底下頁面凍結
  renderAuditForm();
}
/* 彈窗只允許「彈窗內部」上下捲動：底下頁面不跟著動、不左右晃（手機 iOS 要靠 touchmove 擋，CSS 擋不住） */
function auditBindGuards(ov){
  var ty=0,tx=0;
  ov.addEventListener('touchstart',function(e){var t=e.touches[0];ty=t.clientY;tx=t.clientX;},{passive:true});
  ov.addEventListener('touchmove',function(e){
    var sc=e.target.closest?e.target.closest('[data-aud-scroll]'):null;
    if(!sc){e.preventDefault();return;}                         // 灰色背景／標題／底部按鈕列：不捲動
    var t=e.touches[0],dy=t.clientY-ty,dx=t.clientX-tx;
    if(Math.abs(dx)>Math.abs(dy)){e.preventDefault();return;}   // 橫向滑動一律擋掉
    var atTop=sc.scrollTop<=0,atBot=sc.scrollTop+sc.clientHeight>=sc.scrollHeight-1;
    if((atTop&&dy>0)||(atBot&&dy<0))e.preventDefault();         // 捲到頂／底後不要把捲動傳給底下頁面
  },{passive:false});
  ov.addEventListener('wheel',function(e){
    var sc=e.target.closest?e.target.closest('[data-aud-scroll]'):null;
    if(!sc){e.preventDefault();return;}
    var atTop=sc.scrollTop<=0,atBot=sc.scrollTop+sc.clientHeight>=sc.scrollHeight-1;
    if((atTop&&e.deltaY<0)||(atBot&&e.deltaY>0))e.preventDefault();
  },{passive:false});
}
function closeAuditForm(){
  var ov=document.getElementById('auditFormOverlay');
  if(ov)ov.style.display='none';
  document.documentElement.classList.remove('aud-lock');
}
function _auditOptBtn(on){
  return 'width:34px;height:34px;border-radius:8px;border:none;cursor:pointer;font-size:14px;font-weight:700;'+(on?'background:#059669;color:#fff;':'background:transparent;color:#cbd5e1;');
}
function renderAuditForm(){
  var f=_auditForm, ov=document.getElementById('auditFormOverlay');
  if(!ov)return;
  var inp='width:100%;min-width:0;max-width:100%;box-sizing:border-box;background:#f8fafc;border:1px solid var(--border);border-radius:10px;padding:10px 12px;font-size:14px;';
  var lab='display:block;font-size:13px;font-weight:700;color:#334155;margin-bottom:6px;';
  var h='<div style="background:#fff;width:min(460px,100%);max-width:100%;box-sizing:border-box;max-height:90vh;max-height:calc(100dvh - 32px);border-radius:18px;box-shadow:0 12px 40px rgba(0,0,0,.25);display:flex;flex-direction:column;overflow:hidden;">';
  h+='<div style="padding:16px 20px;border-bottom:1px solid #e2e8f0;display:flex;align-items:center;justify-content:space-between;"><div style="font-size:18px;font-weight:800;color:#1e293b;">'+(_auditEditId?'修改紀錄':'新增紀錄')+'</div>'
    +'<button onclick="closeAuditForm()" style="border:none;background:#f1f5f9;color:#64748b;width:32px;height:32px;border-radius:50%;cursor:pointer;font-size:16px;">✕</button></div>';
  h+='<div data-aud-scroll="1" style="padding:18px 20px;overflow-y:auto;overflow-x:hidden;flex:1 1 auto;min-height:0;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;">';
  // 科別
  h+='<label style="'+lab+'">科別</label><select id="auditDept" onchange="auditDeptChange(this.value)" style="'+inp+'margin-bottom:14px;"><option value="">請選擇科別</option>';
  auditDeptList(f.department).forEach(function(d){h+='<option value="'+escAttr(d)+'"'+(f.department===d?' selected':'')+'>'+esc(d)+'</option>';});
  h+='</select>';
  // 醫師
  h+='<label style="'+lab+'">醫師</label><select id="auditDoctor" onchange="_auditForm.doctor_name=this.value" style="'+inp+'"></select><div id="auditDoctorHint" style="display:none;font-size:12px;color:#b45309;margin-top:4px;">此科別尚未設定醫師，請先到「設定」的科別與醫師管理新增</div><div style="height:14px;"></div>';
  // 日期＋離院時間
  h+='<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;margin-bottom:14px;">';
  h+='<div style="min-width:0;"><label style="'+lab+'">預計出院</label><input type="date" value="'+escAttr(f.discharge_date)+'" onchange="_auditForm.discharge_date=this.value" style="'+inp+'"></div>';
  h+='<div style="min-width:0;"><label style="'+lab+'">離院時間</label><input type="time" id="auditLeave" value="'+escAttr(f.leave_time)+'" onchange="auditSetLeave(this.value)" style="'+inp+'"><div style="display:flex;gap:6px;margin-top:6px;">';
  ['10:00','10:30','11:00'].forEach(function(t){
    h+='<button type="button" data-t="'+t+'" onclick="auditSetLeave(\''+t+'\')" style="font-size:11px;padding:3px 8px;border-radius:6px;cursor:pointer;'+(f.leave_time===t?'background:#d1fae5;border:1px solid #10b981;color:#047857;font-weight:700;':'background:#fff;border:1px solid #e2e8f0;color:#64748b;')+'">'+t+'</button>';
  });
  h+='</div></div></div>';
  // 核查項目
  h+='<div style="border-top:1px solid #f1f5f9;padding-top:12px;margin-bottom:14px;"><div style="font-size:12px;font-weight:800;color:#94a3b8;letter-spacing:.08em;margin-bottom:8px;">核查項目</div>';
  AUDIT_ITEMS.forEach(function(it){
    h+='<div style="display:flex;align-items:center;justify-content:space-between;background:#f8fafc;padding:8px 12px;border-radius:12px;margin-bottom:8px;">'
      +'<span style="font-size:14px;font-weight:500;color:#334155;">'+it.label+'</span>'
      +'<div data-key="'+it.key+'" style="display:flex;gap:4px;background:#fff;padding:4px;border-radius:10px;border:1px solid #f1f5f9;">';
    ['v','x','o'].forEach(function(v){
      h+='<button type="button" data-v="'+v+'" onclick="auditSetItem(\''+it.key+'\',\''+v+'\')" style="'+_auditOptBtn(f[it.key]===v)+'">'+v+'</button>';
    });
    h+='</div></div>';
  });
  h+='</div>';
  // 機構、備註
  h+='<div style="border-top:1px solid #f1f5f9;padding-top:12px;">';
  h+='<label style="'+lab+'">機構</label><input type="text" value="'+escAttr(f.institution)+'" placeholder="如：怡安、宜仁..." oninput="_auditForm.institution=this.value" style="'+inp+'margin-bottom:14px;">';
  h+='<label style="'+lab+'">備註</label><textarea rows="2" placeholder="請輸入異常狀況或備註..." oninput="_auditForm.remarks=this.value" style="'+inp+'">'+esc(f.remarks)+'</textarea>';
  h+='</div>';
  h+='</div>';   // 捲動區結束
  h+='<div style="padding:12px 20px 16px;border-top:1px solid #e2e8f0;background:#fff;flex-shrink:0;"><button onclick="submitAuditForm()" style="width:100%;padding:14px;border:none;border-radius:14px;background:#059669;color:#fff;font-size:15px;font-weight:700;cursor:pointer;">確認提交</button></div>';   // 確認提交：固定在視窗最下方
  h+='</div>';
  ov.innerHTML=h;
  auditFillDoctors();
}
function auditFillDoctors(){
  var sel=document.getElementById('auditDoctor');
  if(!sel)return;
  var f=_auditForm, docs=auditDoctorList(f.department,f.doctor_name);
  sel.disabled=!f.department;
  sel.style.opacity=f.department?'1':'.5';
  var h='<option value="">請選擇醫師</option>';
  docs.forEach(function(d){h+='<option value="'+escAttr(d)+'"'+(f.doctor_name===d?' selected':'')+'>'+esc(d)+'</option>';});
  sel.innerHTML=h;
  var hint=document.getElementById('auditDoctorHint');
  if(hint)hint.style.display=(f.department&&!docs.length)?'block':'none';
}
function auditDeptChange(v){
  _auditForm.department=v;
  _auditForm.doctor_name='';
  auditFillDoctors();
}
function auditSetLeave(t){
  _auditForm.leave_time=t;
  var el=document.getElementById('auditLeave');if(el)el.value=t;
  document.querySelectorAll('#auditFormOverlay button[data-t]').forEach(function(b){
    var on=b.getAttribute('data-t')===t;
    b.style.cssText='font-size:11px;padding:3px 8px;border-radius:6px;cursor:pointer;'+(on?'background:#d1fae5;border:1px solid #10b981;color:#047857;font-weight:700;':'background:#fff;border:1px solid #e2e8f0;color:#64748b;');
  });
}
function auditSetItem(key,v){
  _auditForm[key]=v;
  var grp=document.querySelector('#auditFormOverlay div[data-key="'+key+'"]');
  if(!grp)return;
  grp.querySelectorAll('button').forEach(function(b){b.style.cssText=_auditOptBtn(b.getAttribute('data-v')===v);});
}
function submitAuditForm(){
  var f=_auditForm;
  if(!f.department){showAlert('請選擇科別');return;}
  if(!f.doctor_name){showAlert('請選擇醫師');return;}
  var recs=getAuditRecords();
  if(_auditEditId!==null&&_auditEditId!==undefined){
    recs=recs.map(function(r){return String(r.id).trim()===String(_auditEditId).trim()?Object.assign({},f,{id:r.id}):r;});
  } else {
    recs.unshift(Object.assign({},f,{id:Date.now()}));
  }
  saveAuditRecords(recs);
  closeAuditForm();
  _auditEditId=null;
  renderAuditReport();
}
function deleteAuditRecord(id){
  showConfirm('確定要刪除這筆資料嗎？',function(ok){
    if(!ok)return;
    saveAuditRecords(getAuditRecords().filter(function(r){return String(r.id).trim()!==String(id).trim();}));
    renderAuditReport();
  });
}
function clearAuditRecords(){
  showConfirm('⚠️ 警告：這將會刪除所有核查紀錄，確定要執行嗎？',function(ok){
    if(!ok)return;
    lsRemove(KEY_AUDIT);
    renderAuditReport();
    showAlert('資料已全數清空');
  });
}

/* ── 匯出 Excel ── */
function exportAuditExcel(){
  function doExport(){
    var records=getAuditRecords();
    var month=_auditMonth||getReportMonth();
    var parts=month.split('-');
    var st=auditStats(records);
    var ws={}, merges=[], maxR=0, maxC=0;
    var thin={style:'thin',color:{rgb:'000000'}};
    var BORDER={top:thin,left:thin,bottom:thin,right:thin};
    var CENTER={vertical:'center',horizontal:'center',wrapText:true};
    function font(sz,color){var f={name:'標楷體',sz:sz||12,bold:true};if(color)f.color={rgb:color};return f;}
    function fill(rgb){return {patternType:'solid',fgColor:{rgb:rgb}};}
    function put(r,c,v,o){
      o=o||{};
      var s={font:o.font||font(12),alignment:CENTER};
      if(o.border!==false)s.border=BORDER;
      if(o.fill)s.fill=fill(o.fill);
      var ref=XLSX.utils.encode_cell({r:r,c:c});
      ws[ref]={v:v,t:typeof v==='number'?'n':'s',s:s};
      if(r>maxR)maxR=r;if(c>maxC)maxC=c;
    }
    function merge(r1,c1,r2,c2){merges.push({s:{r:r1,c:c1},e:{r:r2,c:c2}});}
    var rowH={};

    // 標題
    put(0,0,'衛生福利部臺南醫院護理科 A1病房 今辦明出 核查表      '+parts[0]+' 年 '+parts[1]+' 月',{font:font(16),border:false});
    merge(0,0,0,15);rowH[0]=30;
    // 表頭（第 2、3 列）
    for(var c=0;c<16;c++){put(1,c,'');put(2,c,'');}
    put(1,0,'編號');merge(1,0,2,0);
    put(1,1,'醫師');merge(1,1,2,1);
    put(1,2,'開立出院\n醫囑(v)');merge(1,2,2,2);
    put(1,3,'預計出院\n日期');merge(1,3,2,3);
    put(1,4,'醫囑、診斷書、病摘、預約掛號完整');merge(1,4,1,8);
    put(1,9,'醫師');put(1,10,'護理師');put(1,11,'書記');put(1,12,'結果');
    put(1,13,'離院時間\n(11:00前)');merge(1,13,2,13);
    put(1,14,'機構');merge(1,14,2,14);
    put(1,15,'備註(含異常狀況)');merge(1,15,2,15);
    ['核對醫囑','診斷書','出院病摘\n摘要','出院帶藥\n核對','預約掛號','當日是否\n在09:00\n前查房','是否在\n9:00前完\n成結帳送\n藥','是否9:30\n前完成結\n帳圖帳','9:30前交\n付出院通\n知單'].forEach(function(t,i){put(2,4+i,t);});
    rowH[1]=20;rowH[2]=65;

    // 明細（依預計出院日由舊到新）
    var sorted=records.slice().sort(function(a,b){return new Date(a.discharge_date)-new Date(b.discharge_date);});
    sorted.forEach(function(r,i){
      var rr=3+i;
      var vals=[i+1,r.doctor_name||'','v',auditFmtDate(r.discharge_date)];
      AUDIT_ITEMS.forEach(function(it){vals.push(r[it.key]||'o');});
      vals.push(r.leave_time||'',r.institution||'',r.remarks||'');
      vals.forEach(function(v,c){
        var o={font:font(c===3?10:12)};
        if(c===13&&(r.leave_time||'')>'11:00')o.fill='FFFFD700';
        put(rr,c,v,o);
      });
      rowH[rr]=25;
    });
    var sRow=3+sorted.length;

    // 離院時間達成率
    var total=records.length;
    var leaveV=records.filter(function(r){return r.leave_time&&r.leave_time<='11:00';}).length;
    var leaveX=records.filter(function(r){return r.leave_time&&r.leave_time>'11:00';}).length;
    var leaveRate=total>0?(leaveV/total*100).toFixed(1):'0.0';

    // 達成率列
    var blue=font(12,'FF0000FF');
    for(c=0;c<16;c++)put(sRow,c,'',{font:blue});
    put(sRow,0,'總樣本: '+total,{font:blue});merge(sRow,0,sRow,1);
    put(sRow,2,'各項達成率(%)',{font:blue});merge(sRow,2,sRow,3);
    st.byItem.forEach(function(s,i){put(sRow,4+i,s.rate+'%',{font:blue});});
    put(sRow,13,leaveRate+'%',{font:blue});
    rowH[sRow]=25;

    // 簽名列
    var signR=sRow+2;
    put(signR,1,'護理長',{border:false});merge(signR,1,signR,3);
    put(signR,5,'護理督導長',{border:false});merge(signR,5,signR,8);
    put(signR,10,'護理主任',{border:false});merge(signR,10,signR,13);

    // 備註
    var n1=signR+2,n2=signR+3;
    [[n1,'備註：1. 欄位內呈現「v」：完成、「x」：未完成、「o」：無此需要','FF000000'],[n2,'      2. 離院時間如超過11點，請註明機構及備註異常狀況。','FFFF0000']].forEach(function(x){
      for(var cc=2;cc<=10;cc++)put(x[0],cc,'',{border:false,fill:'FFFFF2CC',font:font(12,x[2])});
      put(x[0],2,x[1],{border:false,fill:'FFFFF2CC',font:font(12,x[2])});
      merge(x[0],2,x[0],10);
    });

    // 統計表（C:N）
    var hR=n2+3;
    var colColors={9:'FFCFE2F3',10:'FFD9EAD3',11:'FFF4CCCC',12:'FFFFE599',13:'FFFCE5CD'};
    ['達成','樣本數','核對醫囑','診斷書','病摘','出院帶藥','預約掛號','醫師','護理師','書記','結果','離院時間'].forEach(function(t,i){
      put(hR,2+i,t,{fill:colColors[2+i]||'FFFFF2CC'});
    });
    var statRows=[
      ['達成 (v)','v'].concat(st.byItem.map(function(s){return s.v;}),[leaveV]),
      ['未達成 (x)','x'].concat(st.byItem.map(function(s){return s.x;}),[leaveX]),
      ['無此需要 (o)','o'].concat(st.byItem.map(function(s){return s.o;}),[0]),
      ['達成率(%)',''].concat(st.byItem.map(function(s){return s.rate+'%';}),[leaveRate+'%'])
    ];
    statRows.forEach(function(rd,i){
      rd.forEach(function(v,j){
        var o={};if(colColors[2+j])o.fill=colColors[2+j];
        put(hR+1+i,2+j,v,o);
      });
    });

    // 科別／醫師統計
    var dR=hR+1+statRows.length+2;
    ['科別','醫師','開立個案數','科別總數','總數'].forEach(function(t,i){put(dR,2+i,t,{fill:'FFFFF2CC'});});
    var cur=dR+1,deptStart=cur;
    // 科別順序依「設定」；紀錄中出現、但設定已不存在的科別／醫師也會列出，確保總數對得上
    var deptOrder=auditDeptList();
    records.forEach(function(r){if(r.department&&deptOrder.indexOf(r.department)===-1)deptOrder.push(r.department);});
    deptOrder.forEach(function(dept){
      var docs=getDoctorsByDept(dept).slice();
      records.forEach(function(r){if(r.department===dept&&r.doctor_name&&docs.indexOf(r.doctor_name)===-1)docs.push(r.doctor_name);});
      var noDoc=!docs.length;
      if(noDoc)docs=['（未設定醫師）'];
      var deptCount=records.filter(function(r){return r.department===dept;}).length;
      docs.forEach(function(doc,di){
        put(cur+di,2,di===0?dept:'');
        put(cur+di,3,doc);
        put(cur+di,4,noDoc?0:records.filter(function(r){return r.department===dept&&r.doctor_name===doc;}).length);
        put(cur+di,5,di===0?deptCount:'');
        put(cur+di,6,'');
      });
      if(docs.length>1){merge(cur,2,cur+docs.length-1,2);merge(cur,5,cur+docs.length-1,5);}
      cur+=docs.length;
    });
    put(deptStart,6,total);
    if(cur-1>deptStart)merge(deptStart,6,cur-1,6);

    // 合併範圍內的其餘儲存格補上同樣式（讓框線完整）
    merges.forEach(function(m){
      var base=ws[XLSX.utils.encode_cell(m.s)];if(!base)return;
      for(var r=m.s.r;r<=m.e.r;r++)for(var cc=m.s.c;cc<=m.e.c;cc++){
        var ref=XLSX.utils.encode_cell({r:r,c:cc});
        if(!ws[ref])ws[ref]={v:'',t:'s',s:base.s};
      }
    });

    ws['!ref']=XLSX.utils.encode_range({s:{r:0,c:0},e:{r:maxR,c:Math.max(maxC,15)}});
    ws['!merges']=merges;
    var cols=[{wch:4},{wch:10}];for(var i=2;i<=14;i++)cols.push({wch:12});cols.push({wch:30});
    ws['!cols']=cols;
    var rows=[];for(var k=0;k<=maxR;k++)rows.push(rowH[k]?{hpt:rowH[k]}:{});
    ws['!rows']=rows;

    var wb=XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb,ws,(month+'核查明細').slice(0,31));
    var fileName='今辦明出統計報表'+month+'.xlsx';
    // 手機：優先開啟分享；電腦與其他情況：直接下載
    var isMobile=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    if(isMobile&&navigator.canShare&&navigator.share){
      try{
        var buf=XLSX.write(wb,{bookType:'xlsx',type:'array'});
        var file=new File([buf],fileName,{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
        if(navigator.canShare({files:[file]})){
          navigator.share({files:[file],title:'今辦明出統計報表'+month}).catch(function(err){
            if(err&&err.name!=='AbortError')XLSX.writeFile(wb,fileName);
          });
          return;
        }
      }catch(e){}
    }
    XLSX.writeFile(wb,fileName);
  }
  if(window.XLSX&&window.XLSX.SSF){
    doExport();
  } else {
    var s=document.createElement('script');
    s.src='https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/dist/xlsx.bundle.js';
    s.onload=function(){doExport();};
    document.head.appendChild(s);
  }
}

