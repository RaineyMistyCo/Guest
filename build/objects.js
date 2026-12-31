/* The renderer owns its meshes. Compiled pieces remain individually addressable. */
(() => {
  "use strict";
  const T=THREE, G=GuestLang;
  const pi=Math.PI;
  function matrix(rows) {
    return new T.Matrix4().set(...rows,0,0,0,1);
  }

  function geometry(verts,indices) {
    const geo=new T.PlaneGeometry();
    const Attribute=geo.attributes.position.constructor;
    geo.setAttribute("position",new Attribute(new Float32Array(verts),3));
    geo.deleteAttribute("normal");
    geo.deleteAttribute("uv");
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  // Unit cuboid with small rolled edges. More samples along X for bent boards.
  function plank(bow=0) {
    const verts=[],indices=[];
    const u=[-.5,-.485,-.45,.45,.485,.5];
    const along=bow?[...u.slice(0,3),...Array.from({length:17},(_,i)=>(i-8)/20),...u.slice(3)]:u;
    for(let a=0;a<3;a++)for(const sign of [-1,1]){
      const b=(a+1)%3,c=(a+2)%3, cols=b===0?along:u,rows=c===0?along:u;
      for(const [j,y] of rows.entries())for(const [i,x] of cols.entries()){
        const p=[];
        p[a]=sign*.5;p[b]=x;p[c]=y;
        const q=p.map(v=>Math.min(.45,Math.max(-.45,v)));
        const len=Math.hypot(...p.map((v,k)=>v-q[k]));
        const [px,py,pz]=p.map((v,k)=>q[k]+(v-q[k])*.05/len);
        const n=verts.length/3,m=n+cols.length;
        verts.push(px,py+bow*(1-4*px*px),pz);
        if(i<cols.length-1&&j<rows.length-1)
          indices.push(...(sign>0?[n,n+1,m,m,n+1,m+1]:[n,m,n+1,m,m+1,n+1]));
      }
    }
    return geometry(verts,indices);
  }
  function gable() {
    const v=[],ix=[];
    const a=[-.5,0,.5],b=[.5,0,.5],c=[0,1,.5],d=[-.5,0,-.5],e=[.5,0,-.5],f=[0,1,-.5];
    for(const tri of [[a,b,c],[d,f,e],[a,d,b],[d,e,b],[a,c,d],[c,f,d],[b,e,c],[e,f,c]]){
      const n=v.length/3;v.push(...tri.flat());ix.push(n,n+1,n+2);
    }
    return geometry(v,ix);
  }
  function cloth() {
    const geo=new T.PlaneGeometry(1,1,80,2);
    const pos=geo.attributes.position;
    for(let i=0;i<pos.count;i++)pos.setZ(i,Math.sin(pos.getX(i)*pi*12));
    geo.computeVertexNormals();
    return geo;
  }

  // Reuse a small set of geometries across the island, thumbnails and workbench.
  const shapes={
    box:plank(), ball:new T.SphereGeometry(.5,14,10), bud:new T.SphereGeometry(.5,8,6),
    pole:new T.CylinderGeometry(.5,.5,1,18), cone:new T.CylinderGeometry(.16,.5,1,14),
    ridge:gable(),fabric:cloth()
  };
  function draw(parent,parts,selected=null) {
    const batches=new Map(), special=new Map();
    const palette=G.swatches.map(k=>G.colors[k]);
    const wood="#925334",milk="#fff2cd",dark="#603f38",glass="#5792a4";
    const unit=new T.Object3D();
    const tempColor=new T.Color();
    let base,marked;
    function put(kind,tint,x,y,z,w,h,d,rz=0,ry=0,rx=0) {
      unit.position.set(x,y,z);
      unit.scale.set(w,h,d);
      unit.rotation.set(rx,ry,rz,"YXZ");
      unit.updateMatrix();
      const m=new T.Matrix4().multiplyMatrices(base,unit.matrix);
      if(m.determinant()<0)m.scale(new T.Vector3(-1,1,1));
      if(!batches.has(kind))batches.set(kind,[]);
      const color=new T.Color(tint);
      if(marked)color.lerp(tempColor.set("#fff09b"),.055);
      batches.get(kind).push([m,color]);
    }
    const box=(...args)=>put("box",...args);
    const ball=(...args)=>put("ball",...args);
    const bud=(...args)=>put("bud",...args);
    const pole=(...args)=>put("pole",...args);
    function roof(w,h,d,color) {
      const a=Math.atan2(h,w/2),len=Math.hypot(w/2,h);
      put("ridge",milk,0,0,0,w*.84,h*.91,d*.82);
      const n=Math.min(22,Math.max(4,Math.ceil(d/.34)));
      const step=d/n;
      for(const s of [-1,1]){
        box(color,s*w/4,h/2,0,len,.135,d,-s*a);
        for(let j=0;j<n;j++) {
          const z=step*(j+.5)-d/2;
          pole(j%3?color:new T.Color(color).multiplyScalar(.86),s*w/4,h/2+.048,z,.19,len,step*.94,pi/2-s*a);
        }
        for(let j=1;j<4;j++){
          box(new T.Color(color).multiplyScalar(.8),s*(w*j/8+.05*Math.sin(a)),h*(1-j/4)+.12*Math.cos(a),0,.036,.04,d,-s*a);
        }
        for(const end of [-1,1])box(wood,s*w/4,h/2,end*d*.496,len+.09,.2,.14,-s*a);
      }
      pole(color,0,h,0,.28,d+.19,.28,0,0,pi/2);
      const r=Math.min(w*.21,h*.54);
      for(const end of [-1,1]){
        const z=end*(d*.41+.014);
        pole(wood,0,h*.34,z,r,.09,r,0,0,pi/2);
        pole(glass,0,h*.34,z+end*.046,r*.78,.06,r*.78,0,0,pi/2);
        box(milk,0,h*.34,z+end*.085,r*.8,.05,.04);
        box(milk,0,h*.34,z+end*.085,.05,r*.8,.04);
      }
    }
    for(const part of parts) {
      const {name,hue,dims:[w,h,d],bend}=part;
      const color=palette[hue], shade=new T.Color(color).multiplyScalar(.75);
      base=matrix(part.m);
      marked=selected!==null && selected===part.root;
      switch(name) {
        case "木板": case "玻璃": case "砖": case "土": {
          const height=h-(bend||0);
          let key=name==="玻璃"?"glass":"box";
          if(bend) {
            key+=":"+bend/height;
            if(!special.has(key))special.set(key,plank(bend/height));
          }
          put(key,color,0,height/2,0,w,height,d);
          break;
        }
        case "柱": pole(color,0,h/2,0,w,h,d);break;
        case "屋顶": roof(w,h,d,color);break;
        case "窗":
          box(color,0,h*.5,0,w,h,d*.65);
          box(glass,0,h*.5,.066,w*.79,h*.79,.036);
          box(milk,0,h*.5,.089,w*.8,h*.054,.024);
          box(milk,0,h*.5,.089,w*.065,h*.8,.024);
          box(wood,0,h*.033,0,w*1.07,h*.087,d);
          break;
        case "门":
          box(wood,0,h*.5,0,w,h,.12);
          box(color,0,h*.466,.068,w*.85,h*.932,.048);
          for(const s of [-1,0,1])box(shade,w*s*.214,h*.444,.094,w*.012,h*.84,.012);
          pole(milk,0,h*.69,.098,w*.46,.04,w*.46,0,0,pi/2);
          pole(glass,0,h*.69,.12,w*.36,.02,w*.36,0,0,pi/2);
          box(milk,0,h*.69,.14,w*.36,.042,.023);
          box(milk,0,h*.69,.14,.042,w*.36,.023);
          ball("#ffbc3b",w*.3,h*.4,.143,.116,.12,.12);
          break;
        case "灯":
          box(color,0,h*.5,0,w*.82,h*.72,d*.82);
          for(const s of [-1,1])for(const j of [-1,1])box(dark,s*w*.4,h*.5,j*d*.4,.03,h*.73,.03);
          box(dark,0,.046,0,w,.092,d);
          put("cone",dark,0,h*.88,0,w*1.18,h*.24,d*1.18);
          break;
        case "树":
          pole(wood,0,h*.29,0,w*.16,h*.58,d*.16);
          ball(color,0,h*.76,0,w*.81,h*.48,d*.82);
          for(let j=0;j<5;j++) {
            const a=j*2*pi/5,x=Math.sin(a),z=Math.cos(a);
            ball(j%2?shade:color,x*w*.24,h*.59,z*d*.24,w*.52,h*.33,d*.52);
            if(j%2===0)ball("#ffae3b",x*w*.47,h*.56,z*d*.47,w*.14,h*.09,d*.14);
          }
          break;
        case "松树":
          pole(wood,0,h*.22,0,w*.17,h*.44,d*.17);
          for(let j=0;j<3;j++)put("cone",j%2?color:shade,0,h*(.41+.2*j),0,w*(1-.18*j),h*.38,d*(1-.18*j));
          break;
        case "灌木":
          for(const s of [-1,0,1])ball(s===1?shade:color,s*w*.27,h*.42,0,w*.5,h*(s?.75:1.16),d*(s?.75:1));
          break;
        case "花":
          pole("#649f47",0,h*.37,0,w*.087,h*.74,d*.087);
          for(const s of [-1,1])bud("#7bbc52",s*w*.18,h*.24,0,w*.29,h*.46,d*.23,-s*.83);
          for(let j=0;j<5;j++){
            const a=j*2*pi/5;
            bud(color,w*.27*Math.sin(a),h*(.76-.106*Math.cos(a)),d*.21*Math.cos(a),w*.45,h*.21,d*.47);
          }
          ball("#ffb32c",0,h*.81,d*.06,w*.42,h*.2,d*.42);
          break;
        case "苹果":
          ball(color,0,w*.46,0,w,w*.92,d);
          pole(dark,0,h*.81,0,w*.07,h*.28,w*.07,-.2);
          bud("#7eb748",w*.15,h*.88,0,w*.39,h*.12,w*.21,.4);
          break;
        case "球": ball(color,0,h*.5,0,w,h,d);break;
        case "石头": bud(color,0,h*.5,0,w,h,d);break;
        case "绳": {
          const step=(w-d)/16;
          for(let i=0;i<16;i++) {
            const u=i/8-1,v=u+1/8,dy=(v*v-u*u)*(h-d);
            pole(color,step*(i-7.5),d/2+u*u*(h-d)+dy/2,0,d,Math.hypot(dy,step)+d*.18,d,Math.atan2(dy,step)-pi/2);
          }
          break;
        }
        case "布":put("fabric",color,0,h/2,0,w,h,d/2);break;
      }
    }
    const group=new T.Group();
    for(const [key,items] of batches){
      const glass=key.startsWith("glass");
      const mat=new T.MeshStandardMaterial({roughness:.88,side:2,transparent:glass,opacity:glass?.53:1});
      const mesh=new T.InstancedMesh(special.get(key)||shapes[key]||shapes.box,mat,items.length);
      items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c);});
      mesh.receiveShadow=true;
      mesh.castShadow=!glass;
      group.add(mesh);
    }
    parent.add(group);
    return ()=>{
      parent.remove(group);
      group.children.forEach(mesh=>{mesh.dispose();mesh.material.dispose();});
      special.forEach(geo=>geo.dispose());
    };
  }
  Object.assign(G,{draw,matrix});
})();
