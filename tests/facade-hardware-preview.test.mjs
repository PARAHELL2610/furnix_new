import test from 'node:test';
import assert from 'node:assert/strict';
import {facadeHardwarePreview} from '../facade-hardware-preview.mjs';

const doors = [
  {id: 'left', center: [-140, 400, 290], size: [270, 790, 18], hingeSide: 'left'},
  {id: 'right', center: [140, 400, 290], size: [270, 790, 18], hingeSide: 'right'},
];

test('hinges and lifts retain the total quantities and stable identities across doors', () => {
  const choices = {hinges: {configurationId: 'AP-test', mounting: 'overlay', quantity: 3},
    lifts: {article: 'test-lift', quantity: 2}};
  const previews = facadeHardwarePreview(doors, choices);
  assert.deepEqual(previews.map(item => [item.kind, item.partId]),
    [['hinges', 'left'], ['hinges', 'right'], ['hinges', 'left'], ['lifts', 'left'], ['lifts', 'right']]);
  assert.equal(new Set(previews.map(item => item.key)).size, 5);
  assert.deepEqual(facadeHardwarePreview(doors, choices), previews);
  assert.ok(previews.every(item => item.boxes.every(box => box.center[2] < 281)));
});

test('mounting changes hinge placement and unfinished selections have no geometry', () => {
  const hinges = {article: 'test-hinge', mounting: 'overlay', quantity: 1};
  const x = mounting => facadeHardwarePreview(doors, {hinges: {...hinges, mounting}})[0].boxes[0].center[0];
  assert.ok(x('overlay') < x('half-overlay') && x('half-overlay') < x('inset'));
  assert.deepEqual(facadeHardwarePreview(doors, {hinges: {...hinges, mounting: ''}}), []);
  assert.deepEqual(facadeHardwarePreview(doors, {hinges: {...hinges, quantity: 0}}), []);
  assert.deepEqual(facadeHardwarePreview([], {hinges}), []);
});

test('manufacturer pilots place the Blum cup and mirror one Häfele kit across a single cabinet', () => {
  const cabinet = {width: 600, height: 720, depth: 560, thickness: 18};
  const singleDoor = [{id: 'door', center: [0, 360, 291], size: [594, 714, 18], hingeSide: 'left'}];
  const preview = facadeHardwarePreview(singleDoor, {
    hinges: {article: '71B3550', mounting: 'overlay', quantity: 1},
    lifts: {article: '113980', supplier: 'KRONAS', quantity: 1},
  }, cabinet);
  assert.equal(preview.length, 3);
  assert.ok(preview.every(item => item.detailed));
  assert.deepEqual(preview[0].boxes[0], {center: [-275.5, 360, 288.5], size: [35, 35, 13], shape: 'cup'});
  const [left, right] = preview.slice(1).map(item => item.boxes[0].center);
  assert.deepEqual(left, [-right[0], right[1], right[2]]);
  assert.deepEqual(facadeHardwarePreview(singleDoor, {lifts: {article: '372.27.502', quantity: 2}}, cabinet), []);
});
