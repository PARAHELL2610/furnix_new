import { close } from './geometry-precision.mjs';
import { movento760Box } from './movento-drawer.mjs';

export const PROFILE_ID = '3860-2SB';
export const PROFILE_SOURCE = Object.freeze({document:'3860.1Х_MASTER CLOSET (Остров)_Чертежи (цех).pdf',pages:[9,10,11,12],version:'2023-11-09',assembly:'2.СБ'});
export const PROFILE_RULES = Object.freeze({bottomDepthInset:1,rearHeightInset:18,stretcherDepth:96,
  facadeHeightAllowance:60,facadeWidthAllowance:4.5,facadeGap:3,
  frameMeaning:'NOMINAL_INPUT_NOT_VERIFIED_FINISHED_ENVELOPE',status:'UNVERIFIED'});
export const PROFILE_BASE = Object.freeze({name:'3860-2SB · контрольний корпус',width:750,height:638,depth:489,thickness:18,
  shelves:0,divider:false,dividerCount:0,back:false,doors:0,drawers:2,x:0,z:0,
  color:'egger_u899',construction:{id:PROFILE_ID,version:1,rules:{...PROFILE_RULES},drawerSystem:{manufacturer:'Blum',model:'760H4500S',nominalLength:450,status:'UNVERIFIED'}}});

// Module 1.CB of the same island. Unlike the 2.CB profile it also builds the two drawer boxes.
export const PROFILE_ID_1SB = '3860-1SB';
// The 1.CB drawings give 10 mm walls; the project owner set 16 mm on 3 December 2026.
export const DRAWING_WALL_THICKNESS = 10;
export const DRAWER_BOX = Object.freeze({sideThickness:16,wallHeight:200,bottomThickness:18,grooveDepth:4});
export const PROFILES = Object.freeze({
  [PROFILE_ID]:Object.freeze({id:PROFILE_ID,key:'2sb',module:'2',assembly:'2.СБ',hardwareRows:16,drawerBoxes:false,source:PROFILE_SOURCE}),
  [PROFILE_ID_1SB]:Object.freeze({id:PROFILE_ID_1SB,key:'1sb',module:'1',assembly:'1.СБ',hardwareRows:18,drawerBoxes:true,
    source:Object.freeze({document:PROFILE_SOURCE.document,pages:[5,6,7,8],version:PROFILE_SOURCE.version,assembly:'1.СБ'})}),
});
export const PROFILE_BASE_1SB = Object.freeze({...PROFILE_BASE,name:'3860-1SB · контрольний корпус',
  construction:{...PROFILE_BASE.construction,id:PROFILE_ID_1SB,drawerBox:{...DRAWER_BOX}}});
export function profileOf(product) { const id=product?.parameters?.construction?.id; return Object.hasOwn(PROFILES,id)?PROFILES[id]:null; }
export function isPrecisionProfile(product) { return profileOf(product) !== null; }
function validDrawerBox(p) {
  const c=p.construction;
  if(!PROFILES[c.id].drawerBoxes)return c.drawerBox===undefined;
  const b=c.drawerBox;
  return !!b && Object.keys(DRAWER_BOX).every(k=>Number.isFinite(b[k])&&b[k]>0) && b.sideThickness<=16 && b.grooveDepth<b.sideThickness &&
    b.wallHeight<p.height/2 && p.width-2*p.thickness>315 && c.drawerSystem?.nominalLength>10+2*b.sideThickness && c.drawerSystem.nominalLength<=p.depth-p.thickness;
}
function validEdgeOverrides(value,profile) {
  if(value===undefined)return true;
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length>30)return false;
  return Object.entries(value).every(([id,bands])=>id.startsWith(`part-3860-${profile.key}-`)&&Array.isArray(bands)&&bands.length===4&&bands.every(b=>
    b===null || b && Number.isFinite(b.thickness)&&b.thickness>0&&b.thickness<=10&&Number.isFinite(b.width)&&b.width>0&&b.width<=100&&
    ['article','decor','manufacturer'].every(k=>b[k]===null||typeof b[k]==='string'&&b[k].length<=160)));
}
function validBomOverrides(value,profile) {
  if(value===undefined)return true;
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length>profile.hardwareRows)return false;
  return Object.entries(value).every(([id,b])=>Number(id.match(new RegExp(`^${profile.key}-bom-([1-9]\\d?)$`))?.[1])<=profile.hardwareRows&&b&&typeof b.article==='string'&&b.article.length<=160&&Number.isFinite(b.quantity)&&b.quantity>0&&[null,'pcs','pr','set','rm','service'].includes(b.unit));
}
export function validPrecisionConstruction(p) {
  if (p.construction === undefined) return true;
  const c=p.construction;
  return Object.hasOwn(PROFILES,c?.id) && c.version===1 && p.layout===undefined && p.shelves===0 && p.color==='egger_u899' &&
    (p.dividerCount ?? 0)===0 && !p.divider && !p.back && p.doors===0 && p.drawers===2 &&
    c.rules && ['bottomDepthInset','rearHeightInset','stretcherDepth','facadeHeightAllowance','facadeWidthAllowance','facadeGap'].every(k=>Number.isFinite(c.rules[k])&&c.rules[k]>=0) &&
    c.rules.bottomDepthInset<p.depth && c.rules.rearHeightInset<p.height && c.rules.stretcherDepth<p.depth &&
    c.rules.facadeHeightAllowance<p.height && c.rules.facadeWidthAllowance<p.width && c.rules.facadeHeightAllowance>=3*c.rules.facadeGap &&
    c.drawerSystem?.manufacturer==='Blum' && typeof c.drawerSystem.model==='string' &&
    Number.isFinite(c.drawerSystem.nominalLength) && c.drawerSystem.nominalLength>0 &&
    validDrawerBox(p) && validEdgeOverrides(c.edgeOverrides,PROFILES[c.id]) && validBomOverrides(c.bomOverrides,PROFILES[c.id]);
}
export function baselineGeometry(p) {
  return ['width','height','depth','thickness'].every(k=>close(p[k],PROFILE_BASE[k],1e-9)) &&
    Object.keys(PROFILE_RULES).filter(k=>typeof PROFILE_RULES[k]==='number').every(k=>close(p.construction.rules[k],PROFILE_RULES[k],1e-9)) &&
    p.construction.drawerSystem.model===PROFILE_BASE.construction.drawerSystem.model && p.construction.drawerSystem.nominalLength===450;
}
const edge = (decor,mm)=>({article:null,decor,thickness:mm,width:23,manufacturer:'EGGER',source:PROFILE_SOURCE,status:'UNVERIFIED',sizeEffect:'NOT_CONFIRMED'});
function bands(values,decor) { return values.map(mm=>mm==null?null:edge(decor,mm)); }

