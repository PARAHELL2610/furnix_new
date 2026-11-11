import test from 'node:test';
import assert from 'node:assert/strict';
import { mountWorkspaceNavigation } from '../workspace-navigation.mjs';

// A small DOM fixture verifies moves preserve live control objects and their listeners.
class Element extends EventTarget {
  constructor(tag){super();this.tagName=tag;this.children=[];this.attributes={};this.hidden=false;}
  append(...nodes){for(const node of nodes){if(node.parentNode){const old=node.parentNode.children;old.splice(old.indexOf(node),1);}node.parentNode=this;this.children.push(node);}}
  prepend(node){this.append(node);this.children.unshift(this.children.pop());}
  setAttribute(key,value){this.attributes[key]=value;}
  focus(){this.focused=true;}
}
function fixture(){
  const document={createElement:tag=>new Element(tag)};
  const main=new Element('main'),sidebar=new Element('aside');main.append(sidebar);
  const tree=new Element('div'),input=new Element('input'),remove=new Element('button');
  input.value='unsaved change';sidebar.append(tree,input,remove);
  let callbacks=0,deleted=0;remove.addEventListener('click',()=>deleted++);
  const navigation=mountWorkspaceNavigation({document,main,sidebar,
    sections:[{id:'project',label:'Project',nodes:[tree]},{id:'properties',label:'Properties',nodes:[input]}],
    actions:[remove],onSelect:()=>callbacks++});
  return {main,sidebar,tree,input,remove,navigation,callbacks:()=>callbacks,deleted:()=>deleted};
}
test('one section is shown, controls retain state, and delete stays in the navigation',()=>{
  const f=fixture();const [project,properties]=f.sidebar.children;
  assert.equal(f.main.children[0],f.navigation.nav);
  assert.equal(project.hidden,false);assert.equal(properties.hidden,true);
  f.sidebar.scrollTop=800;f.navigation.select('properties');
  assert.equal(project.hidden,true);assert.equal(properties.hidden,false);
  assert.equal(f.sidebar.scrollTop,0);assert.equal(f.input.value,'unsaved change');
  assert.equal(properties.children[0],f.input);assert.equal(f.callbacks(),1);
  f.navigation.select('project');f.navigation.select('properties');
  assert.equal(f.input.value,'unsaved change');
  assert.equal(f.remove.parentNode.parentNode,f.navigation.nav);
  f.remove.dispatchEvent(new Event('click'));assert.equal(f.deleted(),1);
});
test('section buttons and arrow navigation select panels and update accessible state',()=>{
  const f=fixture(),tabs=f.navigation.nav.children[0];const [first,second]=tabs.children;
  second.dispatchEvent(new Event('click'));
  assert.equal(second.attributes['aria-selected'],'true');assert.equal(first.tabIndex,-1);
  const key=new Event('keydown',{cancelable:true});
  Object.defineProperties(key,{key:{value:'Home'},target:{value:second}});
  tabs.dispatchEvent(key);
  assert.equal(first.attributes['aria-selected'],'true');assert.equal(first.focused,true);
  assert.equal(second.attributes['aria-selected'],'false');assert.equal(key.defaultPrevented,true);
});
