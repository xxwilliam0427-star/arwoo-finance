import {marketBalance,history,profit,today,storeValuation} from './arwoo-valuation.js?v=e20142f82aca';
import {en as ref,dt as h,ft as define} from './vendor-common-Dbangoiq.js';
import {ai as VIcon,Zr as VAvatar,yr as VDialog,Br as VListItem,qr as VCheckbox,ni as VBtn,jr as VSelect,Mr as VTextField} from './vendor-desktop-CHTPeMY5.js';
const active=ref(null);
const revision=ref(0);
export function showForm(spec){active.value={...spec,error:'',busy:false}}
export const dialogHost=define({
  props:['layout'],
  setup(props){
    function close(){if(!active.value?.busy)active.value=null}
    async function save(){
      const form=active.value;if(form.busy)return;form.busy=true;form.error='';
      try{await form.save(form.values);active.value=null}catch(e){form.error=e.response?.data?.errorMessage||e.message}finally{form.busy=false}
    }
    return ()=>{
      const form=active.value;if(!form)return null;
      return h(VDialog,{modelValue:true,width:540,persistent:form.busy,'onUpdate:modelValue':v=>{if(!v)close()}},{default:()=>h(props.layout,{title:form.title,cancelButtonTitle:'关闭',disabled:form.busy,onCancel:close},{
        toolbar:form.save?()=>h(VBtn,{class:'mx-2',density:'comfortable',variant:'outlined',loading:form.busy,onClick:save},()=>form.submit||'保存'):undefined,
        content:()=>[form.help?h('p',{class:'text-body-medium mb-4'},form.help):null,...form.fields.map(f=>{
          const choices=f.items?.(form.values);
          return h(choices?VSelect:f.check?VCheckbox:VTextField,{key:f.key,label:f.label,modelValue:form.values[f.key],items:choices,type:f.type,placeholder:f.placeholder,disabled:form.busy,density:'comfortable',hideDetails:'auto',class:'mb-2','onUpdate:modelValue':v=>{form.values[f.key]=v;f.change?.(form.values)}});
        }),form.extra?.(form.values),form.error?h('p',{class:'text-error',role:'alert'},form.error):null]
      })});
    };
  }
});
const pools=['日常现金池','中短期目标池','长期金鹅池'];
function format(cents,currency){return new Intl.NumberFormat('zh-CN',{style:'currency',currency}).format(Number(cents)/100)}
export function poolLayout(widgets,editing){
  const sorted=[...widgets].sort((a,b)=>a.y-b.y||a.x-b.x||a.id.localeCompare(b.id));
  if(editing)return sorted;
  const asset=sorted.find(w=>w.type==='asset-summary');
  let row=asset?asset.y+asset.h:0;
  for(const w of sorted)if(w.y<row&&w.y+w.h>row)row=w.y+w.h;
  const later=sorted.filter(w=>w.y>=row);
  return [...sorted.filter(w=>w.y<row),{id:'arwoo-pools',type:'arwoo-pools',x:0,y:row,w:12,h:2},...later.map(w=>({...w,y:w.y+2}))];
}
export function poolMetrics(roots,visible){
  void revision.value;
  const user=JSON.parse(localStorage.getItem('ebk_user_info')||'{}').username;
  const accounts=[...new Map((roots||[]).flatMap(a=>a.subAccounts??[a]).map(a=>[a.id,a])).values()];
  return h('div',{class:'asset-summary-widget__metrics arwoo-pool-metrics'},pools.map((title,index)=>{
    const key=a=>'arwoo.v1.'+user+'.'+a.id+'.'+index;
    const totals=new Map();
    for(const a of accounts)if(localStorage.getItem(key(a)))totals.set(a.currency,(totals.get(a.currency)||0n)+BigInt(marketBalance(a)));
    const gains=new Map();if(index===2&&visible)for(const a of accounts){const last=history(a.id).at(-1);if(last&&localStorage.getItem(key(a)))gains.set(a.currency,(gains.get(a.currency)||0)+profit(a.id,last))}
    const amount=visible?([...totals].map(([c,n])=>format(n,c)).join(' / ')||'¥0.00'):'***';
    return h(VListItem,{key:title,title,subtitle:amount+(gains.size?("　盈亏 "+[...gains].map(([c,n])=>format(n,c)).join(" / ")):""),rounded:true,density:'comfortable',onClick:()=>{
      showForm({title,help:'选择关联账户。共用账户在总资产中只计一次。',values:Object.fromEntries(accounts.map(a=>[a.id,!!localStorage.getItem(key(a))])),fields:accounts.map(a=>({key:a.id,label:a.name+(a.hidden?'（已隐藏）':''),check:true,change:values=>{if(values[a.id])localStorage.setItem(key(a),'1');else localStorage.removeItem(key(a));revision.value++}}))});
    }},{prepend:()=>h(VAvatar,{size:40,rounded:'lg',color:['primary','info','secondary'][index],variant:'tonal'},()=>h(VIcon,{size:24,icon:[
      'M3 6h17v3h-6a3 3 0 0 0 0 6h6v3H3V6zm11 5h8v2h-8v-2zM2 4a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h19a1 1 0 0 0 1-1v-4h1V9h-1V5a1 1 0 0 0-1-1H2z',
      'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm0 3a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6z',
      'M3 4h2v15h16v2H3V4zm4 10 4-5 4 3 5-7 2 1-7 9-4-3-3 4z'][index]}))});
  }));
}

export function openValuation(roots){
  const user=JSON.parse(localStorage.getItem('ebk_user_info')||'{}').username;
  const accounts=(roots||[]).flatMap(a=>a.subAccounts??[a]).filter(a=>a.isAsset&&!a.hidden&&localStorage.getItem('arwoo.v1.'+user+'.'+a.id+'.2'));
  if(!accounts.length){showForm({title:'更新市值',help:'先点击长期金鹅池，选择需要估值的资产账户。',values:{},fields:[]});return}
  const values={account:accounts[0].id,date:today(),amount:''};
  function fill(v){const old=history(v.account).find(x=>x.date===v.date);v.amount=old?(old.value/100).toFixed(2):''}
  fill(values);
  showForm({title:'更新市值',submit:'保存市值',help:'填写投资账户在该日的总市值。同一账户同一天再次保存会更新当天记录。',values,
    fields:[{key:'account',label:'投资账户',items:()=>accounts.map(a=>({title:a.name+' · '+a.currency,value:a.id})),change:fill},
      {key:'date',label:'估值日期',type:'date',change:fill},{key:'amount',label:'账户总市值'}],
    extra:v=>{
      const a=accounts.find(a=>a.id===v.account);if(!a)return null;
      const list=history(a.id),recent=list.at(-1);
      return h('div',{class:'mt-4'},[
        h('p',{class:'text-body-medium'},'当前成本 '+format(a.balance,a.currency)+(recent?'　估算市值 '+format(marketBalance(a),a.currency):'')),
        list.length?h('details',{open:true},[h('summary',{class:'my-2'},'估值历史（'+list.length+'）'),
          ...[...list].reverse().map((s,i)=>{const previous=list[list.length-i-2],gain=profit(a.id,s);
            return h(VListItem,{key:s.date,title:s.date+'　'+format(s.value,a.currency),subtitle:'累计盈亏 '+format(gain,a.currency)+(previous?'　较上次 '+format(gain-profit(a.id,previous),a.currency):''),density:'compact'});
          })]):null
      ]);
    },
    save:v=>storeValuation(user,v.account,v.date,v.amount)
  });
}


