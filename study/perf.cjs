// Run from project root. Browser measurements require Playwright and Chrome.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url');
const {ui}=require('./run.cjs');
const out={cpu:os.cpus()[0].model,node:process.version,os:os.release(),date:new Date().toISOString(),timings:[]};
function log(test,trial,seed,reference,optimized){
  out.timings.push({test,trial,seed,reference,optimized,ratio:reference/optimized});
  console.log(test,trial,reference.toFixed(2),optimized.toFixed(2),(reference/optimized).toFixed(1));
}
function loop(api,seed) {
 const start=performance.now();
 const agent=api.trainer({...api.defaults,seed});
 for(let j=0;j<200;j++)agent.train();
 const policy=agent.policy();
 const ms=performance.now()-start;
 if(!Number.isFinite(api.rollout(api.defaults,policy).rmse))throw Error('invalid policy');
 return ms;
}
async function click(page,seed) {
 return page.evaluate(seed=>{
   const el=id=>document.getElementById(id);
   el('reset').click();
   el('seed').value=seed;
   el('seed').dispatchEvent(new Event('change'));
   return new Promise((resolve,reject)=>{
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const observer=new MutationObserver(()=>{
        if(el('fast').disabled)return;
        observer.disconnect();
        if(el('epoch').textContent!=='000,200')reject(Error('wrong count'));
        else resolve(performance.now()-start);
      });
      observer.observe(el('fast'),{attributes:true,attributeFilter:['disabled']});
      const start=performance.now();
      el('fast').click();
    }));
   });
 },seed);
}
(async()=>{
 const original=path.resolve(__dirname,'../.legacy/study/reference');
 if(!['dqn.js','RL-Reward-Playground.html'].every(file=>fs.existsSync(path.join(original,file)))) {
   throw Error('The original controller is archived locally. See study/timings.json for the recorded comparison.');
 }
 const old=require(path.join(original,'dqn.js')),fast=require('../dqn.js');
 for(let k=-1;k<12;k++) {
   const seed=ui[Math.max(0,k)%4];
   const a=k%2?loop(fast,seed):loop(old,seed), b=k%2?loop(old,seed):loop(fast,seed);
   log(k<0?'node-first':'node',k,seed,k%2?b:a,k%2?a:b);
 }
 const browser=await require('playwright').chromium.launch({channel:'chrome'});
 out.chrome=browser.version();
 try{
   const p=await browser.newPage({viewport:{width:1366,height:800}});
   const q=await browser.newPage({viewport:{width:1366,height:800}});
   const open=async (page,file)=>{
     await page.goto(pathToFileURL(path.resolve(__dirname,file)).href);
     await page.waitForTimeout(150);
   };
   const run=async(page,seed)=>{await page.bringToFront();return click(page,seed)};
   for(let k=-3;k<12;k++){
     if(k<0){
       await open(p,path.join(original,'RL-Reward-Playground.html'));
       await open(q,'../RL-Reward-Playground.html');
     }
     const seed=ui[Math.max(0,k)%4];
     const a=k%2?await run(q,seed):await run(p,seed), b=k%2?await run(p,seed):await run(q,seed);
     log(k<0?'chrome-first':'chrome',k,seed,k%2?b:a,k%2?a:b);
   }
 }finally{await browser.close()}
 fs.writeFileSync(path.join(__dirname,'timings.json'),JSON.stringify(out,null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1});

