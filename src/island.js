(() => {
  "use strict";
  const G=GuestLang;
  const radius=a=>10.25+.47*Math.cos(a*3)+.29*Math.sin(5*a)+.19*Math.sin(7*a);
  const inside=(x,z,margin=0)=>Math.hypot(x,z)<radius(Math.atan2(z,x))-margin;
  function landscape(scene){
    const T=THREE;
    // A shared contour keeps the grass, sand and shallow water aligned.
    function layer(r,y,h,color){
      const g=new T.CylinderGeometry(1,1,h,160);
      const pos=g.attributes.position;
      for(let i=0;i<pos.count;i++){
        const x=pos.getX(i),z=pos.getZ(i);
        const size=radius(Math.atan2(z,x))+r;
        pos.setX(i,x*size);pos.setZ(i,z*size);
      }
      const disc=new T.Mesh(g,new T.MeshStandardMaterial({color}));
      disc.position.y=y-h/2;
      disc.receiveShadow=true;
      scene.add(disc);
    }
    layer(1.1,-.28,.06,"#85dcd1");
    layer(.74,-.26,.08,"#b3ebd7");
    layer(.55,-.23,.1,"#fff0be");
    layer(.37,-.19,.1,"#f7d392");
    layer(.06,-.13,.12,"#cd9e59");
    layer(0,0,.16,"#a9ce68");

    // The existing garden is a v1 project too.
    let seed=1834;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
    const round=x=>Number(x.toFixed(3));
    const items=[];
    function put(name,x,z,y=0,a=0){
      items.push("摆放("+[name,...[x,y,z,a].map(round)].join(",")+")");
    }
    const cluster=[[-7.1,-4.1],[-5.7,-6.1],[-3.65,-8.1],[.45,-8.6],[4.1,-7.6],[6.9,-5.2],
      [8.7,-2.5],[8.2,2.2],[6.45,5.6],[-8.25,-.8],[-7.9,2.8],[-5.85,6.21]];
    for(const [i,[x,z]] of cluster.entries()){
      put(i%3===1?"树(1.04)":"松树("+round(.82+random()*.35)+","+(i%2?"松绿":"鼠尾草")+")",x,z);
      put("灌木",x+.62,z+.44);
      put("灌木(0.65, 松绿)",x-.52,z+.61);
      for(let j=0;j<7;j++){
        const a=j*2.4;
        put("花("+round(.55+random()*.37)+","+["蜂蜜","雪白","玫瑰","丁香"][i%4]+")",
          x+Math.cos(a)*random()*1.6,z+1.12+Math.sin(a)*.6);
      }
    }
    for(let i=0;i<40;i++){
      const a=random()*Math.PI*2,r=radius(a)-.16-random()*.8;
      if(Math.sin(a)>.5&&Math.abs(Math.cos(a))<.29)continue;
      put("石头("+round(.26+random()*.55)+")",Math.cos(a)*r,Math.sin(a)*r,-.07);
    }
    put("阵列(木板(2.15,0.15,0.42),1,11,0,0.455)",0,10.98,-.06);
    put("阵列(柱(0.25,0.82,胡桃),2,3,1.95,2.05)",0,10.98,-.38);
    put("一排(灯(0.8),2,1.95)",0,8.93,.44);
    for(const s of [-1,1]){
      put("一排(柱(0.15,0.78),4,0.8)",s*3.35,7.04);
      put("木板(2.56,0.13,0.1)",s*3.35,7.04,.41);
      for(let j=0;j<12;j++)put("花(0.66,"+(j%3?"雪白":"蜂蜜")+")",s*(2+random()*2.5),7.2+random()*.65);
    }
    G.draw(scene,(G.v1??G).compile("组合("+items.join(",")+")").parts);

    const patches=[];
    const spot=(x,z,w,d,y,color)=>patches.push({x,z,w,d,y,color});
    for(let i=0;i<720;i++){
      const x=random()*20-10,z=random()*20-10;
      if(inside(x,z,.22))spot(x,z,.04+.14*random(),.05+random()*.07,.005,i%3?"#b9d772":"#92be56");
    }
    for(let j=0;j<35;j++){
      const x=.54*Math.sin(j/11),z=8.65-j*.155;
      spot(x,z,.89+random()*.16,.65,.009,"#f1cf8c");
      spot(x+.3,z,.72,.59,.01,"#f1cf8c");
    }
    for(let j=0;j<40;j++){
      const x=random()*1.63-.65,z=8.63-random()*5.28;
      spot(x+.54*Math.sin((8.65-z)/1.7),z,.04+random()*.076,.056,.013,j%2?"#e1b977":"#ffe4a8");
    }
    const marks=new T.InstancedMesh(new T.CircleGeometry(1,12),new T.MeshStandardMaterial(),patches.length);
    const temp=new T.Object3D();
    temp.rotation.x=-Math.PI/2;
    patches.forEach(({x,z,w,d,y,color},i)=>{
      temp.position.set(x,y,z);temp.scale.set(w,d,1);temp.updateMatrix();
      marks.setMatrixAt(i,temp.matrix);marks.setColorAt(i,new T.Color(color));
    });
    marks.receiveShadow=true;scene.add(marks);
  }

  // Each placed copy embeds its own versioned generator, including its seed.
  // No name resolution between projects and no duplicate bindings.
  function land(slots,cache=new Map()){
    if(slots.length>40)throw Error("这座岛最多放置 40 份作品");
    const parts=[],roots=[],contacts=[];
    slots.forEach((slot,i)=>{
      const {project,x,z,angle,scale}=slot;
      if(!G.store.valid(project)||![x,z,angle,scale].every(Number.isFinite)||scale<=0||scale>10)
        throw Error("作品数据无效");
      const key=(project.version??1)+"|"+project.seed+"|"+project.source;
      let model=cache.get(key);
      if(!model){
        model=G.compileProject?G.compileProject(project):G.compile(project.source,project.seed);
        if(cache.size>=40)cache.clear();
        cache.set(key,model);
      }
      const [cx,,cz]=model.box.center,first=parts.length;
      const pose=G.multiply(G.shift(x,0,z),G.rotation(angle));
      // Keep the local ground and deliberate offsets (including suspended
      // pieces). Only the original v1 format used bottom-centred placement.
      const pivot=(project.version??1)===1?G.shift(-cx,-model.box.min[1],-cz):G.shift();
      const origin=G.multiply(G.scale(scale,scale,scale),pivot);
      roots.push({start:i});
      for(const p of G.transform(model.parts,G.multiply(pose,origin))){
        if(p.joint)p.joint=i+":"+p.joint;
        parts.push({...p,id:parts.length,root:i});
      }
      for(const [a,b] of model.contacts??[])contacts.push([a+first,b+first]);
    });
    return {parts,box:G.bounds(parts),roots,contacts};
  }
  Object.assign(G,{land,landscape,inside});
})();
