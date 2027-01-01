/* Optional construction library. A source definition of the same name wins.
   Each adjacent pair supplies a cutting plane, not a world vertical. */
(() => {
  "use strict";
  const G=GuestLang;
  const {EPS,add,sub,dot,cross,len,unit,neg,area,uv,flat,group,face,line,region,plane,dir}=G.geo;
  const {crossings,fill}=G.space;

  function support(v,ctx){
    if(v.kind==="line")return {a:v.a,b:v.b,width:()=>0};
    if(v.path?.kind==="line"&&v.parts.length===1)
      return {a:v.path.a,b:v.path.b,width:()=>v.parts[0].dims[2]/2};
    const a=ctx.read(v,"底端").p,b=ctx.read(v,"顶端").p;
    const box=ctx.read(v,"局部包围盒");
    function width(axis){
      if(v.stock?.profile==="cylinder")return box.size[0]/2;
      return (Math.abs(dot(axis,dir(box.pose,G.geo.X)))*box.size[0]+
        Math.abs(dot(axis,dir(box.pose,G.geo.Z)))*box.size[2])/2;
    }
    return {a,b,width};
  }

  // Follow the real inside edge and then the end cap. Do not extend a short
  // support to meet an unrelated surface above it.
  function side(s,into,v){
    const d=unit(sub(s.b,s.a)),cos=dot(d,v);
    if(cos<EPS)return;
    const normal=unit(add(into,d,-dot(into,d)));
    const radius=s.width(normal);
    const a=add(s.a,into,radius/cos),b=add(s.b,normal,radius);
    const segments=[line(a,b)];
    if(radius>EPS)segments.push(line(b,add(s.b,normal,-radius)));
    return segments;
  }

  function join(side,trace,x,charge){
    const path=[];
    for(const e of side){
      path.push(e.a);
      const hits=[];
      for(const t of trace){
        for(const h of crossings(e,t,charge)){
          for(const p of h.kind==="point"?[h.p]:[h.a,h.b])hits.push({p,d:len(sub(p,e.a))});
        }
      }
      if(hits.length){
        const {p}=hits.sort((a,b)=>a.d-b.d)[0];
        if(len(sub(path.at(-1),p))>EPS)path.push(p);
        return {path,x:x(p)};
      }
    }
  }

  function span(base,a,b,limits,orientation,ctx){
    const u=unit(sub(b.a,a.a)),d=sub(a.b,a.a);
    if(len(cross(d,u))<EPS)return;
    const v=unit(add(d,u,-dot(d,u))),n=cross(u,v);
    const x=p=>dot(sub(p,a.a),u);
    if(Math.abs(dot(n,sub(b.b,a.a)))>EPS||
       [a.a,b.a].some(p=>Math.abs(dot(sub(p,base.o),base.n))>EPS))return;
    const left=side(a,u,v),right=side(b,neg(u),v);
    if(!left||!right)return;
    const l=x(left[0].a),r=x(right[0].a);
    if(l>=r-EPS)return;
    const bottom=line(left[0].a,right[0].a);
    const floor=crossings(bottom,base,ctx.charge);
    if(floor.length!==1||Math.abs(floor[0].length-bottom.length)>EPS)return;

    const cutter=plane(a.a,n),trace=[];
    for(const limit of limits){
      for(const e of crossings(limit,cutter,ctx.charge)){
        if(e.kind!=="line"||Math.abs(x(e.a)-x(e.b))<EPS)continue;
        trace.push(x(e.a)<x(e.b)?e:line(e.b,e.a));
      }
    }
    const start=join(left,trace,x,ctx.charge),end=join(right,trace,x,ctx.charge);
    if(!start||!end||start.x>=end.x-EPS)return;
    // Keep only the connected part between the two actual intersections.
    const path=start.path.slice();
    for(const e of trace.sort((p,q)=>x(p.a)-x(q.a))){
      if(x(e.b)<=start.x+EPS||x(e.a)>=end.x-EPS)continue;
      const first=x(e.a)<start.x?start.path.at(-1):e.a;
      if(len(sub(path.at(-1),first))>EPS)return;
      path.push(x(e.b)>end.x?end.path.at(-1):e.b);
    }
    if(len(sub(path.at(-1),end.path.at(-1)))>EPS)return;
    path.push(...end.path.slice(0,-1).reverse());
    const ps=orientation<0?path.reverse():path;
    const contour=[ps[0],...ps.slice(1).reverse()];
    const filled=fill(group(G.geo.sides(contour)),ctx.charge);
    return face(filled.pts,orientation<0?neg(u):u,v,orientation<0?neg(n):n);
  }

  function enclose(ctx,lower,posts,upper){
    const base=region(lower);
    if(!base||posts.kind!=="group"||posts.closed===undefined)
      throw Error("围面需要下界和沿有序轮廓布置的支撑");
    const supports=posts.items.map(v=>support(v,ctx)),limits=flat(upper);
    const winding=Math.sign(area(supports.map(s=>uv(base,s.a))))||1;
    const orientation=winding*Math.sign(dot(cross(base.u,base.v),base.n));
    const out=[],count=supports.length-(posts.closed?0:1);
    for(let i=0;i<count;i++){
      const f=span(base,supports[i],supports[(i+1)%supports.length],limits,orientation,ctx);
      if(!f){ctx.warn("第 "+(i+1)+" 个跨度尚未闭合，保留其余构件");continue;}
      f.span=i;
      out.push(f);
    }
    return group(out,{axes:[base.u,base.v]});
  }
  G.ops.set("围面",{keys:["下界","立柱组","上界"],required:3,library:true,run:enclose});
})();
