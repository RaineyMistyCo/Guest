// Offline only: node bake.cjs <Meshy export directory> (requires sharp).
// Keep the runtime independent of fetch(), a GLTF loader and the source files.
"use strict";
const fs=require("node:fs"),path=require("node:path"),sharp=require("sharp");
const sources={hair:"Steampunk_Aviator_Hairpiece",outfit:"Artisan_Adventurer_Outfit",shoes:"Toy_Hiker_Boot_Triptic"};
const mix=(a,b,t)=>a+(b-a)*t;
function ramp(a,b,x){
  const t=Math.min(1,Math.max(0,(x-a)/(b-a)));
  return t*t*(3-2*t);
}

function read(name){
  const b=fs.readFileSync(path.join(process.argv[2],"Meshy_AI_"+name+"_20261217_texture.glb"));
  const len=b.readUInt32LE(12),g=JSON.parse(b.subarray(20,20+len)),bin=b.subarray(28+len);
  function view(i){
    const v=g.bufferViews[i],start=v.byteOffset||0;
    return bin.subarray(start,start+v.byteLength);
  }
  function data(i){
    const a=g.accessors[i],v=view(a.bufferView);
    const Type=({5126:Float32Array,5125:Uint32Array,5123:Uint16Array})[a.componentType];
    return new Type(v.buffer,v.byteOffset+(a.byteOffset||0),a.count*({SCALAR:1,VEC2:2,VEC3:3})[a.type]);
  }
  const m=g.meshes[0].primitives[0],mat=g.materials[m.material],pbr=mat.pbrMetallicRoughness;
  const maps=[pbr.baseColorTexture,mat.normalTexture,pbr.metallicRoughnessTexture]
    .map(t=>view(g.images[g.textures[t.index].source].bufferView));
  const pos=data(m.attributes.POSITION),uv=data(m.attributes.TEXCOORD_0);
  // Intermediate measurements use a 420 unit orthographic view.
  const vertices=Array.from({length:pos.length/3},(_,i)=>
    [210*pos[i*3],210-210*pos[i*3+1],210*pos[i*3+2],uv[2*i],uv[2*i+1]]);
  return {vertices,indices:data(m.indices),maps};
}

// Bind coordinates match body-surface.js. Region tags are decoded in mechanic.js.
function hair(x,y,z){
  const back=1-ramp(-35,42,z);
  const pony=mix(ramp(-39,-102,z),ramp(-12,-50,z),ramp(240,330,y));
  const curl=ramp(260,370,y)*ramp(34,72,z);
  const nape=ramp(250,320,y)*ramp(-40,12,z)*ramp(75,38,z);
  return [(x-2)*(1.69-.17*curl)+pony*(62+x*.46+15*ramp(250,370,y)),
    178+(y-245)*1.34+(75-z)*.10+27*nape+back*(24-39*ramp(180,390,y))-25*curl,
    (z-70)*1.68+18*ramp(-48,-175,z)+19*curl,0];
}
function shoes(x,y,z,s){
  // Meshy supplied a single boot pointing toward -X. Put the buckles outside.
  const heel=ramp(130,310,y);
  return [s*(87+z*.482+6*heel),1026+(y-369.4)*.463,23-x*.46,1];
}
function outfit(x,y,z,s){
  const u=Math.abs(x),lower=ramp(138,238,y),leg=ramp(243,395,y);
  const X=x*mix(1.37,1.30,lower);
  const Y=358+(y-10)*1.09+.417*Math.max(0,y-157);
  const Z=(z+11)*1.43-(8+19*leg)*lower;
  if(y>226){
    // Move the two inseams apart while keeping the tool belt continuous.
    const spread=11*ramp(256,357,y)+12*ramp(256,395,y);
    return [X+s*spread,Y,Z,3];
  }
  // Rotate the rolled cuffs down around each shoulder into the bind pose.
  const sleeve=ramp(46,72,u)*ramp(146,114,y);
  const dx=u-94,dy=y-105;
  return [mix(X,s*(107+1.36*dx-.47*dy),sleeve),mix(Y,485+.48*dx+1.36*dy,sleeve),
    mix(Z,(z+14)*1.52,sleeve),sleeve>.5?4:2];
}

