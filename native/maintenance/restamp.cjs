const fs=require('fs'), crypto=require('crypto'),root=require('node:path').join(__dirname,'../ez/public/');
function stamp(file,refs){let s=fs.readFileSync(root+file,'utf8');for(const ref of refs){const name=ref.split('/').pop();const hash=crypto.createHash('sha256').update(fs.readFileSync(root+ref)).digest('hex').slice(0,12);s=s.replace(new RegExp(name.replaceAll('.','\\.')+'(?:\\?v=[a-f0-9]+)?','g'),name+'?v='+hash)}fs.writeFileSync(root+file,s)}
stamp('js/common-DAxP63vX.js',['js/arwoo-valuation.js']);stamp('js/arwoo-widgets.js',['js/arwoo-valuation.js']);for(const f of ['js/desktop-BgHv9pjQ.js','js/mobile-DYddoIXG.js','js/arwoo-pools.js','js/arwoo-mobile.js','desktop.html','mobile.html'])stamp(f,['js/common-DAxP63vX.js']);
for(const f of ['js/desktop-BgHv9pjQ.js','js/arwoo-pools.js','js/arwoo-inbox.js'])stamp(f,['js/arwoo-widgets.js']);
stamp('js/arwoo-pools.js',['js/arwoo-inbox.js']);stamp('js/desktop-BgHv9pjQ.js',['js/arwoo-pools.js']);stamp('js/mobile-DYddoIXG.js',['js/arwoo-mobile.js']);stamp('js/arwoo-local.js',['js/arwoo-categories.js','js/arwoo-demo.js','js/desktop-BgHv9pjQ.js','js/mobile-DYddoIXG.js']);stamp('desktop.html',['js/arwoo-pools.js','js/arwoo-local.js','css/arwoo-green.css']);stamp('mobile.html',['js/arwoo-mobile.js','js/arwoo-local.js','css/arwoo-green.css']);





