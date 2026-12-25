'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const dir=path.resolve(__dirname,'../output/demonstration');
const db=JSON.parse(fs.readFileSync(path.join(dir,'evidence.json'),'utf8'));
const rows=db.results;
assert.equal(rows.length,108);
function pairs(a,b,key) {
 return rows.filter(r=>r.variant===a).map(r=>{
   const s=rows.find(x=>x.variant===b&&x.seed===r.seed&&x.v0===r.v0);
   if(a==='norm'&&b==='matched')assert.deepEqual(r.trace,s.trace);
   if(key==='t90')assert.ok(s.t90!=null&&r.t90!=null);
   return Math.sign(r[key]-s[key]);
 });
}
pairs('norm','matched','rmse');
assert.equal(pairs('absolute','square','lateRMSE').filter(x=>x<0).length,10);
assert.equal(pairs('raw','norm','meanI').filter(x=>x<0).length,12);
assert.equal(pairs('raw','norm','rmse').filter(x=>x>0).length,12);
assert.equal(pairs('heavy','zero','rmsD').filter(x=>x<0).length,11);
assert.equal(pairs('heavy','zero','rmse').filter(x=>x>0).length,12);
assert.deepEqual(pairs('heavy','zero','t90').sort((x,y)=>x-y),[-1,-1,-1,0,1,1,1,1,1,1,1,1]);
db.photos=Object.fromEntries(db.screens.map(id=>[id,'data:image/png;base64,'+fs.readFileSync(path.join(dir,id+'.png')).toString('base64')]));
const file=path.join(dir,'Reward-demonstration.html');
fs.writeFileSync(file,fs.readFileSync(path.join(__dirname,'demonstration-template.html'),'utf8').replace('PAYLOAD',()=>JSON.stringify(db)));
(async()=>{
 const b=await chromium.launch({channel:'chrome'});
 try{
 const p=await b.newPage({viewport:{width:1080,height:900}});
 const errors=[]; p.on('pageerror',e=>errors.push(e.message));
 await p.context().setOffline(true);
 await p.goto(require('node:url').pathToFileURL(file).href);
 await p.emulateMedia({media:'print'});
 console.log('Print heights',await p.locator('section').evaluateAll(els=>els.map(x=>x.offsetHeight)));
 await p.pdf({path:path.join(dir,'Reward-demonstration.pdf'),preferCSSPageSize:true,printBackground:true,tagged:true});
 await p.emulateMedia({media:'screen'});
 for(let i=0;i<3;i++){
   const sec=p.locator('section').nth(i);
   await sec.locator('article').screenshot({path:path.join(dir,'result-'+(i+1)+'.png')});
   const old=await sec.locator('table').innerText();
   await sec.locator('.seed').selectOption('123');
   assert.notEqual(old,await sec.locator('table').innerText());
   await sec.locator('.init').selectOption('11');
   await sec.locator('summary').click();
   for(let j=0;j<await sec.locator('.shot option').count();j++){
     await sec.locator('.shot').selectOption({index:j});
     assert.ok(await sec.locator('img').evaluate(async x=>{await x.decode();return x.naturalWidth===1366}));
   }
   await sec.locator('summary').click();
 }
 await p.setViewportSize({width:390,height:844});
 assert.equal(await p.evaluate(()=>document.body.scrollWidth),390);
 assert.deepEqual(errors,[]);
 console.log('Viewer controls and captures verified');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
