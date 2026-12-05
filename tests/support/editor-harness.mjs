// Runs the real engineering functions of assembly-editor.js without a browser.
// Rendering, forms and Three.js are replaced by empty stubs; calculations are the editor's own.
import fs from 'node:fs';
import vm from 'node:vm';

const root = new URL('../../', import.meta.url);
const source = fs.readFileSync(new URL('assembly-editor.js', root), 'utf8').replace(/\r\n/g, '\n');

async function editorImports() {
  const symbols = {};
  for (const [, names, path] of source.matchAll(/^import \{([^}]*)\} from ['"](\.\/[^'"]+)['"];$/gm)) {
    let module;
    try { module = await import(new URL(path, root).href); } catch { continue; }
    for (const name of names.split(',').map(text => text.trim()).filter(Boolean)) symbols[name] = module[name];
  }
  for (const [, names, path] of source.matchAll(/^import \{\n([^}]*)\} from ['"](\.\/[^'"]+)['"];$/gm)) {
    const module = await import(new URL(path, root).href);
    for (const name of names.split(',').map(text => text.trim()).filter(Boolean)) symbols[name] = module[name];
  }
  return symbols;
}

const imports = await editorImports();
const functions = [...source.matchAll(/^(?:async )?function \w+\([^]*?^\}/gm)].map(match => match[0]).join('\n');
// Top-level constants that evaluate without a document are taken as they are.
const constants = [...source.matchAll(/^const \w+ = (?:.*;|.*[[{(]\n[^]*?^[\]})]+;)$/gm)].map(match => match[0]);

// `without` names constants to leave undeclared, for tests that run the real drawing over their own stubs.
export function createEditor({ without = [] } = {}) {
  const nodes = new Map();
  const byId = id => {
    if (!nodes.has(id)) nodes.set(id, { value: '', textContent: '', replaceChildren() {}, click() {} });
    return nodes.get(id);
  };
  byId('sheet').value = '2800x2070';
  byId('kerf').value = '4';
  byId('edgeThickness').value = '2';
  const alerts = [];
  const context = vm.createContext({ ...imports, structuredClone, crypto: globalThis.crypto, byId, alert: text => alerts.push(text) });
  vm.runInContext('const products=[];let selected={productId:null,partId:null,connectionId:null,hardwareComponentId:null};' +
    'let serial=0,jointDraft=false,hardwareDraft=false,cutPlanResult=[],cutPlanSignature="",voiceSetPreviewBoxes=[],latestAssemblyAnalysis={issues:[],ranks:new Map()};', context);
  for (const declaration of constants) {
    if (without.includes(declaration.split(' ')[1])) continue;
    // A constant that fails half-way would leave its name unusable, so stubbed names are skipped.
    if (/^const (byId|products|liftControls|undoHistory|controls|countertopPanel)\b/.test(declaration)) continue;
    try { vm.runInContext(declaration, context); } catch { /* needs a document */ }
  }
  vm.runInContext('var projectResources;', context);
  vm.runInContext(functions, context);
  vm.runInContext(`projectResources={id:'baseline',revision:0,history:[],
      cutSettings:{trim:10,minRemnant:300,machineLength:0,machineWidth:0},collisionSettings:defaultCollisionSettings(),
      environmentZones:[],assemblyPlan:defaultAssemblyPlan(),supplierProfile:defaultSupplierProfile(),estimates:[],
      liftCalculations:[],liftSpecificationItems:[],remnants:[],materials:defaultMaterialCatalog(),diagnostics:[]};
    renderResourceControls=()=>{};syncInputs=()=>{};renderTree=()=>{};buildEditor=()=>{};frameAssembly=()=>{};renderUndoControls=()=>{};
    renderModel=()=>{};selectItem=(productId)=>{selected={productId};};displayGeometryIssues=()=>{};
    var liftControls={refreshStorage(){}};var undoHistory={reset(){},observe(){}};`, context);
  const handlerStart = source.indexOf('byId("file").onchange =');
  vm.runInContext(source.slice(handlerStart, source.indexOf('\n};', handlerStart) + 4), context);
  const run = code => vm.runInContext(code, context);
  return {
    context, run, alerts,
    async open(text) {
      await byId('file').onchange({ target: { files: [{ text: async () => text }], value: 'file' } });
      if (alerts.length) throw new Error(alerts.at(-1));
    },
    // The same preparation renderModel performs before it draws.
    prepare() {
      run('syncPanelIdentities();for(const product of products)if(product.type==="cabinet")syncHardwareBom(product);');
    },
    snapshot() {
      this.prepare();
      return JSON.parse(run(`(() => {
        const round = value => typeof value === 'number' ? Math.round(value * 1000) / 1000 : value;
        const panel = part => [part.name, round(part.length), round(part.width), round(part.thickness),
          round(part.x), round(part.y), round(part.z), part.material ?? null, part.orientation ?? null,
          (part.edges || []).map(Number).join('')];
        const analysis = analyzeAssemblyPlan();
        latestAssemblyAnalysis = analysis;
        return JSON.stringify({
          products: products.map(product => ({
            name: product.name,
            size: ['width', 'height', 'depth', 'thickness'].map(key => product.parameters[key]),
            generated: generatedParts(product).map(panel),
            custom: product.customParts.map(panel),
            connections: product.connections.length,
            fasteners: (product.hardwareComponents || []).length,
            hardwareBom: product.hardwareBom ? { status: product.hardwareBom.status,
              components: (product.hardwareBom.components || []).length } : null,
          })),
          operations: projectResources.assemblyPlan.operations.map(operation => {
            const product = products.find(item => item.id === operation.productId);
            const target = product && findPartById(getProductParts(product), operation.targetPartId);
            return [operation.name, product?.name ?? null, target?.name ?? 'LOST', operation.dependsOn.length];
          }),
          issues: validateProject(),
          planIssues: analysis.issues,
        });
      })()`));
    },
  };
}
