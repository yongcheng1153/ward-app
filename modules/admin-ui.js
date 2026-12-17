/* modules/admin-ui.js — 管理頁共用：確認視窗、標籤編輯器、貼上
   （由單檔版 index.html 原樣拆出，內容未更動；載入順序見 index.html） */
/* ── ADMIN CONFIRM ── */
var _adminConfirmCb=null;
function showAdminConfirm(msg, cb){
  _adminConfirmCb=cb;
  var msgEl=document.getElementById('adminConfirmMsg');
  var inp=document.getElementById('adminConfirmInput');
  var err=document.getElementById('adminConfirmError');
  if(msgEl)msgEl.textContent=msg;
  if(inp)inp.value='';
  if(err)err.textContent='';
  document.getElementById('adminConfirmOverlay').style.display='flex';
  setTimeout(function(){if(inp)inp.focus();},50);
}
function adminConfirmOK(){
  var inp=document.getElementById('adminConfirmInput');
  var err=document.getElementById('adminConfirmError');
  if(!inp)return;
  var entered=inp.value.trim();
  if(!entered){if(err)err.textContent='請輸入密碼';return;}
  if(entered===getAdminPass()){
    document.getElementById('adminConfirmOverlay').style.display='none';
    if(_adminConfirmCb)_adminConfirmCb(true);
    _adminConfirmCb=null;
  } else {
    if(err)err.textContent='密碼錯誤，請再試一次';
    inp.value='';inp.focus();
  }
}
// Enter key in admin confirm
document.addEventListener('keydown',function(e){
  if(e.key==='Enter'&&document.getElementById('adminConfirmOverlay').style.display==='flex'){
    adminConfirmOK();
  }
});
function adminConfirmCancel(){
  document.getElementById('adminConfirmOverlay').style.display='none';
  if(_adminConfirmCb)_adminConfirmCb(false);
  _adminConfirmCb=null;
}
function savePassword(){
  var v=document.getElementById('newPassInput').value.trim();
  if(!v){alert('請輸入新暗號');return;}
  // Require admin pass to change monthly password
  showAdminConfirm('請輸入管理者密碼以更新暗號',function(adminOk){
    if(!adminOk)return;
    lsSet(KEY_PASS,v);updateAdminPassDisplay();
    document.getElementById('newPassInput').value='';
    alert('暗號已更新為：'+v);
  });
}

/* ── TAG EDITORS ── */
const DEFAULT_NODC_REASON=['醫師因素','病人死亡','病情無法掌握','無法11點前接走病人','其他因素'];
const KEY_NODC_REASON='ward_nodc_reason';
function getNodcReasonList(){try{const s=ls(KEY_NODC_REASON);return s?JSON.parse(s):DEFAULT_NODC_REASON;}catch(e){return DEFAULT_NODC_REASON;}}

const DEFAULT_DC_CONTENTS=['N','F','T','1st管','14天','CVA','安置','獨居','3.0','輔具申請','居家有管','1st胰島素','下肢骨折','TB'];
const KEY_DC_CONTENTS='ward_dc_contents';
function getDcContentsList(){try{const s=ls(KEY_DC_CONTENTS);return s?JSON.parse(s):DEFAULT_DC_CONTENTS;}catch(e){return DEFAULT_DC_CONTENTS;}}

const DEFAULT_ISO_SPECIMEN=['痰','尿','PCN-L','PCN-R','便','wd','疥','pigtail'];
const KEY_ISO_SPECIMEN='ward_iso_specimen';
function getIsoSpecimenList(){try{const s=ls(KEY_ISO_SPECIMEN);return s?JSON.parse(s):DEFAULT_ISO_SPECIMEN;}catch(e){return DEFAULT_ISO_SPECIMEN;}}

const KEY_DX_FORMAL='ward_dx_formal';
function getDxFormalMap(){try{const s=ls(KEY_DX_FORMAL);return s?JSON.parse(s):{};}catch(e){return {};}}
function saveDxFormalInput(el){
  var name=el.getAttribute('data-dx-name');
  if(name!==null)setDxFormal(name,el.value);
}
function setDxFormal(name,formal){var m=getDxFormalMap();if(formal.trim())m[name]=formal.trim();else delete m[name];lsSet(KEY_DX_FORMAL,JSON.stringify(m));}
function getFormalDx(name){var m=getDxFormalMap();return m[name]||name;}

