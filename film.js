
(() => {
 const root=document.querySelector('[data-film]');
 if(!root)return;
 const canvas=root.querySelector('canvas'), ctx=canvas.getContext('2d');
 const label=root.querySelector('.film-label'), caption=root.querySelector('.film-caption');
 const play=root.querySelector('.film-play'), replay=root.querySelector('.film-replay');
 const progress=root.querySelector('progress');
 const synth=window.speechSynthesis;
 const chapters=[
  ['В порах коллектора','Газ находится в порах песчаника. Когда давление в скважине ниже пластового, газ движется через поры к стволу.',10],
  ['От забоя до устья','Из пласта газ поступает в ствол и поднимается по насосно-компрессорным трубам. На поверхности он проходит через устьевую арматуру.',12],
  ['По шлейфу на установку','От устья поток идёт по промысловому трубопроводу. Такой трубопровод называется шлейфом. Он подаёт продукцию на установку подготовки.',12],
  ['Подготовка на УКПГ','На установке комплексной подготовки сначала отделяют капельную жидкость, затем осушают газ. Жидкость отводят отдельно.',11],
  ['Передача в магистраль','Подготовленный газ проходит через узел учёта. После замера его передают в магистральный газопровод.',10]
 ];
 const starts=chapters.map((_,i)=>chapters.slice(0,i).reduce((sum,c)=>sum+c[2],0));
 const colors={gas:'#69e6ff',pipe:'#adc0d6',liquid:'#ffca75'};
 let chapter=0, elapsed=0, last=0, playing=false, speaking=false, stopped=false, utterance, frame=0;
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 function line(points,color,width=2){
  ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke();
 }
 function area(points,color){
  ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.closePath();ctx.fillStyle=color;ctx.fill();
 }
 function box(x,y,w,h,fill,stroke){
  ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=3;ctx.strokeRect(x,y,w,h)}
 }
 function text(value,x,y,options={}){
  ctx.font=(options.bold?'700 ':'500 ')+(options.size||23)+'px system-ui';
  ctx.textAlign=options.center?'center':'left';ctx.textBaseline='middle';
  ctx.fillStyle=options.color||'#eef8ff';ctx.fillText(value,x,y);
 }
 function bubble(x,y,r,color){
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
 }
 function flow(points,time,color=colors.gas,count=12,speed=.18){
  const distances=points.slice(1).map(([x,y],i)=>Math.hypot(x-points[i][0],y-points[i][1]));
  const total=distances.reduce((a,b)=>a+b,0);
  for(let i=0;i<count;i++){
   let at=((time*speed+i/count)%1)*total;
   for(const [j,d] of distances.entries()){
    if(at<=d){
     const t=at/d, a=points[j],b=points[j+1];
     bubble(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,5,color);
     break;
    }
    at-=d;
   }
  }
 }
 function pipe(points,time,color){
  line(points,'#223b57',23);line(points,colors.pipe,16);line(points,'#284760',10);flow(points,time,color);
 }
 function arrow(x,y){
  line([[x-12,y],[x+10,y]],'#d2f3ff',2);line([[x+2,y-6],[x+10,y],[x+2,y+6]],'#d2f3ff',2);
 }
 function link(name,x,y,targetX,targetY){
  line([[x,y+15],[targetX,targetY]],'#b4cde1',1.5);
  bubble(targetX,targetY,4,'#e1f3ff');text(name,x,y,{size:21});
 }
 function ground(){
  const sky=ctx.createLinearGradient(0,0,0,440);
  sky.addColorStop(0,'#142d4b');sky.addColorStop(1,'#42698c');box(0,0,920,440,sky);
  area([[0,310],[135,210],[245,285],[350,175],[490,288],[635,210],[770,290],[875,214],[920,235],[920,404],[0,404]],'#7295b3');
  area([[0,340],[145,292],[261,336],[440,263],[565,342],[700,301],[920,335],[920,520],[0,520]],'#416581');
  box(0,409,920,111,'#18364e');
  line([[0,410],[920,410]],'#6e8ca4',2);
 }
 function geology(time){
  ground();
  const terrain=[[0,180],[150,160],[325,180],[510,151],[690,166],[920,159]];
  const layers=[
   [terrain,'#40657a'],[terrain.map(([x,y])=>[x,y+70]),'#64768e'],
   [terrain.map(([x,y])=>[x,y+143]),'#a47856'],
   [terrain.map(([x,y])=>[x,y+253]),'#3a526a']
  ];
  for(const [edge,color] of layers)area([...edge,[920,520],[0,520]],color);
  for(let row=0;row<5;row++)for(let col=0;col<39;col++){
   const x=12+col*24+(row%2)*8,y=338+row*18+10*Math.sin(col*.32);
   bubble(x,y,2+(col%3),'#d0a67e');
  }
  const route=[[572,380],[636,380],[685,346],[699,307],[699,143],[699,118]];
  const visibleRoute=chapter===0?route.slice(0,2):route;
  line(visibleRoute,'#dbe9f5',20);line(visibleRoute,'#243f59',13);
  if(chapter===0){
   for(let i=0;i<5;i++){
    const y=339+i*18;
    const pore=[[112+(i%2)*35,y],[215,y+Math.sin(i)*10],[345,y-9],[475,y+8],[572,380]];
    line(pore,'#e7bb8d95',1);flow(pore,time+i*.8,colors.gas,6,.12);
   }
   link('Покрышка',85,257,260,265);link('Газ в порах коллектора',84,461,370,396);
   link('Вход в ствол',581,470,572,380);
  }else{
   pipe(route,time);link('Горизонтальный ствол',110,465,585,382);
   link('Газ поднимается по трубам',260,252,699,246);
   box(676,98,46,22,'#adc0d6','#e1eaf2');link('Устье',749,105,724,113);
   arrow(752,145);
  }
  if(chapter===0){box(685,111,29,42,'#879eb1');line(terrain,'#a1c0d3',2)}
 }
 function equipment(x,y,w,h,name){
  box(x+6,y+9,w,h,'#142b42');box(x,y,w,h,'#5e829e','#a6c1d9');
  box(x+11,y+12,w-22,h-23,'#284964');text(name,x+w/2,y+h/2,{center:true,bold:true,size:22});
 }
 function surface(time){
  ground();
  if(chapter===2){
   equipment(88,230,130,86,'Устье');equipment(685,214,150,102,'УКПГ');
   const route=[[153,317],[153,381],[755,381],[755,317]];pipe(route,time);arrow(451,359);
   text('Промысловый шлейф',450,440,{center:true,bold:true});
  }else if(chapter===3){
   equipment(217,180,185,118,'Сепаратор');equipment(525,180,185,118,'Осушка');
   pipe([[60,239],[217,239],[402,239],[525,239],[710,239],[860,239]],time);
   text('Сепаратор',309,202,{center:true,bold:true,size:21});text('Осушка',617,202,{center:true,bold:true,size:21});
   const drain=[[308,281],[308,373],[473,373],[473,420]];
   pipe(drain,time,colors.liquid);
   text('Отвод жидкости',477,457,{center:true,color:colors.liquid});
   text('Газ после осушки',675,345,{center:true});
  }else{
   equipment(80,210,165,94,'УКПГ');equipment(374,210,168,94,'Узел учёта');
   pipe([[163,304],[163,365],[457,365],[457,305]],time);
   pipe([[542,254],[662,254],[662,365],[892,365]],time);
   arrow(737,340);arrow(820,340);text('Магистральный газопровод',674,433,{center:true,bold:true});
  }
 }
 function draw(){
  const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight),dpr=Math.min(devicePixelRatio,2);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
   canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  }
  const s=Math.min(canvas.width/920,canvas.height/520);
  ctx.setTransform(1,0,0,1,0,0);box(0,0,canvas.width,canvas.height,'#142d4b');
  ctx.setTransform(s,0,0,s,(canvas.width-920*s)/2,(canvas.height-520*s)/2);
  const time=reduced?0:elapsed;
  if(chapter<2)geology(time);else surface(time);
  bubble(56,483,5,colors.gas);text('Газ',69,483,{size:18});
 }
 function status(){
  label.textContent=chapters[chapter][0];
  caption.textContent=chapters[chapter][1];
  progress.value=(starts[chapter]+elapsed)/(starts.at(-1)+chapters.at(-1)[2]);
  play.textContent=playing?'Пауза':stopped?'Смотреть снова':elapsed?'Продолжить':'Смотреть с озвучкой';
 }
 function silence(){
  utterance=null;speaking=false;
  if(synth)synth.cancel();
 }
 function narrate(){
  silence();
  if(!synth||typeof SpeechSynthesisUtterance!=='function')return;
  const voices=synth.getVoices();
  const russian=voices.find(voice=>voice.lang.toLowerCase().startsWith('ru'));
  const speech=new SpeechSynthesisUtterance(chapters[chapter][1]);
  speech.lang='ru-RU';speech.rate=.96;
  if(russian)speech.voice=russian;
  const finish=()=>{if(utterance===speech)speaking=false};
  speech.onend=finish;speech.onerror=finish;
  utterance=speech;speaking=true;synth.speak(speech);
 }
 function select(index,autoplay){
  chapter=index;elapsed=0;last=0;stopped=false;
  if(autoplay)narrate();else silence();
  status();draw();
 }
 function tick(now){
  if(!playing)return;
  elapsed+=last?Math.min((now-last)/1000,.1):0;last=now;
  const length=chapters[chapter][2];
  if(elapsed>=length&&(!speaking||elapsed>length+12)){
   if(chapter===chapters.length-1){
    elapsed=length;playing=false;stopped=true;silence();status();draw();return;
   }
   select(chapter+1,true);
  }
  draw();
  progress.value=(starts[chapter]+Math.min(elapsed,chapters[chapter][2]))/(starts.at(-1)+chapters.at(-1)[2]);
  frame=requestAnimationFrame(tick);
 }
 function start(){
  if(playing)return;
  if(stopped)select(0,false);
  playing=true;last=0;narrate();status();frame=requestAnimationFrame(tick);
 }
 function pause(){
  playing=false;cancelAnimationFrame(frame);silence();status();
 }
 play.onclick=()=>playing?pause():start();
 replay.onclick=()=>{pause();select(0,false);start()};
 document.addEventListener('gas-stage',event=>select(event.detail,playing));
 window.addEventListener('pagehide',pause);
 new ResizeObserver(draw).observe(canvas);
 select(0,false);
})();
