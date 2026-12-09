
const wells=[
 {id:'СК-01',x:-2.8,z:-1.6,q:380,p:21.4,d:2860,kind:'Горизонтальная',status:'В добыче'},
 {id:'СК-02',x:-.4,z:-2.0,q:315,p:20.8,d:2940,kind:'Наклонная',status:'В добыче'},
 {id:'СК-03',x:2.4,z:-1.55,q:420,p:22.3,d:3100,kind:'Горизонтальная',status:'В добыче'},
 {id:'СК-04',x:-2.2,z:1.55,q:290,p:19.8,d:2810,kind:'Вертикальная',status:'В добыче'},
 {id:'СК-05',x:.55,z:1.15,q:0,p:22.7,d:3030,kind:'Наклонная',status:'Остановлена'},
 {id:'СК-06',x:2.55,z:1.95,q:0,p:21.9,d:2880,kind:'Вертикальная',status:'Наблюдательная'}
];
const model=document.querySelector('#model'),ctx=model?.getContext('2d'),chart=document.querySelector('#chart');
const details=document.querySelector('#details'), buttons=document.querySelector('#wells');
const nf=new Intl.NumberFormat('ru-RU'); let selected=0, angle=-.64, tilt=.62, zoom=1, markers=[], drag;
const terrain=(x,z)=>.16*Math.sin(x*1.5+z*.8)+.19*Math.cos(z*1.25-x*.4)+.29*Math.sin(x*.65-z*.62);
const bounds=[0,-.52,-1.03,-1.6,-1.94,-2.62];
const rocks=['#809eb7','#a1b6ca','#7792b1','#e0a55c','#546b8a'];
function render(){
 const w=model.clientWidth,h=model.clientHeight,dpr=Math.min(devicePixelRatio,2);
 if(!w||!h)return;
 model.width=w*dpr;model.height=h*dpr;ctx.scale(dpr,dpr);
 const scale=Math.min(w/14,h/8.4)*zoom, c=Math.cos(angle),s=Math.sin(angle),ct=Math.cos(tilt),st=Math.sin(tilt);
 function project([x,y,z]){
  const u=x*c-z*s,v=x*s+z*c;
  return [w/2+u*scale,h*.47-(y+.95)*ct*scale+v*st*scale,v*ct+(y+.95)*st];
 }
 function face(points,fill,stroke){
  ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
  ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.65;ctx.stroke();}
 }
 function path(points,color,width){
  ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke();
 }
 const ax=4.65,az=3.35;
 for(let i=-9;i<=9;i++){
  path([project([i,-2.72,-9]), project([i,-2.72,9])],'#93afc866',1);
  path([project([-9,-2.72,i]), project([9,-2.72,i])],'#93afc866',1);
 }
 const faces=[];
 function add(raw,fill,stroke){
  const pts=raw.map(project);faces.push({pts,fill,stroke,depth:pts.reduce((a,p)=>a+p[2],0)/pts.length});
 }
 const edges=[[[ -ax,-az],[ax,-az],s<0],[[ax,-az],[ax,az],s>0],[[ax,az],[-ax,az],c>0],[[-ax,az],[-ax,-az],s<0]];
 // Which walls face the camera depends on their outward normal in view space.
 edges[0][2]=c<0;
 for(const [a,b,visible] of edges){
  if(!visible)continue;
  for(let i=0;i<34;i++){
   const point=(j,k)=>{const f=j/34,x=a[0]+(b[0]-a[0])*f,z=a[1]+(b[1]-a[1])*f;return[x,bounds[k]+terrain(x,z)*(1-k*.10),z]};
   for(let k=0;k<rocks.length;k++)add([point(i,k),point(i+1,k),point(i+1,k+1),point(i,k+1)],rocks[k],'#36547431');
  }
 }
 const nx=50,nz=36;
 const vertex=(i,j)=>{const x=-ax+i*2*ax/nx,z=-az+j*2*az/nz;return[x,terrain(x,z),z]};
 for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
  const a=vertex(i,j),b=vertex(i+1,j),c=vertex(i+1,j+1),d=vertex(i,j+1);
  const tone=Math.round(132+31*(a[1]+.65)+22*(a[1]-b[1])+6*Math.sin(i*3+j*5));
  add([a,b,c,d],`rgb(${tone-12} ${tone+15} ${tone+36})`,'#e1eef745');
 }
 faces.sort((a,b)=>a.depth-b.depth).forEach(f=>face(f.pts,f.fill,f.stroke));
 const well=wells[selected];
 const start=[well.x,terrain(well.x,well.z),well.z],y=-1.67-(well.d-2800)/1700;
 const route=[start,[well.x,-.82,well.z]];
 if(well.kind==='Горизонтальная')route.push([well.x+.18,y+.3,well.z+.1],[well.x+.56,y,well.z+.19],[well.x+1.58,y,well.z+.33]);
 else route.push([well.x+(well.kind==='Наклонная'?.72:0),y,well.z]);
 ctx.shadowBlur=15;ctx.shadowColor='#ffffff';path(route.map(project),'#1368dc',2.4);ctx.shadowBlur=0;
 markers=wells.map((well,i)=>{
  const [x,y,depth]=project([well.x,terrain(well.x,well.z)+.16,well.z]);
  return{x,y,depth,i,well};
 }).sort((a,b)=>a.depth-b.depth);
 for(const {x,y,i,well} of markers){
  const active=i===selected, color=active?'#1969d2':well.q?'#f5fbff':'#bdcada';
  ctx.beginPath();ctx.arc(x,y,active?8:5,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#3e6389';ctx.lineWidth=2;ctx.stroke();
  ctx.font='600 12px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle=active?'#1262cf':'#f3f8fd';ctx.fillRect(x-23,y-29,46,16);ctx.fillStyle=active?'#ffffff':'#284866';ctx.fillText(well.id,x,y-21);
 }
}
function drawChart(well){
 if(!chart)return;
 const context=chart.getContext('2d'),width=chart.clientWidth,height=chart.clientHeight;
 chart.width=width*2;chart.height=height*2;context.scale(2,2);
 context.font='12px system-ui';context.fillStyle='#385b7e';context.fillText('Дебит за 7 дней',9,16);
 const trend=[.95,.94,1.02,.985,1.025,.97,1].map(r=>Math.round(r*well.q));
 chart.setAttribute('aria-label','Дебит за 7 дней, тыс. м³/сут: '+trend.join(', '));
 context.beginPath();
 trend.forEach((v,i)=>{const x=9+i*(width-18)/6,y=well.q?49-(v/well.q-.95)*175:55;i?context.lineTo(x,y):context.moveTo(x,y)});
 context.strokeStyle='#1262cf';context.lineWidth=2;context.stroke();
}

