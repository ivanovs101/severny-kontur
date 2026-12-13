const $=id=>document.getElementById(id);
const icons={
 play:'M6 4L20 12 6 20Z',pause:'M8 5V19M16 5V19',plus:'M5 12H19M12 5V19',minus:'M5 12H19',
 info:'M12 22A10 10 0 1 1 12 2A10 10 0 1 1 12 22M12 11V17M12 7V7.3',
 compare:'M3 19V5H9V19ZM15 19V5H21V19Z',download:'M12 3V15M7 10L12 15 17 10M4 16V21H20V16',
 reset:'M4 5V11H10M4 11A8 8 0 1 1 6 18',focus:'M12 19A7 7 0 1 0 12 5A7 7 0 1 0 12 19M12 2V7M12 17V22M2 12H7M17 12H22',
 expand:'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15',close:'M5 5L19 19M5 19L19 5'
};
function icon(name){
 return '<svg viewBox="0 0 24 24" fill="'+(name==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[name]+'"/></svg>';
}
for(const button of document.querySelectorAll('[data-icon]'))button.insertAdjacentHTML('afterbegin',icon(button.dataset.icon));
const fmt=(v,d=1)=>v.toLocaleString('ru-RU',{minimumFractionDigits:d,maximumFractionDigits:d});
const nameOf=w=>'СК-'+String(w.id).padStart(2,'0');
let model=example(),data,reference=null,selected=0,view='3d',tab='wells',month=36,action='',probe=null;
let yaw=.53,tilt=.47,zoom=1,worker,playing,markers=[],cells=[],drag,job=0;
const fields={
 pressure:['Нач. давление','МПа',12,45,.5],perm:['Проницаемость','мД',.5,20,.5],phi:['Пористость','%',10,30,1],
 height:['Мощность','м',5,50,1],saturation:['Газонасыщенность','%',50,100,1],hetero:['Неоднородность','%',0,100,5],
 temp:['Температура','°C',20,120,1],z:['Коэффициент Z','',.7,1.2,.01],mu:['Вязкость','мПа·с',.01,.04,.001],years:['Прогноз','лет',1,15,1],
 inlet:['Давление УКПГ','МПа',2,14,.5],diameter:['Внутр. диаметр','мм',80,500,5],length:['Длина','км',.5,100,.1],
 friction:['Коэф. трения','',.008,.05,.001],rate:['Целевой дебит','тыс. м³/сут',10,1500,5],bhp:['Давление на забое','МПа',1,44,.5],
 skin:['Скин-фактор','',-3,20,.5],tubing:['Внутр. Ø НКТ','мм',40,160,1],pipe:['Наружный Ø','мм',60,350,1],wall:['Толщина стенки','мм',3,20,.5],
 depth:['Глубина','м',500,5000,10]
};
function inputs(keys,well=false){
 const obj=well?model.wells[selected]:model;
 return keys.split(' ').map(key=>{
  const [label,unit,min,max,step]=fields[key];
  return `<label class="field"><div>${label} <span>${unit}</span></div><input type="number" title="${min} – ${max}" data-scope="${well?'well':'field'}" data-field="${key}" min="${min}" max="${max}" step="${step}" value="${obj[key]}"></label>`;
 }).join('');
}
function flags(parent,key,value){
 for(const el of $(parent).querySelectorAll('button'))el.setAttribute('aria-pressed',el.dataset[key]===value);
}
function row(title,value){return '<div class="summary"><span>'+title+'</span><strong>'+value+'</strong></div>'}
function editor(){
 flags('sections','tab',tab);
 const well=model.wells[selected],cur=data.result[month],w=cur.wells[selected];
 let html='';
 if(tab==='rock'){
  html='<h3>Свойства пласта</h3>'+inputs('pressure perm phi height saturation hetero')+
  '<p class="note">Значения пористости и проницаемости задают базовый уровень. Неоднородность меняет их распределение.</p>'+
  '<div class="group"><h3>Свойства газа</h3>'+inputs('temp z mu')+'</div><div class="group"><h3>Расчётная сетка</h3>'+
  row('Ячеек','32 × 24 × 1')+row('Размер ячейки','140 × 140 м')+row('Газ в пласте, нач.',fmt(model.pressure*data.totalCap/1000,0)+' млн м³')+inputs('years')+'</div>';
 }else{
  const list=model.wells.map((a,i)=>{
   const q=cur.wells[i].q;
   return `<button class="well" data-well="${i}" aria-pressed="${i===selected}"><i class="dot ${q>0?'':'off'}"></i>${nameOf(a)}<span class="bar"><i style="width:${100*q/Math.max(1,...cur.wells.map(b=>b.q))}%"></i></span><b>${a.mode==='off'?'—':fmt(q,0)}</b></button>`;
  }).join('');
  const picker='<label class="field">Шлейф<select id="choose">'+model.wells.map((a,i)=>'<option value="'+i+'" '+(selected===i?'selected':'')+'>'+nameOf(a)+'</option>').join('')+'</select></label>';
  if(tab==='wells'){
   html='<div class="row"><h3>Скважины · '+model.wells.length+'</h3><button data-action="add" '+(model.wells.length>=12?'disabled':'')+'>'+icon('plus')+'Добавить</button></div>'+
   '<p class="sub">Дебит, тыс. м³/сут</p>'+list+'<div class="group"><div class="row"><h3>'+nameOf(well)+'</h3><small>I '+(well.x+1)+' · J '+(well.y+1)+'</small></div>'+
   '<label class="field">Режим<select id="mode">'+[['rate','По дебиту'],['bhp','По давлению'],['off','Закрыта']].map(([key,title])=>'<option value="'+key+'" '+(key===well.mode?'selected':'')+'>'+title+'</option>').join('')+'</select></label>'+
   inputs((well.mode==='off'?'':well.mode+' ')+'skin tubing depth',true)+
   '<div class="row"><button data-action="move">Перенести</button><button data-action="delete" '+(model.wells.length===1?'disabled':'')+'>Удалить</button></div></div>'+
   '<div class="group"><h3>На выбранную дату</h3>'+row('В ячейке',fmt(w.p,2)+' МПа')+row('На забое',fmt(w.bhp,2)+' МПа')+
   row('В начале шлейфа',w.q?fmt(w.head,2)+' МПа':'—')+(w.limited?'<p class="warn">Дебит ограничен противодавлением и потерями в трубах.</p>':'')+'</div>';
  }else{
   html='<h3>УКПГ и общий коллектор</h3>'+inputs('inlet diameter length friction')+
    row('Давление в узле',fmt(cur.node,2)+' МПа')+row('Скорость на выходе',fmt(cur.v,2)+' м/с')+
    '<div class="group"><h3>Линия от скважины</h3>'+picker+inputs('pipe wall length',true)+
    row('Внутренний Ø',fmt(well.pipe-2*well.wall,0)+' мм')+row('Потери в шлейфе',fmt(w.head-cur.node,3)+' МПа')+
    row('Скорость на выходе',fmt(w.v,2)+' м/с')+'</div><p class="note">Для всех линий принят один коэффициент трения Дарси. Длины задаются вручную.</p>';
  }
 }
 $('editor').innerHTML=html+'<p class="note">Изменения пересчитываются автоматически.</p>';
}
function setMode(mode){
 action=mode;
 if(mode&&view==='net')view='2d';
 probe=null;
 draw();
}
function choose(i){
 selected=i;
 if(tab==='rock')tab='wells';
 action='';probe=null;refresh();
}
function dialog(title,body){
 $('modalTitle').textContent=title;$('content').innerHTML=body;
 $('modal').showModal();
}
$('close').onclick=()=>$('modal').close();
$('info').onclick=()=>dialog('Как устроена модель',
 '<p>Задайте параметры слева. Для расстановки скважин нажмите «Добавить» и выберите ячейку. Время можно менять прямо на графике.</p>'+
 '<p>Синтетическая залежь размером 4,48 × 3,36 км. Один газонасыщенный слой с закрытым контуром. Форма кровли показана с вертикальным преувеличением. Сетка по толщине условная.</p>'+
 '<p>Баланс газа решается по ячейкам явным методом. Межблочный поток пропорционален разности квадратов давлений. Для притока принят радиальный профиль и радиус скважины 0,1 м. Вязкость и Z постоянны.</p>'+
 '<p>При расчёте сети учитываются трение, вес газа в НКТ и общее противодавление. Если заданный отбор недостижим, расчёт снижает дебит. Шлейфы горизонтальны, газ изотермический. Стандартные условия — 20 °C и 101,325 кПа.</p>'+
 '<p>Все настройки действуют с начала прогноза. Обводнение, конденсация и теплоперенос исключены. Модель предназначена для учебных экспериментов.</p>');
$('sections').onclick=e=>{
 const b=e.target.closest('button');if(!b||!data)return;
 tab=b.dataset.tab;
 if(tab==='pipes')view='net';else if(view==='net')view='3d';
 action='';probe=null;refresh();
};
$('views').onclick=e=>{
 const b=e.target.closest('button');if(!b||!data)return;
 view=b.dataset.view;
 if(view==='net')tab='pipes';
 else if(tab==='pipes')tab='wells';
 probe=null;action='';refresh();
};
$('editor').onchange=e=>{
 const el=e.target;
 if(el.id==='choose'){choose(+el.value);return}
 if(el.id==='mode')model.wells[selected].mode=el.value;
 else if(el.dataset.field){
  const obj=el.dataset.scope==='well'?model.wells[selected]:model;
  const key=el.dataset.field;
  if(!el.value||!el.checkValidity()){
   const [label,unit,min,max,step]=fields[key];
   el.value=obj[key];
   dialog('Проверьте значение','<p>'+label+' — от '+min+' до '+max+' '+unit+', шаг '+step+'.</p>');
   return;
  }
  obj[key]=+el.value;
 }else return;
 calculate();
};
$('editor').onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.well!==undefined){choose(+b.dataset.well);return}
 const a=b.dataset.action;
 if(a==='delete'){
  dialog('Удалить '+nameOf(model.wells[selected])+'?','<p>Прогноз будет пересчитан без этой скважины.</p><button id="confirm" class="primary">Удалить</button>');
  $('confirm').onclick=()=>{model.wells.splice(selected,1);selected=0;$('modal').close();calculate()};
 }else if(a){setMode(action===a?'':a);$('scene').scrollIntoView({block:'nearest'})}
};
function stop(){
 clearInterval(playing);playing=null;$('animate').innerHTML=icon('play');$('animate').setAttribute('aria-label','Воспроизвести прогноз');
}
$('editor').addEventListener('keydown',e=>{
 if(e.key==='Enter'&&e.target.type==='number')e.target.blur();
});
function calculate(){
 stop();action='';probe=null;
 const id=++job;
 if(worker)worker.terminate();
 $('busy').hidden=false;
 $('editor').inert=true;
 for(const key of ['sections','views','time','save','export','animate','run','layer','series','reset'])$(key).inert=true;
 function ready(value){
  if(id!==job)return;
  data=value;
  $('busy').hidden=true;$('editor').inert=false;
  for(const key of ['sections','views','time','save','export','animate','run','layer','series','reset'])$(key).inert=false;
  month=Math.min(month,data.result.length-1);$('time').max=data.result.length-1;refresh();
 }
 function fallback(){if(id===job)ready(solve(model))}
 try{
  worker=new Worker('solver.js?v=1');
  worker.onmessage=e=>ready(e.data);
  worker.onerror=fallback;worker.postMessage(model);
 }catch{fallback()}
}
$('run').onclick=calculate;
$('reset').onclick=()=>{
 dialog('Вернуть исходную модель?','<p>Настройки пласта, сети и скважин вернутся к демонстрационным значениям.</p><button class="primary" id="confirm">Сбросить</button>');
 $('confirm').onclick=()=>{model=example();month=36;selected=0;reference=null;$('modal').close();resetView();calculate()};
};
const savedKey='kontur.base.v1';
function savedModel(){
 try{
  const saved=JSON.parse(localStorage.getItem(savedKey));
  if(!saved||!Array.isArray(saved.wells)||!saved.wells.length||saved.wells.length>12)return null;
  const valid=(source,template)=>Object.keys(template).every(key=>{
   if(key==='wells')return true;
   if(key==='mode')return ['rate','bhp','off'].includes(source.mode);
   if(key==='id')return Number.isSafeInteger(source.id)&&source.id>0;
   if(key==='x'||key==='y')return Number.isInteger(source[key])&&source[key]>=0&&source[key]<(key==='x'?NX:NY);
   const v=source[key],field=fields[key];
   return Number.isFinite(v)&&v>=field[2]&&v<=field[3]&&(key!=='years'||Number.isInteger(v));
  });
  const base=example();
  if(!valid(saved,base)||!saved.wells.every(w=>valid(w,base.wells[0])))return null;
  if(new Set(saved.wells.map(w=>w.y*NX+w.x)).size!==saved.wells.length)return null;
  return saved;
 }catch{return null}
}
$('save').onclick=()=>{
 const saved=savedModel();
 dialog('Сравнение сценариев','<p>Зафиксируйте текущий расчёт и измените параметры. На графике появится вторая линия. Базовый сценарий можно загрузить после обновления страницы в этом браузере.</p><button id="pin" class="primary">'+(reference?'Обновить базу':'Зафиксировать базу')+'</button>'+((reference||saved)?'<button id="restore">Загрузить базу</button>':'')+(reference?'<button id="clear">Убрать сравнение</button>':''));
 $('pin').onclick=()=>{
  reference={model:structuredClone(model),data};
  $('modal').close();refresh();
  try{localStorage.setItem(savedKey,JSON.stringify(model))}
  catch{dialog('База сохранена до перезагрузки','<p>Браузер запретил постоянное хранение. Сравнение доступно на этой странице.</p>')}
 };
 if(reference||saved){
  $('restore').onclick=()=>{model=structuredClone(reference?.model||saved);selected=0;$('modal').close();calculate()};
 }
 if(reference){
  $('clear').onclick=()=>{reference=null;$('modal').close();refresh()};
 }
};
$('export').onclick=()=>{
 const rows=[['Месяц','Скважина','Дебит, тыс. м³/сут','Забой, МПа','Ячейка, МПа','Начало шлейфа, МПа','Скорость в шлейфе, м/с','Всего, тыс. м³/сут','Добыча, млн м³','Среднее давление, МПа','Узел, МПа','УКПГ, МПа','Скорость коллектора, м/с']];
 data.result.forEach((s,t)=>s.wells.forEach(w=>rows.push([t,nameOf(w),w.q,w.bhp,w.p,w.q?w.head:'',w.v,s.rate,s.cum,s.avg,s.node,model.inlet,s.v])));
 const csv=rows.map(row=>row.map(x=>typeof x==='number'?String(+x.toFixed(5)).replace('.',','):x).join(';')).join('\r\n');
 const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='Kontur.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
};

