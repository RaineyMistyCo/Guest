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
  "src/fitting","src/motion","src/wardrobe","src/portraits","src/garments","src/character","src/movement"]);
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
const preset=id=>Object.fromEntries(Guest.DRESS_SLOTS.map(k=>[k,id]));
const limits=high=>Object.fromEntries(Object.entries(Guest.CHARACTER_RANGES).map(([k,r])=>[k,r[+high]]));
const compact={...limits(true),height:.84,waist:.72,shoulders:.81,chin:.78};
const long={...limits(false),height:1.18,shoulders:1.19,chin:1.22};
assert.equal(normalize({hair:"D",shoes:"__proto__"}).hair,"");
assert.equal(normalize({height:1.05}).outfit,"");
assert.equal(normalize({eyeSize:NaN}).eyeSize,1);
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
  same(vertical(949,p),77*unit);
  same(position(180,605,0,p).y-position(180,654,0,p).y,49*unit);
  same(vertical(150,p),vertical(150,normalize({...p,legLength:1})));
  same(vertical(621,p),vertical(621,normalize({...p,headSize:1})));
}
const scene=new THREE.Scene();
function checkMesh(m){
  for(const a of Object.values(m.geometry.attributes))assert(a.array.every(Number.isFinite),m.name);
  assert(m.matrix.elements.every(Number.isFinite));
}
for(const worldView of [true,false]){
  const model=Guest.createCharacter(scene,preset("A"),{worldView});
  const starting=model.getRestPositions();
  for(const spec of [compact,long,limits(true),limits(false)]){
    for(const id of ["A","B","C"]){
      model.setParameters({...preset(id),...spec});
      for(const [mode,speed] of [["idle",0],["wave",0],["look",0],["walk",2.15],["run",4.1]]){
        for(let j=0;j<5;j++)model.update(.04,0,speed,false,mode);
        checkMesh(model.body);
        model.garments().forEach(checkMesh);
      }
    }
  }
  model.setParameters(preset("A"));
  for(let i=0;i<20;i++)model.update(.05,0,0,false,"still");
  assert.deepEqual(model.getRestPositions(),starting);
  model.setParameters({});
  assert.equal(model.garments().length,0);
  const {index,attributes,drawRange}=model.body.geometry;
  assert.equal(drawRange.count,index.count);
  for(const id of index.array){
    const n=attributes.normal.array,k=id*3;
    assert(n[k]**2+n[k+1]**2+n[k+2]**2>.9,"missing normal after removing clothing");
  }
  const count=worldView?1024:16;
  for(let i=0;i<count;i++){
    const combo=Object.fromEntries(Guest.DRESS_SLOTS.map((k,j)=>[k,["","A","B","C"][((worldView?i:i*77)>>(2*j))&3]]));
    model.setParameters(combo);
    const names=Object.entries(combo).filter(([,id])=>id).map(([k,id])=>k+"-"+id);
    assert.deepEqual(Array.from(model.garments(),m=>m.name).sort(),names.sort());
  }
  model.dispose();
  assert.equal(scene.children.length,0);
  console.log((worldView?"world":"studio")+" passed, "+count+" combinations");
}
