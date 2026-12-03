export async function seedDemo(){
  const user=JSON.parse(localStorage.getItem('ebk_user_info')).username;
  const ns='arwoo.v1.'+user+'.';
  const marker=ns+'demo';
  async function api(path,body){
    const res=await fetch('/api/v1/'+path+'.json',{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:'Bearer '+localStorage.getItem('ebk_user_token'),'X-Timezone-Offset':String(-new Date().getTimezoneOffset())},body:body?JSON.stringify(body):undefined});
    const data=await res.json();if(!data.success)throw Error(data.errorMessage);return data.result;
  }
  if(localStorage.getItem(marker)==='expanded')return;
  if(localStorage.getItem(marker)==='done'){await expandDemo(api,ns);localStorage.setItem(marker,'expanded');return}
  const accounts=await api('accounts/list');
  if(!localStorage.getItem(marker)&&accounts.length)return;
  localStorage.setItem(marker,'started');
  const defs=[['日常钱包',180000,[0],1,'1'],['工资卡',1250000,[0,1],2,'100'],['旅行储蓄',560000,[1],8,'100'],['长期投资',3200000,[2],7,'800']];
  const now=new Date(),start=new Date(now.getFullYear(),now.getMonth()-1,1);
  const ids=[];
  for(const [name,balance,links,category,icon] of defs){
    const a=accounts.find(x=>x.name===name)||await api('accounts/add',{name,category,type:1,currency:'CNY',balance:String(balance),balanceTime:+start/1000,icon,iconType:0,color:'336653',clientSessionId:crypto.randomUUID()});
    ids.push(a.id);for(const i of links)localStorage.setItem(ns+a.id+'.'+i,'1');
  }
  const cats=await api('transaction/categories/list');
  async function category(type,group,child){
    const create=(name,parentId)=>api('transaction/categories/add',{name,parentId,type,icon:'1',iconType:0,color:'617d70',clientSessionId:crypto.randomUUID()});
    const parent=(cats[type]||[]).find(c=>c.name===group)||await create(group,'0');
    return (parent.subCategories||[]).find(c=>c.name===child)||await create(child,parent.id);
  }
  const food=await category(2,'餐饮','日常餐饮'),trip=await category(2,'交通','日常交通'),pay=await category(1,'工资','月度工资'),transfer=await category(3,'账户往来','内部划拨');
  const rows=[[2,1,0,960000,pay,'工资到账'],[3,0,0,3850,food,'午餐'],[3,1,0,18800,trip,'高铁票'],[3,0,0,6800,food,'周末晚餐'],[4,1,2,80000,transfer,'转入旅行储蓄'],[3,0,0,2200,food,'咖啡'],[3,0,0,3200,trip,'通勤打车'],[3,0,0,4860,food,'早午餐']];
  const prior=await api('transactions/list/all');
  const seen=new Set((Array.isArray(prior)?prior:prior.items||[]).map(t=>t.comment));
  for(const [i,[type,from,to,amount,cat,title]] of rows.entries()){
    const comment='模拟 · '+title;if(seen.has(comment))continue;
    const time=Math.floor((+now-((rows.length-1-i)*8*3600000)-60000)/1000);
    await api('transactions/add',{type,categoryId:cat.id,time,utcOffset:-now.getTimezoneOffset(),sourceAccountId:ids[from],destinationAccountId:type===4?ids[to]:'0',sourceAmount:amount,destinationAmount:type===4?amount:0,tagIds:[],pictureIds:[],hideAmount:false,comment,clientSessionId:crypto.randomUUID()});
  }
  localStorage.setItem(marker,'done');
  await expandDemo(api,ns);localStorage.setItem(marker,'expanded');
}


