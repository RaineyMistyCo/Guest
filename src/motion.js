(() => {
  "use strict";
  const {Guest}=window;
  const {ramp}=Guest.fitModel;
  const {sin,cos,abs}=Math;
  const ease=(dt,hz)=>1-Math.exp(-dt*hz);

  // A performance belongs to the skeleton, never to a particular outfit.
  // Only locomotion is driven by distance. Breathing, gaze and the delayed
  // response of loose ends continue independently when a step ends.
  Guest.createCharacterMotion=()=>{
    const state={active:false,glance:0,blink:0,breath:0,lean:0,look:0,nod:0,tilt:0,
      wave:0,hand:0,wind:0,trail:0,skirt:0};
    let time=0,gesture=0,lastMode="",velocity=0,previousYaw=0;
    function sample(dt,mode,gait,phase,running,yaw,p) {
      if(mode!==lastMode) {
        gesture=0;lastMode=mode;previousYaw=yaw;
      }
      if(mode==="still" || mode==="portrait") {
        for(const k of Object.keys(state)) state[k]=0;
        state.active=mode==="portrait";
        if(state.active) Object.assign(state,{portrait:1,look:-.248,nod:0,tilt:0,lean:0,wind:-.32*p.hairFlow,skirt:-.57});
        velocity=0;
        previousYaw=yaw;
        return;
      }
      dt=Math.min(.06,Math.max(0,dt));
      time+=dt;gesture+=dt;
      const t=time, s=state, rest=1-gait;
      const fade=ease(dt,8);
      const alive=ramp(0,.48,t);
      const breath=sin(t*1.84)+.19*sin(t*3.68-.8);
      const turn=mode==="look"?Math.sin(gesture*1.22)*.46:.075*sin(t*.92)+.04*sin(t*1.79);
      const wavePhase=gesture%4.9;
      const salute=mode==="wave"?ramp(0,.78,wavePhase)*(1-ramp(2.72,3.58,wavePhase)):0;
      s.portrait=0;
      s.active=true;
      const gaze=mode==="look" ? sin(gesture*1.22+.31) :
        .48*Math.tanh(5*sin(t*1.13))+.22*sin(t*2.14)-.22*s.wave;
      s.glance+=(gaze*(1-.65*gait)-s.glance)*ease(dt,16);
      s.breath=breath*alive*(1-.62*gait);
      s.wave+=(salute-s.wave)*fade;
      s.hand=sin(gesture*9.2)*s.wave;
      s.lean+=((.043*sin(t*.81)+.016*sin(t*1.76)-.045*s.wave)*rest-s.lean)*fade;
      s.look+=(turn*(1-.72*gait)-.085*s.wave-s.look)*fade;
      s.nod+=((.024*sin(t*1.31)-.029*cos(t*.81)+.033*s.wave)*alive-s.nod)*fade;
      s.tilt+=((.036*sin(t*1.2)-.085*s.wave)*rest-s.tilt)*fade;
      const tick=(t+.7)%8.1;
      const blink=at=>1-ramp(.022,.146,abs(tick-at));
      s.blink=Math.max(blink(2.55),blink(6.36),blink(6.73)*.84);
      const delta=yaw-previousYaw;
      previousYaw=yaw;
      const rotation=Math.max(-1,Math.min(1,Math.atan2(sin(delta),cos(delta))*4));
      const target=(.25*sin(t*1.6)+.13*sin(t*2.37)+.83*gait*sin(phase)+.8*s.look-rotation*2)*p.hairFlow;
      velocity+=((target-s.wind)*82-velocity*11)*dt;
      s.wind+=velocity*dt;
      s.trail+=((gait*(.42+running*.66)+.1*breath)*p.hairFlow-s.trail)*ease(dt,6);
      s.skirt+=((sin(phase)*gait*.72+.25*sin(t*1.12)*rest)-s.skirt)*ease(dt,7);
      s.wind=Math.max(-1.6,Math.min(1.6,s.wind));
      if(!p.hairFlow) s.wind=s.trail=velocity=0;
    }
    function apply(named,joints,gait) {
      const s=state;
      named.Spine.rotation.z+=s.lean;
      named.Spine.rotation.y+=.21*s.look;
      named.Chest.rotation.x=-s.breath*.025;
      named.Chest.rotation.z=-.34*s.lean;
      named.Chest.rotation.y+=.12*s.look-.08*s.wave;
      named.Neck.rotation.x+=.017*s.breath;
      named.Head.rotation.x+=s.nod;
      named.Head.rotation.y+=s.look;
      named.Head.rotation.z+=s.tilt-.32*s.lean;
      for(const i of [5,11]){
        const side=i===5?1:-1, lift=i===5?s.wave:0;
        joints[i].rotation.z+=side*(.026*s.breath+.035*Number(s.active)*(1-gait))+.88*lift;
        joints[i].rotation.x-=.58*lift+.04*s.breath;
        joints[i+1].rotation.z=lift*1.15+.14*(i===5?s.hand:0);
        joints[i+1].rotation.x-=.26*lift;
        joints[i+2].rotation.z=i===5?s.hand*.48:0;
        if(s.portrait){
          joints[i].rotation.x+=side*.092;
          joints[i].rotation.z+=side*(i===5?-.082:.112);
          joints[i+1].rotation.z+=side*.022;
          joints[i+3].rotation.z+=i===5?-.04:-.133;
          joints[i+3].rotation.x+=side*.048;
          joints[i+5].rotation.y+=i===5?.41:-.77;
          joints[i+5].rotation.z+=i===5?.04:.133;
        }
      }
    }
    return {state,sample,apply};
  };
})();
