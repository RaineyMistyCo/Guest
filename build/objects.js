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
  // A shallow arched clay tile. The exposed edge is thicker than the lap.
  function tile() {
    const vertices=[],faces=[];
    for(let i=0;i<=12;i++){
      const z=i/12-.5,arch=.68*(1-4*z*z);
      for(const [x,y] of [[-.5,0],[.5,0],[.5,.32],[-.5,.32]])
        vertices.push(x,arch+y*(x>0?1:.45)-.5,z);
      const offset=i*4;
      if(i===12)break;
      for(let j=0;j<4;j++){
        const a=offset+j,b=offset+(j+1)%4;
        faces.push(a,b,b+4,a,b+4,a+4);
      }
    }
    faces.push(0,2,1,0,3,2,48,49,50,48,50,51);
    return geometry(vertices,faces);
  }
  function cloth() {
    const geo=new T.PlaneGeometry(1,1,80,2);
    const pos=geo.attributes.position;
    for(let i=0;i<pos.count;i++)pos.setZ(i,Math.sin(pos.getX(i)*pi*12));
    geo.computeVertexNormals();
    return geo;
  }

  // Each profile is a union of convex strips in board-local XY. Keep the
  // exact outline at the joint and give the two exposed faces a small bevel.
  function cutBoard({profile,dims:[w,h,d],name}) {
    const vertices=[],faces=[];
    const bevel=name==="玻璃"?0:Math.min(.009,w*.06,h*.06,d*.15);
    const vertex=([x,y],side,inset)=>{
      vertices.push(x*(1-inset*2/w),y+(1-2*y/h)*inset,side*(d/2-bevel+inset));
      return vertices.length/3-1;
    };
    const quad=(a,b,c,d)=>faces.push(a,b,c,a,c,d);
    const vertical=new Map();
    function rim(a,b){
      for(const side of [-1,1]){
        if(!bevel)break;
        const p=side>0?a:b,q=side>0?b:a;
        quad(vertex(p,side,0),vertex(q,side,0),vertex(q,side,bevel),vertex(p,side,bevel));
      }
      quad(vertex(a,-1,0),vertex(b,-1,0),vertex(b,1,0),vertex(a,1,0));
    }
    for(const poly of profile){
      for(const side of [-1,1]){
        const face=poly.map(v=>vertex(v,side,bevel));
        for(let i=2;i<face.length;i++){
          if(side>0)faces.push(face[0],face[i-1],face[i]);
          else faces.push(face[0],face[i],face[i-1]);
        }
      }
      for(let i=0;i<poly.length;i++){
        const a=poly[i],b=poly[(i+1)%poly.length];
        if(Math.abs(a[0]-b[0])>1e-7)rim(a,b);
        else {
          const x=+a[0].toFixed(7);
          if(!vertical.has(x))vertical.set(x,[]);
          vertical.get(x).push([a[1],1],[b[1],-1]);
        }
      }
    }
    // Opposing edges between adjacent sweep strips cancel, including partial
    // overlaps at a notch. Only the actual cut perimeter gets a bevel.
    for(const [x,ends] of vertical){
      let last,count=0;
      for(const [y,delta] of ends.sort((a,b)=>a[0]-b[0])){
        if(count&&y-last>1e-7)rim([x,count>0?last:y],[x,count>0?y:last]);
        count+=delta;last=y;
      }
    }
    return geometry(vertices,faces);
  }

  // Reuse a small set of geometries across the island, thumbnails and workbench.
  const shapes={
    box:plank(), ball:new T.SphereGeometry(.5,14,10), bud:new T.SphereGeometry(.5,8,6),
    pole:new T.CylinderGeometry(.5,.5,1,18), cone:new T.CylinderGeometry(.16,.5,1,14),
    tile:tile(),fabric:cloth()
  };
  function draw(parent,parts,selected=null) {
    const batches=new Map(), special=new Map();
    const palette=G.swatches.map(k=>G.colors[k]);
    const wood="#925334",milk="#fff2cd",dark="#603f38",glass="#5792a4";
    const unit=new T.Object3D();
    let base,instance;
    function put(kind,tint,x,y,z,w,h,d,rz=0,ry=0,rx=0) {
      unit.position.set(x,y,z);
      unit.scale.set(w,h,d);
      unit.rotation.set(rx,ry,rz,"YXZ");
      unit.updateMatrix();
      const m=new T.Matrix4().multiplyMatrices(base,unit.matrix);
      if(m.determinant()<0)m.scale(kind.includes(":cut:")?new T.Vector3(1,1,-1):new T.Vector3(-1,1,1));
      if(!batches.has(kind))batches.set(kind,[]);
      const color=new T.Color(tint);
      batches.get(kind).push([m,color,instance]);
    }
    const box=(...args)=>put("box",...args);
    const ball=(...args)=>put("ball",...args);
    const bud=(...args)=>put("bud",...args);
    const pole=(...args)=>put("pole",...args);
    for(const part of parts) {
      const {name,hue,dims:[w,h,d],bend}=part;
      const color=palette[hue], shade=new T.Color(color).multiplyScalar(.75);
      base=matrix(part.m);
      instance=part;
      if(part.profile){
        const key=(name==="玻璃"?"glass":"wood")+":cut:"+JSON.stringify([w,h,d,part.profile]);
        if(!special.has(key))special.set(key,cutBoard(part));
        const grain=name==="玻璃"?1:1-.023*((part.infill.col*3+part.infill.row)%4);
        put(key,new T.Color(color).multiplyScalar(grain),0,0,0,1,1,1);
        continue;
      }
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
        case "柱": put(part.substance==="玻璃"?"glassPole":"pole",color,0,h/2,0,w,h,d);break;
        case "瓦片": put("tile",color,0,h/2,0,w,h,d);break;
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
      const mesh=new T.InstancedMesh(special.get(key)||shapes[key==="glassPole"?"pole":key]||shapes.box,mat,items.length);
      items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c);});
      mesh.receiveShadow=true;
      mesh.castShadow=!glass;
      group.add(mesh);
    }
    parent.add(group);
    const clear=()=>{
      parent.remove(group);
      group.children.forEach(mesh=>{mesh.dispose();mesh.material.dispose();});
      special.forEach(geo=>geo.dispose());
    };
    // Change per-instance colours without rebuilding meshes when the caret moves.
    clear.group=group;
    const highlight=new T.Color("#37ead4"),temp=new T.Color();
    clear.mark=selection=>{
      let i=0;
      for(const items of batches.values()){
        const mesh=group.children[i++];
        items.forEach(([,color,part],j)=>{
          const hit=selection instanceof Set?selection.has(part):selection!==null&&part.root===selection;
          mesh.setColorAt(j,hit?temp.copy(color).lerp(highlight,selection instanceof Set ? .58 : .14):color);
        });
        mesh.instanceColor.needsUpdate=true;
      }
    };
    if(selected!==null)clear.mark(selected);
    return clear;
  }
  Object.assign(G,{draw,matrix});
})();
