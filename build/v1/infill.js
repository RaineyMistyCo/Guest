/* Planar joinery. A frame is ordinary timber, including after a user moves it.
   The sweep below only reads the positions and sizes of the actual pieces. */
(() => {
  "use strict";
  const G=GuestLang, EPS=1e-7;
  const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
  const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
  const unit=a=>a.map(x=>x/Math.hypot(...a));
  const offset=(a,b,k)=>a.map((x,i)=>x+b[i]*k);
  const axes=p=>p.dims.map((d,i)=>[p.m[i],p.m[i+4],p.m[i+8]].map(v=>v*d));
  const center=p=>offset([p.m[3],p.m[7],p.m[11]],axes(p)[1],.5);
  const basis=(x,y,z,o)=>x.flatMap((v,i)=>[v,y[i],z[i],o[i]]);

  function frame(regular,a,b,rise,t,hue,fail){
    if(!G.swatches[hue])fail("梁的颜色不在调色板中");
    if(t<.01||t>3||b<=t||rise<0)fail("框架太小，请检查高度、起拱和梁厚");
    const points=[];
    if(regular){
      if(!Number.isInteger(a)||a<3||a>64)fail("多边框需要 3 到 64 条边");
      for(let i=0;i<a;i++){
        const angle=(2*i+1)*Math.PI/a;
        points.push([b*Math.sin(angle),-b*Math.cos(angle)]);
      }
    }else{
      if(a<=t)fail("框架宽度应大于梁厚");
      points.push([-a/2,t/2],[a/2,t/2],[a/2,b-t/2]);
      if(rise)points.push([0,b-t/2+rise]);
      points.push([-a/2,b-t/2]);
    }
    const beams=points.map(([x,y],i)=>{
      const [u,v]=points[(i+1)%points.length],len=Math.hypot(u-x,v-y);
      if(len<=t||len>100)fail("框边太短或太长，请调整尺寸或梁厚");
      const c=(u-x)/len,s=(v-y)/len;
      // Extend the timber past the joint so even the outer corners meet.
      const m=[c,-s,0,(x+u+s*t)/2, s,c,0,(y+v-c*t)/2, 0,0,1,0];
      const dims=[len+(regular?Math.tan(Math.PI/a):1)*t,t,t];
      return {name:"木板",dims,values:[...dims,hue],hue,m,weight:1};
    });
    return regular?G.transform(beams,G.shift(0,-G.bounds(beams).min[1],0)):beams;
  }

  function plane(beams,angle,fail){
    const dirs=beams.map(p=>{
      const sides=axes(p).sort((a,b)=>dot(b,b)-dot(a,a));
      if(Math.hypot(...sides[0])<EPS)fail("梁的长度太小");
      return unit(sides[0]);
    });
    let n=dirs.map(d=>cross(dirs[0],d)).sort((a,b)=>dot(b,b)-dot(a,a))[0];
    if(Math.hypot(...n)<EPS)fail("框架没有闭合，只有平行的梁");
    n=unit(n);
    const primary=n.map(Math.abs).indexOf(Math.max(...n.map(Math.abs)));
    if(n[primary]<0)n=n.map(x=>-x);
    const origin=center(beams[0]);
    beams.forEach((p,i)=>{
      if(Math.abs(dot(dirs[i],n))>EPS||Math.abs(dot(offset(center(p),origin,-1),n))>.001)
        fail("第 "+(i+1)+" 根梁不在同一平面，请对齐梁的中心");
    });
    const right=unit(cross(Math.abs(n[1])>.999?[0,0,-1]:[0,1,0],n));
    const up=cross(n,right),a=angle*Math.PI/180;
    const x=right.map((s,i)=>s*Math.cos(a)+up[i]*Math.sin(a)),y=cross(n,x);
    function outline(p,fixture=false){
      const o=center(p);
      const sides=axes(p);
      if(fixture){
        if(Math.abs(dot(offset(o,origin,-1),n))>Math.abs(dot(sides[2],n))/2+EPS||
           Math.abs(dot(unit(sides[2]),n))<1-EPS)fail("门窗应贴着框架，并与它平行");
        sides.pop();
      }else{
        const normal=sides.findIndex(d=>Math.abs(dot(unit(d),n))>1-EPS);
        if(normal<0)fail("梁的截面未对齐框架平面，请检查扭转或缩放");
        sides.splice(normal,1);
      }
      return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>{
        const p=offset(offset(offset(o,origin,-1),sides[0],i/2),sides[1],j/2);
        return [dot(x,p),dot(y,p)];
      });
    }
    return {m:basis(x,y,n,origin),outline};
  }

  // Vertical decomposition of the space between the beams. Every interval
  // endpoint is a *line*, not a sampled height. Slope cuts stay exact.
  const at=(edge,x)=>edge.y+edge.s*(x-edge.x);
  const flat=y=>({x:0,y,s:0});
  function edges(points){
    const list=[];
    points.forEach(([x,y],i)=>{
      const [u,v]=points[(i+1)%points.length];
      if(Math.abs(u-x)>EPS)list.push({x,y,s:(v-y)/(u-x),l:Math.min(x,u),r:Math.max(x,u)});
    });
    return list;
  }
  function intervals(polygons,x){
    const ranges=[];
    for(const polygon of polygons){
      const active=polygon.filter(e=>e.l<x&&e.r>x).sort((a,b)=>at(a,x)-at(b,x));
      if(active.length===2)ranges.push(active);
    }
    return ranges.sort(([a],[b])=>at(a,x)-at(b,x));
  }
  function root(span){
    while(span.parent){
      if(span.parent.parent)span.parent=span.parent.parent;
      span=span.parent;
    }
    return span;
  }
  function connect(a,b){
    const u=root(a),v=root(b);
    if(u!==v){v.parent=u;u.outside||=v.outside;}
  }
  function regions(shapes,cuts,charge,fail){
    const beams=shapes.map(edges),holes=cuts.map(edges),all=beams.concat(holes).flat();
    const marks=shapes.concat(cuts).flat().map(p=>p[0]);
    charge(all.length**2);
    for(let i=0;i<all.length;i++){
      const a=all[i];
      for(let j=0;j<i;j++){
        const b=all[j],l=Math.max(a.l,b.l),r=Math.min(a.r,b.r);
        if(r-l<=EPS||Math.abs(a.s-b.s)<1e-12)continue;
        const x=l+(at(b,l)-at(a,l))/(a.s-b.s);
        if(x>l&&x<r)marks.push(x);
      }
    }
    marks.sort((a,b)=>a-b);
    const xs=marks.filter((v,i)=>!i||v-marks[i-1]>EPS);
    const spans=[];
    let prev=[];
    charge(xs.length*all.length);
    for(let i=1;i<xs.length;i++){
      const l=xs[i-1],r=xs[i],x=(l+r)/2,next=[];
      let low=flat(-Infinity);
      const openings=intervals(holes,x);
      function gap(high,outside){
        const span={l,r,low,high,openings,outside:outside||i===1||i===xs.length-1};
        for(const p of prev){
          const overlap=Math.min(at(high,l),at(p.high,l))-Math.max(at(low,l),at(p.low,l));
          if(overlap>EPS)connect(p,span);
        }
        next.push(span);
        if(!outside)spans.push(span);
      }
      for(const [a,b] of intervals(beams,x)){
        if(at(a,x)>at(low,x)+EPS)gap(a,!Number.isFinite(low.y));
        if(at(b,x)>at(low,x))low=b;
      }
      gap(flat(Infinity),true);
      charge(prev.length*next.length);
      prev=next;
    }
    const groups=new Map();
    for(const span of spans){
      const region=root(span);
      if(region.outside)continue;
      if(!groups.has(region))groups.set(region,[]);
      groups.get(region).push(span);
    }
    if(!groups.size)fail("没有可填充的闭合面，请检查梁端是否有缺口或框内是否太窄");
    return [...groups.values()];
  }

  // Split by projected door/window outlines only after enclosure is proven.
  // A door cannot accidentally close a missing side of a frame.
  function subtract(span){
    const {l,r,high,openings}=span,x=(l+r)/2,keep=[];
    let low=span.low;
    for(const [a,b] of openings){
      if(at(a,x)>=at(high,x))break;
      if(at(a,x)>at(low,x)+EPS)keep.push({l,r,low,high:a});
      if(at(b,x)>at(low,x))low=b;
    }
    if(at(high,x)>at(low,x)+EPS)keep.push({l,r,low,high});
    return keep;
  }
  function clip(poly,y,sign){
    const out=[];
    poly.forEach((a,i)=>{
      const b=poly[(i+1)%poly.length];
      const inside=(a[1]-y)*sign>=0;
      if(inside)out.push(a);
      if(inside!==((b[1]-y)*sign>=0)){
        out.push([a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]),y]);
      }
    });
    return out;
  }
  const extent=(points,axis)=>{
    const vs=points.map(p=>p[axis]);
    return [Math.min(...vs),Math.max(...vs)];
  };
  function strip({low,high},l,r){
    return [[l,at(low,l)],[r,at(low,r)],[r,at(high,r)],[l,at(high,l)]];
  }

  // Fragments touching across a sweep boundary belong to the same physical
  // cut piece. A complete cut through a board produces two separate parts.
  function boards(region,stock,m,id,count,charge,fail){
    const points=region.flatMap(s=>strip(s,s.l,s.r));
    const [left,right]=extent(points,0),[bottom,top]=extent(points,1);
    const [length,thickness,width]=stock.name==="木板"?stock.dims:[top-bottom,stock.dims[2],right-left];
    const cols=Math.ceil((right-left-EPS)/width),rows=Math.ceil((top-bottom-EPS)/length);
    if(cols*rows>1800||cols<1||rows<1)fail("填充需要的板太多或框内太窄，请调整板宽、板长或框架尺寸");
    // Centre the layout so opposite edge boards are trimmed equally.
    const start=(left+right-cols*width)/2;
    const cells=new Map(),fragments=[];
    for(const span of region.flatMap(subtract)){
      const from=Math.max(0,Math.floor((span.l-start)/width));
      for(let col=from;col<cols&&start+col*width<span.r-EPS;col++){
        const l=Math.max(span.l,start+col*width),r=Math.min(span.r,start+(col+1)*width);
        if(r-l<=EPS)continue;
        const poly=strip(span,l,r);
        const [y0,y1]=extent(poly,1);
        for(let j=Math.max(0,Math.floor((y0-bottom)/length));j<rows&&bottom+j*length<y1-EPS;j++){
          const y=bottom+j*length;
          const shape=clip(clip(poly,y,1),y+length,-1);
          if(shape.length<3)continue;
          const key=col*rows+j;
          if(!cells.has(key))cells.set(key,[]);
          const pieces=cells.get(key);
          charge(pieces.length+1);
          const part={shape,l,r,col,j};
          const edge=(poly,x)=>extent(poly.filter(p=>Math.abs(p[0]-x)<EPS),1);
          const [a,b]=edge(shape,l);
          if(b-a>EPS)for(const prev of pieces){
            if(Math.abs(prev.r-l)>EPS)continue;
            const [u,v]=edge(prev.shape,l);
            if(Math.min(v,b)-Math.max(u,a)>EPS)connect(prev,part);
          }
          pieces.push(part);fragments.push(part);
        }
      }
    }
    const groups=new Map();
    for(const f of fragments){
      const piece=root(f);
      if(!groups.has(piece))groups.set(piece,[]);
      groups.get(piece).push(f.shape);
    }
    if(!groups.size)fail("门窗占满了可填充区域，请缩小门窗");
    return [...groups].map(([{col,j},polys])=>{
      const points=polys.flat(),[l,r]=extent(points,0),[b,t]=extent(points,1),cx=(l+r)/2;
      const profile=polys.map(poly=>poly.map(([x,y])=>[x-cx,y-b]));
      return {...stock,m:G.multiply(m,G.shift(cx,b,0)),dims:[r-l,t-b,thickness],profile,
        infill:{id,count,col,row:j},weight:Math.ceil(polys.length/8)};
    });
  }

  function infill(beams,stock,angle,region,fixtures,fail,charge){
    const previous=beams.filter(p=>p.infill);
    if(previous.length){
      if(beams.some(p=>!p.frame&&!p.infill&&!p.fixture))fail("请先完成一副框架的填充，再组合其他物件");
      if(fixtures.length)fail("请在第一次填充时一起放入门窗");
      fixtures=beams.filter(p=>p.fixture);
      beams=beams.filter(p=>p.frame);
    }
    if(beams.length<3)fail("填充需要至少三根梁围成闭合面");
    if(beams.length>80||fixtures.length>256)fail("一次填充最多用 80 根梁和 256 件门窗配件");
    if(beams.some(p=>!["木板","柱","砖"].includes(p.name)||p.bend||p.profile))
      fail("请选择同一平面上的直梁、柱或砖作为框架");
    const board=stock[0];
    if(stock.length!==1||!["木板","玻璃"].includes(board.name)||board.bend||board.profile||
       board.m.some((x,i)=>x!==G.shift()[i]))fail("填充材料需要一块未经移动或变形的木板或玻璃");
    const {m,outline}=plane(beams,angle,fail);
    const cuts=fixtures.filter(p=>p.name==="门"||p.name==="窗").map(p=>outline(p,true));
    const faces=regions(beams.map(p=>outline(p)),cuts,charge,fail);
    // Number the openings from left to right, then bottom to top, in the
    // unrotated frame. Changing the grain direction must not switch openings.
    const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    const order=faces.map(face=>{
      const points=face.flatMap(span=>strip(span,span.l,span.r))
        .map(([x,y])=>[x*c-y*s,x*s+y*c]);
      const [l,r]=extent(points,0),[b,t]=extent(points,1);
      return {face,x:Math.round((l+r)*1e6),y:Math.round((b+t)*1e6)};
    }).sort((a,b)=>a.x-b.x||a.y-b.y);
    if(!Number.isInteger(region)||region<0||region>faces.length)
      fail("框架有 "+faces.length+" 个闭合面，区域请填 0（全部）或 1 到 "+faces.length);
    const parts=beams.map(p=>({...p,frame:true})).concat(fixtures.map(p=>({...p,fixture:true})));
    if(region&&previous.length){
      // Classify a point inside the first convex strip of each old board.
      // A rotation or reflection may have changed the order of the openings.
      const xAxis=[m[0],m[4],m[8]],yAxis=[m[1],m[5],m[9]];
      const origin=[m[3],m[7],m[11]];
      for(const p of previous){
        const poly=p.profile[0];
        const [u,v]=poly.reduce(([x,y],[a,b])=>[x+a/poly.length,y+b/poly.length],[0,0]);
        const pos=G.multiply(p.m,G.shift(u,v,0));
        const point=offset([pos[3],pos[7],pos[11]],origin,-1);
        const x=dot(point,xAxis),y=dot(point,yAxis);
        const id=order.findIndex(({face})=>face.some(s=>{
          charge(1);
          return x>=s.l-EPS&&x<=s.r+EPS&&y>=at(s.low,x)-EPS&&y<=at(s.high,x)+EPS;
        }))+1;
        if(!id)fail("原来的填充板不在框内，请检查框架");
        if(id!==region)parts.push({...p,infill:{...p.infill,id,count:order.length}});
      }
    }
    order.forEach(({face},i)=>{
      if(!region||region===i+1){
        for(const piece of boards(face,board,m,i+1,faces.length,charge,fail)){
          piece.infill.angle=angle;
          piece.infill.stock=board.dims;
          parts.push(piece);
        }
      }
      if(parts.length>1800)fail("填充的零件太多，请加宽木板");
    });
    return parts;
  }
  Object.assign(G,{frame,infill});
})();
