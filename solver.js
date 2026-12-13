// Single mobile phase, closed boundaries, uniform cell dimensions. Pressures in MPa,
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
 return defaults;
}
function structure(x,y){
 return 5.2*Math.exp(-((x-17)**2/102+(y-11)**2/38))+
  2.4*Math.exp(-((x-8)**2/36+(y-16)**2/22))+.52*Math.sin(x*.48-y*.15)+.43*Math.cos(.53*y+.17*x)-1;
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
 const k=new Float64Array(N),phi=new Float64Array(N),capacity=new Float64Array(N);
 const p=new Float64Array(N).fill(m.pressure),balance=new Float64Array(N);
 const trans=9.869233e-16*1e6*86400/(m.mu*.001)*(liquid?1/m.volume:gas/2000);
 const thickness=new Float64Array(N),pv=new Float64Array(N),kh=new Float64Array(N),depth=new Float64Array(N);
 let initial=0;
 const right=new Float64Array(N),down=new Float64Array(N);
 let totalCap=0;
 for(let i=0;i<N;i++){
  const x=i%NX,y=Math.floor(i/NX);
  const a=(.6*Math.sin(x*.32+y*.18)+.58*Math.cos(y*.44-x*.12)+.28*Math.cos(.82*x-.51*y))*m.hetero/100;
  k[i]=m.perm*Math.exp(a);phi[i]=m.phi*(1+.14*a);
  depth[i]=3000-structure(x+.5,y+.5)*16;
  const factor=1+m.contrast/100*(.36*Math.cos(.29*x-.38*y)+.21*Math.sin(.43*y)+.21*Math.sin(x*.65+y*.59));
  thickness[i]=m.height*factor*m.net/100;
  kh[i]=k[i]*thickness[i];
  pv[i]=DX*DX*thickness[i]*phi[i]/100;
  const volume=pv[i]*m.saturation/100*(liquid?1/m.volume:gas*m.pressure/1000);
  capacity[i]=volume*(liquid?m.compress:1/m.pressure);
  initial+=volume;
  totalCap+=capacity[i];
 }
 const pair=(a,b)=>trans*2*a*b/(a+b);
 for(let i=0;i<N;i++){
  if(i%NX<NX-1)right[i]=pair(kh[i],kh[i+1])*(i%NX===15?m.seal:1);
  if(i+NX<N)down[i]=pair(kh[i],kh[i+NX])*m.anis;
 }
 const pipes=m.wells.map(w=>{
  const i=w.y*NX+w.x,d=w.pipe-2*w.wall;
  const g=2*9.81*w.depth/(gasR*T*m.z);
  const grav=liquid?1:Math.exp(g),tube=resistance(w.tubing,w.depth/1000)*(liquid?1:(grav-1)/g);
  const branch=resistance(d,w.length);
  const wi=2*Math.PI*trans*kh[i]*Math.sqrt(m.anis)/(Math.log(.198*DX/w.radius)+w.skin);
  return {i,w,d,grav,tube,branch,wi,r:tube+grav*branch,staticHead:liquid?m.density*9.81*w.depth/1e6-w.lift:0};
 });
 const trunk=resistance(m.diameter,m.length);
 let maxStep=3;
 const wiByCell=new Float64Array(N);
 for(const a of pipes)if(a.w.mode!=='off')wiByCell[a.i]=a.wi;
 for(let i=0;i<N;i++){
  const sum=right[i]+down[i]+(right[i-1]||0)+(down[i-NX]||0)+wiByCell[i];
  maxStep=Math.min(maxStep,.88*capacity[i]/((liquid?1:2*m.pressure)*sum));
 }
 const rates=new Float64Array(pipes.length);
 const potential=value=>liquid?value:value*value;
 const inverse=value=>liquid?value:Math.sqrt(value);
 let date=0;
 function flow(node2){
  let total=0;
  for(let j=0;j<pipes.length;j++){
   const a=pipes[j],w=a.w,head=potential(p[a.i]);
   if(w.mode==='off'||date<w.start){rates[j]=0;continue}
   const delta=Math.max(0,head-Math.max(.1,node2*a.grav+a.staticHead));
   const maxRate=2*a.wi*delta/(1+Math.sqrt(1+4*a.wi*a.wi*a.r*delta));
   const target=w.mode==='rate'?w.rate:w.mode==='bhp'?a.wi*Math.max(0,head-potential(w.bhp)):0;
   rates[j]=Math.min(target,maxRate);total+=rates[j];
  }
  return total;
 }
 function network(){
  const bottom=potential(m.inlet);
  let lo=0,hi=flow(bottom);
  if(trunk===0||hi===0)return bottom;
  for(let n=0;n<26;n++){
   const q=(lo+hi)/2;
   if(flow(bottom+trunk*q*q)>q)lo=q;else hi=q;
  }
  const node2=bottom+trunk*hi*hi;
  flow(node2);return node2;
 }
 const result=[],month=365.25/12,steps=Math.ceil(month/maxStep),dt=month/steps;
 let cum=0;const byWell=new Float64Array(pipes.length);
 for(let t=0;t<=12*m.years;t++){
  date=t;
  const node2=network(),node=inverse(node2);
  let avg=0,rate=0;
  for(let i=0;i<N;i++)avg+=capacity[i]*p[i];
  const wells=pipes.map((a,j)=>{
   const q=rates[j],bhp=inverse(Math.max(0,potential(p[a.i])-q/a.wi));
   rate+=q;
   const target=a.w.mode==='rate'?a.w.rate:a.wi*Math.max(0,potential(p[a.i])-potential(a.w.bhp));
   return {id:a.w.id,q,bhp,p:p[a.i],cum:byWell[j]/1000,head:inverse(node2+a.branch*q*q),v:speed(q,a.d,node),
    limited:date>=a.w.start&&a.w.mode!=='off'&&q+0.01<target};
  });
  result.push({p:p.slice(),recovery:100*cum/initial,cond:rate*m.yieldKg/1000,condCum:cum*m.yieldKg/1e6,rate,avg:avg/totalCap,cum:cum/1000,node,v:speed(rate,m.diameter,m.inlet),wells});
  if(t===12*m.years)break;
  for(let s=0;s<steps;s++){
   if(s)network();
   balance.fill(0);
   for(let i=0;i<N;i++){
    const square=potential(p[i]);
    if(right[i]){
     const f=right[i]*(square-potential(p[i+1]));
     balance[i]-=f;balance[i+1]+=f;
    }
    if(down[i]){
     const f=down[i]*(square-potential(p[i+NX]));
     balance[i]-=f;balance[i+NX]+=f;
    }
   }
   for(let j=0;j<pipes.length;j++){balance[pipes[j].i]-=rates[j];cum+=rates[j]*dt;byWell[j]+=rates[j]*dt}
   for(let i=0;i<N;i++)p[i]+=balance[i]*dt/capacity[i];
  }
 }
 return {result,k,phi,totalCap,steps,thickness,depth,pv,kh,initial};
}
if(typeof document==='undefined'&&typeof self!=='undefined'){
 self.onmessage=event=>self.postMessage(solve(event.data));
}
