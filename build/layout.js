/* Source-ordered placement. Each support owns a separate occupancy list.
   Footprints are not holes: only explicit area subtraction changes a face. */
(() => {
  "use strict";
  const G=GuestLang;
  const {EPS,sub,dot,cross,unit,basis,uv,xyz,range,group,each,flat,pathPoint}=G.geo;
  const {collect,move,place}=G.matter;

  // Intersect the available horizontal band with all overlapping footprints.
  function intervals(f,bottom,height,used,ctx){
    const poly=f.pts.map(p=>uv(f,p));
    const [a,b]=range(poly,1),top=bottom+height;
    if(bottom<a-EPS||top>b+EPS)return [];
    const [left,right]=range(poly,0);
    const levels=[bottom,top];
    for(const ring of [f.pts,...f.holes])for(const p of ring){
      const y=uv(f,p)[1];
      if(y>bottom&&y<top)levels.push(y);
    }
    levels.sort((l,r)=>l-r);
    let spans=[[left,right]];
    // Edges are linear between levels. Check the ends and the interior
    // (the exact edge of a hole itself is allowed to touch the installation).
    for(let i=1;i<levels.length;i++){
      const a=levels[i-1],b=levels[i];
      if(b-a<EPS)continue;
      for(const y of [a,(a+b)/2,b]){
        const free=G.geo.section(f,xyz(f,0,y),f.u,left,right,ctx.charge);
        ctx.charge(spans.length*free.length);
        spans=spans.flatMap(([l,r])=>free.map(([x,z])=>[Math.max(x,l),Math.min(z,r)]).filter(([x,z])=>z>x+EPS));
      }
    }
    for(const {l,r,y,h} of used){
      if(y>=bottom+height-EPS||y+h<=bottom+EPS)continue;
      spans=spans.flatMap(([a,b])=>[[a,Math.min(b,l)],[Math.max(a,r),b]].filter(([s,t])=>t>s+EPS));
    }
    return spans;
  }
  function positions(f,y,w,h,count,used,preferred,ctx,limits){
    let spans=intervals(f,y,h,used,ctx);
    if(limits)spans=spans.map(([a,b])=>[Math.max(a,limits[0]),Math.min(b,limits[1])]).filter(([l,r])=>r>l+EPS);
    if(preferred!==undefined){
      if(!used.some(b=>b.y<y+h-EPS&&b.y+b.h>y+EPS&&b.l<preferred+w/2-EPS&&b.r>preferred-w/2+EPS))
        return [preferred];
      const options=spans.filter(([a,b])=>b-a>=w-EPS).map(([a,b])=>Math.min(b-w/2,Math.max(a+w/2,preferred)));
      options.sort((a,b)=>{
        const diff=Math.abs(a-preferred)-Math.abs(b-preferred);
        return Math.abs(diff)<EPS?a-b:diff;
      });
      return [options[0]??preferred];
    }
    // Greedy allocation of the largest next equal gap; ties stay on the left.
    const allocation=spans.map(()=>0);
    ctx.charge(count*spans.length);
    for(let i=0;i<count;i++){
      let best=-1,score=-EPS;
      spans.forEach(([a,b],j)=>{
        const gap=(b-a-w*(allocation[j]+1))/(allocation[j]+2);
        if(gap>=-EPS&&(best<0||gap>score+EPS)){best=j;score=gap;}
      });
      if(best<0){
        const [a,b]=limits??range(f.pts.map(p=>uv(f,p)),0);
        return Array.from({length:count},(_,k)=>a+(k+.5)*(b-a)/count);
      }
      allocation[best]++;
    }
    return spans.flatMap(([a,b],j)=>{
      const n=allocation[j],gap=(b-a-n*w)/(n+1);
      return Array.from({length:n},(_,i)=>a+gap+w/2+i*(gap+w));
    });
  }

  function distribute(target,count,margin,ctx){
    const plan={target,count};
    const paths=pathsOf(target),points=[];
    ctx.charge(paths.length*count);
    if(paths.length*count>6000)throw Error("均布超过 6000 个位置");
    for(const t of paths){
      if(!count)continue;
      if(t.baseline){
        // Disjoint runs form one path for sampling, without crossing the gaps.
        const total=t.items.reduce((s,e)=>s+e.length,0);
        for(let j=0;j<count&&total>EPS;j++){
          let s=total*ratio(j,false);
          for(const e of t.items){
            if(s<=e.length+EPS){points.push(pathPoint(e,Math.min(1,s/e.length)));break;}
            s-=e.length;
          }
        }
        continue;
      }
      if(!["face","path","line"].includes(t.kind))throw Error("均布需要路径");
      const closed=t.kind==="face"||t.closed;
      ctx.charge((t.pts?.length??1)*count);
      for(let j=0;j<count;j++)points.push(pathPoint(t,ratio(j,closed)));
    }
    function ratio(i,closed){
      return closed?i/count:margin?(i+1)/(count+1):count===1?.5:i/(count-1);
    }
    const single=paths.length===1?paths[0]:null;
    return group(points,{plan,closed:!!(single?.closed||single?.kind==="face"),
      frame:single&&(G.geo.region(single)??single.host??single.baseline?.host)});
  }
  function pathsOf(target){
    return target.baseline?[target]:each(target).filter(t=>t.kind!=="group"||t.items.length||t.baseline);
  }

  // An installation line supplies the support and longitudinal direction.
  // Store occupied rectangles in world space so crossing baselines share them.
  function basisFor(target,plan){
    if(!plan){
      const host=target.host;
      if(target.kind!=="point"||host?.kind!=="face")throw Error("请在承载面上选取安装位置");
      const [x,y]=uv(host,target.p);
      return {host,f:host,x,y};
    }
    const base=target.baseline??{host:target.host,o:target.a,d:unit(sub(target.b,target.a))};
    const {host,o,d}=base;
    if(host?.kind!=="face")throw Error("基线缺少承载面");
    const f={...host,u:d,v:unit(cross(cross(host.u,host.v),d))};
    const limits=target.baseline?undefined:range([target.a,target.b].map(p=>uv(f,p)),0);
    return {host,f,y:uv(f,o)[1],limits};
  }
  function mount(template,target,ctx,install,order){
    const plan=target.plan;
    const count=plan?plan.count:1;
    if(!count)return group([]);
    const parts=collect(template);
    if(!parts.length)throw Error("请提供要放置的物件");
    if(template.kind==="group")throw Error("组合放置需要指定整体基准");
    const rows=plan?pathsOf(plan.target):[];
    const hasBaseline=t=>t.baseline||t.kind==="line"&&t.host?.kind==="face";
    if(!(install||plan?.install)||plan&&!rows.some(hasBaseline)){
      const items=each(target);
      ctx.make(items.length*parts.length);
      const placed=items.map(p=>{
        if(p.kind!=="point")throw Error("在 需要位置，请选中心、顶点或均布");
        return place(template,p);
      });
      return target.kind==="group"?G.geo.regroup(target,placed):placed[0];
    }
    const extent=G.bounds(parts);
    const shape=template.props?.get("占位")?.pts;
    const anchor=template.anchor??[extent.center[0],extent.min[1],extent.center[2]];
    const vertical=template.process?.mount==="xy"?1:2;
    const [l,r]=shape?range(shape,0):[extent.min[0],extent.max[0]];
    const [low,high]=shape?range(shape,vertical):[extent.min[vertical],extent.max[vertical]];
    const w=r-l,h=high-low,dx=(l+r)/2-anchor[0],dy=low-anchor[vertical];
    const results=[];
    for(const t of plan?rows:each(target)){
      ctx.make(count*parts.length);
      const {host,f,x,y,limits}=basisFor(t,plan);
      const footprints=ctx.occupied.get(host.supportKey)??[];
      ctx.charge(footprints.length*(footprints.length+1)+f.pts.length**2);
      if(footprints.some(b=>ctx.later(b.order,order)))throw Error("安装顺序与引用形成循环");
      const used=footprints.map(({corners})=>{
        const ps=corners.map(p=>uv(f,p)),[l,r]=range(ps,0),[y,top]=range(ps,1);
        return {l,r,y,h:top-y};
      });
      const centers=positions(f,y+dy,w,h,count,used,plan?undefined:x+dx,ctx,limits);
      for(const center of centers){
        const o=xyz(f,center-dx,y),m=multiplyFrame(f,o,anchor,vertical);
        const placed=move(template,m);
        results.push({...placed,host,at:o,center,width:w,height:h});
        const corners=[-w/2,w/2].flatMap(a=>[0,h].map(b=>xyz(f,center+a,y+dy+b)));
        footprints.push({corners,order});
      }
      ctx.occupied.set(host.supportKey,footprints);
    }
    return target.kind==="group"?G.geo.regroup(target,results):results[0];
  }
  function multiplyFrame(f,o,anchor,vertical){
    const m=vertical===2?basis(f.u,f.n,f.v,o):basis(f.u,f.v,f.n,o);
    return G.multiply(m,G.shift(...anchor.map(x=>-x)));
  }
  function subtract(v,cuts,ctx){
    const holes=flat(cuts);
    function subtractFrom(f){
      if(f.kind==="group")return G.geo.regroup(f,f.items.map(subtractFrom));
      if(f.kind!=="face")throw Error("只能从面上扣除区域");
      let regions=[f];
      ctx.charge(holes.length);
      for(const hole of holes){
        // Coplanar points and lines have no area to remove.
        if(hole.kind==="line"||hole.kind==="point"){
          const ps=hole.kind==="line"?[hole.a,hole.b]:[hole.p];
          if(ps.some(p=>Math.abs(dot(sub(p,f.o),f.n))>EPS))throw Error("不能跨平面扣除");
          continue;
        }
        if(hole.kind!=="face")throw Error("请提供平面区域");
        if(hole.support&&hole.support.supportKey!==f.supportKey)continue;
        ctx.charge(hole.pts.length);
        if(hole.pts.some(p=>Math.abs(dot(sub(p,f.o),f.n))>EPS))throw Error("不能跨平面扣除");
        regions=regions.flatMap(base=>G.regions.combine(base,hole,"difference",ctx.charge));
      }
      return G.geo.pack(regions);
    }
    return subtractFrom(v);
  }
  G.layout={mount,subtract,distribute};
})();
