'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const [keys,...rows]=fs.readFileSync(path.join(__dirname,'runs.csv'),'utf8').trim().split('\n').map(r=>r.split(','));
const uiRuns=rows.map(row=>Object.fromEntries(keys.map((k,i)=>[k,row[i]]))).filter(r=>r.condition==='startup' && ['7','42','123','999'].includes(r.seed));
(async()=>{
 const b=await chromium.launch({channel:'chrome'});
 try {
  const page=await b.newPage({viewport:{width:1366,height:800}});
  await page.context().setOffline(true);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../RL-Reward-Playground.html')).href);
  for(const row of uiRuns) {
    const measured=await page.evaluate(async row=>{
      const el=id=>document.getElementById(id);
      const set=(id,value)=>{
        el(id).value=value;
        el(id).dispatchEvent(new Event('change'));
      };
      set('experiment',row.current==='1'?'2':+row.duty?'3':'1');
      set('shape',row.shape);
      set('seed',row.seed);
      set('dutyValue',row.duty);
      if(el('norm').checked!==(row.norm==='true'))el('norm').click();
      el('fast').click();
      await new Promise(resolve=>{
        const obs=new MutationObserver(()=>{if(!el('fast').disabled){obs.disconnect();resolve()}});
        obs.observe(el('fast'),{attributes:true});
      });
      return ['epoch','rmse','rms','band','t90'].map(id=>el(id).textContent);
    },row);
    const expected=['000,200',(+row.rmse).toFixed(3),(+row.rmsD).toFixed(4),(+row.inBand*100).toFixed(1)+'%',row.t90?(+row.t90).toFixed(3)+' ms':'—'];
    assert.deepEqual(measured,expected,row.scenario+' / '+row.seed+' '+JSON.stringify({measured,expected}));
  }
  assert.equal(uiRuns.length,28);
  assert.deepEqual(errors,[]);
  console.log(uiRuns.length,'offline Chrome runs matched all displayed metrics.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
