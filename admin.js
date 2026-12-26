/* modules/admin.js — 管理
   （由單檔版 index.html 原樣拆出，內容未更動；載入順序見 index.html） */
/* ── ADMIN ── */

function clearBLog(){
  bLog=getBLog();
  var days=Object.keys(bLog).length;
  if(days===0){showConfirm('目前沒有B組報表資料。',function(){});return;}
  showConfirm('確定要清除B組報表內容（共'+days+'日）？此操作無法還原，請先匯出 PDF。',function(ok){
    if(!ok)return;
    // Clear 管路/成大/照服員/科別 log entries (keep the keys but zero them)
    var KEY_NRS='ward_nursing_data';
    var newLog={};
    // Wipe bLog entirely (管路、成大、照服員、科別)
    lsSet(KEY_B_LOG,'{}');
    bLog={};
    // Clear nursing data (only pts/nurses/adm/dis fields, keep structure)
    try{
      var nData=JSON.parse(ls(KEY_NRS)||'{}');
      Object.keys(nData).forEach(function(day){
        if(day==='note'){return;} // keep note
        if(nData[day]&&typeof nData[day]==='object'){
          ['N','D','E'].forEach(function(sh){
            if(nData[day][sh]){
              nData[day][sh].pts='';
              nData[day][sh].nurses='';
              nData[day][sh].adm='';
              nData[day][sh].dis='';
            }
          });
        }
      });
      lsSet(KEY_NRS,JSON.stringify(nData));
    }catch(e){}
    updateBLogCount();
    showConfirm('B組報表已清除完成。',function(){});
  },'我已匯出 PDF');
}
