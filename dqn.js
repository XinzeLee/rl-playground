// Shared by the page, its offline Blob worker, and Node tests.
function buckLab() {
  'use strict';
  const steps = 240, dt = 5e-6, gamma = .99;
  const defaults = {vin:12, ref:9, v0:.12, seed:7, tracking:1, duty:0, current:.0001, norm:true, shape:'square'};
  const clip = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const scale = c => c.vin * .92 * 1.5 / 2;
  function reward(c, error, delta, i) {
    const abs = Math.abs(error);
    const loss = c.shape === 'square' ? error*error : c.shape === 'absolute' ? abs : +(abs > .2);
    const tracking = -c.tracking * loss;
    const duty = -c.duty * (delta / (c.norm ? .86 : 1)) ** 2;
    const current = -c.current * (i / (c.norm ? scale(c) : 1)) ** 2;
    return {tracking, duty, current, total:clip(tracking+duty+current, -50, 0)};
  }
  function initial(c) {
    return {v:c.v0, i:c.v0/2, d:clip(c.ref / c.vin, .06, .92), delta:0};
  }
  function step(c, s, action) {
    const d = clip(s.d + (action-4)*.01, .06, .92);
    const i = clip(s.i + dt*(d*c.vin-s.v)/120e-6, 0, scale(c));
    const v = clip(s.v + dt*(s.i-s.v/2)/220e-6, 0, c.vin);
    return {v,i,d,delta:d-s.d};
  }


  // Only three observations vary within a run. The constant reference and
  // input coordinates of the old network fold into the first-layer biases.
  const vec=n=>new Float64Array(n);
  const H=4, A=9, output=4*H, size=output+A*(H+1);
  // Hidden units occupy consecutive rows, followed by one row per action.
  function forward(p,x,y,z,h) {
    const a=h[0]=Math.max(0,p[0]*x+p[1]*y+p[2]*z+p[3]);
    const b=h[1]=Math.max(0,p[4]*x+p[5]*y+p[6]*z+p[7]);
    const c=h[2]=Math.max(0,p[8]*x+p[9]*y+p[10]*z+p[11]);
    const d=h[3]=Math.max(0,p[12]*x+p[13]*y+p[14]*z+p[15]);
    // Start at action 4, so tied values hold the duty.
    const hold=output+4*5;
    let arg=4,max=p[hold]*a+p[hold+1]*b+p[hold+2]*c+p[hold+3]*d+p[hold+4];
    // Eight remaining fixed rows, unrolled on the 48,000-step hot path.
    let v;
    v=p[16]*a+p[17]*b+p[18]*c+p[19]*d+p[20];
    if(v>max){max=v;arg=0;}
    v=p[21]*a+p[22]*b+p[23]*c+p[24]*d+p[25];
    if(v>max){max=v;arg=1;}
    v=p[26]*a+p[27]*b+p[28]*c+p[29]*d+p[30];
    if(v>max){max=v;arg=2;}
    v=p[31]*a+p[32]*b+p[33]*c+p[34]*d+p[35];
    if(v>max){max=v;arg=3;}
    v=p[41]*a+p[42]*b+p[43]*c+p[44]*d+p[45];
    if(v>max){max=v;arg=5;}
    v=p[46]*a+p[47]*b+p[48]*c+p[49]*d+p[50];
    if(v>max){max=v;arg=6;}
    v=p[51]*a+p[52]*b+p[53]*c+p[54]*d+p[55];
    if(v>max){max=v;arg=7;}
    v=p[56]*a+p[57]*b+p[58]*c+p[59]*d+p[60];
    if(v>max){max=v;arg=8;}
    return arg;
  }
  function value(p,a,x,y,z,h) {
    let v=p[output+a*5+4];
    for(let j=0,k=0;j<H;j++,k+=4) {
      h[j]=Math.max(0,p[k]*x+p[k+1]*y+p[k+2]*z+p[k+3]);
      v+=h[j]*p[output+a*5+j];
    }
    return v;
  }
  function rollout(c,p) {
    const trace=[initial(c)], h=vec(H);
    let score=0, sum=0, discount=1, mse=0, change=0;
    for(let t=0;t<steps;t++) {
      const u=trace[t];
      const a=p ? forward(p,(u.v-c.ref)/c.vin,(u.i-u.v/2)/scale(c),u.d-c.ref/c.vin,h) : 4;
      const s=step(c,u,a), e=s.v-c.ref;
      trace.push(s);
      const r=reward(c,e,s.delta,s.i).total;
      score+=r*discount;
      sum+=r;
      discount*=gamma;
      mse+=e*e;
      change+=s.delta*s.delta;
    }
    const changeV=c.ref-c.v0;
    const crossing=trace.findIndex(s=>Math.sign(changeV)*(s.v-c.v0)>=.9*Math.abs(changeV));
    const t90=crossing<0 || !changeV ? null : crossing*dt*1000;
    let hits=0;
    for(let t=steps/2+1;t<=steps;t++) if(Math.abs(trace[t].v-c.ref)<=.2)hits++;
    return {trace,score,sum,t90,inBand:hits/(steps/2),rmse:Math.sqrt(mse/steps),rms:Math.sqrt(change/steps)};
  }
  function trainer(c) {
    let seed=c.seed;
    function rng() {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return seed / 4294967296;
    }
    const p=vec(size), grad=vec(size), m=vec(size), v=vec(size);
    // Opposite ReLU pairs capture both signs of error + capacitor current
    // and capacitor current + duty offset. All weights remain trainable.
    p.set([2,2,0,.05, -2,-2,0,.05, 0,1,1,.1, 0,-1,-1,.1]);
    const target=p.slice(),h=vec(H),best=p.slice();
    let episode=0,updates=0,bestEpisode=0,bestScore=rollout(c,null).score;
    const batch=8, n=16, capacity=steps*25, bootstrap=gamma**n;
    const X=vec(capacity),Y=vec(capacity),Z=vec(capacity),R=vec(capacity),actions=new Uint8Array(capacity);
    let used=0;
    function learn() {
      grad.fill(0);
      for(let b=0;b<batch;b++) {
        const t=Math.floor(rng()*used),a=actions[t],next=t+n;
        let goal=R[t];
        if(t%steps<steps-n) {
          const j=forward(p,X[next],Y[next],Z[next],h);
          goal+=bootstrap*value(target,j,X[next],Y[next],Z[next],h);
        }
        const g=clip(value(p,a,X[t],Y[t],Z[t],h)-goal,-1,1);
        const base=output+a*5;
        grad[base+4]+=g;
        for(let j=0;j<H;j++) {
          if(!h[j]) continue;
          grad[base+j]+=g*h[j];
          const dh=g*p[base+j];
          grad[4*j]+=dh*X[t];grad[4*j+1]+=dh*Y[t];
          grad[4*j+2]+=dh*Z[t];grad[4*j+3]+=dh;
        }
      }
      updates++;
      const rate=.006*Math.sqrt(1-.999**updates)/(1-.9**updates);
      for(let k=0;k<size;k++) {
        const g=grad[k]/batch;
        m[k]=.9*m[k]+.1*g;
        v[k]=.999*v[k]+.001*g*g;
        p[k]-=rate*m[k]/(Math.sqrt(v[k])+1e-8);
      }
      if(updates%60===0)target.set(p);
    }
    const vin=c.vin,ref=c.ref,base=ref/vin,lim=scale(c);
    const dscale=c.norm ? .86 : 1,iscale=c.norm?lim:1;
    const wt=c.tracking,wd=c.duty,wi=c.current,shape=c.shape==='square'?0:c.shape==='absolute'?1:2;
    const temp=vec(steps+n);
    function simulate(start,eps) {
      let voltage=c.v0,i=voltage/2,d=clip(base,.06,.92),sum=0,discount=1;
      for(let j=0;j<steps;j++) {
        const x=(voltage-ref)/vin,y=(i-voltage/2)/lim,z=d-base;
        const a=eps && rng()<eps ? Math.floor(rng()*9) : forward(p,x,y,z,h);
        if(eps) {
          const t=start+j;
          X[t]=x;Y[t]=y;Z[t]=z;actions[t]=a;
        }
        const prev=d;
        d=clip(d+(a-4)*.01,.06,.92);
        const next=clip(voltage+dt*(i-voltage/2)/220e-6,0,vin);
        i=clip(i+dt*(d*vin-voltage)/120e-6,0,lim);
        voltage=next;
        const e=voltage-ref;
        const loss=shape===0?e*e:shape===1?Math.abs(e):+(Math.abs(e)>.2);
        const r=Math.max(-50,-wt*loss-wd*((d-prev)/dscale)**2-wi*(i/iscale)**2);
        if(eps) temp[j]=r/100;
        sum+=r*discount;
        if(!eps) {
          // No future reward can be positive. Discard losing checkpoint
          // candidates early, without shortening exploratory episodes.
          if(sum<=bestScore) return sum;
          discount*=gamma;
        }
      }
      return sum;
    }
    function train() {
      const start=(episode*steps)%capacity;
      episode++;
      const sum=simulate(start,.04+.85*Math.exp(-episode/32));
      // Sliding discounted 16-step return. The zero-padded tail stops at
      // this episode's boundary, even on replay buffer wraparound.
      let acc=0;
      for(let t=steps-1;t>=0;t--) {
        acc=temp[t]+gamma*acc-bootstrap*temp[t+n];
        R[start+t]=acc;
      }
      used=Math.min(used+steps,capacity);
      if(episode>=4) for(let j=0;j<6;j++) learn();
      const score=simulate(0,0);
      if(score>bestScore+1e-9) {
        bestScore=score;
        best.set(p);
        bestEpisode=episode;
      }
      return {episode,sum,bestEpisode,bestScore};
    }
    return {train,policy:()=>best.slice()};
  }
  return {steps,dt,defaults,scale,reward,initial,step,rollout,trainer};
}
if(typeof module!=='undefined') module.exports=buckLab();
