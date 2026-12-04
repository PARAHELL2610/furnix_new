import { close, tolerance } from './geometry-precision.mjs';

const ranks={PASS:0,UNVERIFIED:1,NOT_SUPPORTED:2,FAIL:3};
export function summarize(findings) {
  return findings.reduce((s,f)=>ranks[f.status]>ranks[s]?f.status:s,'PASS');
}
export function parsePrecisionReference(text, format='json') {
  if(typeof text!=='string'||text.length>5_000_000) throw new Error('Еталон завеликий або не є текстом');
  let data;
  if(format==='csv') {
    const rows=parseCsv(text.replace(/^\uFEFF/,''));
    const header=rows.shift();
    if(!header || !['id','length','width','thickness','quantity'].every(k=>header.includes(k))) throw new Error('CSV потребує id,length,width,thickness,quantity');
    data={format:'furnix.reference.panels',version:1,scope:'panels-only',parts:rows.filter(r=>r.some(Boolean)).map(row=>{
      const record=Object.fromEntries(header.map((k,i)=>[k,row[i]]));
      for(const key of ['length','width','thickness','quantity']) record[key]=Number(record[key]);
      if(['top','bottom','left','right'].every(k=>header.includes(k))) {
        record.edge_mm=['top','bottom','left','right'].map(k=>record[k]===''?null:Number(record[k]));
        if(record.edge_mm.some(v=>v!==null&&(!Number.isFinite(v)||v<=0)))throw new Error('Некоректна кромка CSV');
      }
      return record;
    })};
  } else data=JSON.parse(text);
  if(!data||!Array.isArray(data.parts)||!data.parts.length||data.parts.length>10000)throw new Error('Еталон не має допустимого списку деталей');
  const ids=new Set();
  for(const p of data.parts){if(typeof p.id!=='string'||!p.id||ids.has(p.id)||!['length','width','thickness','quantity'].every(k=>Number.isFinite(p[k])&&p[k]>0)||!Number.isInteger(p.quantity))throw new Error('Некоректні/повторні позиції або розміри еталона');ids.add(p.id);}
  return data;
}
function parseCsv(text) {
  const rows=[];let row=[],field='',quoted=false;
  for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){field+='"';i++;}else quoted=!quoted;}
    else if(c===','&&!quoted){row.push(field);field='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);rows.push(row);row=[];field='';}else field+=c;}
  if(quoted)throw new Error('Незакриті лапки CSV');if(field||row.length){row.push(field);rows.push(row);}return rows;
}

