// The top-level names and order follow arwoo-finance server.js at d4c36e1.
const catalog=[
  [2,'餐饮','日常餐饮'],[2,'交通','日常交通'],[2,'购物','商品购物'],[2,'居住','房租','水电网费'],
  [2,'日用','超市采购'],[2,'娱乐','电影与演出','运动'],[2,'医疗','就医购药'],[2,'教育','学习费用'],
  [2,'通讯','通讯费用'],[2,'人情往来','礼金往来'],[2,'旅行','旅行开销'],[2,'其他','其他支出'],
  [1,'工资','月度工资'],[1,'奖金','项目奖金'],[1,'投资理财收益','存款利息'],[1,'副业','副业收入'],
  [1,'红包','收到红包'],[1,'报销','费用报销'],[1,'其他','其他收入']
];
const oldDemo=[
  [2,'日常消费','餐饮','餐饮','日常餐饮',['午餐','周末晚餐','咖啡','早午餐','工作午餐','面馆','食堂套餐']],
  [2,'出行','交通','交通','日常交通',['高铁票','通勤打车','地铁通勤']],
  [2,'日常消费','超市采购','日用','超市采购',['周末采购']],
  [2,'休闲','电影与演出','娱乐','电影与演出',['周五电影']],
  [2,'健康','运动','娱乐','运动',['游泳训练']],
  [1,'劳动收入','工资','工资','月度工资',['工资到账','月度工资']],
  [1,'劳动收入','奖金','奖金','项目奖金',['项目奖金']],
  [1,'理财收入','存款利息','投资理财收益','存款利息',['存款结息']]
];
export async function configureCategories(){
  const user=JSON.parse(localStorage.getItem('ebk_user_info')).username;
  const ns='arwoo.v1.'+user+'.',marker=ns+'categories.d4c36e1';
  if(localStorage.getItem(marker))return;
  async function api(path,body){
    const res=await fetch('/api/v1/'+path+'.json',{method:body?'POST':'GET',headers:{Authorization:'Bearer '+localStorage.getItem('ebk_user_token'),'Content-Type':'application/json','X-Timezone-Offset':String(-new Date().getTimezoneOffset())},body:body?JSON.stringify(body):undefined});
    const data=await res.json();if(!data.success)throw Error(data.errorMessage);return data.result;
  }
  const tree=await api('transaction/categories/list');
  for(const [type,name,...children] of catalog){
    const groups=tree[type]??=[];
    const create=(label,parentId)=>api('transaction/categories/add',{name:label,parentId,type,icon:'1',iconType:0,color:type===1?'587767':'86715D',clientSessionId:crypto.randomUUID()});
    let group=groups.find(c=>c.name===name);
    if(!group){group=await create(name,'0');groups.push(group)}
    const items=group.subCategories??=[];
    for(const label of children)if(!items.some(c=>c.name===label))items.push(await create(label,group.id));
  }
  if(localStorage.getItem(ns+'demo')){
    const rows=await api('transactions/list/all');
    const childId=(type,parent,child)=>tree[type]?.find(c=>c.name===parent)?.subCategories?.find(c=>c.name===child)?.id;
    for(const [type,oldGroup,oldChild,group,child,labels] of oldDemo){
      const from=childId(type,oldGroup,oldChild),to=childId(type,group,child);
      if(!from||!to)continue;
      const ids=rows.filter(t=>t.type===type+1&&t.categoryId===from&&/^模拟 · /.test(t.comment)&&labels.includes(t.comment.replace(/^模拟 · (?:\d{4}-\d\d-\d\d )?/,''))).map(t=>t.id);
      for(let i=0;i<ids.length;i+=25)await api('transactions/batch_update/category',{transactionIds:ids.slice(i,i+25),categoryId:to});
    }
  }
  localStorage.setItem(marker,'1');
}
