(() => {
  "use strict";
  const { Guest, THREE } = window;
  const smooth = (a,b,v) => THREE.MathUtils.smoothstep(v,a,b);
  // Coordinates on the supplied turnaround: y runs down from the top of the sheet.
  // Each horizontal section is [y, centre x, half width, back z, front z].
  const skull = [
    [56,0,0,-1,-1], [76,0,74,-75,74], [112,0,117,-117,116],
    [155,0,139,-140,140], [200,0,146,-147,148], [245,0,141,-142,146],
    [280,0,131,-128,148], [308,0,113,-107,143], [332,0,82,-76,121],
    [345,0,50,-39,95], [350,0,25,0,78], [352,0,0,41,41]
  ];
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
      distance.front=x=>cz+rz*Math.sqrt(Math.max(0,1-((x-cx)/rx)**2));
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
  const profiles = [skull,trunk,arm,leg].map(profile);
  // Cross sections for clothing anchors share the actual body profiles.
  const rings={trunk:profiles[1],sleeve:profiles[2],leg:profiles[3]};
  Guest.sectionAt=(region,y)=>rings[region]?.(y).section;
  // Analytic front intersections sampled every pixel on the face. Linear
  // interpolation avoids per-frame root searches during blinks and edits.
  const planes=Array.from({length:202},(_,i)=>profiles[0](125+i).front);
  Guest.faceDepth=(x,y)=>{
    const t=Math.min(200.999,Math.max(0,y-125)), j=Math.floor(t);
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
        if (y>220 && y<315) {
          const ear = Math.sqrt(((x-137+(y-267)*0.24)/37)**2+((z+13-(y-267)*0.10)/28)**2+((y-267)/39)**2);
          d = join(d,(ear-1)*31,3);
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
    const points = new Float32Array(pos), sum = new Float32Array(pos.length);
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
      for (let i=0;i<pos.length;i++) points[i]+=0.68*(sum[i]/degree[Math.floor(i/3)]-points[i]);
    }
    let floor=0, crown=100;
    for (let i=1;i<points.length;i+=3) {
      floor=Math.max(floor,points[i]); crown=Math.min(crown,points[i]);
    }
    for (let i=1;i<points.length;i+=3) points[i]=56+(points[i]-crown)*970/(floor-crown);
    return { points, faces };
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
      const occlusion=0.50*shade(0,349,0,60,25,72)+0.4*shade(130,264,-14,16,56,38)
        +0.36*shade(57,467,0,23,71,35)+contact
        +0.14*shade(161,639,53,12,18,13)+0.25*smooth(1004,1028,y);
      colors.set([1-occlusion,1-occlusion*1.20,1-occlusion*1.32],i);
    }
    geometry.setAttribute("color",new Attribute(colors,3));
    return { geometry, points };
  };
})();
