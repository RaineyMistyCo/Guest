(() => {
  "use strict";
  const {Guest,THREE}=window;
  const data=Guest.mechanicData={};
  const {ramp,unit,vertical,shape,sculptTorso}=Guest.fitModel;
  const {abs,sign}=Math;

  // The bind mesh is shared by both views. Split UVs retain their own
  // coordinates, but coincident vertices share normals across atlas seams.
  function pattern(part,low){
    const [count,encoded]=data.mesh[part],bin=atob(encoded);
    const bytes=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
    const words=new Int16Array(bytes.buffer),unsigned=new Uint16Array(bytes.buffer);
    const xyz=new Float32Array(count*3),uv=new Float32Array(count*2),regions=[];
    const zones=["wig","shoe","torso","trousers","sleeve"];
    const first=new Map(),seams=[];
    for(let i=0;i<count;i++){
      const j=i*6;
      for(let k=0;k<3;k++)xyz[3*i+k]=words[j+k]/16;
      regions.push(zones[words[j+3]]);
      uv[2*i]=unsigned[j+4]/65535;
      uv[2*i+1]=unsigned[j+5]/65535;
      const key=(unsigned[j]*65536+unsigned[j+1])*65536+unsigned[j+2];
      if(first.has(key))seams.push(first.get(key),3*i);
      else first.set(key,3*i);
    }
    const finish=part==="hair"?"hair":"matte";
    return {key:part+".meshy",part,finish,xyz,uv,regions,flow:[],seams,
      ids:Array.from(unsigned.subarray(count*6)),maps:data[low?"world":"studio"][part]};
  }
  // Attach only when a slot is selected. Image decoding is asynchronous
  // even for embedded files, so invalidate the still preview as each map arrives.
  Guest.dressMechanic=(material,maps,part)=>{
    material.color.set({hair:"#913e2e",outfit:"#685243",shoes:"#713c25"}[part]);
    if(typeof Image==="undefined")return;
    const textures=[];
    let disposed=false;
    material.addEventListener("dispose",()=>{
      disposed=true;
      for(const t of textures)t.dispose();
    });
    maps.forEach((src,i)=>{
      const image=new Image();
      image.onload=()=>{
        if(disposed)return;
        const t=new THREE.CanvasTexture(image);
        textures.push(t);
        t.flipY=false;
        if(i===0){
          t.colorSpace=THREE.SRGBColorSpace;
          material.map=t;
          material.color.set(0xffffff);
        }else if(i===1){
          material.normalMap=t;
          material.normalScale.set(.67,.67);
        }else{
          material.roughnessMap=material.metalnessMap=t;
          material.roughness=.99;
          material.metalness=.55;
        }
        material.needsUpdate=true;
        window.dispatchEvent(new Event("guest:texture-ready"));
      };
      image.src="data:image/webp;base64,"+src;
    });
  };

  Guest.drawMechanic=kit=>{
    const {set,low,addPattern,bead,sweep,lathe}=kit;
    for(const slot of ["hair","outfit","shoes"])addPattern(pattern(slot,low));
    for(const s of [-1,1]){
      // Follow the shared cheek surface and the animated gaze.
      set("features","face");
      bead("#ffae94",s*83,266,-.7,22,19,1.9,"blush",32);
      for(const [x,y,r] of [[12,232,1.9],[22,243,2.1],[32,238,2.7],[38,251,2.4]]){
        bead("#ec9268",s*x,y+s*(x%5),.7,r,r,1.05);
      }
      sweep("#5a3022",[[s*38,184,1,.75],[s*42,186,1,1.9],[s*60,174,1,2.35],
        [s*73,171,1,1.85],[s*81,174,1,.38]]);
      set("features","eye");
      sweep("#422317",[[s*68,216,1.8,3],[s*78,213,1.6,3.3],[s*86,206,1.1,.55]]);
      bead("#432319",s*61,227,1,13,30,4.8,"eye",32);
      bead("#fff6ec",s*61+4,214,5.3,2.55,5.35,1.55,"light");
      // Leather mitts with a rolled strap and a brass snap.
      set("outfit","glove",(x,y,z)=>[s*(171+x+.27*(y-600)),y-.27*x,z+18+.14*(y-600)]);
      lathe("#6a3626",[[580,25,26,0],[601,33,34,0],[623,37,36,0],
        [646,34,34,0],[660,26,27,0],[667,14,16,0],[669,.5,.5,0]]);
      bead("#703927",-24,631,23,16,25,19,"matte",28);
      lathe("#804330",[[572,30,32,0],[573,36,37,0],[578,38,39,0],[599,38,39,0],
        [604,36,37,0],[605,30,32,0]],null,"satin",40);
      for(const y of [575,602]){
        lathe("#532c22",[[y-3,36,37,0],[y,39,40,0],[y+3,36,37,0]],null,"matte",40);
      }
      bead("#eaa549",3,588,39,9,9,5,"gold",24);
    }
    set("features","face");
    bead("#ffffff",0,250,-3,5.7,5.3,6.9,"nose");
    sweep("#914329",[[-17,274,.9,.7],[-11,278,1,1.35],[0,279,1,1.6],[12,276,1,1.55],[20,268,1,.85]]);
  };

  // Keep the pocket and belt attached to the pelvis. Lower down, sample
  // the leg directly so widening shoulders cannot move a cargo pocket.
  Guest.fitTrousers=(x,y,z,p,v)=>{
    const t=ramp(588,692,y)*Math.max(ramp(0,32,abs(x)),ramp(642,707,y)),s=sign(x),fat=p.build-1;
    const waist=(p.waist-1)*(1-ramp(522,635,y));
    v.set(unit*x*(1+.56*fat+.63*waist),vertical(y,p),unit*z*(1+.57*fat+.42*waist));
    sculptTorso(v,x,y,z,p,0,true);
    if(!t)return v;
    const {x:px,y:py,z:pz}=v;
    // Above the knee, shape()'s arm mask would mistake the outer pocket
    // for a hand. Use the leg centre for the anchor and scale its section.
    const center=57+11*ramp(641,781,y)+20*ramp(780,948,y);
    shape(s*center,y,0,p,v);
    const width=1+(.59*fat+(p.thigh-1)*(1-.65*ramp(701,876,y)))*(1-ramp(837,950,y));
    v.x+=(x-s*center)*unit*width;
    v.z+=z*unit*width;
    return v.set(px+(v.x-px)*t,py+(v.y-py)*t,pz+(v.z-pz)*t);
  };
})();
