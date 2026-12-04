import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {PROFILE_BASE} from '../cad-precision-profile.mjs';
import {syncHardwareBom,parseHardwareRules,projectHardwareBom,compareHardwareBom,hardwareBomCsv} from '../hardware-bom-engine.mjs';

function option(name) {const i=process.argv.indexOf(name);if(i<0)return null;if(!process.argv[i+1]||process.argv[i+1].startsWith('--'))throw new Error(`${name} needs a path`);return process.argv[i+1];}
const expectedPath=option('--expected')??new URL('../tests/fixtures/bom_2x_expected.json',import.meta.url);
const expected=JSON.parse(fs.readFileSync(expectedPath,'utf8').replace(/^\ufeff/,''));
const projectPath=option('--project'),rulesPath=option('--rules');
let products;
if(projectPath) {
  const project=JSON.parse(fs.readFileSync(projectPath,'utf8').replace(/^\ufeff/,''));
  if(project.format!=='furnix.project'||!Array.isArray(project.products))throw new Error('Expected a native furnix.project JSON');
  products=project.products;
} else {
  const editor=fs.readFileSync(new URL('../assembly-editor.js',import.meta.url),'utf8');
  const functions=[...editor.matchAll(/^function \w+\([^]*?^\}/gm)].map(m=>m[0]).join('\n');
  const ctx=vm.createContext({syncHardwareBom,parameters:{...structuredClone(PROFILE_BASE),hardwareSystem:{manufacturer:'Blum',system:'MOVENTO',model:'760H4500S',nominalLength:450,variant:'not-yet-confirmed'}}});
  vm.runInContext('let serial=0;'+functions,ctx);products=[vm.runInContext('newCabinet(parameters)',ctx)];
}
const ruleSet=rulesPath?parseHardwareRules(fs.readFileSync(rulesPath,'utf8')):undefined;
const actual=projectHardwareBom(products,ruleSet);
const comparison=compareHardwareBom(actual,expected);
const report={hardwareStatus:actual.status,comparisonStatus:comparison.status,exportReady:actual.exportReady,manufacturingReady:false,
  scope:'Drawer hardware only. Full screenshot includes other cabinet hardware and service 00011; these require separate rules.',
  actual,comparison,expectedIdentity:expected.fixture_id??null};
const output=option('--output');
if(output){const target=path.resolve(output);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,JSON.stringify(report,null,2),'utf8');}
const csv=option('--csv');if(csv){const contents=hardwareBomCsv(actual);fs.writeFileSync(path.resolve(csv),'\ufeff'+contents,'utf8');}
console.log(JSON.stringify({hardwareStatus:actual.status,comparisonStatus:comparison.status,actualLines:actual.lines.length,
  expectedLines:(expected.items??expected.lines??expected).length,differences:comparison.findings.length,exportReady:actual.exportReady,manufacturingReady:false},null,2));
// 2 = missing verified rules; 1 = a calculated BOM does not match; 0 = a verified comparison match.
process.exitCode=actual.status!=='PASS'?2:comparison.status==='PASS'?0:1;
