function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(new Error('读取图片失败'));
    fr.readAsDataURL(file);
  });
}

function loadImageEl(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片打不开'));
    img.src = src;
  });
}

/** 太大的图先缩小，识别更快，传输也更省 */
async function prepareImageForOcr(file) {
  const raw = await fileToDataUrl(file);
  const MAX = 2000;
  let img;
  try {
    img = await loadImageEl(raw);
  } catch (e) {
    return raw;
  }
  const long = Math.max(img.width, img.height);
  if (long <= MAX && file.size <= 4 * 1024 * 1024) return raw;
  const scale = Math.min(1, MAX / long);
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  try {
    return canvas.toDataURL('image/jpeg', 0.92);
  }
catch { return raw; }
}
const ledgerOrigin='http://127.0.0.1:18888';
async function json(path,body){
  const res=await fetch('/api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
  if(!res.ok)throw Error('本地服务请求失败 '+res.status);
  return res.json();
}
window.addEventListener('message',async event=>{
  if(event.origin!==ledgerOrigin||event.source!==parent||parent===window)return;
  const {id,action,arg}=event.data||{};
  let value;
  try{
    if(action==='list'){
      const [s,inbox]=await Promise.all([json('feishu/status'),json('feishu/inbox')]);
      value={enabled:s.enabled,state:s.status?.state,files:inbox.files};
    }else if(action==='settings'){const s=await json('feishu/status');value={appId:s.appId,hasSecret:s.hasSecret,enabled:s.enabled};
    }else if(action==='configure'){await json('feishu/config',{appId:arg.appId,appSecret:arg.secret,enabled:arg.enabled});value=true;
    }else if(action==='image'&&/^fs_[\w-]+\.(png|jpe?g|webp|gif)$/i.test(arg)){
      const res=await fetch('/api/feishu/image/'+encodeURIComponent(arg));if(!res.ok)throw Error('读取截图失败');value=await res.blob();
    }else if(action==='ocr'&&arg instanceof Blob&&arg.size<=15*1024*1024){
      const data=await json('ocr',{image:await prepareImageForOcr(arg)});
      if(!data.ok)throw Error(data.error||'本地识别失败');
      const parsed=safeParseOcr(data,{accounts:[],categories:[],transactions:[]},todayIso());
      value={engine:data.engine,amount:parsed.amount==null?'':(parsed.amount/100).toFixed(2),date:parsed.date,type:parsed.type,note:parsed.merchant,raw:parsed.rawText,warnings:parsed.warnings};
    }else return;
    parent.postMessage({id,value},ledgerOrigin);
  }catch(e){parent.postMessage({id,error:e.message},ledgerOrigin)}
});


