// All model and manufacturing values are millimetres. Metres belong only to rendering.
export const PRECISION = Object.freeze({ units: 'mm', comparisonTolerance: 0.1, numericEpsilon: 1e-9 });
export function dimension(value) {
  if (!Number.isFinite(value)) throw new TypeError('Розмір має бути скінченним числом');
  return String(Number(value.toFixed(6))); // presentation only; never write back to the model
}
export function tolerance(value = PRECISION.comparisonTolerance) {
  if (!Number.isFinite(value) || value < 0 || value > 10) throw new RangeError('Поріг порівняння: 0–10 мм');
  return value;
}
export function close(a, b, allowed = PRECISION.comparisonTolerance) {
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tolerance(allowed) + PRECISION.numericEpsilon;
}
export function rotateY(v, degrees) {
  const r = degrees * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  return [c*v[0]+s*v[2],v[1],-s*v[0]+c*v[2]];
}
export function modelPointToWorld(product, point) {
  const v = rotateY(point, product.rotationY || 0);
  return v.map((x,i) => x + [product.x || 0, product.y || 0, product.z || 0][i]);
}
export function worldPointToModel(product, point) {
  return rotateY(point.map((x,i) => x - [product.x || 0,product.y || 0,product.z || 0][i]), -(product.rotationY || 0));
}
const dot = (a,b) => a.reduce((s,v,i) => s+v*b[i],0);
// A verified explicit basis is mandatory. A source face label does NOT define a 3D basis.
export function transformSourceOperation(operation, frame) {
  if (!frame || frame.status !== 'VERIFIED') return {status:'UNVERIFIED', reason:'Не підтверджені осі та початок координат джерела'};
  const {origin, axes, units} = frame;
  if (units !== 'mm' || !Array.isArray(origin) || origin.length!==3 || !origin.every(Number.isFinite) ||
      !Array.isArray(axes) || axes.length!==3 || axes.some(a=>!Array.isArray(a)||a.length!==3||!a.every(Number.isFinite)) ||
      axes.some((a,i)=>axes.some((b,j)=>Math.abs(dot(a,b)-(i===j?1:0))>1e-8))) {
    return {status:'FAIL',reason:'Некоректний ортонормований базис або одиниці'};
  }
  const p=[operation.x_mm,operation.y_mm,operation.z_mm ?? 0];
  if (!p.every(Number.isFinite)) return {status:'UNVERIFIED',reason:'Не задані координати операції'};
  const point=origin.map((v,i)=>v+axes.reduce((s,a,j)=>s+a[i]*p[j],0));
  return {status:'PASS',point,diameter:operation.diameter_mm,depth:operation.depth_source_mm};
}
export function bxf2PointToFurnix(point, frame) { return transformSourceOperation({x_mm:point[0],y_mm:point[1],z_mm:point[2]},frame); }
export function kronasPointToFurnix(point, frame) { return transformSourceOperation({x_mm:point[0],y_mm:point[1],z_mm:point[2]},frame); }
// These primitives are NOT full BXF2 or KRONAS importers. Namespaces, face mappings,
// machining geometry and external receiver acceptance remain independent requirements.
