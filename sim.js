const $=id=>document.getElementById(id);
const icons={
 layers:'M2 7L12 2L22 7L12 12ZM2 12L12 17L22 12M2 17L12 22L22 17',
 camera:'M3 7H7L9 4H15L17 7H21V20H3ZM16 13A4 4 0 1 1 8 13A4 4 0 1 1 16 13',
 table:'M3 4H21V20H3ZM3 10H21M3 15H21M10 4V20',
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
let yaw=-.48,tilt=.55,zoom=1,worker,playing,markers=[],cells=[],drag,job=0;
const cases=new Map();
const fluidInfo=()=>fluids[model.fluid];
const rateUnit=()=>fluidInfo().liquid?'м³/сут':'тыс. м³/сут';
const cumUnit=()=>fluidInfo().liquid?'тыс. м³':'млн м³';
let level=0,draft=null,lastGood=null;
const contactName=()=>fluidInfo().liquid?'ВНК':'ГВК';
const fields={
 upper:['К₁ · множитель k','',.1,3,.05],middle:['К₂ · множитель k','',.1,3,.05],lower:['К₃ · множитель k','',.1,3,.05],
 vertical:['Межслойная связь','',0,2,.01],contact:['Глубина контакта','м',2890,3100,1],
 waterMu:['Вязкость воды','мПа·с',.3,3,.05],inject:['Закачка','м³/сут',1,2500,1],ceiling:['Предельное Рзаб','МПа',5,65,.5],
 net:['Песчанистость','%',35,100,1],contrast:['Изменчивость толщины','%',0,100,5],
 anis:['Анизотропия Ky/Kx','',.1,3,.1],seal:['Связь через границу','',0,1,.05],
 molar:['Молярная масса','г/моль',16,38,.5],yieldKg:['Выход конденсата','г/м³',5,600,1],
 density:['Плотность в линии','кг/м³',600,1250,1],volume:['Объёмный коэф. B','',.9,1.8,.01],
 compress:['Общая сжимаемость','1/МПа',.0005,.008,.0001],
 start:['Месяц запуска','',0,180,1],lift:['Напор насоса','МПа',0,25,.5],radius:['Радиус ствола','м',.06,.22,.01],
 pressure:['Нач. давление','МПа',12,45,.5],perm:['Проницаемость','мД',.5,80,.5],phi:['Пористость','%',10,30,1],
 height:['Мощность','м',5,50,1],saturation:['Газонасыщенность','%',50,100,1],hetero:['Неоднородность','%',0,100,5],
 temp:['Температура','°C',20,120,1],z:['Коэффициент Z','',.7,1.2,.01],mu:['Вязкость','мПа·с',.01,.04,.001],years:['Прогноз','лет',1,15,1],
 inlet:['Давление УКПГ','МПа',0.5,14,.5],diameter:['Внутр. диаметр','мм',80,500,5],length:['Длина','км',.5,100,.1],
 friction:['Коэф. трения','',.008,.05,.001],rate:['Целевой дебит','тыс. м³/сут',1,2000,1],bhp:['Давление на забое','МПа',1,44,.5],
 skin:['Скин-фактор','',-3,20,.5],tubing:['Внутр. Ø НКТ','мм',40,160,1],pipe:['Наружный Ø','мм',60,350,1],wall:['Толщина стенки','мм',3,20,.5],
 depth:['Глубина','м',500,5000,10]
};
function adapt(){
 const info=fluidInfo();
 $('fluid').value=model.fluid;
 fields.rate[1]=rateUnit();
 fields.inlet[0]='Давление · '+info.station;
 fields.saturation[0]='Насыщенность';
 fields.mu=info.liquid?['Вязкость','мПа·с',.3,25,.01]:['Вязкость','мПа·с',.01,.05,.001];
 fields.perm[3]=info.liquid?80:25;
 fields.contact[0]='Начальный '+contactName();
 $('front').parentElement.hidden=model.fluid==='water';
 const types={inj:'Закачка, м³/сут',injCum:'Закачано, тыс. м³',rate:'Дебит '+info.phase+', '+rateUnit(),avg:'Давление, МПа',cum:'Добыча, '+cumUnit(),recovery:'Извлечение, %',v:'Скорость, м/с',
  node:'Давление в узле, МПа',well:'Дебит скважины, '+rateUnit(),bhp:'На забое, МПа',head:'Давление в линии, МПа',wellCum:'Добыча скважины, '+cumUnit()};
 if(model.fluid!=='water')Object.assign(types,{wat:'Попутная вода, м³/сут',cut:'Доля воды, % об.',watCum:'Добыто воды, тыс. м³',wellCut:'Доля воды скважины, % об.'});
 if(model.fluid==='rich')Object.assign(types,{cond:'Конденсат, т/сут',condCum:'Конденсат, тыс. т'});
 const key=$('series').value;
 $('series').replaceChildren(...Object.entries(types).map(([v,name])=>new Option(name,v)));
 $('series').value=types[key]?key:'rate';
}
$('fluid').onchange=()=>{
 const next=$('fluid').value;draft=null;
 cases.set(model.fluid,{model,reference,month,selected});
 const previous=cases.get(next);
 model=previous?.model||example(next);selected=previous?.selected??0;
 month=previous?.month??36;reference=previous?.reference||null;
 adapt();calculate();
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
 flags('sections','tab',tab);$('flood').setAttribute('aria-pressed',tab==='flood');
 const well=model.wells[selected],cur=data.result[month],w=cur.wells[selected];
 let html='';
 if(tab==='flood'){
  const info=fluidInfo();
  html='<div class="row"><h3>Заводнение</h3><button data-action="waterMap">Карта воды</button></div>'+
   '<label class="field">Скважина<select id="choose">'+model.wells.map((a,i)=>'<option value="'+i+'" '+(i===selected?'selected':'')+'>'+nameOf(a)+'</option>').join('')+'</select></label>'+
   '<label class="field">Назначение<select id="mode">'+[['inject','Нагнетание'],['rate','Добыча по дебиту'],['bhp','Добыча по Рзаб'],['off','Закрыта']].map(([key,title])=>'<option value="'+key+'" '+(key===well.mode?'selected':'')+'>'+title+'</option>').join('')+'</select></label>'+
   (well.mode==='inject'?inputs('inject ceiling start',true)+row('Факт. закачка',fmt(w.inj,1)+' м³/сут')+row('Рзаб',fmt(w.bhp,2)+' МПа'):'<p class="note">Выберите «Нагнетание», чтобы закачивать воду в ячейки ствола.</p>')+
   '<div class="group"><h3>Баланс воды</h3>'+row('Закачано',fmt(cur.injCum,2)+' тыс. м³')+
   row('Закачка',fmt(cur.inj,1)+' м³/сут')+
   (model.fluid==='water'?'':row('Попутная вода',fmt(cur.wat,2)+' м³/сут')+row('Доля воды по объёму',fmt(cur.cut,2)+' %')+inputs('contact waterMu')+
   '<p class="note">Условный '+contactName()+' проходит посередине между начальной связанной водой и полным насыщением водой. Пунктир показывает исходное положение, сплошная линия — текущее.</p>')+'</div>';
 }else if(tab==='pvt'){
  const info=fluidInfo();
  html='<h3>'+info.title+'</h3>'+inputs(info.liquid?'mu density volume compress':'temp z mu molar'+(model.fluid==='rich'?' yieldKg':''))+
   '<p class="note">'+(info.liquid?'Линейная упругая ёмкость жидкости. B связывает пластовый объём со стандартным.':'Газ рассчитывается при постоянных Z и вязкости.')+'</p>'+
   '<div class="group"><h3>На выбранную дату</h3>'+row('Давление',fmt(cur.avg,2)+' МПа')+
   row('Извлечение',fmt(cur.recovery,2)+' %')+
   row('В пласте',fmt(data.initial/1000-cur.cum+(model.fluid==='water'?cur.injCum/model.volume:0),1)+' '+cumUnit())+
   (info.liquid?row('Массовый расход',fmt(cur.rate*model.volume*model.density/1000)+' т/сут'):
   row('Плотность газа',fmt(cur.avg*1e6*model.molar/(8314*model.z*(model.temp+273.15)))+' кг/м³'))+'</div>';
  if(model.fluid==='rich')html+='<div class="group"><h3>Конденсат на поверхности</h3>'+row('За сутки',fmt(cur.cond,2)+' т')+row('Накоплено',fmt(cur.condCum,2)+' тыс. т')+'<p class="note">Выход постоянный. Выпадение конденсата в пласте не моделируется.</p></div>';
  html+='<p class="note">Для каждого флюида открыт отдельный набор параметров. Можно переключаться между ними в течение сеанса.</p>';
 }else if(tab==='rock'){
  html='<h3>Свойства пласта</h3>'+inputs('pressure perm phi height net '+(model.fluid==='water'?'':'saturation ')+'hetero contrast anis seal')+
  '<p class="note">Связь между столбцами I = 16 и 17 меняется от 0 (экран) до 1 (полная связь).</p>'+
  '<div class="group"><h3>Слои пласта</h3>'+inputs('upper middle lower vertical')+'<p class="note">Доли толщины сверху вниз — 29, 40 и 31 %. При нулевой межслойной связи переток отсутствует.</p></div><div class="group"><h3>Расчётная сетка</h3>'+
  row('Ячеек','32 × 24 × 3')+row('Размер ячейки','140 × 140 м')+row('Начальный объём',fmt(data.initial/1000,0)+' '+cumUnit())+inputs('years')+'</div>';
 }else{
  const list=model.wells.map((a,i)=>{
   const q=a.mode==='inject'?cur.wells[i].inj:cur.wells[i].q;
   return `<button class="well" data-well="${i}" aria-pressed="${i===selected}"><i class="dot ${a.mode==='inject'?'inj':q>0?'':'off'}"></i>${nameOf(a)}<span class="bar"><i style="width:${100*q/Math.max(1,...cur.wells.map(b=>Math.max(b.q,b.inj)))}%"></i></span><b>${a.mode==='off'?'—':a.start>month?'план':(a.mode==='inject'?'+':'')+fmt(q,0)}</b></button>`;
  }).join('');
  const picker='<label class="field">Шлейф<select id="choose">'+model.wells.map((a,i)=>'<option value="'+i+'" '+(selected===i?'selected':'')+'>'+nameOf(a)+'</option>').join('')+'</select></label>';
  if(tab==='wells'){
   html='<div class="row"><h3>Скважины · '+model.wells.length+'</h3><button data-action="add" '+(model.wells.length>=12?'disabled':'')+'>'+icon('plus')+'Добавить</button></div>'+
   '<p class="sub">Дебит, '+rateUnit()+' · + закачка, м³/сут</p>'+list+'<div class="group"><div class="row"><h3>'+nameOf(well)+'</h3><small>I '+(well.x+1)+' · J '+(well.y+1)+'</small></div>'+
   '<label class="field">Режим<select id="mode">'+[['rate','По дебиту'],['bhp','По давлению'],['inject','Нагнетание'],['off','Закрыта']].map(([key,title])=>'<option value="'+key+'" '+(key===well.mode?'selected':'')+'>'+title+'</option>').join('')+'</select></label>'+
   trajectoryPanel(well)+
   inputs((well.mode==='off'?'':well.mode==='inject'?'inject ceiling ':well.mode+' ')+'start skin radius'+(well.mode==='inject'?'':' tubing depth'+(fluidInfo().liquid?' lift':'')),true)+
   '<div class="row"><button data-action="move">Перенести</button><button data-action="delete" '+(model.wells.length===1?'disabled':'')+'>Удалить</button></div></div>'+
   '<div class="group"><h3>На выбранную дату</h3>'+(well.mode==='inject'?row('Закачано',fmt(w.injCum,2)+' тыс. м³'):row('Добыча',fmt(w.cum,2)+' '+cumUnit())+row('Попутная вода',fmt(w.wat,2)+' м³/сут'))+row('В ячейке',fmt(w.p,2)+' МПа')+row('На забое',fmt(w.bhp,2)+' МПа')+
   row('В начале шлейфа',w.q?fmt(w.head,2)+' МПа':'—')+(w.limited?'<p class="warn">Режим ограничен доступным перепадом давления.</p>':'')+'</div>';
  }else{
   html='<h3>'+fluidInfo().station+' и общий коллектор</h3>'+inputs('inlet diameter length friction')+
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
 if(mode&&(view==='net'||view==='cut'))view='2d';
 probe=null;
 draw();
}
function choose(i){
 selected=i;
 if(view==='cut')$('rowCut').value=model.wells[selected].y+1;
 if(tab!=='pipes'&&tab!=='flood')tab='wells';
 action='';probe=null;refresh();
}
function dialog(title,body){
 $('modalTitle').textContent=title;$('content').innerHTML=body;
 $('modal').showModal();
}
$('close').onclick=()=>$('modal').close();
$('info').onclick=()=>dialog('Как устроена модель',
 '<p>Задайте параметры слева. Для расстановки скважин нажмите «Добавить» и выберите ячейку. Время можно менять прямо на графике.</p>'+
 '<p>Синтетическая залежь размером 4,48 × 3,36 км. Три сообщающихся расчётных слоя, 2 304 ячейки, закрытый внешний контур. Вертикальный масштаб преувеличен. Сечения показывают эффективную толщину и глубину кровли. Глубина скважины задаётся отдельно. Слой K выбирается над картой. Точки траектории задаются по ячейкам. У нескольких ветвей общее начало. Зарезки влияют на отбор через индексы вскрытых ячеек.</p>'+
 '<p>Баланс по ячейкам решается явным методом. Поток между ячейками зависит от перепада давления и фазовых подвижностей. Ёмкость линеаризована при начальном давлении. Для газа приток к стволу зависит от разности квадратов давлений. Вязкость и Z постоянны.</p>'+
 '<p>При расчёте сети учитываются трение, вес флюида в НКТ и общее противодавление. Если заданный отбор недостижим, расчёт снижает дебит. Шлейфы горизонтальны, газ изотермический. Стандартные условия — 20 °C и 101,325 кПа.</p>'+
 '<p>Месяц запуска задаётся от начала прогноза. У каждого флюида свои исходные условия. Для газоконденсатного режима задан постоянный выход на поверхности. Вытеснение водой рассчитывается с квадратичными относительными проницаемостями. Гравитационная сегрегация, капиллярность и выпадение конденсата в пласте исключены. Доля воды дана по объёму при опорных пластовых условиях. В сети смесь заменена эквивалентным потоком основного флюида. Нагнетание задано отдельно от сети сбора. Модель предназначена для учебных экспериментов.</p>');
$('sections').onclick=e=>{
 const b=e.target.closest('button');if(!b||!data)return;
 tab=b.dataset.tab;
 if(tab==='pipes')view='net';else if(view==='net')view='3d';
 action='';probe=null;refresh();
};
$('views').onclick=e=>{
 const b=e.target.closest('button');if(!b||!data)return;
 view=b.dataset.view;
 if(view==='cut')$('rowCut').value=model.wells[selected].y+1;
 if(view==='net')tab='pipes';
 else if(tab==='pipes')tab='wells';
 probe=null;action='';refresh();
};
$('editor').onchange=e=>{
 const el=e.target;
 if(el.id==='choose'){choose(+el.value);return}
 if(el.id==='zone'){model.wells[selected].zone=+el.value;level=Math.max(0,+el.value-1);calculate();return}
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
 if(a==='waterMap'){showFlood();return}
 if(a==='trajectory'){startPath();return}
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
 const id=++job;lockCalculation(true);
 $('map').inert=true;
 if(worker)worker.terminate();
 $('busy').hidden=false;
 $('editor').inert=true;
 for(const key of ['excel','fluid','results','sections','views','time','save','export','animate','run','layer','series','reset'])$(key).inert=true;
 function ready(value){
  if(id!==job)return;
  if(value.failure){
   if(lastGood){
    model=structuredClone(lastGood.model);data=lastGood.data;reference=lastGood.reference;
    selected=Math.min(model.wells.length-1,selected);adapt();
   }
   dialog('Расчёт остановлен','<p>Для этих параметров нужен слишком мелкий шаг. Уменьшите срок прогноза или проницаемость. Восстановлен предыдущий расчёт.</p>');
  }else{
   data=value;
   lastGood={model:structuredClone(model),data,reference};
  }
  $('map').inert=false;
  $('busy').hidden=true;$('editor').inert=false;
  for(const key of ['excel','fluid','results','sections','views','time','save','export','animate','run','layer','series','reset'])$(key).inert=false;
  lockCalculation(false);month=Math.min(month,data.result.length-1);$('time').max=data.result.length-1;refresh();
 }
 function fallback(){if(id===job){let output;try{output=solve(model)}catch{output={failure:true}}ready(output)}}
 try{
  worker=new Worker('solver.js?v=6');
  worker.onmessage=e=>ready(e.data);
  worker.onerror=fallback;worker.postMessage(model);
 }catch{fallback()}
}
$('run').onclick=calculate;
$('reset').onclick=()=>{
 dialog('Вернуть исходную модель?','<p>Настройки пласта, сети и скважин вернутся к демонстрационным значениям.</p><button class="primary" id="confirm">Сбросить</button>');
 $('confirm').onclick=()=>{model=example(model.fluid);month=36;selected=0;reference=null;adapt();$('modal').close();resetView();calculate()};
};
const savedKey=()=>model.fluid==='gas'?'kontur.base.v1':'kontur.base.'+model.fluid;
function savedModel(){
 try{
  const saved=JSON.parse(localStorage.getItem(savedKey()));
  if(!saved||!Array.isArray(saved.wells)||!saved.wells.length||saved.wells.length>12)return null;
  const base=example(model.fluid);
  if(!saved.fluid&&model.fluid==='gas'){
   Object.assign(saved,{fluid:'gas',net:100,contrast:0,anis:1,seal:1,molar:18,yieldKg:105,density:840,volume:1.16,compress:.002});
   for(const w of saved.wells)Object.assign(w,{radius:.1,lift:0,start:0});
  }
  for(const key of ['upper','middle','lower','vertical','waterMu','contact'])saved[key]??=key==='contact'?3100:base[key];
  for(const w of saved.wells){w.zone??=0;w.paths??=[];w.inject??=180;w.ceiling??=42}
  const valid=(source,template)=>Object.keys(template).every(key=>{
   if(key==='fluid')return source.fluid===model.fluid;
   if(key==='wells')return true;
   if(key==='mode')return ['rate','bhp','off','inject'].includes(source.mode);
   if(key==='paths')return pathsValid(source.paths);
   if(key==='zone')return [0,1,2,3].includes(source.zone);
   if(key==='id')return Number.isSafeInteger(source.id)&&source.id>0;
   if(key==='x'||key==='y')return Number.isInteger(source[key])&&source[key]>=0&&source[key]<(key==='x'?NX:NY);
   const v=source[key],field=fields[key];
   return Number.isFinite(v)&&v>=field[2]&&v<=field[3]&&(key!=='years'||Number.isInteger(v));
  });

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
  try{localStorage.setItem(savedKey(),JSON.stringify(model))}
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
 const rows=[['Месяц','Скважина','Дебит, '+rateUnit(),'Забой, МПа','Ячейка, МПа','Начало шлейфа, МПа','Скорость в шлейфе, м/с','Всего, '+rateUnit(),'Добыча, '+cumUnit()+'','Среднее давление, МПа','Узел, МПа',fluidInfo().station+', МПа','Скорость коллектора, м/с','Флюид','Извлечение, %','Конденсат, т/сут','Закачка, м³/сут','Попутная вода, м³/сут','Доля воды, %','Вскрыто ячеек']];
 data.result.forEach((s,t)=>s.wells.forEach(w=>rows.push([t,nameOf(w),w.q,w.bhp,w.p,w.q?w.head:'',w.v,s.rate,s.cum,s.avg,s.node,model.inlet,s.v,fluidInfo().title,s.recovery,model.fluid==='rich'?s.cond:'',w.inj,w.wat,w.cut,trace(model.wells.find(a=>a.id===w.id)).cells.length])));
 const csv=rows.map(row=>row.map(x=>typeof x==='number'?String(+x.toFixed(5)).replace('.',','):x).join(';')).join('\r\n');
 const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='Kontur.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
};


$('results').onclick=()=>{
 const s=data.result[month],end=data.result.at(-1);
 const rows=s.wells.map((w,i)=>{
  const a=model.wells[i];
  const status=a.mode==='off'?'Закрыта':month<a.start?'Ожидание':a.mode==='inject'?'Нагнетание':w.limited?'Ограничена':w.q>0?'Добыча':'Без притока';
  return '<tr><td>'+nameOf(w)+'</td><td>'+status+'</td><td>'+fmt(w.q,2)+'</td><td>'+fmt(w.p,2)+'</td><td>'+fmt(w.bhp,2)+'</td><td>'+fmt(w.v,2)+'</td><td>'+fmt(w.cum,2)+'</td><td>'+fmt(w.inj,1)+'</td><td>'+fmt(w.wat,2)+'</td></tr>';
 }).join('');
 const error=s.error;
 dialog('Сводка · '+fluidInfo().title,'<p>'+month+' мес. · Дебит в '+rateUnit()+', давление в МПа, скорость в м/с, добыча в '+cumUnit()+'.</p><div class="scroll"><table><thead><tr><th>Скважина</th><th>Состояние</th><th>Дебит</th><th>Ячейка</th><th>Забой</th><th>Шлейф</th><th>Добыча</th><th>Закачка, м³/сут</th><th>Вода, м³/сут</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
 '<div class="group">'+row('Извлечение на выбранную дату',fmt(s.recovery,2)+' %')+
 row('Невязка баланса, % от начального объёма',fmt(100*error/Math.max(data.initial,1),6)+' %')+
 row('Закачано на выбранную дату',fmt(s.injCum,2)+' тыс. м³')+row('Невязка воды',fmt(s.waterError,6)+' м³')+row('Добыча за весь прогноз',fmt(end.cum,2)+' '+cumUnit())+
 (model.fluid==='rich'?row('Конденсат за весь прогноз',fmt(end.condCum,2)+' тыс. т'):'')+'</div>');
};
adapt();
function pathsValid(paths){
 return Array.isArray(paths)&&paths.length<=4&&paths.every(branch=>Array.isArray(branch)&&branch.length>0&&branch.length<=16&&branch.every(point=>
  Array.isArray(point)&&point.length===3&&point.every((v,i)=>Number.isInteger(v)&&v>=0&&v<[NX,NY,NZ][i])));
}
function trajectoryPanel(w){
 const type=w.paths.length>1?'Многоствольная':w.paths.length?(w.paths[0].every(p=>p[2]===Math.max(0,w.zone-1))?'Горизонтальная':'Боковой ствол'):'Вертикальная';
 return '<button class="routebutton" data-action="trajectory">'+type+' · '+trace(w).cells.length+' яч. <span>Изменить</span></button>'+
 '<label class="field">'+(w.paths.length?'Начало ствола':'Вскрытие')+'<select id="zone">'+[0,1,2,3].filter(v=>v||!w.paths.length).map(v=>'<option value="'+v+'" '+(v===(w.zone||(w.paths.length?1:0))?'selected':'')+'>'+(v?'K'+v:'Все слои')+'</option>').join('')+'</select></label>';
}
function showFlood(){
 if(!data||draft||!$('busy').hidden)return;
 stop();tab='flood';action='';probe=null;
 if(view==='net')view='3d';
 $('layer').value='sw';$('front').checked=true;
 $('series').value='inj';refresh();
}
$('flood').onclick=showFlood;
$('levels').onclick=e=>{
 const b=e.target.closest('button');
 if(!b||!data||!$('busy').hidden)return;
 level=Number(b.dataset.level);probe=null;draw();
};
function lockDraft(value){
 document.body.classList.toggle('editing',value);
 for(const id of ['editor','sections','flood','fluid','save','run','reset','results','excel','export','animate','views','time'])$(id).inert=value;
 $('pathbar').hidden=!value;
}
function startPath(){
 stop();
 const w=model.wells[selected];
 draft=structuredClone(w);level=Math.max(0,w.zone-1);
 action='trace';probe=null;
 if(view!=='3d'&&view!=='2d')view='3d';
 lockDraft(true);showDraft();$('scene').scrollIntoView({block:'nearest'});
}
function showDraft(){
 const paths=draft.paths;
 $('pathbar').innerHTML='<strong>'+nameOf(draft)+' · ветвей '+paths.length+' · '+paths.flat().length+' точ.</strong>'+
 '<button data-op="undo">Отменить точку</button><button data-op="branch">+ Ветвь</button><button data-op="vertical">Вертикальная</button><button data-op="cancel">Отмена</button><button data-op="apply">Применить</button>';
 draw();
}
function finishPath(save){
 const candidate=draft;
 draft=null;action='';lockDraft(false);
 if(save){
  candidate.paths=candidate.paths.filter(a=>a.length);
  model.wells[selected]=candidate;calculate();
 }else refresh();
}
$('pathbar').onclick=e=>{
 const op=e.target.dataset.op;
 if(!op||!draft)return;
 const branches=draft.paths;
 if(op==='undo'&&branches.length){
  const b=branches.at(-1);b.pop();if(!b.length)branches.pop();
 }
 if(op==='branch'){
  if(branches.length>=4||!branches.at(-1)?.length){$('hint').textContent='Сначала укажите точку текущей ветви. Максимум — 4 ветви.';return}
  branches.push([]);
 }
 if(op==='vertical'){draft.paths=[];draft.zone=0}
 if(op==='apply'||op==='cancel'){finishPath(op==='apply');return}
 showDraft();
};
function addPoint(x,y){
 if(!draft.paths.length)draft.paths.push([]);
 const branch=draft.paths.at(-1),last=branch.at(-1)||[draft.x,draft.y,Math.max(0,draft.zone-1)];
 if(branch.length>=16){$('hint').textContent='До 16 точек на ветвь';return}
 if(last[0]===x&&last[1]===y&&last[2]===level)return;
 branch.push([x,y,level]);showDraft();
}
$('cancelJob').onclick=()=>{
 if(!lastGood)return;
 worker?.terminate();job++;
 model=structuredClone(lastGood.model);data=lastGood.data;reference=lastGood.reference;
 selected=Math.min(selected,model.wells.length-1);month=Math.min(month,data.result.length-1);
 adapt();lockCalculation(false);$('time').max=data.result.length-1;refresh();
};
function lockCalculation(value){
 $('busy').hidden=!value;$('cancelJob').hidden=!lastGood;
 for(const id of ['map','editor','flood','excel','fluid','results','sections','views','time','save','export','animate','run','layer','series','reset','snapshot','levels'])$(id).inert=value;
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

const palettes={
 spectrum:['#553fda','#2157eb','#098ff4','#05c6ed','#10dfc2','#94e689','#ffe459','#ffa43c','#ff583a','#ec2858'],
 sea:['#302584','#2853c8','#078ed8','#12d4da','#8bffdf','#e3ffff'],
 magma:['#331351','#652897','#b02590','#f64162','#ff862f','#ffca54','#fff4ba']
};
const units={sw:'%',sweep:'п. п.',p:'МПа',drop:'МПа',k:'мД',phi:'%',thickness:'м',depth:'м',pv:'м³',kh:'мД·м',gradient:'МПа/км'};
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const indexAt=(x,y)=>clamp(y,0,NY-1)*NX+clamp(x,0,NX-1);
function layerValues(layer,s){
 if(layer==='p')return s.p;
 if(layer==='sw')return s.sw.map(v=>100*v);
 if(layer==='sweep')return s.sw.map((v,i)=>100*(v-data.result[0].sw[i]));
 if(layer==='drop')return s.p.map(p=>model.pressure-p);
 if(layer==='left')return s.stock;
 if(layer==='gradient')return s.p.map((_,i)=>{
  const x=i%NX,y=Math.floor(i%N/NX),offset=Math.floor(i/N)*N;
  const dx=(s.p[offset+indexAt(x+1,y)]-s.p[offset+indexAt(x-1,y)])/(x===0||x===NX-1?1:2);
  const dy=(s.p[offset+indexAt(x,y+1)]-s.p[offset+indexAt(x,y-1)])/(y===0||y===NY-1?1:2);
  return Math.hypot(dx,dy)*1000/DX;
 });
 return data[layer];
}
let scaleCache=null;
function limits(layer,values){
 if(layer==='sw')return [0,100];
 if(!$('fixed').checked||!['p','drop','left','gradient','sweep'].includes(layer))return [Math.min(...values),Math.max(...values)];
 if(scaleCache?.data!==data||scaleCache.layer!==layer){
  let low=Infinity,high=-Infinity;
  for(const s of data.result){
   const a=layerValues(layer,s);
   low=Math.min(low,...a);high=Math.max(high,...a);
  }
  scaleCache={data,layer,range:[low,high]};
 }
 return scaleCache.range;
}
function makeScale(layer,values){
 const [lo,hi]=limits(layer,values),span=hi-lo;
 const palette=palettes[$('palette').value];
 const colors=Array.from({length:256},(_,j)=>{
  const u=j/255*(palette.length-1),idx=Math.min(palette.length-2,Math.floor(u));
  const a=parseInt(palette[idx].slice(1),16),b=parseInt(palette[idx+1].slice(1),16);
  return [16,8,0].map(shift=>(a>>shift&255)*(1-u+idx)+(b>>shift&255)*(u-idx));
 });
 const normalized=values.map(v=>span>.000001?(v-lo)/span:.5);
 const unit=layer==='left'?(fluidInfo().liquid?'м³':'тыс. м³'):units[layer];
 const precision=span>150?0:span<1?2:1;
 const rgb=(t,light=1)=>'rgb('+colors[clamp(Math.round(t*255),0,255)].map(n=>Math.round(light*n)).join(',')+')';
 $('legend').innerHTML=unit+'<div class="gradient" style="background:linear-gradient(to top,'+palette.join(',')+')">'+
 (span<.000001?'<span style="top:50%">'+fmt(lo)+'</span>':Array.from({length:5},(_,i)=>'<span style="top:'+i*25+'%">'+fmt(hi-span*i/4,precision)+'</span>').join(''))+'</div>';
 if(span<.000001)$('legend').lastChild.style.background=rgb(.5);
 return {colors,normalized,rgb,unit,precision,lo,hi};
}
function sample(values,x,y){
 const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j;
 return (1-b)*((1-a)*values[indexAt(i,j)]+a*values[indexAt(i+1,j)])+
  b*((1-a)*values[indexAt(i,j+1)]+a*values[indexAt(i+1,j+1)]);
}
function marker(c,x,y,ty,i,info){
 const active=i===selected,open=info.q>0;
 const ink=model.wells[i].mode==='inject'?'#65caff':active?'#51ffe1':open?'#fff':'#c3d0de';
 c.save();
 c.shadowColor='#081729aa';c.shadowBlur=4;
 c.beginPath();c.ellipse(x,y,active?11:7,active?5.5:3.5,0,0,Math.PI*2);c.fillStyle='#061d34c9';c.fill();
 c.lineWidth=1.5;c.strokeStyle=ink;c.stroke();
 path(c,[[x,y],[x,ty]],'#061b2b90',4);
 path(c,[[x,y],[x,ty]],ink,active?2.2:1.35);
 if(active){c.shadowColor=ink;c.shadowBlur=8}
 dot(c,x,y,2.4,ink);c.restore();
 if($('names').checked){
  c.beginPath();c.roundRect(x-28,ty-11,56,22,6);
  c.fillStyle=active?'#57f2d5':'#0d2136ed';c.fill();c.strokeStyle=active?'#acffea':'#a2bbd580';c.lineWidth=1;c.stroke();
  label(c,(model.wells[i].mode==='inject'?'+':'')+nameOf(info),x,ty,'center',active?'#0c2937':ink,12,true);
 }else dot(c,x,ty,3,ink);
 markers.push({x,y,ty,i});
}
function backdrop(c,w,h){
 const bg=c.createRadialGradient(w*.49,h*.46,0,w*.5,h*.45,Math.max(w*.64,h*.82));
 bg.addColorStop(0,'#223b57');bg.addColorStop(.7,'#102135');bg.addColorStop(1,'#0b1727');
 c.fillStyle=bg;c.fillRect(0,0,w,h);
}
function frontLevel(){return 1-model.saturation/200}
function drawFront(c,top,sw,plane,initial){
 const threshold=frontLevel();
 c.save();if(initial)c.setLineDash([4,4]);
 for(let j=0;j<NY-1;j++)for(let i=0;i<NX-1;i++){
  const first=plane+j*NX+i;
  const corners=[[i+.5,j+.5,sw[first]],[i+1.5,j+.5,sw[first+1]],
   [i+1.5,j+1.5,sw[first+NX+1]],[i+.5,j+1.5,sw[first+NX]]];
  const crossing=[];
  for(let n=0;n<4;n++){
   const [x,y,a]=corners[n],[u,v,b]=corners[(n+1)%4];
   if((a>=threshold)===(b>=threshold))continue;
   const f=(threshold-a)/(b-a);
   crossing.push(top(x+f*(u-x),y+f*(v-y)));
  }
  for(let n=0;n+1<crossing.length;n+=2){
   const segment=crossing.slice(n,n+2);
   if(!initial)path(c,segment,'#07395f',3.3);
   path(c,segment,initial?'#ffffff':'#6ffaff',initial?1.3:1.75);
  }
 }
 c.restore();
}
function contactProfile(frame,j){
 return Array.from({length:NX},(_,i)=>{
  const top=j*NX+i;
  const z=[0,1,2].map(n=>top+n*N);
  const a=z.map(id=>frame.sw[id]-frontLevel());
  for(let n=1;n<3;n++)if(a[n-1]*a[n]<=0&&a[n]!==a[n-1]){
   const upper=z[n-1],lower=z[n];
   const u=data.depth[upper]+data.thickness[upper]/2,v=data.depth[lower]+data.thickness[lower]/2;
   return u+(v-u)*(-a[n-1])/(a[n]-a[n-1]);
  }
  return null;
 });
}
function section(c,w,h,scale){
 const j=+$('rowCut').value-1;
 $('rowNumber').textContent=j+1;
 const left=w<550?62:105,right=w-(w<550?49:78),step=(right-left)/NX;
 const indices=Array.from({length:NX},(_,i)=>j*NX+i);
 const high=Math.min(...indices.map(i=>data.depth[i]))-10;
 const low=Math.max(...indices.map(i=>data.depth[2*N+i]+data.thickness[2*N+i]))+10;
 const y=v=>80+(v-high)/(low-high)*(h-183);
 for(let d=Math.ceil(high/30)*30;d<=low;d+=30){
  path(c,[[left,y(d)],[right,y(d)]],'#accdfa26');
  label(c,d+' м',left+2,y(d)-7,'left','#bccee0',11);
 }
 for(let z=0;z<NZ;z++){
 const top=[],bottom=[];const depths=data.depth.subarray(z*N,(z+1)*N),thick=data.thickness.subarray(z*N,(z+1)*N);
 for(let i=0;i<NX;i++){
  const id=z*N+indexAt(i,j),x=left+i*step;
  const z1=sample(depths,i-.5,j),z2=sample(depths,i+.5,j);
  const t=sample(thick,i-.5,j),t2=sample(thick,i+.5,j);
  const points=[[x,y(z1)],[x+step,y(z2)],[x+step,y(z2+t2)],[x,y(z1+t)]];
  top.push(points[0],points[1]);bottom.push(points[3],points[2]);
  path(c,points,$('mesh').checked?'#09233877':'',.8,scale.rgb(scale.normalized[id]));cells.push({points,id});
  if(!z&&i%5===0)label(c,'I '+(i+1),x+step/2,h-86,'center','#b6cbdf',11);
 }
 path(c,top,'#dbf7ff',.85);path(c,bottom,'#a8c8d9',.7);
 }
 if($('front').checked&&model.fluid!=='water'){
  const depth=contactProfile(data.result[month],j);
  c.setLineDash([6,5]);
  if(model.contact>=high&&model.contact<=low)path(c,[[left,y(model.contact)],[right,y(model.contact)]],'#b8e4ff',1.2);
  c.setLineDash([]);
  let segment=[];
  for(let i=0;i<=NX;i++){
   if(depth[i]==null){if(segment.length===1)dot(c,...segment[0],3.5,'#3cf7ff','#154959');else if(segment.length)path(c,segment,'#3cf7ff',2.7);segment=[]}
   else segment.push([left+(i+.5)*step,y(depth[i])]);
  }
  label(c,contactName()+' · Sw '+fmt(frontLevel()*100,0)+' %',right-2,66,'right','#7ceaff',11,true);
 }
 model.wells.forEach((well,i)=>{
  for(const id of trace(well).cells)if(Math.floor(id%N/NX)===j)dot(c,left+(id%NX+.5)*step,y(data.depth[id]+data.thickness[id]/2),2.6,'#fff','#07192a');
  if(well.y===j)marker(c,left+(well.x+.5)*step,y(data.depth[j*NX+well.x]),76,i,data.result[month].wells[i]);
 });
}
function renderField(c,w,h,scale,cur){
 const flat=view==='2d',small=w<560;
 const a=flat?0:yaw,cos=Math.cos(a),sin=Math.sin(a);
 const elevation=flat?1:Math.sin(tilt),vertical=flat?0:Math.cos(tilt);
 const relief=+$('relief').value/100;
 const size=zoom*Math.min((w-(small?92:160))/(NX*Math.abs(cos)+NY*Math.abs(sin)),(h-(flat?112:91))/((NX*Math.abs(sin)+NY*Math.abs(cos))*elevation+6*vertical));
 const cx=w/2+(small?2:10),cy=h*.53;
 function project(x,y,z=0){
  const u=x-NX/2,v=y-NY/2;
  return [cx+size*(u*cos-v*sin),cy+size*((u*sin+v*cos)*elevation-z*vertical)];
 }
 const plane=level*N;
 const topDepth=data.depth.subarray(plane,plane+N);
 const zAt=(x,y)=>(3000-sample(topDepth,x-.5,y-.5))*.054*relief;
 const currentValues=scale.normalized.subarray(plane,plane+N);
 const top=(x,y)=>project(x,y,zAt(x,y));
 const baseZ=-6.4;
 const fine=Math.max(2,Math.round(54/size));
 c.save();
 for(let i=-48;i<=48;i+=fine){
  path(c,[project(i,-48,baseZ),project(i,64,baseZ)],'#9fc1db12',1);
  path(c,[project(-48,i,baseZ),project(64,i,baseZ)],'#9fc1db12',1);
 }
 if(!flat){
  c.shadowColor='#030914';c.shadowBlur=28;c.shadowOffsetY=7;
  path(c,[[0,0],[NX,0],[NX,NY],[0,NY]].map(([x,y])=>project(x,y,baseZ+.9)),'',0,'#040f1c99');
 }
 c.restore();
 const layers=Array.from({length:NZ},(_,z)=>data.thickness.subarray(z*N,z*N+N));
 function offset(x,y,z){
  let depth=0;
  for(let l=level;l<z;l++)depth+=.75+sample(layers[l],x-.5,y-.5)*.115;
  return depth;
 }
 const thickness=(x,y)=>offset(x,y,NZ);
 function wall(axis,edge,n){
  const point=(i,r)=>{
   const x=axis?edge:i,y=axis?i:edge;
   return project(x,y,zAt(x,y)-offset(x,y,r));
  };
  for(let i=0;i<n;i++){
   const k=axis?indexAt(edge,i):indexAt(i,edge);
   for(let z=level;z<NZ;z++){
    const pts=[point(i,z),point(i+1,z),point(i+1,z+1),point(i,z+1)];
    path(c,pts,'#06162b73',.7,scale.rgb(scale.normalized[z*N+k],(axis?.72:.88)-.05*z));
    path(c,pts.slice(0,2),'#f1ffff72',.7);
   }
  }
  const edgeLine=Array.from({length:n+1},(_,i)=>point(i,NZ));
  path(c,edgeLine,'#94cffd66',.8);
 }
 if(!flat){wall(false,cos>0?NY:0,NX);wall(true,sin>0?NX:0,NY)}
 // Rasterize the pressure surface with a depth buffer and interpolated property values.
 const r=c.canvas.width/w,texture=c.getImageData(0,0,c.canvas.width,c.canvas.height);
 const buffer=texture.data,depth=new Float32Array(texture.width*texture.height).fill(-1e6);
 const contours=$('lines').checked;
 function vertex(i,j){
  const x=i*.5,y=j*.5,z=zAt(x,y);
  const [u,v]=project(x,y,z);
  const slopeX=zAt(x+.5,y)-zAt(x-.5,y),slopeY=zAt(x,y+.5)-zAt(x,y-.5);
  const light=flat?1:clamp(.99+.17*(slopeX*cos-slopeY*sin)+.12*(slopeX*sin+slopeY*cos)-.09*(slopeX*slopeX+slopeY*slopeY),.62,1.14);
  return {x:u*r,y:v*r,d:(x*sin+y*cos)*vertical+z*elevation,t:sample(currentValues,x-.5,y-.5),light};
 }
 function triangle(A,B,C){
  const ux=B.x-A.x,uy=B.y-A.y,vx=C.x-A.x,vy=C.y-A.y,det=ux*vy-uy*vx;
  if(Math.abs(det)<.001)return;
  const x0=Math.max(0,Math.floor(Math.min(A.x,B.x,C.x))),x1=Math.min(texture.width-1,Math.ceil(Math.max(A.x,B.x,C.x)));
  const y0=Math.max(0,Math.floor(Math.min(A.y,B.y,C.y))),y1=Math.min(texture.height-1,Math.ceil(Math.max(A.y,B.y,C.y)));
  const da=B.t-A.t,db=C.t-A.t;
  const width=Math.min(.12,12*Math.hypot(da*vy-db*uy,db*ux-da*vx)/Math.abs(det)*r*.56);
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   const dx=x+.5-A.x,dy=y+.5-A.y;
   const b=(dx*vy-dy*vx)/det,g=(dy*ux-dx*uy)/det,alpha=1-b-g;
   if(b<-.00001||g<-.00001||alpha<-.00001)continue;
   const i=y*texture.width+x,d=alpha*A.d+b*B.d+g*C.d;
   if(d<depth[i])continue;
   depth[i]=d;
   const v=alpha*A.t+b*B.t+g*C.t;
   const rgb=scale.colors[clamp(Math.round(255*v),0,255)];
   let shade=alpha*A.light+b*B.light+g*C.light;
   const edge=Math.abs(v*12-Math.round(v*12));
   if(contours&&edge<width)shade*=.62+.38*edge/width;
   buffer[i*4]=rgb[0]*shade;buffer[i*4+1]=rgb[1]*shade;buffer[i*4+2]=rgb[2]*shade;
  }
 }
 const grid=Array.from({length:NY*2+1},(_,j)=>Array.from({length:NX*2+1},(_,i)=>vertex(i,j)));
 for(let j=0;j<NY*2;j++)for(let i=0;i<NX*2;i++){
  const a=grid[j][i],b=grid[j][i+1],d=grid[j+1][i],e=grid[j+1][i+1];
  triangle(a,b,e);triangle(a,d,e);
 }
 c.putImageData(texture,0,0);
 const mesh=$('mesh').checked;
 for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){
  const id=plane+j*NX+i,points=[top(i,j),top(i+1,j),top(i+1,j+1),top(i,j+1)];
  cells.push({id,points,depth:(i*sin+j*cos)*vertical+zAt(i+.5,j+.5)*elevation});
 }
 cells.sort((a,b)=>a.depth-b.depth);
 if(mesh){
  for(let j=0;j<=NY;j++)path(c,Array.from({length:NX*2+1},(_,i)=>top(i/2,j)),'#06264352',.65);
  for(let i=0;i<=NX;i++)path(c,Array.from({length:NY*2+1},(_,j)=>top(i,j/2)),'#06264352',.65);
 }
 if(model.seal<1){
  const barrier=Array.from({length:NY*2+1},(_,j)=>top(16,j/2));
  path(c,barrier,'#14223e',3);c.setLineDash([5,4]);path(c,barrier,'#fff6b8',1.7);c.setLineDash([]);
 }
 if($('vectors').checked){
  for(let j=1;j<NY-1;j+=2)for(let i=1;i<NX-1;i+=2){
   const id=plane+j*NX+i;
   const potential=p=>fluidInfo().liquid?p:p*p;
   const cellFlux=n=>2*data.kh[id]*data.kh[n]/(data.kh[id]+data.kh[n])*(potential(cur.p[id])-potential(cur.p[n]));
   const dx=cellFlux(id+1)*(i===15?model.seal:1)-cellFlux(id-1)*(i===16?model.seal:1);
   const dy=(cellFlux(id+NX)-cellFlux(id-NX))*model.anis;
   const length=Math.hypot(dx,dy);if(length<.00001)continue;
   const [x,y]=top(i+.5,j+.5),end=top(i+.5+dx/length,j+.5+dy/length);
   c.save();c.translate(x,y);c.rotate(Math.atan2(end[1]-y,end[0]-x));
   path(c,[[-5,0],[5,0],[2,-3],[5,0],[2,3]],'#0c2a43',1.4);c.restore();
  }
 }
 if(!small&&!flat){
  const near=cos>0?NY:0;
  for(let i=0;i<=NX;i+=8){
   const [x,y]=project(i,near,zAt(i,near)-thickness(i,near));
   if(y<h-43)label(c,fmt(i*DX/1000,2)+' км',x,y+13,'center','#a0bacd',11);
  }
  const x=w-60,y=h-63;
  c.save();c.translate(x,y);c.rotate(a);
  path(c,[[0,-15],[6,9],[0,5],[-6,9]],'',0,'#cae3f7');
  path(c,[[0,-15],[6,9],[0,5]],'',0,'#6a89a6');c.restore();
  label(c,'С',x+Math.sin(a)*24,y-Math.cos(a)*24,'center','#d6e5f4',12,true);
 }
 if($('front').checked&&model.fluid!=='water'){
  drawFront(c,top,data.result[0].sw,plane,true);
  drawFront(c,top,cur.sw,plane,false);
 }
 for(const [index,well] of model.wells.entries()){
  const w=draft&&selected===index?draft:well;
  const color=index===selected?'#57ffda':w.mode==='inject'?'#5adbff':'#ffffff';
  for(const branch of trace(w).branches){
   const pts=branch.map(([x,y,z])=>project(x+.5,y+.5,zAt(x+.5,y+.5)-offset(x+.5,y+.5,z)*.82));
   path(c,pts,'#07162bd1',5.7);path(c,pts,color,2.7);
   if(index===selected)for(const [x,y] of pts)dot(c,x,y,2.5,color,'#16314a',.9);
   if(pts.length>1)dot(c,...pts.at(-1),4,color,'#11263f',1.5);
  }
 }
 const sites=model.wells.map((well,i)=>{
  const [x,y]=top(well.x+.5,well.y+.5);
  return {x,y,i};
 }).sort((a,b)=>a.y-b.y);
 for(const {x,y,i} of sites){
  let ty=Math.max(25,y-(flat?24:clamp(size*4.2,32,89)));
  for(let n=0;n<6&&markers.some(o=>Math.abs(o.x-x)<58&&Math.abs(o.ty-ty)<24);n++)ty-=25;
  if(ty<18)ty=y+22;
  marker(c,x,y,ty,i,cur.wells[i]);
 }
}

function draw(){
 if(!data||!$('busy').hidden)return;
 const {c,w,h}=surface($('map'));
 if(!w||!h)return;
 markers=[];cells=[];
 flags('views','view',view);
 const net=view==='net',cut=view==='cut';
 $('levels').hidden=net||cut;flags('levels','level',String(level));
 $('slice').hidden=!cut;$('layer').style.visibility=net?'hidden':'visible';
 for(const id of ['zoomIn','zoomOut','home'])$(id).style.display=net||cut?'none':'';
 $('options').style.display=net?'none':'';
 if(net){$('layers').hidden=true;$('options').classList.remove('active')}
 for(const id of ['vectors','relief','lines'])$(id).parentElement.hidden=cut||(id==='relief'&&view==='2d');
 $('stamp').textContent=net?'Единая сеть':cut?'4,48 км':'32 × 24 × 3  /  4,48 × 3,36 км';
 $('hint').textContent=draft?'Выберите слой K и укажите точки ствола на карте':action?(action==='add'?'Выберите ячейку для новой скважины':'Выберите новое положение')+' · Esc для отмены':
 net?'Выберите шлейф или скважину':cut?'Разрез вдоль I · Глубина от поверхности':view==='3d'?'Тяните для вращения · Выберите ячейку':'Выберите ячейку или скважину';
 $('probe').hidden=true;$('legend').hidden=net;
 $('map').style.cursor=action?'crosshair':view==='3d'?'grab':'pointer';
 const cur=data.result[month];
 backdrop(c,w,h);
 if(net){networkView(c,w,h,cur);return}
 const key=$('layer').value,values=layerValues(key,cur),scale=makeScale(key,values);
 if(cut)section(c,w,h,scale);else renderField(c,w,h,scale,cur);
 if(!cut&&!draft&&$('front').checked&&model.fluid!=='water'&&w>630){
  label(c,contactName()+'  ·  Sw '+fmt(frontLevel()*100,0)+' %',19,h-40,'left','#8ce9ff',12,true);
 }
 const cell=probe===null?null:cells.find(o=>o.id===probe);
 if(cell){
  path(c,cell.points,'#fff',2,'#192e5244');
  $('probe').hidden=false;
  $('probe').textContent='I '+(probe%NX+1)+' · J '+(Math.floor(probe%N/NX)+1)+' · K '+(1+Math.floor(probe/N))+'   /   '+fmt(values[probe],2)+' '+scale.unit+' · '+fmt(data.depth[probe],1)+' м · '+fmt(data.k[probe],2)+' мД · '+fmt(data.phi[probe])+' %';
 }
}
$('options').onclick=()=>{
 $('layers').hidden=!$('layers').hidden;
 $('options').classList.toggle('active',!$('layers').hidden);
};
$('layers').oninput=draw;
$('rowCut').oninput=()=>{probe=null;draw()};
$('snapshot').onclick=()=>{
 if(!data||!$('busy').hidden)return;
 const img=document.createElement('canvas'),source=$('map');
 img.width=source.width;img.height=source.height+60;
 const ctx=img.getContext('2d');
 ctx.fillStyle='#0b1727';ctx.fillRect(0,0,img.width,img.height);ctx.drawImage(source,0,0);
 const desc=view==='net'?'Сеть сбора':$('layer').selectedOptions[0].textContent;
 label(ctx,fluidInfo().title+' · '+desc+' · '+month+' мес.'+(view==='cut'?' · J '+$('rowCut').value:''),15,img.height-40,'left','#eff8ff',15,true);
 if(view!=='net'){
  const key=$('layer').value,values=layerValues(key,data.result[month]),sc=makeScale(key,values);
  for(let i=0;i<130;i++){ctx.fillStyle=sc.rgb(i/129);ctx.fillRect(i+15,img.height-22,1,7)}
  label(ctx,fmt(sc.lo,2)+' – '+fmt(sc.hi,2)+' '+sc.unit,153,img.height-18,'left','#b0cfe6',12);
 }
 const link=document.createElement('a');link.download='Kontur-'+view+'-'+month+'.png';link.href=img.toDataURL();link.click();
};
function networkView(c,w,h,cur){
 const left=Math.max(40,w*.13),mid=w*.49,right=w*.77;
 const total=model.wells.length;
 const step=(h-122)/total;
 const y=70+step*total/2;
 const max=Math.max(1,...cur.wells.map(a=>a.q));
 const line=(points,q,active)=>{path(c,points,'#365572',8);path(c,points,active?'#56f6d7':q?'#43b0fa':'#56728c',q?2+4*Math.min(1,q/max):2)};
 line([[mid,70+step/2],[mid,70+(total-.5)*step]],cur.rate,false);
 line([[mid,y],[right,y]],cur.rate,false);
 for(const [i,a] of cur.wells.entries()){
  const b=70+(i+.5)*step;
  if(model.wells[i].mode==='inject'){
   badge(c,'+'+nameOf(a),left,b,selected===i);
   label(c,fmt(a.inj,0)+' м³/сут',left+35,b,'left','#72d9ff',12,true);
   markers.push({x:left,y:b,ty:b,i});continue;
  }
  line([[left,b],[mid,b]],a.q,i===selected);
  dot(c,mid,b,4,'#fff','#6994b2',1.5);
  badge(c,nameOf(a),left,b,selected===i);
  if(step>32)label(c,fmt(a.v)+' м/с',(mid+left)/2,b-13,'center','#b0d1ea',12,true);
  markers.push({x:left,y:b,ty:b,i,end:mid});
 }
 badge(c,fluidInfo().station,right,y,true);
 label(c,fmt(model.inlet)+' МПа',right,y+25,'center','#c4d6eb');
 label(c,'Сборный узел',mid+12,y-57,'left','#e3f2ff',w<450?11:13,true);
 label(c,fmt(cur.node,2)+' МПа',mid+12,y-36,'left','#c4d6eb');
 label(c,fmt(cur.v)+' м/с',(mid+right)/2,y+20,'center','#c4d6eb');
 label(c,fmt(cur.rate,0)+' '+rateUnit(),right,y+55,'center','#5df4d4',w<450?11:13,true);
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
 const i=cell.id%NX,j=Math.floor(cell.id%N/NX);
 if(draft){addPoint(i,j);return}
 if(!action){probe=cell.id;draw();return}
 if(model.wells.some(a=>a.x===i&&a.y===j)){$('hint').textContent='Ячейка занята. Выберите другую.';return}
 if(action==='add'){
  model.wells.push({...model.wells[selected],id:Math.max(...model.wells.map(a=>a.id))+1,x:i,y:j,mode:'rate',paths:[],zone:level+1,start:0});
  selected=model.wells.length-1;
 }else{
  const w=model.wells[selected],dx=i-w.x,dy=j-w.y;
  const paths=w.paths.map(b=>b.map(([x,y,z])=>[x+dx,y+dy,z]));
  if(!pathsValid(paths)){$('hint').textContent='Ствол выходит за границу пласта. Выберите другую ячейку.';return}
  Object.assign(w,{x:i,y:j,paths});
 }
 calculate();
}
function resetView(){yaw=-.48;tilt=.55;zoom=1;probe=null;draw()}
$('home').onclick=resetView;
function scale(by){zoom=Math.max(.6,Math.min(2.4,zoom*by));draw()}
$('zoomIn').onclick=()=>scale(1.15);$('zoomOut').onclick=()=>scale(1/1.15);
$('expand').onclick=()=>document.body.classList.toggle('wide');
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(draft){finishPath(false);return}document.body.classList.remove('wide');setMode('')}});
const map=$('map');
map.onpointerdown=e=>{
 $('layers').hidden=true;$('options').classList.remove('active');if(!data||!$('busy').hidden||drag||e.button!==0)return;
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
 if(!data||!$('busy').hidden)return;
 const {c,w,h}=surface($('chart'));
 const key=$('series').value;
 const id=model.wells[selected].id;
 const wellKey={well:'q',bhp:'bhp',head:'head',wellCum:'cum',wellCut:'cut'}[key];
 const read=s=>wellKey?s.wells.find(a=>a.id===id)?.[wellKey]:s[key];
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
 const caption=(wellKey?nameOf(model.wells[selected])+' · ':'')+format(current[month])+(compare&&baseline[month]!=null?' / '+format(baseline[month]):'');
 badge(c,caption,Math.max(92,Math.min(w-80,px)),py>38?py-18:py+18,true);
 $('key').innerHTML='<span>Текущий</span>'+(compare?'<span>База</span>':'');
}
function refresh(){
 if(!data)return;
 const s=data.result[month];
 const metrics=[['Дебит '+fluidInfo().phase,fmt(s.rate,0),rateUnit()],['Добыто '+fluidInfo().phase,fmt(s.cum,1),cumUnit()],['Давление пласта',fmt(s.avg,2),'МПа'],model.fluid==='rich'?['Конденсат',fmt(s.cond,1),'т/сут']:['В работе',s.wells.filter(w=>w.q>0||w.inj>0||w.wat>0).length+' / '+model.wells.length,'скв.']];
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
