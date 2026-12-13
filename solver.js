// Single gas phase, closed boundaries, uniform cell dimensions. Pressures in MPa,
// flow rates in thousands of standard cubic metres/day, lengths in metres.
const NX=32, NY=24, N=NX*NY, DX=140;
function example(){
 const locations=[[6,6,380],[15,5,315],[25,7,420],[7,17,290],[17,15,330],[25,18,360]];
 return {pressure:27,perm:4,phi:18,height:13,saturation:80,hetero:65,temp:65,z:0.91,mu:0.016,
  inlet:7,diameter:220,length:12,friction:0.018,years:10,
  wells:locations.map(([x,y,rate],i)=>({id:i+1,x,y,mode:i<4?'rate':'off',rate,bhp:14,skin:0,
    tubing:82,pipe:114,wall:6,length:3+i*.6,depth:[2860,2940,3100,2810,3030,2880][i]}))};
}
function solve(m){
 const T=m.temp+273.15, gas=293.15/(.101325*T*m.z);
 const area=d=>Math.PI*d*d/4;
 const gasR=8.314/.018, rho=101325/(293.15*gasR);
 // Integrated isothermal Darcy-Weisbach equation, squared pressure loss per q².
 function resistance(dmm,km){
  const d=dmm/1000;
  return m.friction*km*1000/d*m.z*gasR*T*(rho*1000/86400/area(d))**2/1e12;
 }
 function speed(q,dmm,p){return q*1000/86400/(gas*p*area(dmm/1000))}
 const k=new Float64Array(N),phi=new Float64Array(N),capacity=new Float64Array(N);
 const p=new Float64Array(N).fill(m.pressure),balance=new Float64Array(N);
 const trans=9.869233e-16*m.height*1e6*86400*gas/(2*m.mu*.001*1000);
 const right=new Float64Array(N),down=new Float64Array(N);
 let totalCap=0;
 for(let i=0;i<N;i++){
  const x=i%NX,y=Math.floor(i/NX);
  const a=(.6*Math.sin(x*.32+y*.18)+.58*Math.cos(y*.44-x*.12)+.28*Math.cos(.82*x-.51*y))*m.hetero/100;
  k[i]=m.perm*Math.exp(a);phi[i]=m.phi*(1+.14*a);
  capacity[i]=DX*DX*m.height*phi[i]/100*m.saturation/100*gas/1000;
  totalCap+=capacity[i];
 }
 const pair=(a,b)=>trans*2*a*b/(a+b);
 for(let i=0;i<N;i++){
  if(i%NX<NX-1)right[i]=pair(k[i],k[i+1]);
  if(i+NX<N)down[i]=pair(k[i],k[i+NX]);
 }
 const pipes=m.wells.map(w=>{
  const i=w.y*NX+w.x,d=w.pipe-2*w.wall;
  const g=2*9.81*w.depth/(gasR*T*m.z);
  const grav=Math.exp(g),tube=resistance(w.tubing,w.depth/1000)*(grav-1)/g;
  const branch=resistance(d,w.length);
  const wi=2*Math.PI*trans*k[i]/(Math.log(.198*DX/.1)+w.skin);
  return {i,w,d,grav,tube,branch,wi,r:tube+grav*branch};
 });
 const trunk=resistance(m.diameter,m.length);
 let maxStep=3;
 const wiByCell=new Float64Array(N);
 for(const a of pipes)if(a.w.mode!=='off')wiByCell[a.i]=a.wi;
 for(let i=0;i<N;i++){
  const sum=right[i]+down[i]+(right[i-1]||0)+(down[i-NX]||0)+wiByCell[i];
  maxStep=Math.min(maxStep,.88*capacity[i]/(2*m.pressure*sum));
 }
 const rates=new Float64Array(pipes.length);
 function flow(node2){
  let total=0;
  for(let j=0;j<pipes.length;j++){
   const a=pipes[j],w=a.w,head=p[a.i]**2;
   const delta=Math.max(0,head-node2*a.grav);
   const maxRate=2*a.wi*delta/(1+Math.sqrt(1+4*a.wi*a.wi*a.r*delta));
   const target=w.mode==='rate'?w.rate:w.mode==='bhp'?a.wi*Math.max(0,head-w.bhp**2):0;
   rates[j]=Math.min(target,maxRate);total+=rates[j];
  }
  return total;
 }
 function network(){
  const bottom=m.inlet**2;
  let lo=0,hi=flow(bottom);
  if(trunk===0||hi===0)return bottom;
  for(let n=0;n<21;n++){
   const q=(lo+hi)/2;
   if(flow(bottom+trunk*q*q)>q)lo=q;else hi=q;
  }
  const node2=bottom+trunk*hi*hi;
  flow(node2);return node2;
 }
 const result=[],month=365.25/12,steps=Math.ceil(month/maxStep),dt=month/steps;
 let cum=0;
 for(let t=0;t<=12*m.years;t++){
  const node2=network(),node=Math.sqrt(node2);
  let avg=0,rate=0;
  for(let i=0;i<N;i++)avg+=capacity[i]*p[i];
  const wells=pipes.map((a,j)=>{
   const q=rates[j],bhp=Math.sqrt(Math.max(0,p[a.i]**2-q/a.wi));
   rate+=q;
   const target=a.w.mode==='rate'?a.w.rate:a.wi*Math.max(0,p[a.i]**2-a.w.bhp**2);
   return {id:a.w.id,q,bhp,p:p[a.i],head:Math.sqrt(node2+a.branch*q*q),v:speed(q,a.d,node),
    limited:a.w.mode!=='off'&&q+0.01<target};
  });
  result.push({p:p.slice(),rate,avg:avg/totalCap,cum:cum/1000,node,v:speed(rate,m.diameter,m.inlet),wells});
  if(t===12*m.years)break;
  for(let s=0;s<steps;s++){
   if(s)network();
   balance.fill(0);
   for(let i=0;i<N;i++){
    const square=p[i]*p[i];
    if(right[i]){
     const f=right[i]*(square-p[i+1]*p[i+1]);
     balance[i]-=f;balance[i+1]+=f;
    }
    if(down[i]){
     const f=down[i]*(square-p[i+NX]*p[i+NX]);
     balance[i]-=f;balance[i+NX]+=f;
    }
   }
   for(let j=0;j<pipes.length;j++){balance[pipes[j].i]-=rates[j];cum+=rates[j]*dt}
   for(let i=0;i<N;i++)p[i]+=balance[i]*dt/capacity[i];
  }
 }
 return {result,k,phi,totalCap,steps};
}
if(typeof document==='undefined'&&typeof self!=='undefined'){
 self.onmessage=event=>self.postMessage(solve(event.data));
}
