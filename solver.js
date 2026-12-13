// Three communicating layers, two-component volume balance, closed boundaries, uniform cell dimensions. Pressures in MPa,
// flow rates in thousands of standard cubic metres/day, lengths in metres.
const NX=32, NY=24, N=NX*NY, DX=140;
const fluids={
 gas:{title:'Газ',station:'УКПГ',phase:'газа'},
 rich:{title:'Газ с конденсатом',station:'УКПГ',phase:'газа'},
 oil:{title:'Нефть',station:'УПН',phase:'нефти',liquid:true},
 water:{title:'Вода',station:'Сбор',phase:'воды',liquid:true}
};
function example(fluid='gas'){
 const locations=[[6,6,380],[15,5,315],[25,7,420],[7,17,290],[17,15,330],[25,18,360]];
 const defaults={fluid,anis:1,seal:1,net:88,molar:18,yieldKg:105,density:840,volume:1.16,compress:.002,contrast:55,pressure:27,perm:4,phi:18,height:13,saturation:80,hetero:65,temp:65,z:0.91,mu:0.016,
  inlet:7,diameter:220,length:12,friction:0.018,years:10,
  wells:locations.map(([x,y,rate],i)=>({id:i+1,x,y,mode:i<4?'rate':'off',rate,bhp:14,skin:0,
    start:0,lift:0,radius:.1,tubing:82,pipe:114,wall:6,length:3+i*.6,depth:[2860,2940,3100,2810,3030,2880][i]}))};
 if(fluid==='rich')Object.assign(defaults,{molar:22,mu:.019,z:.86});
 if(fluids[fluid].liquid){
  const water=fluid==='water';
  Object.assign(defaults,{pressure:34,perm:water?6:18,inlet:1.5,mu:water?.65:2.4,
   volume:water?1.02:1.16,density:water?1010:840,compress:water?.0012:.002,saturation:water?100:75});
  for(const w of defaults.wells){w.lift=12;w.rate=Math.round(w.rate*.5);w.bhp=16}
 }
 Object.assign(defaults,{upper:1.35,middle:.82,lower:.55,vertical:.12,contact:3012,waterMu:.65});
 for(const w of defaults.wells)Object.assign(w,{paths:[],zone:0,inject:180,ceiling:42});
 defaults.wells[0].paths=[[[11,8,0]]];
 defaults.wells[2].paths=[[[21,4,0]],[[20,11,1]]];
 if(fluid==='oil')defaults.wells[4].mode='inject';
 return defaults;
}
function structure(x,y){
 return 5.2*Math.exp(-((x-17)**2/102+(y-11)**2/38))+
  2.4*Math.exp(-((x-8)**2/36+(y-16)**2/22))+.52*Math.sin(x*.48-y*.15)+.43*Math.cos(.53*y+.17*x)-1;
}
const NZ=3, COUNT=N*NZ;
function trace(w){
 const origin=[w.x,w.y,w.zone? w.zone-1:0];
 const connected=new Set();
 const encode=([x,y,z])=>z*N+y*NX+x;
 if(!w.paths.length){
  for(let z=0;z<NZ;z++)if(!w.zone||z===w.zone-1)connected.add(encode([w.x,w.y,z]));
 }
 const branches=w.paths.map(path=>{
  let a=origin;
  const points=[a];
  connected.add(encode(a));
  for(const b of path){
   const d=b.map((value,i)=>value-a[i]);
   const steps=Math.max(...d.map(Math.abs));
   for(let j=1;j<=steps;j++){
    const point=a.map((value,i)=>Math.round(value+d[i]*j/steps));
    connected.add(encode(point));points.push(point);
   }
   a=b;
  }
  return points;
 });
 return {branches,cells:Array.from(connected)};
}
function solve(m){
 const liquid=!!fluids[m.fluid].liquid;
 const T=m.temp+273.15, gas=293.15/(.101325*T*m.z);
 const area=d=>Math.PI*d*d/4;
 const gasR=8314/m.molar, rho=101325/(293.15*gasR);
 // Integrated isothermal Darcy-Weisbach equation, squared pressure loss per q².
 function resistance(dmm,km){
  const d=dmm/1000;
  if(liquid)return m.friction*km*1000/d*m.density/2*(m.volume/86400/area(d))**2/1e6;
  return m.friction*km*1000/d*m.z*gasR*T*(rho*1000/86400/area(d))**2/1e12;
 }
 function speed(q,dmm,p){return liquid?q*m.volume/86400/area(dmm/1000):q*1000/86400/(gas*p*area(dmm/1000))}

 const vector=()=>new Float64Array(COUNT);
 const k=vector(),phi=vector(),pv=vector(),depth=vector(),thickness=vector(),kh=vector();
 const p=vector().fill(m.pressure),store=vector(),water=vector(),oil=vector(),sw=vector(),fw=vector(),mob=vector();
 const pure=m.fluid==='water',units=liquid?1/m.volume:gas*m.pressure/1000;
 const elastic=liquid?m.compress:1/m.pressure;
 const trans=9.869233e-16*1e6*86400/.001;
 let initial=0,totalCap=0,water0=0;
 const multipliers=[m.upper,m.middle,m.lower];
 const edges=[],sum=vector(),shares=[.29,.40,.31];
 const irreducible=pure?0:1-m.saturation/100;
 for(let a=0;a<N;a++){
  const x=a%NX,y=Math.floor(a/NX);
  let top=3000-structure(x+.5,y+.5)*16;
  for(let z=0;z<NZ;z++){
   const i=a+N*z;
   const hetero=(.6*Math.sin(x*.32+y*.18+z*.8)+.58*Math.cos(y*.44-x*.12+z)+.28*Math.cos(.82*x-.51*y))*m.hetero/100;
   const factor=1+m.contrast/100*(.36*Math.cos(.29*x-.38*y+z)+.21*Math.sin(.43*y)+.21*Math.sin(x*.65+y*.59));
   depth[i]=top;
   thickness[i]=m.height*shares[z]*factor*m.net/100;
   top+=thickness[i];
   k[i]=m.perm*multipliers[z]*Math.exp(hetero);
   phi[i]=m.phi*(1+.14*hetero);
   kh[i]=k[i]*thickness[i];
   pv[i]=DX*DX*thickness[i]*phi[i]/100;
   const wet=Math.min(1,Math.max(0,(top-m.contact)/thickness[i]));
   const fraction=pure?0:irreducible+(1-irreducible)*wet;
   water[i]=pv[i]*fraction;
   oil[i]=pv[i]-water[i];
   store[i]=pv[i]*elastic;
   initial+=oil[i]*units;
   water0+=water[i];
   totalCap+=store[i];
  }
 }
 function connect(i,j,factor){
  if(!factor)return;
  const g=trans*factor*2*kh[i]*kh[j]/(kh[i]+kh[j]);
  edges.push([i,j,g]);sum[i]+=g;sum[j]+=g;
 }
 for(let i=0;i<COUNT;i++){
  if(i%NX<NX-1)connect(i,i+1,i%NX===15?m.seal:1);
  if(i%N<N-NX)connect(i,i+NX,m.anis);
  if(i<COUNT-N)connect(i,i+N,m.vertical);
 }
 const n=edges.length,from=new Uint16Array(n),to=new Uint16Array(n),conduct=new Float64Array(n);
 edges.forEach(([a,b,g],e)=>{from[e]=a;to[e]=b;conduct[e]=g});
 const pipes=m.wells.map(w=>{
  const d=w.pipe-2*w.wall;
  const g=2*9.81*w.depth/(gasR*T*m.z);
  const grav=liquid?1:Math.exp(g),tube=resistance(w.tubing,w.depth/1000)*(liquid?1:(grav-1)/g);
  const branch=resistance(d,w.length);
  const pattern=trace(w);
  const cells=pattern.cells.map(i=>{
   const wi=2*Math.PI*trans*kh[i]*Math.sqrt(m.anis)/(Math.log(.198*DX/w.radius)+w.skin);
   if(w.mode!=='off')sum[i]+=wi;
   return {i,wi,weight:0};
  });
  return {w,cells,d,grav,branch,r:tube+grav*branch,staticHead:liquid?m.density*9.81*w.depth/1e6-w.lift:0,
   cum:0,watCum:0,injCum:0,q:0,wat:0,inj:0};
 });
 const trunk=resistance(m.diameter,m.length);
 const potential=v=>liquid?v:v*v;
 const inverse=v=>liquid?v:Math.sqrt(Math.max(0,v));
 const mobilityMax=1/Math.min(m.mu,pure?m.mu:m.waterMu);
 let stable=3;
 for(let i=0;i<COUNT;i++)stable=Math.min(stable,.78*store[i]/(sum[i]*mobilityMax));
 // A short explicit step keeps intercell fluxes bounded. Connected completions share drawdown.
 const month=365.25/12,steps=Math.ceil(month/stable),dt=month/steps;
 if(steps*12*m.years>160000)throw Error('Для этой комбинации свойств нужен слишком мелкий шаг. Уменьшите срок прогноза или проницаемость.');
 const result=[],netOil=vector(),netWater=vector();
 let cum=0,waterCum=0,injCum=0;
 function updateWells(date){
  for(const a of pipes){
   const w=a.w;
   a.q=a.wat=a.inj=a.target=a.wi=0;
   a.active=w.mode!=='off'&&date>=w.start;
   let weighted=0;
   for(const c of a.cells){
    const i=c.i;
    c.weight=c.wi*(w.mode==='inject'?1/m.waterMu:mob[i]);
    weighted+=c.weight*p[i];a.wi+=c.weight;
   }
   a.press=weighted/a.wi;
   a.bhp=a.press;
   if(!a.active)continue;
   if(w.mode==='inject'){
    let capacity=0;
    for(const c of a.cells){
     c.take=c.weight*Math.max(0,w.ceiling-p[c.i]);
     capacity+=c.take;
    }
    a.inj=Math.min(w.inject,capacity);
    a.bhp=a.inj?Math.min(w.ceiling,a.press+a.inj/a.wi):a.press;
    for(const c of a.cells)c.take=capacity?c.take*a.inj/capacity:0;
    continue;
   }
   a.pi=a.wi*units/(liquid?1:2*m.pressure);
   a.head=potential(a.press);
   a.target=w.mode==='rate'?w.rate:a.pi*Math.max(0,a.head-potential(w.bhp));
  }
  function demand(node){
   let total=0;
   for(const a of pipes){
    if(!a.active||a.w.mode==='inject')continue;
    const delta=Math.max(0,a.head-Math.max(.1,node*a.grav+a.staticHead));
    a.gross=Math.min(a.target,2*a.pi*delta/(1+Math.sqrt(1+4*a.pi*a.pi*a.r*delta)));
    total+=a.gross;
   }
   return total;
  }
  const base=potential(m.inlet);
  let lo=0,hi=demand(base);
  if(hi>0)for(let j=0;j<20;j++){
   const q=(lo+hi)/2;
   if(demand(base+trunk*q*q)>q)lo=q;else hi=q;
  }
  const node=base+trunk*hi*hi;
  demand(node);
  for(const a of pipes){
   if(!a.active||a.w.mode==='inject')continue;
   a.bhp=inverse(a.head-a.gross/a.pi);
   let weights=0;
   for(const c of a.cells){
    c.take=c.weight*Math.max(0,p[c.i]-a.bhp);
    weights+=c.take;
   }
   for(const c of a.cells){
    c.take=weights?c.take*a.gross/(weights*units):0;
    a.wat+=c.take*fw[c.i];
    a.q+=c.take*(1-fw[c.i])*units;
   }
  }
  return node;
 }
 function state(date){
  for(let i=0;i<COUNT;i++){
   const fraction=water[i]/(oil[i]+water[i]);
   sw[i]=pure?1:fraction;
   const u=pure?0:Math.min(1,Math.max(0,(fraction-irreducible)/(1-irreducible)));
   const kw=u*u/m.waterMu;
   mob[i]=(1-u)*(1-u)/m.mu+kw;
   fw[i]=kw/mob[i];
  }
  return updateWells(date);
 }
 for(let t=0;t<=12*m.years;t++){
  let node=state(t);
  let avg=0,rate=0,wat=0,inj=0,remaining=0,waterStock=0;
  for(let i=0;i<COUNT;i++){
   avg+=store[i]*p[i];remaining+=oil[i]*units;waterStock+=water[i];
  }
  const wells=pipes.map(a=>{
   const w=a.w,injector=w.mode==='inject';
   rate+=a.q;wat+=a.wat;inj+=a.inj;
   const gross=a.active&&!injector?a.gross:0;
   return {id:w.id,q:a.q,wat:a.wat,inj:a.inj,cut:gross?100*a.wat*units/gross:0,injCum:a.injCum/1000,watCum:a.watCum/1000,
    bhp:a.bhp,p:a.press,cum:a.cum/1000,head:inverse(node+a.branch*gross*gross),v:speed(gross,a.d,inverse(node)),
    limited:a.active&&(injector?a.inj+.01<w.inject:gross+.01<a.target)};
  });
  result.push({p:new Float32Array(p),sw:new Float32Array(sw),stock:Float32Array.from(oil,x=>x*units),recovery:initial?100*cum/initial:0,
   cond:rate*m.yieldKg/1000,condCum:cum*m.yieldKg/1e6,rate,avg:avg/totalCap,cum:cum/1000,node:inverse(node),
   v:speed(rate+wat*units,m.diameter,m.inlet),wells,inj,wat,cut:rate+wat*units?100*wat*units/(rate+wat*units):0,injCum:injCum/1000,watCum:waterCum/1000,
   error:Math.abs(initial+(pure?injCum*units:0)-cum-remaining),waterError:pure?Math.abs(initial+injCum*units-cum-remaining)/units:Math.abs(water0+injCum-waterCum-waterStock)});
  if(t===12*m.years)break;
  for(let s=0;s<steps;s++){
   if(s)state(t);
   netOil.fill(0);netWater.fill(0);
   for(let e=0;e<n;e++){
    const i=from[e],j=to[e],diff=p[i]-p[j],up=diff>0?i:j;
    const flow=conduct[e]*diff*mob[up],qw=flow*fw[up],qo=flow-qw;
    netOil[i]-=qo;netOil[j]+=qo;netWater[i]-=qw;netWater[j]+=qw;
   }
   for(const a of pipes){
    if(!a.active)continue;
    for(const c of a.cells){
     if(a.w.mode==='inject'){if(pure)netOil[c.i]+=c.take;else netWater[c.i]+=c.take;}
     else{netWater[c.i]-=c.take*fw[c.i];netOil[c.i]-=c.take*(1-fw[c.i])}
    }
    a.cum+=a.q*dt;a.injCum+=a.inj*dt;a.watCum+=a.wat*dt;
    cum+=a.q*dt;injCum+=a.inj*dt;waterCum+=a.wat*dt;
   }
   for(let i=0;i<COUNT;i++){
    oil[i]+=netOil[i]*dt;water[i]+=netWater[i]*dt;
    p[i]=m.pressure+(oil[i]+water[i]-pv[i])/store[i];
   }
  }
 }
 return {result,k,phi,totalCap,steps,thickness,depth,pv,kh,initial,water0};
}
if(typeof document==='undefined'&&typeof self!=='undefined'){
 self.onmessage=event=>{
  try{self.postMessage(solve(event.data))}
  catch(error){self.postMessage({failure:error.message})}
 };
}