const palette=['#27348b','#255dd5','#178fea','#17bfdb','#29d2ac','#8adc72','#e3df53','#ffc04c','#fd8040','#e64a32'];
function color(t,light=1){
 const n=Math.max(0,Math.min(.99999,t))*(palette.length-1),i=Math.floor(n);
 const a=parseInt(palette[i].slice(1),16),b=parseInt(palette[i+1].slice(1),16);
 return 'rgb('+[16,8,0].map(shift=>Math.round(light*((a>>shift&255)*(1-n+i)+(b>>shift&255)*(n-i)))).join(',')+')';
}
function surface(canvas){
 const w=canvas.clientWidth,h=canvas.clientHeight,r=Math.min(devicePixelRatio,2);
 if(canvas.width!==Math.round(w*r)||canvas.height!==Math.round(h*r)){canvas.width=Math.round(w*r);canvas.height=Math.round(h*r)}
 const c=canvas.getContext('2d');c.setTransform(r,0,0,r,0,0);c.clearRect(0,0,w,h);return {c,w,h};
}
function path(c,points,stroke,width=1,fill=''){
 c.beginPath();for(const [x,y] of points)c.lineTo(x,y);
 if(fill){c.closePath();c.fillStyle=fill;c.fill()}
 if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
}
function dot(c,x,y,r,fill,stroke,width=1){
 c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=fill;c.fill();
 if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
}
function label(c,str,x,y,align='center',color='#405975',size=12,bold=false){
 c.font=(bold?'600 ':'')+size+'px "Segoe UI", Arial, sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;c.fillText(str,x,y);
}
function badge(c,str,x,y,active=false){
 c.font='600 12px "Segoe UI", Arial, sans-serif';
 const w=c.measureText(str).width+16;
 c.shadowColor='#122e542a';c.shadowBlur=6;c.shadowOffsetY=2;
 c.beginPath();c.roundRect(x-w/2,y-11,w,22,6);c.fillStyle=active?'#145ee6':'#fff';c.fill();
 c.shadowColor='transparent';c.shadowOffsetY=0;c.shadowBlur=0;
 label(c,str,x,y,'center',active?'white':'#152b4c',12,true);
}
function draw(){
 if(!data)return;
 const {c,w,h}=surface($('map'));
 if(!w||!h)return;
 markers=[];cells=[];
 flags('views','view',view);
 for(const id of ['zoomIn','zoomOut','home'])$(id).style.display=view==='net'?'none':'';
 $('layer').style.visibility=view==='net'?'hidden':'visible';
 $('stamp').textContent=view==='net'?'Единая сеть':'32 × 24 × 1';
 $('hint').textContent=action?(action==='add'?'Выберите ячейку для новой скважины':'Выберите новое положение')+' · Esc для отмены':
 view==='net'?'Выберите шлейф или скважину':view==='3d'?'Тяните для вращения · Нажмите на ячейку':'Выберите ячейку или скважину';
 $('probe').hidden=true;$('legend').hidden=view==='net';
 $('map').style.cursor=action?'crosshair':view==='3d'?'grab':'pointer';
 const cur=data.result[month];
 if(view==='net'){networkView(c,w,h,cur);return}
 const flat=view==='2d',layer=$('layer').value;
 const values=layer==='p'?cur.p:layer==='k'?data.k:layer==='phi'?data.phi:cur.p.map(p=>model.pressure-p);
 const unit={p:'МПа',drop:'МПа',k:'мД',phi:'%'}[layer];
 const lo=Math.min(...values),hi=Math.max(...values),span=hi-lo;
 $('legend').innerHTML=unit+'<div class="gradient" style="background:linear-gradient(to top,'+palette.join(',')+')">'+
 (span<.00001?'<span style="top:50%">'+fmt(lo)+'</span>':Array.from({length:5},(_,i)=>'<span style="top:'+i*25+'%">'+fmt(hi-span*i/4)+'</span>').join(''))+'</div>';
 if(span<.00001)$('legend').lastChild.style.background=color(.5);
 const ang=flat?0:yaw,cos=Math.cos(ang),sin=Math.sin(ang);
 const elevation=flat?1:Math.sin(tilt),vertical=flat?0:Math.cos(tilt);
 const small=w<560;
 const size=zoom*Math.min((w-(small?54:152))/(NX*Math.abs(cos)+NY*Math.abs(sin)),(h-(small?111:flat?105:82))/((NX*Math.abs(sin)+NY*Math.abs(cos))*elevation+7.6*vertical));
 const cx=w/2+(small?0:8),cy=h*.52+(flat?0:size*.12);
 function project(x,y,z=0){
  const u=x-NX/2,v=y-NY/2;
  return [cx+size*(u*cos-v*sin),cy+size*((u*sin+v*cos)*elevation-z*vertical)];
 }
 function roof(x,y){
  return 3.8*Math.exp(-((x-17)**2/113+(y-12)**2/58))+.83*Math.sin(x*.31-y*.18)+.6*Math.cos(.42*y+.11*x)-.45;
 }
 const thickness=2.15+.05*model.height;
 const grid=[];
 for(let y=0;y<=NY;y++){
  const row=[];
  for(let x=0;x<=NX;x++)row.push(project(x,y,roof(x,y)));
  grid.push(row);
 }
 const shade=[[0,0],[NX,0],[NX,NY],[0,NY]].map(([x,y])=>project(x,y,-thickness-1));
 if(!flat){c.shadowColor='#253b6070';c.shadowBlur=24;c.shadowOffsetY=11;path(c,shade,'',0,'#2d4d7022');c.shadowColor='transparent';c.shadowBlur=c.shadowOffsetY=0}
 const faces=[];
 for(let y=0;y<NY;y++)for(let x=0;x<NX;x++){
  const id=y*NX+x,t=span>.00001?(values[id]-lo)/span:.5;
  const corners=[grid[y][x],grid[y][x+1],grid[y+1][x+1],grid[y+1][x]];
  const depth=(x+.5)*sin+(y+.5)*cos;
  const light=flat?1:1+.08*(roof(x,y)-roof(x+1,y+1));
  const top={points:corners,id,depth,fill:color(t,light)};
  faces.push(top);
  if(flat)continue;
  function wall(a,b,light){
   const depthPx=thickness*size*vertical;
   const lower=(pt,n)=>[pt[0],pt[1]+depthPx*n/6];
   for(let j=0;j<6;j++){
    const points=[lower(a,j),lower(b,j),lower(b,j+1),lower(a,j+1)];
    faces.push({points,depth:depth+.49,fill:color(t,light-j*.038)});
   }
  }
  if(y===0&&cos<0)wall(corners[0],corners[1],.86);
  if(y===NY-1&&cos>=0)wall(corners[3],corners[2],.86);
  if(x===0&&sin<0)wall(corners[0],corners[3],.71);
  if(x===NX-1&&sin>=0)wall(corners[1],corners[2],.71);
 }
 faces.sort((a,b)=>a.depth-b.depth);
 for(const face of faces){
  path(c,face.points,'#17345950',.65,face.fill);
  if(face.id!==undefined)cells.push(face);
 }
 if(probe!==null){
  const cell=cells.find(a=>a.id===probe);
  path(c,cell.points,'#fff',2,'#192e5244');
  $('probe').hidden=false;
  $('probe').textContent='I '+(probe%NX+1)+' · J '+(Math.floor(probe/NX)+1)+'   /   '+fmt(cur.p[probe],2)+' МПа   ·   '+fmt(data.k[probe],2)+' мД   ·   '+fmt(data.phi[probe])+' %';
 }
 const sites=model.wells.map((a,i)=>{
  const [x,y]=project(a.x+.5,a.y+.5,roof(a.x+.5,a.y+.5));
  return {x,y,i,well:a};
 }).sort((a,b)=>a.y-b.y);
 for(const {x,y,i,well} of sites){
  const active=i===selected,ink=well.mode==='off'?'#657388':'#102744';
  let ty=y-(flat?23:Math.min(90,Math.max(32,size*4.4)));
  ty=Math.max(18,ty);
  for(const other of markers)if(Math.abs(other.x-x)<59&&Math.abs(other.ty-ty)<24)ty=other.ty-25;
  if(ty<14)ty=y+20;
  if(active)dot(c,x,y,13,'#1464ff40','#ffffff',1.8);
  dot(c,x,y,6,active?'#135dff':ink,'#fff',2);
  if(!flat){
   path(c,[[x,y],[x,ty+10]],'#ffffffc9',4);
   path(c,[[x,y],[x,ty+10]],active?'#145ee6':ink,2);
  }
  badge(c,nameOf(well),x,ty,active);
  markers.push({x,y,ty,i});
 }
 if(!small){
  const x=w-46,y=h-63;
  c.save();c.translate(x,y);c.rotate(ang);
  path(c,[[0,-15],[6,9],[0,5],[-6,9]],'',0,'#354d6b');
  path(c,[[0,-15],[6,9],[0,5]],'',0,'#9bafc3');c.restore();
  label(c,'С',x+Math.sin(ang)*24,y-Math.cos(ang)*24,'center','#365373',12,true);
 }
}
function networkView(c,w,h,cur){
 const left=Math.max(40,w*.13),mid=w*.49,right=w*.77;
 const total=model.wells.length;
 const step=(h-122)/total;
 const y=70+step*total/2;
 const max=Math.max(1,...cur.wells.map(a=>a.q));
 const line=(points,q,active)=>{path(c,points,'#ceddec',8);path(c,points,active?'#165ff2':q?'#31a6c5':'#adbaca',q?2+4*Math.min(1,q/max):2)};
 line([[mid,70+step/2],[mid,70+(total-.5)*step]],cur.rate,false);
 line([[mid,y],[right,y]],cur.rate,false);
 for(const [i,a] of cur.wells.entries()){
  const b=70+(i+.5)*step;
  line([[left,b],[mid,b]],a.q,i===selected);
  dot(c,mid,b,4,'#fff','#6994b2',1.5);
  badge(c,nameOf(a),left,b,selected===i);
  if(step>32)label(c,fmt(a.v)+' м/с',(mid+left)/2,b-13,'center','#304e6c',12,true);
  markers.push({x:left,y:b,ty:b,i,end:mid});
 }
 badge(c,'УКПГ',right,y,true);
 label(c,fmt(model.inlet)+' МПа',right,y+25);
 label(c,'Сборный узел',mid+12,y-57,'left','#1e3655',w<450?11:13,true);
 label(c,fmt(cur.node,2)+' МПа',mid+12,y-36,'left');
 label(c,fmt(cur.v)+' м/с',(mid+right)/2,y+20);
 label(c,fmt(cur.rate,0)+' тыс. м³/сут',right,y+55,'center','#145ee6',w<450?11:13,true);
}
function hit(x,y){
 const m=markers.slice().reverse().find(a=>Math.abs(y-a.ty)<13&&x>a.x-29&&x<(a.end||a.x+29)||Math.hypot(x-a.x,y-a.y)<11);
 if(m&&!action){choose(m.i);return}
 const cell=cells.slice().reverse().find(({points})=>{
  let inside=false;
  for(let i=0,j=3;i<4;j=i++){
   const [ax,ay]=points[i],[bx,by]=points[j];
   if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside;
  }
  return inside;
 });
 if(!cell)return;
 const i=cell.id%NX,j=Math.floor(cell.id/NX);
 if(!action){probe=cell.id;draw();return}
 if(model.wells.some(a=>a.x===i&&a.y===j)){$('hint').textContent='Ячейка занята. Выберите другую.';return}
 if(action==='add'){
  model.wells.push({...model.wells[selected],id:Math.max(...model.wells.map(a=>a.id))+1,x:i,y:j,mode:'rate'});
  selected=model.wells.length-1;
 }else Object.assign(model.wells[selected],{x:i,y:j});
 calculate();
}
function resetView(){yaw=.53;tilt=.47;zoom=1;probe=null;draw()}
$('home').onclick=resetView;
function scale(by){zoom=Math.max(.6,Math.min(2.4,zoom*by));draw()}
$('zoomIn').onclick=()=>scale(1.15);$('zoomOut').onclick=()=>scale(1/1.15);
$('expand').onclick=()=>document.body.classList.toggle('wide');
document.addEventListener('keydown',e=>{if(e.key==='Escape'){document.body.classList.remove('wide');setMode('')}});
const map=$('map');
map.onpointerdown=e=>{
 if(!data||!$('busy').hidden||drag||e.button!==0)return;
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,tilt};map.setPointerCapture(e.pointerId);
};
map.onpointermove=e=>{
 if(!drag||e.pointerId!==drag.id)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(Math.hypot(dx,dy)>4)drag.moved=true;
 if(drag.moved&&view==='3d'){yaw=drag.yaw+dx*.008;tilt=Math.min(1.42,Math.max(.35,drag.tilt+dy*.006));draw()}
};
map.onpointerup=e=>{
 if(!drag||e.pointerId!==drag.id)return;
 if(!drag.moved&&$('busy').hidden)hit(e.offsetX,e.offsetY);
 drag=null;
};
map.onlostpointercapture=()=>drag=null;

