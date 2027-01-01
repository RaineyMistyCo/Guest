(() => {
  "use strict";
  const G=GuestLang,T=THREE, rad=Math.PI/180;
  function viewer(canvas,island=false) {
    const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFSoftShadowMap;
    const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.05,4000);
    const sun=new T.DirectionalLight("#fff0d2",2.15);
    sun.castShadow=true;
    sun.shadow.mapSize.set(1536,1536);
    sun.shadow.normalBias=.025;
    sun.shadow.bias=-.00055;
    scene.add(sun,sun.target,new T.HemisphereLight("#fff9ec","#ffe3cd",1.87));
    const target=new T.Vector3();
    let picked=null,localAxes;
    let yaw,pitch,zoom,span,aspect=1,clear,pieces=[],parts=[],selected=null;
    let centerOffset=0,usable=1,grid;
    let pending=false;
    function paint(){
      if(!pending)requestAnimationFrame(()=>{
        pending=false;
        renderer.render(scene,camera);
        if(!island)G.guides(camera,pieces,selected,picked,localAxes);
      });
      pending=true;
    }
    function project() {
      const r=span/zoom/2,dx=Math.cos(pitch)*Math.sin(yaw),dz=Math.cos(pitch)*Math.cos(yaw);
      camera.position.set(dx,Math.sin(pitch),dz).multiplyScalar(1600).add(target);
      camera.lookAt(target);
      camera.top=r*(1-centerOffset);camera.bottom=-r*(1+centerOffset);
      camera.left=-r*aspect;camera.right=r*aspect;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      paint();
    }
    function frame(){
      yaw=(island?0:28)*rad;
      pitch=(island?45:28)*rad;
      zoom=1;
      const {size:[w,h,d],center}=G.bounds(parts);
      if(island){
        target.set(0,.34,0);
        span=Math.max(21.3,25.2/aspect);
      }else{
        target.set(...center);
        const visible=Math.max(3.1,(h*.91+(d*.9+w*.48)*.47)*1.08);
        span=Math.max(visible/usable,(w*.9+d*.48)*1.18/aspect);
      }
      const range=island?18:Math.max(5,w,h,d)*1.2;
      Object.assign(sun.shadow.camera,{left:-range,right:range,top:range,bottom:-range,far:range*7});
      sun.shadow.camera.updateProjectionMatrix();
      sun.target.position.copy(target);
      sun.position.set(-1.1,2,1.15).multiplyScalar(range).add(target);
      project();
    }
    function resize(){
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w||!h)return;
      aspect=w/h;
      if(!island) {
        usable=Math.max(.55,1-98/h);
      }
      renderer.setPixelRatio(Math.min(2,devicePixelRatio));
      renderer.setSize(w,h,false);
      frame();
    }
    if(island)G.addOcean(scene,paint);
    else {
      // The origin stays fixed while the camera moves.
      const tile=document.createElement("canvas");
      tile.width=tile.height=256;
      const ctx=tile.getContext("2d");
      ctx.fillStyle="#e3f0e8";ctx.fillRect(0,0,256,256);
      for(let i=0;i<256;i+=64) {
        ctx.fillStyle=i?"#d9e9df":"#cddfd5";
        ctx.fillRect(i,0,2,256);ctx.fillRect(0,i,256,2);
      }
      const map=new T.CanvasTexture(tile);
      map.colorSpace=T.SRGBColorSpace;
      map.wrapS=map.wrapT=1000;
      map.repeat.set(600,600);
      grid=new T.Mesh(new T.PlaneGeometry(1200,1200),new T.MeshStandardMaterial({map,color:"#e0f1ef",side:2}));
      grid.rotation.x=-Math.PI/2;
      grid.position.y=-.012;
      grid.receiveShadow=true;
      scene.add(grid);
      scene.background=new T.Color("#d8ebe4");
    }
    function axes(part){localAxes=part;paint();}
    function set(next,root=null,fit=false) {
      localAxes=null;
      parts=next;selected=root;
      if(grid)grid.position.y=Math.min(0,G.bounds(parts).min[1])-.012;
      clear?.();
      clear=G.draw(scene,parts,root);
      pieces=parts.map(p=>({p,inverse:G.matrix(p.m).invert()}));
      if(fit)frame();
      paint();
    }
    function ray(e){
      const rect=canvas.getBoundingClientRect();
      const point=new T.Vector3((e.clientX-rect.left)*2/rect.width-1,1-2*(e.clientY-rect.top)/rect.height,-1);
      return [point.unproject(camera),camera.getWorldDirection(new T.Vector3())];
    }
    function ground(e){
      const [o,v]=ray(e);
      return o.addScaledVector(v,-o.y/v.y);
    }
    function pick(e) {
      const [o,v]=ray(e);
      let near=Infinity,hit=null;
      for(const {p,inverse} of pieces){
        const a=o.clone().applyMatrix4(inverse);
        const b=o.clone().add(v).applyMatrix4(inverse).sub(a);
        let low=0,high=near;
        for(let j=0;j<3;j++){
          const x=a.getComponent(j),s=b.getComponent(j)||1e-14;
          const min=j===1?0:-p.dims[j]/2;
          const left=(min-x)/s,right=(min+p.dims[j]-x)/s;
          low=Math.max(low,Math.min(left,right));high=Math.min(high,Math.max(left,right));
        }
        if(low>high||low>=near)continue;
        if(p.profile){
          // Intersect the actual sawn faces, including notches next to windows.
          for(const poly of p.profile){
            let from=low,to=high;
            for(let i=0;i<poly.length;i++){
              const [x,y]=poly[i],[u,v]=poly[(i+1)%poly.length];
              const dist=(u-x)*(a.y-y)-(v-y)*(a.x-x),speed=(u-x)*b.y-(v-y)*b.x;
              if(Math.abs(speed)<1e-12){if(dist<0){to=-1;break;}}
              else if(speed>0)from=Math.max(from,-dist/speed);
              else to=Math.min(to,-dist/speed);
            }
            if(from<=to&&from<near){near=from;hit=p;}
          }
        }else {near=low;hit=p;}
      }
      return hit;
    }
    const events={};
    let drag,pinch;
    const fingers=new Map();
    function changeZoom(factor){
      zoom=Math.max(.24,Math.min(7,factor*zoom));project();
    }
    canvas.addEventListener("wheel",e=>{
      e.preventDefault();changeZoom(Math.exp(-e.deltaY*.0014));
    },{passive:false});
    canvas.addEventListener("contextmenu",e=>e.preventDefault());
    const distance=()=>{
      const [a,b]=[...fingers.values()];
      return Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY));
    };
    canvas.addEventListener("pointerdown",e=>{
      canvas.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId,e);
      if(fingers.size>1){pinch=distance();if(drag?.moving)events.end?.();drag=null;return;}
      const part=pick(e);
      drag={x:e.clientX,y:e.clientY,part,point:ground(e),yaw,pitch,pan:e.shiftKey||e.button===2};
      drag.move=!drag.pan&&events.canMove?.(part,e);
    });
    canvas.addEventListener("pointermove",e=>{
      if(!fingers.has(e.pointerId))return;
      fingers.set(e.pointerId,e);
      if(fingers.size>=2){
        const next=distance();changeZoom(next/pinch);pinch=next;return;
      }
      if(!drag)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!drag.moving&&Math.hypot(dx,dy)<4)return;
      drag.moving=true;
      if(drag.pan) {
        target.add(drag.point.clone().sub(ground(e)));project();
      } else if(drag.move){
        events.drag?.(ground(e).sub(drag.point),e);
      } else {
        yaw=drag.yaw-dx*.009;
        pitch=Math.max(.15,Math.min(1.56,drag.pitch+dy*.008));project();
      }
    });
    const release=e=>{
      if(!fingers.delete(e.pointerId))return;
      if(drag?.moving&&drag.move)events.end?.();
      else if(drag&&!drag.moving&&e.type==="pointerup"&&!drag.pan){
        picked=drag.part;
        events.select?.(drag.part,drag.point);paint();
      }
      drag=null;
    };
    for(const name of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(name,release);
    const observer=new ResizeObserver(resize);
    observer.observe(canvas);
    canvas.addEventListener("webglcontextrestored",resize);
    resize();
    return {events,set,scene,frame,paint,ground,zoom:changeZoom,top(){pitch=1.569;yaw=0;project();},
      focus(x,y,z){target.set(x,y,z);project();},
      axes,
      select(root){if(root!==selected){selected=root;clear?.mark(root);paint();}}
    };
  }
  G.viewer=viewer;
  // Share one small off-screen renderer across hovers. Snapshot the actual
  // model, including holes and curved stock, without moving the main camera.
  let thumbnailRenderer;
  G.thumbnail=parts=>{
    if(!parts.length||parts.length>2500)return;
    const renderer=thumbnailRenderer??=new T.WebGLRenderer({alpha:true,antialias:true});
    renderer.setSize(360,212,false);
    const scene=new T.Scene(),sun=new T.DirectionalLight("#fff4df",2.2);
    sun.position.set(3,7,4);scene.add(sun,new T.HemisphereLight("#fffdec","#eee3cc",1.9));
    const clear=G.draw(scene,parts);
    try{
      const {center,size}=G.bounds(parts),r=Math.max(.1,Math.hypot(...size)*.55);
      const camera=new T.OrthographicCamera(-1.7*r,1.7*r,r,-r,.001,r*10);
      camera.position.set(...center).addScaledVector(new T.Vector3(.85,1,1.5),r*2);
      camera.lookAt(...center);renderer.render(scene,camera);
      return renderer.domElement.toDataURL();
    }finally{clear();}
  };
})();
