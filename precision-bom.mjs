import { profileOf, baselineGeometry, DRAWING_WALL_THICKNESS } from './cad-precision-profile.mjs';
import { movento760Box, movento760Issues } from './movento-drawer.mjs';

export function precisionHardwareRows(bom, source) {
  return [
    ['product_id', 'node_id', 'type', 'article', 'name', 'manufacturer', 'variant', 'side',
      'quantity', 'unit', 'length_mm', 'source', 'status'],
    ...[
      ['hardware', bom.hardware], ['hardware', bom.drawerHardware],
      ['derived_profile', bom.profiles], ['service', bom.services],
    ].flatMap(([type, rows]) => rows.map(row => {
      const side = row.hand ?? row.side ?? (/левый\s*$/i.test(row.name) ? 'left' :
        /правый\s*$/i.test(row.name) ? 'right' : '');
      const provenance = [row.source_file || source.document, row.source_page, source.revision].filter(Boolean).join(' · ');
      return [row.productId, row.assemblyId, type, row.article, row.name, row.manufacturer, row.variant,
        side, row.quantity, row.unit, row.length, provenance, row.status];
    })),
  ];
}

export function buildPrecisionBom(products, getParts, materials=[], mountingSource=null) {
  const bom={format:'furnix.precision.bom',version:1,units:'mm',panels:[],profiles:[],hardware:[],drawerHardware:[],services:[],operations:[],derivedOperations:[],derivedValues:[],materials:[],edges:[],issues:[]};
  const issue=(status,code,productId,detail)=>bom.issues.push({status,code,productId,detail});
  for(const product of products.filter(p=>p.type==='cabinet')) {
    const profile=profileOf(product),scoped=profile!==null,parts=getParts(product);
    for(const part of parts){
      const code=part.material==='ЛДСП'?product.parameters.color:part.material==='ХДФ'?'hdf':part.material;
      const material=materials.find(m=>m.code===code);
      const row={id:part.id,productId:product.id,assemblyId:part.assemblyId || product.id,position:part.position || part.id,
        name:part.name,article:material?.article ?? null,manufacturer:material?.manufacturer ?? (scoped?'EGGER':null),quantity:1,unit:'pcs',
        length:part.length,width:part.width,thickness:part.thickness,material:code,
        dimensions:part.dimensions || {design:{length:part.length,width:part.width,thickness:part.thickness},cutting:null,blank:null},
        edgeBands:part.edgeBands || (part.edges || [false,false,false,false]).map(on=>on?{status:'UNVERIFIED',thickness:null}:null),
        source:part.source || null,status:part.verification || 'UNVERIFIED',geometry:part.geometry || null};
      bom.panels.push(row);
      for(const [edgeIndex,band] of row.edgeBands.entries()) if(band) bom.edges.push({...band,productId:product.id,partId:part.id,edgeIndex,unit:'mm',quantity:edgeIndex<2?part.length:part.width});
    }
    if(scoped) {
      issue('UNVERIFIED','ENVELOPE',product.id,'750×638×489 — номінальні входи; чистові габарити, орієнтація карт і монтажні зазори потребують перевірки');
      if(!profile.drawerBoxes) issue('UNVERIFIED','DRAWERS',product.id,'MOVENTO: не підтверджені монтажні правила, обробки 10-мм стінок і товщина дна 18/18.6 мм. Деталі ящиків не входять у 7 панелей контрольного вузла');
      else {
        const c=product.parameters.construction, innerCabWidth=product.parameters.width-2*product.parameters.thickness;
        const box=movento760Box({innerCabWidth,nominalLength:c.drawerSystem.nominalLength,...c.drawerBox});
        for(const found of movento760Issues(c.drawerBox)) issue(found.status,found.code,product.id,found.detail);
        if(c.drawerBox.sideThickness!==DRAWING_WALL_THICKNESS) issue('UNVERIFIED','DRAWER_WALL_DEVIATES',product.id,
          `Стінки шухляд ${c.drawerBox.sideThickness} мм замість ${DRAWING_WALL_THICKNESS} мм у кресленні 1.СБ: артикул плити, кріплення та паз під дно потрібно підтвердити`);
        issue('UNVERIFIED','DRAWER_BOTTOM_THICKNESS',product.id,'Дно шухляди: 18 мм у складальному кресленні, 18,6 мм у картах VIYARPRO');
        issue('UNVERIFIED','DRAWER_MACHINING',product.id,'Немає карт стінок 10 мм: положення паза, вирізи, отвори під зачепи напрямних, фіксатори T51.7601 і конфірмати не задані');
        issue('UNVERIFIED','DRAWER_PLACEMENT',product.id,'Висота шухляд і дна в корпусі показана схематично');
        for(const part of parts.filter(part=>/^\d\.\d\.[2-4]$/.test(part.position)))
          bom.derivedOperations.push({id:`${part.id}:groove`,type:'drawer-bottom-groove',productId:product.id,partId:part.id,depth_mm:c.drawerBox.grooveDepth,
            width_mm:null,offset_from_bottom_mm:null,status:'UNVERIFIED',basis:'Глибина виведена з розмірів дна та стінок; ширина й відступ у кресленнях не задані'});
        bom.derivedValues.push({productId:product.id,rule:'SKW = LW - 42',value:box.innerWidth},{productId:product.id,rule:'SKL = NL - 10',value:box.sideLength},
          {productId:product.id,rule:'зовнішня ширина = SKW + 2 × товщина боковини',value:box.outerWidth},{productId:product.id,rule:'вал стабілізатора = LW - 315',value:box.shaftLength});
      }
      issue('UNVERIFIED','EDGES',product.id,'Артикули кромок та вплив на чистові/пильні розміри не підтверджені');
      issue('NOT_SUPPORTED','BXF2_KRONAS',product.id,'Повний імпорт BXF2 і машинний експорт координат KRONAS не реалізовано; існують лише перетворення за явним базисом');
      if(!mountingSource || mountingSource.source?.assembly!==`${profile.module}.CB`) {issue('UNVERIFIED','SOURCE_MISSING',product.id,'Не завантажені джерельні карти монтажу');continue;}
      const atBaseline=baselineGeometry(product.parameters) && !Object.keys(product.overrides || {}).length && !product.customParts?.length;
      if(atBaseline) {
        const instances=new Map();
        for(const part of parts){const key=part.position;const list=instances.get(key)||[];list.push(part);instances.set(key,list);}
        for(const operation of mountingSource.holes || []) {
          const part=instances.get(operation.part_id)?.[operation.instance-1];
          if(!part){issue('FAIL','OPERATION_TARGET',product.id,'Не знайдена деталь операції '+operation.part_id);continue;}
          bom.operations.push({...structuredClone(operation),id:`${part.id}:hole:${operation.number}`,type:'drilling',productId:product.id,partId:part.id,
            sourceVersion:mountingSource.source.revision,status:'UNVERIFIED',coordinateSystem:'VIYARPRO_SOURCE_FACE',worldPoint:null,
            missing:[...(operation.diameter_mm==null?['diameter']:[]),...(operation.note_source?.includes('зенкер')?['countersinkGeometry']:[]),'verifiedFaceFrame','mountingRule']});
        }
        for(const [i,operation] of (mountingSource.other_operations || []).entries()) bom.operations.push({...structuredClone(operation),id:`${product.id}:cut:${i}`,productId:product.id,partId:instances.get(operation.part_id)?.[0]?.id,status:'UNVERIFIED',coordinateSystem:'VIYARPRO_SOURCE_FACE'});
      } else issue('NOT_SUPPORTED','RESIZED_MOUNTING',product.id,'Геометрія змінена: джерельні отвори не масштабуються і не копіюються. Потрібні перевірені монтажні правила');
      for(const [i,item] of (mountingSource.hardware || []).entries()) {
        const service=item.article==='00011';
        const row={...structuredClone(item),id:`${profile.key}-bom-${i+1}`,productId:product.id,assemblyId:profile.assembly,position:`BOM-${i+1}`,manufacturer:['760H4500S','T51.7601','ZS7M600MU'].includes(item.article)?'Blum':null,
          unit:null,status:'UNVERIFIED',source:profile.source,scope:'parent-assembly-only'};
        Object.assign(row,product.parameters.construction.bomOverrides?.[row.id] || {});
        (service?bom.services:bom.hardware).push(row);
      }
      for(const item of mountingSource.drawer_hardware || []) bom.drawerHardware.push({...structuredClone(item),id:`${profile.key}-drawer-bom-${item.assemblyId}-${item.row}`,
        productId:product.id,manufacturer:null,unit:null,status:'UNVERIFIED',source:profile.source});
      for(const [i,p] of (mountingSource.profiles || []).entries()) bom.profiles.push({...p,id:`${profile.key}-profile-${i+1}`,productId:product.id,assemblyId:profile.assembly,source:profile.source,unit:'pcs',status:'UNVERIFIED'});
    }
    for(const component of product.hardwareComponents || []) bom.hardware.push({...component,id:component.id,productId:product.id,assemblyId:product.id,position:component.id,
      article:component.article ?? null,manufacturer:component.manufacturer ?? null,quantity:component.quantity ?? 1,unit:component.unit ?? null,status:'UNVERIFIED',source:component.source ?? null});
  }
  const totals=new Map();
  for(const p of bom.panels){const key=JSON.stringify([p.material,p.thickness]);const row=totals.get(key)||{material:p.material,thickness:p.thickness,quantity:0,area_m2:0,unit:'m2',status:'UNVERIFIED'};row.quantity+=p.quantity;row.area_m2+=p.length*p.width*p.quantity/1e6;totals.set(key,row);}
  bom.materials=[...totals.values()];
  bom.productionReady=false; // No available profile has been technologically signed off.
  return bom;
}
