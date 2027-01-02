/* The courier travels on the authored coast polygons, decks and pier.
   Flood the walkable grid from the current step so a new tap can interrupt a trip. */
(() => {
  "use strict";
  const G=GuestLang,T=G.town;
  function paths(plan){
    const {district}=plan;
    const {min,max}=G.bounds(district.get("coast").parts);
    const left=Math.floor(min[0])-1,top=Math.floor(min[2])-1;
    const grid=3,width=(Math.ceil(max[0])-left+2)*grid,height=(Math.ceil(max[2])-top+2)*grid;
    const count=width*height;
    const surface=new Float32Array(count).fill(-1);
    const X=k=>k%width/grid+left,Z=k=>Math.floor(k/width)/grid+top;
    const decks=[...district.values()].filter(d=>d.deck).map(d=>({
      ...d,surface:G.bounds([d.parts[0]]).max[1]
    }));
    const dock=district.get("dock"),gazebo=district.get("gazebo");
    const corners=[];
    // Convert a sample to the author's local space, including the parcel
    // scale used for both standard cottages and imported plans.
    function block(site,halfWidth,back,front,gate=0){
      const angle=site.angle*Math.PI/180;
      const c=Math.cos(angle)/site.scale,s=Math.sin(angle)/site.scale;
      corners.push({site,c,s,halfWidth,back,front,gate});
    }
    for(const d of T.doors)block(d,3.16,-2.55,3.68,2.52);
    block(district.get("market"),4.11,-1.24,1.76);
    block(district.get("hall"),9.14,-3.82,3.86);
    block(district.get("hall"),2.95,3.86,6.88);
    block(district.get("glasshouse"),6.08,-3.42,4.55);
    block(district.get("lodge"),5.45,-4.21,5.62);
    const blocks=[];
    for(const [key,radius] of [["mill",1.52],["light",2.08],["fountain",2],["stars",5.55]]){
      const d=district.get(key);
      blocks.push([d.x,d.z,d.scale*radius]);
    }
    for(const p of district.get("grove").parts)blocks.push([p.m[3],p.m[11],.52]);
    for(const p of district.get("picnic").parts)
      if(p.name==="柱"&&p.dims[0]>1.8)blocks.push([p.m[3],p.m[11],1.53]);
    function floor(x,z){
      for(const d of decks)if(T.onDeck(d,x,z,-.2))return d.surface;
      const across=Math.abs(x-dock.x)/dock.scale,along=(z-dock.z)/dock.scale;
      if(along> -2.8&&along<4.25&&across<(along<2.76?1.1:2.21))return dock.y;
      if(!plan.onLand(x,z))return -1;
      for(const {site,c,s,halfWidth,back,front,gate} of corners){
        const dx=x-site.x,dz=z-site.z;
        const u=Math.abs(c*dx-s*dz),v=s*dx+c*dz;
        if(u<halfWidth&&v>back&&v<front&&(!gate||v<gate||u>.86))return -1;
      }
      for(const [a,b,r] of blocks)if((x-a)**2+(z-b)**2<r*r)return -1;
      return Math.hypot(x-gazebo.x,z-gazebo.z)<2.78*gazebo.scale ? gazebo.y : .028;
    }
    for(let k=0;k<count;k++)surface[k]=floor(X(k),Z(k));
    const steps=[1,-1,width,-width,width+1,width-1,1-width,-width-1];
    const queue=new Int32Array(count),prev=new Int32Array(count);
    function route(start,end){
      let root,best=Infinity;
      for(let k=0;k<count;k++){
        if(surface[k]<0)continue;
        const score=(X(k)-start.x)**2+(Z(k)-start.z)**2;
        if(score<best){root=k;best=score;}
      }
      if(root==null)return [];
      let nearest=root,dist=Infinity,n=1;
      prev.fill(-1);prev[root]=root;queue[0]=root;
      for(let i=0;i<n;i++){
        const k=queue[i],score=(X(k)-end.x)**2+(Z(k)-end.z)**2;
        if(score<dist){nearest=k;dist=score;}
        if(dist<.01)break;
        for(const delta of steps){
          const next=k+delta;
          if(prev[next]!==-1||surface[next]<0)continue;
          if(Math.abs(delta)>1&&Math.abs(delta)!==width){
            const side=Math.sign(delta)*width;
            if(surface[k+side]<0||surface[next-side]<0)continue;
          }
          prev[next]=k;queue[n++]=next;
        }
      }
      const result=[];
      for(let k=nearest;;k=prev[k]){
        result.push({x:X(k),y:surface[k],z:Z(k)});
        if(k===root)break;
      }
      return result.reverse();
    }
    return {route,floor};
  }

  function entrance(plan,site){
    if(site.deck)return {x:site.x,z:site.z};
    if(["sail","boat","dock"].includes(site.key))return T.origin(plan.district.get("dock"),0,3.5);
    const distances={hall:7.37,stars:6.12,lodge:6.37,glasshouse:4.91,market:2.35,
      light:2.42,mill:1.91,fountain:2.44,gazebo:0};
    if(Object.hasOwn(distances,site.key))return T.origin(site,0,distances[site.key]);
  }
  const start={x:-6.1,z:2.9};
  function messenger(view,plan){
    const {route,floor}=paths(plan);
    const clear=G.draw(view.scene,G.compile(T.courier,617).parts);
    const actor=clear.group;
    actor.children.forEach(m=>m.castShadow=false);
    actor.position.set(start.x,.03,start.z);
    let frame;
    const quiet=matchMedia("(prefers-reduced-motion: reduce)");
    function walk(to){
      cancelAnimationFrame(frame);
      const path=route(actor.position,to);
      if(!path.length)return;
      let last=performance.now(),i=0,travel=0;
      function advance(now){
        let step=quiet.matches?Infinity:Math.min(.45,(now-last)/1000)*8.8;
        last=now;
        while(i<path.length){
          const p=path[i],dx=p.x-actor.position.x,dz=p.z-actor.position.z;
          const length=Math.hypot(dx,dz);
          if(length>step){
            actor.position.x+=dx*step/length;
            actor.position.z+=dz*step/length;
            actor.rotation.y=Math.atan2(dx,dz);
            travel+=step;
            actor.position.y=p.y+Math.abs(Math.sin(travel*6))*.095;
            actor.rotation.z=Math.sin(travel*6)*.088;
            frame=requestAnimationFrame(advance);
            break;
          }
          step-=length;travel+=length;
          actor.position.set(p.x,p.y,p.z);i++;
        }
        if(i===path.length){actor.rotation.z=0;actor.rotation.y=.18;}
        view.paint();
      }
      advance(last);
    }
    return {walk,floor};
  }
  Object.assign(T,{paths,messenger,entrance,start});
})();
