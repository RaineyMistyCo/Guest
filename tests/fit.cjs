// Run from the project root with node tests/fit.cjs. Uses the local Three.js
// build and the production IIFEs. Only the canvas shadow is stubbed.
"use strict";
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const env={AbortController,console,addEventListener(){},URLSearchParams,clearTimeout,setTimeout};
env.window=env;
vm.createContext(env);
// Include world movement in document order to catch shared names.
const path=require("node:path");
const modules=new Set(["vendor/three.min","src/config","src/character-parameters","src/body-surface",
  "src/fitting","src/motion","character/wardrobe","src/character","src/movement"]);
const entry=fs.readFileSync(path.resolve(__dirname,"../index.html"),"utf8");
for(const [,mod] of entry.matchAll(/<script defer src="\.\/([^"]+)\.js"/g)){
  if(!modules.delete(mod))continue;
  vm.runInContext(fs.readFileSync(path.resolve(__dirname,"..",mod+".js"),"utf8"),env,{filename:mod});
}
assert.equal(modules.size,0);
assert.equal(typeof env.Guest.createMotion().speed,"number");
const {THREE,Guest}=env;
Guest.contactShadow=root=>{const s=new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial());s.material.map={dispose(){}};root.add(s);return s;};
const {shape,vertical,unit}=Guest.fitModel;
const normalize=Guest.normalizeCharacterParameters;
const position=(x,y,z,p,region)=>shape(x,y,z,normalize(p),new THREE.Vector3(),region);
const same=(a,b)=>assert(Math.abs(a-b)<1e-6,a+" != "+b);
assert(THREE.ShaderMaterial && THREE.WebGLRenderTarget);
const limits=high=>Object.fromEntries(Object.entries(Guest.CHARACTER_RANGES).map(([k,r])=>[k,r[+high]]));
const compact={...limits(true),height:.84,waist:.72,shoulders:.81,chin:.78};
const long={...limits(false),height:1.18,shoulders:1.19,chin:1.22};
assert.equal(normalize({waist:-100}).waist,.72);
assert(position(0,445,75,{chest:1.3}).z>position(0,445,75,{}).z);
assert(position(0,616,-72,{seat:1.3}).z<position(0,616,-72,{}).z);
assert(position(56,506,0,{waist:.8}).x<position(56,506,0,{}).x);
assert(position(95,613,0,{hips:1.2}).x>position(95,613,0,{}).x);
same(position(181,633,21,{thigh:1.2}).z,position(181,633,21,{}).z);
for(const spec of [compact,long,limits(true),limits(false),{}]){
  const p=normalize(spec);
  for(let y=56;y<1026;y++) assert(vertical(y,p)>vertical(y+1,p),"inverted height near "+y);
  same(vertical(1026,p),0);
  same(vertical(949,p),77*unit*p.footSize);
  same(position(180,605,0,p).y-position(180,654,0,p).y,49*unit*p.handSize);
  same(vertical(150,p),vertical(150,normalize({...p,legLength:1})));
  same(vertical(621,p),vertical(621,normalize({...p,headSize:1})));
}
const scene=new THREE.Scene();
function checkMesh(m){
  for(const a of Object.values(m.geometry.attributes))assert(a.array.every(Number.isFinite),m.name);
  assert(m.matrix.elements.every(Number.isFinite));
}
for(const worldView of [true,false]){
  const model=Guest.createCharacter(scene,Guest.proportions.classic,{worldView});
  const start=model.getRestPositions();
  const hair=model.body.children.find(m=>m.name==="hair.hair");
  assert(hair && !hair.matrixAutoUpdate);
  const {flow,position}=hair.geometry.attributes;
  if(worldView)assert.equal(flow,undefined);
  else assert.equal(flow.count,position.count);
  assert(hair.geometry.index.array.every(i=>i<position.count));
  const bindHair=position.array.slice();
  model.update(.05,0,0,false,"portrait");
  assert(!hair.matrix.equals(new THREE.Matrix4()));
  assert.deepEqual(position.array,bindHair);
  model.update(.05,0,0,false,"still");
  assert(hair.matrix.equals(new THREE.Matrix4()));
  assert.equal(Object.keys(model.joints).length,17);
  assert.deepEqual(normalize({hair:"A",features:"B",outfit:"C"}),normalize({}));
  for(const spec of [compact,long,limits(true),limits(false),...Object.values(Guest.proportions)]){
    model.setParameters(spec);
    for(const [mode,speed] of [["portrait",0],["idle",0],["wave",0],["look",0],["walk",2.15],["run",4.1]]){
      for(let j=0;j<5;j++)model.update(.04,0,speed,false,mode);
      checkMesh(model.body);
      for(const layer of model.body.children)checkMesh(layer);
    }
  }
  model.setParameters(Guest.proportions.classic);
  for(let i=0;i<20;i++)model.update(.05,0,0,false,"still");
  assert.deepEqual(model.getRestPositions(),start);
  const parts=["hair","features","outfit","shoes"];
  const dressedCount=model.body.geometry.index.count;
  for(const part of parts){
    const layers=model.body.children.filter(mesh=>mesh.name.startsWith(part+"."));
    assert(layers.length && layers.every(mesh=>mesh.visible));
    model.setParameters({...Guest.proportions.classic,[part]:false});
    for(const layer of model.body.children)assert.equal(layer.visible,!layers.includes(layer));
    model.setParameters(Guest.proportions.classic);
  }
  model.setParameters({...Guest.proportions.classic,...Object.fromEntries(parts.map(k=>[k,false]))});
  assert(model.body.geometry.index.count>dressedCount);
  assert(model.body.children.every(mesh=>!mesh.visible));
  assert.deepEqual(model.getRestPositions(),start);
  model.setParameters(Guest.proportions.classic);
  assert.equal(model.body.geometry.index.count,dressedCount);
  assert.deepEqual(position.array,bindHair);
  const {index,attributes}=model.body.geometry;
  for(const id of index.array){
    const n=attributes.normal.array,k=id*3;
    assert(n[k]**2+n[k+1]**2+n[k+2]**2>.9);
  }
  model.dispose();
  assert.equal(scene.children.length,0);
  console.log(worldView?"world passed":"studio passed");
}
