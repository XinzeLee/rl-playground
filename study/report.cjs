'use strict';
// Rebuild the offline report from the measurements in this folder.
const fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
const parse=f=>{
 const [keys,...lines]=read(f).trim().split(/\r?\n/).map(s=>s.split(','));
 return lines.map(r=>Object.fromEntries(keys.map((k,i)=>[k,r[i]===''?null:isNaN(+r[i])?r[i]:+r[i]])));
};
const data=parse('runs.csv'),orig=parse('reference-runs.csv'),long=parse('extended.csv'),wave=parse('traces.csv');
const clock=JSON.parse(read('timings.json'));
const start=data.filter(r=>r.condition==='startup');
const ui=start.filter(r=>[7,42,123,999].includes(r.seed));
const select=(tag,rows=start)=>rows.filter(r=>r.scenario===tag);
function median(x) {
 const v=x.filter(n=>n!=null).sort((a,b)=>a-b);
 return v.length?(v[v.length>>1]+v[(v.length-1)>>1])/2:null;
}
const med=(tag,field,rows=start)=>median(select(tag,rows).map(x=>x[field]));
const fmt=(n,k=3)=>n==null?'—':n.toFixed(k);
const f=(t,k,n=3,rows=start)=>fmt(med(t,k,rows),n);
const band=(t,rows=start)=>fmt(100*med(t,'inBand',rows),1)+'%';
const paired=(t1,t2,field,rows=start)=>select(t1,rows).filter(x=>x[field]<select(t2,rows).find(y=>y.seed===x.seed&&x.condition===y.condition)[field]).length;
const tags=['square','absolute','band','norm','raw','smooth','heavy'];
const names={square:'Squared error',absolute:'Absolute error',band:'Tolerance band',norm:'Scaled current',raw:'Raw current',smooth:'Duty weight 150',heavy:'Duty weight 5000'};
const colors={square:'#183b53',absolute:'#007b70',band:'#8452bb',norm:'#007b70',raw:'#af481f',smooth:'#007b70',heavy:'#8452bb'};
const assert=require('node:assert/strict');
assert.equal(data.length,672);assert.equal(orig.length,28);assert.equal(long.length,224);
for(const group of ['startup','small','down'])for(const tag of tags) {
 const rows=select(tag,data.filter(x=>x.condition===group));
 assert.equal(new Set(rows.map(x=>x.seed)).size,32);
 for(const row of rows)assert.ok(row.score>=row.hold-1e-8);
}
for(const r of long)assert.ok(r.score>=start.find(x=>x.seed===r.seed&&x.scenario===r.scenario).score-1e-8);
const table=(header,rows)=>'<table><thead><tr>'+header.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
const dot=t=>'<b style="color:'+colors[t]+'">'+names[t]+'</b>';
const legend=tags=>'<div class="key">'+tags.map(tag=>'<span style="color:'+colors[tag]+'">━ &nbsp;'+names[tag]+'</span>').join('')+'</div>';
function lines(tags,field,ymax,ystep,unit,guide=null) {
 const X=t=>44+t*528,Y=y=>153-y*134/ymax;
 let s='<svg viewBox="0 0 608 195" role="img"><title>'+unit+' by time</title>';
 for(let t=0;t<=4;t++)s+='<text x="'+X(t/4)+'" y="171" text-anchor="middle">'+(t*.3).toFixed(1)+'</text>';
 for(let y=0;y<=ymax+.001;y+=ystep) s+='<path d="M44 '+Y(y)+'h528" stroke="#dce5eb"/><text x="35" y="'+(Y(y)+4)+'" text-anchor="end">'+(+y.toFixed(2))+'</text>';
 s+='<text x="44" y="11">'+unit+'</text><text x="307" y="190" text-anchor="middle">Time (ms)</text>';
 if(guide!=null)s+='<path d="M44 '+Y(guide)+'h528" stroke="#668094" stroke-dasharray="4 4"/><text x="577" y="'+(Y(guide)+3)+'">9 V</text>';
 for(const t of tags){
   const pts=select(t,wave).map(r=>X(r.ms/1.2).toFixed(2)+','+Y(r[field]).toFixed(2));
   s+='<polyline points="'+pts.join(' ')+'" fill="none" stroke="'+colors[t]+'" stroke-width="1.8" stroke-linejoin="round"/>';
 }
 return s+'</svg>';
}
function spread(tags,field,max,format) {
 let s='<svg viewBox="0 0 608 152" role="img"><title>Seed distribution of '+field+'</title>';
 const X=n=>123+n/max*455;
 for(let j=0;j<=4;j++)s+='<path d="M'+X(max*j/4)+' 5v119" stroke="#dce5eb"/><text x="'+X(max*j/4)+'" y="143" text-anchor="middle">'+format(max*j/4)+'</text>';
 tags.forEach((t,k)=>{
  const y=24+k*40;
  s+='<text x="0" y="'+(y+4)+'">'+names[t]+'</text>';
  select(t).forEach((r,i)=>{s+='<circle cx="'+X(r[field])+'" cy="'+(y+(i%9-4)*2.5)+'" r="3" fill="'+colors[t]+'" opacity=".4"/>';});
  s+='<path d="M'+X(med(t,field))+' '+(y-15)+'v30" stroke="'+colors[t]+'" stroke-width="3"/>';
 });
 return s+'</svg>';
}
const styles=`
@page{size:A4;margin:0}
*{box-sizing:border-box}
body{margin:0;background:#e7edf1;color:#19344a;font:14.2px/1.48 'Segoe UI',Arial,sans-serif;font-variant-numeric:tabular-nums}
section{background:white;width:210mm;height:297mm;padding:13mm 17mm 16mm;margin:6mm auto;position:relative;break-after:page}
section:last-child{break-after:auto}
@media print{body{background:#fff}section{margin:0}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
header,footer,.key{display:flex;align-items:center;justify-content:space-between}
header{padding-bottom:11px;border-bottom:2px solid #08796e;color:#00776b;font-weight:700;letter-spacing:1.3px;font-size:11px;text-transform:uppercase}
footer{position:absolute;left:17mm;right:17mm;bottom:10mm;border-top:1px solid #cbd8df;padding-top:8px;font-size:11.5px;color:#496779}
h1,h2,h3,p{margin:0}
h1{font-size:34px;line-height:1.12;letter-spacing:-1.1px;margin:20px 0 11px;color:#122f46;font-weight:680}
h2{font-size:18px;margin:17px 0 6px;line-height:1.25;letter-spacing:-.3px}
h3{font-size:13px;margin:12px 0 5px}
p{margin:7px 0 9px}
.lead{font-size:16.5px;line-height:1.43;color:#30566b}
.note,figcaption{font-size:12.3px;color:#4d6578;line-height:1.42;margin:6px 0}
aside{border-left:3px solid #007c70;background:#eef8f6;padding:11px 15px;margin:14px 0 0}
aside b{color:#006e64}
table{border-collapse:collapse;width:100%;font-size:13.2px;margin:10px 0}
td,th{padding:6px 8px;text-align:right;border-bottom:1px solid #dbe5eb}
th{background:#edf3f6;font-size:11.7px;font-weight:650}
td:first-child,th:first-child{text-align:left}
figure{margin:12px 0 10px}
svg{display:block;width:100%}
svg text{font:11px 'Segoe UI',Arial,sans-serif;fill:#38566a}
.key{justify-content:center;gap:24px;font-size:12px;font-weight:650;margin:0 0 4px}
a{color:#006e64}
.facts{display:grid;grid-template-columns:1fr 1fr 1fr;margin:18px 0;border-block:1px solid #dbe5eb;padding:13px 0}
.facts div{padding:0 13px;border-right:1px solid #dbe5eb;color:#466174;font-size:12.7px}
.facts div:first-child{padding-left:0}
.facts div:last-child{border:0}
.facts strong{display:block;font-size:27px;color:#00786b;line-height:1.25;margin-bottom:5px}
.small table{font-size:12.4px}
.small td,.small th{padding:4px 6px}
`;
let pageNo=0;
const page=(label,title,body)=>`<section><header><span>ASTRA Lab &nbsp; / &nbsp; AI for power electronics</span><span>${label}</span></header><article><h1>${title}</h1>${body}</article><footer><span>RL Reward Function Playground &nbsp; · &nbsp; DQN simulation study</span><span>${++pageNo} &nbsp; / &nbsp; 5</span></footer></section>`;
const speed=test=>{
 const rows=clock.timings.filter(x=>x.test===test),old=median(rows.map(x=>x.reference)),now=median(rows.map(x=>x.optimized));
 return [fmt(old,2)+' ms',fmt(now,2)+' ms',fmt(old/now,1)+'×'];
};
const impact=(a,b,key)=>paired(a,b,key,data);
let html='<!doctype html><html lang="en"><meta charset="utf-8"><title>Reward design in a buck converter</title><style>'+styles+'</style><body>';
html+=page('Teaching findings','Reward design for buck control',`
<p class="lead">A controller can reach 90% of its target quickly and still oscillate. In this simulation, the strongest demonstrations came from measuring what happened after the first crossing and inspecting the cost of each action.</p>
<div class="facts">
<div><strong>${impact('absolute','square','lateRMSE')} / 96</strong>Absolute error reduced late voltage RMSE relative to squared error.</div>
<div><strong>${impact('norm','raw','rmse')} / 96</strong>Scaling current reduced full-window voltage RMSE at the same weight.</div>
<div><strong>${impact('heavy','square','rmsD')} / 96</strong>A heavy duty penalty reduced RMS duty change relative to zero penalty.</div>
</div>
<p class="note">Each count compares two controllers trained with the same seed and starting voltage. There were 32 seeds at each of three voltages. Each controller trained for 200 episodes.</p>
<h2>Three questions for a classroom demonstration</h2>
${table(['Question','Change one setting','Watch'],[
['What counts as close?','Squared, absolute or band','Time in band'],
['What does a weight of 1 mean?','Current scaling on or off','Current cost and clipping'],
['How smooth is too smooth?','Duty weight 0, 150 or 5000','RMS ΔD and voltage RMSE']])}
<h2>How the experiment works</h2>
<p>The model starts at 0.12 V (startup), 7 V or 11 V and targets 9 V with a 12 V supply. Each run trains at one fixed starting point. The seven reward settings share the same plant, observation space, action limits, episode length and compact Double DQN. This gives 672 training runs. Another 224 runs repeat the startup case for 1,000 episodes.</p>
<p>For each run, the playground retains the greedy policy with the highest discounted return, including the initial constant-duty policy. The comparisons below use volts, amperes and duty changes because changing the reward also changes the scale of the score.</p>
<aside><b>How to use the evidence.</b> Ask students to predict a waveform, freeze the trained policy and change a single reward term. Inspect the new score on the same waveform. Then retrain with the same seed and compare the physical measurements.</aside>
<h2>Scope of the evidence</h2>
<p>The simulations demonstrate observable effects of reward design. The study did not measure student learning. The findings describe this averaged model at the training conditions. They do not establish hardware safety or performance at unseen operating points.</p>`);
html+=page('01 &nbsp; / &nbsp; Reward shape','Small errors can change the ranking',`
<p class="lead">At a voltage error of 0.1 V, squared error costs 0.01, absolute error costs 0.1 and the tolerance band costs 0. At 2 V, they become 4, 2 and 1. A tolerance band gives the same feedback for every miss outside the band.</p>
<h2>How long does the output stay close to 9 V?</h2>
<figure>${spread(['square','absolute','band'],'inBand',1,x=>Math.round(x*100)+'%')}
<figcaption>Share of the final 120 samples inside 8.8–9.2 V during startup. Each dot is a seed. Vertical bars mark medians. Dots are offset vertically for visibility and may overlap.</figcaption></figure>
${table(['Tracking cost','Full RMSE (V)','Late RMSE (V)','In band','In band at 1,000'],['square','absolute','band'].map(t=>[dot(t),f(t,'rmse'),f(t,'lateRMSE'),band(t),band(t,long)]))}
<p class="note">Medians over 32 seeds. Full RMSE covers all 240 samples. Late RMSE and band occupancy cover 0.605–1.200 ms. The first three numeric columns use 200 episodes. All three policies use a current weight of 0.0001 and zero duty penalty.</p>
<h2>Why the measurement window matters</h2>
<p>Squared and absolute error produced similar full-window RMSE because startup dominates that measure. In the second half, absolute error reduced RMSE for ${paired('absolute','square','lateRMSE')} of 32 startup seeds. With more training, squared error also improved. Its median band occupancy increased from ${band('square')} to ${band('square',long)}.</p>
<p>The tolerance reward was sensitive to the initial state. Its median occupancy rose from ${band('band')} during startup to ${band('band',data.filter(x=>x.condition==='down'))} when starting above the target at 11 V. Counting only whether the agent is inside the band leaves it with little information about the size of a miss.</p>
<aside><b>Try seed 42.</b> Select Reward shape, train for 200 episodes, then freeze. Switch from squared to absolute error and retrain. Occupancy changes from 0% to 100%. The band reward gives 11.7% on this seed but 100% on seed 7. Ask which conclusion would survive a change of seed.</aside>
<p class="note">Changing the shape also changes the numerical scale. These comparisons evaluate the stated coefficients, without matching mean penalty magnitude across shapes.</p>`);
const sample=select('norm',wave)[56];
const rawCost=sample.i**2;
const clipped=select('norm',wave).filter(p=>p.tracking-p.i*p.i<=-50).length;
html+=page('02 &nbsp; / &nbsp; Weights and scales','A weight of 1 depends on its units',`
<p class="lead">At 12 V input, the model’s current scale is 8.28 A. Using amperes directly multiplies the squared current penalty by 8.28², or 68.56, before clipping. The slider still reads 1.</p>
<h2>First, rescore the same sample</h2>
<p>With seed 7, train Weights and scales for 200 episodes. At 0.285 ms the normalized controller produces ${fmt(sample.v)} V and ${fmt(sample.i)} A. Leave the waveform fixed and turn Normalize off. The duty penalty is zero in this experiment.</p>
${table(['Same state and action','Tracking penalty','Current penalty','Reward after clipping'],[
['Scaled current',fmt(-sample.tracking),fmt(-sample.current),fmt(sample.total)],
['Raw current',fmt(-sample.tracking),fmt(rawCost),'−50.000']])}
<p class="note">Rescoring all 240 steps on this fixed trace changes the number of clipped samples from ${select('norm',wave).filter(p=>p.total===-50).length} to ${clipped}. The controller has yet to change. Only the rule used to score it has changed.</p>
<h2>Then retrain and compare the voltage response</h2>
<figure>${legend(['norm','raw'])}${lines(['norm','raw'],'v',12,3,'Output voltage (V)',9)}
<figcaption>Seed 7, separate 200-episode runs. The dashed line marks the 9 V target. Each trace uses its own best greedy checkpoint.</figcaption></figure>
${table(['Startup medians','Voltage RMSE (V)','Mean current (A)','Clipped steps','Reached 90%'],['norm','raw'].map(t=>[dot(t),f(t,'rmse'),f(t,'meanI'),fmt(100*med(t,'clipped'),1)+'%',select(t).filter(r=>r.t90!=null).length+' / 32']))}
<p>Raw current reduced mean current and increased voltage error in every paired run across all three starting voltages. At startup none of the 32 raw-current policies reached 90% within 1.2 ms. The objective rewarded lower current enough to sacrifice regulation.</p>
<aside><b>Ask for a prediction.</b> What raw-current weight preserves the normalized penalty at this supply voltage? Set it to 1 / 8.28² ≈ 0.01459. The required weight changes with the input voltage.</aside>`);
html+=page('03 &nbsp; / &nbsp; Fast or smooth?','A smooth command can still miss the target',`
<p class="lead">Increasing the duty penalty from 0 to 5000 reduced RMS duty change in ${impact('heavy','square','rmsD')} of 96 comparisons. It increased voltage RMSE in ${impact('square','heavy','rmse')} of 96. The effect on the first crossing depended on the initial voltage.</p>
<h2>How much does the duty command move?</h2>
<figure>${legend(['square','smooth','heavy']).replace('Squared error','Duty weight 0')}${lines(['square','smooth','heavy'],'d',1,.25,'Duty ratio')}
<figcaption>Seed 7 during startup. Duty changes are limited to ±0.04 per step. RMS ΔD is the root mean square of the applied changes, including any saturation at the duty limits.</figcaption></figure>
${table(['Duty weight','RMS ΔD','RMSE (V)','Late RMSE (V)','90% time (ms)'],['square','smooth','heavy'].map((t,i)=>[['0','150','5000'][i],f(t,'rmsD',5),f(t,'rmse'),f(t,'lateRMSE'),f(t,'t90')]))}
<p class="note">Startup medians across 32 seeds after 200 episodes. For a full 0.04 duty step, the penalty is about 0.3245 at weight 150 and 10.817 at weight 5000, before clipping.</p>
<h2>Separate first crossing from tracking quality</h2>
<p>In the startup case the heavy penalty reached 90% later in 13 pairs, earlier in 13 and at the same time in six. All three settings had a 0.350 ms median. At a 7 V start, the median moved from 0.2375 to 0.270 ms. The first crossing can hide the oscillations that follow it.</p>
<p>A moderate weight reduced RMS ΔD in ${paired('smooth','square','rmsD')} of 32 startup comparisons. There is no guarantee of a monotonic response in an individual run. In ${select('heavy',data).filter(x=>!x.best).length} of 96 heavily penalized runs, no checkpoint beat the initial constant-duty policy.</p>
<aside><b>Try seed 7.</b> Freeze the zero-penalty controller and compare weights 150 and 5000. RMS ΔD goes from 0.0241 to 0.0100, then back to 0.0127. Ask students to justify their choice using both the command and the voltage trace.</aside>`);
html+=page('Methods &nbsp; / &nbsp; Performance','What the speedup costs',`
<p class="lead">Repeated 200-episode runs cleared the 100× goal in Chrome at the median. First clicks improved by ${speed('chrome-first')[2]}.</p>
<div class="small">
${table(['200 episodes','Pairs','Original','Compact','Speedup'],[
['Chrome · repeated','12',...speed('chrome')],['Chrome · first click','3',...speed('chrome-first')],['Node · repeated','12',...speed('node')],['Node · first call','1',...speed('node-first')]])}
</div>
<p class="note">Ratio of median times on an ${clock.cpu}, Windows ${clock.os}, Chrome ${clock.chrome}, Node ${clock.node}. Paired order alternated. Each repeated test cycles through seeds 7, 42, 123 and 999. First tests use seed 7. Chrome measures button dispatch through the final UI update, excluding page load and display paint. Node times trainer setup, training and policy extraction.</p>
<h2>48,000 training steps, fewer gradient updates</h2>
<p>Each episode uses 240 five-microsecond steps and nine actions. Both versions use 16-step Double DQN with γ = 0.99. The compact network uses 3–4–9 units in place of 5–32–9. It uses 1,182 updates of eight samples in place of 23,640 updates of 32. Typed replay arrays, rolling returns, early rejection of losing checkpoints and one worker message per 200 episodes reduce overhead. No learned results are cached.</p>
<h2>Quality check against the original version</h2>
<div class="small">${table(['Startup · 4 UI seeds','Original RMSE','Compact RMSE','Original in band','Compact in band'],tags.map(t=>[names[t],f(t,'rmse',3,orig),f(t,'rmse',3,ui),band(t,orig),band(t,ui)]))}</div>
<p class="note">Medians, 200 episodes. RMSE in volts. The compact model can lose precision near the reference even when total RMSE changes little. At 1,000 episodes its median occupancy for squared error reached ${band('square',long.filter(x=>x.seed<=999))} on these four seeds. Use five +200 batches to test convergence.</p>
<h2>Reproduce the comparisons</h2>
<p class="note">Study seeds are 7, 42, 123, 999 and 1001–1028. The plant uses 120 µH, 220 µF and 2 Ω. Runs start at load current and 9/12 duty. See <b>study/run.cjs</b> for the experiment grid, <b>study/perf.cjs</b> for timings and <b>study/browser-check.cjs</b> for the 28 offline cross-checks. The CSV files contain individual outcomes. Each seed recurs across conditions, so the 96 comparisons are descriptive, not independent trials.</p>`);
html+='</body></html>';
const out=path.resolve(__dirname,'../output');
fs.mkdirSync(out,{recursive:true});
const file=path.join(out,'Reward-design-study.html');
fs.writeFileSync(file,html);
(async()=>{
 const browser=await require('playwright').chromium.launch({channel:'chrome'});
 try{
 const page=await browser.newPage();
 await page.goto(require('node:url').pathToFileURL(file).href);
 const space=await page.locator('section').evaluateAll(list=>list.map(e=>Math.round(e.querySelector('footer').getBoundingClientRect().top-e.querySelector('article').getBoundingClientRect().bottom)));
 console.log('Page space before footer (px)',space);
 await page.pdf({path:path.join(out,'Reward-design-study.pdf'),preferCSSPageSize:true,printBackground:true,tagged:true});
 assert.ok(space.every(x=>x>=9),'Content too close to footer');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