async function expandDemo(api,ns){
  const anchorKey=ns+'demo-history-end';
  if(!localStorage.getItem(anchorKey))localStorage.setItem(anchorKey,new Date().toLocaleDateString('sv-SE'));
  const end=new Date(localStorage.getItem(anchorKey)+'T00:00:00');
  const start=new Date(end.getFullYear(),end.getMonth()-5,1);
  const existing=await api('accounts/list');
  async function addAccount(name,category,icon,balance,pool){
    let a=existing.find(x=>x.name===name);
    if(!a){
      a=await api('accounts/add',{name,category,type:1,currency:'CNY',icon,iconType:0,color:'527763',balance:String(balance),balanceTime:Math.floor(+start/1000)-86400,clientSessionId:crypto.randomUUID()});
      if(pool!==null)localStorage.setItem(ns+a.id+'.'+pool,'1');
    }
    return a.id;
  }
  const daily=await addAccount('模拟 · 生活银行卡',2,'100',860000,0);
  const credit=await addAccount('模拟 · 消费信用卡',3,'100',-186000,null);
  const loan=await addAccount('模拟 · 装修借款',5,'600',-1800000,null);
  const fund=await addAccount('模拟 · 指数定投',7,'800',400000,2);
  const catMap=await api('transaction/categories/list');
  const cats={};
  for(const [key,type,group,name] of [
    ['meal',2,'餐饮','日常餐饮'],['groceries',2,'日用','超市采购'],['transport',2,'交通','日常交通'],['rent',2,'居住','房租'],['power',2,'居住','水电网费'],['fun',2,'娱乐','电影与演出'],['health',2,'娱乐','运动'],['pay',1,'工资','月度工资'],['bonus',1,'奖金','项目奖金'],['interest',1,'投资理财收益','存款利息'],['transfer',3,'账户往来','内部划拨']]){
    const create=(name,parentId)=>api('transaction/categories/add',{name,parentId,type,icon:'1',iconType:0,color:'617d70',clientSessionId:crypto.randomUUID()});
    const groups=catMap[type]??=[];let parent=groups.find(c=>c.name===group);
    if(!parent){parent=await create(group,'0');groups.push(parent)}
    const children=parent.subCategories??=[];let child=children.find(c=>c.name===name);
    if(!child){child=await create(name,parent.id);children.push(child)}
    cats[key]=child.id;
  }
  const prev=await api('transactions/list/all');const seen=new Set((Array.isArray(prev)?prev:prev.items).map(x=>x.comment));
  const pending=[];
  function add(date,hour,type,from,to,cents,category,label){
    const dateText=date.toLocaleDateString('sv-SE');
    const comment='模拟 · '+dateText+' '+label;if(seen.has(comment))return;
    const t=new Date(date);t.setHours(hour,10);
    pending.push({type,categoryId:cats[category],time:Math.min(Math.floor(+t/1000),Math.floor(Date.now()/1000)-2),utcOffset:-t.getTimezoneOffset(),sourceAccountId:from,destinationAccountId:to||'0',sourceAmount:cents,destinationAmount:to?cents:0,tagIds:[],pictureIds:[],comment,clientSessionId:crypto.randomUUID()});
  }
  for(let day=new Date(start),i=0;day<=end;day.setDate(day.getDate()+1),i++){
    const d=day.getDate(),w=day.getDay();
    if(w!==0&&w!==6){add(day,12,3,daily,null,1800+(i*137)%3300,'meal',['工作午餐','面馆','食堂套餐'][i%3]);if(i%3===0)add(day,8,3,daily,null,400+i%11*100,'transport','地铁通勤')}
    if(w===6)add(day,16,3,credit,null,8000+i*117%19500,'groceries','周末采购');
    if(w===5&&i%2===0)add(day,19,3,credit,null,6800+i%5*1200,'fun','周五电影');
    if(d===1)add(day,9,2,daily,null,1160000,'pay','月度工资');
    if(d===2)add(day,10,3,daily,null,320000,'rent','月租');
    if(d===6)add(day,9,4,daily,credit,110000,'transfer','信用卡还款');
    if(d===10)add(day,10,3,daily,null,14800+i%30*100,'power','水电宽带');
    if(d===12)add(day,10,4,daily,loan,125000,'transfer','偿还装修借款本金');
    if(d===15)add(day,10,4,daily,fund,90000,'transfer','月度定投');
    if(d===18)add(day,18,3,credit,null,18900,'health','游泳训练');
    if(d===20&&day.getMonth()%3===2)add(day,11,2,daily,null,260000,'bonus','项目奖金');
    if(d===26)add(day,10,2,daily,null,2180+i*3,'interest','存款结息');
  }
  let batch=[];
  async function flush(){if(batch.length){await api('transactions/add_batch',{transactions:batch});batch=[]}}
  for(const tx of pending){if(tx.type===4){await flush();await api('transactions/add',tx)}else{batch.push(tx);if(batch.length===10)await flush()}}
  await flush();
}

