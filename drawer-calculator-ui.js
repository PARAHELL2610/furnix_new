import { calculateDrawer } from './drawer-calculator.js';
export function mountDrawerCalculator(host) {
 const thickness = '<option>16</option><option selected>18</option><option>19</option>';
 host.innerHTML = `<section class="lift-card" aria-labelledby="drawer-heading"><h1 id="drawer-heading">Шухляди · Clip 3D</h1><p>Розрахунок деталей і підбір напрямних прихованого монтажу за вихідним довідником Kronas.</p><div class="lift-grid"><label>Тип фасаду<select id="drawer-mode"><option value="external">Зовнішній фасад</option><option value="internal">Внутрішній фасад</option></select></label>${[['widthMm','Внутрішня ширина корпуса LW, мм','564'],['depthMm','Внутрішня глибина корпуса LT, мм','500'],['heightMm','Висота фасаду, мм','200']].map(([key,label,value])=>`<label>${label}<input id="drawer-${key}" inputmode="decimal" type="text" value="${value}" aria-describedby="drawer-error-${key}"><small class="drawer-error" id="drawer-error-${key}"></small></label>`).join('')}<label>Товщина матеріалу шухляди, мм<select id="drawer-thicknessMm" aria-describedby="drawer-error-thicknessMm">${thickness}</select><small id="drawer-error-thicknessMm" class="drawer-error"></small></label><label id="drawer-facade-field" hidden>Товщина фасаду, мм<select id="drawer-facadeThicknessMm" aria-describedby="drawer-error-facadeThicknessMm">${thickness}</select><small id="drawer-error-facadeThicknessMm" class="drawer-error"></small></label></div><div id="drawer-result" class="lift-result" aria-live="polite" role="status"></div><details class="lift-method"><summary>Правила розрахунку та схеми з Excel</summary><p>Довжина вибирається за вихідними строгими інтервалами у вихідному порядку. Для зовнішнього фасаду LT ≥ 605 мм і для внутрішнього доступна глибина ≥ 600 мм не дають придатної довжини. Автоматичного вибору найдовшої напрямної немає.</p><p>Для внутрішнього фасаду доступна глибина = LT − товщина фасаду − 3 − 5 мм. Перевірка глибини корпуса окрема: LT &gt; 326 мм; для зовнішнього LT &gt; 304 мм. Цілі мінімуми: 327 і 305 мм.</p><p>Артикул 0 означає відсутність варіанта. Артикули для матеріалу 18 і 19 мм збігаються. За відсутності довжини деталювання приховане.</p><img src="./reports/drawer-image1.png" alt="Зовнішній фасад: LT = NL + 5, SKL = NL − 10" style="max-width:100%;height:auto"><img src="./reports/drawer-image2.png" alt="Внутрішній фасад: схема з вихідного Excel" style="max-width:100%;height:auto"></details></section>`;
 const field = key => host.querySelector('#drawer-'+key);
 function render() {
  const mode = field('mode').value;
  host.querySelector('#drawer-facade-field').hidden = mode !== 'internal';
  const input = {mode};
  for (const key of ['widthMm','depthMm','heightMm','thicknessMm','facadeThicknessMm']) input[key] = field(key).value;
  const result = calculateDrawer(input);
  for (const key of ['widthMm','depthMm','heightMm','thicknessMm','facadeThicknessMm']) {
   field(key).setAttribute('aria-invalid',String(Boolean(result.errors[key])));
   host.querySelector('#drawer-error-'+key).textContent = result.errors[key] || '';
  }
  const output = host.querySelector('#drawer-result');
  output.className = 'lift-result '+(result.status === 'calculated' ? 'calculated' : 'no-match');
  if (result.status === 'invalid') {output.textContent = 'Виправте позначені поля для розрахунку.';return;}
  const depth = mode === 'internal' ? '<p>Доступна глибина: '+result.availableDepthMm+' мм</p>' : '';
  if (result.status === 'no-length') {output.innerHTML = depth+'<p>За вихідними інтервалами придатна довжина напрямної не знайдена. Деталювання не сформоване.</p>';return;}
  output.innerHTML = depth+'<p class="lift-force">Рекомендована довжина NL: '+result.lengthMm+' мм</p><div class="lift-table-wrap"><table><thead><tr><th>Деталь</th><th>Довжина, мм</th><th>Ширина, мм</th><th>Кількість, шт.</th></tr></thead><tbody>'+result.parts.map(p=>'<tr><td>'+p.name+'</td><td>'+p.lengthMm+'</td><td>'+p.widthMm+'</td><td>'+p.quantity+'</td></tr>').join('')+'</tbody></table></div><p>* Примітка Excel: ця деталь у деяких конструктивах шухляд може бути відсутня. Фальшпанель застосовується для зручності встановлення фасаду.</p><h2>Напрямні</h2>'+result.slides.map(s=>'<p>Артикул Kronas <strong>'+s.article+'</strong> · '+s.execution+' · '+s.clip+' · '+s.lengthMm+' мм · матеріал '+s.thicknessMm+' мм</p>'+(s.catalogMatch ? '<p><small>Каталог FURNIX · Kronas: '+s.catalogMatch.name+'</small></p>' : '')).join('')+['з відштовхувачем','з дотягувачем'].filter(type=>!result.slides.some(s=>s.execution===type)).map(type=>'<p>У довіднику немає артикула: '+type+' для цієї довжини та товщини.</p>').join('');
 }
 host.addEventListener('input',render); host.addEventListener('change',render); render();
 return {refresh:render};
}
