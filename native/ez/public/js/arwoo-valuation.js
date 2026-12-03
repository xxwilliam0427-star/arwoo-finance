import {en as ref} from './vendor-common-Dbangoiq.js';
const version=ref(0);
let flowUser='',dayFlows=null,fetchSequence=0;
const identity=()=>JSON.parse(localStorage.getItem('ebk_user_info')||'{}').username;
const prefix=user=>'arwoo.v1.'+user+'.valuations.';
export const today=()=>new Date().toLocaleDateString('sv-SE');
function records(user){return JSON.parse(localStorage.getItem(prefix(user))||'{}')}
export function history(accountId){void version.value;return records(identity())[accountId]||[]}
function sum(map,date){
  let earlier=0,onDate=0;
  for(const [day,amount] of map||[]){if(day<date)earlier+=amount;else if(day===date)onDate+=amount}
  return {earlier,onDate};
}
export function profit(accountId,snapshot){
  void version.value;
  if(!snapshot)return 0;
  const baseline=flowUser===identity()&&dayFlows?sum(dayFlows.get(accountId),snapshot.date).earlier+snapshot.flowOnDate:snapshot.costAtSave;
  return snapshot.value-baseline;
}
export function marketBalance(account){
  const last=history(account.id).at(-1);
  return last?(BigInt(account.balance)+BigInt(profit(account.id,last))).toString():account.balance;
}
async function fetchFlows(user){
  const res=await fetch('/api/v1/transactions/list/all.json?trim_account=true&trim_category=true&trim_tag=true',{headers:{Authorization:'Bearer '+localStorage.getItem('ebk_user_token'),'X-Timezone-Offset':String(-new Date().getTimezoneOffset())}});
  const data=await res.json();if(!data.success||identity()!==user)throw Error(data.errorMessage||'账本已切换');
  const maps=new Map(),seen=new Set();
  function add(id,date,amount){if(!maps.has(id))maps.set(id,new Map());const days=maps.get(id);days.set(date,(days.get(date)||0)+amount)}
  for(const tx of data.result){
    if(seen.has(tx.id))continue;seen.add(tx.id);
    const date=new Date((tx.time+60*tx.utcOffset)*1000).toISOString().slice(0,10);
    add(tx.sourceAccountId,date,tx.type===3||tx.type===4?-tx.sourceAmount:tx.sourceAmount);
    if(tx.type===4)add(tx.destinationAccountId,date,tx.destinationAmount);
  }
  return maps;
}
export async function refreshValuations(){
  const user=identity();if(!user||!localStorage.getItem(prefix(user)))return;
  const seq=++fetchSequence,maps=await fetchFlows(user);
  if(seq===fetchSequence){flowUser=user;dayFlows=maps;version.value++}
}
export async function storeValuation(user,accountId,date,input){
  if(!/^\d{4}-\d\d-\d\d$/.test(date)||date>today()||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)throw Error('请选择今天或更早的估值日期');
  const value=String(input).trim();
  if(!/^\d{1,12}(\.\d{1,2})?$/.test(value))throw Error('请输入非负市值，最多两位小数');
  await navigator.locks.request(prefix(user),async()=>{
    const seq=++fetchSequence,maps=await fetchFlows(user);
    const all=records(user),list=all[accountId]||[],{earlier,onDate}=sum(maps.get(accountId),date);
    const snapshot={date,value:Math.round(Number(value)*100),flowOnDate:onDate,costAtSave:earlier+onDate};
    all[accountId]=[...list.filter(v=>v.date!==date),snapshot].sort((a,b)=>a.date.localeCompare(b.date));
    localStorage.setItem(prefix(user),JSON.stringify(all));
    if(seq===fetchSequence){flowUser=user;dayFlows=maps}version.value++;
  });
}
window.addEventListener('storage',e=>{if(e.key===prefix(identity())){version.value++;refreshValuations().catch(()=>{})}});
