(() => {
  "use strict";
  const {Guest, THREE} = window;
  const {sin,cos,PI} = Math, tau=2*PI;
  const smooth=(a,b,t)=>THREE.MathUtils.smoothstep(t,a,b);
  const lerp=(a,b,t)=>a+(b-a)*t;
  // Cross sections are authored on the same turnaround as the clay surface.
  function curve(rows,t) {
    const n=rows.length-1, j=Math.min(n-1,Math.floor(t*n)), v=t*n-j;
    const a=rows[Math.max(0,j-1)],b=rows[j],c=rows[j+1],d=rows[Math.min(n,j+2)];
    return b.map((x,k)=>x+(c[k]-x)*v*v*(3-2*v)+v*(1-v)*((1-v)*(c[k]-a[k])-v*(d[k]-x))/2);
  }
  // Bind a fitted panel to the closest polar point on the matching body
  // section. Store seam allowance in original units, independent of physique.
  // Long skirt hems, collar edges and free ends retain their authored drape.
  function bindCloth(data){
    const xyz=data.xyz, anchors=new Float32Array(xyz.length);
    for(let i=0;i<xyz.length;i+=3) {
      const part=data.regions[i/3],x=xyz[i],y=xyz[i+1],z=xyz[i+2];
      if(part==="button")continue;
      const sleeve=part==="sleeve", leg=part==="leg";
      const w=sleeve?smooth(402,442,y):leg?smooth(630,716,y):
        smooth(398,433,y)*(1-smooth(548,619,y));
      if(!w) continue;
      const section=Guest.sectionAt(part,y);
      if(!section) continue;
      const {cx,cz,rx,rz}=section, center=Math.sign(x)*cx;
      const dx=x-center,dz=z-cz;
      const distance=Math.hypot(dx/rx,dz/rz);
      if(distance<1.002 || distance>1.94)continue;
      anchors[i]=center+dx/distance;
      anchors[i+1]=w*(1-smooth(1.42,1.94,distance));
      anchors[i+2]=cz+dz/distance;
    }
    data.anchors=anchors;
  }
  const designs={}, cache=new Map();
  class Pattern {
    constructor(world) {
      // Keep round silhouettes but spend fewer samples on small fittings.
      this.world=world;
      this.scale=world ? .44 : 1;
      this.xyz=[]; this.rgb=[]; this.ids=[]; this.regions=[];
      this.region="trunk";
      this.easing=[];
    }
    grid(color,cols,rows,surface,wrap=false) {
      cols=Math.max(wrap?8:3,Math.round(cols*this.scale));
      rows=Math.max(2,Math.round(rows*this.scale));
      const stride=wrap?cols:cols+1, start=this.xyz.length/3;
      const gradient=typeof color==="function";
      const solid=gradient?null:new THREE.Color(color);
      for(let j=0;j<=rows;j++) for(let i=0;i<stride;i++) {
        const [x,y,z,l=1,ease]=surface(i/cols,j/rows);
        if(ease!==undefined)this.easing[this.xyz.length/3]=ease;
        this.xyz.push(x,y,z);
        const c=gradient?color(i/cols,j/rows):solid;
        this.rgb.push(c.r*l,c.g*l,c.b*l);
        this.regions.push(this.region);
        if(j===rows || i===cols) continue;
        const a=start+j*stride+i,b=start+j*stride+(i+1)%stride;
        this.ids.push(a,b,a+stride,b,b+stride,a+stride);
      }
    }
    loft(color,rows,adjust,cols=44,steps=4) {
      this.grid(color,cols,(rows.length-1)*steps,(u,v)=>{
        const [y,cx,r,back,front,l=1]=curve(rows,v), a=tau*u;
        const x=cx+r*sin(a),z=lerp(back,front,.5+.5*cos(a));
        return adjust ? adjust(x,y,z,a,v,l) : [x,y,z,l];
      },true);
    }
    oval(color,x,y,z,rx,ry,rz,tilt=0) {
      if(this.region==="button"){
        this.fasteners??=[];
        this.fasteners.push({start:this.xyz.length,x,y,z});
      }
      const small=Math.max(rx,ry,rz)<=24;
      this.grid(color,small?16:24,small?9:14,(u,v)=>{
        const a=tau*u, b=PI*v, dx=rx*sin(a)*sin(b), dy=-ry*cos(b);
        return [x+dx*cos(tilt)-dy*sin(tilt),y+dx*sin(tilt)+dy*cos(tilt),z+rz*cos(a)*sin(b),.95+.05*cos(b)];
      },true);
    }
    // A tapered elliptical section swept along a 3D spline.
    lock(color,path,cols=24,steps=6) {
      this.grid(color,cols,(path.length-1)*steps,(u,v)=>{
        const [x,y,z,w,h,l=1]=curve(path,v);
        const a=curve(path,Math.max(0,v-.001)), b=curve(path,Math.min(1,v+.001));
        const dx=b[0]-a[0],dy=b[1]-a[1],s=w*sin(tau*u)/(Math.hypot(dx,dy)||1);
        return [x+s*dy,y-s*dx,z+h*cos(tau*u),l];
      },true);
    }
  }
  Guest.closet={designs,curve,smooth,lerp,tau};
  const headParts=new Set(["hair","fringe","earrings","features","brows","nose","expression"]);
  const depends={buttons:["outfit","bottom","belt","tie"],pockets:["bottom"],belt:["bottom","outfit"],tie:["collar","outfit"],fringe:["hair"]};
  function signature(key,p){
    return [p[key],...(depends[key]||[]).map(k=>p[k])].join("/");
  }
  function pattern(key,p,world) {
    const hash=[key,signature(key,p),world].join("/");
    if(!cache.has(hash)){
      const data=new Pattern(world);
      designs[key](data,p[key],p);
      if(!headParts.has(key)&&!["shoes","collar","tie"].includes(key))bindCloth(data);
      // Limit the shared pattern library when many outfits are auditioned.
      if(cache.size>=90)cache.delete(cache.keys().next().value);
      cache.set(hash,data);
    }
    return cache.get(hash);
  }
  Guest.createWardrobe=function(root,geometry,points,world,shape,bind,updateNormals) {
    const {project,unit,ramp}=Guest.fitModel;
    const layers=new Map(), point=new THREE.Vector3();
    const pin=new THREE.Vector3();
    const original=geometry.index.array, colors=geometry.attributes.color, plain=colors.array.slice();
    const finishes={hair:.59,fringe:.59,earrings:.36,features:.81,nose:.88,shoes:.74,buttons:.54};
    const materials=new Map();
    function finish(key) {
      const roughness=finishes[key]??.94;
      if(!materials.has(roughness))materials.set(roughness,new THREE.MeshStandardMaterial({vertexColors:true,side:2,roughness}));
      return materials.get(roughness);
    }
    // Keep the original body topology for editing. Only suppress covered
    // triangles in the draw index, including when a shoe or sleeve is removed.
    let cover, blush;
    function mask(p) {
      const key=[p.outfit,p.sleeves,p.bottom,p.shoes].join("/");
      if(cover!==key) {
        cover=key;
        const hide=new Uint8Array(points.length/3), ids=[];
        for(let i=0;i<points.length;i+=3) {
          const x=Math.abs(points[i]), y=points[i+1];
          const arm=y<670 && x>59+Math.max(0,y-462)*.42;
          const shoe=p.shoes && y>(p.shoes==="A"?(p.bottom==="C"?873:919):986);
          const sleeve=p.sleeves && arm && y>414 && y<(p.sleeves==="B"?437:562);
          const shirt=p.outfit && !arm && y>(p.outfit==="C"?376:406) && y<507;
          const bottom=p.bottom && !arm && y>514 && y<(p.bottom==="C"?893:765);
          hide[i/3]=shoe||sleeve||shirt||bottom?1:0;
        }
        for(let i=0;i<original.length;i+=3) {
          const a=original[i],b=original[i+1],c=original[i+2];
          if(!hide[a] || !hide[b] || !hide[c]) ids.push(a,b,c);
        }
        // Reuse the same GPU index buffer on every change.
        if(geometry.index.array===original) geometry.setIndex(Array.from(original));
        geometry.index.array.fill(0,ids.length);
        geometry.index.array.set(ids);
        geometry.index.needsUpdate=true;
        geometry.setDrawRange(0,ids.length);
      }
      const tone=[p.blush,p.hair,p.eyeGap,p.eyeLevel,p.smile].join("/");
      if(tone===blush) return;
      blush=tone;
      colors.array.set(plain);
      for(let i=0;i<points.length;i+=3) {
        const x=Math.abs(points[i]),y=points[i+1],z=points[i+2];
        if(y>350 || z<15) continue;
        const pink=p.blush ? Math.exp(-(((x-91-(p.eyeGap-1)*41)/44)**2+((y-(p.blush==="B"?264:271)+(p.eyeLevel-1)*44+(p.smile-1)*5)/(p.blush==="C"?19:26))**2)) : 0;
        const shade=p.hair ? .24*(1-smooth(95,180,y))+.13*smooth(105,145,x) : 0;
        colors.array[i]*=1-shade;
        colors.array[i+1]*=1-(p.blush==="B"?.42:p.blush==="C"?.23:.34)*pink-shade;
        colors.array[i+2]*=1-(p.blush==="B"?.11:p.blush==="C"?.24:.17)*pink-shade;
      }
      colors.needsUpdate=true;
    }
    function add(key,p) {
      const id=p[key], data=pattern(key,p,world);
      const geo=new THREE.PlaneGeometry(), Attr=geo.attributes.position.constructor;
      geo.deleteAttribute("uv").deleteAttribute("normal");
      geo.setIndex(data.ids);
      geo.setAttribute("color",new Attr(data.rgb,3));
      geo.setAttribute("position",new Attr(data.xyz,3).setUsage(THREE.DynamicDrawUsage));
      const mesh=new THREE.Mesh(geo,finish(key));
      mesh.name=key+"-"+id;
      mesh.frustumCulled=false;
      mesh.castShadow=true;
      root.add(mesh);
      const rigid=headParts.has(key);
      mesh.matrixAutoUpdate=!rigid;
      const rest=new Float32Array(data.xyz.length), weights=new Float32Array(rest.length);
      if(!rigid) for(let i=0;i<rest.length;i+=3) {
        const x=data.xyz[i], y=data.xyz[i+1], side=x>0?5:11;
        const region=data.regions[i/3];
        let w;
        if(region==="sleeve") w=y<479 ? [2,side,smooth(390,441,y)] : bind(Math.sign(x)*210,y);
        else if(region==="leg") w=y<724 ? [0,side+3,smooth(575,683,y)*lerp(smooth(0,38,Math.abs(x)),1,smooth(669,724,y))] : bind(x,y);
        else if(region==="shoe") w=[side+4,side+5,smooth(914,968,y)];
        else w=bind(0,Math.min(y,570));
        weights.set(w,i);
      }
      const layer={mesh,rest,weights,data,id,rigid,signature:signature(key,p)};
      if(key==="features"||key==="brows") {
        layer.closed=new Float32Array(rest.length);
        layer.left=new Float32Array(data.nose);
        layer.right=new Float32Array(data.nose);
      }
      if(key==="hair"||key==="fringe"){
        layer.flex=new Float32Array(rest.length/3);
        for(let j=0;j<layer.flex.length;j++){
          const tag=data.regions[j], y=data.xyz[3*j+1];
          const loose=tag==="tips" ? 1 : tag==="fringe" ? .51 : tag==="hair" ? .22 : 0;
          layer.flex[j]=loose*ramp(143,tag==="tips"?312:350,y)*(id==="B"&&tag!=="tips" ? .12 : 1);
        }
      }
      layers.set(key,layer);
      return layer;
    }
    function remove(key) {
      const layer=layers.get(key);
      if(!layer)return;
      root.remove(layer.mesh);
      layer.mesh.geometry.dispose();
      layers.delete(key);
    }
    const keys=group=>Guest.SCULPT_GROUPS[group].map(([k])=>k);
    const sections={body:keys("body"),head:keys("head"),eyes:keys("eyes"),mouth:keys("mouth")};
    const face=["height","neck","faceShape",...sections.head];
    const hair=[...face,"build","shoulders"];
    const cloth=[...sections.body,"chin","headSize"];
    const fields={hair,fringe:hair,earrings:face,
      features:[...face,...sections.eyes,"smile"],brows:[...face,...sections.eyes],
      nose:[...face,"skinColor","noseSize","noseLevel"],
      expression:[...face,"mouthSize","mouthLevel","smile"],
      shoes:["height","legLength","build","hips","thigh","footSize"]
    };
    // Index the fitted triangles in projection space, once per changed
    // garment. Pins use the outermost intersection (including lapels).
    function frontSurface(layer){
      if(layer.surface)return layer.surface;
      const grid=new Map(),{rest:r,data:{ids}}=layer, cell=unit*24;
      for(let j=0;j<ids.length;j+=3){
        const a=ids[j]*3,b=ids[j+1]*3,c=ids[j+2]*3;
        if(Math.max(r[a+2],r[b+2],r[c+2])<0)continue;
        const x0=Math.floor(Math.min(r[a],r[b],r[c])/cell);
        const x1=Math.floor(Math.max(r[a],r[b],r[c])/cell);
        const y0=Math.floor(Math.min(r[a+1],r[b+1],r[c+1])/cell);
        const y1=Math.floor(Math.max(r[a+1],r[b+1],r[c+1])/cell);
        for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){
          const k=x+y*256;
          if(!grid.has(k))grid.set(k,[]);
          grid.get(k).push(j);
        }
      }
      layer.surface=(x,y)=>{
        const list=grid.get(Math.floor(x/cell)+256*Math.floor(y/cell));
        let front=-Infinity;
        if(!list)return front;
        for(const j of list){
          const a=ids[j]*3,b=ids[j+1]*3,c=ids[j+2]*3;
          const ux=r[b]-r[a],uy=r[b+1]-r[a+1],vx=r[c]-r[a],vy=r[c+1]-r[a+1];
          const det=ux*vy-uy*vx;
          if(Math.abs(det)<1e-10)continue;
          const u=((x-r[a])*vy-(y-r[a+1])*vx)/det,v=((y-r[a+1])*ux-(x-r[a])*uy)/det;
          if(u<-.0001||v<-.0001||u+v>1.0001)continue;
          front=Math.max(front,(1-u-v)*r[a+2]+u*r[b+2]+v*r[c+2]);
        }
        return front;
      };
      return layer.surface;
    }
    function mount(key,layer,p){
      const {rest:r,data}=layer;
      const surfaces=(key==="pockets"?["bottom"]:key==="tie"?["outfit","collar"]:["outfit","bottom"])
        .map(k=>layers.get(k)).filter(Boolean).map(frontSurface);
      const sample=(x,y)=>Math.max(...surfaces.map(fn=>fn(x,y)));
      if(key==="buttons"){
        const pins=data.fasteners;
        for(let j=0;j<pins.length;j+=2){
          const pin=pins[j],i=pin.start;
          const h=sample(r[i],(r[i+1]+r[pins[j+1].start-2])*.5), end=pins[j+2]?.start??r.length;
          if(!Number.isFinite(h))continue;
          const dz=h-r[i+2]+unit;
          for(let k=i;k<end;k+=3)r[k+2]+=dz;
        }
      }else if(key==="tie"){
        // Translate the knot, leave the hanging ends free and ease the
        // displacement out over the first third of the scarf.
        const pin=data.knot;
        shape(0,pin.y,pin.z,p,point,"trunk");
        const h=sample(0,point.y);
        if(!Number.isFinite(h))return;
        const delta=h+unit*4-point.z;
        for(let i=0;i<r.length;i+=3)r[i+2]+=delta*(1-smooth(10,50,data.xyz[i+1]-pin.y));
      }else if(key==="pockets"){
        for(let i=0;i<r.length;i+=3){
          const z=sample(r[i],r[i+1]);
          if(Number.isFinite(z))r[i+2]=z+unit*data.easing[i/3];
        }
      }
    }
    function fit(p) {
      mask(p);
      for(const key of Guest.DRESS_SLOTS) {
        if(key==="blush")continue; // Painted directly on the deforming skin.
        const id=p[key];
        let layer=layers.get(key);
        if(layer?.signature!==signature(key,p)) {remove(key);layer=null;}
        if(!id) continue;
        if(!layer) layer=add(key,p);
        layer.flare=key==="bottom" && id!=="C" || key==="pockets" && p.bottom && p.bottom!=="C";
        const tuck=key==="bottom" && id==="C" && p.shoes==="A";
        const hash=(fields[key]||cloth).map(k=>p[k]).join("/")+"/"+tuck;
        if(layer.hash===hash) continue;
        layer.hash=hash;
        layer.surface=null;
        const {data,rest,mesh}=layer, geo=mesh.geometry;
        let button=0,anchor;
        for(let i=0;i<rest.length;i+=3) {
          let x=data.xyz[i],y=data.xyz[i+1],z=data.xyz[i+2];
          const region=data.regions[i/3];
          if(layer.rigid && !["hair","fringe","earrings"].includes(key)){
            project(data,i,p,point).toArray(rest,i);
            if(layer.closed) {
              project(data,i,p,point,true).toArray(layer.closed,i);
              if(region==="iris"){
                project(data,i,p,point,false,Math.max(.5,p.gaze-.23)).toArray(layer.left,i);
                project(data,i,p,point,false,Math.min(1.5,p.gaze+.23)).toArray(layer.right,i);
              }
            }
            continue;
          }
          if(layer.rigid) {
            shape(x,y,z,p,point,region==="earring"?"earring":"hair").toArray(rest,i);
            continue;
          }
          if(tuck && y>842) {
            const t=smooth(842,906,y);
            x+=(Math.sign(x)*87-x)*.23*t;
            z=-13+(z+13)*(1-.25*t);
          }
          // A button is rigid. Fit its attachment once, then keep the
          // original radius even when the coat is shortened or taken in.
          if(region==="button"){
            if(data.fasteners[button]?.start===i){
              anchor=data.fasteners[button++];
              shape(anchor.x,anchor.y,anchor.z,p,point,"trunk");
            }
            rest[i]=point.x+(x-anchor.x)*unit;
            rest[i+1]=point.y-(y-anchor.y)*unit;
            rest[i+2]=point.z+(z-anchor.z)*unit;
          } else {
            shape(x,y,z,p,point,region);
            const fit=data.anchors?.[i+1];
            if(fit && !(tuck && y>842)) {
              const ax=data.anchors[i],az=data.anchors[i+2];
              shape(ax,y,az,p,pin,region==="trunk"?"shell":region);
              const dx=x-ax,dz=z-az;
              // Restore the original ease and a small clearance, blending out
              // at open edges. This also keeps the sleeve cuff from inflating.
              const allowance=Math.hypot(dx,dz);
              const factor=unit*(allowance<.01?1:Math.max(1,2/allowance));
              point.x=lerp(point.x,pin.x+dx*factor,fit*.81);
              point.z=lerp(point.z,pin.z+dz*factor,fit*.81);
            }
            point.toArray(rest,i);
          }
        }
        if(["tie","buttons","pockets"].includes(key))mount(key,layer,p);
        if(key==="nose") {
          const c=new THREE.Color(p.skinColor), rgb=geo.attributes.color;
          for(let i=data.nose;i<rest.length;i+=3) {
            rgb.array[i]=c.r*.96; rgb.array[i+1]=c.g*.84; rgb.array[i+2]=c.b*.81;
          }
          rgb.needsUpdate=true;
        }
        geo.attributes.position.array.set(rest);
        geo.attributes.position.needsUpdate=true;
        if(layer.rigid) geo.computeVertexNormals();
      }
    }
    function animateHead(layer,motion) {
      const {mesh,rest,closed,flex,data}=layer;
      const pos=mesh.geometry.attributes.position,out=pos.array;
      if(closed) {
        const w=motion.blink,target=motion.glance<0?layer.left:layer.right;
        const gaze=Math.abs(motion.glance);
        for(let i=0;i<data.nose;i+=3){
          const tag=data.regions[i/3];
          const t=tag==="iris"?gaze:0;
          for(let j=i;j<i+3;j++){
            const open=rest[j]+(target[j]-rest[j])*t;
            out[j]=open+(closed[j]-open)*w;
          }
          if(tag==="brow")out[i+1]+=motion.wave*.005;
        }
        pos.needsUpdate=true;
      }
      if(flex) {
        const drift=motion.wind*.029, drag=motion.trail*.035;
        for(let i=0,j=0;i<rest.length;i+=3,j++){
          const w=flex[j];
          if(!w)continue;
          out[i]=rest[i]+w*drift;
          out[i+1]=rest[i+1]+w*(.41*Math.abs(drift)+.30*drag);
          out[i+2]=rest[i+2]-w*drag;
        }
        pos.needsUpdate=true;
      }
    }
    function pose(matrices,lift,stride,knee,motion) {
      const hemSwing=motion.skirt;
      for(const layer of layers.values()) {
        const {mesh,rest,rigid,weights,data}=layer;
        if(rigid) {
          animateHead(layer,motion);
          if(matrices) mesh.matrix.copy(matrices[4]);
          else mesh.matrix.identity();
          mesh.matrix.elements[13]+=lift;
          mesh.matrixWorldNeedsUpdate=true;
          continue;
        }
        mesh.position.y=lift;
        const geo=mesh.geometry, pos=geo.attributes.position, out=pos.array;
        const flare=layer.flare;
        if(!matrices) out.set(rest);
        else for(let i=0;i<rest.length;i+=3) {
          const x=rest[i],y=rest[i+1],z=rest[i+2];
          const a=matrices[weights[i]].elements,b=matrices[weights[i+1]].elements,t=weights[i+2];
          for(let k=0;k<3;k++) out[i+k]=lerp(a[k]*x+a[k+4]*y+a[k+8]*z+a[k+12],
            b[k]*x+b[k+4]*y+b[k+8]*z+b[k+12],t);
          // A walking skirt lifts on the leading knee. Preserve one continuous
          // hem while making space in front and behind the two moving shins.
          if(flare && data.xyz[i+1]>602 && data.regions[i/3]==="trunk"){
            const front=data.xyz[i+2],side=data.xyz[i];
            const k=smooth(602,816,data.xyz[i+1])*smooth(0,78,Math.abs(front));
            const opening=k*(.62*Math.abs(stride)+.38*stride*Math.sign(front)*Math.tanh(side/47));
            const extra=front>0 ? knee*smooth(600,725,data.xyz[i+1])*smooth(0,96,front) : 0;
            out[i+2]+=Math.sign(front)*.208*opening+.157*extra;
            out[i+1]+=.082*opening;
            out[i]+=.022*hemSwing*smooth(598,811,data.xyz[i+1]);
          }
        }
        pos.needsUpdate=true;
        updateNormals(geo);
      }
    }
    return {fit,pose,meshes:()=>Array.from(layers.values(),l=>l.mesh),
      dispose(){for(const key of layers.keys()) remove(key);for(const material of materials.values())material.dispose();}};
  };
})();