function pack(slot,{vertices,indices}){
  const shape={hair,outfit,shoes}[slot],rows=[],ids=[],lookup=new Map();
  function add(v,side){
    const [x,y,z,u,t]=v;
    const row=shape(x,y,z,side);
    const key=[...row,u,t].join();
    if(!lookup.has(key)){
      lookup.set(key,rows.length);
      rows.push([...row,u,t]);
    }
    return lookup.get(key);
  }
  function triangle(a,b,c,flip=false){
    if(a!==b&&b!==c&&a!==c)ids.push(a,flip?c:b,flip?b:c);
  }
  // The exported trousers are fused. Clip triangles at the medial plane
  // and close each cut with a denim lining so long strides never expose holes.
  function split(face,side){
    const poly=[],edge=[];
    for(let i=0;i<3;i++){
      const a=face[i],b=face[(i+1)%3];
      if(a[0]*side>=0)poly.push(a);
      if((a[0]>=0)!==(b[0]>=0)){
        const t=a[0]/(a[0]-b[0]),p=a.map((v,k)=>k?mix(v,b[k],t):0);
        poly.push(p);edge.push(p);
      }
    }
    for(let k=2;k<poly.length;k++)triangle(add(poly[0],side),add(poly[k-1],side),add(poly[k],side));
    if(edge.length===2){
      const [a,b]=edge;
      const inside=v=>[0,v[1],-5,v[3],v[4]];
      const l=add(a,side),r=add(b,side),m=add(inside(a),side),n=add(inside(b),side);
      triangle(l,r,m);triangle(m,r,n);
    }
  }
  for(let i=0;i<indices.length;i+=3){
    const f=[vertices[indices[i]],vertices[indices[i+1]],vertices[indices[i+2]]];
    if(slot==="shoes"){
      for(const s of [-1,1])triangle(...f.map(v=>add(v,s)),s<0);
    }else if(slot==="outfit"&&f.some(v=>v[1]>256)&&f.some(v=>v[0]<0)&&f.some(v=>v[0]>=0)){
      split(f,1);split(f,-1);
    }else triangle(...f.map(v=>add(v,Math.sign(v[0]))));
  }
  if(rows.length>65535)throw Error("16-bit vertex limit exceeded");
  const out=Buffer.alloc(rows.length*12+ids.length*2);
  rows.forEach(([x,y,z,r,u,v],i)=>{
    [x,y,z].forEach((a,j)=>out.writeInt16LE(Math.round(a*16),12*i+2*j));
    [r,Math.round(u*65535),Math.round(v*65535)].forEach((a,j)=>out.writeUInt16LE(a,12*i+6+2*j));
  });
  ids.forEach((id,i)=>out.writeUInt16LE(id,rows.length*12+i*2));
  console.log(slot,rows.length,ids.length/3);
  return [rows.length,out.toString("base64")];
}

async function bake(){
  const mesh={},studio={},world={};
  for(const [slot,name] of Object.entries(sources)){
    const source=read(name);
    mesh[slot]=pack(slot,source);
    const encode=async(i,size,quality)=>(await sharp(source.maps[i]).resize(size)
      .webp({quality}).toBuffer()).toString("base64");
    studio[slot]=[await encode(0,2048,91),await encode(1,1024,90),await encode(2,1024,86)];
    world[slot]=[await encode(0,768,86)];
  }
  for(const [key,data] of Object.entries({mesh,studio,world})){
    fs.writeFileSync(path.join(__dirname,key+".js"),"// Generated by bake.cjs\nwindow.Guest.mechanicData."+key+"="+JSON.stringify(data)+";\n");
  }
}
bake().catch(e=>{console.error(e);process.exitCode=1;});
