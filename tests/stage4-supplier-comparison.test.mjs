import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyHardwareTemplate, createHardwareTemplate, importPriceCsv, previewHardwareTemplate,
  previewPriceCsv, compareSupplierCosts,
  findPrice,
} from '../stage4-supplier-comparison.mjs';
import {createEditor} from './support/editor-harness.mjs';
import {DEMO} from './support/stage2-cases.mjs';
import {assignFacadeHinges} from '../hinge-installation.mjs';
import {calculateHardwareBom} from '../hardware-bom-engine.mjs';

test('Stage 4 hardware template previews articles and refuses incompatibility', () => {
  const product = {parameters:{constructionOptions:{hinges:{article:'71B3550',plate:'173H7100',mounting:'overlay'},
    hardware:{back:{article:'70.1503.BP'}}}}};
  const template = createHardwareTemplate(product, 'Blum комплект');
  assert.deepEqual(template.articles.sort(), ['173H7100', '70.1503.BP', '71B3550']);
  assert.equal(previewHardwareTemplate(template, {}).compatible, true);
  assert.throws(() => applyHardwareTemplate(template, product, {}, () => 'Товщина фасаду поза межами'), /Товщина фасаду/);
});

test('Stage 4 price preview reports bad rows and rejected import keeps no replacement', () => {
  const csv = 'Артикул;Назва;Ціна;Одиниця\nTEST-1;Плата;120;шт\nBAD;Без ціни;;шт';
  const preview = previewPriceCsv(csv);
  assert.equal(preview.accepted, false);
  assert.equal(preview.errors[0].line, 3);
  assert.throws(() => importPriceCsv(csv, {}, 'Тестовий'), /Імпорт відхилено/);
});

test('Stage 4 successful signed test prices produce complete and partial comparisons', () => {
  const specification = [
    {article:'PANEL-18',name:'Плитна деталь',category:'Плити',quantity:4},
    {article:'EDGE-22',name:'Кромка',category:'Кромка',quantity:10},
  ];
  const suppliers = [{id:'a',name:'Постачальник А'}, {id:'b',name:'Постачальник Б'}];
  const prices = {
    a:{currency:'UAH',items:[{article:'PANEL-18',price:500,unit:'лист'}, {article:'EDGE-22',price:5,unit:'м'}]},
    b:{currency:'UAH',items:[{article:'PANEL-18',price:480,unit:'лист'}]},
  };
  const result = compareSupplierCosts({specification,suppliers,prices});
  assert.equal(result[0].status, 'complete');
  assert.equal(result[0].knownAmount, 2050);
  assert.equal(result[1].status, 'partial');
  assert.equal(result[1].total, null);
  assert.equal(result[1].missing[0].article, 'EDGE-22');
});

test('Stage 4 comparison finds a test price by article or by one full name only', () => {
  const prices = {items:[
    {article:'PANEL-18',name:'Плитна деталь ЛДСП',price:500,unit:'лист',category:'Плити'},
    {article:'TWIN-1',name:'Полиця',price:10,unit:'шт',category:'Плити'},
    {article:'TWIN-2',name:'Полиця',price:20,unit:'шт',category:'Плити'},
  ]};
  assert.equal(findPrice(prices, 'PANEL-18', 'Плити')?.price, 500);
  assert.equal(findPrice(prices, ' плитна деталь лдсп ', 'Плити')?.article, 'PANEL-18');
  assert.equal(findPrice(prices, 'Плитна деталь', 'Плити'), null);
  assert.equal(findPrice(prices, 'Полиця', 'Плити'), null);
  assert.equal(findPrice(prices, 'PANEL-18', 'Крайка'), null);
});

test('Stage 4 comparison prices as many drilling holes as the product really has', () => {
  const editor = createEditor();
  editor.context.input = {...DEMO, height: 1600};
  editor.run('products.push(newCabinet(input));selectItem(products[0].id)');
  editor.prepare();
  Object.assign(editor.context, {assignFacadeHinges, calculateHardwareBom});
  const drilling = () => JSON.parse(editor.run('JSON.stringify(comparisonSpecification(products[0]).filter(line => line.category === "Свердління"))'));
  assert.deepEqual(drilling(), []);
  editor.run(`(() => {
    const product = products[0];
    const door = generatedParts(product).find(part => part.name === "Фасад 1");
    const hinges = assignFacadeHinges(product, parameters => generatedParts({...product, parameters}),
      part => partLocalBox(part, product).center, door.id, {});
    product.parameters = {...product.parameters, constructionOptions: {...product.parameters.constructionOptions, hinges}};
  })()`);
  assert.deepEqual(drilling().map(line => line.quantity), [15]);
});
