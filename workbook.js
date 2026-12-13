// Small OOXML adapter for the three model sheets. No workbook leaves the browser.
const wellKeys=['id','x','y','mode','zone','start','rate','bhp','inject','ceiling','skin','radius','depth','lift','tubing','pipe','wall','length'];
const headings=['№','I','J','Режим','Слой K','Старт, мес.','Дебит','Рзаб, МПа','Закачка, м³/сут','Предел, МПа','Скин','Радиус, м','Глубина, м','Насос, МПа','НКТ, мм','Труба, мм','Стенка, мм','Длина, км'];
const modes={rate:'Дебит',bhp:'Давление',inject:'Закачка',off:'Закрыта'};
const sheetNames=['Параметры','Скважины','Траектории'];
function workbookRows(m){
 const params=[['Код','Значение','Параметр','Единицы'],['fluid',m.fluid,'Флюид',rateUnit()]];
 for(const key of Object.keys(m)){
  if(key==='fluid'||key==='wells')continue;
  params.push([key,m[key],fields[key][0],fields[key][1]]);
 }
 const wells=[headings],paths=[['№','Ветвь','Точка','I','J','K']];
 for(const w of m.wells){
  wells.push(wellKeys.map(k=>k==='mode'?modes[w.mode]:k==='x'||k==='y'?w[k]+1:w[k]));
  w.paths.forEach((b,j)=>b.forEach((pt,i)=>paths.push([w.id,j+1,i+1,...pt.map(n=>n+1)])));
 }
 return [params,wells,paths];
}
function storedZip(files){
 const enc=new TextEncoder(),parts=[],entries=[];
 let offset=0;
 const record=(...values)=>{
  const bytes=new Uint8Array(values.reduce((n,v)=>n+(Array.isArray(v)?4:2),0));
  const view=new DataView(bytes.buffer);
  let i=0;
  for(const v of values){
   if(Array.isArray(v)){view.setUint32(i,v[0],true);i+=4}
   else{view.setUint16(i,v,true);i+=2}
  }
  return bytes;
 };
 for(const [path,str] of Object.entries(files)){
  const name=enc.encode(path),bytes=enc.encode(str);
  let crc=-1;
  for(const b of bytes){
   crc^=b;
   for(let n=0;n<8;n++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  const common=[20,0,0,0,33,[~crc],[bytes.length],[bytes.length],name.length,0];
  const local=record([0x04034b50],...common);
  parts.push(local,name,bytes);
  entries.push(record([0x02014b50],20,...common,0,0,0,[0],[offset]),name);
  offset+=local.length+name.length+bytes.length;
 }
 const size=entries.reduce((a,b)=>a+b.length,0),n=entries.length/2;
 return new Blob([...parts,...entries,record([0x06054b50],0,0,n,n,[size],[offset],0)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function makeWorkbook(m){
 const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
 const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const packageNs='http://schemas.openxmlformats.org/package/2006/relationships';
 const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.';
 const xml=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const files={};
 const sheets=fn=>sheetNames.map((name,i)=>fn(i+1,name)).join('');
 files['[Content_Types].xml']='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+mime+'sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="'+mime+'styles+xml"/>'+sheets(i=>'<Override PartName="/xl/worksheets/sheet'+i+'.xml" ContentType="'+mime+'worksheet+xml"/>')+'</Types>';
 files['_rels/.rels']='<Relationships xmlns="'+packageNs+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>';
 files['xl/workbook.xml']='<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets>'+sheets((i,name)=>'<sheet name="'+name+'" sheetId="'+i+'" r:id="rId'+i+'"/>')+'</sheets></workbook>';
 files['xl/_rels/workbook.xml.rels']='<Relationships xmlns="'+packageNs+'">'+sheets(i=>'<Relationship Id="rId'+i+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+i+'.xml"/>')+'<Relationship Id="rId4" Type="'+rel+'/styles" Target="styles.xml"/></Relationships>';
 files['xl/styles.xml']='<styleSheet xmlns="'+ns+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF133553"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
 workbookRows(m).forEach((rows,s)=>{
  const cols=rows[0].map((h,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+(s===0&&i===2?34:Math.max(h.length+5,15))+'" customWidth="1"/>').join('');
  const body=rows.map((row,j)=>'<row r="'+(j+1)+'">'+row.map((v,i)=>{
   const ref=String.fromCharCode(65+i)+(j+1);
   return '<c r="'+ref+'" s="'+(j?0:1)+'" '+(typeof v==='number'?'><v>'+v+'</v>':'t="inlineStr"><is><t>'+xml(v)+'</t></is>')+'</c>';
  }).join('')+'</row>').join('');
  files['xl/worksheets/sheet'+(s+1)+'.xml']='<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols>'+cols+'</cols><sheetData>'+body+'</sheetData></worksheet>';
 });
 return storedZip(files);
}
async function readWorkbook(file){
 if(file.size>5000000)throw Error('Максимальный размер файла — 5 МБ.');
 const bytes=new Uint8Array(await file.arrayBuffer()),v=new DataView(bytes.buffer);
 const u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true);
 let end=bytes.length-22;
 while(end>=0&&u32(end)!==0x06054b50)end--;
 if(end<0||u16(end+10)>500)throw Error('Выберите книгу .xlsx по шаблону.');
 const index=new Map(),decode=b=>new TextDecoder().decode(b);
 let pos=u32(end+16);
 for(let i=0;i<u16(end+10);i++){
  if(u32(pos)!==0x02014b50)throw Error('Повреждён архив Excel.');
  const len=u16(pos+28),path=decode(bytes.subarray(pos+46,pos+46+len));
  index.set(path,pos);pos+=46+len+u16(pos+30)+u16(pos+32);
 }
 async function xml(path){
  const at=index.get(path);
  if(at===undefined)throw Error('Отсутствует лист или структура книги. Используйте шаблон.');
  const start=u32(at+42),offset=start+30+u16(start+26)+u16(start+28);
  const zipped=bytes.slice(offset,offset+u32(at+20)),method=u16(at+10);
  if(u32(at+24)>3000000||![0,8].includes(method))throw Error('Лист слишком большой или защищён.');
  let value;
  if(method===0)value=decode(zipped);
  else{
   const stream=new Blob([zipped]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
   const reader=stream.getReader(),out=new Uint8Array(u32(at+24));let n=0;
   while(true){
    const chunk=await reader.read();if(chunk.done)break;
    out.set(chunk.value,n);n+=chunk.value.length;
   }
   value=decode(out.subarray(0,n));
  }
  if(/<!DOCTYPE/i.test(value))throw Error('Недопустимый формат XML.');
  const doc=new DOMParser().parseFromString(value,'application/xml');
  if(doc.querySelector('parsererror'))throw Error('Ошибка чтения XML.');
  return doc;
 }
 const sheets=await xml('xl/workbook.xml'),rels=await xml('xl/_rels/workbook.xml.rels');
 const strings=index.has('xl/sharedStrings.xml')?Array.from((await xml('xl/sharedStrings.xml')).querySelectorAll('si'),e=>e.textContent):[];
 const result=[];
 for(const name of sheetNames){
  const sheet=Array.from(sheets.querySelectorAll('sheet')).find(e=>e.getAttribute('name')===name);
  const id=sheet?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');
  const target=Array.from(rels.querySelectorAll('Relationship')).find(e=>e.getAttribute('Id')===id)?.getAttribute('Target');
  if(!target)throw Error('Нужен лист «'+name+'».');
  const doc=await xml(target.startsWith('/')?target.slice(1):'xl/'+target);
  const rows=[];
  for(const row of doc.querySelectorAll('sheetData row')){
   const values=[];
   for(const cell of row.querySelectorAll('c')){
    const ref=cell.getAttribute('r');
    if(!/^[A-Z][0-9]+$/.test(ref))continue;
    const type=cell.getAttribute('t'),raw=cell.querySelector('v')?.textContent;
    if(cell.querySelector('f')&&raw==null)throw Error(name+' · '+ref+' — сохраните результат формулы как число.');
    values[ref.charCodeAt(0)-65]=String(type==='s'?strings[+raw]:type==='inlineStr'?cell.textContent:raw??'').trim();
   }
   if(values.some(Boolean))rows.push(values);
  }
  result.push(rows);
 }
 return result;
}
function fromRows([parameters,wells,points]){
 const f=parameters[1]?.[1];
 if(!Object.hasOwn(fluids,f))throw Error('На листе «Параметры» укажите fluid из шаблона.');
 const m=example(f),base=m.wells[0],seen=new Set();
 function number(raw,where,min,max,integer=false){
  const v=Number(String(raw).replace(',','.'));
  if(String(raw).trim()===''||!Number.isFinite(v)||v<min||v>max||(integer&&!Number.isInteger(v)))throw Error(where+' — допустимо от '+min+' до '+max+'.');
  return v;
 }
 function parameter(key,raw,where){
  const range=key==='mu'?(fluids[f].liquid?[.3,25]:[.01,.05]):key==='perm'?[.5,fluids[f].liquid?80:25]:fields[key].slice(2,4);
  return number(raw,where,...range,['start','years'].includes(key));
 }
 for(const [key,value] of parameters.slice(2)){
  if(!Object.hasOwn(m,key)||key==='fluid'||key==='wells'||seen.has(key))throw Error('Проверьте коды параметров в первом столбце.');
  seen.add(key);m[key]=parameter(key,value,'Параметр '+key);
 }
 if(wells.length<2||wells.length>13||headings.some((h,i)=>h!==wells[0][i]))throw Error('Лист «Скважины» должен содержать заголовки шаблона и 1–12 скважин.');
 m.wells=wells.slice(1).map((row,i)=>{
  const w={...base,paths:[]};
  wellKeys.forEach((key,col)=>{
   const value=row[col],location='Скважины · '+String.fromCharCode(65+col)+(i+2);
   if(key==='mode'){
    w.mode=Object.keys(modes).find(k=>modes[k]===value||k===value);
    if(!w.mode)throw Error(location+' — выберите Дебит, Давление, Закачка или Закрыта.');
   }else if(key==='id')w.id=number(value,location,1,9999,true);
   else if(key==='zone')w.zone=number(value,location,0,3,true);
   else if(key==='x'||key==='y')w[key]=number(value,location,1,key==='x'?NX:NY,true)-1;
   else w[key]=parameter(key,value,location);
  });
  return w;
 });
 if(new Set(m.wells.map(w=>w.id)).size!==m.wells.length||new Set(m.wells.map(w=>w.y*NX+w.x)).size!==m.wells.length)throw Error('Номера и позиции устьев должны быть уникальными.');
 for(const [i,row] of points.slice(1).entries()){
  const loc='Траектории · строка '+(i+2);
  const w=m.wells.find(a=>a.id===Number(row[0]));
  const b=number(row[1],loc,1,4,true)-1;
  if(!w||b>w.paths.length)throw Error(loc+' — проверьте номер скважины и порядок ветвей.');
  w.paths[b]??=[];
  if(number(row[2],loc,1,16,true)!==w.paths[b].length+1)throw Error(loc+' — точки каждой ветви нумеруются с 1 по порядку.');
  w.paths[b].push([NX,NY,NZ].map((max,j)=>number(row[j+3],loc,1,max,true)-1));
 }
 return m;
}
$('excel').onclick=()=>{
 stop();
 dialog('Модель Excel','<p>Скачайте текущий проект, измените числа в Excel и загрузите файл .xlsx. Книга обрабатывается в браузере.</p><button id="template" class="primary">Скачать шаблон .xlsx</button><p class="importHelp">На листе «Параметры» меняйте столбец B. Режимы скважин — Дебит, Давление, Закачка, Закрыта. Координаты I от 1 до 32, J от 1 до 24. K от 1 до 3. Для вертикального вскрытия всех слоёв укажите 0. Для боковых стволов K = 0 означает начало в K1.</p><p class="importHelp">Лист «Траектории» содержит точки каждой ветви по порядку. Удалите строки конкретной скважины, чтобы сделать её вертикальной.</p><input type="file" id="xlsxFile" accept=".xlsx"><p id="fileStatus" role="status"></p><button id="applyBook" disabled>Применить модель</button>');
 $('template').onclick=()=>{
  const link=document.createElement('a'),url=URL.createObjectURL(makeWorkbook(model));
  link.href=url;link.download='Kontur-'+model.fluid+'.xlsx';link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
 };
 const input=$('xlsxFile'),apply=$('applyBook'),message=$('fileStatus');
 let candidate;
 input.onchange=async()=>{
  candidate=null;apply.disabled=true;const file=input.files[0];if(!file)return;
  message.textContent='Проверяю книгу…';input.disabled=true;
  try{
   candidate=fromRows(await readWorkbook(file));
   message.className='';
   message.textContent=fluids[candidate.fluid].title+' · скважин '+candidate.wells.length+' · прогноз '+candidate.years+' лет. Текущие параметры этого флюида будут заменены.';
   apply.disabled=false;
  }catch(error){message.className='error';message.textContent=error instanceof RangeError?'Не удалось прочитать структуру книги.':error.message}
  finally{input.disabled=false}
 };
 apply.onclick=()=>{
  if(!candidate)return;
  if(candidate.fluid!==model.fluid)cases.set(model.fluid,{model,reference,month,selected});
  model=candidate;selected=0;level=0;month=Math.min(36,model.years*12);
  reference=null;view='3d';tab='wells';adapt();$('modal').close();calculate();
 };
};