const byId=id=>document.getElementById(id);
const queryWell=new URLSearchParams(location.search).get('well');
const initialWell=Math.max(0,wells.findIndex(well=>well.id===queryWell));
const wellUrl=(page,well)=>page+'?well='+encodeURIComponent(well.id);

function select(index){
 selected=index;
 const well=wells[index];
 if(details){
  details.innerHTML=`<h2>${well.id}</h2><p class="state">${well.status} · ${well.kind}</p>
  <div class="metric"><small>Дебит газа</small><strong>${nf.format(well.q)}</strong> <em>тыс. м³/сут</em></div>
  <div class="metric"><small>Забойное давление</small><strong>${nf.format(well.p)}</strong> <em>МПа</em></div>
  <div class="metric"><small>Глубина по стволу</small><strong>${nf.format(well.d)}</strong> <em>м</em></div>`;
  [...buttons.children].forEach((button,i)=>button.setAttribute('aria-pressed',i===index));
  byId('follow').href=wellUrl('gas.html',well);
 }
 drawChart(well);
 render();
}
function fillWells(input,index){
 for(const [i,well] of wells.entries())input.add(new Option(well.id,i));
 input.value=index;
}
if(model){
 function scaleBy(multiplier){zoom=Math.max(.65,Math.min(1.7,zoom*multiplier));render();}
document.querySelector('#plus').onclick=()=>scaleBy(1.15);
document.querySelector('#minus').onclick=()=>scaleBy(1/1.15);
document.querySelector('#reset').onclick=()=>{angle=-.64;tilt=.62;zoom=1;render()};
model.addEventListener('pointerdown',e=>{if(drag||e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,a:angle,t:tilt,moved:false};model.setPointerCapture(e.pointerId)});
model.addEventListener('pointermove',e=>{
 if(drag?.id!==e.pointerId)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(Math.hypot(dx,dy)>4)drag.moved=true;
 if(drag.moved){angle=drag.a+dx*.009;tilt=Math.max(.2,Math.min(1.21,drag.t+dy*.008));render()}
});
model.addEventListener('pointerup',e=>{
 if(drag?.id!==e.pointerId)return;
 if(!drag.moved){
  const {left,top}=model.getBoundingClientRect(),x=e.clientX-left,y=e.clientY-top;
  const marker=[...markers].reverse().find(p=>Math.abs(p.x-x)<23&&y-p.y>-30&&y-p.y<10);
  if(marker)select(marker.i);
 }
 drag=null;
});
model.addEventListener('lostpointercapture',()=>{drag=null});
window.addEventListener('resize',()=>{render();drawChart(wells[selected])});

 select(initialWell);
}
if(buttons){
 for(const [i,well] of wells.entries()){
  const button=document.createElement('button');
  button.textContent=well.id;
  button.onclick=()=>select(i);
  buttons.append(button);
 }
 select(initialWell);
 const first=byId('first'),second=byId('second');
 fillWells(first,0);fillWells(second,3);
 function compare(){
  const a=wells[first.value],b=wells[second.value];
  const rows=[
   ['Тип ствола','kind'],['Статус','status'],['Дебит, тыс. м³/сут','q'],
   ['Забойное давление, МПа','p'],['Глубина по стволу, м','d']
  ];
  const format=value=>typeof value==='number'?nf.format(value):value;
  byId('comparison').innerHTML=`<thead><tr><th>Показатель</th><th>${a.id}</th><th>${b.id}</th></tr></thead><tbody>${rows.map(([label,key])=>`<tr><th scope="row">${label}</th><td>${format(a[key])}</td><td>${format(b[key])}</td></tr>`).join('')}</tbody>`;
 }
 first.onchange=second.onchange=compare;
 compare();
}
const routeWell=byId('route-well');
if(routeWell){
 const stages=[
  ['◫','Пласт','Коллектор','Газ заполняет поры коллектора. При отборе перепад давления между пластом и забоем создаёт приток к скважине.'],
  ['⌁','Скважина','Ствол и устье','Газ поступает в ствол и поднимается к устью по насосно-компрессорным трубам. Устьевая арматура позволяет управлять потоком.'],
  ['⇢','Шлейф','Сбор продукции','От устья продукция каждой добывающей скважины идёт по шлейфу на установку комплексной подготовки газа.'],
  ['⊞','УКПГ','Подготовка','На установке комплексной подготовки отделяют капельную жидкость и осушают газ до требований транспорта.'],
  ['◎','Магистраль','Передача газа','Подготовленный газ замеряют на узле учёта и передают в магистральный газопровод.']
 ];
 const routeSteps=byId('route-steps');
 const panel=byId('stage');
 let step=0;
 fillWells(routeWell,initialWell);
 stages.forEach(([icon,name,summary],i)=>{
  const button=document.createElement('button');
  button.innerHTML=`<span aria-hidden="true">${icon}</span><strong>${name}</strong><small>${summary}</small>`;
  button.onclick=()=>{step=i;updateRoute();document.dispatchEvent(new CustomEvent('gas-stage',{detail:i}))};
  routeSteps.append(button);
 });
 function updateRoute(){
  const well=wells[routeWell.value], [,name,summary,description]=stages[step];
  byId('route-status').textContent=well.q
   ? `${well.id} · В добыче · ${nf.format(well.q)} тыс. м³/сут на устье`
   : `${well.id} · ${well.status} · Текущего потока нет. Показана общая схема месторождения.`;
  [...routeSteps.children].forEach((button,i)=>button.setAttribute('aria-pressed',i===step));
  panel.innerHTML=`<p class="eyebrow">${summary}</p><h3>${name}</h3><p>${description}</p>`;
  byId('back-well').href=wellUrl('wells.html',well);
 }
 routeWell.onchange=updateRoute;
 updateRoute();
}
