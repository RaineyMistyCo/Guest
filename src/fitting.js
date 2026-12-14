(() => {
  "use strict";
  const {Guest}=window;
  const unit=2.2/970;
  const {abs,min,max,sign,sqrt}=Math;
  const ramp=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
  const bell=(x,c,r)=>1-ramp(0,r,abs(x-c));
  const mix=(a,b,t)=>a+(b-a)*t;
  const faceRatio=p=>p.faceShape==="oval"?1.10:p.faceShape==="wide"?.93:p.faceShape==="softSquare"?.978:1;

  // Length is allocated between skeletal landmarks. Neither foot height nor
  // skull size changes with stature. Moving the pelvis redistributes length.
  function vertical(y,p) {
    const neck=(p.neck-1)*83*(1-ramp(350,391,y));
    const gain=676*(p.height-1), redistribute=153*(p.legLength-1)*p.height;
    const pelvis=.685*gain+redistribute;
    if(y<=350) return (676+gain+neck+(350-y)*p.headSize*faceRatio(p)+
      (p.chin-1)*60*bell(y,343,76)*p.headSize)*unit;
    if(y<391) return (1026-y+gain+neck+(p.chin-1)*60*bell(350,343,76)*p.headSize*(1-ramp(350,391,y)))*unit;
    if(y<=621) return (1026-y+mix(gain,pelvis,(y-391)/230))*unit;
    if(y<=781) return (1026-y+pelvis*mix(1,.485,(y-621)/160))*unit;
    return ((1026-y)*(1+(p.footSize-1)*ramp(864,949,y))+.485*pelvis*max(0,(949-y)/168))*unit;
  }

  // Hand length is independent of the leg-to-torso ratio. The forearm
  // takes only part of the stature change and the ring at the wrist is fixed.
  function armHeight(y,p){
    const shoulder=vertical(416,p);
    const reach=(min(y,590)-416)*(1+.68*(p.height-1));
    return shoulder-unit*(reach+max(0,y-590)*p.handSize);
  }
  const armWeight=(u,y)=>y>=670?0:ramp(380,421,y)*
    ramp(-14,13,u-59-max(0,min(625,y)-462)*.42);
  function skinHeight(x,y,p) {
    const w=armWeight(abs(x),y);
    const h=vertical(y,p);
    return w?mix(h,armHeight(y,p),w):h;
  }
  // Head shape blends into the neck below the chin.
  function head(x,y,z,p,out) {
    const u=abs(x), jaw=ramp(206,328,y), cheek=bell(y,266,77);
    const oval=p.faceShape==="oval", wide=p.faceShape==="wide", square=p.faceShape==="softSquare";
    const width=oval ? .94-.095*jaw : wide ? 1.095+.035*cheek : square ? 1+.115*jaw : 1;
    const corner=square ? .10*cheek : 0;
    const face=ramp(-23,96,z);
    const jawMix=jaw*ramp(0,70,u);
    const cheekMix=cheek*bell(u,97,85);
    let sx=p.headWidth*width*(1+corner*min(1,(z/130)**2));
    let sz=p.headDepth*(1+corner*min(1,(x/135)**2));
    const contour=(p.jaw-1)*.64*jawMix+(p.cheeks-1)*.45*cheekMix;
    sx*=1+contour*(.46+.54*face);
    sz*=1+.16*(p.jaw-1)*jaw*face;
    const lift=(p.cheeks-1)*60*cheekMix*face;
    const scale=unit*p.headSize;
    let X=x*sx,Z=z*sz+lift;
    let Y=vertical(y,p);
    // Butter-soft cheek planes, a shallow eye socket and a round chin.
    Z+=face*(5*cheekMix-3*bell(y,226,40)*bell(u,64,62)+5*bell(y,311,46)*bell(u,0,85));
    X*=1-.094*jaw*face;
    out.set(X*scale,Y,Z*scale);
    return out;
  }
  const clampLength=(span,p)=>span*(1+.62*max(0,p.legLength-p.height));
  function shape(x,y,z,p,out) {
    if(y<=346) return head(x,y,z,p,out);
    const u=abs(x), side=sign(x), fat=p.build-1, hip=p.hips-1;
    const shoulder=p.shoulders-1, leg=p.thigh-1;
    const arm=armWeight(u,y);
    // The hand and upper leg occupy the same height range. Use the arm
    // mask before applying the thigh field so a hip edit cannot move fingers.
    const thigh=(1-arm)*ramp(568,686,y);
    const waist=bell(y,508,clampLength(95,p)), bust=bell(y,447,clampLength(72,p)), pelvis=bell(y,611,123);
    const upper=bell(y,411,96), back=bell(y,613,91);
    const sideGain=fat*(.50+.29*waist)+shoulder*upper*.76+
      (p.waist-1)*waist*.82+hip*pelvis+.14*(p.chest-1)*bust;
    const relief=(p.chest-1)*bust*ramp(3,62,z)*(1-.42*ramp(34,88,u));
    const glute=(p.seat-1)*back*ramp(0,58,-z)*(.87+.13*bell(u,47,49));
    const depthGain=fat*(.62+.16*waist)+.68*(p.waist-1)*waist+.2*hip*pelvis;
    let X=x+side*u*sideGain;
    let Z=z+z*depthGain+56*relief-60*glute;
    if(arm>0) {
      // Move arm centres away from a wide trunk before changing their girth.
      const center=73+.49*(y-416)+.10*max(0,y-509);
      const clearance=max(0,29*hip+16*leg+14*(p.waist-1))*ramp(415,571,y);
      const wrist=ramp(570,616,y);
      const reach=shoulder*50*(1-.56*ramp(425,612,y))+fat*(39+26*ramp(420,610,y))+clearance;
      const mass=(p.handSize-1)*wrist+.61*fat*(1-.53*ramp(537,609,y));
      X=mix(X,x+side*(reach+(u-mix(center,181,wrist))*mass),arm);
      Z=mix(Z,z+(z-19*ramp(487,611,y))*mass,arm);
    }
    if(thigh>0) {
      const foot=ramp(840,950,y);
      const center=57+11*ramp(641,781,y)+20*ramp(780,948,y)+8*ramp(955,1000,y);
      const gain=leg*(1-.65*ramp(701,876,y))+.59*fat;
      const width=mix(gain,.16*fat+p.footSize-1,foot);
      const shift=mix(30*fat+33*hip+17*leg,13*fat+9*hip,foot);
      const outward=shift+(u-center)*width;
      const legX=x+side*outward*ramp(0,29,u);
      const legZ=z+(z-10+23*ramp(700,870,y))*width-16*(p.seat-1)*back*ramp(0,51,-z);
      X=mix(X,legX,thigh);Z=mix(Z,legZ,thigh);
    }
    if(y<384){
      head(x,y,z,p,out);
      const t=ramp(346,384,y);
      X=mix(out.x/unit,X,t);Z=mix(out.z/unit,Z,t);
    }
    const height=vertical(y,p);
    return out.set(unit*X,arm?mix(height,armHeight(y,p),arm):height,unit*Z);
  }

  Guest.fitModel={unit,shape,vertical,skinHeight,ramp};
})();
