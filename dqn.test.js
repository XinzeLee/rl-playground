'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const lab=require('./dqn.js');
const c=lab.defaults;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' differs from '+b);

test('normalized smooth duty and current match the course reward before clipping',()=>{
  const r=lab.reward({...c,duty:150},-2,.04,lab.scale(c));
  near(r.tracking,-4);
  near(r.current,-1e-4);
  near(r.duty,-.324499729583559);
  near(r.total,-4.324599729583559);
  assert.equal(lab.reward(c,8,0,0).total,-50);
});
test('absolute error and inclusive tolerance band',()=>{
  near(lab.reward({...c,shape:'absolute'},-2,0,0).total,-2);
  const band={...c,shape:'band'};
  near(lab.reward(band,-.2,0,0).total,0);
  near(lab.reward(band,.201,0,0).total,-1);
});
test('raw versus normalized auxiliary penalties keep tracking in volts',()=>{
  const r=lab.reward({...c,norm:false,duty:20,current:1},-1,.02,2);
  near(r.total,-5.008);
  const a=lab.reward({...c,duty:20,current:1},-1,.02,2);
  near(a.total,-1-20*(.02/.86)**2-(2/8.28)**2);
});
test('equilibrium and saturation use the applied duty increment',()=>{
  const steady=lab.rollout({...c,v0:9});
  near(steady.rmse,0);
  near(steady.rms,0);
  assert.equal(steady.t90,null);
  const limited=lab.step(c,{v:9,i:4.5,d:.91},8);
  near(limited.d,.92);
  near(limited.delta,.01);
  near(limited.v,9);
  near(limited.i,4.5+(12*.92-9)*5/120);
});
test('fixed 1.2 ms window and clipped states at both input extremes',()=>{
  for(const vin of [8,24]) {
    const cfg={...c,vin,ref:.75*vin,v0:0};
    const r=lab.rollout(cfg);
    assert.equal(r.trace.length,241);
    near((r.trace.length-1)*lab.dt,.0012);
    assert.ok(r.trace.every(s=>s.v>=0 && s.v<=vin && s.i>=0 && s.i<=lab.scale(cfg)));
    assert.ok(r.t90>0 && r.t90<=1.2);
  }
});
test('matched seeds reproduce the replay updates and a learned policy improves discounted return',()=>{
  const a=lab.trainer(c),b=lab.trainer(c);
  for(let n=0;n<20;n++) assert.deepEqual(a.train(),b.train());
  assert.deepEqual(a.policy(),b.policy());
  for(let n=20;n<200;n++) a.train();
  const p=a.policy(), r=lab.rollout(c,p);
  assert.ok(r.score>lab.rollout(c).score);
  assert.ok(r.rms>0);
  const preview=lab.rollout({...c,duty:150},p);
  assert.deepEqual(r.trace,preview.trace);
  assert.ok(preview.sum<r.sum);
  a.train();
  assert.deepEqual(r,lab.rollout(c,p));
});

const referencePath=require('node:path').join(__dirname,'.legacy/study/reference/dqn.js');
const {scenarios}=require('./study/run.cjs');

test('all seven presets reproduce the recorded plant and reward traces',()=>{
  const csv=require('node:fs').readFileSync(require('node:path').join(__dirname,'study/traces.csv'),'utf8');
  const [header,...rows]=csv.trim().split(/\r?\n/);
  assert.equal(header,'scenario,seed,ms,v,i,d,delta,tracking,duty,current,total');
  const states=new Map();
  const counts=new Map();
  for(const row of rows) {
    const [name,...values]=row.split(',');
    const [seed,ms,v,i,d,delta,tracking,duty,current,total]=values.map(Number);
    const cfg={...c,...scenarios[name],seed};
    const state=states.get(name) ?? lab.initial(cfg);
    const action=4+Math.round(delta/.01);
    const next=lab.step(cfg,state,action);
    near(next.v,v); near(next.i,i); near(next.d,d); near(next.delta,delta);
    const reward=lab.reward(cfg,next.v-cfg.ref,next.delta,next.i);
    near(reward.tracking,tracking); near(reward.duty,duty);
    near(reward.current,current); near(reward.total,total);
    states.set(name, next);
    const count=(counts.get(name) ?? 0)+1;
    counts.set(name,count);
    near(ms,count*.005);
  }
  assert.equal(counts.size,Object.keys(scenarios).length);
  for(const name of Object.keys(scenarios)) assert.equal(counts.get(name),240,name);
});

if(require('node:fs').existsSync(referencePath)) test('all presets preserve the original plant and per-step reward',()=>{
  const reference=require(referencePath);
  for(const preset of Object.values(scenarios)) {
    for(const vin of [8,12,24]) {
      const cfg={...c,...preset,vin,ref:.6*vin};
      let s=lab.initial(cfg);
      for(let j=0;j<240;j++) {
        const a=(j*13)%9;
        assert.deepEqual(lab.step(cfg,s,a),reference.step(cfg,s,a));
        s=lab.step(cfg,s,a);
        const args=[cfg,s.v-cfg.ref,s.delta,s.i];
        assert.deepEqual(lab.reward(...args),reference.reward(...args));
      }
    }
  }
});

test('optimized checkpoint score agrees with full greedy rollouts across replay wraps',()=>{
  for(const preset of Object.values(scenarios)) {
    const cfg={...c,...preset};
    const a=lab.trainer(cfg);
    let previous=-Infinity;
    for(let t=1;t<=200;t++) {
      const result=a.train();
      assert.ok(result.bestScore>=previous);
      assert.equal(result.episode,t);
      previous=result.bestScore;
      if(result.bestEpisode===t || t%25===0) {
        const r=lab.rollout(cfg,a.policy());
        near(result.bestScore,r.score);
        near(r.inBand,r.trace.slice(-120).filter(p=>Math.abs(p.v-cfg.ref)<=.2).length/120);
      }
    }
  }
});

test('zero penalty keeps the tied initial policy, even after updates',()=>{
  const cfg={...c,tracking:0,duty:0,current:0};
  const a=lab.trainer(cfg);
  for(let t=0;t<80;t++){
    const out=a.train();
    near(out.sum,0);
    assert.equal(out.bestEpisode,0);
  }
  near(lab.rollout(cfg,a.policy()).rms,0);
});

test('portable app contains the current offline sources',()=>{
  const fs=require('node:fs');
  const read=file=>fs.readFileSync(require('node:path').join(__dirname,file),'utf8').replaceAll('\r\n','\n');
  const html=read('index.html')
    .replace('<link rel="stylesheet" href="./style.css">',()=>'<style>\n'+read('style.css')+'</style>')
    .replace(/<script src="([\w.]+)"><\/script>/g,(_,file)=>'<script>\n'+read(file)+'</script>');
  assert.ok(read('RL-Reward-Playground.html')===html,'Regenerate the portable copy');
});
