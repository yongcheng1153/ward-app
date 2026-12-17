/* modules/clinical.js — 臨床區（首頁新增的格子）
   包含三個子功能，目前為骨架，之後逐一實作：
     1. 交班單          handover   （資料 key 規劃：ward_handover_*）
     2. 紀錄快速生成    notes      （資料 key 規劃：ward_notes_*）
     3. 計價單          billing    （資料 key 規劃：ward_billing_*）
   每個子功能之後各自一個檔案（clinical-handover.js 等），並在 CLINICAL_VIEWS 註冊。 */

var CLINICAL_ITEMS=[
  {key:'handover',icon:'📝',title:'交班單',desc:'整理各床交班重點'},
  {key:'notes',  icon:'⚡',title:'紀錄快速生成',desc:'快速產生護理紀錄'},
  {key:'billing',icon:'🧾',title:'計價單',desc:'計算與整理計價項目'}
];
// 子功能的畫面繪製函式註冊表：之後各功能檔案載入時，把自己的 render 函式掛進來
var CLINICAL_VIEWS={};

function showClinicalHome(){
  var home=document.getElementById('clinical-home'),det=document.getElementById('clinical-detail');
  if(!home||!det)return;
  home.style.display='block';
  det.style.display='none';
  var box=document.getElementById('clinical-content');if(box)box.innerHTML='';
  var grid=document.getElementById('clinical-cards');
  if(!grid)return;
  grid.innerHTML=CLINICAL_ITEMS.map(function(it){
    return '<div onclick="showClinicalDetail(\''+it.key+'\')" style="background:#fff;border:2px solid var(--border);border-radius:14px;padding:28px 16px;width:180px;text-align:center;cursor:pointer;transition:box-shadow .2s,border-color .2s;" '
      +'onmouseover="this.style.boxShadow=\'0 6px 20px rgba(14,116,144,.15)\';this.style.borderColor=\'#0e7490\'" onmouseout="this.style.boxShadow=\'\';this.style.borderColor=\'var(--border)\'">'
      +'<div style="font-size:36px;margin-bottom:10px;">'+it.icon+'</div>'
      +'<div style="font-size:15px;font-weight:700;color:#0e7490;">'+it.title+'</div>'
      +'<div style="font-size:11px;color:var(--text-muted);margin-top:4px;">'+it.desc+'</div>'
      +'</div>';
  }).join('');
}

function showClinicalDetail(key){
  var item=CLINICAL_ITEMS.find(function(x){return x.key===key;});
  if(!item)return;
  document.getElementById('clinical-home').style.display='none';
  document.getElementById('clinical-detail').style.display='block';
  document.getElementById('clinical-detail-title').textContent=item.icon+' '+item.title;
  var box=document.getElementById('clinical-content');
  if(typeof CLINICAL_VIEWS[key]==='function'){
    CLINICAL_VIEWS[key](box);
  } else {
    box.innerHTML='<div style="padding:60px 20px;text-align:center;color:var(--text-muted);">'
      +'<div style="font-size:40px;margin-bottom:12px;">🚧</div>'
      +'<div style="font-size:15px;font-weight:600;">'+item.title+' 規劃中</div>'
      +'<div style="font-size:12px;margin-top:6px;">功能內容將於後續加入</div></div>';
  }
}

function backToClinicalHome(){showClinicalHome();}
