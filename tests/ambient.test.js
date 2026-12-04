import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../docs/static/ambient.js',import.meta.url),'utf8');
function setup(reduced=false){
  const points=[];let callback;let draws=0;let id=0;
  const handlers={};
  const context={setTransform(){},clearRect(){draws++;},beginPath(){},moveTo(x,y){points.push([x,y]);},lineTo(){},closePath(){},fill(){},fillRect(){}};
  const canvas={getContext:()=>context};
  const toggle={setAttribute(){},addEventListener(type,fn){handlers[type]=fn;}};
  const document={hidden:false,getElementById(key){return key==='ambient-toggle'?toggle:{...canvas};},documentElement:{addEventListener(){}},addEventListener(){}};
  vm.runInNewContext(source,{document,innerWidth:1000,innerHeight:700,devicePixelRatio:1,matchMedia:()=>({matches:reduced,addEventListener(){}}),localStorage:{getItem(){return null;},setItem(){}},window:{addEventListener(){}},requestAnimationFrame(fn){callback=fn;return ++id;},cancelAnimationFrame(){callback=undefined;}});
  return {points,get draws(){return draws;},get pending(){return Boolean(callback);},step(time){const fn=callback;callback=undefined;fn?.(time);},pause(){handlers.click();}};
}
test('background changes shape continuously without mouse movement',()=>{
  const a=setup();
  const first=a.points[0];
  a.step(100);a.step(150);a.step(200);
  assert.ok(a.draws>2);
  assert.notDeepEqual(a.points.at(-4),first);
  assert.equal(a.pending,true);
  a.pause();assert.equal(a.pending,false);
});
test('reduced motion displays one frame and does not schedule animation',()=>{
  const a=setup(true);
  assert.ok(a.draws>0);assert.equal(a.pending,false);
});
