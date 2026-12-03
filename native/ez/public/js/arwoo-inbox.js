import {showForm} from './arwoo-widgets.js?v=6c405d47cece';
const service='http://127.0.0.1:18787';
function node(tag,text,parent,cls){
  const el=document.createElement(tag);if(text!==null)el.textContent=text;
  if(cls)el.className=cls;parent.append(el);return el;
}
function button(text,parent,fn,cls){
  const b=node('button',text,parent,cls);b.type='button';b.onclick=fn;return b;
}
function connect(host){
  const frame=node('iframe',null,host);frame.hidden=true;frame.title='本地 OCR 服务';frame.tabIndex=-1;
  const pending=new Map();
  function receive(e){
    if(e.origin!==service||e.source!==frame.contentWindow)return;
    const task=pending.get(e.data?.id);if(task)task(e.data);
  }
  window.addEventListener('message',receive);
  const ready=new Promise(resolve=>frame.onload=resolve);frame.src=service+'/inbox-service.html';
  return {
    request(action,arg){
      return new Promise((resolve,reject)=>{
        const id=crypto.randomUUID();
        const timer=setTimeout(()=>{pending.delete(id);reject(Error('本地收图服务未响应，请运行 START-INBOX.bat 后刷新'))},action==='ocr'?60000:6000);
        pending.set(id,d=>{clearTimeout(timer);pending.delete(id);d.error?reject(Error(d.error)):resolve(d.value)});
        ready.then(()=>{if(pending.has(id))frame.contentWindow?.postMessage({id,action,arg},service)});
      });
    },
    close(){window.removeEventListener('message',receive);for(const task of pending.values())task({error:'已离开收件箱'})}
  };
}
function database(ns){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(ns+'inbox',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('receipts',{keyPath:'id'});
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
}
function store(db,method,item){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('receipts',method==='getAll'?'readonly':'readwrite');
    const req=tx.objectStore('receipts')[method](...(item===undefined?[]:[item]));
    tx.oncomplete=()=>resolve(req.result);tx.onabort=()=>reject(tx.error);
  });
}
export async function openInbox(host,{accounts,ns},api){
  const db=await database(ns);
  const rows=(await store(db,'getAll')).sort((a,b)=>b.created-a.created);
  const bridge=connect(host);
  const head=node('header',null,host,'ri-head');
  const title=node('div',null,head);node('h1','飞书收图',title);
  const status=node('span','正在检查连接…',title,'ri-status');
  const actions=node('div',null,head,'ri-actions');
  button('连接设置',actions,async()=>{
    try{
      const config=await bridge.request('settings');
      showForm({title:'飞书连接设置',submit:'保存设置',values:{appId:config.appId||'',secret:'',enabled:config.enabled},
        fields:[{key:'appId',label:'App ID'},{key:'secret',label:'App Secret',type:'password',placeholder:config.hasSecret?'已保存，留空沿用':'仅保存在本机'},{key:'enabled',label:'启用机器人收图',check:true}],
        help:'在飞书自建应用中启用机器人，开通 im:message 和 im:resource 权限，以长连接订阅 im.message.receive_v1。',
        save:async v=>{if(v.enabled&&(!v.appId.trim()||(!config.hasSecret&&!v.secret.trim())))throw Error('请填写 App ID 和 App Secret');
          await bridge.request('configure',{appId:v.appId.trim(),secret:v.secret.trim(),enabled:v.enabled});poll()}});
    }catch(e){report(e)}
  },'ri-outline');  const picker=node('input',null,actions);picker.type='file';picker.multiple=true;picker.accept='image/*';picker.hidden=true;
  button('＋ 添加截图',actions,()=>picker.click(),'ri-primary');
  const alert=node('p','',host,'ri-alert');alert.setAttribute('role','status');
  const layout=node('div',null,host,'ri-layout'),side=node('aside',null,layout,'ri-side');
  const tabs=node('div',null,side,'ri-tabs'),list=node('div',null,side,'ri-list');
  const detail=node('div',null,layout,'ri-detail');
  let filter='open',selected,previewUrl,closed=false,polling=false;
  const stamp=new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit'});
  const localDate=()=>new Date().toLocaleDateString('sv-SE');
  const key=r=>ns+'receipt.'+r.id;
  const posted=r=>localStorage.getItem(key(r))==='posted';
  const save=r=>store(db,'put',r);
  function report(e){alert.textContent=e.message||String(e)}
  async function take(files,source){
    for(const file of files){
      if(!file.type.startsWith('image/')||file.size>15*1024*1024){report(Error('请选择 15 MB 以内的图片'));continue}
      const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
      const id=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
      let r=rows.find(x=>x.id===id);
      if(!r){
        r={id,blob:file,source,created:Date.now(),name:file.name||'飞书截图',date:localDate(),amount:'',note:'',type:'expense',account:'',category:''};
        await save(r);rows.unshift(r);
        if(!selected||source!=='飞书'){selected=id;filter=posted(r)?'posted':'open'}
        draw();if(!posted(r))await recognize(r);
      }else if(source!=='飞书'){selected=id;filter=posted(r)?'posted':'open';draw();alert.textContent='这张截图已在收件箱中。'}
    }
  }
  async function recognize(r,retry=false){
    if(r.busy)return;r.busy=true;draw();
    try{
      const parsed=await bridge.request('ocr',r.blob);if(retry){
        if(!r.amount)r.amount=parsed.amount;
        if(!r.note)r.note=parsed.note;
        r.raw=parsed.raw;r.warnings=parsed.warnings;r.engine=parsed.engine;
      }else Object.assign(r,parsed);
      r.error='';
    }catch(e){r.error=e.message}
    r.busy=false;if(!closed){await save(r);draw()}
  }
  let categories={};
  async function sample(){try{
    const res=await fetch('/img/arwoo-demo-receipt.png');if(!res.ok)throw Error('模拟小票读取失败');
    await take([new File([await res.blob()],'模拟小票.png',{type:'image/png'})],'模拟');
  }catch(e){report(e)}}
  picker.onchange=()=>{take([...picker.files],'本机').catch(report);picker.value=''};
  host.ondragover=e=>e.preventDefault();
  host.ondrop=e=>{e.preventDefault();take([...e.dataTransfer.files],'本机').catch(report)};
  function paste(e){if(host.isConnected&&e.clipboardData?.files.length){e.preventDefault();take([...e.clipboardData.files],'本机').catch(report)}}
  document.addEventListener('paste',paste);
  function draw(){
    if(closed)return;
    tabs.replaceChildren();list.replaceChildren();detail.replaceChildren();
    if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null}
    for(const [id,text] of [['open','待核对'],['posted','已入账']]){
      const count=rows.filter(r=>posted(r)===(id==='posted')).length;
      button(text+' '+count,tabs,()=>{filter=id;selected=null;draw()},filter===id?'active':'');
    }
    const shown=rows.filter(r=>posted(r)===(filter==='posted'));
    const r=shown.find(x=>x.id===selected)||shown[0];selected=r?.id;
    for(const item of shown){
      const b=button('',list,()=>{selected=item.id;draw()},item===r?'ri-row active':'ri-row');
      const line=node('div',null,b);node('b',item.note||item.name,line);node('strong',item.amount?'¥'+item.amount:'—',line);
      node('small',item.source+' · '+stamp.format(item.created)+(item.busy?' · 识别中':''),b);
    }
    if(!shown.length){
      node('p',filter==='open'?'暂无待核对截图':'暂无入账记录',list,'ri-quiet');
      const empty=node('div',null,detail,'ri-empty');const paper=node('div',null,empty,'ri-paper');paper.ariaHidden='true';paper.innerHTML='<i></i><i></i><b>¥</b><i></i>';
      node('h2',filter==='open'?'把第一张截图放到这里':'已确认的截图会显示在这里',empty);
      if(filter==='open'){node('p','拖入或粘贴支付截图，也可以从飞书机器人接收。',empty);button('用模拟小票试一次',empty,sample,'ri-outline')}
      return;
    }
    const preview=node('div',null,detail,'ri-preview');
    const caption=node('div',null,preview,'ri-caption');node('span','截图原件',caption);node('span',r.source,caption);
    if(r.blob){previewUrl=URL.createObjectURL(r.blob);const link=node('a',null,preview);link.href=previewUrl;link.target='_blank';link.rel='noopener';const img=node('img',null,link);img.src=previewUrl;img.alt=r.name;img.title='查看原图'}
    const body=node('form',null,detail,'ri-form');
    node('h2',posted(r)?'入账记录':'核对这笔账',body);
    if(r.busy){node('p','正在本地识别截图…',body);return}
    if(r.error)node('p',r.error,body,'ri-alert');
    if(!posted(r)&&(r.error||!r.amount))button('重新识别金额',body,()=>recognize(r,true).catch(report),'ri-outline');
    if(r.warnings?.length)node('p',r.warnings.join('；'),body,'ri-warn');
    const grid=node('div',null,body,'ri-fields');
    function field(name,prop,type,values){
      const label=node('label',null,grid);node('span',name,label);
      const input=node(values?'select':'input',null,label);
      input.setAttribute('aria-label',name);if(values)for(const [v,t] of values){const o=node('option',t,input);o.value=v}
      else input.type=type;
      input.value=r[prop]||'';input.disabled=posted(r);input.required=prop!=='note';
      input.oninput=()=>{r[prop]=input.value;if(prop==='type')r.category='';save(r).catch(report);if(prop==='type')draw()};
      return input;
    }
    const amount=field('金额（人民币）','amount','text');amount.inputMode='decimal';
    field('收支方向','type',null,[['expense','支出'],['income','收入']]);field('交易日期','date','date');
    field('账户','account',null,[['','选择账户'],...accounts.filter(a=>!a.hidden&&a.currency==='CNY').map(a=>[a.id,a.name])]);
    const groups=categories[r.type==='income'?1:2]||[];
    field('分类','category',null,[['','选择分类'],...groups.filter(x=>!x.hidden).flatMap(g=>(g.subCategories||[]).filter(x=>!x.hidden).map(c=>[c.id,g.name+' / '+c.name]))]);
    field('备注','note','text');
    if(r.raw){const details=node('details',null,body);node('summary','识别原文',details);node('pre',r.raw,details)}
    if(posted(r)){node('p','已记入原生账本',body,'ri-success');return}
    const submit=node('button','确认入账',body,'ri-primary');submit.type='submit';const msg=node('p','',body,'ri-alert');
    if(localStorage.getItem(key(r))==='pending'){submit.disabled=true;msg.textContent='上次提交结果待核实，请先查看原生流水。'}
    body.onsubmit=e=>{e.preventDefault();navigator.locks.request(key(r),async()=>{
      if(localStorage.getItem(key(r))){draw();return}
      if(!/^\d{1,10}(\.\d{1,2})?$/.test(r.amount)||Number(r.amount)<=0){msg.textContent='金额需大于零，最多两位小数';return}
      const profile=await api.getProfile();if(ns!=='arwoo.v1.'+profile.data.result.username+'.')throw Error('账本已切换，请重新打开收件箱');
      await save(r);submit.disabled=true;localStorage.setItem(key(r),'pending');
      try{
        const {data}=await api.addTransaction({type:r.type==='income'?2:3,categoryId:r.category,time:Math.floor(+new Date(r.date+'T12:00:00')/1000),utcOffset:-new Date(r.date+'T12:00:00').getTimezoneOffset(),sourceAccountId:r.account,destinationAccountId:'0',sourceAmount:Math.round(Number(r.amount)*100),destinationAmount:0,tagIds:[],pictureIds:[],hideAmount:false,comment:r.note,clientSessionId:r.id.slice(0,32)});
        if(!data.success)throw Error(data.errorMessage);
        localStorage.setItem(key(r),'posted');alert.textContent='已入账 ¥'+r.amount+'，可在交易列表查看。';draw();
      }catch(e){if(e.response?.data?.success===false){localStorage.removeItem(key(r));submit.disabled=false}msg.textContent=e.response?.data?.errorMessage||'请在原生流水中核实提交结果。'}
    }).catch(report)};
  }
  const seen=new Set(rows.filter(r=>r.source==='飞书').map(r=>r.name));
  async function poll(){
    if(polling||closed)return;polling=true;
    try{
      const s=await bridge.request('list');status.textContent=!s.enabled?'飞书未连接':s.state==='ok'?'飞书已连接':s.state==='error'?'飞书连接异常':'飞书连接中';
      for(const f of s.files||[]){if(closed)break;if(seen.has(f.name))continue;
        const blob=await bridge.request('image',f.name);await take([new File([blob],f.name,{type:blob.type})],'飞书');seen.add(f.name)}
    }catch(e){status.textContent='本地服务离线';alert.textContent=e.message}
    finally{polling=false}
  }
  categories=(await api.getAllTransactionCategories()).data.result;
  for(const r of rows)r.busy=false;
  draw();poll();const timer=setInterval(poll,10000);
  const observer=new MutationObserver(()=>{if(host.isConnected)return;closed=true;clearInterval(timer);bridge.close();db.close();document.removeEventListener('paste',paste);if(previewUrl)URL.revokeObjectURL(previewUrl);observer.disconnect()});
  observer.observe(document.body,{childList:true,subtree:true});
}



