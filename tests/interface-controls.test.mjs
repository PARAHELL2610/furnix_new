import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [html, editor] = await Promise.all([
  readFile(new URL('../index.html', import.meta.url), 'utf8'),
  readFile(new URL('../assembly-editor.js', import.meta.url), 'utf8'),
]);

test('X-Ray is reachable from the command toolbar and retains its category controls', () => {
  assert.match(editor, /id = "xray-toolbar-toggle"/);
  assert.match(editor, /xrayToolbarButton\.addEventListener\("click"/);
  assert.match(html, /id="xray-controls" hidden/);
  for (const role of ['cabinet', 'facades', 'back', 'interior', 'hardware', 'holes']) {
    assert.match(html, new RegExp(`data-xray="${role}"`));
  }
});

test('one X-Ray control toggles transparency and closes settings on pointer leave', () => {
  assert.match(editor, /width: "min\(270px, calc\(100vw - 24px\)\)"/);
  assert.match(editor, /gridTemplateColumns: "repeat\(2, minmax\(0, 1fr\)\)"/);
  assert.match(editor, /syncXrayControls\(!xrayState.enabled\);\s*setXrayPanelOpen\(true\)/);
  assert.match(editor, /xrayControls\.addEventListener\("change"/);
  assert.match(editor, /xrayToolbarGroup\.addEventListener\("pointerleave"/);
  assert.doesNotMatch(editor, /xray-settings-toggle|xraySettingsButton/);
});

test('dimension fields state the agreed width, height, and depth references', () => {
  assert.match(html, /Ширина по фасаду/);
  assert.match(html, /Висота корпуса \(від дна до кришки\)/);
  assert.match(html, /Глибина бокової стінки/);
});

test('unified BOM is available as a workspace section and refreshes with the model', () => {
  assert.match(editor, /id: "unified-bom"/);
  assert.match(editor, /interfaceBomPanel\.refreshInterfaceBom\(\)/);
});
test('construction options expose rear panel controls and a separate apply button', () => {
  assert.match(editor, /id="construction-options"/);
  assert.match(editor, /id="back-fixing"/);
  assert.match(editor, /id="hinge-maker"/);
  assert.match(editor, /p\.parameters\.constructionOptions =/);
  assert.match(editor, /id="back-thickness" type="number"/);
  assert.match(editor, /id="back-apply"/);
});

test('library menu opens the section holding built-in templates', () => {
  assert.match(editor, /id="library-menu-templates" data-workspace-section="library"/);
  assert.match(editor, /id: "library", labelledBy: "library-menu-templates", nodes: \[byId\("source-panel-library"\)\]/);
});
