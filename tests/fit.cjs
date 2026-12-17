// Run from the project root with node tests/fit.cjs. Uses the local Three.js
// build and the production IIFEs. Only the canvas shadow is stubbed.
"use strict";
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const env={atob,location:{search:""},AbortController,console,addEventListener(){},URLSearchParams,clearTimeout,setTimeout};
env.window=env;
vm.createContext(env);
// Include world movement in document order to catch shared names.
const path=require("node:path");
const modules=new Set(["vendor/three.min","src/config","src/character-parameters","src/body-surface",
  "src/fitting","src/motion","character/luna","character/luna-gown/world","character/luna-mesh-v2/wig","src/crystal","character/mechanic","character/mechanic/mesh",
  "character/mechanic/world","character/wardrobe","src/character","src/movement"]);
const entry=fs.readFileSync(path.resolve(__dirname,"../index.html"),"utf8");
for(const [,mod] of entry.matchAll(/<script defer src="\.\/([^"]+)\.js"/g)){
  if(!modules.delete(mod))continue;
  vm.runInContext(fs.readFileSync(path.resolve(__dirname,"..",mod+".js"),"utf8"),env,{filename:mod});
}
assert.equal(modules.size,0);
const studioGown="character/luna-gown/studio.js";
assert(fs.readFileSync(path.resolve(__dirname,"../character/index.html"),"utf8").includes("./luna-gown/studio.js"));
vm.runInContext(fs.readFileSync(path.resolve(__dirname,"..",studioGown),"utf8"),env,{filename:studioGown});
const studioEntry=fs.readFileSync(path.resolve(__dirname,"../character/index.html"),"utf8");
for(const script of ["mechanic","mechanic/mesh","mechanic/studio"])assert(studioEntry.includes("./"+script+".js"));
const studioMaps="character/mechanic/studio.js";
vm.runInContext(fs.readFileSync(path.resolve(__dirname,"..",studioMaps),"utf8"),env,{filename:studioMaps});
assert.equal(typeof env.Guest.createMotion().speed,"number");
const {THREE,Guest}=env;
Guest.contactShadow=root=>{const s=new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial());s.material.map={dispose(){}};root.add(s);return s;};
const {shape,vertical,unit}=Guest.fitModel;
const normalize=Guest.normalizeCharacterParameters;
const position=(x,y,z,p,region)=>shape(x,y,z,normalize(p),new THREE.Vector3(),region);
const same=(a,b)=>assert(Math.abs(a-b)<1e-6,a+" != "+b);
assert(THREE.ShaderMaterial && THREE.WebGLRenderTarget);
const limits=high=>Object.fromEntries(Object.entries(Guest.CHARACTER_RANGES).map(([k,r])=>[k,r[+high]]));
const compact={...limits(true),height:.84,waist:.72,shoulders:.81};
const long={...limits(false),height:1.18,shoulders:1.19};
assert(!("head" in Guest.SCULPT_GROUPS));
for(const preset of Object.values(Guest.proportions)){
  const legacy={...preset,faceShape:"wide",headWidth:1.12,headDepth:.85,cheeks:1.2,jaw:.75,chin:1.22};
  assert.deepEqual(normalize(legacy),normalize(preset));
  same(normalize(preset).headSize,preset.headSize);
}
same(normalize({headSize:1.14}).headSize,Guest.proportions.classic.headSize);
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
  same(position(180,605,0,p).y-position(180,654,0,p).y,49*unit*p.handSize);
  same(vertical(150,p),vertical(150,normalize({...p,legLength:1})));
  same(vertical(621,p),vertical(621,normalize({...p,headSize:1.06})));
}
// Each slider has a primary measurement and landmarks outside its influence.
// Sweep all values offered by the UI to catch a reversal near neutral.
const pointAt=(v,k,n)=>position(...v,{[k]:n});
const neutral=v=>position(...v,{});
const controls=[
  ["chest",[18,453,73],"z",1,[[0,450,-43],[73,416,0],[108,498,22],[0,591,84]]],
  ["hips",[103,615,2],"x",1,[[181,633,21],[167,594,17],[68,781,4],[88,949,-12]]],
  ["seat",[43,616,-72],"z",-1,[[0,610,80],[0,435,0],[181,633,21],[68,781,4]]],
  ["footSize",[96,1004,84],"z",1,[[80,860,-55],[86,917,26],[88,949,-12],[124,947,5]]]
];
for(const [key,landmark,axis,direction,fixed] of controls){
  const [lo,hi]=Guest.CHARACTER_RANGES[key];
  let last=-Infinity;
  for(let i=Math.round(lo*100);i<=Math.round(hi*100);i++){
    const value=i/100;
    const v=pointAt(landmark,key,value);
    assert(direction*v[axis]>last,key+" reversed at "+value);
    last=direction*v[axis];
    for(const anchor of fixed)same(pointAt(anchor,key,value).distanceTo(neutral(anchor)),0);
    const opposite=pointAt([-landmark[0],...landmark.slice(1)],key,value);
    same(v.x,-opposite.x);same(v.y,opposite.y);same(v.z,opposite.z);
  }
}
for(const size of [.86,1,1.12]){
  const lengthChange=v=>Math.abs(pointAt(v,"footSize",size).z-neutral(v).z);
  same(pointAt([94,1026,12],"footSize",size).y,0);
  if(size!==1){
    assert(lengthChange([96,1004,84])>3*lengthChange([96,1004,-59]));
    assert((pointAt([142,1001,25],"footSize",size).x-neutral([142,1001,25]).x)*(size-1)>0);
    assert((pointAt([92,980,66],"footSize",size).y-neutral([92,980,66]).y)*(size-1)>0);
  }
}
// Flatter end shapes must not introduce a dent in the middle of the profile.
const front=y=>position(0,y,Guest.sectionAt("trunk",y).cz+Guest.sectionAt("trunk",y).rz,{chest:.66}).z;
assert(front(452)>=Math.min(front(420),front(487)));
// Cross the actual triangle edges at the heights measured on the head
// reference. Check the ear roots too: a saddle can weld four faces to one edge.
function checkHead(worldView){
  const {geometry,points:p}=Guest.createBodySurface(worldView);
  const ids=geometry.index.array,edges=new Map();
  const rows=[
    [106,109,-108,123],[188,136,-138,154],[265,162,-123,153],
    [292,152,-107,157],[323,100,-77,146],[332,89,-62,137]
  ].map(([y,width,back,front])=>({y,width,back,front,x:0,lo:Infinity,hi:-Infinity}));
  for(let i=0;i<ids.length;i+=3){
    for(let k=0;k<3;k++){
      const a=3*ids[i+k],b=3*ids[i+(k+1)%3];
      const ya=p[a+1],yb=p[b+1];
      if(ya>368 || yb>368)continue;
      const key=Math.min(a,b)*p.length+Math.max(a,b);
      edges.set(key,(edges.get(key)||0)+1);
      if(ya>=yb)continue;
      for(const row of rows){
        if(row.y<ya || row.y>yb)continue;
        const t=(row.y-ya)/(yb-ya);
        const z=p[a+2]+t*(p[b+2]-p[a+2]);
        row.x=Math.max(row.x,p[a]+t*(p[b]-p[a]));
        row.lo=Math.min(row.lo,z);
        row.hi=Math.max(row.hi,z);
      }
    }
  }
  for(const count of edges.values())assert.equal(count,2,"head edge must join exactly two triangles");
  const tolerance=worldView?4:1.6;
  for(const r of rows){
    assert(Math.abs(r.x-r.width)<tolerance,"head half width at "+r.y);
    assert(Math.abs(r.lo-r.back)<tolerance,"occiput at "+r.y);
    assert(Math.abs(r.hi-r.front)<tolerance,"face profile at "+r.y);
    assert(Math.abs(r.hi-Guest.faceDepth(0,r.y))<tolerance,"face anchor at "+r.y);
  }
  // Depth along the ear's outward axis in a narrow central strip.
  for(const side of [-1,1]){
    let upper=-Infinity,cup=-Infinity,lobe=-Infinity;
    const tolerance=worldView ? 8 : 4;
    for(let i=0;i<p.length;i+=3){
      const h=p[i+1]-270,dx=side*p[i]-128+.13*h,dz=p[i+2]+8-.08*h;
      if(Math.abs(h)>38 || Math.abs(dx)>44 || Math.abs(dz)>42)continue;
      if(Math.abs(.66*dx-.7513*dz)>tolerance)continue;
      const depth=.7513*dx+.66*dz;
      if(h< -20)upper=Math.max(upper,depth);
      if(Math.abs(h)<tolerance)cup=Math.max(cup,depth);
      if(h>20)lobe=Math.max(lobe,depth);
    }
    assert([upper,cup,lobe].every(Number.isFinite),"missing ear section");
    assert(Math.min(upper,lobe)-cup>(worldView?3:9),"flattened helix or lobe");
  }
  geometry.dispose();
}
// Sample the fused mesh because separate profile rings omit the hip junction.
function checkPelvis(worldView){
  const {geometry,points}=Guest.createBodySurface(worldView);
  // Slice the extracted front surface at Z=78, clear of the leg opening.
  // Use triangle intersections so both resolutions sample the same X values.
  function lowerEdge(x,z=78){
    const ids=geometry.index.array,p=points;
    let bottom=-Infinity;
    for(let i=0;i<ids.length;i+=3){
      const a=3*ids[i],b=3*ids[i+1],c=3*ids[i+2];
      if(p[a+1]<560 || p[a+1]>700)continue;
      const dx=p[b]-p[a],dz=p[b+2]-p[a+2],ex=p[c]-p[a],ez=p[c+2]-p[a+2];
      const det=dx*ez-dz*ex;
      if(!det)continue;
      const u=((x-p[a])*ez-(z-p[a+2])*ex)/det;
      const v=(dx*(z-p[a+2])-dz*(x-p[a]))/det;
      if(u>=0 && v>=0 && u+v<=1)
        bottom=Math.max(bottom,p[a+1]+u*(p[b+1]-p[a+1])+v*(p[c+1]-p[a+1]));
    }
    assert(Number.isFinite(bottom),"missing front section");
    return bottom;
  }
  const centre=lowerEdge(0);
  for(const side of [-1,1]){
    const mid=lowerEdge(side*30),end=lowerEdge(side*56);
    assert(centre>mid && mid>end,"inverted pelvic curve");
    assert(centre-end>19 && centre-end<31,"pelvic edge rise");
    assert(centre-mid<.4*(centre-end),"pointed centre");
  }
  geometry.dispose();
  const v=new THREE.Vector3();
  // Both legs should stay distinct even at the narrowest hips and fullest thighs.
  for(const spec of [Guest.proportions.classic,{hips:.82,thigh:1.22,build:1.28}]){
    const params=normalize(spec);
    let left=-Infinity,right=Infinity;
    for(let i=0;i<points.length;i+=3){
      const x=points[i],y=points[i+1];
      if(y<675 || y>700)continue;
      const at=shape(x,y,points[i+2],params,v).x/unit;
      if(x<0)left=Math.max(left,at);
      else right=Math.min(right,at);
    }
    assert(right-left>4 && right-left<18,"upper thigh clearance out of range");
    assert(Math.abs(left+right)<.1,"unbalanced inner thighs");
  }
  let lastLift=-Infinity;
  for(const seat of [.68,1,1.38]){
    const params=normalize({seat});
    const sections=[593,615,637].map(y=>({y,mid:0,left:0,right:0}));
    for(let i=0;i<points.length;i+=3){
      const x=points[i],y=points[i+1],z=points[i+2];
      if(y<586 || y>644 || Math.abs(x)>60 || z>=0)continue;
      const depth=-shape(x,y,z,params,v).z/unit;
      for(const ring of sections){
        if(Math.abs(ring.y-y)>=7)continue;
        if(Math.abs(x)<10)ring.mid=Math.max(ring.mid,depth);
        if(Math.abs(x+46)<14)ring.left=Math.max(ring.left,depth);
        if(Math.abs(x-46)<14)ring.right=Math.max(ring.right,depth);
      }
    }
    const [upper,peak,lower]=sections;
    for(const ring of sections){
      assert(Math.abs(ring.left-ring.right)<.1,"asymmetric seat");
      assert(ring.left>ring.mid+4 && ring.mid>0,"missing paired curvature");
    }
    for(const end of [upper,lower]){
      assert(peak.left>=end.left && peak.left-end.left<8,"seat is dented or pointed");
    }
    const lift=position(46,615,-79,params).y;
    assert(lift>lastLift,"seat did not rise");
    lastLift=lift;
  }
}
const scene=new THREE.Scene();
function checkMesh(m){
  for(const a of Object.values(m.geometry.attributes))assert(a.array.every(Number.isFinite),m.name);
  assert(m.matrix.elements.every(Number.isFinite));
}
for(const worldView of [true,false]){
  checkHead(worldView);
  checkPelvis(worldView);
  const model=Guest.createCharacter(scene,Guest.proportions.classic,{worldView});
  const start=model.getRestPositions();
  // Luna face placement and tint must survive a wig change and leave the
  // unpainted body intact when switching style, hiding makeup or recoloring.
  const face={...Guest.proportions.classic,hair:false,featuresStyle:"luna"};
  const baseColors=model.body.geometry.attributes.color.array.slice();
  const tint=model.body.material;
  model.setParameters(face);
  model.update(.05,0,0,false,"still");
  const iris=model.body.getObjectByName("features.eye").geometry.attributes.position;
  const open=iris.array.slice();
  const heights=Array.from(open).filter((_,i)=>i%3===1);
  const span=unit*face.headSize;
  assert(Math.abs(Math.min(...heights)-vertical(274,face))<span);
  assert(Math.abs(Math.max(...heights)-vertical(236,face))<span);
  assert(tint.emissive.getHex()>0);
  model.setParameters({...face,hair:true,hairStyle:"luna"});
  model.update(.05,0,0,false,"still");
  assert.deepEqual(iris.array,open);
  model.setParameters({...face,skinColor:"#8d553e"});
  assert.equal(tint.color.getHex(),0x8d553e);
  assert.equal(tint.emissive.getHex(),0);
  assert.equal(model.body.getObjectByName("features.nose").material.color.getHex(),0x8d553e);
  assert.deepEqual(model.body.geometry.attributes.color.array,baseColors);
  for(const reset of [{...face,features:false},Guest.proportions.classic]){
    model.setParameters(face);
    model.setParameters(reset);
    assert.equal(tint.emissive.getHex(),0);
    assert.equal(tint.color.getHex(),new THREE.Color(Guest.CHARACTER_DEFAULTS.skinColor).getHex());
    assert.deepEqual(model.body.geometry.attributes.color.array,baseColors);
  }
  const sized={...Guest.proportions.classic,footSize:1.12,chest:1.38,hips:1.22,seat:1.38};
  model.setParameters(sized);
  const target=model.getRestPositions();
  model.setParameters({...sized,height:.9,legLength:1.15});
  model.setParameters(sized);
  assert.deepEqual(model.getRestPositions(),target,"length shortcut changed seat or instep");
  model.setParameters(Guest.proportions.classic);
  assert.deepEqual(model.getRestPositions(),start);
  const shoes=model.body.children.filter(o=>o.name.startsWith("shoes."));
  assert(shoes.length>0);
  function shoeBounds(size){
    model.setParameters({...Guest.proportions.classic,footSize:size});
    let toe=-Infinity,floor=Infinity;
    for(const mesh of shoes){
      const xyz=mesh.geometry.attributes.position.array;
      for(let i=0;i<xyz.length;i+=3){
        toe=Math.max(toe,xyz[i+2]);floor=Math.min(floor,xyz[i+1]);
      }
    }
    return {toe,floor};
  }
  const small=shoeBounds(.86),large=shoeBounds(1.12);
  assert(large.toe>small.toe && Math.abs(large.floor-small.floor)<.0002);
  model.setParameters(Guest.proportions.classic);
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
  // The prop belongs to the pose and follows the midpoint of the fitted palms.
  const lunar=Object.fromEntries(parts.map(k=>[k+"Style","luna"]));
  // Check the unposed Luna wig in both mesh resolutions. Switching just
  // the cape should move the lower waves but leave the diadem in place.
  const dressed={...Guest.proportions.classic,...lunar};
  model.setParameters(dressed);
  model.update(.05,0,0,false,"still");
  const fabrics=model.body.children.filter(mesh=>mesh.name.startsWith("outfit."));
  const triangles=fabrics.reduce((sum,m)=>sum+m.geometry.index.count/3,0);
  assert(worldView ? triangles>40000 && triangles<55000 : triangles>200000 && triangles<250000);
  const wig=model.body.getObjectByName("hair.hair").geometry.attributes;
  const crown=model.body.getObjectByName("hair.gold").geometry.attributes.position;
  assert.equal(wig.flow,undefined); // Sculpted fibers need no procedural grain.
  assert(wig.color.array.every((v,i)=>v===wig.color.array[i%3]));
  assert(wig.position.count>(worldView?10000:45000));
  const waves=wig.position.array.slice(),band=crown.array.slice();
  let top=-Infinity,bottom=Infinity,extent=0;
  for(let i=0;i<waves.length;i+=3){
    top=Math.max(top,waves[i+1]);
    bottom=Math.min(bottom,waves[i+1]);
    extent=Math.max(extent,Math.abs(waves[i]));
  }
  assert(Math.abs(top-vertical(-24,dressed))<6*span);
  assert(Math.abs(bottom-vertical(350,dressed)+330*span)<14*span);
  assert(top<=model.getMetrics().height+span && extent<=model.getMetrics().headWidth/2);
  for(const change of [{outfit:false},{outfitStyle:"cherry"}]){
    model.setParameters({...dressed,...change});
    assert.deepEqual(crown.array,band);
    assert(wig.position.array.some((v,i)=>i%3===2 && v>waves[i]+20*span));
    model.setParameters(dressed);
    assert.deepEqual(wig.position.array,waves);
  }
  const chest=model.joints.Chest;
  for(const spec of [...Object.values(Guest.proportions),compact,long,limits(true),limits(false)]){
    model.setParameters({...spec,...lunar});
    model.update(.04,0,0,false,"orb");
    const prop=chest.getObjectByName("CrystalAction");
    assert(prop.visible && prop.parent===chest);
    for(const m of prop.children)checkMesh(m);
    for(const layer of model.body.children){
      assert.equal(layer.userData.style,"luna");
      checkMesh(layer);
      assert(layer.geometry.index.array.every(i=>i<layer.geometry.attributes.position.count));
    }
    const p=normalize(spec);
    model.root.updateMatrixWorld(true);
    const palm=shape(181,631,22,p,new THREE.Vector3()).sub(shape(167,594,17,p,new THREE.Vector3()));
    model.joints.LeftWrist.localToWorld(palm);
    prop.worldToLocal(palm);
    same(palm.x,49);same(palm.y,-74);same(palm.z,-21);
  }
  model.setParameters({...Guest.proportions.classic,...lunar,hairStyle:"cherry",outfit:false});
  assert(chest.getObjectByName("CrystalAction").visible);
  for(const layer of model.body.children){
    assert.equal(layer.userData.style,layer.name.startsWith("hair.")?"cherry":"luna");
    assert.equal(layer.visible,!layer.name.startsWith("outfit."));
  }
  for(const mode of ["idle","still","wave","look","run","portrait"]){
    model.update(.04,0,0,false,"orb");
    model.update(.04,0,0,false,mode);
    assert(!chest.getObjectByName("CrystalAction").visible);
    same(model.joints.LeftElbow.rotation.y,0);
    same(model.joints.RightElbow.rotation.y,0);
  }
  model.setParameters(Guest.proportions.classic);
  assert.deepEqual(model.getRestPositions(),start);
  const mechanic=Object.fromEntries(parts.map(k=>[k+"Style","mechanic"]));
  const workwear={...Guest.proportions.classic,...mechanic};
  model.setParameters(workwear);
  model.update(.05,0,0,false,"still");
  const masked=model.body.geometry.index.count;
  assert(masked<dressedCount);
  for(const part of ["hair","outfit","shoes"]){
    const mesh=model.body.getObjectByName(part+".meshy");
    const {position,uv}=mesh.geometry.attributes;
    assert.equal(uv.count,position.count);
    assert(uv.array.every(v=>v>=0 && v<=1));
    assert.equal(Guest.mechanicData[worldView?"world":"studio"][part].length,worldView?1:3);
    if(part==="shoes"){
      for(const side of [1,-1]){
        let sole=Infinity;
        for(let i=0;i<position.count;i++)if(position.getX(i)*side>0)sole=Math.min(sole,position.getY(i));
        same(sole,0);
      }
    }
  }
  for(const spec of [...Object.values(Guest.proportions),compact,long,limits(true),limits(false)]){
    model.setParameters({...spec,...mechanic});
    for(const mode of ["portrait","wave","run","orb"]){
      for(let j=0;j<5;j++)model.update(.05,0,mode==="run"?4.1:0,false,mode);
      for(const layer of model.body.children){
        assert.equal(layer.userData.style,"mechanic");
        checkMesh(layer);
        assert(layer.geometry.index.array.every(i=>i<layer.geometry.attributes.position.count));
      }
    }
  }
  model.setParameters({...workwear,outfitStyle:"cherry",shoesStyle:"luna"});
  assert.equal(model.body.geometry.index.count,dressedCount);
  assert(model.body.getObjectByName("hair.meshy"));
  assert(!model.body.getObjectByName("outfit.meshy"));
  model.setParameters(workwear);
  assert.equal(model.body.geometry.index.count,masked);
  model.setParameters(Guest.proportions.classic);
  assert.deepEqual(model.getRestPositions(),start);
  model.dispose();
  assert.equal(scene.children.length,0);
  console.log(worldView?"world passed":"studio passed");
}
