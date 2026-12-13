(() => {
  "use strict";
  const { Guest, THREE } = window;
  const { sin, cos, abs, max, min, hypot, atan2, exp } = Math;
  const tau = 2*Math.PI, scale = 64, size = 36;
  const smooth = (a,b,x) => THREE.MathUtils.smoothstep(x,a,b);
  const coast = a => 14.7+0.64*cos(3*a+1)+0.56*sin(5*a)+0.34*sin(8*a+0.2);
  const centerAt = z => -4.5 + 1.04*sin(0.55*(z-1.4))-0.46*sin(0.97*(z-1.4));
  const widthAt = z => 1.18+0.23*sin(z*0.8+2.5)+0.42*cos(z*0.59)**2;
  const bridges = [1.4,-8.4].map(z=>({x:centerAt(z),z,span:widthAt(z)+0.91}));
  // Keep the banks parallel at both landings. Avoid sideways changes
  // of elevation when stepping from a bridge onto the trail.
  function channelZ(z) {
    const mid=z < -3.5 ? bridges[1].z : bridges[0].z;
    const d=abs(z-mid);
    return d<3.1 ? mid+(z-mid)*smooth(1.22,3.1,d) : z;
  }
  const river=z=>centerAt(channelZ(z)), width=z=>widthAt(channelZ(z));
  const edge = (x,z) => coast(atan2(z,x))-hypot(x,z);
  const bank = (x,z) => abs(x-river(z))-width(z);
  const water = -0.30;
  function terrain(x,z) {
    const shore = min(edge(x,z),bank(x,z));
    if (shore<0) return water;
    const hills = 0.64*exp(-((x-5)**2+(z+8)**2)/21)
      +0.54*exp(-((x+10)**2+(z-5)**2)/13)
      +0.48*exp(-((x-7)**2+(z-8)**2)/19);
    return water+smooth(0,0.64,shore)*0.40+hills*smooth(0.7,2.5,shore);
  }
  function ground(x,z) {
    for (const b of bridges) {
      const f=abs(x-b.x)/b.span;
      if (abs(z-b.z)<1.02 && f<1) return 0.10+0.245*(1-f*f);
    }
    return terrain(x,z);
  }
  // Project onto the river bank along its normal so diagonal movement slides
  // past the shore. The two decks are open along X, constrained on their sides.
  function constrain(s,oldX,oldZ) {
    const a=atan2(s.z,s.x), r=coast(a)-0.49;
    const beyond=hypot(s.x,s.z)-r;
    if (beyond>0) {
      // Project along the local shore normal, including bends in the coast.
      const slope=(coast(a+0.001)-coast(a-0.001))/(0.002*r);
      const correction=beyond/(1+slope*slope);
      s.x-=correction*(cos(a)+slope*sin(a));
      s.z-=correction*(sin(a)-slope*cos(a));
    }
    for (const b of bridges) {
      if (abs(s.x-b.x)>=b.span-1e-6) continue;
      if (abs(s.z-b.z)<=0.78) return;
      if (abs(s.z-b.z)<1.2) {
        if(abs(oldZ-b.z)<=0.781) s.z=b.z+Math.sign(s.z-b.z)*0.78;
        else if(abs(oldX-b.x)>=b.span-1e-6) s.x=b.x+Math.sign(s.x-b.x)*b.span;
        else s.z=b.z+Math.sign(s.z-b.z)*1.2;
      }
      if(abs(s.z-b.z)<=0.781)return;
    }
    const side=oldX<river(oldZ)?-1:1;
    const boundary=z=>river(z)+side*(width(z)+0.47);
    if ((s.x-boundary(s.z))*side<0) {
      const derivative=(boundary(s.z+0.01)-boundary(s.z-0.01))/0.02;
      s.z+=(s.x-boundary(s.z))*derivative/(1+derivative*derivative);
      s.x=boundary(s.z);
    }
    // The stream meets the sea at a concave corner.
    for (let i=0;i<4 && edge(s.x,s.z)<0.46;i++) {
      s.z-=Math.sign(s.z)*(0.50-edge(s.x,s.z));
      if ((s.x-boundary(s.z))*side<0) s.x=boundary(s.z);
    }
  }

  const trails = [
    [[-13,2.3],[-10,0.2],[-7,1.4],[-2.3,1.4],[0.2,1.4],[2.8,0.9],[4.4,0.05]],
    [[0,1.4],[1.15,4.0],[3.3,6.45],[3.35,9.4],[1.8,13.4]],
    [[0,1.4],[-0.65,-1.4],[0.55,-4.4],[0.1,-7.1],[-1.65,-8.4],[-6.5,-8.4],[-9.8,-6.4],[-10,0.2]],
    [[4.4,0.05],[6.1,1.1],[9.0,0.7],[10.0,-2.3],[8.3,-5.4],[5.6,-6.5],[0.55,-4.4]],
  ];
  function curved(points) {
    const path=new Path2D();
    path.moveTo(...points[0]);
    for (let i=0;i<points.length-1;i++) {
      const [a,b,c,d]=[max(0,i-1),i,i+1,min(points.length-1,i+2)].map(j=>points[j]);
      path.bezierCurveTo(b[0]+(c[0]-a[0])/6,b[1]+(c[1]-a[1])/6,
        c[0]-(d[0]-b[0])/6,c[1]-(d[1]-b[1])/6,...c);
    }
    return path;
  }

  // Paint the ground once. Shadows, grass strokes, petals, shore foam and path
  // gravel then travel with the landscape in one draw, without alpha overdraw.
  function makeGround(root,random) {
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=size*scale;
    // The path mask is read back below. Keep this one-off canvas CPU-side.
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    ctx.setTransform(scale,0,0,scale,canvas.width/2,canvas.height/2);
    const paths=trails.map(curved);
    ctx.lineJoin=ctx.lineCap="round";
    function stroke(path,color,w) {
      ctx.strokeStyle=color; ctx.lineWidth=w; ctx.stroke(path);
    }
    function oval(x,z,rx,rz,color,rot=0) {
      ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,z,rx,rz,rot,0,tau);ctx.fill();
    }
    function shadow(x,z,rx,rz,alpha=0.3,angle=0,color="43,75,59") {
      ctx.save();ctx.translate(x,z);ctx.rotate(angle);ctx.scale(rx,rz);
      const g=ctx.createRadialGradient(0,0,0,0,0,1);
      g.addColorStop(0,"rgba("+color+","+alpha+")");
      g.addColorStop(0.62,"rgba("+color+","+alpha*0.60+")");
      g.addColorStop(1,"rgba("+color+",0)");
      ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
    ctx.fillStyle="#72c8ce";ctx.fillRect(-18,-18,36,36);
    const coastline=new Path2D(),stream=new Path2D();
    for(let i=0;i<=420;i++) {
      const a=tau*i/420;
      coastline.lineTo(coast(a)*cos(a),coast(a)*sin(a));
    }
    coastline.closePath();
    for (const side of [-1,1]) for(let i=0;i<=300;i++) {
      const z=side*(18-i*0.12);
      stream.lineTo(river(z)+side*width(z),z);
    }
    stream.closePath();
    for (const [color,w] of [["#7ed3d1",3.6],["#8cdbd5",2.35],["#a1e3d8",1.18],["#ddf4df",0.30]])
      stroke(coastline,color,w);
    ctx.save();ctx.clip(coastline);
    ctx.fillStyle="#a2cf80";ctx.fillRect(-18,-18,36,36);
    for(let i=0;i<340;i++)
      shadow(random()*32-16,random()*32-16,1+random()*3,0.7+random()*2,0.22,0,random()<0.50?"244,236,132":"59,162,115");
    for (const [color,w] of [["#92bb7088",2.12],["#d3d889",1.88],["#ebce91",1.65],["#f6dca8",1.53]]) {
      for (const line of paths) stroke(line,color,w);
    }
    oval(0,1.38,1.61,1.27,"#f6dca8");
    oval(4.6,-1.5,2.15,2.02,"#ebcd94");
    const land=ctx.getImageData(0,0,canvas.width,canvas.height);
    function onPath(x,z) {
      const k=4*(Math.floor((x+18)*scale)+canvas.width*Math.floor((z+18)*scale));
      return land.data[k]>208;
    }
    for(let i=0;i<13800;i++) {
      const x=random()*32-16,z=random()*32-16;
      if(onPath(x,z)) {
        oval(x,z,0.018+0.07*random(),0.015+0.04*random(),random()<0.4?"#ffefbcaa":"#ce9d5c55",random());
      } else if(random()<0.19) {
        oval(x,z,random()*0.17+0.04,random()*0.09+0.04,"#d4ec8166",random());
      } else {
        const r=random()*0.078+0.018;
        const color=random()<0.54?"#5b9e5c72":"#e0ef907c";
        oval(x,z,r*0.34,r,color,-0.62);
        oval(x+r*0.95,z,r*0.31,r*0.87,color,0.55);
      }
    }
    for (const [c,w] of [["#c6da87",2.4],["#f7db9e",2.02],["#ffebbc",1.2]]) stroke(coastline,c,w);
    stroke(stream,"#8dbc6c",1.03);stroke(stream,"#dfc58d",0.60);stroke(stream,"#ffe0a3",0.33);
    ctx.fillStyle="#56b9c4";ctx.fill(stream);
    ctx.save();ctx.clip(stream);
    stroke(stream,"#65c7c9",1.82);stroke(stream,"#84d9d3",0.92);stroke(stream,"#c0ede1",0.30);
    stroke(stream,"#e5fae3",0.095);ctx.restore();ctx.restore();
    for (let i=0;i<4900;i++) {
      const x=random()*36-18,z=random()*36-18;
      if (min(edge(x,z),bank(x,z))>-0.08 || max(abs(x),abs(z))>17.7-1.2*(i%10)/10) continue;
      const r=random()*0.23+0.04;
      oval(x,z,r,0.016+random()*0.02,random()<0.48?"#e6fff89e":"#379dab42",0.08);
    }
    const geo=new THREE.PlaneGeometry(size,size,104,104);
    geo.rotateX(-Math.PI/2);
    const p=geo.attributes.position;
    for(let i=0;i<p.count;i++)p.setY(i,terrain(p.getX(i),p.getZ(i)));
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    map.anisotropy=2;
    root.add(new THREE.Mesh(geo,new THREE.MeshBasicMaterial({map,toneMapped:false})));
    return {shadow,oval,onPath};
  }
  Guest.island={terrain,ground,constrain,makeGround,edge,bank,river,width,bridges};
})();