function chart(){
 if(!data)return;
 const {c,w,h}=surface($('chart'));
 const key=$('series').value;
 const id=model.wells[selected].id;
 const read=s=>key==='well'||key==='bhp'?s.wells.find(a=>a.id===id)?.[key==='well'?'q':key]:s[key];
 const current=data.result.map(read);
 const baseline=reference?.data.result.slice(0,current.length).map(read);
 const compare=baseline&&baseline[0]!==undefined;
 const max=Math.max(1,...current,...(compare?baseline:[]))*1.12;
 const x=i=>50+i/(current.length-1)*(w-70),y=v=>h-23-(h-35)*v/max;
 const format=v=>fmt(v,max<70?1:0);
 const tick=model.years>7?2:1;
 for(let i=0;i<3;i++){
  const n=max*i/2;
  path(c,[[x(0),y(n)],[w-20,y(n)]],'#e1e9f2');
  label(c,format(n),42,y(n),'right','#62768c',11);
 }
 for(let year=0;year<=model.years;year+=w<540?Math.ceil(model.years/4):tick){
  label(c,year+' г.',x(year*12),h-8,'center','#586e88',11);
 }
 const points=current.map((n,i)=>[x(i),y(n)]);
 const gradient=c.createLinearGradient(0,0,0,h);
 gradient.addColorStop(0,'#3781fc45');gradient.addColorStop(1,'#3781fc02');
 path(c,[[x(0),y(0)],...points,[x(current.length-1),y(0)]],'',0,gradient);
 path(c,points,'#1662ed',2.4);
 if(compare){c.setLineDash([6,4]);path(c,baseline.map((n,i)=>[x(i),y(n)]),'#e37b20',2);c.setLineDash([])}
 const [px,py]=points[month];path(c,[[px,5],[px,y(0)]],'#1b67df9a',1.4);dot(c,px,py,5,'#145ee6','#fff',2);
 if(compare&&baseline[month]!=null)dot(c,px,y(baseline[month]),4,'#e37b20','#fff',1.5);
 const caption=(key==='well'||key==='bhp'?nameOf(model.wells[selected])+' · ':'')+format(current[month])+(compare&&baseline[month]!=null?' / '+format(baseline[month]):'');
 badge(c,caption,Math.max(92,Math.min(w-80,px)),py>38?py-18:py+18,true);
 $('key').innerHTML='<span>Текущий</span>'+(compare?'<span>База</span>':'');
}
function refresh(){
 if(!data)return;
 const s=data.result[month];
 const metrics=[['Дебит газа',fmt(s.rate,0),'тыс. м³/сут'],['Добыто газа',fmt(s.cum,0),'млн м³'],['Давление пласта',fmt(s.avg,2),'МПа'],['В работе',s.wells.filter(w=>w.q>0).length+' / '+model.wells.length,'скв.']];
 $('metrics').innerHTML=metrics.map(([title,value,unit])=>'<div class="metric"><span>'+title+'</span><b>'+value+'</b><small>'+unit+'</small></div>').join('');
 $('time').value=month;$('date').textContent=Math.floor(month/12)+' г. '+month%12+' мес.';
 $('save').classList.toggle('active',!!reference);
 editor();draw();chart();
}
$('series').onchange=chart;$('layer').onchange=draw;
$('time').oninput=e=>{stop();month=+e.target.value;refresh()};
$('animate').onclick=()=>{
 if(playing){stop();return}
 if(month===data.result.length-1)month=0;
 $('animate').innerHTML=icon('pause');$('animate').setAttribute('aria-label','Пауза');
 playing=setInterval(()=>{
  month++;refresh();
  if(month===data.result.length-1)stop();
 },165);
};
$('editor').addEventListener('focusin',()=>{if(playing)stop()});
new ResizeObserver(()=>{draw();chart()}).observe($('scene'));
calculate();
