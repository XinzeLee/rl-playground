'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const out=path.resolve(__dirname,'../output/demonstration');
fs.mkdirSync(out,{recursive:true});
const save=(name,data)=>fs.writeFileSync(path.join(out,name),data);
const csv=rows=>[Object.keys(rows[0]).join(','),...rows.map(r=>Object.values(r).join(','))].join('\n')+'\n';
const variants=['square','absolute','band','norm','raw','matched','zero','smooth','heavy'];
const coeff=1/8.28**2;
const errors=[],results=[],screens=[],samples=[];
(async()=>{
 const b=await chromium.launch({channel:'chrome'});
 try{
 const p=await b.newPage({viewport:{width:1366,height:840}});
 await p.context().setOffline(true);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await p.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../RL-Reward-Playground.html')).href);
 assert.equal(await p.title(),'RL Reward Function Playground');
 const capture=async name=>{
   await p.mouse.move(1,1);await p.screenshot({path:path.join(out,name+'.png'),fullPage:true});screens.push(name);
 };
 const settings=async(v0,seed,variant)=>{
   await p.evaluate(({v0,seed,variant,coeff})=>{
     const el=id=>document.getElementById(id);
     const set=(id,value,evt='change')=>{el(id).value=value;el(id).dispatchEvent(new Event(evt,{bubbles:true}))};
     set('v0',v0,'input');
     set('seed',seed);
     if(['norm','raw','matched'].includes(variant)){
       set('experiment','2');
       if(variant!=='norm')el('norm').click();
       if(variant==='matched')set('currentValue',String(coeff));
     }else if(['zero','smooth','heavy'].includes(variant)){
       set('experiment','3');set('dutyValue',({zero:0,smooth:150,heavy:5000})[variant]);
     }else{set('experiment','1');set('shape',variant)}
    },{v0,seed,variant,coeff});
 };
 const train=async()=>{
  await p.locator('#fast').click();
  await p.waitForFunction(()=>document.getElementById('fast').disabled===false && document.getElementById('epoch').textContent==='000,200',null,{timeout:5000});
  const result=await p.evaluate(()=>{
   const txt=id=>document.getElementById(id).textContent;
   return {trace:run.trace,config:{...c},best,rmse:txt('rmse'),rmsD:txt('rms'),band:txt('band'),t90:txt('t90')};
  });
  return result;
 };
 async function inspect(index,label,expectedTrace,shot){
  await p.locator('#cursor').fill(String(index));
  const data=await p.evaluate(()=>{
    const txt=id=>document.getElementById(id).textContent;
    return {trace:run.trace,ms:parseFloat(txt('time')),error:run.trace[cursor].v-c.ref,currentA:run.trace[cursor].i,delta:run.trace[cursor].delta,trackingCost:+txt('trackingCost'),currentCost:+txt('currentCost'),dutyCost:+txt('dutyCost'),reward:+txt('total')};
  });
  assert.deepEqual(data.trace,expectedTrace);
  delete data.trace;
  samples.push({label,...data});
  if(shot)await capture(shot);
 }
 for(const v0 of [.12,7,11])for(const seed of [7,42,123,999]){
  let frozen=false;
  for(const variant of variants){
   const shapeCase=v0===.12&&seed===42, normCase=v0===.12&&seed===7, dutyCase=(v0===7||v0===.12)&&seed===7;
   if(['norm','zero'].includes(variant)&&frozen){await p.click('#freeze');frozen=false}
   await settings(v0,seed,variant);
   const {trace,config,best,rmse,rmsD,band,t90}=await train();
   assert.equal(trace.length,241);assert.equal(config.seed,seed);assert.equal(config.v0,v0);
   const all=trace.slice(1),late=all.slice(-120);
   const avg=(s,f)=>s.reduce((a,x)=>a+f(x),0)/s.length;
   const err=x=>(x.v-config.ref)**2;
   const record={variant,...config,episodes:200,best,rmse:Math.sqrt(avg(all,err)),rmsD:Math.sqrt(avg(all,x=>x.delta**2)),lateRMSE:Math.sqrt(avg(late,err)),inBand:avg(late,x=>+(Math.abs(x.v-config.ref)<=.2)),meanI:avg(all,x=>x.i),t90:all.findIndex(x=>(x.v-v0)/(config.ref-v0)>=.9)};
   record.t90=record.t90<0?null:(record.t90+1)*5/1000;
   assert.equal(record.rmse.toFixed(3),rmse);
   assert.equal(record.rmsD.toFixed(4),rmsD);
   assert.equal((100*record.inBand).toFixed(1)+'%',band);
   assert.equal(record.t90==null?'—':record.t90.toFixed(3)+' ms',t90);
   results.push({...record,trace});
   if(variant==='square'&&shapeCase){
    await capture('1-square');
    await p.click('#freeze');frozen=true;
    const near=trace.map((x,k)=>[k,Math.abs(Math.abs(x.v-9)-.1)]).slice(1).sort((a,b)=>a[1]-b[1])[0][0];
    for(const mode of ['square','absolute','band']){
      await p.selectOption('#shape',mode);
      await inspect(near,mode+'-near',trace);
      await inspect(57,mode+'-far',trace);
    }
   }
   if(shapeCase&&['absolute','band'].includes(variant))await capture('1-'+variant);
   if(normCase&&variant==='norm'){
    await inspect(57,'norm',trace,'2-normalized');
    await p.click('#freeze');frozen=true;
    await p.uncheck('#norm');
    await inspect(57,'raw',trace,'2-rescore');
    await p.fill('#currentValue',String(coeff));await p.press('#currentValue','Enter');
    await inspect(57,'matched',trace,'2-reweighted');
   }
   if(normCase&&['raw','matched'].includes(variant))await capture('2-'+variant);
   if(dutyCase&&variant==='zero'){
     await p.click('#freeze');frozen=true;
     if(v0===.12){
       const peak=trace.findIndex(x=>Math.abs(x.delta)>.0299&&Math.abs(x.v-9)<2);
       assert.ok(peak>0);
       for(const k of [0,150,5000]){
        await p.fill('#dutyValue',String(k));await p.press('#dutyValue','Enter');
        await inspect(peak,'duty-'+k,trace);
       }
     }
   }
   if(dutyCase&&['smooth','heavy'].includes(variant))await capture('3-'+v0+'-'+variant);
  }
  if(frozen)await p.click('#freeze');
 }
 assert.deepEqual(errors,[]);
 for(const r of results.filter(r=>r.variant==='zero')){
  const sq=results.find(a=>a.seed===r.seed&&a.v0===r.v0&&a.variant==='square');
  assert.deepEqual(sq.trace,r.trace);
 }
 save('browser-runs.csv',csv(results.map(({trace,...x})=>x)));
 save('inspector.csv',csv(samples));
 save('evidence.json',JSON.stringify({date:new Date(),browser:b.version(),errors,screens,samples,results}));
 console.log(results.length,'runs verified,',screens.length,'screenshots,',errors.length,'errors');
 console.log(samples);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
