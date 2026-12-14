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
  // The projected features and the base mesh use exactly this head deformation.
  function head(x,y,z,p,out,hair=false,earring=false) {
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
    sx*=1+contour*(hair ? .45 : .46+.54*face);
    sz*=1+.16*(p.jaw-1)*jaw*face;
    const lift=(p.cheeks-1)*60*cheekMix*face;
    const scale=unit*p.headSize;
    let X=x*sx,Z=z*sz+lift;
    let Y=vertical(y,p);
    // Butter-soft cheek planes, a shallow eye socket and a round chin.
    if(!hair && !earring){
      Z+=face*(5*cheekMix-3*bell(y,226,40)*bell(u,64,62)+5*bell(y,311,46)*bell(u,0,85));
      X*=1-.094*jaw*face;
    }
    if(hair) {
      // Roots follow the cranium. Outside the hairline only the excess
      // above a scalp ellipsoid is styled, preserving a minimum air gap.
      const radius=sqrt((x/151)**2+((y-203)/153)**2+(z/152)**2);
      const volume=(p.hairVolume-1)*ramp(1.01,1.29,radius);
      X*=1+volume*.26; Z*=1+volume*.25;
      Y=unit*(676*p.height+(p.neck-1)*83)+(350-y)*scale*faceRatio(p)
        +scale*((p.chin-1)*40*bell(y,343,76)+max(0,180-y)*volume*.24);
      if(y>240 && !earring) {
        const gap=ramp(240,338,y)*ramp(80,146,u);
        X+=sign(x)*gap*max(0,(p.shoulders-1)*29+(p.build-1)*24);
      }
    }
    out.set(X*scale,Y,Z*scale);
    return out;
  }
  const clampLength=(span,p)=>span*(1+.62*max(0,p.legLength-p.height));
  function shape(x,y,z,p,out,region="skin") {
    if(region==="hair" || region==="earring") return head(x,y,z,p,out,region==="hair",region==="earring");
    if(region==="skin" && y<=346) return head(x,y,z,p,out);
    const u=abs(x), side=sign(x), fat=p.build-1, hip=p.hips-1;
    const shoulder=p.shoulders-1, leg=p.thigh-1;
    const skin=region==="skin";
    const arm=region==="sleeve"?1:skin?armWeight(u,y):0;
    // The hand and upper leg occupy the same height range. Use the arm
    // mask before applying the thigh field so a hip edit cannot move fingers.
    const thigh=region==="leg"||region==="shoe"||skin ? (1-arm)*ramp(568,686,y):0;
    const waist=bell(y,508,clampLength(95,p)), bust=bell(y,447,clampLength(72,p)), pelvis=bell(y,611,123);
    const upper=bell(y,411,96), back=bell(y,613,91);
    // Shape the rib cage, waist and pelvis independently. On garments the
    // displacement saturates outside the skin, keeping darts and ease intact.
    const cloth=!skin && region!=="shell";
    const torsoX=cloth?min(u,64+37*pelvis):u;
    const torsoZ=cloth?min(abs(z),z<0?51+24*pelvis:81):abs(z);
    const sideGain=fat*(.50+.29*waist)+shoulder*upper*.76+
      (p.waist-1)*waist*.82+hip*pelvis+.14*(p.chest-1)*bust;
    const relief=(p.chest-1)*bust*ramp(3,62,z)*(1-.42*ramp(34,88,u));
    const glute=(p.seat-1)*back*ramp(0,58,-z)*(.87+.13*bell(u,47,49));
    const depthGain=fat*(.62+.16*waist)+.68*(p.waist-1)*waist+.2*hip*pelvis;
    const hem=region==="trunk"?ramp(606,804,y):0;
    let X=x+side*(torsoX*sideGain+hem*(36*fat+47*hip)*ramp(0,151,u));
    let Z=z+sign(z)*torsoZ*depthGain+56*relief-60*glute
      +hem*sign(z)*(22*hip+12*(p.seat-1))*ramp(0,130,abs(z));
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
    if(y<384 && skin){
      head(x,y,z,p,out);
      const t=ramp(346,384,y);
      X=mix(out.x/unit,X,t);Z=mix(out.z/unit,Z,t);
    }
    const height=vertical(y,p);
    return out.set(unit*X,arm?mix(height,armHeight(y,p),arm):height,unit*Z);
  }

  // Use the same almond contour when drafting the lashes and fitting the gaze.
  function eyeContour(id,u){
    const s=max(0,Math.sin(Math.PI*u)), a=id==="A", b=id==="B";
    const corner=235-(a?1:b?5:9)*u;
    const top=corner-(a?28:b?26:13)*s**.74;
    return [top,(a?46:b?43:28)*s**.57];
  }
  const woodlandLid=u=>eyeContour("A",u)[0];
  const woodlandBrow=u=>181-9*Math.sin(Math.PI*u)-3*u;
  // Reproject the signed relief of each feature onto the modified face.
  function project(data,i,p,out,closed=false,gaze=p.gaze) {
    const x=data.xyz[i],y=data.xyz[i+1],z=data.xyz[i+2];
    const part=data.regions[i/3], side=sign(x), u=abs(x);
    let X=x,Y=y,d=z-Guest.faceDepth(x,y);
    if(part==="nose"){
      X=x*p.noseSize;
      Y=264+(y-264)*p.noseSize-37*(p.noseLevel-1);
      d*=p.noseSize;
    } else if(part==="mouth"){
      X=x*p.mouthSize;
      Y=295+(y-295)*Math.sqrt(p.mouthSize)-51*(p.mouthLevel-1)
        -(p.smile-1)*11*((x/25)**2-.28);
      // The bottom lip stays above the high curvature of a short chin.
      Y=min(Y,318);
    } else {
      const center=67+(p.eyeGap-1)*60;
      const eyeShape=Math.sqrt(p.headWidth/faceRatio(p));
      const scale=min(p.eyeSize,eyeShape*(120-center)/46,eyeShape*(center-13)/34);
      const height=233-(p.eyeLevel-1)*67;
      const tilt=(p.eyeTilt-1)*28;
      let t=(u-67)/34;
      X=side*(center+(u-67)*scale/eyeShape);
      if(part==="brow") {
        const middle=p.brows==="A"?woodlandBrow((u-35)/62):(p.brows==="B"?171:183)
          -Math.sin(Math.PI*(u-35)/62)*(p.brows==="C"?6:13)-(u-35)/62*(p.brows==="C"?9:2);
        Y=height+(middle+(y-middle)*p.browWidth-233)*(.78+.22*scale)-(p.browHeight-1)*58-tilt*t*.55;
      } else {
        const squint=(p.smile-1)*.15;
        const blink=closed?1:0;
        const settled=5-6*t*t;
        let v=(y-233)*(1-squint);
        if(part==="iris"){
          // Ease gaze to zero at the lash corners instead of clipping the pupil.
          // Preserve normalised height within the almond opening as the
          // pupil travels. The glint and iris use the same lid boundary.
          const next=min(.995,max(-.995,t*p.irisSize+side*.47*(gaze-1)*max(0,1-t*t)));
          const [top,span]=eyeContour(p.features,(t+1)/2);
          const [newTop,newSpan]=eyeContour(p.features,(next+1)/2);
          v=(newTop-233+(y-top)*newSpan/max(.05,span))*(1-squint);
          t=next;
          X=side*(center+t*34*scale/eyeShape);
        }
        if(part==="lid") {
          const f=min(1,max(0,(u-33)/68));
          const [top]=eyeContour(p.features,f);
          v+=(y-top)*(p.lashWidth-1);
          v=mix(v,settled+(y-top)*.63*p.lashWidth,blink);
        } else v=mix(v,settled,blink);
        Y=height+v*p.eyeOpen*scale*eyeShape-tilt*t;
        if(closed && part!=="lid") d=-2;
      }
    }
    const front=Guest.faceDepth(X,Y);
    head(X,Y,front,p,out);
    out.z+=unit*d*p.headSize;
    return out;
  }
  Guest.fitModel={unit,shape,vertical,skinHeight,project,eyeContour,woodlandLid,woodlandBrow,ramp};
})();
