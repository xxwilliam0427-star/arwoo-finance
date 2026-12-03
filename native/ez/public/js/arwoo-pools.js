import {showForm} from './arwoo-widgets.js?v=6c405d47cece';
import {arwooNativeApi as api} from './common-DAxP63vX.js?v=3a287b202502';

function element(tag,text,parent,cls){
  const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;parent.append(n);return n;
}
async function result(request){
  const {data}=await request;if(!data.success)throw Error(data.errorMessage);return data.result;
}
async function state(){
  const [profile,roots]=await Promise.all([result(api.getProfile()),result(api.getAllAccounts({visibleOnly:false}))]);
  return {accounts:[...new Map(roots.flatMap(a=>a.subAccounts??[a]).map(a=>[a.id,a])).values()],ns:'arwoo.v1.'+profile.username+'.'};
}
function money(n,c='CNY'){return new Intl.NumberFormat('zh-CN',{style:'currency',currency:c}).format(Number(n)/100)}
async function inbox(host){
  const [{openInbox},ledger]=await Promise.all([import('./arwoo-inbox.js?v=60aa19fc3904'),state()]);
  if(host.isConnected)await openInbox(host,ledger,api);
}
export async function accountAction(kind){
  const transfer=kind==='账户划拨';
  const {accounts}=await state();const usable=accounts.filter(a=>!a.hidden);
  const choices=list=>list.map(a=>({title:a.name+' · '+money(a.balance,a.currency),value:a.id}));
  const dests=v=>choices(usable.filter(a=>a.id!==v.source&&a.currency===usable.find(x=>x.id===v.source)?.currency));
  const values={source:usable[0]?.id,amount:'',note:''};values.dest=dests(values)[0]?.value;
  const fields=[{key:'source',label:transfer?'转出账户':'校准账户',items:()=>choices(usable),change:v=>{v.dest=dests(v)[0]?.value}}];
  if(transfer){
    const cats=await result(api.getAllTransactionCategories());
    const options=(cats[3]||[]).filter(c=>!c.hidden).flatMap(c=>(c.subCategories||[]).filter(x=>!x.hidden).map(x=>({title:c.name+' / '+x.name,value:x.id})));
    values.cat=options[0]?.value;fields.push({key:'dest',label:'转入账户',items:dests},{key:'cat',label:'划拨分类',items:()=>options});
  }
  fields.push({key:'amount',label:transfer?'划拨金额':'正确的期初余额'},{key:'note',label:'备注'});
  const session=crypto.randomUUID();
  showForm({title:kind,submit:'保存'+kind,values,fields,help:transfer?'':'校正期初余额。期初至今的余额随之调整，收支统计保持原值。',save:async v=>{        const value=v.amount.trim();if(!/^-?\d{1,10}(\.\d{1,2})?$/.test(value))throw Error('请输入有效金额，最多两位小数');
        const cents=Math.round(Number(value)*100);
        if(!v.source)throw Error('请选择账户');
        const tx={type:transfer?4:1,categoryId:transfer?v.cat:'0',sourceAccountId:v.source,destinationAccountId:transfer?v.dest:'0',sourceAmount:cents,destinationAmount:transfer?cents:0,comment:v.note,utcOffset:-new Date().getTimezoneOffset(),time:Math.floor(Date.now()/1000),tagIds:[],pictureIds:[],hideAmount:false,clientSessionId:session};
        if(transfer){
          if(!v.dest||!v.cat||cents<=0)throw Error('请选择同币种转入账户和划拨分类，并填写正数金额');
          await result(api.addTransaction(tx));
        }else{
          const response=await fetch('/api/v1/transactions/list/all.json?account_ids='+encodeURIComponent(v.source),{headers:{Authorization:'Bearer '+localStorage.getItem('ebk_user_token'),'X-Timezone-Offset':String(-new Date().getTimezoneOffset())}});
          const payload=await response.json();if(!payload.success)throw Error(payload.errorMessage);
          const rows=Array.isArray(payload.result)?payload.result:payload.result.items;
          const opening=rows.find(t=>t.type===1&&t.sourceAccountId===v.source);
          if(opening){await result(api.modifyTransaction({...tx,id:opening.id,time:opening.time,utcOffset:opening.utcOffset,comment:v.note||opening.comment,tagIds:opening.tagIds||[],pictureIds:(opening.pictures||[]).map(p=>p.id),hideAmount:opening.hideAmount,geoLocation:opening.geoLocation}))}
          else if(!rows.length)await result(api.addTransaction(tx));
          else throw Error('此账户已有流水且没有期初校准记录，原生账本无法补建期初记录。');
        }
location.reload();
  }});
}
function errorText(e){return e.response?.data?.errorMessage||e.message}
function mount(){

  const isInbox=location.hash.startsWith('#/feishu');
  {
    const grid=document.querySelector('.overview-dashboard');
    if(grid){
      grid.classList.toggle('ar-off',isInbox);
      const old=document.getElementById('ar-inbox');
      if(isInbox&&!old){const section=document.createElement('section');section.id='ar-inbox';grid.before(section);inbox(section).catch(e=>element('p',errorText(e),section))}
      if(!isInbox&&old)old.remove();
    }
  }
}
let scheduled=false;
function schedule(){if(!scheduled){scheduled=true;requestAnimationFrame(()=>{scheduled=false;mount()})}}
new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true});
window.addEventListener('hashchange',schedule);schedule();



