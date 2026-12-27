(() => {
  "use strict";
  const {Guest,THREE}=window;
  const {sin,cos,PI,abs,min,max,hypot}=Math;
  const tau=PI*2;
  const {terrain,ground,constrain,makeGround,bank,edge,bridges,river,width}=Guest.island;
  const {Scenery}=Guest;
  const cream="#fff1cc",wood="#975736",oak="#bf7950",honey="#e7ab64",teal="#397a78";
  function createWorld(scene) {
    const root=new THREE.Group();
    root.name="Windmill island";
    scene.add(root);
    const random=Guest.seededRandom(Guest.WORLD.seed);
    const pick=arr=>arr[Math.floor(random()*arr.length)];
    const {shadow,oval,onPath}=makeGround(root,random);
    const obstacles=[],canopies=[],batches=new Map();
    const obstacle=(x,z,radius)=>obstacles.push({x,z,radius});
    function zone(x,z) {
      const key=Math.floor(x/6)+":"+Math.floor(z/6);
      if(!batches.has(key))batches.set(key,new Scenery());
      return batches.get(key);
    }
    function occluder(obj,x,z,r,h) {
      // Use the alpha shader from the first draw, including at full opacity.
      obj.material.transparent=true;
      canopies.push({obj,x,z,r,h,alpha:1});
    }
    function clear(x,z,r=0.1) {
      return bank(x,z)>r+0.54 && edge(x,z)>r+0.9 && !onPath(x,z) &&
        !obstacles.some(o=>(x-o.x)**2+(z-o.z)**2<(o.radius+r)**2);
    }
    // Warm plaster mill with a tiled bell roof, recessed arched door and
    // four cloth sails. Only the sail assembly needs a changing transform.
    function windmill(x,z) {
      const mill=new Scenery(),base=terrain(x,z)-0.035;
      const at=(y)=>base+y;
      obstacle(x,z,1.52);
      shadow(x+0.85,z-0.75,3.4,2.45,0.36,-0.52);
      shadow(x,z,2.10,2.06,0.59);
      mill.lathe("#f9dea3",x,base,z,[[-0.13,0],[-0.12,1.56],[0.18,1.57],[0.51,1.47],[2.76,1.19],[2.95,1.20],[2.95,0]],32);
      for(let i=0;i<21;i++){
        const a=tau*i/21;
        mill.puff(i%3?"#bf9271":"#d3ae84",x+sin(a)*1.46,at(0.18),z+cos(a)*1.46,0.26,0.22,0.18,0,8,a);
      }
      mill.lathe(wood,x,base,z,[[2.45,1.245],[2.46,1.29],[2.58,1.29],[2.60,1.22]],32);
      mill.lathe("#86402c",x,base,z,[[2.82,0],[2.82,1.45],[2.94,1.62],[3.02,1.57],[3.03,0]],32);
      for(let j=0;j<4;j++){
        const a=2.97+j*0.34,r=1.63-j*0.35;
        mill.lathe(["#cc4e39","#dc563f","#e56747","#f0784b"][j],x,base,z,
          [[a-0.04,r-0.14],[a,r],[a+0.09,r-0.015],[a+0.40,r-0.48],[a+0.41,0]],32);
      }
      mill.pole(wood,x,at(4.57),z,0.062,0.69);
      mill.puff("#ffb63d",x,at(4.40),z,0.14);
      mill.block("#ee6949",x+0.30,at(4.77),z,0.60,0.27,0.052,0,-0.10);
      mill.puff(cream,x,at(4.98),z,0.083);
      for(const [w,d,color] of [[1.12,1.44,wood],[0.90,1.55,teal]]){
        mill.block(color,x,at(0.55),z+d,w,1.1,0.17);
        mill.puff(color,x,at(1.08),z+d,w/2,w/2,0.108,0,18);
      }
      for(let i=-2;i<=2;i++)mill.block("#2a6564",x+i*0.175,at(0.62),z+1.643,0.016,0.98,0.02);
      mill.puff(cream,x,at(1.13),z+1.667,0.225,0.225,0.045,0,16);
      mill.puff("#654530",x,at(1.13),z+1.7,0.163,0.163,0.035);
      for (const rot of [0,PI/2])mill.block(cream,x,at(1.13),z+1.74,0.026,0.34,0.025,0,rot);
      mill.puff("#ffbd4b",x+0.31,at(0.61),z+1.71,0.066);
      mill.block("#d6aa7c",x,at(0.05),z+1.75,1.38,0.16,0.48);
      for (const side of [-1,1]){
        for(let j=0;j<2;j++){
          const a=side*(j?1.67:0.87),dx=sin(a),dz=cos(a);
          const panel=(r,w,h,c,dy=0)=>mill.block(c,x+dx*r,at(1.27+dy),z+dz*r,w,h,0.12,a);
          panel(1.385,0.71,0.91,wood);panel(1.46,0.56,0.76,"#567b80");
          panel(1.53,0.60,0.056,cream);panel(1.54,0.048,0.77,cream);
          panel(1.53,0.85,0.10,honey,-0.46);
        }
      }
      const sails=new Scenery();
      for(let j=0;j<4;j++){
        const a=PI*j/2;
        const beam=(u,v,w,h,d,c,depth=0)=>sails.block(c,u*cos(a)-v*sin(a),v*cos(a)+u*sin(a),depth,w,h,d,0,a);
        beam(0,0.87,0.088,1.87,0.1,wood,0.02);
        beam(0.218,1.14,0.39,1.30,0.054,cream);
        beam(0.427,1.14,0.044,1.42,0.075,oak);
        for(let k=0;k<5;k++)beam(0.214,0.49+k*0.326,0.50,0.036,0.087,k===0||k===4?oak:"#e6b77d",0.015);
      }
      sails.puff(wood,0,0,0.08,0.28,0.28,0.19,0,16);
      sails.puff("#ffc45e",0,0,0.21,0.19,0.19,0.15,0,14);
      const rotor=sails.build(root,"Linen sails");
      rotor.position.set(x,at(3.03),z+1.85);
      const wall=mill.build(root,"Windmill");
      occluder(wall,x,z+1.35,1.73,5.55);
      occluder(rotor,x,z+1.35,1.73,5.55);
      return rotor;
    }
    const rotor=windmill(4.55,-1.87);

    function bridge(b) {
      const {x,z,span}=b,q=zone(x,z);
      shadow(x+0.16,z+0.14,span+0.5,1.65,0.49,0,"25,90,97");
      for(let i=-7;i<=7;i++){
        const f=i/7.5, y=ground(x+span*f,z),angle=Math.atan(-0.49*f/span);
        q.block(i%3?"#d4965c":"#e8ae71",x+span*f,y-0.075,z,span/7.75,0.15,2.06,0,angle);
        for(const dir of [-1,1]) {
          q.block(wood,x+span*f,y-0.21,z+dir*0.92,span/7.38,0.24,0.13,0,angle);
          if(i%2===0)q.puff(wood,x+span*f,y+0.008,z+dir*0.78,0.031,0.016,0.031,0,6);
        }
      }
      for (const dir of [-1,1])for(let i=-2;i<=2;i++) {
        const tx=x+span*i*0.45,y=ground(tx,z);
        q.pole(wood,tx,y+0.11,z+dir*0.94,0.098,1.12);
        q.pole(honey,tx,y+0.67,z+dir*0.94,0.111,0.11);
        if(i<2){
          const x2=tx+span*0.45,y2=ground(x2,z);
          q.block(oak,(tx+x2)/2,(y+y2)/2+0.48,z+dir*0.94,span*0.46,0.092,0.106,0,Math.atan2(y2-y,x2-tx));
        }
      }
    }
    bridges.forEach(bridge);

    function fence(x,z,n,a=0) {
      const q=zone(x,z);
      for(let i=0;i<=n;i++){
        const tx=x+cos(a)*i,tz=z-sin(a)*i,ty=terrain(tx,tz);
        q.block("#cc915c",tx,ty+0.4,tz,0.155,0.84,0.155,a);
        q.puff("#f7cf8e",tx,ty+0.83,tz,0.125,0.069,0.12,0,7);
        obstacle(tx,tz,0.11);
        shadow(tx+0.10,tz-0.12,0.31,0.24,0.34);
        if(i<n){
          const mx=tx+0.5*cos(a),mz=tz-0.5*sin(a);
          for(const h of [0.27,0.59]) q.block("#e7b673",mx,terrain(mx,mz)+h,mz,1.04,0.112,0.082,a);
          obstacle(mx,mz,0.24);
        }
      }
    }
    fence(1.6,-0.16,2,0.18);fence(5.65,-0.22,2,-0.22);
    fence(-9.3,3.4,2,0.16);fence(4.45,5.41,4,-0.14);
    fence(-3.2,-5.3,2,-0.22);fence(5.3,-8.5,3,-0.11);
    function tree(x,z,s,style) {
      const y=terrain(x,z),q=new Scenery();
      const pink=style==="blossom",fir=style==="fir", gold=style==="gold";
      const colors=pink?["#f28e86","#ffaca0","#ffb4ae","#ffd1bf"]:gold?["#e19639","#f3b744","#f6c94d","#ffdf80"]:["#499765","#61ae62","#84c05c","#afd75d"];
      shadow(x+s*0.79,z-s*0.65,2.22*s,1.50*s,0.43,-0.57);
      shadow(x,z,0.85*s,0.72*s,0.48);
      q.pole("#915237",x,y+s*0.97,z,s*0.22,2.04*s);
      for(const t of [-1,1])q.pole("#995437",x+0.28*t*s,y+1.39*s,z,0.122*s,0.95*s,-0.69*t);
      if(fir){
        for(let j=0;j<3;j++){
          const k=(1-j*0.185)*s;
          const profile=[[0,0],[0.04,0.82],[0.15,1],[0.32,0.96],[1.14,0.37],[1.58,0.20],[1.67,0]];
          q.lathe(["#2e8066","#3b9d73","#68b477"][j],x,y+(0.7+j*0.82)*s,z,profile.map(([v,r])=>[v*k*1.11,r*k*1.23]),12);
        }
      } else {
        for (const [dx,h,dz,r,i] of [[0,2.08,0,1.26,0],[-0.7,2.37,0.05,0.86,1],[0.69,2.39,0.1,0.91,1],[0.02,2.32,0.59,0.87,2],[-0.14,2.99,-0.08,1.05,2],[0.44,2.94,0.32,0.64,2],[-0.46,3.29,0.16,0.57,2]]){
          const aspect=gold?0.86:pink?1.06:1;
          q.puff(colors[i],x+dx*s*aspect,y+h*s,z+dz*s,r*s*aspect,r*s*0.89,r*s,0,11);
        }
        for(let j=0;j<19;j++){
          const a=random()*tau,h=random()*0.97+2.14,r=1.28-(h-2.5)*0.41;
          q.puff(pink?pick(["#fff2cf","#ffe1d1","#fc8582"]):colors[3],x+r*s*sin(a),y+h*s,z+r*s*cos(a),s*0.095,s*0.066,s*0.071,a,6);
        }
        // A handful of fruit or blossom clusters sit on the outer lobes.
        for(const [dx,dy,dz] of [[-1.12,2.46,0.76],[-0.56,2.91,1.00],[0.20,2.48,1.42],[0.91,2.74,0.93],[0.29,3.61,0.62],[-0.38,2.06,1.35]]) {
          const px=x+dx*s*(gold?0.86:1),py=y+dy*s,pz=z+dz*s;
          if(pink){
            for(let k=0;k<5;k++){
              const a=k*tau/5;
              q.puff("#ffe6d2",px+0.08*s*cos(a),py+0.057*s*sin(a),pz-0.057*s*sin(a),0.071*s,0.060*s,0.068*s,0,6);
            }
            q.puff("#ffbc63",px,py+0.04*s,pz+0.04*s,0.058*s,0.057*s,0.056*s,0,6);
          }else{
            q.puff(gold?"#ff8051":"#ff973d",px,py,pz,0.156*s,0.15*s,0.16*s,0,8);
            q.puff("#507f49",px+0.07*s,py+0.145*s,pz,0.102*s,0.044*s,0.06*s,0.49,7);
          }
        }
        if(pink)for(let j=0;j<48;j++)oval(x+random()*3.6-1.8,z+random()*3.5-1.75,0.065,0.04,pick(["#ffe2ce","#ffbab0"]),random()*3);
      }
      obstacle(x,z,s*0.32);
      occluder(q.build(root,"Orchard"),x,z+0.38,1.45*s,4.2*s);
    }
    for(const spec of [
      [-2.66,-2.52,1.08,"blossom"],[-7.95,-2.98,0.99,"fir"],[-9.2,-4.55,1.23,"fir"],
      [-8.68,5.95,1.12,"blossom"],[7.98,4.84,1.17,"leaf"],[8.43,-2.63,0.93,"fir"],
      [7.16,-4.57,1.13,"fir"],[2.15,-6.59,1.02,"leaf"],[-2.21,7.37,0.95,"gold"],
      [-1.9,-9.97,0.90,"fir"],[0.45,-11.4,1.24,"fir"],[3.06,-11,1.01,"gold"],
      [8.19,-9.46,0.96,"leaf"],[11.65,-3.48,1.25,"blossom"],[12.06,0.54,0.86,"fir"],
      [10.32,6.54,1.05,"fir"],[6.91,9.21,1.19,"blossom"],[-1.23,11.16,0.74,"leaf"],
      [-7.71,8.69,1.12,"fir"],[-11.89,3.86,0.94,"gold"],[-12.05,-1.7,1.12,"leaf"],
      [-7.75,-9.67,0.82,"blossom"],[0.76,-7.84,0.66,"fir"]
    ]) tree(...spec);


    function shrub(x,z,r) {
      const y=terrain(x,z),q=zone(x,z);
      shadow(x+0.1,z-0.1,r*1.7,r*1.14,0.39);
      for(const side of [0,1,-1]){
        const size=(side===0?0.75:0.54)*r;
        q.puff(side===0?"#569e5f":side===1?"#87bd51":"#71b756",x+r*side*0.65,y+size*0.44,z+abs(side)*0.15,size,size*0.92,size,0,8);
      }
      if(r>0.48)obstacle(x,z,r*0.61);
    }
    function rock(x,z,r){
      const y=terrain(x,z),q=zone(x,z);
      shadow(x,z,1.27*r,1.06*r,0.42);
      q.puff(pick(["#a5ae99","#bec2ab","#bfb49f"]),x,y+0.16*r,z,r,r*0.64,r*0.81,random()*0.5,8);
      if(r>0.51)obstacle(x,z,r*0.79);
    }
    for(const [x,z,r] of [[-2.2,-1.3,0.73],[-1.25,-2,0.49],[1.88,-0.66,0.62],[6.6,-0.88,0.91],
      [5.98,-0.46,0.47],[7.46,4.3,0.8],[6.53,4.27,0.48],[-7.4,-1.32,0.81],[-8.4,-1.65,0.53],
      [-2.56,4.46,0.6],[-2.96,5.08,0.52],[2.23,-5.42,0.57]])shrub(x,z,r);
    for(let i=0;i<105;i++){
      const x=29*(random()-0.5),z=29*(random()-0.5);
      if(!clear(x,z,0.88)||hypot(x,z-1.4)<4.9)continue;
      (i%4?shrub:rock)(x,z,0.36+random()*0.50);
    }
    for(let i=0;i<66;i++){
      const z=random()*25-12.5,side=i%2?1:-1,x=river(z)+side*(width(z)+random()*0.24);
      if(edge(x,z)<0.2||bridges.some(b=>abs(z-b.z)<1.5))continue;
      rock(x,z,0.11+random()*0.29);
    }

    function flower(x,z,s,c){
      const q=zone(x,z),y=terrain(x,z);
      shadow(x+0.03,z-0.04,s*0.19,s*0.14,0.24);
      q.puff("#518e45",x-0.062*s,y+0.09*s,z,0.06*s,0.14*s,0.049*s,0.71,5);
      q.puff("#5da348",x+0.058*s,y+0.115*s,z,0.052*s,0.149*s,0.045*s,-0.54,5);
      for(let i=0;i<5;i++){
        const a=i*tau/5;
        q.puff(c,x+sin(a)*s*0.076,y+(0.251-0.03*cos(a))*s,z+cos(a)*0.075*s,s*0.067,s*0.04,s*0.081,0,5,a);
      }
      q.puff("#f9ae27",x,y+0.277*s,z,0.06*s,0.046*s,0.06*s,0,6);
    }
    const beds=[[-2.05,0.08,10],[-1.74,3.9,12],[2.8,3.59,12],[2.75,0.13,8],[6.9,0.2,11],[-7.8,3,14],[5.2,4.8,9],[2.2,-4.4,10],[-1.4,-4.8,8]];
    for(let i=0;i<46;i++){
      const x=random()*26-13,z=random()*26-13;
      if(clear(x,z,0.6))beds.push([x,z,6]);
    }
    for(const [bx,bz,count] of beds){
      const c=pick(["#fff8e5","#ffcf43","#ff8360","#fdf7ef","#fc94ae"]);
      for(let j=0;j<count;j++){
        const x=bx+(random()-0.5)*1.93,z=bz+(random()-0.5)*1.01;
        if(clear(x,z,0.04))flower(x,z,0.74+0.47*random(),random()<0.3?cream:c);
      }
    }
    // Lavender rows in the fenced garden.
    for (let row=0;row<4;row++)for(let j=0;j<11;j++){
      const x=4.95+j*0.33+random()*0.07,z=6.09+row*0.51+0.18*sin(x);
      const q=zone(x,z),y=terrain(x,z);
      oval(x,z,0.21,0.26,"#7aaf65");
      for(let i=-1;i<=1;i++) {
        q.puff("#4b9963",x+i*0.092,y+0.19,z,0.08,0.32,0.09,-i*0.26,6);
        q.puff(i===0?"#ae82cc":"#9374c2",x+i*0.137,y+0.43+random()*0.15,z,0.09,0.23,0.094,-i*0.24,6);
      }
    }
    for(const [x,z] of [[-2.25,2.64],[1.22,-3.61],[6.69,1.93],[-8.85,-6.93]]){
      const y=terrain(x,z),q=zone(x,z);
      q.pole(wood,x,y+0.63,z,0.084,1.29);
      q.block(oak,x,y+1.1,z,1.03,0.36,0.13,0,-0.06);
      const dir=x>0?1:-1;
      for(const side of [-1,1])q.block(cream,x+dir*0.21,y+1.10+side*0.068,z+0.076,0.22,0.049,0.03,0,-dir*side*0.57);
      q.block(cream,x,y+1.1,z+0.077,0.54,0.05,0.03);
      shadow(x+0.13,z-0.14,0.44,0.28,0.3);obstacle(x,z,0.10);
    }
    const glints=new Scenery();
    for(let i=0;i<62;i++){
      const z=random()*25-12.5,x=river(z)+(random()-0.5)*width(z)*1.48;
      if(bridges.some(b=>abs(z-b.z)<1.3))continue;
      if (i%4===0) {
        const q=zone(x,z);
        q.puff("#559f67",x,-0.265,z,0.26,0.041,0.224,0,9);
        q.puff("#94c861",x+0.28,-0.265,z+0.26,0.179,0.035,0.14,0,8);
        if(i%8===0)for(let a=0;a<5;a++)
          q.puff("#ffb9c3",x+0.08*cos(a*1.257),-0.18,z+0.08*sin(a*1.257),0.085,0.091,0.097,0,6);
      }else{
        glints.block("#ddfff5",x,-0.272,z,0.18+random()*0.21,0.012,0.03);
        if(i%3===0)glints.block(cream,x,-0.27,z,0.032,0.01,0.19);
      }
    }
    const ripples=glints.build(root,"Ripples");
    for(const [name,q] of batches)q.build(root,"Garden "+name);
    // The island stays in world space. Opacity changes do not move trees.
    root.updateWorldMatrix(true,true);
    root.traverse(node=>{
      if(node===rotor || node===ripples)return;
      node.matrixAutoUpdate=false;
      node.matrixWorldAutoUpdate=false;
    });
    // The orthographic camera pans without rotating. Project static bounds
    // once, then move only the viewport. Thin garden patches fit a rectangle
    // much more tightly than the default bounding sphere.
    let patches, previousX, previousY, previousZ, previousWidth, previousHeight;
    function cull(camera) {
      const position=camera.position;
      if(position.x===previousX && position.y===previousY && position.z===previousZ &&
         previousWidth===camera.right && previousHeight===camera.top)return;
      previousX=position.x; previousY=position.y; previousZ=position.z;
      previousWidth=camera.right; previousHeight=camera.top;
      camera.updateMatrixWorld();
      const view=camera.matrixWorldInverse;
      if(!patches) {
        const basis=view.clone().setPosition(0,0,0);
        patches=[];
        for(const mesh of root.children) {
          if(mesh.matrixAutoUpdate || !mesh.isMesh)continue;
          const geometry=mesh.geometry;
          if(!geometry.boundingBox)geometry.computeBoundingBox();
          const box=geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld).applyMatrix4(basis);
          patches.push({mesh,box});
        }
      }
      const x=-view.elements[12], y=-view.elements[13];
      const left=x+camera.left-0.02, right=x+camera.right+0.02;
      const bottom=y+camera.bottom-0.02, top=y+camera.top+0.02;
      for(const {mesh,box} of patches) {
        mesh.visible=box.max.x>=left && box.min.x<=right && box.max.y>=bottom && box.min.y<=top;
      }
    }
    let lastX, lastZ, fading=false;
    // Depth test is retained when fading a tree in front of the player.
    function update(time,reduced,state,dt){
      rotor.rotation.z=reduced?0.48:0.48-time*0.42;
      ripples.position.x=reduced?0:0.16*sin(time*1.35);
      if(!fading && lastX===state.x && lastZ===state.z)return;
      lastX=state.x;
      lastZ=state.z;
      fading=false;
      for(const prop of canopies){
        const dz=prop.z-state.z;
        const front=dz>=-0.14 && dz<prop.h*1.23+0.35 && abs(state.x-prop.x)<prop.r+0.28;
        const target=front?0.12:1;
        if(prop.alpha===target)continue;
        prop.alpha=THREE.MathUtils.damp(prop.alpha,target,15,dt);
        if(abs(prop.alpha-target)<0.01)prop.alpha=target;
        else fading=true;
        const mat=prop.obj.material;
        mat.opacity=prop.alpha;
      }
    }
    return {root,obstacles,ground,constrain,update,cull};
  }
  Guest.createWorld=createWorld;
})();