// Construction rules are explicit inputs of this dedicated profile, not changes to
// the legacy box generator. Source sizes do not prove finished sizes or edge allowances.
export function precisionParts(product) {
  const p=product.parameters;
  if (!validPrecisionConstruction(p)) throw new Error('Некоректний конструктивний профіль 3860');
  const profile=PROFILES[p.construction.id], m=profile.module;
  const {width:W,height:H,depth:D,thickness:T}=p, r=p.construction.rules, inside=W-2*T;
  const facadeHeight=(H-r.facadeHeightAllowance)/2,facadeWidth=W-r.facadeWidthAllowance;
  const defs=[
    [`${m}.1`,'Задня внутрішня стінка',H-r.rearHeightInset,inside,'back','egger_u899',[null,null,0.4,null],[inside,H-r.rearHeightInset,T],[0,(H-r.rearHeightInset)/2,-D/2+T/2]],
    [`${m}.2`,'Ліва перегородка',H,D,'vertical','egger_u899',[0.4,0.8,0.8,0.4],[T,H,D],[-W/2+T/2,H/2,0]],
    [`${m}.3`,'Права перегородка',H,D,'vertical','egger_u899',[0.8,0.4,0.8,0.4],[T,H,D],[W/2-T/2,H/2,0]],
    [`${m}.4`,'Дно внутрішнє',inside,D-r.bottomDepthInset,'horizontal','egger_u899',[0.4,0.8,null,null],[inside,T,D-r.bottomDepthInset],[0,T/2,r.bottomDepthInset/2]],
    [`${m}.5`,'Стяжка корпусу',inside,r.stretcherDepth,'horizontal','egger_u899',[0.4,0.8,null,null],[inside,T,r.stretcherDepth],[0,H-T/2,D/2-r.stretcherDepth/2]],
    ...[1,2].map(i=>[`${m}.6`,`Фасад шухляди ${i}`,facadeHeight,facadeWidth,'front','egger_u702',[0.8,0.8,0.8,0.8],[facadeWidth,facadeHeight,T],[0,r.facadeGap+(i-0.5)*facadeHeight+(i-1)*r.facadeGap,D/2+T/2]]),
  ];
  if(profile.drawerBoxes) {
    const b=p.construction.drawerBox, box=movento760Box({innerCabWidth:inside,nominalLength:p.construction.drawerSystem.nominalLength,...b});
    const t=b.sideThickness, h=b.wallHeight, front=D/2-box.sideLength/2;
    for(const i of [1,2]) {
      // Heights inside the cabinet are schematic: the drawings do not dimension them.
      const y=r.facadeGap+(i-0.5)*facadeHeight+(i-1)*r.facadeGap, base=y-h/2;
      const wall=(position,name,suffix,length,thickness,orientation,edges,size,center,material=t===DRAWING_WALL_THICKNESS?'egger_u156':'egger_u156_wall')=>
        defs.push([position,`Шухляда ${i} · ${name}`,length,orientation==='horizontal'?box.bottom.width:h,orientation,material,edges,size,center,thickness,suffix]);
      wall(`${m}.${i}.1`,'дно','',box.bottom.length,b.bottomThickness,'horizontal',[null,null,null,null],
        [box.bottom.length,b.bottomThickness,box.bottom.width],[0,base+13+b.bottomThickness/2,front],'cleaf_ua80');
      for(const [side,sign,suffix] of [['боковина ліва',-1,'-l'],['боковина права',1,'-r']])
        wall(`${m}.${i}.2`,side,suffix,box.sideLength,t,'drawer-side',[0.8,0.8,null,null],[t,h,box.sideLength],[sign*(box.outerWidth-t)/2,y,front]);
      wall(`${m}.${i}.3`,'задня стінка','',box.outerWidth,t,'drawer',[0.8,null,null,null],[box.outerWidth,h,t],[0,y,D/2-box.sideLength+t/2]);
      wall(`${m}.${i}.4`,'передня стінка','',box.outerWidth,t,'drawer',[0.8,null,null,null],[box.outerWidth,h,t],[0,y,D/2-t/2]);
    }
  }
  return defs.map(([position,name,length,width,orientation,material,edges,size,center,thickness=T,suffix],i)=>{
    const id=`part-3860-${profile.key}-${position}${position===`${m}.6`?'-'+(i-4):suffix??''}`;
    const decor={egger_u702:'U702 ST9',egger_u899:'U899 ST9',egger_u156:'U156 ST9',egger_u156_wall:'U156 ST9'}[material];
    const raw={id,productId:product.id,assemblyId:suffix===undefined?profile.assembly:`${position.slice(0,-2)}.СБ`,position,name,length,width,thickness,
      x:center[0]+W/2,y:center[1],z:center[2]+D/2,orientation,material,edges:edges.map(Boolean),
      edgeBands:bands(edges,decor),
      geometry:{size,center,status:'UNVERIFIED',reason:'Схематичне розміщення; чистові габарити та зазори не підтверджені'},
      dimensions:{nominalThickness:thickness,actualThickness:thickness,design:{length,width,thickness},blank:{length,width,thickness,status:'UNVERIFIED'},cutting:{length,width,thickness,status:'SOURCE_VALUES_ONLY'},edgeAllowance:null},
      source:profile.source,verification:'UNVERIFIED'};
    // Preserve ordinary editor dimension overrides; recompute preview box from final dimensions.
    const part={...raw,...product.overrides?.[id]};
    if(p.construction.edgeOverrides?.[id]) {
      part.edgeBands=structuredClone(p.construction.edgeOverrides[id]).map(b=>b?{...b,status:'UNVERIFIED',source:{document:'Користувацьке призначення',version:1},sizeEffect:'NOT_CONFIRMED'}:null);
      part.edges=part.edgeBands.map(Boolean);
    }
    part.productId=product.id;part.id=id;part.position=position;part.source=profile.source;
    part.dimensions={...raw.dimensions,actualThickness:part.thickness,design:{length:part.length,width:part.width,thickness:part.thickness},
      blank:{length:part.length,width:part.width,thickness:part.thickness,status:'UNVERIFIED'},cutting:{length:part.length,width:part.width,thickness:part.thickness,status:'SOURCE_VALUES_ONLY'}};
    const actualSize=orientation==='drawer-side'?[part.thickness,part.width,part.length]:orientation==='drawer'?[part.length,part.width,part.thickness]:orientation==='vertical'?[part.thickness,part.length,part.width]:orientation==='front'?[part.width,part.length,part.thickness]:orientation==='back'?[part.width,part.length,part.thickness]:[part.length,part.thickness,part.width];
    part.geometry={...raw.geometry,size:actualSize,center:[part.x-W/2,part.y,part.z-D/2]};
    return part;
  });
}

