import {en as ref,dt as h,ft as define,Nt as resolve} from './vendor-common-Dbangoiq.js';
import {arwooNativeApi as api} from './common-DAxP63vX.js?v=3a287b202502';
const pools=['日常现金池','中短期目标池','长期金鹅池'];
function element(tag,text,parent){
  const node=document.createElement(tag);
  node.textContent=text;
  parent.append(node);
  return node;
}
async function result(request){
  const {data}=await request;
  if(!data.success) throw Error(data.errorMessage || '请求失败');
  return data.result;
}
const opened=ref(false);
const panel=document.createElement('div');
export const mobileDialog=define({
  setup(){
    const popup=resolve('f7-popup'),page=resolve('f7-page'),bar=resolve('f7-navbar'),left=resolve('f7-nav-left'),link=resolve('f7-link'),title=resolve('f7-nav-title'),block=resolve('f7-block');
    const fab=resolve('f7-fab'),icon=resolve('f7-icon');
    return ()=>[h(fab,{position:'right-bottom',text:'三池与收图','aria-label':'三池与收图',onClick:openPanel,style:{zIndex:5001,bottom:'calc(68px + env(safe-area-inset-bottom))'}},()=>h(icon,{f7:'tray'})),h(popup,{push:true,swipeToClose:true,opened:opened.value,'onPopup:closed':()=>{opened.value=false}},()=>h(page,null,()=>[
      h(bar,{outline:false},()=>[h(left,null,()=>h(link,{popupClose:true,iconF7:'xmark','aria-label':'关闭'})),h(title,{title:'三池与收图'})]),
      h(block,null,()=>h('div',{ref:el=>{if(el&&panel.parentNode!==el)el.append(panel)}}))
    ]))];
  }
});
async function openPanel(){
  reviewDraft=null;inboxWindow=null;panel.replaceChildren();opened.value=true;  try {
    const profile=await result(api.getProfile());
    if(!profile.username) throw Error('请先登录');
    const namespace='arwoo.v1.'+profile.username+'.';
    const roots=await result(api.getAllAccounts({visibleOnly:false}));
    const accounts=[...new Map(roots.flatMap(a=>a.subAccounts??[a]).map(a=>[a.id,a])).values()];
    element('h3','账户池',panel);
    const summary=element('p','',panel);
    const totals=pools.map(()=>new Map());
    const table=element('table','',panel);
    const head=element('tr','',table);
    for(const title of ['账户','成本余额',...pools])element('th',title,head);
    function format(map){return [...map].map(([currency,value])=>currency+' '+(value<0n?'-':'')+(abs(value)/100n)+'.'+String(abs(value)%100n).padStart(2,'0')).join(' / ')||'0.00'}
    function abs(value){return value<0n?-value:value}
    function add(map,a){map.set(a.currency,(map.get(a.currency)||0n)+BigInt(a.balance))}
    function refresh(){
      const assets=new Map();
      totals.forEach(m=>m.clear());
      for(const a of accounts){
        if(a.isAsset)add(assets,a);
        pools.forEach((_,i)=>{if(localStorage.getItem(namespace+a.id+'.'+i))add(totals[i],a)});
      }
      summary.textContent='总资产 '+format(assets)+' ｜ '+pools.map((p,i)=>p+' '+format(totals[i])).join(' ｜ ');
    }
    for(const a of accounts){
      const row=element('tr','',table);
      element('td',a.name+(a.hidden?'（已隐藏）':''),row);
      element('td',format(new Map([[a.currency,BigInt(a.balance)]])),row);
      pools.forEach((p,i)=>{
        const box=element('input','',element('td','',row));
        box.type='checkbox'; box.ariaLabel=a.name+' '+p;
        const key=namespace+a.id+'.'+i;
        box.checked=!!localStorage.getItem(key);
        box.onchange=()=>{if(box.checked)localStorage.setItem(key,'1');else localStorage.removeItem(key);refresh()};
      });
    }
    refresh();
    element('p','池关联保存在此浏览器。重新打开面板可刷新原生余额。',panel);
    const link=element('a','打开飞书收图与本地 OCR 工作台',panel);
    link.href='http://127.0.0.1:18787/#import';link.onclick=e=>{e.preventDefault();inboxWindow=window.open(link.href,'arwoo_local_inbox')};
    receiptInput(accounts,namespace);
  }catch(error){element('p','请登录后重试。'+(error.message||''),panel)}
};
let inboxWindow,reviewDraft;
window.addEventListener('message',event=>{
  if(!opened.value||event.origin!=='http://127.0.0.1:18787'||event.source!==inboxWindow||event.data?.format!=='arwoo-reviewed-1')return;
  reviewDraft?.(event.data);
});
function receiptInput(accounts,ns){
  const label=element('label','打开截图核对单 ',panel);
  const input=element('input','',label);input.type='file';input.accept='.json';
  input.onchange=async()=>{try{await reviewDraft(JSON.parse(await input.files[0].text()))}catch(e){element('p',e.message,panel)}};
  reviewDraft=async draft=>{
    try{
      
      if(draft.format!=='arwoo-reviewed-1'||!Array.isArray(draft.receipts))throw Error('核对单格式错误');
      const cats=await result(api.getAllTransactionCategories());
      for(const r of draft.receipts){
        if(!/^[0-9a-f]{64}$/.test(r.imageId)||!['income','expense'].includes(r.type))throw Error('核对项无效');
        const row=element('fieldset','',panel);
        element('legend',r.type==='income'?'收入':'支出',row);
        const date=element('input','',row);date.type='date';date.value=r.date;
        const amount=element('input','',row);amount.value=r.amount;amount.ariaLabel='金额（元）';
        const note=element('input','',row);note.value=r.note;note.ariaLabel='备注';
        function select(title,options){
          const list=element('select','',row);element('option',title,list).value='';
          for(const a of options)element('option',a.name,list).value=a.id;
          return list;
        }
        const account=select('选择人民币账户',accounts.filter(a=>!a.hidden&&a.currency==='CNY'));
        const income=r.type==='income';
        const category=select('选择分类',(cats[income?1:2]||[]).filter(c=>!c.hidden).flatMap(c=>(c.subCategories||[]).filter(x=>!x.hidden).map(x=>({...x,name:c.name+' / '+x.name}))));
        const key=ns+'receipt.'+r.imageId;
        const submit=element('button','确认入原生账本',row);
        const status=element('span','',row);
        function restore(){const state=localStorage.getItem(key);submit.disabled=!!state;status.textContent=state==='posted'?' 已入账':state?' 请在原生流水中核实上次提交结果':''}
        restore();
        submit.onclick=()=>navigator.locks.request(key,async()=>{
          if(localStorage.getItem(key)){restore();return}
          const time=new Date(date.value+'T12:00:00');
          if(!account.value||!category.value||!Number.isFinite(+time)||!/^\d{1,10}(\.\d{1,2})?$/.test(amount.value)||Number(amount.value)<=0){status.textContent='请核对日期、金额、账户和分类';return}
          submit.disabled=true;
          localStorage.setItem(key,'pending');
          try{
            const current=await result(api.getProfile());
            if('arwoo.v1.'+current.username+'.'!==ns){localStorage.removeItem(key);throw Error('登录账户已改变，请关闭并重新打开面板')}
            await result(api.addTransaction({type:income?2:3,categoryId:category.value,time:Math.floor(+time/1000),utcOffset:-time.getTimezoneOffset(),sourceAccountId:account.value,destinationAccountId:'0',sourceAmount:Math.round(Number(amount.value)*100),destinationAmount:0,hideAmount:false,tagIds:[],pictureIds:[],comment:note.value,clientSessionId:r.imageId.slice(0,32)}));
            localStorage.setItem(key,'posted');restore();
          }catch(e){
            if(e.response?.data?.success===false)localStorage.removeItem(key);
            restore();status.textContent+=' '+(e.response?.data?.errorMessage||e.message||'请核对流水');
          }
        });
      }
    }catch(error){element('p',error.message,panel)}
  };
}