function renderTagEditors(){
  ['nurse','dx','dcContents','isoSpecimen','nodcReason'].forEach(function(type){
    const list=type==='nurse'?getNurseList():(type==='dx'?getDxList():(type==='dcContents'?getDcContentsList():(type==='isoSpecimen'?getIsoSpecimenList():getNodcReasonList())));
    const c=document.getElementById(type+'TagEditor');if(!c)return;
    if(type==='dx'){
      const formalMap=getDxFormalMap();
      c.innerHTML=list.map(function(item,i){
        var formal=formalMap[item]||'';
        return '<div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;">'
          +'<span class="tag-item" style="margin:0;">'+esc(item)+'<button onclick="removeTag(\'dx\','+i+')">×</button></span>'
          +'<span style="color:var(--text-muted);font-size:12px;">→</span>'
          +'<input data-dx-name="'+esc(item)+'" value="'+esc(formal)+'" placeholder="正式名稱（可空白）" '
          +'onblur="saveDxFormalInput(this)" '
          +'style="flex:1;max-width:180px;padding:3px 8px;border:1px solid var(--border);border-radius:6px;font-size:12px;outline:none;">'
          +'</div>';
      }).join('');
    } else {
      c.innerHTML=list.map(function(item,i){return '<span class="tag-item">'+item+'<button onclick="removeTag(\''+type+'\','+i+')">×</button></span>';}).join('');
    }
  });
}
function addTag(type){
  const inp=document.getElementById(type+'AddInput');const val=inp.value.trim();if(!val)return;
  const key=type==='nurse'?KEY_NURSE_LIST:(type==='dx'?KEY_DX_LIST:(type==='dcContents'?KEY_DC_CONTENTS:(type==='isoSpecimen'?KEY_ISO_SPECIMEN:KEY_NODC_REASON)));
  const list=type==='nurse'?getNurseList():(type==='dx'?getDxList():(type==='dcContents'?getDcContentsList():(type==='isoSpecimen'?getIsoSpecimenList():getNodcReasonList())));
  if(list.includes(val)){alert('已存在');return;}
  list.push(val);lsSet(key,JSON.stringify(list));
  if(type==='dx'){
    const formalInp=document.getElementById('dxFormalAddInput');
    if(formalInp&&formalInp.value.trim()){setDxFormal(val,formalInp.value.trim());formalInp.value='';}
  }
  inp.value='';renderTagEditors();
}
function removeTag(type,idx){
  const key=type==='nurse'?KEY_NURSE_LIST:(type==='dx'?KEY_DX_LIST:(type==='dcContents'?KEY_DC_CONTENTS:(type==='isoSpecimen'?KEY_ISO_SPECIMEN:KEY_NODC_REASON)));
  const list=type==='nurse'?getNurseList():(type==='dx'?getDxList():(type==='dcContents'?getDcContentsList():(type==='isoSpecimen'?getIsoSpecimenList():getNodcReasonList())));
  list.splice(idx,1);lsSet(key,JSON.stringify(list));renderTagEditors();
}

/* ── PASTE ── */
const PASTE_IDS=['f_bed','f_pid','f_name','f_admit','f_skip','f_admit_a1','f_gender_raw'];
function initPasteHandlers(){
  PASTE_IDS.forEach(function(id,idx){
    const el=document.getElementById(id);if(!el)return;
    el.addEventListener('paste',function(e){
      const raw=(e.clipboardData||window.clipboardData).getData('text');
      let parts=raw.includes('\t')?raw.split('\t'):raw.split(/\s{2,}/);
      if(parts.length<3)parts=raw.trim().split(/\s+/);
      if(parts.length>1){
        e.preventDefault();
        parts.forEach(function(val,i){
          const ti=idx+i;
          if(ti<PASTE_IDS.length){const t=document.getElementById(PASTE_IDS[ti]);if(t)t.value=val.trim();}
        });
      }
    });
    el.addEventListener('keydown',function(e){
      if(e.key==='Tab'){
        let ni=idx+1;if(PASTE_IDS[ni]==='f_skip')ni++;
        if(ni<PASTE_IDS.length){e.preventDefault();var t=document.getElementById(PASTE_IDS[ni]);if(t)t.focus();}
      }
    });
  });
}

