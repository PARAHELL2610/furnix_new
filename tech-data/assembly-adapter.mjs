// Adapter for the current assembly editor. Missing/unsupported templates are skipped.
export function adaptTechTemplate(template) {
 if (!template || typeof template.id !== 'string' || typeof template.name !== 'string' || !template.name.trim() || !template.params) return null;
 const p = template.params;
 return {id:template.id, name:template.name, category:template.category, mount:template.mount,
  parameters:{name:template.name,width:p.width,height:p.height,depth:p.depth,thickness:p.thickness,
   doors:p.doors,drawers:p.drawers,shelves:p.shelves,divider:p.divider === true,
   dividerCount:p.divider === true ? 1 : 0,back:p.back === true,color:p.color,x:0,z:0}};
}
export async function loadAssemblyTemplates(validate, fetcher=fetch) {
 const pack={templates:[]}; const loadErrors=[];
 for(const file of ['base-module-pack.json','module-pack.json']) {
  try {const response=await fetcher('./tech-data/'+file);if(!response.ok)throw Error('Файл недоступен');
   const data=await response.json();
   if(data?.format!=='furnix.module.library'||data.version!==1||!Array.isArray(data.templates))throw Error('Неизвестный формат');
   pack.templates.push(...data.templates);
  } catch(error){loadErrors.push(file);}
 }
 if(!pack.templates.length)throw Error('Набор шаблонов недоступен');

 const templates=[],skipped=[]; const seen=new Set();
 for(const item of pack.templates){const adapted=adaptTechTemplate(item);
  if(!adapted||seen.has(adapted.id)||!validate(adapted.parameters)){skipped.push(item?.id||'без ID');continue;}
  seen.add(adapted.id);templates.push(adapted);
 }
 return {templates,skipped:[...skipped,...loadErrors]};
}
// `add` puts a new cabinet into the project; `replace` swaps the cabinet named by `replacement()`.
// The returned `refresh` must be called whenever the selection or the project changes.
export async function mountTechTemplates(host,{validate,add,replace,replacement,fetcher=fetch}) {
 host.textContent='Завантаження шаблонів Tech Library…';
 try {
  const {templates,skipped}=await loadAssemblyTemplates(validate,fetcher);
  host.replaceChildren();
  const doc=host.ownerDocument;
  const element=(tag,parent,text,className)=>{const node=doc.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;parent.append(node);return node;};
  element('p',host,'Шаблонів Tech Library: '+templates.length+'. Корпуси розраховує поточний редактор; шухляди схематичні. Висоту розміщення верхніх шаф задайте після додавання.'+(skipped.length?' Пропущено: '+skipped.length+'.':''),'note');
  const status=element('p',host,undefined,'note');status.setAttribute('role','status');status.id='tech-replace-target';
  const search=element('input',host);search.type='search';search.placeholder='Пошук шаблону';search.setAttribute('aria-label','Пошук шаблонів Tech Library');
  const list=element('div',host);
  let replaceButtons=[];
  function refresh(){
   const target=replacement();
   status.textContent=target.id
    ?'Буде замінено корпус «'+target.name+'»'+(target.partName?' (вибрана деталь «'+target.partName+'» належить йому)':'')+'.'
    :'«Замінити вибраний виріб» недоступна: '+target.reason;
   for(const button of replaceButtons){button.disabled=!target.id;button.title=status.textContent;}
  }
  function run(action){try{action();}catch(error){status.textContent='Шаблон не завантажено: '+error.message+' Проєкт не змінено.';}}
  function render(){list.replaceChildren();replaceButtons=[];const query=search.value.trim().toLowerCase();
   for(const template of templates.filter(t=>t.name.toLowerCase().includes(query))){
    const card=element('div',list);card.dataset.template=template.id;
    element('p',card,template.name+' · '+template.parameters.width+'×'+template.parameters.height+'×'+template.parameters.depth);
    const actions=element('div',card,undefined,'source-actions');
    const source=()=>({kind:'builtin-library',name:'Tech Library: '+template.name});
    const addButton=element('button',actions,'Додати до проєкту');addButton.type='button';addButton.dataset.templateAction='add';
    addButton.addEventListener('click',()=>run(()=>add(structuredClone(template.parameters),source())));
    const replaceButton=element('button',actions,'Замінити вибраний виріб');replaceButton.type='button';replaceButton.dataset.templateAction='replace';
    replaceButton.addEventListener('click',()=>run(()=>{const target=replacement();if(target.id)replace(target.id,structuredClone(template.parameters),source());else refresh();}));
    replaceButtons.push(replaceButton);
   }
   if(!list.childElementCount)list.textContent='Шаблони не знайдені';
   refresh();
  }
  search.addEventListener('input',render);render();
  return {refresh};
 }catch(error){host.textContent='Tech Library: '+error.message+'. Основна бібліотека доступна.';return null;}
}
