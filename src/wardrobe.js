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
  const designs={}, cache=new Map();
  class Pattern {
    constructor(world) {
      this.scale=world ? .49 : 1;
      this.xyz=[]; this.rgb=[]; this.ids=[]; this.regions=[];
      this.region="trunk";
    }
    grid(color,cols,rows,surface,wrap=false) {
      cols=Math.max(wrap?8:3,Math.round(cols*this.scale));
      rows=Math.max(2,Math.round(rows*this.scale));
      const stride=wrap?cols:cols+1, start=this.xyz.length/3;
      const c=new THREE.Color(color);
      for(let j=0;j<=rows;j++) for(let i=0;i<stride;i++) {
        const [x,y,z,l=1]=surface(i/cols,j/rows);
        this.xyz.push(x,y,z);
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
      this.grid(color,24,14,(u,v)=>{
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
  function pattern(key,id,world) {
    const hash=[key,id,world].join("/");
    if(!cache.has(hash)){
      const data=new Pattern(world);
      designs[key](data,id);
      cache.set(hash,data);
    }
    return cache.get(hash);
  }
  Guest.createWardrobe=function(root,geometry,points,world,shape,bind,updateNormals) {
    const layers=new Map(), point=new THREE.Vector3();
    const original=geometry.index.array, colors=geometry.attributes.color, plain=colors.array.slice();
    const cloth=new THREE.MeshStandardMaterial({vertexColors:true,side:2,roughness:.83});
    // Keep the original body topology for editing. Only suppress covered
    // triangles in the draw index, including when a shoe or sleeve is removed.
    let cover, blush;
    function mask(p) {
      const key=p.outfit+"/"+p.shoes;
      if(cover!==key) {
        cover=key;
        const hide=new Uint8Array(points.length/3), ids=[];
        for(let i=0;i<points.length;i+=3) {
          const x=Math.abs(points[i]), y=points[i+1];
          const arm=y<670 && x>59+Math.max(0,y-462)*.42;
          hide[i/3]= (p.shoes && y>(p.shoes==="A" ? (p.outfit==="C"?875:923) : 983)) ||
            (p.outfit && y>(p.outfit==="C"?385:401) &&
              (arm ? y<(p.outfit==="B"?437:565) : y<(p.outfit==="C"?893:759))) ? 1 : 0;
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
      const tone=p.features+"-"+p.hair;
      if(tone===blush) return;
      blush=tone;
      colors.array.set(plain);
      for(let i=0;i<points.length;i+=3) {
        const x=Math.abs(points[i]),y=points[i+1],z=points[i+2];
        if(y>350 || z<15) continue;
        const pink=p.features ? Math.exp(-(((x-91)/35)**2+((y-271)/23)**2)) : 0;
        const shade=p.hair ? .24*(1-smooth(95,180,y))+.13*smooth(105,145,x) : 0;
        colors.array[i]*=1-shade;
        colors.array[i+1]*=1-.34*pink-shade;
        colors.array[i+2]*=1-.19*pink-shade;
      }
      colors.needsUpdate=true;
    }
    function add(key,id) {
      const data=pattern(key,id,world);
      const geo=new THREE.PlaneGeometry(), Attr=geo.attributes.position.constructor;
      geo.deleteAttribute("uv").deleteAttribute("normal");
      geo.setIndex(data.ids);
      geo.setAttribute("color",new Attr(data.rgb,3));
      geo.setAttribute("position",new Attr(data.xyz,3).setUsage(THREE.DynamicDrawUsage));
      const mesh=new THREE.Mesh(geo,cloth);
      mesh.name=key+"-"+id;
      mesh.frustumCulled=false;
      mesh.castShadow=true;
      root.add(mesh);
      const rigid=key!=="outfit" && key!=="shoes";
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
      const layer={mesh,rest,weights,data,id,rigid};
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
    function fit(p) {
      mask(p);
      for(const key of Guest.DRESS_SLOTS) {
        const id=p[key];
        let layer=layers.get(key);
        if(layer?.id!==id) {remove(key);layer=null;}
        if(!id) continue;
        if(!layer) layer=add(key,id);
        const tuck=key==="outfit" && id==="C" && p.shoes==="A";
        const hash=layer.rigid ? [p.height,p.faceShape,p.headSize,key==="features"?p.skinColor:""].join("/")
          : [p.height,p.build,tuck].join("/");
        if(layer.hash===hash) continue;
        layer.hash=hash;
        const {data,rest,mesh}=layer, geo=mesh.geometry;
        for(let i=0;i<rest.length;i+=3) {
          const x=data.xyz[i],y=data.xyz[i+1],z=data.xyz[i+2];
          shape(x,y,z,p,point).toArray(rest,i);
          if(tuck && y>842) {
            const t=smooth(842,906,y);
            shape(x+(Math.sign(x)*87-x)*.23*t,y,-13+(z+13)*(1-.25*t),p,point).toArray(rest,i);
          }
          if(key==="hair" && y>330) {
            shape(x,330,z,p,point).toArray(rest,i);
            rest[i+1]+=(y-330)*(point.y-shape(0,300,0,p,point).y)/30;
          }
        }
        if(key==="features") {
          const c=new THREE.Color(p.skinColor), rgb=geo.attributes.color;
          for(let i=data.nose;i<rest.length;i+=3) rgb.array.set([c.r*.96,c.g*.84,c.b*.81],i);
          rgb.needsUpdate=true;
        }
        geo.attributes.position.array.set(rest);
        geo.attributes.position.needsUpdate=true;
        if(layer.rigid) geo.computeVertexNormals();
      }
    }
    function pose(matrices,lift,stride,knee) {
      for(const {mesh,rest,rigid,weights,data} of layers.values()) {
        if(rigid) {
          if(matrices) mesh.matrix.copy(matrices[4]);
          else mesh.matrix.identity();
          mesh.matrix.elements[13]+=lift;
          mesh.matrixWorldNeedsUpdate=true;
          continue;
        }
        mesh.position.y=lift;
        const geo=mesh.geometry, pos=geo.attributes.position, out=pos.array;
        const flare=mesh.name==="outfit-A" || mesh.name==="outfit-B";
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
            const motion=k*(.62*Math.abs(stride)+.38*stride*Math.sign(front)*Math.tanh(side/47));
            const extra=front>0 ? knee*smooth(600,725,data.xyz[i+1])*smooth(0,96,front) : 0;
            out[i+2]+=Math.sign(front)*.26*motion+.19*extra;
            out[i+1]+=.103*motion;
          }
        }
        pos.needsUpdate=true;
        updateNormals(geo);
      }
    }
    return {fit,pose,meshes:()=>Array.from(layers.values(),l=>l.mesh),
      dispose(){for(const key of layers.keys()) remove(key);cloth.dispose();}};
  };
})();
