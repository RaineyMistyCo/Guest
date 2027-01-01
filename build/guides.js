/* Camera-space orientation and local dimensions for the selected board. */
(() => {
  "use strict";
  const G=GuestLang;
  G.guides=function(camera,pieces,selected,picked,localAxes){
    const canvas=document.getElementById("axes");
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,devicePixelRatio);
    if(!w||!h)return;
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    }
    const ctx=canvas.getContext("2d");
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    const small=w<530||h<440,colors=["#c64c36","#24774a","#306bac"];
    const names=["宽","高","深"],radius=small?25:35;
    const cx=small?50:68,cy=small?98:132;
    ctx.font="bold "+(small?11:12)+"px system-ui";ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.lineCap="round";
    function line([x,y],[u,v],color,size=2){
      ctx.strokeStyle=color;ctx.lineWidth=size;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();
    }
    function label(x,y,text,color){
      const width=ctx.measureText(text).width+10;
      x=Math.max(width/2,Math.min(w-width/2,x));
      y=Math.max(11,Math.min(h-11,y));
      ctx.fillStyle="#fffdf5ef";ctx.beginPath();ctx.roundRect(x-width/2,y-10,width,20,9);ctx.fill();
      ctx.fillStyle=color;ctx.fillText(text,x,y);
    }
    const e=camera.matrixWorld.elements;
    const tips=[];
    for(let i=0;i<3;i++){
      const dx=e[i]*radius,dy=-e[i+4]*radius;
      line([cx-dx*.45,cy-dy*.45],[cx,cy],"#ffffffbb");
      line([cx,cy],[cx+dx,cy+dy],colors[i],2.5);
      let x=cx+dx*1.32,y=cy+dy*1.32;
      if(tips.some(([u,v])=>Math.abs(u-x)<34&&Math.abs(v-y)<20))y+=22;
      tips.push([x,y]);
    }
    tips.forEach(([x,y],i)=>label(x,y,"XYZ"[i]+" "+names[i],colors[i]));
    if(!small)label(cx,cy+65,"右手系","#537469");
    if(localAxes){
      const matrix=G.matrix(localAxes.m);
      const screen=p=>{
        const v=new THREE.Vector3(...p).applyMatrix4(matrix).project(camera);
        return [(1+v.x)*w/2,(1-v.y)*h/2];
      };
      const center=[0,localAxes.dims[1]/2,0],a=screen(center);
      for(let i=0;i<3;i++){
        const end=center.slice();end[i]++;
        const b=screen(end),x=b[0]-a[0],y=b[1]-a[1],k=radius/Math.max(1,Math.hypot(x,y));
        line(a,[a[0]+k*x,a[1]+k*y],"white",5);
        line(a,[a[0]+k*x,a[1]+k*y],colors[i],3);
        label(a[0]+k*x*1.35,a[1]+k*y*1.35,"XYZ"[i],colors[i]);
      }
      return;
    }
    const chosen=pieces.filter(p=>selected instanceof Set?selected.has(p.p):p.p.root===selected);
    const part=chosen.find(p=>p.p===picked)?.p||(chosen.length===1&&chosen[0].p);
    if(!part||!["木板","玻璃","砖","瓦片","土"].includes(part.name))return;
    const m=G.matrix(part.m);
    const project=p=>{
      const v=new THREE.Vector3(...p).applyMatrix4(m).project(camera);
      return [(1+v.x)*w/2,(1-v.y)*h/2];
    };
    const dims=part.dims,center=[0,dims[1]/2,0],middle=project(center);
    const used=tips.slice();
    // Choose an outward-facing projected edge, reserving space for each label.
    for(let i=0;i<3;i++){
      let best;
      for(const a of [-1,1])for(const b of [-1,1]){
        const j=(i+1)%3,k=(i+2)%3;
        const p=center.slice();p[j]+=a*dims[j]/2;p[k]+=b*dims[k]/2;
        const [u,v]=project(p);
        p[i]-=dims[i]/2;const start=project(p);
        p[i]+=dims[i];const end=project(p);
        const dx=end[0]-start[0],dy=end[1]-start[1],len=Math.hypot(dx,dy);
        const sign=(u-middle[0])*dy-(v-middle[1])*dx>0?1:-1;
        const nx=len>1?sign*dy/len:1,ny=len>1?-sign*dx/len:0;
        const x=u+nx*32,y=v+ny*32;
        const penalty=used.some(([a,b])=>Math.abs(a-x)<76&&Math.abs(b-y)<28)?1000:0;
        const score=nx*(u-middle[0])+ny*(v-middle[1])-penalty-(x<40||x>w-40||y<65||y>h-95?500:0);
        if(!best||score>best.score)best={x,y,start,end,u,v,score};
      }
      const {x,y,start,end,u,v}=best;
      used.push([x,y]);line(start,end,colors[i],2);line([u,v],[x,y],colors[i],1);
      const scale=Math.hypot(part.m[i],part.m[i+4],part.m[i+8]);
      label(x,y,names[i]+" "+Math.round(dims[i]*scale*100)+" cm",colors[i]);
    }
  };
})();
