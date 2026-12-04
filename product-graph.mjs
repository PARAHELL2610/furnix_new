// Dependencies of a project, product by product:
// parameters → openings → panels → joints and fastener bindings → hardware selection → operations → part list.
// The engineering rules stay in the editor and are passed in as `rules`.

const PARAMETERS = [
  ['width', 'mm'], ['height', 'mm'], ['depth', 'mm'], ['thickness', 'mm'],
  ['shelves', 'count'], ['doors', 'count'], ['drawers', 'count'],
];

export const parameterNode = (productId, name) => `input:${productId}/${name}`;
export const panelNode = (productId, partId) => `panel:${productId}/${partId}`;
export const operationNode = operationId => `operation:${operationId}`;

function productNodes(product, rules) {
  const id = product.id;
  const parameters = product.parameters;
  const inputs = PARAMETERS.map(([name, unit]) => ({ id: parameterNode(id, name), unit, value: parameters[name] }));
  const options = { id: `input:${id}/options`, value: parameters };
  const openings = {
    id: `openings:${id}`, unit: 'mm',
    needs: [parameterNode(id, 'width'), parameterNode(id, 'thickness'), options.id],
    rule: () => rules.openings(product),
  };
  const panels = {
    id: `panels:${id}`, unit: 'mm',
    needs: [openings.id, ...inputs.map(node => node.id), options.id],
    scope: () => rules.scope(product),
    rule: () => rules.panels(product),
  };
  // Each panel is its own node, so a reference to a removed role stays visible with its id.
  let parts = [];
  try { parts = rules.scope(product) ? [] : rules.panels(product); } catch { parts = []; }
  const custom = product.customParts || [];
  const panelNodes = [...parts, ...custom].map(part => ({
    id: panelNode(id, part.id), unit: 'mm',
    needs: custom.includes(part) ? [] : [panels.id],
    ...(custom.includes(part) ? { value: part } : { rule: list => list.find(item => item.id === part.id) }),
  }));
  const resolve = reference => panelNode(id, rules.findPanel([...parts, ...custom], reference)?.id ?? reference);
  const joints = (product.connections || []).map(connection => ({
    id: `joint:${id}/${connection.id}`,
    needs: [resolve(connection.partA), resolve(connection.partB)],
    scope: () => rules.jointError(product, connection),
    rule: () => connection.id,
  }));
  const fasteners = (product.hardwareComponents || [])
    .filter(component => component.installationPoint?.kind === 'part-reference')
    .map(component => ({ id: `fastener:${id}/${component.id}`, needs: [resolve(component.installationPoint.partId)], rule: () => component.id }));
  const selection = { id: `hardware:${id}`, needs: [panels.id], rule: () => rules.hardwareBom(product) ?? null };
  const list = {
    id: `parts:${id}`,
    needs: panelNodes.map(node => node.id),
    rule: (...values) => values.map(part => [part.id, part.name, part.length, part.width, part.thickness]),
  };
  return { nodes: [...inputs, options, openings, panels, ...panelNodes, ...joints, ...fasteners, selection, list], resolve };
}

export function buildProjectGraph({ products, operations }, rules) {
  const built = new Map(products.filter(product => product.type === 'cabinet')
    .map(product => [product.id, productNodes(product, rules)]));
  const operationNodes = operations.map(operation => {
    const product = built.get(operation.productId);
    return {
      id: operationNode(operation.id),
      needs: [
        product ? product.resolve(operation.targetPartId) : `product:${operation.productId}`,
        ...(operation.dependsOn || []).map(operationNode),
      ],
      rule: () => operation.id,
    };
  });
  return [...[...built.values()].flatMap(product => product.nodes), ...operationNodes];
}
