'use strict';
const assert=require('node:assert/strict');
const {renderFrame,DIRECTIONS}=require('./render.cjs');
const all=Object.values(DIRECTIONS).map((preset)=>{
  const a=renderFrame(preset,52);
  assert.equal(a.length,180*320*3);
  assert(a.equals(renderFrame(preset,52)));
  assert(!a.equals(renderFrame(preset,85)));
  return a;
});
assert.equal(new Set(all.map(a=>a.toString('base64'))).size,4);
for(const [preset,effect] of [['story',{rain:true}],['bhakti',{rays:false}],['tech',{ascii:true}],['finance',{particles:false}]]){
  assert(!renderFrame(preset,52).equals(renderFrame(preset,52,effect)));
}
const palette=Array(8).fill('#ff0000');
assert(!renderFrame('tech',52,{},palette).equals(renderFrame('tech',52)));
assert.throws(()=>renderFrame('tech',52,{},['#fff']));
assert.throws(()=>renderFrame('unknown',0));
console.log('PASS: four deterministic animated looks, effect switches, palette, invalid inputs.');
