(() => {
  "use strict";
  const {Guest}=window;
  const unit=2.2/970;
  const {abs,min,max,sign}=Math;
  const ramp=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
  const bell=(x,c,r)=>1-ramp(0,r,abs(x-c));
  const mix=(a,b,t)=>a+(b-a)*t;

  // Length is allocated between skeletal landmarks. Neither foot height nor
  // skull size changes with stature. Moving the pelvis redistributes length.
  function vertical(y,p) {
    const neck=(p.neck-1)*83*(1-ramp(350,391,y));
    const gain=676*(p.height-1), redistribute=153*(p.legLength-1)*p.height;
    const pelvis=.685*gain+redistribute;
    if(y<=350) return (676+gain+neck+(350-y)*p.headSize)*unit;
    if(y<391) return (1026-y+gain+neck)*unit;
    if(y<=621) return (1026-y+mix(gain,pelvis,(y-391)/230))*unit;
    if(y<=781) return (1026-y+pelvis*mix(1,.485,(y-621)/160))*unit;
    return (1026-y+.485*pelvis*max(0,(949-y)/168))*unit;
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
    const face=ramp(-23,96,z);
    const cheekMix=cheek*bell(u,97,85);
    const scale=unit*p.headSize;
    let X=x,Z=z;
    const Y=vertical(y,p);
    // Butter-soft cheek planes, a shallow eye socket and a round chin.
    Z+=face*(5*cheekMix-3*bell(y,226,40)*bell(u,64,62)+5*bell(y,311,46)*bell(u,0,85));
    X*=1-.094*jaw*face;
    out.set(X*scale,Y,Z*scale);
    return out;
  }
  // Sculpt targets in the original turnaround's coordinates. Each column
  // gives displacements in design units at the low and high slider limits.
  // Interpolate with monotone Hermite tangents, so adjacent sections meet
  // without ridges and do not overshoot at an inflection. Cache at 1-unit
  // intervals, independent of mesh density and of the current pose.
  function profile(rows){
    const first=rows[0][0],last=rows[rows.length-1][0];
    const data=new Float32Array(2*(last-first+1));
    for(let k=1;k<=2;k++){
      const slope=rows.slice(1).map((b,i)=>(b[k]-rows[i][k])/(b[0]-rows[i][0]));
      const tangent=slope.map((b,i)=>{
        const a=slope[i-1];
        return a*b>0 ? 2*a*b/(a+b) : 0;
      });
      tangent.push(0);
      for(let i=0;i<rows.length-1;i++){
        const a=rows[i],b=rows[i+1],h=b[0]-a[0];
        for(let j=0;j<h;j++){
          const t=j/h;
          data[(a[0]+j-first)*2+k-1]=mix(a[k],b[k],t*t*(3-2*t))+
            h*t*(1-t)*((1-t)*tangent[i]-t*tangent[i+1]);
        }
      }
    }
    return (y,t)=>{
      if(y<=first || y>=last || !t)return 0;
      const f=y-first,i=Math.floor(f)*2,v=f-i/2;
      const lo=mix(data[i],data[i+2],v),hi=mix(data[i+1],data[i+3],v);
      // Common first derivative at neutral, even with asymmetric endpoints.
      return .5*t*(hi-lo+t*(hi+lo));
    };
  }
  // Preserve a smooth side silhouette at both extremes. A flatter chest
  // continues down the ribs, whereas a fuller chest tapers earlier.
  const chestDepth=profile([
    [376,0,0],[402,-2,3.8],[422,-7,10.6],[440,-11.5,15.4],[454,-13,16.6],
    [474,-11,13.6],[494,-7,7.1],[516,-3,2],[550,0,0]
  ]);
  const ribWidth=profile([
    [388,0,0],[422,-2,3],[451,-4.4,6.6],[471,-4,5],[497,-1.5,1.8],[528,0,0]
  ]);
  // These widths are measured at the outer hip. Blend into the upper leg
  // independently of thigh circumference and pin the knee and ankle.
  const pelvisWidth=profile([
    [488,0,0],[520,-1.9,3.2],[555,-7,11],[584,-10,16.5],[612,-14,18.4],
    [640,-14.5,19],[667,-12.5,17.5],[702,-8,12.4],[742,-3,5],[781,0,0]
  ]);
  // Map each asymmetric UI range to [-1,1] without a change in speed at 1.
  function control(key){
    const [a,b]=Guest.CHARACTER_RANGES[key],left=1-a,right=b-1;
    const denominator=left*right*(left+right);
    const linear=(left*left+right*right)/denominator,curve=(left-right)/denominator;
    return value=>(value-1)*(linear+curve*(value-1));
  }
  const chestAmount=control("chest"),hipAmount=control("hips"),seatAmount=control("seat");
  // Work from the undistorted vertex for every mask, so slider order never
  // alters the result. Clothing samples the same targets with some ease.
  function sculptTorso(out,x,y,z,params,arm=0,cloth=false){
    if(y<=376 || y>=781 || arm===1)return out;
    const u=abs(x),weight=unit*(1-arm);
    if(params.chest!==1 && y<550){
      const front=ramp(0,72,z);
      const amount=chestAmount(params.chest);
      const rib=ribWidth(y,amount);
      const depth=chestDepth(y,amount);
      // Expand the front arc and side walls while keeping the spine fixed.
      // The fused shoulder surface still has a partial arm weight near
      // its joint. End the deformation before reaching the arm pivot.
      const lateral=cloth ? .85 : 1-ramp(53,73,u);
      const arc=1-.24*ramp(25,75,u);
      out.x+=weight*rib*(x/60)*(.32+.68*ramp(-28,36,z))*lateral;
      out.z+=weight*depth*front*arc*(cloth ? .89 : lateral);
    }
    // The skirt falls from the widest section instead of narrowing
    // around the knees. Ease the sampling rate to zero over the hip.
    const drop=cloth?min(1,max(0,(y-560)/120)):0;
    const station=cloth && y>560 ? 560+120*drop*(1-.5*drop) : y;
    if(params.hips!==1 && y>488){
      const spread=pelvisWidth(station,hipAmount(params.hips));
      // The hip joint moves with the pelvis. Inner-leg displacement fades
      // near the midline so the two legs cannot cross when narrowing.
      const side=cloth ? x/168 : x/108;
      out.x+=weight*side*spread;
      out.z+=weight*spread*.115*(z/83)*(1-ramp(620,715,station));
    }
    if(params.seat!==1 && station>505 && station<725 && z<0){
      const t=seatAmount(params.seat);
      const h=(station-615)/110;
      // A broad crown with zero slope and curvature at both attachments.
      const arc=(1-h*h)**3*(1+h*h);
      const depth=t*(16.5+1.5*t)*arc;
      if(cloth){
        // The skirt bridges the two volumes and hangs past the widest ring.
        out.z-=weight*depth*.82*ramp(0,90,-z);
        out.x+=weight*depth*.19*(x/120)*ramp(0,62,-z);
      }else{
        // Lift both sides in world Y and damp the centre and outer edges.
        const lobe=1-.24*bell(u,0,43)-.4*ramp(54,112,u);
        const rear=ramp(0,68,-z)*lobe;
        out.z-=weight*depth*rear;
        out.y+=weight*7*t*arc*rear;
        out.x+=weight*depth*.32*(x/84)*ramp(0,42,-z);
      }
    }
    return out;
  }

  // The ankle is the pivot. Along the foot the heel, instep and ball have
  // separate width/length responses, and the sole stays on the floor.
  function sculptFoot(out,x,y,z,params){
    if(y<=949 || params.footSize===1)return out;
    const s=sign(x),forward=z+12;
    const fore=ramp(-12,60,forward),ball=bell(forward,62,63);
    const lower=ramp(949,991,y),factor=unit*(params.footSize-1)*lower;
    const axis=88+8*ramp(950,1000,y);
    out.x+=factor*(x-s*axis)*(.42+.32*fore+.18*ball);
    out.z+=factor*forward*(.52+.74*fore);
    out.y+=unit*(params.footSize-1)*(1026-y)*ramp(949,977,y)*(.25+.38*ball);
    return out;
  }

  const clampLength=(span,p)=>span*(1+.62*max(0,p.legLength-p.height));
  function shape(x,y,z,p,out) {
    if(y<=346) return head(x,y,z,p,out);
    const u=abs(x), side=sign(x), fat=p.build-1;
    const shoulder=p.shoulders-1, leg=p.thigh-1;
    const arm=armWeight(u,y);
    // The hand and upper leg occupy the same height range. Use the arm
    // mask before applying the thigh field so a hip edit cannot move fingers.
    const thigh=(1-arm)*ramp(568,686,y);
    const waist=bell(y,508,clampLength(95,p));
    const upper=bell(y,411,96);
    const sideGain=fat*(.50+.29*waist)+shoulder*upper*.76+
      (p.waist-1)*waist*.82;
    const depthGain=fat*(.62+.16*waist)+.68*(p.waist-1)*waist;
    let X=x+side*u*sideGain;
    let Z=z+z*depthGain;
    if(arm>0) {
      // Move arm centres away from a wide trunk before changing their girth.
      const center=73+.49*(y-416)+.10*max(0,y-509);
      const clearance=max(0,16*leg+14*(p.waist-1))*ramp(415,571,y);
      const wrist=ramp(570,616,y);
      const reach=shoulder*50*(1-.56*ramp(425,612,y))+fat*(39+26*ramp(420,610,y))+clearance;
      const mass=(p.handSize-1)*wrist+.61*fat*(1-.53*ramp(537,609,y));
      X=mix(X,x+side*(reach+(u-mix(center,181,wrist))*mass),arm);
      Z=mix(Z,z+(z-19*ramp(487,611,y))*mass,arm);
    }
    if(thigh>0) {
      const ankle=ramp(840,950,y);
      const center=57+11*ramp(641,781,y)+20*ramp(780,948,y)+8*ramp(955,1000,y);
      const gain=leg*(1-.65*ramp(701,876,y))+.59*fat;
      const width=mix(gain,.16*fat,ankle);
      const shift=mix(30*fat+17*leg,13*fat,ankle);
      const outward=shift+(u-center)*width;
      const legX=x+side*outward*ramp(0,29,u);
      const legZ=z+(z-10+23*ramp(700,870,y))*width;
      X=mix(X,legX,thigh);Z=mix(Z,legZ,thigh);
    }
    if(y<384){
      head(x,y,z,p,out);
      const t=ramp(346,384,y);
      X=mix(out.x/unit,X,t);Z=mix(out.z/unit,Z,t);
    }
    const height=vertical(y,p);
    out.set(unit*X,arm?mix(height,armHeight(y,p),arm):height,unit*Z);
    if(y>949)return sculptFoot(out,x,y,z,p);
    return sculptTorso(out,x,y,z,p,arm);
  }

  Guest.fitModel={unit,shape,vertical,skinHeight,ramp,sculptTorso,sculptFoot};
})();
