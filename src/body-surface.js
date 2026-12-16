(() => {
  "use strict";
  const { Guest, THREE } = window;
  const smooth = (a,b,v) => THREE.MathUtils.smoothstep(v,a,b);
  // Coordinates on the supplied turnaround: y runs down from the top of the sheet.
  // Head-only loft from character/references/luna/head-base.png. The 589px
  // crown-to-chin span maps to 56..352. Front and rear views give the half
  // width (excluding ears), the left profile gives the two depth limits.
  // [height, half width, rear Z, front Z] in the common bind coordinates.
  const headRows = [
    [56,0,3,3], [60,34.5,-38,44], [65,52,-54,61], [76,76,-76,86],
    [92,97,-96,109], [106,110,-109,123], [124,121.5,-121,136.5],
    [145,130,-130.5,147], [162,134,-135,151.5], [188,136.5,-138.5,154.5],
    [215,135.5,-137.5,153], [236,133,-133.5,151.5], [251,130,-129,151],
    [266,127,-123,153.5], [280,123,-116,156.5], [292,119,-107.5,157.5],
    [303,114,-99,156], [312,109,-90.5,152.5], [323,100,-77.5,146.5],
    [332,89.5,-63,138], [340,75,-44.5,125], [345,60,-25.5,110.5],
    [349,42,0,87], [351,25,19,68], [352,0,44,44]
  ];
  // Squared radii keep the poles round. Limit the Hermite tangents at
  // extrema so the cheeks and the underside never develop a second bump.
  const headRings=headRows.map(([y,w,b,f])=>[y,w*w,((f-b)/2)**2,(f+b)/2]);
  const slopes=headRings.map((row,i)=>row.map((v,k)=>{
    const a=headRings[i-1],b=headRings[i+1];
    const left=a && (v-a[k])/(row[0]-a[0]),right=b && (b[k]-v)/(b[0]-row[0]);
    if(!a)return right;
    if(!b)return left;
    return left*right>0 ? 2*left*right/(left+right) : 0;
  }));
  function headSection(y){
    const last=headRings.length-1;
    if(y<=headRings[0][0] || y>=headRings[last][0]){
      // Extend the cap's tangent to the adjacent sampling plane, so even
      // coarse world meshes close cleanly above the crown and under the jaw.
      const i=y<=headRings[0][0]?0:last;
      const [h,,,center]=headRings[i],[,dw,dd]=slopes[i];
      const cap=(x,z)=>{
        const q=x*x+(z-center)**2*dw/dd;
        return (q-dw*(y-h))/Math.sqrt(4*q+dw*dw);
      };
      cap.front=()=>center;
      return cap;
    }
    const i=headRings.findIndex(r=>r[0]>=y);
    const a=headRings[i-1],b=headRings[i],h=b[0]-a[0],t=(y-a[0])/h;
    const at=k=>a[k]+(b[k]-a[k])*t*t*(3-2*t)
      +h*t*(1-t)*((1-t)*slopes[i-1][k]-t*slopes[i][k]);
    const w2=at(1),d2=at(2),center=at(3);
    const dw=6*t*(1-t)*(b[1]-a[1])/h+(1-t)*(1-3*t)*slopes[i-1][1]+t*(3*t-2)*slopes[i][1];
    // A broader front arc rounds out the cheeks without inflating the
    // occiput. Face paint, lashes and brows use the same inverse section.
    const cheek=.21*smooth(116,240,y)*(1-smooth(290,347,y));
    const breadth=x=>1+cheek*Math.min(1,x*x/w2);
    const field=(x,z)=>{
      const dz=(z-center)/(z>center?breadth(x):1);
      const q=x*x+dz*dz*w2/d2;
      return (q-w2)/Math.sqrt(4*q+dw*dw+1);
    };
    field.front=x=>center+breadth(x)*Math.sqrt(d2*Math.max(0,1-x*x/w2));
    return field;
  }

  // Body sections are [y, centre x, half width, back z, front z].
  const trunk = [
    [302,0,0,0,0], [328,0,34,-33,32], [360,0,29,-28,29],
    [376,0,36,-33,34], [392,0,66,-39,47], [419,0,65,-44,67],
    [452,0,58,-43,76], [487,0,55,-35,73], [518,0,60,-34,76],
    [557,0,79,-51,84], [595,0,90,-69,85], [617,0,92,-73,80],
    [640,0,66,-65,66], [656,0,0,1,1]
  ];
  const arm = [
    [388,54,0,0,0], [399,62,22,-22,23], [423,76,32,-31,32],
    [461,92,33,-30,31], [500,111,31,-28,32], [537,132,33,-24,39],
    [574,155,31,-18,45], [595,169,29,-13,47], [615,179,34,-11,55],
    [635,182,31,-10,57], [655,182,23,-3,50], [665,182,0,24,24]
  ];
  const leg = [
    [550,42,0,2,2], [579,47,32,-42,57], [611,54,46,-62,71],
    [646,57,55,-67,76], [686,58,56,-51,74], [735,62,50,-43,65],
    [782,68,42,-43,52], [818,75,43,-55,39], [861,80,45,-62,32],
    [917,86,37,-56,27], [947,88,36,-54,28], [963,89,37,-55,39],
    [980,92,42,-58,69], [1000,96,47,-60,85], [1014,96,45,-57,84],
    [1022,96,34,-45,68], [1026,96,0,11,11]
  ];

  // Interpolate squared radii so a profile ends in a rounded pole.
  function profile(rows) {
    const data = rows.map(([y,x,r,b,f]) => [y,x,(b+f)/2,r*r,((f-b)/2)**2]);
    return y => {
      const end=data.length-1;
      if (y < data[0][0]-25 || y > data[end][0]+25) return () => 500;
      const index=data.findIndex(row => row[0] >= y);
      const i=index<0 ? end : Math.max(1,index);
      const a = data[Math.max(0,i-2)], b = data[i-1], c = data[i], d = data[Math.min(data.length-1,i+1)];
      const h = c[0]-b[0], t = (y-b[0])/h, q = t*t*(3-2*t);
      const at = j => b[j] + (c[j]-b[j])*q + h*t*(1-t)*(
        (1-t)*(c[j]-a[j])/(c[0]-a[0]) - t*(d[j]-b[j])/(d[0]-b[0]));
      // Use the cap tangent just beyond a pole, avoiding a clipped top
      // when the tip of a profile falls between two sampling planes.
      const cap = i===1 ? b : c;
      if ((i===1 || i===end) && cap[3]===0) {
        const other=i===1 ? c : b, slope=other[3]/(other[0]-cap[0]);
        const scale=other[3]/other[4], r2=(y-cap[0])*slope;
        const cx=t<0||t>1 ? cap[1] : at(1), cz=t<0||t>1 ? cap[2] : at(2);
        return (x,z) => {
          const radial=(x-cx)**2+(z-cz)**2*scale;
          return (radial-r2)/Math.sqrt(4*radial+slope*slope);
        };
      }
      const cx = at(1), cz = at(2), rx = Math.sqrt(Math.max(0.01,at(3))), rz = Math.sqrt(Math.max(0.01,at(4)));
      const distance=(x,z) => (Math.sqrt(((x-cx)/rx)**2 + ((z-cz)/rz)**2)-1)*Math.min(rx,rz);
      distance.section={cx,cz,rx,rz};
      return distance;
    };
  }
  function join(a,b,k) {
    const overlap = Math.max(0,k-Math.abs(a-b));
    return Math.min(a,b)-overlap*overlap/(4*k);
  }
  // Symmetric lower edge of the front pelvis, in design-sheet units (+Y down).
  // At 60 units to either side the edge rises 31 units, matching the sketch.
  // The quadratic sets the central curvature. The quartic lifts the shoulders.
  function pelvicEdge(x) {
    const q=(x/60)**2;
    return 665-31*q*(.8+.2*q);
  }

  // An elliptical section turns the front into the underside at the edge.
  // The curved surface joins the trunk and thighs before mesh extraction.
  function frontPelvis(x,y,z) {
    const top=pelvicEdge(x)-34;
    const height=Math.max(0,(y-top)/34);
    const depth=(z-47)/(38-.0025*x*x);
    return (Math.sqrt(height*height+depth*depth)-1)*32;
  }
  // A rounded helix follows an open C from the cheek to the lobe.
  // Coordinates along the rim: outward/back, height, facing depth, radius.
  const helix=[
    [-17,-5,14,5.5],[-16,-16,14,8],[-9,-25,12,10],
    [3,-28,9,10.4],[15,-24,7,10.5],[25,-13,7,11.5],
    [29,1,7,10],[25,15,6,10],[15,24,7,10],
    [3,29,9.5,11],[-9,29,10,11],[-17,24,9,9]
  ];
  const rim=[];
  for(let j=0;j<helix.length-1;j++){
    const a=helix[Math.max(0,j-1)],b=helix[j],c=helix[j+1],d=helix[Math.min(j+2,helix.length-1)];
    for(let k=0;k<7;k++){
      const t=k/7;
      rim.push(b.map((x,i)=>x+(c[i]-x)*t*t*(3-2*t)+
        .5*t*(1-t)*((1-t)*(c[i]-a[i])-t*(d[i]-x))));
    }
  }
  rim.push(helix[helix.length-1]);
  function earField(x,y,z){
    const h=y-270, dx=x-128+.13*h, dz=z+8-.08*h;
    const u=.66*dx-.7513*dz, v=.7513*dx+.66*dz;
    // Keep a gently concave floor between the rolled edge and the cheek.
    const r2=((u-1)/22)**2+((h+1)/24)**2;
    const recess=(4.7-1.4*(1-smooth(0,.8,r2)))*(1-smooth(.56,1.68,r2));
    const shell=(Math.sqrt((u/39)**2+((v+4+recess)/17)**2+(h/40)**2)-1)*21;
    let roll=100;
    for(const q of rim){
      if(Math.abs(h-q[1])>23)continue;
      roll=Math.min(roll,Math.sqrt((u-q[0])**2+(h-q[1])**2+(v-q[2])**2)-q[3]);
    }
    const tragus=(Math.sqrt(((u+15)/10)**2+((v-8)/6.2)**2+((h-3)/10)**2)-1)*9;
    // The concha is shallow near the lobe and tucks under the upper roll.
    const bowl=(Math.sqrt(((u+1)/19)**2+((h+1)/20.5)**2+((v-16)/9.3)**2)-1)*14;
    const edge=1-smooth(.12,1,r2);
    const cup=-join(-join(shell,roll,7+3*smooth(0,22,h)),bowl+2.8*edge,5);
    return join(cup,tragus,6);
  }
  const profiles = [headSection,profile(trunk),profile(arm),profile(leg)];
  // Cross sections for clothing anchors share the actual body profiles.
  const rings={trunk:profiles[1],sleeve:profiles[2],leg:profiles[3]};
  Guest.sectionAt=(region,y)=>rings[region]?.(y).section;
  // Analytic front intersections sampled every pixel on the face. Linear
  // interpolation avoids per-frame root searches during blinks and edits.
  const crownY=headRows[0][0],chinY=headRows[headRows.length-1][0];
  const planes=Array.from({length:chinY-crownY+1},(_,i)=>headSection(crownY+i).front);
  Guest.faceDepth=(x,y)=>{
    const t=Math.min(chinY,Math.max(crownY,y))-crownY;
    const j=Math.min(planes.length-2,Math.floor(t));
    return planes[j](x)*(1-t+j)+planes[j+1](x)*(t-j);
  };
  function slice(y) {
    const [head,body,sleeve,thigh] = profiles.map(at => at(y));
    const shoulder = 5 + 31*(1-smooth(414,476,y));
    const hip = 6 + 21*smooth(548,610,y)*(1-smooth(610,690,y));
    const frontWeight = smooth(557,607,y)*(1-smooth(670,698,y));
    // Spread the upper corners over the waist-to-hip transition. At the
    // lower edge the original front profile has full weight on both sides.
    const sideWeight = smooth(528,607,y)*(1-smooth(670,698,y));
    const falloffStart = 38+24*smooth(543,607,y);
    const clearance = 4.5*smooth(604,652,y)*(1-smooth(675,746,y));
    // Round the back of the pelvis before meshing. Recess only the rear of
    // the trunk so that the two mirrored volumes can meet in a soft saddle.
    const above = 1-smooth(530,621,y);
    const hollow = 20*smooth(538,624,y)*(1-smooth(635,660,y));
    const seatY = ((y-615)/(61+21*above))**2;
    const seatZ = 26-20*above;
    const blend = smooth(506,560,y);
    const legInset = 4.5*smooth(568,635,y)*(1-smooth(635,697,y));
    return (px,z) => {
      const x = Math.abs(px);
      let d = body(x,z-hollow*smooth(0,54,-z));
      if (y<370) {
        d = join(d,head(x,z),14);
        if(y>218 && y<322 && x>90 && Math.abs(z+9)<56){
          // A narrow fold against the cheek, a softer root behind the ear.
          const root=2.5+4*(1-smooth(230,247,y))+3.5*smooth(290,306,y)+6*smooth(12,32,-z);
          d=join(d,earField(x,y,z),root);
        }
      }
      if (y>363 && y<690) {
        let hand = sleeve(x,z);
        if (y>594) {
          const thumb = Math.sqrt(((x-156+(y-627)*0.24)/15)**2+((y-628)/23)**2+((z-47)/18)**2);
          hand = join(hand,(thumb-1)*16,3);
        }
        d = join(d,hand,shoulder);
      }
      if (y>525) {
        // Trim only the inner wall, leaving the leg axis and knee in place.
        const innerX = x-clearance*(1-smooth(0,54,x));
        const legField = thigh(innerX,z-legInset*smooth(0,61,-z));
        d = join(d,legField,hip);
        if (sideWeight>0 && x<88 && z>0) {
          const t=smooth(16,55,x);
          const weight=frontWeight+(sideWeight-frontWeight)*t;
          const w=weight*(1-smooth(falloffStart,88,x))*smooth(0,32,z);
          d += w*(join(d,frontPelvis(x,y,z),14)-d);
        }
      }
      if (blend>0 && seatY<2 && z<0 && x<140) {
        // Round |x| over six design units to keep the centre normal continuous.
        const dx=(Math.sqrt(x*x+36)-47)/(53-6*above);
        const rear=(Math.sqrt(dx*dx+seatY+((z+seatZ)/55)**2)-1)*55;
        d += blend*smooth(0,42,-z)*(join(d,rear,15+19*above)-d);
      }
      return d;
    };
  }

  // Halve the sampling pitch only around the ear at both resolutions. Adjacent
  // quads share edge vertices, including the transition into the cheek.
  function refineEars(points,faces){
    const p=Array.from(points), ids=[],midpoints=new Map();
    const count=points.length/3;
    function influence(x,y,z){
      return smooth(99,116,Math.abs(x))*(1-smooth(43,56,Math.abs(y-270)))
        *(1-smooth(41,56,Math.abs(z+8)));
    }
    const mask=new Float32Array(count);
    for(let i=0;i<count;i++)mask[i]=influence(p[3*i],p[3*i+1],p[3*i+2]);
    function midpoint(a,b){
      if(!mask[a]||!mask[b])return -1;
      const key=Math.min(a,b)*count+Math.max(a,b);
      if(midpoints.has(key))return midpoints.get(key);
      const id=p.length/3;
      for(let j=0;j<3;j++)p.push(.5*(p[3*a+j]+p[3*b+j]));
      midpoints.set(key,id);
      return id;
    }
    for(let i=0;i<faces.length;i+=6){
      const a=faces[i],b=faces[i+1],c=faces[i+2],d=faces[i+5];
      const ab=midpoint(a,b),bc=midpoint(b,c),cd=midpoint(c,d),da=midpoint(d,a);
      if(ab<0&&bc<0&&cd<0&&da<0){ids.push(a,b,c,a,c,d);continue;}
      const m=p.length/3;
      for(let j=0;j<3;j++)p.push(.25*(p[3*a+j]+p[3*b+j]+p[3*c+j]+p[3*d+j]));
      const loop=[a,ab,b,bc,c,cd,d,da].filter(id=>id>=0);
      for(let k=0;k<loop.length;k++)ids.push(loop[k],loop[(k+1)%loop.length],m);
    }
    // Recover the curl under the helix lost during lattice relaxation.
    // Project along the gradient of the same field used to fuse the ear.
    const result=new Float32Array(p);
    for(let i=0;i<p.length;i+=3){
      if(i<points.length&&!mask[i/3])continue;
      const x=p[i],y=p[i+1],z=p[i+2],at=slice(y);
      const dx=at(x+.5,z)-at(x-.5,z),dz=at(x,z+.5)-at(x,z-.5);
      const dy=slice(y+.5)(x,z)-slice(y-.5)(x,z);
      const strength=influence(x,y,z);
      const scale=(.46+.33*smooth(-25,2,z))*strength*at(x,z)/Math.max(.35,dx*dx+dy*dy+dz*dz);
      result[i]-=scale*dx;result[i+1]-=scale*dy;result[i+2]-=scale*dz;
    }
    // Smooth only the inserted patch after projection.
    const sum=new Float32Array(result.length), degree=new Uint8Array(result.length/3);
    for(let j=0;j<ids.length;j+=3){
      for(let k=0;k<3;k++){
        const a=ids[j+k],b=ids[j+(k+1)%3];
        if(a<count&&!mask[a])continue;
        degree[a]++;
        for(let c=0;c<3;c++)sum[3*a+c]+=result[3*b+c];
      }
    }
    for(let i=0;i<degree.length;i++)if(degree[i]){
      for(let k=3*i;k<3*i+3;k++)result[k]+=.46*(sum[k]/degree[i]-result[k]);
    }
    return {points:result,faces:ids};
  }

  // Surface nets: one vertex per cell cut by the clay boundary. Every crossed
  // edge connects four neighbouring cells, including at limb junctions.
  function extract(step) {
    const half = Math.ceil(232/step);
    const nx = 2*half+1, ny = Math.ceil(1000/step)+1, nz = Math.ceil(328/step)+1, plane = nx*ny;
    const field = new Float32Array(plane*nz), ids = new Uint32Array(field.length);
    const x0 = -half*step, y0 = 41.5, z0 = -163.3;
    for (let j=0;j<ny;j++) {
      const sample = slice(y0+j*step);
      for (let k=0;k<nz;k++) for (let i=0;i<nx;i++)
        field[i+nx*j+plane*k] = sample(x0+i*step,z0+k*step);
    }
    const pos = [], faces = [], strides = [1,nx,plane];
    const offsets = [0,1,nx,1+nx,plane,plane+1,plane+nx,plane+nx+1];
    const edges = [];
    for (let corner=0;corner<8;corner++) for (let axis=0;axis<3;axis++)
      if (!(corner & (1<<axis))) edges.push([offsets[corner],strides[axis],corner&1,(corner>>1)&1,corner>>2,axis]);
    for (let k=0;k<nz-1;k++) for (let j=0;j<ny-1;j++) for (let i=0;i<nx-1;i++) {
      const n = i+nx*j+plane*k, inside = field[n]<0;
      let hit = false;
      for (let m=1;m<8;m++) if ((field[n+offsets[m]]<0)!==inside) { hit=true; break; }
      if (!hit) continue;
      let x=0,y=0,z=0,count=0;
      for (const [offset,stride,u,v,w,axis] of edges) {
        const a=field[n+offset], b=field[n+offset+stride];
        if ((a<0)===(b<0)) continue;
        const t=a/(a-b);
        x+=u+(axis===0?t:0); y+=v+(axis===1?t:0); z+=w+(axis===2?t:0); count++;
      }
      const id = ids[n] = pos.length/3;
      pos.push(x0+(i+x/count)*step,y0+(j+y/count)*step,z0+(k+z/count)*step);
      for (let axis=0;axis<3;axis++) {
        if ((field[n+strides[axis]]<0)===inside) continue;
        const u=strides[(axis+1)%3], v=strides[(axis+2)%3];
        const b=ids[n-u], c=ids[n-u-v], d=ids[n-v];
        // Sheet Y is reversed when mapped to world space.
        if (inside) faces.push(id,d,c,id,c,b);
        else faces.push(id,b,c,id,c,d);
      }
    }
    // Relax the quad lattice without bias toward either triangle diagonal.
    let points = new Float32Array(pos);
    const sum = new Float32Array(pos.length);
    const degree = new Uint8Array(pos.length/3);
    function edge(a,b) {
      degree[a]++; degree[b]++;
      for (let j=0;j<3;j++) { sum[3*a+j]+=points[3*b+j]; sum[3*b+j]+=points[3*a+j]; }
    }
    const passes = Math.max(2, Math.round(160/(step*step)));
    for (let pass=0;pass<passes;pass++) {
      sum.fill(0); degree.fill(0);
      for (let i=0;i<faces.length;i+=6) {
        edge(faces[i],faces[i+1]); edge(faces[i+1],faces[i+2]);
        edge(faces[i+2],faces[i+5]); edge(faces[i+5],faces[i]);
      }
      for (let i=0;i<pos.length;i+=3) {
        // Keep the inner rim legible after smoothing the surface net.
        const ear=smooth(110,128,Math.abs(points[i]))*(1-smooth(32,50,Math.abs(points[i+2])))
          *(1-smooth(36,54,Math.abs(points[i+1]-270)));
        // Coarse cells would otherwise pull the shallow chin back when
        // averaged with the underside. Keep the finer studio contour here.
        const chin=step>4 ? smooth(286,328,points[i+1])*smooth(50,115,points[i+2])
          *(1-smooth(350,370,points[i+1])) : 0;
        const amount=.68-.46*ear-.27*chin;
        for(let k=i;k<i+3;k++)points[k]+=amount*(sum[k]/degree[i/3]-points[k]);
      }
    }
    const refined=refineEars(points,faces);
    points=refined.points;
    let floor=0, crown=100;
    for (let i=1;i<points.length;i+=3) {
      floor=Math.max(floor,points[i]); crown=Math.min(crown,points[i]);
    }
    // These are the relaxed crown heights used to register the existing rig
    // at each mesh pitch. Absorb changes in cap sampling above the temples,
    // so a new head cannot shift the torso, hands or foot contacts.
    const bindCrown=step===4 ? 56.43148422241211 : 57.159202575683594;
    for(let i=1;i<points.length;i+=3){
      const correction=(bindCrown-crown)*(1-smooth(60,162,points[i]));
      points[i]=56+(points[i]+correction-bindCrown)*970/(floor-bindCrown);
    }
    return refined;
  }

  // At lawn camera distance each sampling cell projects to roughly one pixel.
  // Each resolution keeps its own stable vertex order across all body changes.
  const templates = new Map();
  Guest.createBodySurface = function (worldView = false) {
    const step = worldView ? 12.2 : 4;
    if (!templates.has(step)) templates.set(step,extract(step));
    const { points, faces } = templates.get(step);
    // Use the Float32BufferAttribute class from the local Three.js bundle.
    const geometry = new THREE.PlaneGeometry();
    const Attribute = geometry.attributes.position.constructor;
    geometry.deleteAttribute("normal").deleteAttribute("uv");
    geometry.setIndex(faces);
    geometry.setAttribute("position",new Attribute(points,3).setUsage(THREE.DynamicDrawUsage));
    const colors = new Float32Array(points.length);
    for (let i=0;i<points.length;i+=3) {
      const x=Math.abs(points[i]), y=points[i+1], z=points[i+2];
      const shade = (cx,cy,cz,rx,ry,rz) => Math.exp(-(((x-cx)/rx)**2+((y-cy)/ry)**2+((z-cz)/rz)**2));
      // Let the studio lighting describe the front surface. Keep the baked
      // contact shadow inside the gap and preserve its falloff from behind.
      const contact=0.30*shade(0,661,0,26,53,43)*(1-.9*smooth(-15,36,z));
      const occlusion=0.46*shade(0,349,-4,58,23,58)+0.12*shade(124,268,-24,13,46,26)
        +0.14*shade(129,267,19,8,42,14)
        +0.13*shade(137,254,0,19,9,18)
        +0.09*shade(134,288,-1,18,8,19)
        +0.36*shade(57,467,0,23,71,35)+contact
        +0.14*shade(161,639,53,12,18,13)+0.25*smooth(1004,1028,y);
      colors.set([1-occlusion,1-occlusion*1.20,1-occlusion*1.32],i);
    }
    geometry.setAttribute("color",new Attribute(colors,3));
    return { geometry, points };
  };
})();
