/* Assemble the island from individual, inspectable Guest projects. No mesh
   generation happens here. The pose of a parcel is independent of its recipe. */
(() => {
  "use strict";
  const G=GuestLang,T=G.town;
  const cache=new Map();
  function compile(source,seed=617){
    const id=seed+"\n"+source;
    if(!cache.has(id)){
      if(cache.size>=60)cache.delete(cache.keys().next().value);
      cache.set(id,G.compile(source,seed));
    }
    return cache.get(id);
  }
  function contains(poly,x,z){
    let hit=false;
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const [a,,b]=poly[i],[u,,v]=poly[j];
      if((b>z)!==(v>z)&&x<(u-a)*(z-b)/(v-b)+a)hit=!hit;
    }
    return hit;
  }
  // A seed only selects the planting points. All planting and distribution
  // are ordinary Guest statements and can be opened in the studio.
  function meadow(ground){
    let seed=281;
    const roll=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
    const rings=T.shores.map(k=>ground.values.get(k).pts);
    const decks=T.sites.filter(site=>site.deck);
    const dock=T.sites.find(site=>site.key==="dock");
    const point=(x,z,y=0)=>"点("+[x,y,z].map(n=>+n.toFixed(3)).join(",")+")";
    const drifts=new Map();
    function add(key,p){
      if(!drifts.has(key))drifts.set(key,[]);
      drifts.get(key).push(p);
    }
    for(let i=0;i<940;i++){
      const x=roll()*90-45,z=roll()*72-39;
      if(!rings.some(r=>contains(r,x,z)))continue;
      const tint=i%4?"芽绿":"苔草绿";
      add("柱{高=0.013,直径="+[0.11,0.15,0.24,0.32][i%4]+",颜色="+tint+"}",point(x,z,-.006));
    }
    for(const ring of rings){
      for(let i=0;i<ring.length;i++){
        const a=ring[i],b=ring[(i+1)%ring.length];
        const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz);
        for(let j=0;j<5;j++){
          const f=roll(),offset=j<2?-0.85*roll():roll()*1.12;
          const x=a[0]+dx*f-dz/len*offset,z=a[2]+dz*f+dx/len*offset;
          if(decks.some(d=>onDeck(d,x,z,.92))||Math.abs(x-dock.x)<2.3&&z>dock.z-5)continue;
          if(j<2){
            add("石头{大小="+[0.45,0.71,1.12,1.61][Math.floor(roll()*4)]+"}",point(x,z,-.25));
          }else if(j===2){
            add("灌木{大小=0.98,颜色="+(i%2?"苔草绿":"苹果绿")+"}",point(x,z));
          }else add("花{大小=0.73,颜色="+["奶油","芒果黄","樱粉","雪白"][i%4]+"}",point(x,z));
        }
      }
    }
    const definitions=[],names=[];
    for(const [plant,positions] of drifts)for(let i=0;i<positions.length;i+=55){
      const name="花草组"+(names.length+1);
      names.push(name);
      definitions.push(name+" = "+plant+" 在 (\n    "+positions.slice(i,i+55).join(" +\n    ")+"\n)");
    }
    return definitions.join("\n\n")+"\nmain = "+names.join(" + ");
  }
  const origin=(site,dx=0,dz=0)=>{
    const a=site.angle*Math.PI/180;
    dx*=site.scale??1;dz*=site.scale??1;
    return {x:site.x+Math.cos(a)*dx+Math.sin(a)*dz,z:site.z+Math.cos(a)*dz-Math.sin(a)*dx};
  };
  function onDeck(site,x,z,margin=0){
    const a=site.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    const dx=x-site.x,dz=z-site.z;
    return Math.abs(c*dx-s*dz)<=site.deck[0]/2+margin&&Math.abs(s*dx+c*dz)<=site.deck[2]/2+margin;
  }
  function recipe(i,record){
    return record?.project??{name:T.doors[i].name,version:G.version,seed:617,source:T.cottage(i,record?.roof)};
  }
  function fit(model){
    const {min,size,center}=model.box;
    if(!model.parts.length||model.parts.length>1200||!size.every(Number.isFinite))
      throw Error("房屋需要 1 到 1200 件零件");
    // Preserve the doorstep and all coordinates of an edited cottage if
    // the plan still fits in the original parcel. Centre oversize imports.
    if(min[0]>=-3.45&&model.box.max[0]<=3.45&&min[2]>=-2.7&&model.box.max[2]<=3.42&&
      size[1]<=6.7&&Math.abs(min[1])<1e-6)return G.shift();
    const ratio=Math.min(6.54/size[0],5.3/size[2],6.7/size[1],3);
    return G.multiply(G.scale(ratio,ratio,ratio),G.shift(-center[0],-min[1],-center[2]));
  }
  function assemble(plots=[]){
    const parts=[],actors=[],district=new Map(),coast=compile(T.coast);
    const zones=T.shores.map(name=>coast.values.get(name).pts);
    const onLand=(x,z)=>zones.some(r=>contains(r,x,z));
    function place(site,model,extra=G.shift()){
      const {x,z,angle,scale=1,y=0,key}=site;
      const pose=G.multiply(G.shift(x,y,z),G.multiply(G.rotation(angle),G.multiply(G.scale(scale,scale,scale),extra)));
      const scenery=["coast","streets","grass","grove","lamps","fields","flags"].includes(key);
      const result=G.transform(model.parts,pose);
      const moving=key==="mill"?new Set(model.values.get("完整风轮").parts.map(p=>p.source)):null;
      const animated=[];
      result.forEach(p=>{
        p.root=key;p.id=parts.length;p.scenery=scenery;
        if(moving?.has(p.source)||key==="sail"||key==="boat"){
          p.actor=key;animated.push(p);
        }
        parts.push(p);
      });
      if(animated.length){
        const pivot=moving?model.values.get("风轮中心").p:[0,0,0];
        const basis=G.multiply(G.multiply(G.shift(x,y,z),G.rotation(angle)),G.shift(...pivot.map(n=>n*scale)));
        actors.push({key,basis,local:G.transform(animated,G.geo.inverse(basis))});
      }
      if(key==="hall"){
        // The base of each authored hand supplies its own pivot and rest angle.
        for(const [name,hand] of [["时针","hour"],["分针","minute"]]){
          const source=model.values.get(name).parts[0].source;
          const part=result.find(p=>p.source===source);
          part.actor=hand;
          const m=part.m,basis=G.multiply(G.shift(m[3],m[7],m[11]),G.rotation(angle));
          const local=G.transform([part],G.geo.inverse(basis)),pose=local[0].m;
          actors.push({key:hand,basis,local,rest:Math.atan2(pose[4],pose[0])});
        }
      }
      district.set(key,{...site,parts:result});
    }
    for(const site of T.sites)place(site,compile(site.source));
    const grass={key:"grass",name:"潮间花草",x:0,z:0,angle:0,source:meadow(coast)};
    place(grass,compile(grass.source));
    T.doors.forEach((door,i)=>{
      const record=plots[i]??door,project=recipe(i,record);
      const model=compile(project.source,project.seed);
      place({...door,key:"home"+i,source:project.source},model,record.project?fit(model):G.shift());
      const source=T.yard(record);
      place({...door,key:"yard"+i,source},compile(source));
    });
    return {parts,district,actors,onLand};
  }
  function animate(view,plan){
    const groups=[],clock=[],clean=[],motion=new Map();
    for(const actor of plan.actors){
      const parent=new THREE.Group();
      parent.matrixAutoUpdate=false;parent.matrix.copy(G.matrix(actor.basis));
      view.scene.add(parent);
      const clear=G.draw(parent,actor.local);
      const group=clear.group;
      group.children.forEach(m=>m.castShadow=false);
      actor.local.forEach(p=>motion.set(p.id,{group,local:G.matrix(p.m)}));
      if(actor.rest!==undefined)clock.push({key:actor.key,rest:actor.rest,group});
      else groups.push({key:actor.key,group});
      clean.push(()=>{clear();view.scene.remove(parent);});
    }
    // The dial follows local time even when continuous motion is disabled.
    let timer;
    function syncClock(){
      const now=new Date(),minutes=now.getHours()*60+now.getMinutes();
      for(const {key,rest,group} of clock){
        const period=key==="hour"?720:60;
        group.rotation.z=-Math.PI*2*(minutes%period)/period-rest;
      }
      view.paint();
      timer=setTimeout(syncClock,60000-now.getSeconds()*1000-now.getMilliseconds());
    }
    if(clock.length)syncClock();
    clean.push(()=>clearTimeout(timer));
    // Only calculate animated pick transforms on a tap. The static scenery
    // and each actor keep the same ids when a parcel is redecorated.
    view.events.pickPose=part=>{
      const moving=motion.get(part.id);
      return moving?.group.matrixWorld.clone().multiply(moving.local);
    };
    view.events.animate=time=>{
      for(const {key,group} of groups){
        if(key==="mill")group.rotation.z=-time*.46;
        else{
          const t=time*1.68+(key==="boat"?2.6:0);
          group.position.y=Math.sin(t)*.07;
          group.rotation.x=Math.sin(t*.71)*.053;
          group.rotation.z=Math.cos(t)*.025;
        }
      }
    };
    return ()=>{delete view.events.animate;delete view.events.pickPose;clean.forEach(fn=>fn());};
  }
  Object.assign(T,{assemble,origin,onDeck,recipe,fit,animate});
})();
