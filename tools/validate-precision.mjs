import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { PROFILE_BASE, PROFILE_MATERIALS, precisionParts, validPrecisionConstruction } from '../cad-precision-profile.mjs';
import { buildPrecisionBom } from '../precision-bom.mjs';
import { validatePrecision, parsePrecisionReference } from '../precision-validation.mjs';

const root=new URL('../',import.meta.url);
const reference=parsePrecisionReference(fs.readFileSync(new URL('tech-data/precision/3860-2sb-reference.json',root),'utf8'));
const mounting=JSON.parse(fs.readFileSync(new URL('tech-data/precision/3860-2sb-mounting-source.json',root),'utf8'));
const source=fs.readFileSync(new URL('assembly-editor.js',root),'utf8');
const functions=[...source.matchAll(/^function \w+\([^]*?^\}/gm)].map(m=>m[0]).join('\n');
const ctx=vm.createContext({precisionParts,validPrecisionConstruction,parameters:structuredClone(PROFILE_BASE)});
vm.runInContext('let serial=0;'+functions,ctx);
const control=vm.runInContext('newCabinet(parameters)',ctx);
const legacy=vm.runInContext('const oldParameters={...parameters};delete oldParameters.construction;newCabinet(oldParameters)',ctx);
const actual=buildPrecisionBom([control],p=>vm.runInContext('generatedParts',ctx)(p),PROFILE_MATERIALS,mounting);
const before=vm.runInContext('generatedParts',ctx)(legacy);
const report=validatePrecision(reference,actual,{productId:control.id});
const data={report,actual,before:{scope:'generic cabinet, includes schematic drawer parts; not the same assembly as reference',panels:before.map(p=>({name:p.name,length:p.length,width:p.width,thickness:p.thickness})),count:before.length},
  limitations:['Reference reproduction is not proof of manufacturing readiness.','7 panels excludes internal drawer subassemblies.','Nominal 750x638x489 is not a confirmed finished assembly envelope.']};
const index=process.argv.indexOf('--output');
if(index>=0){if(!process.argv[index+1])throw new Error('--output needs a path');const destination=path.resolve(process.argv[index+1]);fs.mkdirSync(path.dirname(destination),{recursive:true});fs.writeFileSync(destination,JSON.stringify(data,null,2),'utf8');}
console.log(JSON.stringify({status:report.status,productionReady:report.productionReady,counts:report.counts,panels:actual.panels.length,drilling:actual.operations.filter(o=>o.type==='drilling').length,bomParentRows:actual.hardware.length+actual.services.length,legacyPanels:before.length},null,2));
