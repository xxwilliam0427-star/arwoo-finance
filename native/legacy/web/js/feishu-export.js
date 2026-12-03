'use strict';
function exportReviewedForEz() {
  const chosen=ui.importItems.filter(i=>i.form.include);
  if(!chosen.length||chosen.some(i=>importIssue(i.form)||i.status==='working')){
    toast('请先等识别结束并核对所有勾选项。','error');return;
  }
  if(chosen.some(i=>!['income','expense','transfer'].includes(i.form.type))){
    toast('当前只支持收入、支出和账户调拨。','error');return;
  }
  const tx=chosen.map((i,n)=>({id:'preview-'+n,date:i.form.date,type:i.form.type,amount:parseMoney(i.form.amount),accountId:i.form.accountId,toAccountId:i.form.type==='transfer'?i.form.toAccountId:null,categoryId:i.form.categoryId||null,note:i.form.note||''}));
  const selected=new Set(tx.flatMap(t=>[t.accountId,t.toAccountId].filter(Boolean)));
  try {
    const data=ArwooMigration.toTsv({
      version:1,accounts:S.accounts.filter(a=>selected.has(a.id)),categories:S.categories,goals:S.goals,transactions:tx
    },{omitOpening:true});
    const url=URL.createObjectURL(new Blob([data.tsv],{type:'text/tab-separated-values;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='飞书待入账-'+todayIso()+'.tsv';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
    toast('已导出待入账文件；只在新版导入一次，尚未写入或清除原图。');
  }catch(e){toast(e.message,'error');}
}
async function sendNativeReview() {
  const items=ui.importItems.filter(i=>i.form.include);
  if(!items.length || items.some(i=>i.status==='working'||!['income','expense'].includes(i.form.type))){
    toast('请勾选已识别的收入或支出截图。');return;
  }
  try {
    const receipts=[];
    for(const item of items){
      const hash=await crypto.subtle.digest('SHA-256',await item.file.arrayBuffer());
      receipts.push({imageId:Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join(''),
        type:item.form.type,amount:item.form.amount,date:item.form.date,note:item.form.note||''});
    }
    const receiver=window.parent!==window?window.parent:window.opener; if(receiver && !receiver.closed){receiver.postMessage({format:'arwoo-reviewed-1',receipts},'http://127.0.0.1:18888');toast('已发送，请回到新版选择账户和分类。');return}
    const url=URL.createObjectURL(new Blob([JSON.stringify({format:'arwoo-reviewed-1',receipts})],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='截图核对单.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    toast('请在新版「三池与收图」打开核对单，选择原生账户和分类后确认。');
  }catch(error){toast(error.message,'error')}
}

window.addEventListener('message',event=>{
  if(event.origin!=='http://127.0.0.1:18888'||event.source!==window.parent||event.data?.type!=='arwoo-demo-image')return;
  const blob=event.data.blob;
  if(!(blob instanceof Blob)||blob.size>1048576)return;
  newImportItem(new File([blob],'模拟小票.png',{type:'image/png'}));
  renderImportList();runOcrQueue();
});
