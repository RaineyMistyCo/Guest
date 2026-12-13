(() => {
  "use strict";
  const { Guest }=window;
  const { MOTION, WORLD }=Guest;
  function createMotion() {
    return {x:0,z:1.4,vx:0,vz:0,yaw:0,speed:0};
  }
  function stepMotion(s,input,world,dt) {
    if(dt<=0)return;
    const length=Math.hypot(input.x,input.z);
    if(!length && !s.vx && !s.vz){s.speed=0;return s;}
    const v=(input.run?MOTION.runSpeed:MOTION.walkSpeed)/Math.max(1,length);
    const tx=input.x*v,tz=input.z*v;
    const rate=length>0.001?MOTION.acceleration:MOTION.deceleration;
    const startX=s.x,startZ=s.z;
    const count=Math.ceil(dt*90),step=dt/count,blend=1-Math.exp(-rate*step);
    for(let k=0;k<count;k++){
      const oldX=s.x,oldZ=s.z;
      // Integrate the damped velocity exactly, including the first slow frame.
      s.x+=tx*step+(s.vx-tx)*blend/rate;
      s.z+=tz*step+(s.vz-tz)*blend/rate;
      s.vx+=(tx-s.vx)*blend;
      s.vz+=(tz-s.vz)*blend;
      for(let pass=0;pass<2;pass++){
        for(const o of world.obstacles) {
          const dx=s.x-o.x,dz=s.z-o.z,limit=o.radius+WORLD.playerRadius;
          if(abs(dx)>=limit||abs(dz)>=limit)continue;
          const d=Math.sqrt(dx*dx+dz*dz);
          if(d>=limit)continue;
          const nx=d>1e-6?dx/d:1,nz=d>1e-6?dz/d:0;
          s.x=o.x+nx*limit;s.z=o.z+nz*limit;
          const inward=Math.min(0,s.vx*nx+s.vz*nz);
          s.vx-=inward*nx;s.vz-=inward*nz;
        }
        world.constrain(s,oldX,oldZ);
      }
    }
    const travel=Math.hypot(s.x-startX,s.z-startZ);
    s.speed=Math.min(travel/dt,MOTION.runSpeed);
    if(length>0.05){
      const delta=Math.atan2(input.x,input.z)-s.yaw;
      s.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-MOTION.turnRate*dt));
    }
    if(!length && Math.hypot(s.vx,s.vz)<0.003) {
      s.vx=s.vz=s.speed=0;
    }
    return s;
  }
  const {abs}=Math;
  Object.assign(Guest,{createMotion,stepMotion});
})();
