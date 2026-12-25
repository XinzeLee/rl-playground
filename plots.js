'use strict';
const charts = (() => {
  const teal='#008575', purple='#8050bf', grid='#dae5ec', muted='#52687b';
  const tick = v => Math.abs(v)<1e-10 ? '0' : Math.abs(v)>=10000 ? (v/1000).toFixed(1)+'k' : String(+v.toPrecision(3));
  function plot(id,{xmin=0,xmax,ymin,ymax=0,xlabel,lines,marker,fill=false,divisions=4}) {
    const el=document.getElementById(id), g=el.getContext('2d');
    const {width:w,height:h}=el.getBoundingClientRect();
    if(w<10 || h<10) return;
    const ratio=window.devicePixelRatio||1;
    const width=Math.round(w*ratio),height=Math.round(h*ratio);
    if(el.width!==width)el.width=width;
    if(el.height!==height)el.height=height;
    g.setTransform(ratio,0,0,ratio,0,0);
    g.clearRect(0,0,width/ratio,height/ratio);
    g.font='11px "Segoe UI",sans-serif';
    const ny=h<118?2:4;
    const yt=Array.from({length:ny+1},(_,n)=>ymin+(ymax-ymin)*n/ny);
    const left=['v','i','d'].includes(id)?31:Math.max(...yt.map(v=>g.measureText(tick(v)).width))+7;
    const right=w-Math.max(12,g.measureText(String(xmax)).width/2+1);
    const top=9,bottom=h-(xlabel?34:19);
    const x=a=>left+(right-left)*(a-xmin)/(xmax-xmin);
    const y=a=>top+(bottom-top)*(ymax-a)/(ymax-ymin);
    el.xAt=offset=>Math.min(xmax,Math.max(xmin,xmin+(offset-left)/(right-left)*(xmax-xmin)));
    function stroke(x1,y1,x2,y2,color=grid) {
      g.strokeStyle=color;
      g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke();
    }
    g.fillStyle=muted;
    g.textAlign='right';
    g.textBaseline='middle';
    yt.forEach(a=>{
      stroke(left,y(a),right,y(a));
      g.fillText(tick(a),left-5,y(a));
    });
    g.textAlign='center';
    for(let j=0;j<=divisions;j++) {
      const a=xmin+(xmax-xmin)*j/divisions;
      stroke(x(a),top,x(a),bottom);
      g.fillText(id==='history'?String(Math.round(a)):tick(a),x(a),bottom+11);
    }
    if(xlabel) g.fillText(xlabel,(left+right)/2,h-6);
    g.save();
    g.beginPath();g.rect(left-1,top-1,right-left+2,bottom-top+2);g.clip();
    for(const {points,color=teal,dash=[],width=2} of lines) {
      if(!points.length) continue;
      g.beginPath();
      for(const [a,b] of points) g.lineTo(x(a),y(b));
      g.strokeStyle=color;g.lineWidth=width;g.lineJoin='round';g.setLineDash(dash);g.stroke();
      if(fill) {
        g.lineTo(right,bottom);g.lineTo(left,bottom);
        const tint=g.createLinearGradient(0,top,0,bottom);
        tint.addColorStop(0,'#23b49756');tint.addColorStop(1,'#23b49709');
        g.fillStyle=tint;g.fill();
      }
      if(points.length===1) {
        g.fillStyle=color;
        g.beginPath();g.arc(x(points[0][0]),y(points[0][1]),3,0,2*Math.PI);g.fill();
      }
    }
    if(marker) {
      const [a,b]=marker;
      g.setLineDash([3,3]);g.lineWidth=1;stroke(x(a),top,x(a),bottom,'#547082aa');
      g.setLineDash([]);g.fillStyle=teal;g.strokeStyle='white';g.lineWidth=1.5;
      g.beginPath();g.arc(x(a),y(b),3.7,0,2*Math.PI);g.fill();g.stroke();
    }
    g.restore();
  }
  function response(c,run,frozen,cursor) {
    for(const key of ['v','i','d']) {
      const series=r=>r.trace.map((s,t)=>[t*.005,s[key]]);
      const lines=[];
      if(frozen) lines.push({points:series(frozen),color:purple,width:1.7});
      if(key==='v') lines.push({points:[[0,c.ref],[1.2,c.ref]],color:purple,dash:[5,4],width:1.5});
      lines.push({points:series(run)});
      let peak=0;
      for(const line of lines) for(const point of line.points)peak=Math.max(peak,point[1]);
      const ymax=key==='d'?1:Math.max(2,Math.ceil(peak/2)*2);
      plot(key,{xmax:1.2,ymin:0,ymax,lines,marker:[cursor*.005,run.trace[cursor][key]],xlabel:key==='d'?'Time (ms)':''});
    }
  }
  function landscape(lab,c,s) {
    const error=s.v-c.ref;
    const r=e=>lab.reward(c,e,s.delta,s.i).total;
    const span=3;
    const points=Array.from({length:301},(_,n)=>[(n-150)/50,r((n-150)/50)]);
    if(c.shape==='band') points.splice(0,points.length,[-3,r(-3)],[-.2,r(-3)],[-.2,r(0)],[.2,r(0)],[.2,r(3)],[3,r(3)]);
    plot('landscape',{xmin:-span,xmax:span,ymin:Math.min(-.001,r(span)*1.04),
      xlabel:'Voltage error (V)',lines:[{points}],fill:true,divisions:6,
      marker:Math.abs(error)<=span?[error,r(error)]:null});
  }
  function history(values,recent) {
    const n=values.length, first=recent ? Math.max(0,n-200) : 0;
    const points=[];
    // Bound chart work for long runs while preserving the latest sample.
    const stride=Math.max(1,Math.ceil((n-first)/600));
    for(let j=n-1;j>=first;j-=stride) points.push([j+1,values[j]]);
    points.reverse();
    const ymin=Math.min(-100,...points.map(p=>p[1]));
    plot('history',{xmin:first,xmax:Math.max(n,200),ymin:Math.floor(ymin/100)*100,
      lines:[{points,width:1.25}],divisions:2,xlabel:'Episode'});
  }
  return {response,landscape,history};
})();
