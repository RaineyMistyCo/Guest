/* The courier travels on the two authored coast polygons, decks and pier.
   Flood the walkable grid from the current step so a new tap can interrupt a trip. */
(() => {
  "use strict";
  const G=GuestLang,T=G.town;
  function paths(plan){
    const grid=3,width=153,height=105,count=width*height;
    const surface=new Float32Array(count).fill(-1);
    const X=k=>k%width/grid-25,Z=k=>Math.floor(k/width)/grid-15;
    const corners=T.doors.map(d=>({...d,c:Math.cos(d.angle*Math.PI/180),s:Math.sin(d.angle*Math.PI/180)}));
    const blocks=[[-16.36,-7.8,2.35],[19.56,5.14,2.04],[-1.8,1.1,2],
      [-5.7,5.81,1.42],[-5.24,9.04,1.42],[14.18,-1.9,1.42]];
    for(const p of plan.district.get("grove").parts)blocks.push([p.m[3],p.m[11],.5]);
    function floor(x,z){
      if(x>=1.8&&x<=8.3&&Math.abs(z-1)<.53)return .11;
      if(x>=3&&x<=8.5&&Math.abs(z+4.35)<.58)return .055;
      if(z>10.8&&z<18&&Math.abs(x+1.51)<(z<16.34?1:2.19))return .075;
      if(!plan.onLand(x,z))return -1;
      if(x>-12.2&&x<-4.74&&z>-1&&z<1.92)return -1;
      for(const d of corners){
        const dx=x-d.x,dz=z-d.z;
        const u=Math.abs(d.c*dx-d.s*dz),v=d.s*dx+d.c*dz;
        if(u<3.16&&v> -2.5&&(v<2.52||v<3.6&&u>.86))return -1;
      }
      for(const [a,b,r] of blocks)if((x-a)**2+(z-b)**2<r*r)return -1;
      return Math.hypot(x+1.84,z-7.9)<2.1 ? .15 : .028;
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

  function messenger(view,plan){
    const {route,floor}=paths(plan);
    const clear=G.draw(view.scene,G.compile(T.courier,617).parts);
    const actor=clear.group;
    actor.children.forEach(m=>m.castShadow=false);
    actor.position.set(-4,.03,2.33);
    let frame;
    const quiet=matchMedia("(prefers-reduced-motion: reduce)");
    function walk(to){
      cancelAnimationFrame(frame);
      const path=route(actor.position,to);
      if(!path.length)return;
      let last=performance.now(),i=0,travel=0;
      function advance(now){
        let step=quiet.matches?Infinity:Math.min(.45,(now-last)/1000)*6.2;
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
  Object.assign(T,{paths,messenger});
})();
