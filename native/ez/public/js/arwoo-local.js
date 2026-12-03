const root='http://127.0.0.1:18888';
const identityKey='arwoo.local.identity.v1';
async function request(path,body){
  const r=await fetch(root+'/api/'+path+'.json',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await r.json();
  if(!data.success)throw Error(data.errorMessage);
  return data.result;
}
async function session(){
  let id=JSON.parse(localStorage.getItem(identityKey));
  if(!id){
    id={username:'local'+crypto.randomUUID().replaceAll('-','').slice(0,12),password:crypto.randomUUID()};
    localStorage.setItem(identityKey,JSON.stringify(id));
  }
  const credentials={username:id.username,password:id.password};
  let result;
  if(!id.created){
    try{
      result=await request('register',{...credentials,email:id.username+'@example.invalid',nickname:'本地账本',language:'zh-Hans',defaultCurrency:'CNY',firstDayOfWeek:1,expenseAmountColor:0,incomeAmountColor:0,categories:[]});
    }catch(registerError){
      try{result=await request('authorize',{loginName:id.username,password:id.password})}catch{throw registerError}
    }
    localStorage.setItem(identityKey,JSON.stringify({...id,created:true}));
  }else{
    const current=localStorage.getItem('ebk_user_token');
    if(current){
      const r=await fetch(root+'/api/v1/users/profile/get.json',{headers:{Authorization:'Bearer '+current,'X-Timezone-Offset':String(-new Date().getTimezoneOffset())}});
      const d=await r.json();
      if(d.success&&d.result.username===id.username)return;
    }
    result=await request('authorize',{loginName:id.username,password:id.password});
  }
  localStorage.setItem('ebk_user_info',JSON.stringify(result.user));
  localStorage.setItem('ebk_user_token',result.token);
}
async function start(){
  if(location.origin!==root)throw Error('请使用本机试用地址');
  await navigator.locks.request(identityKey,session);
  if(/^#\/(login|signup|register)(\/|$|\?)/.test(location.hash))history.replaceState(null,'',location.pathname);
  await navigator.locks.request('arwoo-category-setup',async()=>{const {configureCategories}=await import('./arwoo-categories.js?v=0cf5be43a17c');await configureCategories()});
  if(new URLSearchParams(location.search).has('demo'))await navigator.locks.request('arwoo-demo',async()=>{const {seedDemo}=await import('./arwoo-demo.js?v=69ae67ebcdf1');await seedDemo()});
  await import(location.pathname.includes('mobile')?'./mobile-DYddoIXG.js?v=c7721c6d89f0':'./desktop-BgHv9pjQ.js?v=ef53826156a9');
}
start().catch(e=>{document.getElementById('app').textContent='本地账本打开失败。'+e.message});



