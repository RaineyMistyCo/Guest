/* Source-ordered placement. Each support owns a separate occupancy list.
   Footprints are not holes: only explicit area subtraction changes a face. */
(() => {
  "use strict";
  const G=GuestLang;
  const {EPS,O,X,Y,Z,add,sub,dot,cross,len,mid,unit,basis,uv,xyz,range,area,
    group,each,flat,face,point,pathPoint,edges,moved,apply,dir}=G.geo;
  const {item,collect,move,place}=G.matter;

  function walls(lower,posts,upper,ctx){
    if(lower.kind!=="face"||posts.kind!=="group"||posts.closed===undefined)
      throw Error("围面需要下界和沿有序轮廓布置的柱列");
    const columns=posts.items.map(v=>{
      const p=v.parts?.[0];
      if(!p||v.parts.length!==1)throw Error("每个支撑需要可确定的柱脚和顶端");
      return {o:apply(p.m,O),axis:dir(p.m,Y),height:p.dims[1],width:p.dims[0]};
    });
    const roof=flat(upper);
    if(roof.some(f=>f.kind!=="face"))throw Error("上界需要一个或多个面");
    const out=[], count=columns.length-(posts.closed?0:1);
    // X,Z has the opposite winding to the upward normal. A mirrored
    // base flips it back. Preserve front and left in the base's coordinates.
    const handed=Math.sign(dot(cross(lower.u,lower.v),lower.n))||1;
    const orient=handed*(Math.sign(area(columns.map(c=>uv(lower,c.o))))||1);
    for(let i=0;i<count;i++){
      const a=columns[i],b=columns[(i+1)%columns.length],origin=mid(a.o,b.o);
      const u=unit(sub(b.o,a.o)),v=a.axis,n=unit(cross(u,v)).map(x=>x*orient);
      const half=len(sub(b.o,a.o))/2,l=-half+a.width/2,r=half-b.width/2;
      function skip(){ctx.warn("第 "+(i+1)+" 个跨度尚未闭合，保留其余构件");}
      if(l>=r||dot(v,b.axis)<1-EPS||Math.abs(dot(u,v))>EPS||
        [a,b].some(c=>Math.abs(dot(sub(c.o,lower.o),lower.n))>EPS)){skip();continue;}
      const base=G.geo.section(lower,origin,u,l,r,ctx.charge);
      if(base.length!==1||base[0][0]>l+EPS||base[0][1]<r-EPS){skip();continue;}
      // Intersect the vertical section and each upper plane. Clip that line
      // against real edges, including gaps and holes, before joining spans.
      const segments=[];
      for(const f of roof){
        const height=dot(v,f.n);
        if(Math.abs(height)<EPS)continue;
        const y=dot(sub(f.o,origin),f.n)/height,slope=-dot(u,f.n)/height;
        const start=add(origin,v,y),direction=add(u,v,slope);
        for(const [x,end] of G.geo.section(f,start,direction,-half,half,ctx.charge))
          segments.push([[x,y+x*slope],[end,y+end*slope]]);
      }
      segments.sort(([a],[b])=>a[0]-b[0]);
      const ridge=[];
      for(const [p,q] of segments){
        if(ridge.length&&len(sub(ridge.at(-1),p))>EPS){ridge.length=0;break;}
        if(!ridge.length)ridge.push(p);
        ridge.push(q);
      }
      if(!ridge.length||ridge[0][0]>l+EPS||ridge.at(-1)[0]<r-EPS||
        ridge[0][1]>a.height+EPS||ridge.at(-1)[1]>b.height+EPS){skip();continue;}
      const at=x=>{
        const [p,q]=segments.find(([p,q])=>p[0]<=x+EPS&&q[0]>=x-EPS);
        return p[1]+(x-p[0])*(q[1]-p[1])/(q[0]-p[0]);
      };
      const left=at(l),right=at(r);
      const cap=[[l,Math.min(left,a.height)]];
      if(left>a.height+EPS)cap.push(ridge[0]);
      cap.push(...ridge.filter(([x])=>x>l+EPS&&x<r-EPS));
      if(right>b.height+EPS)cap.push(ridge.at(-1));
      cap.push([r,Math.min(right,b.height)]);
      if(cap.some(([,y])=>y<=EPS)){skip();continue;}
      const pts=[[l,0],[r,0],...cap.reverse()].map(([x,y])=>add(add(origin,u,x),v,y));
      const role=[["前",lower.v],["后",lower.v.map(x=>-x)],["右",lower.u],["左",lower.u.map(x=>-x)]]
        .find(([,axis])=>dot(axis,n)>1-EPS)?.[0];
      const reverse=dot(cross(u,v),n)<0;
      if(reverse)pts.splice(0,pts.length,pts[1],pts[0],...pts.slice(2).reverse());
      out.push(G.geo.simple(face(pts,reverse?u.map(x=>-x):u,v,n,{role,span:i})));
    }
    return group(out);
  }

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
  function positions(f,y,w,h,count,used,preferred,ctx){
    const spans=intervals(f,y,h,used,ctx);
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
        const [a,b]=range(f.pts.map(p=>uv(f,p)),0);
        return Array.from({length:count},(_,k)=>a+(k+.5)*(b-a)/count);
      }
      allocation[best]++;
    }
    return spans.flatMap(([a,b],j)=>{
      const n=allocation[j],gap=(b-a-n*w)/(n+1);
      return Array.from({length:n},(_,i)=>a+gap+w/2+i*(gap+w));
    });
  }

  function mount(template,target,ctx,install,order){
    const plan=target.kind==="layout"?target:null;
    const targets=plan?plan.target:target;
    const count=plan?plan.count:1;
    if(!count)return group([]);
    const parts=collect(template);
    if(!parts.length)throw Error("请提供要放置的物件");
    if(template.kind==="group"&&!template.anchor)throw Error("组合放置需要用装件指定整体基准");
    const extent=G.bounds(parts);
    const shape=template.hole?.pts;
    const anchor=template.anchor??[extent.center[0],extent.min[1],extent.center[2]];
    const width=shape?range(shape,0):[extent.min[0],extent.max[0]];
    const vertical=shape?range(shape,2):template.anchor?[extent.min[2],extent.max[2]]:[extent.min[1],extent.max[1]];
    const w=width[1]-width[0],h=vertical[1]-vertical[0];
    const many=targets.kind==="group"||plan, results=[];
    for(const t of each(targets)){
      ctx.make(count*parts.length);
      if(plan&&!plan.byFace){
        if(!["face","path","line"].includes(t.kind))throw Error("均布需要路径");
        const closed=t.kind==="face"||t.closed;
        for(let j=0;j<count;j++){
          const ratio=closed?j/count:plan.margin?(j+1)/(count+1):count===1?.5:j/(count-1);
          results.push(place(template,pathPoint(t,ratio)));
        }
        continue;
      }
      if(!install&&!plan){
        if(t.kind!=="point")throw Error("在 需要位置，请选中心、顶点或均布");
        results.push(place(template,t));continue;
      }
      const f=plan?t:t.host;
      if(f?.kind!=="face")throw Error("请在承载面上选取安装位置");
      const [x,y]=plan?[0,range(f.pts.map(p=>uv(f,p)),1)[0]+plan.bottom]:uv(f,t.p);
      if(plan&&!edges(f).some(e=>[e.a,e.b].every(p=>Math.abs(uv(f,p)[1]-(y-plan.bottom))<EPS)))
        throw Error("底边不水平，请明确安装基准");
      const used=ctx.occupied.get(f.supportKey)??[];
      ctx.charge(used.length*(used.length+1)+f.pts.length**2);
      if(used.some(b=>b.order>order))throw Error("安装顺序与引用形成循环");
      const centers=positions(f,y,w,h,count,used,plan?undefined:x,ctx);
      for(const center of centers){
        const o=xyz(f,center,y),m=multiplyFrame(f,o,anchor,!!template.anchor);
        const placed=move(template,m);
        const value=item(collect(placed),{hole:placed.hole,host:f,at:o,center,width:w,height:h,clusters:placed.clusters});
        used.push({l:center-w/2,r:center+w/2,y,h,order});
        results.push(value);
      }
      ctx.occupied.set(f.supportKey,used);
    }
    return many?group(results,{closed:targets.closed,frame:targets.frame}):results[0];
  }
  function multiplyFrame(f,o,anchor,sketch){
    const m=sketch?basis(f.u,f.n,f.v,o):basis(f.u,f.v,f.n,o);
    return G.multiply(m,G.shift(...anchor.map(x=>-x)));
  }
  function subtract(v,cuts){
    const out=each(v).map(f=>{
      if(f.kind!=="face")throw Error("只能从面上扣除区域");
      const holes=f.holes.slice();
      for(const hole of flat(cuts)){
        if(hole.kind!=="face")throw Error("请提供区域或洞口");
        if(hole.support&&hole.support!==f&&hole.support.supportKey!==f.supportKey)continue;
        if(hole.pts.some(p=>Math.abs(dot(sub(p,f.o),f.n))>EPS))throw Error("不能跨平面扣除");
        holes.push(hole.pts);
      }
      return {...f,holes};
    });
    return v.kind==="group"?group(out):out[0];
  }
  G.layout={walls,mount,subtract};
})();
