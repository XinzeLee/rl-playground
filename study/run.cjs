'use strict';
const fs=require('node:fs'),path=require('node:path');
const scenarios={
 square:{},absolute:{shape:'absolute'},band:{shape:'band'},
 norm:{current:1},raw:{current:1,norm:false},
 smooth:{duty:150},heavy:{duty:5000}
};
const ui=[7,42,123,999];
const seeds=[...ui,...Array.from({length:28},(_,i)=>1001+i)];
const cases={startup:{},small:{v0:7},down:{v0:11}};
const csv=(rows)=>[Object.keys(rows[0]).join(','),...rows.map(row=>Object.values(row).join(','))].join('\n')+'\n';
function simulate(api,c,episodes=200) {
 const agent=api.trainer(c);
 let last;
 for(let j=0;j<episodes;j++)last=agent.train();
 const result=api.rollout(c,agent.policy());
 const points=result.trace.slice(1);
 const after=points.slice(120),mean=(items,f)=>items.reduce((s,p)=>s+f(p),0)/items.length;
 const rewards=points.map(p=>api.reward(c,p.v-c.ref,p.delta,p.i));
 const metrics={episodes,best:last.bestEpisode,score:result.score,hold:api.rollout(c).score,rmse:result.rmse,rmsD:result.rms,t90:result.t90,
  lateRMSE:Math.sqrt(mean(after,p=>(p.v-c.ref)**2)),inBand:mean(after,p=>+(Math.abs(p.v-c.ref)<=.2)),
  peakI:Math.max(...points.map(s=>s.i)),meanI:mean(points,p=>p.i),clipped:mean(rewards,r=>+(r.total===-50)),
  maxV:Math.max(...points.map(s=>s.v)),vEnd:points.at(-1).v};
 return {metrics,points};
}
if(require.main===module) {
 const old=process.argv.includes('--reference');
 const original=path.resolve(__dirname,'../.legacy/study/reference/dqn.js');
 if(old && !fs.existsSync(original)) throw Error('The original controller is archived locally. Use study/reference-runs.csv or omit --reference.');
 const api=require(old?original:'../dqn.js');
 const rows=[],traces=[],extended=[];
 for(const [condition,params] of Object.entries(old?{startup:{}}:cases)) {
  for(const [scenario,mod] of Object.entries(scenarios)) {
   const start=performance.now();
   for(const seed of old?ui:seeds) {
    const c={...api.defaults,...params,...mod,seed};
    const {metrics,points}=simulate(api,c);
    rows.push({condition,scenario,...c,...metrics});
    if(!old && condition==='startup') {
      const long=simulate(api,c,1000);
      extended.push({condition,scenario,...c,...long.metrics});
    }
    if(seed===7 && !old && condition==='startup') points.forEach((p,k)=>traces.push({scenario,seed,ms:(k+1)*.005,...p,...api.reward(c,p.v-c.ref,p.delta,p.i)}));
   }
   console.log(condition,scenario,Math.round(performance.now()-start));
  }
 }
 const save=(name,data)=>fs.writeFileSync(path.join(__dirname,name+'.csv'),csv(data));
 save(old?'reference-runs':'runs',rows);
 if(!old) {
   save('traces',traces);
   save('extended',extended);
 }
}
module.exports={scenarios,ui,seeds,simulate};
