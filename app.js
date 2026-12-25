'use strict';
// A classic worker built from the shared model also works on file:// pages.
function trainingWorker() {
  const api=buckLab();
  let agent;
  self.onmessage=({data})=>{
    if(data.config) agent=api.trainer(data.config);
    const returns=[];
    let result;
    for(let i=0;i<data.count;i++) {
      result=agent.train();
      returns.push(result.sum);
    }
    self.postMessage({id:data.id,returns,episode:result.episode,best:result.bestEpisode,policy:agent.policy()});
  };
}
const lab=buckLab(), c={...lab.defaults};
const $=id=>document.getElementById(id);
const weights=['tracking','duty','current'];
const conditions=['vin','ref','v0'];
const prompts={
  1:'Train for 200 episodes, freeze the result, then try absolute error or the tolerance band. Which spends more of the last 0.6 ms within ±0.2 V?',
  2:'Turn Normalize off. Which penalty grows most? Train with and without normalization, then compare the voltage errors.',
  3:'Freeze a run with duty weight 150. Try 0, then 5000, with the same seed and episode count. Compare RMS ΔD and time to 90%.'
};
const scales={tracking:[0,.01,.1,1,2,5,10],duty:[0,1,10,50,150,500,1500,5000,10000],current:[0,.0001,.001,.01,.1,1,10,100]};
let trainedWith=null, policy=null, frozen=null, values=[], best=0, cursor=57;
let worker=null, generation=0, active=false, running=false, remaining=0, timer, pending=false, dirty=false;
let run=lab.rollout(c,policy), comparison=null;
const pretty=v=>Math.abs(v)<1e-12 ? '0' : Math.abs(v)<.001 ? v.toExponential(1) : String(+v.toFixed(3));
const count=n=>String(n).padStart(6,'0').replace(/\B(?=(\d{3})+(?!\d))/g,',');
function controls(on) {
  running=on;
  $('play').classList.toggle('playing',on);
  $('play').title=on?'Pause training':'Start training';
  $('play').setAttribute('aria-label',$('play').title);
  $('step').disabled=$('fast').disabled=on||pending;
  $('play').disabled=pending&&!on;
  if(!on) clearTimeout(timer);
}
function retire() {
  // Invalidate in-flight results. Keep the compiled worker between runs.
  generation++;
  active=false;
  pending=false;
  controls(false);
}
function reset() {
  retire();
  values=[];
  best=0;
  dirty=false;
  policy=null;
  trainedWith=null;
  render();
}
function prepareWorker() {
  if(!worker) {
    const code=buckLab.toString()+'\n('+trainingWorker.toString()+')();';
    const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
    worker=new Worker(url);
    URL.revokeObjectURL(url);
    worker.onerror=()=>{
      worker.terminate();
      worker=null;
      retire();
      dirty=true;
      $('status').textContent='Training stopped. Reset and try again in a browser with Web Workers enabled.';
    };
    worker.onmessage=({data})=>{
      if(data.id!==generation) return;
      pending=false;
      values.push(...data.returns);
      remaining-=data.returns.length;
      policy=data.policy;
      best=data.best;
      if(remaining<=0 || !running) controls(false);
      render();
      if(running) timer=setTimeout(()=>advance(false),remaining===Infinity?30:0);
    };
  }
}
function start(n) {
  if(pending) return;
  if(dirty) reset();
  remaining=n;
  controls(true);
  prepareWorker();
  const first=!active;
  if(first) trainedWith={...c};
  active=true;
  advance(first);
}
function advance(first) {
  if(!running) return;
  pending=true;
  worker.postMessage({id:generation,config:first?c:null,count:remaining===Infinity?1:remaining});
}
function edited() {
  if(active || values.length) {
    retire();
    dirty=true;
  }
  render();
}
function equation() {
  const term={square:'e²',absolute:'|e|',band:'𝟙(|e| > 0.2)'}[c.shape];
  const d=c.norm?'(ΔD / 0.86)²':'ΔD²';
  const i=c.norm?'(i<sub>L</sub> / I<sub>s</sub>)²':'i<sub>L</sub>²';
  $('equation').innerHTML='r<sub>t</sub> = <span class="tracking">−'+c.tracking+' '+term+'</span> '+
    '<span class="duty">− '+c.duty+' '+d+'</span> <span class="current">− '+c.current+' '+i+'</span>';
  $('units').textContent='e = Vout − Vref (V)  ·  '+(c.norm?'Iₛ = '+pretty(lab.scale(c))+' A  ·  ':'')+'Reward clipped to [−50, 0]';
}
function inspect() {
  const s=run.trace[cursor], error=s.v-c.ref;
  const r=lab.reward(c,error,s.delta,s.i);
  const raw=r.tracking+r.duty+r.current;
  $('cursor').value=cursor;
  $('time').textContent=(cursor*.005).toFixed(3)+' ms';
  for(const k of weights) {
    $(k+'Cost').textContent=pretty(r[k]);
    $(k+'Bar').style.width=(raw?100*r[k]/raw:0)+'%';
    $(k+'Bar').parentNode.title=(raw?100*r[k]/raw:0).toFixed(2)+'% of raw penalty';
  }
  $('total').textContent=pretty(r.total);
  $('totalLabel').textContent=raw < -50?'Total (clipped)':'Total reward';
  $('sample').innerHTML='<span>e '+error.toFixed(2)+' V</span><span>ΔD '+s.delta.toFixed(2)+'</span><span>iₗ '+s.i.toFixed(2)+' A</span>';
  $('cursor').setAttribute('aria-valuetext',$('time').textContent+', reward '+pretty(r.total));
  charts.landscape(lab,c,s);
  charts.response(c,run,comparison,cursor);
}
function render() {
  run=lab.rollout(c,policy);
  comparison=frozen?lab.rollout(c,frozen.policy):null;
  $('epoch').textContent=count(values.length);
  $('status').textContent=dirty?'Preview only. The next training run starts fresh with these settings.':
    running?'Training with the selected reward. Editing a setting pauses the run.':'Adjust the weights to rescore the current response.';
  $('prompt').textContent=prompts[$('experiment').value];
  $('rmse').textContent=run.rmse.toFixed(3);
  $('rms').textContent=run.rms.toFixed(4);
  const time=r=>r.t90==null?'—':r.t90.toFixed(3)+' ms';
  const band=r=>(r.inBand*100).toFixed(1)+'%';
  $('band').textContent=band(run);
  $('oldBand').textContent=frozen?'Frozen '+band(comparison):'';
  $('t90').textContent=time(run);
  $('oldTime').textContent=frozen?'Frozen '+time(comparison):'';
  $('frozenKey').hidden=!frozen;
  $('policy').textContent=(best?'Best policy · episode '+best:'Initial policy · constant duty')+(dirty?' · preview':'');
  $('oldError').textContent=frozen?'Frozen '+comparison.rmse.toFixed(3):'';
  $('oldDuty').textContent=frozen?'Frozen '+comparison.rms.toFixed(4):'';
  $('freeze').textContent=frozen?'Clear frozen':'Ⅱ  Freeze';
  $('freeze').title=frozen?frozen.info+' — click to clear':'Keep this policy for comparison';
  $('historyLabel').textContent=values.length?(dirty?'Previous run':'Last return')+' · '+pretty(values.at(-1)):'Press play or +200 to train.';
  equation();
  inspect();
  charts.history(values,$('timeline').value==='recent');
}
function syncConditions() {
  $('ref').min=(Math.ceil(c.vin*.06*10)/10).toFixed(1);
  $('ref').max=(Math.floor(c.vin*.92*10)/10).toFixed(1);
  $('v0').max=c.vin;
  for(const k of conditions) {
    $(k).value=c[k];
    c[k]=+$(k).value;
    $(k+'Val').textContent=c[k]+' V';
  }
}
function syncWeight(k) {
  const a=scales[k];
  const j=Math.max(1,a.findIndex(x=>x>=c[k]));
  $(k).value=100*(j-1+(c[k]-a[j-1])/(a[j]-a[j-1]));
  $(k).setAttribute('aria-valuetext',c[k]);
  $(k+'Value').value=c[k];
}
function preset() {
  const id=$('experiment').value;
  c.shape=$('shape').value='square';
  c.norm=$('norm').checked=true;
  c.tracking=1;
  c.duty=id==='3'?150:0;
  c.current=id==='2'?1:.0001;
  weights.forEach(syncWeight);
  edited();
}
for(const k of weights) {
  const a=scales[k], number=$(k+'Value');
  number.max=a.at(-1);
  $(k).max=(a.length-1)*100;
  $(k).oninput=()=>{
    const u=+$(k).value/100, j=Math.min(a.length-2,Math.floor(u));
    c[k]=+(a[j]+(u-j)*(a[j+1]-a[j])).toFixed(7);
    syncWeight(k);
    edited();
  };
  number.onchange=()=>{
    if(number.value!=='' && number.validity.valid) {
      c[k]=+number.value;
      edited();
    }
    syncWeight(k);
  };
  number.onkeydown=e=>{if(e.key==='Enter') number.blur();};
}
for(const k of conditions) $(k).oninput=()=>{
  c[k]=+$(k).value;
  syncConditions();
  edited();
};
$('restore').onclick=()=>{
  for(const k of conditions) c[k]=lab.defaults[k];
  syncConditions();
  edited();
};
$('norm').onchange=()=>{c.norm=$('norm').checked; edited();};
$('shape').onchange=()=>{c.shape=$('shape').value; edited();};
$('seed').onchange=()=>{c.seed=+$('seed').value; edited();};
$('experiment').onchange=preset;
$('timeline').onchange=render;
$('reset').onclick=reset;
$('play').onclick=()=>{if(running){controls(false);render();}else start(Infinity);};
$('step').onclick=()=>start(1);
$('fast').onclick=()=>start(200);
$('freeze').onclick=()=>{
  if(running) controls(false);
  const cfg=trainedWith||c;
  frozen=frozen?null:{policy,info:best?'Episode '+best+', seed '+cfg.seed+', '+cfg.shape+', weights '+weights.map(k=>cfg[k]).join(' / ')+(cfg.norm?', normalized':', raw'):'Initial hold policy'};
  render();
};
$('cursor').oninput=()=>{cursor=+$('cursor').value;inspect();};
for(const key of ['v','i','d']) {
  const el=$(key);
  el.onpointerdown=el.onpointermove=e=>{
    cursor=Math.max(1,Math.round(el.xAt(e.offsetX)/.005));
    if(cursor!==Number($('cursor').value)) inspect();
  };
}
syncConditions();
preset();
// Prepare the worker on page load. Training begins only on user input.
prepareWorker();
new ResizeObserver(()=>{inspect();charts.history(values,$('timeline').value==='recent');}).observe(document.querySelector('.workspace'));
