'use strict';
const ArwooMigration = (() => {
 const stablePools=['cash','goal','goose'];
 const dateOk=(v)=>typeof v==='string' && /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v+'T00:00:00Z')) && new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
 const amountOk=Number.isSafeInteger;
 const tsvCell=x=>String(x??'').replace(/[\t\r\n]/g,' ');
 function validate(x) {
   const s=x?.data&&Array.isArray(x.data.accounts)?x.data:x;
   if(!s || typeof s!=='object' || (s.version!=null&&s.version!==1) || !['accounts','transactions','categories','goals'].every(k=>Array.isArray(s[k]))) throw Error('请选择旧 Arwoo「设置 → 导出备份」生成的 JSON，不要选 CSV、飞书配置或其他文件。');
   const ids=new Set(), transactionIds=new Set(), cats=new Set(), goals=new Set();
   for(const c of s.categories){if(!c || typeof c.id!=='string'||!c.id||cats.has(c.id)||typeof c.name!=='string')throw Error('发现无法识别的分类或重号。未导入。');cats.add(c.id);}
   for(const g of s.goals){if(!g || typeof g.id!=='string'||!g.id||goals.has(g.id)||typeof g.name!=='string'||!amountOk(g.targetAmount)||g.targetAmount<0)throw Error('发现无法识别的目标。未导入。');goals.add(g.id);}
   for(const a of s.accounts) {
     if(!a||typeof a.id!=='string'||!a.id||ids.has(a.id)||!stablePools.includes(a.pool)||typeof a.name!=='string'||!a.name.trim()||!amountOk(a.openingBalance))throw Error('发现重号或未知账户结构。未导入。');
     ids.add(a.id);
     if(a.goalId && !goals.has(a.goalId))throw Error('有账户关联到缺失的目标。未导入。');
     const seen=new Set([a.pool]);
     for(const l of (a.poolLinks||[])){
       if(!l||!stablePools.includes(l.pool)||seen.has(l.pool)||(l.goalId&&!goals.has(l.goalId)))throw Error('有无效、重复或目标缺失的跨池关联。未导入。');
       seen.add(l.pool);
     }
     let last='';
     for(const v of a.valuations||[]){
       if(!v||!dateOk(v.date)||v.date<last||!amountOk(v.value)||(v.flowOnDate!=null&&!amountOk(v.flowOnDate)))throw Error('发现未知或顺序有误的估值记录。未导入。');
       last=v.date;
     }
   }
   for(const t of s.transactions){
     if(!t||typeof t.id!=='string'||!t.id||transactionIds.has(t.id)||!['income','expense','transfer','adjust'].includes(t.type)||!dateOk(t.date)||!amountOk(t.amount)||(t.type!=='adjust'&&t.amount<=0)||!ids.has(t.accountId))throw Error('有无效的流水、日期、金额或账户。未导入。');
     if(t.type==='transfer'&&(!ids.has(t.toAccountId)||t.toAccountId===t.accountId))throw Error('有调拨缺少有效的对端账户。未导入。');
     if(t.categoryId&&!cats.has(t.categoryId))throw Error('有流水指向缺失的分类。未导入。');
     transactionIds.add(t.id);
   }
   return s;
 }
 const money=n=>{if(!amountOk(n))throw Error('金额超出安全范围。');return (n/100).toFixed(2);};
 function toTsv(input, options = {}) {
   const s=validate(input);
   if(s.transactions.some(t=>t.type==='adjust'))throw Error('该旧账含历史余额校准。ezBookkeeping 不允许在已有流水后用原生期初校准方式迁移；为避免改坏余额或伪装成收支，本版只做原 JSON 查看和三池核对，不生成不完整的迁移文件。');
   const accounts=new Map(s.accounts.map(a=>[a.id,a])), categories=new Map(s.categories.map(c=>[c.id,c]));
   const names=new Set(); for(const a of accounts.values()){
     const n=a.name.trim().normalize('NFC').toLowerCase();if(/[\t\r\n]/.test(a.name))throw Error('有账号名包含制表符或换行，需要先处理名称。');if(names.has(n))throw Error('旧账含同名账户。先对照合并或改为唯一名称，不会替你猜。');names.add(n);
   }
   if(s.categories.some(c=>/[\t\r\n]/.test(c.name)))throw Error('有分类名包含制表符或换行，需要先处理名称。');
   const type={income:'Income',expense:'Expense',transfer:'Transfer',adjust:'Balance Modification'};
   const header=['Time','Timezone','Type','Category','Sub Category','Account','Account Currency','Amount','Account2','Account2 Currency','Account2 Amount','Geographic Location','Tags','Description'];
   const sorted=s.transactions.map((t,i)=>({t,i})).sort((a,b)=>a.t.date.localeCompare(b.t.date)||(String(a.t.createdAt||'').localeCompare(String(b.t.createdAt||'')))||a.i-b.i);
   const openingDate=sorted.length?sorted[0].t.date:new Date().toISOString().slice(0,10);
   const floor=new Date(openingDate+'T00:00:00Z');floor.setUTCDate(floor.getUTCDate()-1);
   const ymd=floor.toISOString().slice(0,10);
   const balances=new Map(); const rows=[header]; let opening=0,adjustments=0;
   const mk=(d,t,group,category,account,amount,to,note)=>{
     // Native TSV format is split on tabs/newlines without CSV quoting.
     return [d,'+08:00',t,group,category,account,'CNY',money(amount),to||'',to?'CNY':'',to?money(amount):'','','',note||''];
   };
   for(const a of accounts.values()){
     balances.set(a.id,a.openingBalance);
     // Force a zero-opening row too so that all accounts, even unused ones, are created by the native importer.
     if(options.omitOpening)continue;
     rows.push(mk(ymd+' 00:00:00','Balance Modification','','',a.name,a.openingBalance,'','旧 Arwoo 期初余额（迁移行）'));
     opening++;
   }
   let last='',seq=0;
   for(const {t} of sorted){
     if(t.date!==last){seq=0;last=t.date;} else ++seq;
     if(seq>=86400)throw Error('单日交易过多，不能为导入排序生成有效时刻。');
     const stamp=t.date+' '+[seq/3600,seq%3600/60,seq%60].map(x=>String(Math.floor(x)).padStart(2,'0')).join(':');
     const a=accounts.get(t.accountId), cat=categories.get(t.categoryId), to=accounts.get(t.toAccountId);
     const note=String(t.note||''); let value=t.amount;
     if(t.type==='adjust'){
       value=balances.get(a.id)+t.amount; balances.set(a.id,value);adjustments++;
     } else if(t.type==='income'){balances.set(a.id,balances.get(a.id)+t.amount);}
     else {balances.set(a.id,balances.get(a.id)-t.amount);if(t.type==='transfer')balances.set(to.id,balances.get(to.id)+t.amount);}
     const group={income:'旧账收入',expense:'旧账支出',transfer:'旧账调拨',adjust:''}[t.type];
     const sub=t.type==='adjust'?'':(t.type==='transfer'?'账户调拨':(cat?.name||'旧账未分类'));
     rows.push(mk(stamp,type[t.type],group,sub,a.name,value,to?.name,note));
   }
   const warnings=[];
   if(s.accounts.some(a=>a.archived))warnings.push('归档状态不在流水 CSV 中；在新版手动归档。');
   if(s.accounts.some(a=>(a.valuations||[]).length||a.marketValue!=null))warnings.push('投资估值保留在原 JSON 和三池核对里；流水 CSV 只按成本口径迁移，不会把涨跌写成收入。');
   if(s.goals.length||s.accounts.some(a=>a.poolLinks?.length))warnings.push('目标与多池关联保留在原 JSON／三池工具中，不冒充 ezBookkeeping 原生字段。');
   warnings.push('账户类型、原始记录 ID 不属于该 TSV 格式；历史流水按北京时间日期排序，并用合成时刻保证同日顺序。只在新建的空白测试账户里导入一次。');
   if(s.transactions.some(t=>/[\t\r\n]/.test(t.note||'')))warnings.push('TSV 内备注的换行、制表符转为空格；原 JSON 保留原文。');
   return {tsv:rows.map(r=>r.map(tsvCell).join('\t')).join('\n')+'\n',openings:opening,adjustments,count:s.transactions.length,warnings,balances:Object.fromEntries(balances)};
 }
 return {validate,toTsv};
})();
if(typeof module!=='undefined')module.exports=ArwooMigration;