export const PROFILE_MATERIALS = [
  {code:'egger_u899',name:'EGGER U899 ST9 · корпус',article:'33940',type:'ЛДСП',thickness:18,sheetWidth:2070,sheetLength:2800,grain:'none',color:'#49494b',unit:'лист',currency:'',supplier:'',price:'',priceSource:'',priceDate:'',priceValidUntil:'',priceStatus:'needs-review',technology:''},
  {code:'egger_u702',name:'EGGER U702 ST9 · фасад',article:'14508',type:'ЛДСП',thickness:18,sheetWidth:2070,sheetLength:2800,grain:'none',color:'#b4ada4',unit:'лист',currency:'',supplier:'',price:'',priceSource:'',priceDate:'',priceValidUntil:'',priceStatus:'needs-review',technology:''},
];
export const PROFILE_MATERIALS_1SB = [...PROFILE_MATERIALS,
  {...PROFILE_MATERIALS[0],code:'egger_u156',name:'EGGER U156 ST9 · стінки шухляд',article:'95723',thickness:10,color:'#c9bca5'},
  {...PROFILE_MATERIALS[0],code:'egger_u156_wall',name:'EGGER U156 ST9 · стінки шухляд 16 мм · артикул не заданий',article:'',thickness:16,color:'#c9bca5'},
  {...PROFILE_MATERIALS[0],code:'cleaf_ua80',name:'CLEAF Primofiore UA80 · дно шухляд (18 / 18,6 мм)',article:'73261',color:'#d3c7b0'},
];
// "none" above is used for preview/catalog compatibility, not a certified texture direction.