export function validatePrecision(reference, bom, options={}) {
  const threshold=tolerance(options.tolerance),findings=[];
  const add=(status,category,key,detail,expected,actual)=>findings.push({status,category,key,detail,expected,actual});
  const panels=bom.panels.filter(p=>!options.productId||p.productId===options.productId);
  const panelIds=new Set();for(const p of panels){const id=JSON.stringify([p.productId,p.id]);if(panelIds.has(id))add('FAIL','identity',p.id,'Повторний ID деталі у виробі');panelIds.add(id);}
  const allowedKeys=new Set(reference.parts.map(p=>p.id));
  const actualKey=p=>options.partMap?.[p.id] ?? p.position;
  for(const expected of reference.parts){
    const matches=panels.filter(p=>actualKey(p)===expected.id);
    if(!matches.length){add('FAIL','panel',expected.id,'Відсутня позиція',expected.quantity,0);continue;}
    const count=matches.reduce((n,p)=>n+p.quantity,0);
    add(count===expected.quantity?'PASS':'FAIL','quantity',expected.id,'Кількість',expected.quantity,count);
    for(const actual of matches){
      let swapped=false;
      if(options.allowRotation===true && actual.textureDirection==='none' && expected.texture_direction==='none') swapped=close(actual.length,expected.width,threshold)&&close(actual.width,expected.length,threshold);
      for(const key of ['length','width','thickness']){const target=swapped&&key!=='thickness'?expected[key==='length'?'width':'length']:expected[key];add(close(actual[key],target,threshold)?'PASS':'FAIL',key,actual.id,key,target,actual[key]);}
      if(expected.article)add(actual.article===expected.article?'PASS':'FAIL','material',actual.id,'Артикул матеріалу',expected.article,actual.article);
      if(expected.edge_mm)for(let i=0;i<4;i++){
        const target=expected.edge_mm[i],band=actual.edgeBands?.[i];
        const ok=target==null?!band:band&&close(band.thickness,target,threshold);
        add(ok?'PASS':'FAIL','edge',`${actual.id}:${i}`,'Кромка: сторона та товщина',target,band?.thickness ?? null);
        const expectedBand=expected.edge_bands?.[i];
        if(expectedBand&&band)for(const key of ['decor','width','manufacturer','article']){
          if(expectedBand[key]==null)continue;
          const matches=typeof expectedBand[key]==='number'?close(band[key],expectedBand[key],threshold):band[key]===expectedBand[key];
          add(matches?'PASS':'FAIL','edgeMetadata',`${actual.id}:${i}:${key}`,key,expectedBand[key],band[key]);
        }
        if(band&&(!band.article||band.status!=='VERIFIED'))add('UNVERIFIED','edgeSource',`${actual.id}:${i}`,'Артикул/технологія кромки не підтверджені');
      }
    }
  }
  for(const actual of panels)if(!allowedKeys.has(actualKey(actual)))add('FAIL','panel',actual.id,'Зайва позиція',null,actual.position);
  const scope=rows=>rows.filter(r=>!options.productId||r.productId===options.productId);
  if(reference.hardware_parent_bom){
    const actual=scope([...(bom.hardware||[]),...(bom.services||[])]);
    for(const [i,e] of reference.hardware_parent_bom.entries()){
      const a=actual.find(r=>new RegExp(`^[12]sb-bom-${i+1}$`).test(r.id));
      if(!a){add('FAIL','hardware',String(i+1),'Відсутній рядок BOM',e,null);continue;}
      add(a.article===e.article&&a.quantity===e.quantity&&a.name===e.name?'PASS':'FAIL','hardware',a.id,'Артикул, назва/сторона та кількість',e,a);
      if(!a.unit||a.status!=='VERIFIED')add('UNVERIFIED','hardwareSource',a.id,'Не підтверджені одиниця/комплектність і монтаж');
    }
    if(actual.length!==reference.hardware_parent_bom.length)add('FAIL','hardwareCount','parent','Рядки BOM батьківського вузла',reference.hardware_parent_bom.length,actual.length);
  } else add('UNVERIFIED','scope','hardware','Еталон CSV/JSON не містить фурнітури');
  if(reference.drilling_records){
    const actual=scope(bom.operations||[]).filter(o=>o.type==='drilling');
    for(const e of reference.drilling_records){
      const key=`${e.part_id}:${e.instance}:${e.number}`;
      const a=actual.find(o=>o.part_id===e.part_id&&o.instance===e.instance&&o.number===e.number);
      if(!a){add('FAIL','drilling',key,'Відсутній запис свердління');continue;}
      const same=['x_mm','y_mm','depth_source_mm'].every(k=>close(a[k],e[k],threshold))&&a.face_source===e.face_source&&a.anchor_source===e.anchor_source&&a.note_source===e.note_source;
      add(same?'PASS':'FAIL','sourceCoordinates',key,'Координати/сторона/прив’язка/глибина/тип джерела',e,a);
      add(e.diameter_mm==null?'UNVERIFIED':close(a.diameter_mm,e.diameter_mm,threshold)?'PASS':'FAIL','diameter',key,e.diameter_mm==null?'Діаметр не вказаний у джерелі':'Діаметр',e.diameter_mm,a.diameter_mm);
      if(a.status!=='VERIFIED'||a.coordinateSystem!=='FURNIX_VERIFIED_PART')add('UNVERIFIED','coordinateFrame',key,'Локальні осі та монтажне правило не підтверджені');
      if(e.note_source?.includes('зенкер'))add('UNVERIFIED','countersink',key,'Не задана повна геометрія зенкування');
    }
    if(actual.length!==reference.drilling_records.length)add('FAIL','operationCount','drilling','Кількість записів свердління',reference.drilling_records.length,actual.length);
  }else add('UNVERIFIED','scope','operations','Еталон не містить обробок');
  for(const issue of scope(bom.issues||[]))add(issue.status,'readiness',issue.code,issue.detail);
  if(reference.other_operations?.length){const ops=scope(bom.operations||[]).filter(o=>o.type!=='drilling');
    add(ops.length===reference.other_operations.length?'PASS':'FAIL','cutCount','cuts','Кількість вирізів',reference.other_operations.length,ops.length);
    for(const expected of reference.other_operations){const op=ops.find(o=>o.part_id===expected.part_id&&o.type===expected.type);
      const keys=['radius_mm','x_source_mm','y_source_mm','offset_source_mm','edge_source','size_source_mm'];
      const same=op&&keys.filter(k=>expected[k]!==undefined).every(k=>typeof expected[k]==='number'?close(op[k],expected[k],threshold):JSON.stringify(op[k])===JSON.stringify(expected[k]));
      add(same?'PASS':'FAIL','sourceCut',expected.part_id+':'+expected.type,'Джерельні параметри вирізу',expected,op);
    }
    add('UNVERIFIED','cutGeometry','cuts','Геометрія/розташування вирізів у 3D не підтверджені');}
  const status=summarize(findings),counts={PASS:0,FAIL:0,UNVERIFIED:0,NOT_SUPPORTED:0};findings.forEach(f=>counts[f.status]++);
  return {format:'furnix.precision.report',version:1,tolerance_mm:threshold,toleranceMeaning:'Поріг програмного порівняння, не виробничий допуск',status,
    productionReady:status==='PASS'&&bom.productionReady===true,counts,findings};
}
