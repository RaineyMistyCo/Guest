(() => {
  "use strict";
  const { THREE, Guest } = window;
  const unit = 2.2/970;
  const smooth = (a,b,t) => THREE.MathUtils.smoothstep(t,a,b);
  const mix = (a,b,t) => a+(b-a)*t;
  // 17 pivots from the SVG, registered to the standing pose of the turnaround.
  // Left and right are the doll's own sides. Local +Z is forward.
  const layout = [
    ["Hips",-1,0,604,0], ["Spine",0,0,515,0], ["Chest",1,0,435,0],
    ["Neck",2,0,365,0], ["Head",3,0,203,0],
  ];
  for (const side of [1,-1]) {
    const prefix = side>0 ? "Left" : "Right", start=layout.length;
    layout.push([prefix+"Shoulder",2,side*73,416,0], [prefix+"Elbow",start,side*113,504,1],
      [prefix+"Wrist",start+1,side*167,594,17], [prefix+"Hip",0,side*56,621,0],
      [prefix+"Knee",start+3,side*68,781,4], [prefix+"Foot",start+4,side*88,949,-12]);
  }

  // Shared mapping for both the rest surface and joint centres. Height extends
  // the body below the jaw independently of head size. Feet stay at local Y=0.
  function vertical(y,p) {
    if (y>=384) return (1026-y)*p.height*unit;
    const ratio = p.faceShape==="oval" ? 1.10 : p.faceShape==="wide" ? 0.93 : p.faceShape==="softSquare" ? 0.978 : 1;
    const headY = 676*p.height+(350-y)*p.headSize*ratio;
    return mix((1026-y)*p.height,headY,1-smooth(346,384,y))*unit;
  }
  function shape(x,y,z,p,out) {
    const head = 1-smooth(346,384,y);
    const jaw = smooth(168,309,y), cheek = smooth(149,245,y)*(1-smooth(290,348,y));
    const oval=p.faceShape==="oval", wide=p.faceShape==="wide", square=p.faceShape==="softSquare";
    const faceWidth = oval ? 0.94-0.095*jaw : wide ? 1.095+0.035*cheek : square ? 1+0.115*jaw : 1;
    const fat = p.build-1;
    // Keep waist fullness local to the torso, clear of the forearms.
    const reach = 63 + Math.max(0,y-460)*0.4;
    const torso = 1-smooth(reach-8,reach+12,Math.abs(x));
    const waist = smooth(405,494,y)*(1-smooth(512,622,y))*torso;
    const amount = 0.64+0.47*waist-0.32*smooth(750,960,y);
    const width = 1 + fat*amount;
    const depth = 1 + fat*(amount+0.18);
    const squared = square ? 0.10*cheek : 0;
    const sx = faceWidth*(1+squared*Math.min(1,(z/130)**2));
    const sz = 1+squared*Math.min(1,(x/135)**2);
    out.set(x*mix(width,p.headSize*sx,head)*unit, vertical(y,p),
      z*mix(depth,p.headSize*sz,head)*unit);
    return out;
  }

  // Two neighbouring transforms per vertex. The shoulder/hip transitions
  // fade into the trunk before the elbow and knee rotations begin.
  function bind(x,y) {
    const side = x>0 ? 5 : 11;
    x=Math.abs(x);
    const seam = 59+Math.max(0,y-462)*0.42;
    if (y>378 && y<670 && x>seam-24) {
      if (y<479) {
        const span=mix(31,10,smooth(415,463,y));
        const w = smooth(seam-span,seam+span,x)*smooth(378,420,y);
        return [2,side,mix(w,Number(x>seam),smooth(465,479,y))];
      }
      if (x>seam) {
        if (y<552) return [side,side+1,smooth(479,550,y)];
        return [side+1,side+2,smooth(569,617,y)];
      }
    }
    if (y<356) return [4,3,smooth(333,357,y)];
    if (y<415) return [3,2,smooth(362,402,y)];
    if (y<516) return [2,1,smooth(440,514,y)];
    if (y<573) return [1,0,smooth(517,573,y)];
    if (y<724) return [0,side+3,smooth(575,683,y)*mix(smooth(0,38,x),1,smooth(669,724,y))];
    if (y<870) return [side+3,side+4,smooth(722,840,y)];
    return [side+4,side+5,smooth(914,979,y)];
  }

  // Positions share an indexed surface. Accumulate area-weighted normals
  // directly in the dynamic attribute instead of repeated attribute lookups.
  function updateNormals(geometry) {
    const {position,normal}=geometry.attributes;
    if (!normal) {
      geometry.computeVertexNormals();
      geometry.attributes.normal.setUsage(THREE.DynamicDrawUsage);
      return;
    }
    const points=position.array, ids=geometry.index.array, n=normal.array;
    n.fill(0);
    for (let i=0;i<ids.length;i+=3) {
      const a=3*ids[i], b=3*ids[i+1], c=3*ids[i+2];
      const ux=points[b]-points[a], uy=points[b+1]-points[a+1], uz=points[b+2]-points[a+2];
      const vx=points[c]-points[a], vy=points[c+1]-points[a+1], vz=points[c+2]-points[a+2];
      const x=uy*vz-uz*vy, y=uz*vx-ux*vz, z=ux*vy-uy*vx;
      n[a]+=x; n[a+1]+=y; n[a+2]+=z;
      n[b]+=x; n[b+1]+=y; n[b+2]+=z;
      n[c]+=x; n[c+1]+=y; n[c+2]+=z;
    }
    for (let i=0;i<n.length;i+=3) {
      const x=n[i], y=n[i+1], z=n[i+2];
      const scale=1/(Math.sqrt(x*x+y*y+z*z)||1);
      n[i]=x*scale; n[i+1]=y*scale; n[i+2]=z*scale;
    }
    normal.needsUpdate=true;
  }

  function createCharacter(scene,initial={}, {worldView=false}={}) {
    const root = new THREE.Group();
    root.name="resident";
    scene.add(root);
    const shadow=Guest.contactShadow(root,0.50,0.24);
    const { geometry,points }=Guest.createBodySurface(worldView);
    const material=new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.88 });
    const body = new THREE.Mesh(geometry,material);
    body.name="ClayBody";
    body.castShadow=true;
    root.add(body);
    const wardrobe=Guest.createWardrobe(root,geometry,points,worldView,shape,bind,updateNormals);
    const rest=new Float32Array(points.length);
    const weights=new Float32Array(points.length);
    for (let i=0;i<points.length;i+=3) weights.set(bind(points[i],points[i+1]),i);
    const joints=[], named={};
    for (const [name,parent] of layout) {
      const joint=new THREE.Group();
      joint.name=name;
      (parent<0 ? root : joints[parent]).add(joint);
      joints.push(joint);
      named[name]=joint;
    }
    const anchors=joints.map(()=>new THREE.Vector3());
    const matrices=joints.map(()=>new THREE.Matrix4());
    const inverseBind=joints.map(()=>new THREE.Matrix4());
    const inverseRoot=new THREE.Matrix4();
    const point=new THREE.Vector3();
    let p,metrics,gait=0,phase=0,running=0,standing=false;

    const stride=()=>Math.sin(phase)*gait*(.48+running*(worldView ? .29 : .62))*p.height;
    const knee=()=>Math.abs(Math.cos(phase))*running*gait*p.height;
    function setParameters(value) {
      const previous = p;
      p=Guest.normalizeCharacterParameters(value);
      material.color.set(p.skinColor);
      const sameShape = previous && previous.build===p.build &&
        previous.headSize===p.headSize && previous.faceShape===p.faceShape;
      wardrobe.fit(p);
      if (sameShape && previous.height===p.height && previous.hair===p.hair) {
        wardrobe.pose(gait===0 ? null : matrices,body.position.y,stride(),knee());
        return;
      }
      if (sameShape) {
        // Height never changes X/Z. Re-evaluate from template Y, avoiding drift.
        for (let i=1;i<points.length;i+=3) rest[i]=vertical(points[i],p);
      } else {
        for (let i=0;i<points.length;i+=3) shape(points[i],points[i+1],points[i+2],p,point).toArray(rest,i);
      }
      layout.forEach(([,parent,x,y,z],i)=>{
        const a=shape(x,y,z,p,anchors[i]);
        joints[i].position.copy(a);
        if (parent>=0) joints[i].position.sub(anchors[parent]);
        inverseBind[i].makeTranslation(-a.x,-a.y,-a.z);
      });
      const height=shape(0,p.hair?10:56,0,p,point).y;
      const headExtent=(height-676*p.height*unit)/2;
      const headWidth=shape(p.hair?240:174,267,0,p,point).x*2;
      metrics={ height, headCenter:height-headExtent, headExtent, headWidth,
        width: Math.max(headWidth,shape(217,631,0,p,point).x*2) };
      standing=false;
      pose();
      geometry.computeBoundingSphere();
      geometry.boundingSphere.radius+=0.35;
    }

    // CPU skinning keeps geometry readable for picking and future fitted layers.
    // Joint matrices are evaluated in model space, independent of world yaw.
    function deform() {
      const position=geometry.attributes.position;
      shadow.scale.set(1+(p.build-1)*0.5,0.62,1);
      if (gait===0) {
        position.array.set(rest);
        position.needsUpdate=true;
        body.position.y=0;
        updateNormals(geometry);
        return;
      }
      root.updateWorldMatrix(true,true);
      inverseRoot.copy(root.matrixWorld).invert();
      joints.forEach((joint,i)=>matrices[i].multiplyMatrices(inverseRoot,joint.matrixWorld).multiply(inverseBind[i]));
      const output=position.array;
      let floor=Infinity;
      for (let i=0;i<rest.length;i+=3) {
        const x=rest[i],y=rest[i+1],z=rest[i+2];
        const a=matrices[weights[i]].elements,b=matrices[weights[i+1]].elements,t=weights[i+2];
        for (let k=0;k<3;k++) output[i+k]=mix(
          a[k]*x+a[k+4]*y+a[k+8]*z+a[k+12],b[k]*x+b[k+4]*y+b[k+8]*z+b[k+12],t);
        floor=Math.min(floor,output[i+1]);
      }
      const lift=-floor+(worldView?0.014:0.044)*running*gait*Math.max(0,Math.cos(phase*2));
      body.position.y=lift;
      named.Hips.position.y+=lift;
      position.needsUpdate=true;
      updateNormals(geometry);
    }
    function pose() {
      const swing=Math.sin(phase)*gait;
      named.Hips.position.copy(anchors[0]);
      named.Hips.rotation.set(0,-swing*0.08,swing*0.035);
      named.Spine.rotation.set(running*gait*0.12,swing*0.07,-swing*0.03);
      named.Chest.rotation.y=swing*0.13;
      named.Neck.rotation.x=-0.09*running*gait;
      named.Head.rotation.set(-0.03*running*gait,-swing*0.10,-swing*0.015);
      for (const sign of [1,-1]) {
        const i=sign===1?5:11;
        const stride=swing*sign, recovery=Math.max(0,Math.cos(phase)*sign)*gait;
        const bend=0.08*gait+recovery*(0.48+running*(worldView?0.48:0.71));
        joints[i].rotation.set(stride*(0.42+0.33*running),0,-sign*0.205*gait);
        joints[i+1].rotation.x=-gait*(0.18+running*0.66)-Math.max(0,stride)*0.12;
        joints[i+2].rotation.x=0.06*stride;
        joints[i+3].rotation.set(-stride*(0.46+running*(worldView?0.08:0.29))-bend*0.5,0,-sign*0.063*gait);
        joints[i+4].rotation.x=bend;
        joints[i+5].rotation.x=stride*(0.36+running*(worldView?0.06:0.21))-bend*0.27;
      }
      deform();
      wardrobe.pose(gait===0 ? null : matrices,body.position.y,stride(),knee());
      standing=gait===0;
    }
    setParameters(initial);
    return {
      root, body, garments:wardrobe.meshes, joints:named, setParameters, isStanding:()=>standing,
      getParameters:()=>({...p}), getMetrics:()=>({...metrics}),
      getRestPositions:()=>rest.slice(),
      update(dt,time,speed=0) {
        if (speed===0 && standing) return;
        gait=THREE.MathUtils.damp(gait,Math.min(1,speed/2.15),14,dt);
        if (speed===0 && gait<0.001) gait=0;
        running=THREE.MathUtils.damp(running,smooth(2.2,4.1,speed),12,dt);
        phase+=dt*(7.4+running*3.5)*Math.min(speed/2.15,1.12);
        pose();
      },
      dispose(){
        wardrobe.dispose();
        geometry.dispose(); material.dispose();
        shadow.geometry.dispose(); shadow.material.map.dispose(); shadow.material.dispose();
        root.removeFromParent();
      },
    };
  }
  Guest.createCharacter=createCharacter;
})();
