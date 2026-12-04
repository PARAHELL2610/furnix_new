import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInterfaceBom, interfaceBomCsv } from '../interface-bom.mjs';

test('Unified BOM separates panels, manual hardware, operations, materials and edges without claiming approval',()=>{
 const products=[{id:'p1',type:'cabinet',name:'Cabinet',parameters:{width:600,hardwareSystem:{manufacturer:'Blum',system:'MOVENTO',model:'entered'}},connections:[{id:'j1',name:'Joint',method:'minifix'}],hardwareComponents:[{id:'h1',type:'screw',model:'user',quantity:4}],customParts:[]}];
 const bom=buildInterfaceBom({products,getParts:()=>[{id:'a',name:'Side',length:700,width:480,thickness:18,material:'oak',edges:[true,false,true,false]}],drawerBom:{status:'UNVERIFIED',results:[],issues:[]},resources:{}});
 assert.equal(bom.sections.panelParts.length,1);
 assert.equal(bom.sections.fasteners.length,1);
 assert.equal(bom.sections.operations.length,1);
 assert.equal(bom.sections.materialsAndEdges.length,3);
 assert.equal(bom.sections.systemHardware[0].status,'UNVERIFIED');
 assert.equal(bom.status,'UNVERIFIED');
 assert.match(interfaceBomCsv(bom),/minifix/);
});