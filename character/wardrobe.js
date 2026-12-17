(() => {
  "use strict";
  const {Guest,THREE}=window;
  const {shape,vertical,unit,ramp,sculptTorso,sculptFoot}=Guest.fitModel;
  const {sin,cos,PI,abs,max,min,sign,pow}=Math;
  const tau=2*PI, mix=(a,b,t)=>a+(b-a)*t;
  const soft=(a,e)=>sign(a)*pow(abs(a),e);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=a=>{const r=Math.hypot(...a)||1;return a.map(x=>x/r);};
  // Uniform Catmull-Rom interpolation of a design line and its section radii.
  function curve(rows,u){
    const v=max(0,min(1,u))*(rows.length-1), i=min(rows.length-2,Math.floor(v)),t=v-i;
    const a=rows[max(0,i-1)],b=rows[i],c=rows[i+1],d=rows[min(rows.length-1,i+2)];
    return b.map((x,j)=>mix(x,c[j],t*t*(3-2*t))+
      .5*t*(1-t)*((1-t)*(c[j]-a[j])-t*(d[j]-x)));
  }
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  // Transport the width axis along the spline instead of projecting a
  // fixed vector every ring. The frame stays continuous through a hook.
  function makeLocks(low,grid,cherry=true){
    const sections=[],points=[],bundles=[];
    let id=0,buffer;
    function lock(color,line,facing,pivot,count){
      const n=low?max(10,Math.round(count*.39)):count;
      const m=(line.length-1)*(low?3:6);
      const frames=[],anchor=Math.round(m*pivot);
      const seed=++id*2.399963;
      let length=0;
      for(let j=0;j<=m;j++){
        const c=curve(line,j/m);
        if(j){
          const q=frames[j-1].c;
          length+=Math.hypot(c[0]-q[0],c[1]-q[1],c[2]-q[2]);
        }
        frames.push({c,length});
      }
      // Keep the inside of a bend from pinching. Average the tangent over
      // one local lock radius in arc length, independent of sampling density.
      for(const f of frames){
        const span=max(10,(cherry ? .95 : .74)*max(f.c[3],f.c[4]));
        const v=[0,0,0];
        for(let j=1;j<=m;j++){
          const a=frames[j-1],b=frames[j];
          const u=(.5*(a.length+b.length)-f.length)/span;
          if(abs(u)>2.5)continue;
          const weight=Math.exp(-.5*u*u);
          for(let k=0;k<3;k++)v[k]+=weight*(b.c[k]-a.c[k]);
        }
        f.tangent=norm(v);
      }
      function extend(from,to){
        const u=frames[from],v=frames[to],sum=u.tangent.map((x,i)=>x+v.tangent[i]);
        const k=dot(u.width,v.tangent)/max(.001,1+dot(u.tangent,v.tangent));
        v.width=norm(u.width.map((x,i)=>x-k*sum[i]));
      }
      const ref=frames[anchor];
      ref.width=norm(cross(ref.tangent,facing));
      for(let j=anchor;j<m;j++)extend(j,j+1);
      for(let j=anchor;j>0;j--)extend(j,j-1);

      let last=-100;
      for(const f of frames){
        f.depth=cross(f.width,f.tangent);
        const r=min(f.c[3],f.c[4]);
        if(r>6 && f.length-last>r*.38){
          sections.push({id,x:f.c[0],y:f.c[1],z:f.c[2],r:r*1.06});
          last=f.length;
        }
      }
      buffer=grid(color,n,m,(a,t,j)=>{
        const {c,width,depth,length:arc}=frames[j];
        // Broad shallow ridges, finer pigment and light all follow one flow.
        const u=a+.042*sin(arc*.021+seed)+.025*sin(2*a+arc*.036-seed);
        const parting=cherry?0:8*u+seed+.41*sin(3*u+seed+arc*.006);
        const relief=cherry ? .019*sin(4*u+seed)+.010*sin(7*u-seed)+.004*sin(11*u+2*seed)
          : .022*sin(4*u+seed)+.023*sin(parting)-.034*pow(.5-.5*sin(parting),4)+.006*sin(15*u-seed);
        const w=max(.12,c[3])*sin(a)*(1+relief),d=max(.1,c[4])*cos(a)*(1+relief);
        const x=c[0]+width[0]*w+depth[0]*d;
        const y=c[1]+width[1]*w+depth[1]*d;
        const z=c[2]+width[2]*w+depth[2]*d;
        const normal=norm(width.map((v,k)=>v*sin(a)*c[4]+depth[k]*cos(a)*c[3]));
        points.push({id,normal});
        const shade=(.70+.24*cos(a)+relief*(cherry?1.85:2.46))*(.69+.31*ramp(0,68,arc))*
          (1-.17*ramp(.85,1,t));
        return [x,y,z,shade,low?null:[cos(u+seed),sin(u+seed),arc+id*431]];
      },"hair");
      // Smooth only along the flow to keep the shallow fluting across it.
      const pos=buffer.xyz, stride=n*3, first=pos.length-(m+1)*stride;
      if(!low)bundles.push({first:first/3,n,m,count:Math.round(max(...line.map(c=>c[3]))*1.2)});
      for(let pass=0;pass<(low?1:4);pass++){
        const row=pos.slice(first);
        for(let j=stride;j<m*stride;j++){
          pos[first+j]=.25*(row[j-stride]+2*row[j]+row[j+stride]);
        }
      }
    }
    // Approximate inter-lock occlusion once in rest space. The nearest
    // outward-facing neighbour darkens the valley without painting a seam.
    function shade(){
      const rgb=buffer.rgb;
      for(let i=0;i<points.length;i++){
        const {id:owner,normal:v}=points[i];
        const x=buffer.xyz[3*i],y=buffer.xyz[3*i+1],z=buffer.xyz[3*i+2];
        let occ=0;
        for(let j=0;j<sections.length;j++){
          const b=sections[j];
          if(b.id===owner)continue;
          const dx=b.x-x,dy=b.y-y,dz=b.z-z,limit=b.r+36;
          const dist2=dx*dx+dy*dy+dz*dz;
          if(dist2>limit*limit)continue;
          const dist=Math.sqrt(dist2);
          const front=(dx*v[0]+dy*v[1]+dz*v[2]+b.r)/(dist+b.r);
          occ=max(occ,ramp(-.01,.73,front)*(1-ramp(-6,36,dist-b.r)));
        }
        // Local shadow of the two enamel fruits and their leaf mount.
        if(cherry&&x>84&&z>60){
          const d=Math.hypot(x-146,y-145,z-132);
          occ=max(occ,.72*(1-ramp(17,58,d)));
        }
        rgb[3*i]*=.90*(1-.63*occ);
        rgb[3*i+1]*=.93*(1-.69*occ);
        rgb[3*i+2]*=1.04*(1-.71*occ);
      }
    }
    // Individual tapered ribbons share the lock's angular coordinates.
    // Sample the final sculpted rings (including their relief), so the
    // filaments sit on the mesh through curls and custom head proportions.
    function filaments(){
      const {xyz,rgb,ids,regions,flow}=buffer;
      let seed=79579;
      const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      for(const {first,n,m,count} of bundles){
        for(let strand=0;strand<count;strand++){
          const phase=tau*random(),drift=.075*(random()-.5);
          const base=(strand+random())/count*3.56-1.78;
          const start=Math.floor(m*random()*.39);
          const end=Math.ceil(m*(.61+random()*.38));
          const half=.105+.22*random(),lift=.12+.19*random();
          const tone=random()<.46 ? .53+.28*random() : 1.18+random()*.55;
          for(let j=start;j<=end;j++){
            const f=(j-start)/(end-start),fade=pow(max(.0001,sin(PI*f)),.52);
            const angle=base+drift*(2*f-1)+.017*sin(f*6+phase)+.011*sin(j*.22+base*3);
            const u=n*(angle/tau+1),k=Math.floor(u);
            const a=first+n*j+k%n,b=first+n*j+(k+1)%n;
            const ia=3*a,ib=3*b;
            const dx=xyz[ib]-xyz[ia],dy=xyz[ib+1]-xyz[ia+1],dz=xyz[ib+2]-xyz[ia+2];
            const width=min(.23,half*fade/max(.1,Math.hypot(dx,dy,dz)));
            const i=xyz.length/3;
            for(const side of [-1,1]){
              const t=u-k+side*width;
              for(let h=0;h<3;h++){
                const normal=mix(points[a].normal[h],points[b].normal[h],t);
                xyz.push(mix(xyz[ia+h],xyz[ib+h],t)+normal*lift*fade);
                const pigment=mix(rgb[ia+h],rgb[ib+h],t);
                rgb.push(pigment*mix(1,tone,fade)*(1+side*.055));
                flow.push(mix(flow[ia+h],flow[ib+h],t));
              }
              regions.push("wig");
            }
            if(j<end)ids.push(i,i+2,i+1,i+1,i+2,i+3);
          }
        }
      }
    }
    return {lock,shade,filaments};
  }

  // Cylindrical flow is encoded as a unit pair plus distance travelled
  // along the strand. Periodic noise closes the seam on the underside.
  function combedFinish(shader){
    shader.vertexShader="attribute vec3 flow; varying vec3 vLock;\n"+shader.vertexShader
      .replace("#include <begin_vertex>","#include <begin_vertex>\n vLock=flow;");
    shader.fragmentShader=`
      varying vec3 vLock;
      float fiberHash(vec2 p){
        vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float fiberNoise(vec2 p,float repeatCount,float footprint){
        vec2 st=p*vec2(repeatCount,1.), i=floor(st), f=fract(st);
        f=f*f*(3.-2.*f);
        float u=mod(i.x,repeatCount),v=mod(i.x+1.,repeatCount);
        float v0=mix(fiberHash(vec2(u,i.y)),fiberHash(vec2(v,i.y)),f.x);
        float v1=mix(fiberHash(vec2(u,i.y+1.)),fiberHash(vec2(v,i.y+1.)),f.x);
        return (mix(v0,v1,f.y)-.5)*(1.-smoothstep(.32,1.4,footprint*repeatCount));
      }
    `+shader.fragmentShader
      .replace("#include <color_fragment>",`#include <color_fragment>
        vec2 ring=normalize(vLock.xy);
        vec2 perp=vec2(-ring.y,ring.x);
        vec2 grad=vec2(dot(perp,dFdx(vLock.xy)),dot(perp,dFdy(vLock.xy)))*.15915494;
        float footprint=length(grad);
        float along=vLock.z;
        float angle=atan(ring.y,ring.x)*.15915494;
        float clump=fiberNoise(vec2(angle,along*.009),21.,footprint);
        float u=angle+.0028*clump+.00065*sin(12.56637*angle+along*.073);
        float tuft=fiberNoise(vec2(u,along*.027),72.,footprint);
        float thread=fiberNoise(vec2(u+.0009*tuft,along*.075),170.,footprint);
        float silk=fiberNoise(vec2(u,along*.136),308.,footprint);
        float grain=.12*clump+.15*tuft+.24*thread+.29*silk;
        diffuseColor.rgb*=1.+grain*vec3(.96,1.1,1.14);
      `)
      .replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
        // Reconstruct the interpolated flow in view space from iso-angle
        // curves. No camera-space texture or extra skinned tangent buffer.
        vec3 dpX=dFdx(vViewPosition),dpY=dFdy(vViewPosition);
        vec3 flowVec=grad.y*dpX-grad.x*dpY;
        vec3 T=flowVec*inversesqrt(max(1.e-18,dot(flowVec,flowVec)));
        vec3 B=cross(normal,T);
        normal=normalize(normal+B*(.04*tuft+.075*thread+.075*silk));
      `)
      .replace("#include <opaque_fragment>",`
        // Warm broad reflection across the fibers and a softer copper edge.
        vec3 V=isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition);
        vec3 H=normalize(V+vec3(-.56,.72,.42));
        float ht=dot(T,H);
        float satin=pow(max(0.,1.-ht*ht),11.)*max(0.,dot(normal,H));
        float rim=pow(1.-clamp(dot(V,normal),0.,1.),2.15)
          *max(0.,dot(normal,vec3(-.82,.58,0.)));
        outgoingLight+=(vec3(.04,.024,.026)*satin+vec3(.44,.15,.052)*rim)
          *(.96+1.55*grain)*smoothstep(.015,.2,diffuseColor.r);
        #include <opaque_fragment>`);
  }

  const templates=new Map();
  // Geometry lives in the same Y-down design coordinates as body-surface.
  // Batch by wearable and finish. Copies in the turnaround share the buffers.
  function patterns(low,style){
    const cacheKey=style+":"+low;
    if(templates.has(cacheKey))return templates.get(cacheKey);
    const result=buildGeometry(low,style==="mechanic"?Guest.drawMechanic:style==="luna"?Guest.drawLuna:null);
    templates.set(cacheKey,result);
    return result;
  }
  // The action prop uses the same mesh primitives but has no wearable slot.
  function buildGeometry(low,draw){
    const groups=new Map();
    let part,region,map;
    const detail=(n,least=5)=>low?max(least,Math.round(n*.47)):n;
    function grid(color,n,m,sample,finish="matte"){
      const key=part+"."+finish;
      if(!groups.has(key))groups.set(key,{key,part,finish,xyz:[],rgb:[],ids:[],regions:[],flow:[]});
      const {xyz,rgb,ids,regions}=groups.get(key),base=xyz.length/3;
      const tint=new THREE.Color(color),w=n;
      for(let j=0;j<=m;j++){
        for(let i=0;i<w;i++){
          const [x,y,z,s=1,f]=sample(tau*i/n,j/m,j);
          const q=map?map(x,y,z):[x,y,z];
          xyz.push(...q);regions.push(region);
          if(f)groups.get(key).flow.push(...f);
          rgb.push(tint.r*s,tint.g*s,tint.b*s);
          if(j<m){
            const a=base+j*w+i,b=base+j*w+(i+1)%w;
            ids.push(a,a+w,b,b,a+w,b+w);
          }
        }
      }
      return groups.get(key);
    }
    function bead(color,x,y,z,w,h=w,d=w,finish="matte",n=16){
      grid(color,detail(n,8),detail(Math.ceil(n*.66),5),(a,t)=>{
        const k=(t-.5)*(PI-.002),r=cos(k);
        return [x+w*sin(a)*r,y+h*sin(k),z+d*cos(a)*r];
      },finish);
    }
    // Rounded ribbons, braid-like locks and piping swept around a centreline.
    function sweep(color,rows,radius,normal=[0,0,1],finish="matte",exponent=1,n=12,steps=5){
      let prev,axis,front,c;
      grid(color,detail(n,6),detail((rows.length-1)*steps),(a,t)=>{
        if(t!==prev){
          prev=t;c=curve(rows,t);
          const next=curve(rows,t+.001),last=curve(rows,t-.001);
          const tangent=norm([0,1,2].map(k=>next[k]-last[k]));
          axis=norm(cross(tangent,typeof normal==="function"?normal(c,t):normal));
          front=cross(axis,tangent);
        }
        const w=max(.05,c[3]??radius)*soft(sin(a),exponent);
        const d=max(.05,c[4]??c[3]??radius)*soft(cos(a),exponent);
        const v=[0,1,2].map(k=>c[k]+axis[k]*w+front[k]*d);
        return v;
      },finish);
    }
    function lathe(color,rows,alter,finish="matte",n=32,steps=3){
      grid(color,detail(n,12),detail((rows.length-1)*steps),(a,t)=>{
        const [y,rx,rz,z=0]=curve(rows,t);
        return alter?alter(a,y,rx,rz,z,t):[rx*sin(a),y,z+rz*cos(a)];
      },finish);
    }
    if(draw){
      draw({low,grid,bead,lathe,sweep,detail,curve,soft,
        addPattern(pattern){groups.set(pattern.key,pattern);},
        locks:()=>makeLocks(low,grid,false),
        set(slot,zone,transform){part=slot;region=zone;map=transform;},
        transform(fn){map=fn;}
      });
      return [...groups.values()];
    }
    const red="#8b2224",gold="#efb354",cream="#ffe2c3",teal="#254745";
    part="features";region="face";
    // Offset in Z is measured from the skull at each point, including the lashes.
    for(const s of [-1,1]){
      bead("#ffbd9c",s*78,268,-.55,22,16,1.95,"blush",24);
      bead("#ed8c64",s*23,240,.45,2.6,2.6,1.3);
      bead("#ed8c64",s*31,252,.45,2.4,2.4,1.3);
      sweep("#663829",[[s*36,179,1,.8],[s*49,172,1,2.3],[s*65,171,1,2.1],[s*78,178,1,.5]]);
      region="eye";
      sweep("#391e17",[[s*68,211,1.6,2.6],[s*79,210,1.6,3.2],[s*86,204,1.5,.7]]);
      bead("#43251b",s*60,224,1,12,29,4.6,"eye",24);
      bead("#fff6ec",s*60+4.6,210,5.3,2.8,5.2,1.6,"light");
      region="face";
    }
    bead("#ffffff",0,247,-2.8,6,5,5.5,"nose");
    sweep("#87432e",[[-16,272,1,.9],[-10,277,1,1.45],[0,279,1,1.55],[10,277,1,1.45],[16,272,1,.9]]);

    part="hair";region="wig";
    // The shell closes the part and keeps the roots behind the face. A
    // continuous inner lining hides the section ends when seen from below.
    grid("#52251f",detail(84),detail(38),(a,t)=>{
      const front=ramp(-.48,.2,cos(a));
      const edge=mix(2.65,.79+.48*ramp(.15,.88,abs(sin(a))),front);
      const polar=.002+t*edge;
      return [165*sin(a)*sin(polar),188-174*cos(polar),-9+166*cos(a)*sin(polar),.8];
    },"lining");
    // The inside follows the occiput, tapering to the nape behind the neck.
    lathe("#50241c",[[75,30,29,-67],[142,132,68,-76],[211,158,77,-75],
      [264,160,79,-69],[310,149,76,-69],[338,121,55,-70],[356,60,21,-79],
      [365,1,1,-85]],null,"lining",56,4);
    const hair=makeLocks(low,grid);
    const {lock}=hair;
    // Short nape curls sit inside the long outer layer. Their ends step
    // upwards towards the ears and turn forward into the opening.
    for(const s of [-1,1]){
      for(let j=0;j<4;j++){
        const a=.203+j*.397,sx=s*sin(a),sz=-cos(a),h=j*j*3;
        const p=(r,y,w,d)=>[sx*r,y-h,sz*r-10,w,d];
        lock("#633028",[p(145,227,.4,.4),p(145,280,37,34),p(131,328,42,33),
          p(109,358,38,30),p(87,365,29,23),p(78,353,13,11),p(78,342,.2,.2)],
          [sx,0,sz],.34,22);
      }
    }
    // The centre of the part travels towards the clip as it crosses the
    // crown. Start the back waves at different stations along that part.
    lock("#783c32",[[62,34,-60,5,4],[46,27,-93,33,24],[12,55,-138,54,34],
      [-12,117,-172,57,39],[-12,174,-175,55,40],[3,217,-166,54,40],
      [12,262,-179,64,44],[8,298,-180,66,44],[-3,322,-172,61,38],
      [-10,338,-150,51,28],[-7,332,-121,28,22],[-2,313,-108,.3,.2]],[0,0,-1],.46,36);
    for(const s of [-1,1]){
      const L=(color,rows,normal,at,n)=>lock(color,rows.map(([x,...r])=>[x*s,...r]),
        [s*normal[0],normal[1],normal[2]],at,n);
      const left=s<0;
      // Cheek-facing hooks. The short return is in front of the volume
      // behind it, so the point is visible in profile as well as in front.
      L("#71352c",[[154,156,-12,6,5],[171,206,-35,31,24],[178,246,-35,37,32],
        [178,275,-31,36,32],[173,304,-2,34,31],[160,322,29,28,25],
        [150,333,51,19,17],[132,331,66,10,9],[121,316,72,1.2,1]],[.92,.1,.38],.55,30);
      L("#783c32",[[110,149,58,6,4],[123,182,67,21,18],[130,220,59,19,17],
        [130,252,63,16,15],[119,282,79,13,12],[103,298,94,9,8],
        [86,302,108,5,4],[76,297,111,1,.8]],[.62,0,.78],.45,24);
      // Secondary rear panels have an S profile, full at the occiput,
      // hollow just above the ears, then swelling outward to a turned tip.
      L(left?"#72372e":"#77392f",[
        [s*55,27,-53,3,2],[left?-2:78,left?22:39,-93,32,25],
        [left?59:94,72,-132,45,35],[left?93:88,131,-150,48,37],
        [left?84:78,182,-156,50,36],[left?74:84,217,-155,48,36],
        [left?82:101,259,-167,49,40],[104,301,-161,48,40],
        [96,326,-150,39,33],[76,343,-159,26,22],
        [53,340,-179,13,11],[40,328,-193,1.1,.8]],[.51,0,-.86],.48,34);
      L(left?"#773a30":"#71342c",[
        [s*53,21,-38,3,3],[left?-4:94,left?14:39,-54,30,26],
        [left?76:124,left?41:69,-85,46,34],[139,113,-102,48,37],
        [149,166,-109,45,36],[139,210,-112,45,36],
        [152,254,-116,47,40],[167,291,-103,46,41],[156,322,-87,39,34],
        [128,341,-87,28,25],[102,339,-98,11,9],[88,323,-115,.7,.5]],
        [.83,0,-.56],.5,32);
      L(left?"#6d332b":"#7b3d32",[
        [s*51,23,-13,4,4],[left?-3:98,left?12:38,-21,36,28],
        [left?85:135,left?37:74,-34,46,37],[154,114,-44,48,39],
        [167,168,-53,47,37],[164,208,-64,44,34],[177,249,-70,43,36],
        [188,287,-65,43,38],[177,312,-54,34,31],[151,325,-44,20,16],
        [129,312,-45,1,.8]],[.96,0,-.28],.48,32);
    }
    // Swept crown, then the wide folded fringe and the slim inner blade.
    // Staggering the roots along Z keeps a readable off-centre part above.
    lock("#622b22",[[52,44,71,5,3],[-2,43,86,32,26],[-62,65,95,41,34],
      [-105,112,87,38,33],[-143,155,68,30,23],[-155,184,60,1,1]],
      [-.48,-.42,.77],.45,22);
    lock("#75382e",[[55,22,6,6,5],[21,10,11,38,31],[-66,21,14,47,35],
      [-127,64,20,48,38],[-159,121,24,43,37],[-177,161,33,42,36],
      [-199,190,28,38,32],[-199,224,11,27,22],[-175,246,1,13,10],
      [-151,241,-5,.7,.6]],[-.88,-.24,.44],.54,32);
    lock("#793b31",[[51,43,64,4,3],[32,33,64,34,29],[-13,22,68,39,34],
      [-78,37,66,46,39],[-133,83,62,43,36],[-162,132,61,40,32],
      [-192,165,62,34,27],[-200,197,62,25,21],[-184,226,65,13,11],
      [-159,230,66,.9,.8]],[-.75,-.4,.53],.5,34);
    lock("#813f34",[[46,61,100,4,4],[19,59,119,30,24],[-30,80,134,43,35],
      [-81,113,130,44,35],[-119,155,108,38,30],[-155,190,90,30,26],
      [-165,219,78,21,19],[-154,242,69,12,10],[-132,250,67,.85,.6]],
      [-.45,-.16,.88],.45,36);
    lock("#71352c",[[43,61,106,2,1],[24,78,136,15,13],[1,104,156,22,16],
      [-22,137,156,18,16],[-53,161,148,12,10],[-81,178,140,.7,.5]],
      [-.1,0,1],.45,26);
    // Clip side: three overlapping arcs, with the long one travelling
    // past the temple and curling back under the short outer layer.
    lock("#70352c",[[44,24,12,7,5],[73,27,15,33,25],[128,59,19,42,35],
      [158,108,16,45,37],[173,159,6,41,37],[188,202,-17,44,38],
      [198,230,-49,43,36],[206,268,-61,42,36],[197,302,-53,36,31],
      [176,325,-37,19,17],[146,319,-27,1,1]],[1,0,0],.53,34);
    lock("#793c32",[[41,39,59,6,6],[69,36,59,29,23],[116,65,62,41,34],
      [144,107,55,43,35],[158,151,43,44,36],[184,188,21,41,36],
      [201,221,-14,41,37],[200,257,-30,36,30],[187,291,-21,25,23],
      [169,319,-6,11,10],[153,317,12,.7,.5]],[.88,-.18,.54],.48,32);
    lock("#803e34",[[45,61,100,3,2],[76,70,117,33,24],[111,108,107,43,34],
      [136,148,95,40,32],[162,173,78,37,30],[190,201,45,34,29],
      [208,231,18,34,31],[214,263,-1,36,31],[203,297,-5,31,25],[179,320,9,17,16],[151,321,37,1,.8]],
      [.53,-.1,.84],.48,34);
    lock("#74362e",[[45,61,105,2,2],[53,92,139,20,15],[75,132,144,28,22],
      [103,164,125,25,20],[131,184,97,18,13],[155,191,73,1,.7]],
      [.4,0,.92],.55,28);
    // Root tufts follow the part and meet under the larger sweeps.
    lock("#693229",[[57,39,-84,1,1],[52,28,-50,16,9],[47,27,0,18,10],
      [46,35,42,16,11],[44,49,72,14,10],[43,68,103,1,1]],[0,-1,0],.5,22);
    hair.shade();
    if(!low)hair.filaments();
    map=(x,y,z)=>[143+x*.68+z*.733,120+y,126-x*.733+z*.68];
    for(const s of [-1,1]){
      const h=s===1?47:36;
      sweep(gold,[[0,0,0],[s*11,13,11],[s*16,h,10]],2.4,[0,0,1],"gold");
      bead("#ae2227",s*17,h,12,18.5,18,17,"lacquer",24);
      lockLeaf(s);
    }
    function lockLeaf(s){
      const end=s===1?-9:-29;
      sweep("#a5a361",[[0,0,1,2,2],[s*14,end*.48,3,11,5],[s*30,end*.8,4,12,6],
        [s*46,end,2,.5,.5]],1,[0,0,1],"matte",1,18);
      sweep("#b7af71",[[0,0,3,.5],[s*15,end*.48,8,1.2],[s*30,end*.8,10,.8],[s*44,end,3,.1]]);
    }
    bead("#b3a967",0,0,6,5,6,4);
    map=null;


    part="outfit";region="torso";
    // The blouse, collar and belt are independent profiles around the spine.
    lathe("#ffe0bd",[[369,27,28,1],[377,47,41,3],[392,76,55,6],[420,78,66,13],
      [451,68,70,17],[481,65,66,19],[506,61,58,20]],null,"matte",48);
    for(const s of [-1,1]){
      for(const x of [10,19]){
        sweep("#f3cca6",[[s*x,397,59],[s*x,419,79-x*.16],[s*x,451,87-x*.14],[s*x,481,85-x*.14]],1.45);
      }
      sweep(teal,[[s*42,497,68,13,3],[s*44,464,74,13,3],[s*52,421,67,13,4],
        [s*58,391,43,13,4],[s*60,380,8,13,4],[s*59,393,-33,13,4],
        [s*53,429,-46,13,4],[s*41,489,-39,13,4]],1,(c,t)=>[s*.37,-sin(t*PI),cos(t*PI)],"matte",.28,20);
    }
    for(const [y,z] of [[419,79],[441,86],[464,86]])bead(cream,0,y,z,5.7,5.7,4,"satin");
    lathe("#ffebcf",[[368,29,30,0],[369,35,37,1],[376,50,49,2],[389,63,59,4],
      [396,60,58,4],[397,50,49,4]],(a,y,rx,rz,z,t)=>{
        const notch=pow(abs(cos(a)),22);
        return [rx*sin(a),y+(8-18*notch)*t,z+rz*cos(a)+10*t];
      },"matte",64);
    for(const s of [-1,1]){
      const ribbon=line=>sweep(red,line.map(([x,...v])=>[x*s,...v]),3.3,[0,0,1],"satin");
      ribbon([[0,392,83],[18,393,85],[33,403,85],[32,414,86],[22,415,88],[10,403,87],[0,392,85]]);
      ribbon([[1,394,81],[9,413,87],[16,445,91]]);
      bead(red,16*s,445,91,3.3);
    }
    bead("#99262a",0,392,87,7,8,6,"satin");
    for(const s of [-1,1]){
      region="arm";
      // Oblique cuff plane is perpendicular to the forearm. Gathered folds
      // disappear towards the shoulder and deepen at the wrist.
      map=(x,y,z)=>[s*x,y,z];
      lathe("#ffe2bf",[[393,4,7,0],[401,24,26,0],[427,36,38,1],[468,39,41,2],
        [508,46,49,6],[540,51,54,10],[563,47,50,12],[577,34,36,14]],
        (a,y,rx,rz,z)=>{
          const fold=(.018+.073*ramp(500,580,y))*(cos(9*a+.01*y)-.28*cos(18*a+.02*y));
          const u=rx*sin(a)*(1+fold);
          return [73+.49*(y-416)+u,y-.48*u*ramp(421,573,y),z+rz*cos(a)*(1+fold),.96+fold];
        },"matte",64);
      map=(x,y,z)=>[s*(155+.48*y+.88*x),578+.88*y-.48*x,15+z];
      lathe(cream,[[-13,27,26],[-12,35,37],[-8,36,38],[12,36,38],[16,34,36],[16,25,24],[13,24,23]],null,"matte",40);
      bead("#ffdfb5",29,2,22,7,7,7,"satin");
      map=null;
    }
    region="torso";
    lathe("#1e403e",[[470,63,61,18],[471,70,71,18],[475,72,73,18],[509,73,73,18],
      [514,71,72,18],[515,64,66,18]],null,"matte",52);
    for(const s of [-1,1])bead(gold,s*39,492,83,11.5,11.5,10,"gold",22);

    region="skirt";
    // Pleat valleys are recessed at their seams. The contrast piping follows
    // the same section function as the wool, including the rolled lower edge.
    function pleat(a,y,r,d,z){
      const f=ramp(510,751,y),valley=pow(.5-.5*cos(12*a),13);
      const inset=(.065+.052*f)*valley;
      return [sin(a)*r*(1-inset), y-3*f*valley, z+d*cos(a)*(1-inset),1-.56*valley];
    }
    const sections=[[503,65,68,18],[520,80,79,17],[570,108,101,14],[641,140,122,11],
      [715,166,141,9],[747,175,148,8],[750,174,147,8],[750,169,142,8],[743,165,138,8]];
    lathe(teal,sections,pleat,"matte",192,5);
    lathe("#ffe8c8",[[720,167,142,9],[721,170,145,9],[725,171,146,9],[728,170,145,9],[728,168,143,9]],
      pleat,"matte",192,2);

    // Strap wraps over the right shoulder, then returns to the far gusset.
    region="strap";
    const leather="#ad5932",edge="#824127";
    const strap=[ [54,590,135],[39,568,120],[21,541,108],[-3,503,98],[-29,456,90],[-53,413,72],
      [-59,386,47],[-60,373,8],[-60,387,-33],[-49,420,-56],[-11,479,-59],
      [37,539,-73],[85,574,-66],[117,589,-35],[132,598,17],[141,593,67] ];
    sweep(leather,strap.map(v=>[...v,10,2.6]),1,(c,t)=>[.06+ramp(.77,.99,t),-sin(min(1,t*1.32)*PI),cos(min(1,t*1.32)*PI)],"satin",.3,16);
    region="bag";
    // Local X is tangent to the flared skirt. The flap and its stitches stay
    // together even when the waist or the character's height changes.
    map=(x,y,z)=>[101+.81*x+.586*z+.15*y,622+y-.23*z,101-.586*x+.81*z+.25*y];
    function pouch(color,rows){
      lathe(color,rows,(a,y,r,d,z)=>[r*soft(sin(a),.51),y,z+d*soft(cos(a),.51)],"satin",40);
    }
    pouch("#93502e",[[-53,43,12,0],[-48,59,22,0],[-27,62,26,0],[20,62,26,0],
      [43,54,23,0],[53,35,17,0],[55,1,1,0]]);
    pouch(leather,[[-52,44,5,6],[-50,57,11,12],[-34,60,11,22],[-10,58,7,27],
      [3,46,6,29],[9,26,5,30],[10,1,1,30]]);
    for(const [r,start,end,z] of [[53,-31,3,35],[51,-10,43,26]]){
      const seam=[[-r,start,z-4],[-r+5,end-12,z-1],[-29,end-2,z], [0,end,z],[29,end-2,z],[r-5,end-12,z-1],[r,start,z-4]];
      if(!low)for(let i=0;i<26;i++)sweep("#ffc17b",[curve(seam,i/26),curve(seam,(i+.62)/26)],.68,[0,0,1],"matte",1,6,1);
    }
    bead(gold,0,4,38,12,12,8,"gold",22);
    for(const s of [-1,1]){
      bead(gold,s*58,-34,3,7,11,9,"gold");
      sweep(gold,[[s*49,-40,5],[s*53,-33,18],[s*63,-30,19],[s*68,-35,6]],2.6,[0,1,0],"gold");
    }
    map=null;

    part="shoes";region="shoe";
    for(const s of [-1,1]){
      map=(x,y,z)=>[s*(91+x*1.045),y,z*1.06];
      const rib=(a,y,r,d,z)=>{
        const knit=1-.017*cos(28*a)*(1-ramp(918,953,y));
        return [r*knit*sin(a)-2,y,z+d*knit*cos(a),.97-.04*cos(28*a)];
      };
      lathe("#ffe2c7",[[882,44,49,-14],[928,42,47,-12],[953,43,51,-6],[973,42,58,2],
        [991,46,69,9],[1006,39,60,9]],rib,"matte",112);
      lathe(cream,[[872,39,43,-14],[872,45,50,-14],[876,48,53,-14],[897,47,52,-14],
        [902,45,50,-14],[903,40,44,-14]],rib,"matte",112);
      const last=(a,y,r,d,z)=>[r*soft(sin(a),.84)*(1+.06*cos(a)),y,z+d*soft(cos(a),.84)];
      lathe("#641e20",[[999,47,76,12],[1005,54,85,12],[1011,55,87,12],
        [1023,53,84,12],[1026,50,81,12],[1026,1,1,12]],(a,y,r,d,z)=>{
          const v=last(a,y,r,d,z);
          v[1]-=8*ramp(1009,1025,y)*ramp(25,-29,v[2]);return v;
        },"satin",48);
      lathe("#5b1e1d",[[1012,45,26,-44],[1023,44,26,-44],[1026,40,24,-44],[1026,1,1,-44]],last,"satin");
      lathe(red,[[949,39,52,-5],[945,45,58,-5],[949,49,61,-5],[958,51,75,10],
        [978,55,86,12],[997,55,86,12],[1007,54,86,12],[1011,46,80,12]],(a,y,r,d,z,t)=>{
          const v=last(a,y,r,d,z);
          v[1]+=(11+9*cos(a)-3*cos(2*a))*(1-ramp(.33,.8,t));return v;
        },"lacquer",56,5);
      // A narrow rolled welt around the opening covers the edge of the sock.
      lathe("#93282a",[[946,43,56,-5],[944,45,58,-5],[945,47,60,-5],[948,48,61,-5]],
        (a,y,r,d,z)=>last(a,y+11+9*cos(a)-3*cos(2*a),r,d,z),"satin",56,2);
      const band=[[-51,968,5,10,4],[-46,953,16,10,4],[-29,942,30,10,4],[0,937,40,10,4],
        [29,942,30,10,4],[46,953,16,10,4],[51,968,5,10,4]];
      sweep(red,band,1,c=>[c[0]/48,-.8,.56],"lacquer",.33,16);
      bead(red,51,964,7,5,14,14,"lacquer");
      bead(gold,56,964,7,5,9,9,"gold");
    }
    return [...groups.values()];
  }
  Guest.buildGeometry=buildGeometry;


  // Fit each layer in rest space. Never classify a skirt vertex as an arm
  // just because its radius crosses the body's shoulder-to-wrist seam.
  function tailor(x,y,z,region,p,v){
    const s=sign(x),fat=p.build-1;
    if(region==="wig" || region==="wigMetal"){
      if(p.hairStyle==="luna" || p.hairStyle==="mechanic"){
        // Imported hair uses one head frame even for tips below the neck.
        const cape=p.hairStyle==="luna" && p.outfit && p.outfitStyle==="luna";
        const ease=cape && region!=="wigMetal" ? ramp(345,565,y)*ramp(0,118,-z)*(1-.6*ramp(135,253,abs(x))) : 0;
        return v.set(x*unit*p.headSize,vertical(350,p)+(350-y)*unit*p.headSize,
          unit*(z*p.headSize-ease*(36+162*(.91-p.headSize))));
      }
      // Bring the face-framing curls in with the cheeks and clear the
      // new ear rim by easing the side locks back behind it.
      const temples=ramp(167,241,y)*(1-ramp(286,347,y));
      const front=ramp(20,84,z)*(1-ramp(126,161,z));
      const side=ramp(102,152,abs(x))*(1-ramp(180,226,abs(x)));
      const tuck=temples*side*(1-ramp(0,68,z))*ramp(-98,-7,z);
      const fringe=temples*front*ramp(58,119,abs(x))*(1-ramp(144,180,abs(x)));
      shape(x-s*13*fringe,min(y,345),z-32*tuck+6*fringe,p,v);
      if(y>345)v.y-=unit*(y-345)*p.headSize;
      return v;
    }
    if(region==="trousers")return Guest.fitTrousers(x,y,z,p,v);
    if(region==="glove"){
      // The last few millimetres extend beyond the bare-hand mask.
      shape(x,min(y,660),z,p,v);
      v.y-=max(0,y-660)*unit*p.handSize;
      return v;
    }
    if(region==="arm" || region==="sleeve"){
      const center=73+.49*(y-416)+.10*max(0,y-509);
      shape(s*center,y,12*ramp(455,570,y),p,v);
      const mass=1+.62*fat+.7*(p.handSize-1)*ramp(545,580,y);
      v.x+=unit*(x-s*center)*mass;
      v.z+=unit*(z-12*ramp(455,570,y))*mass;
      return v;
    }
    if(region==="shoe"){
      shape(s*88,949,-12,p,v);
      const size=1+.16*fat;
      v.x+=unit*(x-s*88)*size;
      v.y=vertical(y,p);
      v.z+=unit*(z+12)*size;
      if(y<934){
        const t=1-ramp(875,934,y);
        const ankle=1+.4*fat+.27*(p.thigh-1);
        v.x+=unit*t*((x-s*88)*(ankle-size)-s*5);
        v.z+=unit*t*(z+12)*(ankle-size);
      }
      return sculptFoot(v,x,y,z,p);
    }
    const belt=ramp(427,490,y),flare=ramp(514,680,y);
    const width=1+.56*fat+.54*(p.shoulders-1)*(1-belt)+
      .63*(p.waist-1)*belt*(1-flare)+flare*.26*(p.thigh-1);
    const depth=1+.57*fat+.42*(p.waist-1)*belt*(1-flare);
    v.set(unit*x*width,vertical(y,p),unit*z*depth);
    return sculptTorso(v,x,y,z,p,0,true);
  }
  function weights(region,x,y){
    if(region==="face"||region==="eye")return [4,4,0];
    const i=x>0?5:11;
    if(region==="arm")return y<470?[2,i,ramp(388,418,y)]:[i,i+1,ramp(479,550,y)];
    if(region==="glove")return [i+1,i+2,ramp(569,617,y)];
    if(region==="sleeve")return [2,i,ramp(378,424,y)*ramp(55,87,abs(x))];
    if(region==="trousers" && y>=573){
      if(y<724)return [0,i+3,ramp(581,696,y)*max(ramp(0,32,abs(x)),ramp(642,707,y))];
      if(y<870)return [i+3,i+4,ramp(722,840,y)];
      return [i+4,i+5,ramp(898,967,y)];
    }
    if(region==="shoe")return [i+4,i+5,ramp(898,967,y)];
    if(y<516)return [2,1,ramp(440,514,y)];
    return [1,0,ramp(517,573,y)];
  }

  Guest.createWardrobe=(body,points,low,updateNormals)=>{
    const original=body.geometry.index, layers=[],sample=new THREE.Vector3();
    const masks=new Map([[0,original]]);
    const finishes={lining:.87,hair:.72,matte:.83,gold:.29,satin:.45,eye:.39,light:.65,blush:.95,nose:.85,lacquer:.24};

    let p;
    // Build only the selected meshes. Turnaround cameras share these buffers.
    function attach(style,{key,part,finish,xyz,rgb,ids,regions,flow,uv,maps,seams}){
      const g=new THREE.PlaneGeometry(), Attr=g.attributes.position.constructor;
      g.deleteAttribute("uv").deleteAttribute("normal");
      g.setAttribute("position",new Attr(xyz,3).setUsage(THREE.DynamicDrawUsage));
      if(uv)g.setAttribute("uv",new Attr(uv,2));
      else g.setAttribute("color",new Attr(rgb,3));
      g.setIndex(ids);
      const m=new THREE.MeshStandardMaterial({vertexColors:!uv,side:2,roughness:finishes[finish],
        metalness:finish==="gold" ? .30 : 0});
      if(maps)Guest.dressMechanic(m,maps,part);
      if(finish==="hair" && !low && flow.length){
        g.setAttribute("flow",new Attr(flow,3));
        m.onBeforeCompile=combedFinish;
      }
      if(style==="luna" && finish==="eye")m.roughness=.45;
      if(finish==="light")m.emissive.set(style==="luna"?"#544032":"#b5a08c");
      const mesh=new THREE.Mesh(g,m);
      mesh.userData.style=style;
      mesh.name=key;mesh.castShadow=true;mesh.frustumCulled=false;
      body.add(mesh);
      // Hair is rigid relative to Head. A single local transform avoids
      // streaming all the strand positions and normals again each frame.
      if(part==="hair"){
        mesh.matrixAutoUpdate=false;
        layers.push({mesh,part,finish,xyz,regions,seams,rest:g.attributes.position.array,eyes:[],skirt:[]});
        return;
      }
      const rest=new Float32Array(xyz.length),skin=new Float32Array(xyz.length);
      const eyes=[],skirt=[],cape=[];
      for(let j=0;j<xyz.length;j+=3){
        const region=regions[j/3];
        skin.set(weights(region,xyz[j],xyz[j+1]),j);
        if(region==="eye")eyes.push(j);
        if(region==="cape")cape.push(j);
        if(region==="skirt"||region==="bag"||region==="strap")skirt.push(j);
      }
      layers.push({mesh,part,finish,xyz,regions,seams,skin,rest,eyes,skirt,cape});
    }

    // Keep the underlying editable mesh intact. Only skip triangles fully
    // inside fabric, so elbows and feet cannot poke through when bent.
    function mask(){
      const workwear=p.outfit && p.outfitStyle==="mechanic";
      const key=Number(p.outfit)+2*Number(p.shoes)+4*Number(workwear);
      if(masks.has(key)){body.geometry.setIndex(masks.get(key));return;}
      const keep=[],index=original.array;
      for(let i=0;i<index.length;i+=3){
        let covered=true;
        for(let k=i;k<i+3;k++){
          const j=index[k]*3, x=abs(points[j]),y=points[j+1];
          const arm=y<671 && x>88+max(0,y-497)*.36;
          const workwearArm=y<670 && x>59+max(0,y-462)*.42;
          const clothed=workwear ? y>(x<40?396:378) && (workwearArm ? y<456 || y>587 : y<878)
            : p.outfit && y>378 && y<(arm?572:713);
          if(!(p.shoes&&y>883) && !clothed){
            covered=false;break;
          }
        }
        if(!covered)keep.push(index[i],index[i+1],index[i+2]);
      }
      body.geometry.setIndex(keep);
      masks.set(key,body.geometry.index);
    }
    function facePoint(x,y,z){
      // The low resolution Luna surfaces already clear the relaxed mesh.
      const clearance=low ? (p.featuresStyle==="luna" ? .44 : 1.65) : 0;
      return shape(x,y,Guest.faceDepth(x,y)+z+clearance,p,sample);
    }
    function fit(next){
      for(const slot of ["hair","features","outfit","shoes"]){
        const style=next[slot+"Style"];
        if(p && p[slot+"Style"]===style)continue;
        for(let i=layers.length-1;i>=0;i--){
          if(layers[i].part===slot)release(layers.splice(i,1)[0]);
        }
        for(const pattern of patterns(low,style))if(pattern.part===slot)attach(style,pattern);
      }
      const refitHair=!p || p.hair!==next.hair || p.hairStyle!==next.hairStyle ||
        (next.hairStyle==="luna" && (p.outfit!==next.outfit || p.outfitStyle!==next.outfitStyle)) ||
        ["height","neck","headSize"].some(k=>p[k]!==next[k]);
      if(!p || next.outfit!==p.outfit || next.shoes!==p.shoes || next.outfitStyle!==p.outfitStyle){
        p=next;mask();
      }
      p=next;
      for(const l of layers){
        const {mesh,part,xyz,regions,rest,finish}=l;
        mesh.visible=p[part];
        if(!mesh.visible || (part==="hair"&&!refitHair))continue;
        if(finish==="nose"||finish==="blush"){
          const nose=finish==="nose";
          if(mesh.userData.style==="luna"){
            mesh.material.color.copy(body.material.color);
            mesh.material.emissive.copy(body.material.emissive);
            if(!nose)mesh.material.emissive.multiply(new THREE.Color("#ffded0"));
          }else mesh.material.color.set(p.skinColor).lerp(new THREE.Color(nose?"#ff9871":"#ffffff"),nose ? .24 : .7);
        }
        for(let i=0;i<xyz.length;i+=3){
          const x=xyz[i],y=xyz[i+1],z=xyz[i+2];
          const v=part==="features"?facePoint(x,y,z):tailor(x,y,z,regions[i/3],p,sample);
          v.toArray(rest,i);
        }
        const g=mesh.geometry;
        g.attributes.position.needsUpdate=true;
        if(part!=="hair")g.attributes.position.array.set(rest);
        updateNormals(g);
        if(l.seams){
          const n=g.attributes.normal.array,seams=l.seams;
          for(let j=0;j<seams.length;j+=2){
            const a=seams[j],b=seams[j+1];
            n[a]+=n[b];n[a+1]+=n[b+1];n[a+2]+=n[b+2];
          }
          for(let j=0;j<seams.length;j+=2){
            const a=seams[j],b=seams[j+1];
            sample.fromArray(n,a).normalize().toArray(n,a);
            sample.toArray(n,b);
          }
        }
        if(part==="hair")continue;
        l.normals??=new Float32Array(rest.length);
        l.normals.set(g.attributes.normal.array);
      }
    }

    function pose(matrices,motion,gait,swing){
      const blink=motion.blink, glance=motion.glance;
      for(const {mesh,part,xyz,skin,rest,normals,eyes,skirt,cape,finish} of layers){
        if(!mesh.visible)continue;
        if(part==="hair"){
          if(matrices)mesh.matrix.copy(matrices[4]);
          else mesh.matrix.identity();
          mesh.matrixWorldNeedsUpdate=true;
          continue;
        }
        const {position,normal}=mesh.geometry.attributes, out=position.array,n=normal.array;
        if(mesh.userData.style==="luna"){
          // Lids stay attached at the corners as the gaze moves below them.
          const lid=finish==="matte";
          for(const i of eyes){
            const x=xyz[i]+(lid?0:glance*2.45);
            const arc=1-((abs(x)-64)/27)**2;
            const closed=256+4*arc;
            const y=mix(xyz[i+1],closed+(lid ? .73*(xyz[i+1]-237):0),blink);
            const z=xyz[i+2]*(1-.38*blink)-(lid?0:8*ramp(.74,.98,blink));
            facePoint(x,y,z).toArray(rest,i);
          }
        }else for(const i of eyes){
          const x=xyz[i]+glance*3.4;
          const y=226+(xyz[i+1]-226)*(1-.92*blink);
          const z=xyz[i+2]*(1-.6*blink)-(finish==="light"?blink*5:0);
          facePoint(x,y,z).toArray(rest,i);
        }
        if(!matrices){
          out.set(rest);n.set(normals);
        }else{
          for(let i=0;i<rest.length;i+=3){
            const a=matrices[skin[i]].elements,b=matrices[skin[i+1]].elements,t=skin[i+2];
            const x=rest[i],y=rest[i+1],z=rest[i+2];
            for(let k=0;k<3;k++){
              const u=mix(a[k],b[k],t),v=mix(a[k+4],b[k+4],t),w=mix(a[k+8],b[k+8],t);
              out[i+k]=x*u+y*v+z*w+mix(a[12+k],b[12+k],t);
              n[i+k]=normals[i]*u+normals[i+1]*v+normals[i+2]*w;
            }
          }
          // The raised sleeves lift the front mantle, including its embroidery.
          for(const i of cape){
            const side=sign(xyz[i]),wave=side>0?motion.wave:0;
            const lift=motion.orb?1:max(0,-swing*side,wave);
            if(!lift)continue;
            // The imported mantle shares vertices with the blouse and bow.
            // Fade the lift across both seams instead of pulling the ribbons along.
            const panel=Guest.gownData ? ramp(38,92,abs(xyz[i]))*(1-ramp(473,509,xyz[i+1])) : 1;
            const f=lift*panel*ramp(393,480,xyz[i+1])*ramp(16,96,xyz[i+2]);
            out[i+2]+=unit*49*f;
            out[i+1]+=unit*(8+39*wave)*f;
          }
          // Ease the hem out around the leading thigh without splitting the
          // continuous skirt at the centre. The bag follows its front panel.
          if(gait>0)for(const i of skirt){
            const f=ramp(542,750,xyz[i+1]);
            out[i+2]+=unit*f*(xyz[i+2]*.32*gait+xyz[i]*.22*swing+23*gait);
          }
        }
        position.needsUpdate=normal.needsUpdate=true;
      }
    }
    function release({mesh}){
      mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();
    }
    function dispose(){ layers.forEach(release); }
    return {fit,pose,dispose};
  };
})();
