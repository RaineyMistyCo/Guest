/* A sketch stores a world-space boundary and a local basis. Surface references
   survive selection and grouping. Sampling a circle never adds logical corners. */
(() => {
  "use strict";
  const G=GuestLang;
  // Row-major 3 x 4 affine matrices. The compiler runs without a renderer.
  const shift=(x=0,y=0,z=0)=>[1,0,0,x,0,1,0,y,0,0,1,z];
  const scale=(x,y,z)=>[x,0,0,0,0,y,0,0,0,0,z,0];
  const deg=Math.PI/180;
  function rotation(angle,axis=1) {
    const c=Math.cos(angle*deg),s=Math.sin(angle*deg),m=shift();
    if(Array.isArray(axis)){
      const turn=v=>add(add(add(O,v,c),cross(axis,v),s),axis,dot(axis,v)*(1-c));
      return basis(turn(X),turn(Y),turn(Z),O);
    }
    const i=(axis+1)%3,j=(axis+2)%3;
    m[i*5]=m[j*5]=c; m[i*4+j]=-s; m[j*4+i]=s;
    return m;
  }
  function multiply(a,b) {
    const out=[];
    for(let r=0;r<12;r+=4) for(let i=0;i<4;i++)
      out.push(a[r]*b[i]+a[r+1]*b[i+4]+a[r+2]*b[i+8]+(i===3?a[r+3]:0));
    return out;
  }
  function transform(parts,m) {
    return parts.map(p=>({...p,m:multiply(m,p.m)}));
  }
  function bounds(parts) {
    if(!parts.length) return {min:[0,0,0],max:[0,0,0],center:[0,0,0],size:[0,0,0]};
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    for(const {m,dims:[w,h,d],profile} of parts) {
      for(let i=0;i<3;i++) {
        if(profile){
          const j=i*4,side=Math.abs(m[j+2])*d/2;
          for(const poly of profile)for(const [x,y] of poly){
            const v=m[j]*x+m[j+1]*y+m[j+3];
            min[i]=Math.min(min[i],v-side);max[i]=Math.max(max[i],v+side);
          }
          continue;
        }
        const j=i*4, mid=m[j+3]+m[j+1]*h/2;
        const half=(Math.abs(m[j])*w+Math.abs(m[j+1])*h+Math.abs(m[j+2])*d)/2;
        min[i]=Math.min(min[i],mid-half);
        max[i]=Math.max(max[i],mid+half);
      }
    }
    return {min,max,center:min.map((v,i)=>(v+max[i])/2),size:max.map((v,i)=>v-min[i])};
  }

  const X=[1,0,0],Y=[0,1,0],Z=[0,0,1],O=[0,0,0],EPS=1e-7;
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
  const add=(a,b,k=1)=>a.map((x,i)=>x+k*b[i]);
  const sub=(a,b)=>add(a,b,-1), len=a=>Math.hypot(...a);
  function unit(a){
    const d=len(a);
    if(!(d>EPS))throw Error("不能从重合的点确定方向");
    return a.map(x=>x/d);
  }
  const mid=(a,b)=>add(a,sub(b,a),.5);
  const mean=ps=>ps.reduce((s,p)=>add(s,p,1/ps.length),O);
  const basis=(x,y,z,o)=>x.flatMap((v,i)=>[v,y[i],z[i],o[i]]);
  const apply=(m,p,w=1)=>[0,4,8].map(i=>m[i]*p[0]+m[i+1]*p[1]+m[i+2]*p[2]+m[i+3]*w);
  const dir=(m,p)=>apply(m,p,0);
  const xyz=(f,x,y,z=0)=>add(add(add(f.o,f.u,x),f.v,y),f.n,z);
  const uv=(f,p)=>[dot(sub(p,f.o),f.u),dot(sub(p,f.o),f.v)];
  const range=(ps,i)=>[Math.min(...ps.map(p=>p[i])),Math.max(...ps.map(p=>p[i]))];
  const area=ps=>ps.reduce((s,[x,y],i)=>{const [a,b]=ps[(i+1)%ps.length];return s+(x*b-a*y)/2;},0);
  const point=(p,host)=>({kind:"point",p,host});
  const line=(a,b,host)=>({kind:"line",a,b,host,length:len(sub(b,a))});
  const group=(items,meta={})=>({kind:"group",items,...meta});
  // Only inherit structural metadata. A mapped group is not another layout
  // plan and must not repeat the original installation.
  const regroup=(source,items,more={})=>group(items,{
    frame:source.frame,closed:source.closed,axes:source.axes,positions:source.positions,...more
  });
  class OpenBoundary extends Error {}
  const each=x=>x.kind==="group"?x.items:[x];
  const flat=x=>x.kind==="group"?x.items.flatMap(flat):[x];
  const sides=(ps,closed=true,host)=>ps.slice(0,closed?ps.length:-1).map((p,i)=>line(p,ps[(i+1)%ps.length],host));
  const edges=v=>v.kind==="line"?[v]:sides(v.pts,v.closed!==false,v.region??v);
  function face(pts,u,v,n,meta={}){
    if(pts.length<3)throw Error("面至少需要三个顶点");
    if(pts.length>512)throw Error("一个轮廓最多 512 个顶点");
    const o=pts[0];
    if(!u)u=unit(sub(pts[1],o));
    if(!n){
      const d=pts.map(p=>cross(u,sub(p,o))).find(a=>len(a)>EPS);
      if(!d)throw Error("共线的点不能成面");
      n=unit(d);
      if(dot(n,Y)<-EPS)n=n.map(x=>-x);
    }
    if(!v){
      v=unit(cross(n,u));
      if(dot(v,sub(pts.at(-1),o))<0)v=v.map(t=>-t);
    }
    if(pts.some(p=>Math.abs(dot(sub(p,o),n))>EPS))throw Error("边界不在同一个平面");
    const f={kind:"face",pts,u,v,n,o,holes:[],supportKey:{},originKey:{},...meta};
    const poly=pts.map(p=>uv(f,p));
    if(Math.abs(area(poly))<EPS*EPS)throw Error("轮廓面积为零");
    if(sides(pts).some(e=>e.length<EPS))throw Error("轮廓中有重合的相邻顶点");
    return f;
  }
  function simple(f){
    const ps=f.pts.map(p=>uv(f,p));
    const side=(a,b,p)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
    const on=(a,b,p)=>Math.abs(side(a,b,p))<EPS&&p.every((v,i)=>v>=Math.min(a[i],b[i])-EPS&&v<=Math.max(a[i],b[i])+EPS);
    for(let i=0;i<ps.length;i++)for(let j=i+2;j<ps.length;j++){
      if(i===0&&j===ps.length-1)continue;
      const a=ps[i],b=ps[i+1],c=ps[j],d=ps[(j+1)%ps.length];
      if(on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b)||
        side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0)throw Error("轮廓自交，请明确要取的边界");
    }
    return f;
  }
  function rect(w,h,o=O,u=X,v=Z,n=Y){
    const pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>add(add(o,u,i*w/2),v,j*h/2));
    return face(pts,u,v,n);
  }
  function regular(count,r,o=O,circle=false){
    if(!Number.isInteger(count)||count<3||count>512||r<=0)throw Error("半径须为正，边数须为 3 到 512 的整数");
    const pts=Array.from({length:count},(_,i)=>add(o,[Math.cos(i*2*Math.PI/count)*r,0,Math.sin(i*2*Math.PI/count)*r]));
    return face(pts,X,Z,Y,circle?{circle:r}:{});
  }
  // Sketch boundaries are paths. Only a bounded region can be cut or paved.
  // The path keeps the original region so selecting a subedge keeps its host.
  function boundary(f){
    return {kind:"path",closed:true,pts:f.pts,region:f,circle:f.circle,originKey:f.originKey};
  }
  const region=v=>v?.kind==="face"?v:v?.region;
  const pack=xs=>xs.length===1?xs[0]:group(xs);
  const neg=v=>v.map(t=>-t);
  function direction(v){
    if(v?.kind==="axis")return [X,Y,Z][v.axis];
    if(v?.kind==="direction")return v.vector;
    if(v?.kind==="line")return unit(sub(v.b,v.a));
    if(v?.n)return v.n;
    if(v?.region)return v.region.n;
    throw Error("需要轴、方向、直线或平面");
  }
  function plane(o,n){
    const u=unit(cross(Math.abs(dot(n,Y))<.95?Y:Z,n));
    return {kind:"plane",o,n,u,v:cross(n,u)};
  }
  function inverse(m){
    const a=[m[0],m[4],m[8],0,m[1],m[5],m[9],0,m[2],m[6],m[10],0];
    return multiply(a,shift(-m[3],-m[7],-m[11]));
  }
  function ring(points,circle){
    if(circle)points.circle=circle;
    return points;
  }
  function offsetLoop(f,d,canCollapse=false){
    const ps=f.pts;
    if(f.circle){
      const c=mean(ps),r=f.circle-d;
      if(r<=EPS){
        if(canCollapse)return null;
        throw Error("内退后轮廓消失");
      }
      return ring(ps.map(p=>add(c,sub(p,c),r/f.circle)),r);
    }
    const sign=Math.sign(area(ps.map(p=>uv(f,p))));
    const normals=sides(ps).map(e=>unit(cross(cross(f.u,f.v),sub(e.b,e.a))));
    const points=ps.map((p,i)=>{
      const a=normals[(i+ps.length-1)%ps.length],b=normals[i],k=1+dot(a,b);
      if(k<EPS)throw Error("内退在此处没有唯一交点");
      return add(p,add(a,b),d*sign/k);
    });
    if(sides(points).some((e,i)=>dot(sub(e.b,e.a),sub(ps[(i+1)%ps.length],ps[i]))<=EPS*EPS)){
      if(canCollapse&&d>0&&normals.every((n,i)=>ps.every(p=>sign*dot(n,sub(p,ps[i]))>=-EPS)))return null;
      throw Error("内退后边界分裂或消失");
    }
    return points;
  }
  function inset(value,d,charge=()=>{}){
    const f=region(value);
    if(!f)throw Error("内退需要一个面");
    const offset=(loop,dist,hole)=>{
      charge(loop.pts.length**2);
      const pts=offsetLoop(loop,dist,hole);
      if(!pts)return null;
      return simple(face(pts,f.u,f.v,f.n,{circle:pts.circle}));
    };
    const outer=offset(f,d,false);
    outer.originKey=f.originKey;
    outer.up=f.up;
    outer.support=f.support;
    outer.supportKey=f.supportKey;
    let pieces=[outer];
    // A positive distance erodes occupied material on every boundary.
    // Holes expand and only a hole that really shrinks to zero can vanish.
    for(const ps of f.holes){
      const h=offset(face(ps,f.u,f.v,f.n,{circle:ps.circle}),-d,true);
      if(h)pieces=pieces.flatMap(piece=>G.regions.combine(piece,h,"difference",charge));
    }
    return pack(pieces);
  }
  function edgeRole(f,key){
    const index=["左边","右边"].includes(key)?0:1;
    const side=["左边","后边","底边"].includes(key)?-1:1;
    const local=f.pts.map(p=>uv(f,p)),extreme=range(local,index)[side===1?1:0];
    const candidates=edges(f).filter(e=>[e.a,e.b].every(p=>Math.abs(uv(f,p)[index]-extreme)<EPS));
    if(candidates.length!==1||f.circle)throw Error("无法唯一确定"+key);
    return candidates[0];
  }
  function pathPoint(e,t){
    if(!(t>=0&&t<=1))throw Error("路径比例应在 0 到 1 之间");
    if(e.region)e=e.region;
    if(e.circle){
      const a=t*2*Math.PI;
      return point(add(add(mean(e.pts),e.u,Math.cos(a)*e.circle),e.v,Math.sin(a)*e.circle),e);
    }
    const es=edges(e);
    let s=t*es.reduce((n,l)=>n+l.length,0);
    for(const l of es){
      if(s<=l.length+EPS)return point(add(l.a,sub(l.b,l.a),s/l.length),l.host);
      s-=l.length;
    }
    throw Error("路径为空");
  }
  function link(a,b){
    if(a.kind==="point"&&b.kind==="point"){
      if(len(sub(a.p,b.p))<EPS)throw Error("连线的端点重合");
      return line(a.p,b.p,a.host===b.host?a.host:undefined);
    }
    if(a.kind==="point")[a,b]=[b,a];
    if(a.kind!=="line"||!["point","line"].includes(b.kind))throw Error("连 需要点或直边");
    let pts=[a.a,a.b];
    if(b.kind==="point")pts.push(b.p);
    else {
      const choices=[[b.b,b.a],[b.a,b.b]];
      const ok=choices.map(pair=>{try{return simple(face(pts.concat(pair)));}catch{return null;}}).filter(Boolean);
      if(ok.length!==1)throw new OpenBoundary(ok.length?"两端的对应不唯一":"两边需要共面且不相交");
      pts=ok[0].pts;
    }
    const f=face(pts);
    // Keep the local vertical running from the eave toward its target.
    if(dot(f.v,sub(pts[2],pts[0]))<0)f.v=f.v.map(x=>-x);
    return f;
  }

  // Intersect a finite, coplanar line q(t) = o + t*d with a region.
  // Split at *every* ring crossing before classifying the open intervals.
  // This works for concave outlines, holes, and lines coincident with an edge.
  function section(f,o,d,left,right,charge){
    const a=uv(f,o),b=[dot(d,f.u),dot(d,f.v)],norm=dot2(b,b);
    if(norm<EPS*EPS)return [];
    const rings=[f.pts,...f.holes].map(ps=>ps.map(p=>uv(f,p)));
    const breaks=[left,right];
    function dot2(p,q){return p[0]*q[0]+p[1]*q[1];}
    const cross2=(p,q)=>p[0]*q[1]-p[1]*q[0];
    const count=rings.reduce((s,r)=>s+r.length,0);
    charge(count);
    for(const ring of rings)ring.forEach((p,i)=>{
      const q=ring[(i+1)%ring.length],u=sub(p,a),v=sub(q,a);
      const m=cross2(b,u),n=cross2(b,v);
      if(Math.abs(m)<EPS)breaks.push(dot2(u,b)/norm);
      if(m*n<0)breaks.push(dot2(add(u,sub(v,u),m/(m-n)),b)/norm);
    });
    breaks.sort((x,y)=>x-y);
    function contains(ring,p,boundary){
      let inside=false;
      for(let i=0;i<ring.length;i++){
        const u=ring[i],v=ring[(i+1)%ring.length];
        if(Math.abs(cross2(sub(p,u),sub(v,u)))<EPS&&dot2(sub(p,u),sub(p,v))<=EPS)return boundary;
        if((u[1]>p[1])!==(v[1]>p[1])&&p[0]<u[0]+(p[1]-u[1])*(v[0]-u[0])/(v[1]-u[1]))inside=!inside;
      }
      return inside;
    }
    const spans=[];
    for(let i=1;i<breaks.length;i++){
      const l=breaks[i-1],r=breaks[i];
      if(l<left||r>right||r-l<EPS)continue;
      charge(count);
      const p=add(a,b,(l+r)/2);
      if(!contains(rings[0],p,true)||rings.slice(1).some(ring=>contains(ring,p,false)))continue;
      if(spans.length&&Math.abs(spans.at(-1)[1]-l)<EPS)spans.at(-1)[1]=r;
      else spans.push([l,r]);
    }
    return spans;
  }
  function moved(f,m,memo=new Map()){
    if(memo.has(f))return memo.get(f);
    const go=p=>apply(m,p),axis=p=>dir(m,p),move=v=>v&&moved(v,m,memo);
    let result;
    switch(f.kind){
      case "point":result=point(go(f.p),move(f.host));break;
      case "line":result=line(go(f.a),go(f.b),move(f.host));break;
      case "box":result={...f,pose:multiply(m,f.pose)};break;
      case "path":result=f.region?boundary(move(f.region)):{...f,pts:f.pts.map(go)};break;
      case "plane":result={...f,o:go(f.o),u:axis(f.u),v:axis(f.v),n:axis(f.n)};break;
      case "face":{
        if(!memo.has(f.supportKey))memo.set(f.supportKey,{});
        result={...f,supportKey:memo.get(f.supportKey),o:go(f.o),u:axis(f.u),v:axis(f.v),n:axis(f.n),
          up:f.up&&axis(f.up),pts:f.pts.map(go),holes:f.holes.map(ps=>ring(ps.map(go),ps.circle))};
        break;
      }
      case "direction":case "axis":result={kind:"direction",vector:axis(direction(f))};break;
      default:throw Error("需要可变换的几何");
    }
    memo.set(f,result);
    return result;
  }
  Object.assign(G,{bounds,transform,shift,rotation,multiply,scale});
  G.geo={X,Y,Z,O,EPS,dot,cross,add,sub,len,unit,mid,mean,basis,apply,dir,xyz,uv,range,area,
    boundary,region,pack,neg,direction,plane,inverse,ring,
    point,line,group,regroup,OpenBoundary,each,flat,sides,edges,face,rect,regular,inset,edgeRole,pathPoint,link,simple,moved,section};
})();

// Spatial queries. All returned segments remember the region they were cut from.
(() => {
  "use strict";
  const G=GuestLang;
  const {EPS,O,add,sub,unit,neg,dot,cross,len,mean,uv,range,area,point,line,edges,
    face,simple,group,flat,pack,region,direction,section,boundary,pathPoint}=G.geo;
  const near=(a,b)=>len(sub(a,b))<=EPS;
  const surface=v=>v.kind==="face"||v.kind==="plane";
  const extent=(f,o,d)=>range(f.pts.map(p=>[dot(sub(p,o),d)]),0);
  const spans=(f,o,d,charge)=>section(f,o,d,...extent(f,o,d),charge);
  function slices(f,o,d,charge){
    const intervals=spans(f,o,d,charge);
    const pieces=intervals.map(([a,b])=>line(add(o,d,a),add(o,d,b),f));
    return pieces.length===1?pieces[0]:group(pieces,{baseline:{host:f,o,d}});
  }
  function cutLine(value,axis,t,charge){
    const f=region(value);
    if(!f)throw Error("取线需要平面区域");
    if(t<0||t>1)throw Error("取线比例应在 0 到 1 之间");
    const d=axis.local?unit(add(add(O,f.u,axis.local[0]),f.v,axis.local[1])):direction(axis);
    if(Math.abs(dot(d,f.n))>EPS)throw Error("截线方向必须在目标平面内");
    let perpendicular=unit(cross(cross(f.u,f.v),d));
    const flip=Math.abs(dot(d,f.u))>=Math.abs(dot(d,f.v))?f.v:f.u;
    if(dot(perpendicular,flip)<0)perpendicular=neg(perpendicular);
    const [a,b]=extent(f,f.o,perpendicular);
    return slices(f,add(f.o,perpendicular,a+(b-a)*t),d,charge);
  }
  function offset(e,distance,axis,charge){
    if(e.kind!=="line")throw Error("偏移需要一条直线");
    const f=e.host,d=unit(sub(e.b,e.a));
    if(!region(f)&&!axis)throw Error("独立线段需要指定偏移方向");
    const normal=axis?direction(axis):unit(cross(cross(f.u,f.v),d));
    const sign=axis?1:Math.sign(area(f.pts.map(p=>uv(f,p))));
    const delta=normal.map(x=>x*distance*sign),a=add(e.a,delta);
    if(!region(f)||Math.abs(dot(delta,f.n))>EPS)return line(a,add(e.b,delta));
    return slices(f,a,d,charge);
  }
  function onRegion(f,p,charge){
    if(Math.abs(dot(sub(p,f.o),f.n))>EPS)return false;
    if(f.kind==="plane")return true;
    return spans(f,p,f.u,charge).some(([a,b])=>a<=EPS&&b>=-EPS)||
      edges(f).some(e=>len(sub(p,nearestPoint(e,p)))<=EPS);
  }
  function nearestPoint(e,p){
    const d=unit(sub(e.b,e.a));
    return add(e.a,d,Math.max(0,Math.min(e.length,dot(sub(p,e.a),d))));
  }
  function distance(v,p,charge){
    if(v.kind==="point")return len(sub(v.p,p));
    if(surface(v)){
      const foot=add(p,v.n,dot(sub(v.o,p),v.n));
      if(onRegion(v,foot,charge))return len(sub(p,foot));
    }
    if(!["face","line","path"].includes(v.kind))throw Error("距离选择需要点、路径或面");
    const segments=edges(v).concat(...(v.holes??[]).map(ps=>G.geo.sides(ps)));
    return Math.min(...segments.map(e=>len(sub(nearestPoint(e,p),p))));
  }
  // Parameter on a + t*d, with unit d. The other object stays bounded.
  function hits(a,d,target,charge){
    charge();
    if(surface(target)){
      const s=dot(target.n,d);
      if(Math.abs(s)<EPS)return [];
      const t=dot(sub(target.o,a),target.n)/s;
      return onRegion(target,add(a,d,t),charge)?[t]:[];
    }
    if(!["path","line"].includes(target.kind))throw Error("目标需要是线或面");
    const ts=[];
    for(const e of edges(target)){
      charge();
      const v=unit(sub(e.b,e.a)),w=sub(e.a,a),n=cross(d,v),q=dot(n,n);
      if(q<EPS*EPS)continue;
      const t=dot(cross(w,v),n)/q,u=dot(cross(w,d),n)/q;
      if(u>=-EPS&&u<=e.length+EPS&&near(add(a,d,t),add(e.a,v,u)))ts.push(t);
    }
    return ts;
  }
  function crossings(a,b,charge){
    charge();
    if(a.kind==="item"||b.kind==="item"){
      const [body,plane]=a.kind==="item"?[a,b]:[b,a];
      if(!surface(plane))throw Error("实体截面需要一个平面");
      const sections=G.matter.sections(body,plane,charge);
      return plane.kind==="plane"?sections:sections.flatMap(f=>G.regions.combine(plane,f,"intersection",charge));
    }
    if(a.kind==="path"||b.kind==="path"){
      const [path,target]=a.kind==="path"?[a,b]:[b,a];
      return unique(edges(path).flatMap(e=>crossings(e,target,charge)));
    }
    if(b.kind==="line"&&a.kind!=="line")return crossings(b,a,charge);
    if(a.kind==="line"){
      const d=unit(sub(a.b,a.a));
      if(surface(b)&&Math.abs(dot(d,b.n))<EPS){
        if(Math.abs(dot(sub(b.o,a.a),b.n))>EPS)return [];
        if(b.kind==="plane")return [a];
        return section(b,a.a,d,0,a.length,charge).map(([l,r])=>line(add(a.a,d,l),add(a.a,d,r),b));
      }
      if(b.kind==="line"&&len(cross(d,sub(b.b,b.a)))<EPS&&len(cross(d,sub(b.a,a.a)))<EPS){
        const [l,r]=range([b.a,b.b].map(p=>[dot(sub(p,a.a),d)]),0);
        const x=Math.max(0,l),y=Math.min(a.length,r);
        if(y<x-EPS)return [];
        return [y-x<=EPS?point(add(a.a,d,x)):line(add(a.a,d,x),add(a.a,d,y))];
      }
      return hits(a.a,d,b,charge).filter(t=>t>=-EPS&&t<=a.length+EPS).map(t=>point(add(a.a,d,t),b.kind==="face"?b:undefined));
    }
    if(!surface(a)||!surface(b))throw Error("求交需要路径或平面");
    if(a.kind==="plane"&&b.kind==="plane")throw Error("请至少指定一个有界区域");
    if(a.kind==="plane")return crossings(b,a,charge);
    const sin=cross(a.n,b.n),c=dot(a.n,b.n);
    if(len(sin)<EPS){
      if(Math.abs(dot(sub(a.o,b.o),a.n))>EPS)return [];
      return b.kind==="plane"?[a]:G.regions.combine(a,b,"intersection",charge);
    }
    const d=unit(sin),o=add(a.o,add(b.n,a.n,-c),dot(sub(b.o,a.o),b.n)/dot(sin,sin));
    let spansA=spans(a,o,d,charge);
    if(b.kind==="face"){
      const spansB=spans(b,o,d,charge);
      spansA=spansA.flatMap(([l,r])=>spansB.map(([x,y])=>[Math.max(l,x),Math.min(r,y)]));
    }
    return spansA.filter(([l,r])=>r>l+EPS).map(([l,r])=>line(add(o,d,l),add(o,d,r),a));
  }
  function unique(items){
    const seen=new Set();
    return items.filter(v=>{
      if(v.kind!=="point")return true;
      const key=v.p.map(n=>Math.round(n/EPS)).join();
      if(seen.has(key))return false;
      seen.add(key);return true;
    });
  }
  function intersect(a,b,charge){
    const first=flat(a),second=flat(b);charge(first.length*second.length);
    return pack(unique(first.flatMap(x=>second.flatMap(y=>crossings(x,y,charge)))));
  }
  function extendEdge(f,edge,target,charge){
    const ps=f.pts.slice(),n=ps.length;
    const same=(a,b)=>near(a,edge.a)&&near(b,edge.b);
    const i=ps.findIndex((p,i)=>same(p,ps[(i+1)%n])||same(ps[(i+1)%n],p));
    if(i<0)throw Error("延伸的边须为目标区域的一条外边");
    // Continue the two neighbouring sides in their own directions.
    ps[i]=trim(line(ps[(i+n-1)%n],ps[i]),target,true,charge).b;
    ps[(i+1)%n]=trim(line(ps[(i+2)%n],ps[(i+1)%n]),target,true,charge).b;
    charge(n*n);
    return simple(face(ps,f.u,f.v,f.n,{holes:f.holes,support:f.support,up:f.up,
      supportKey:f.supportKey,originKey:f.originKey}));
  }
  function clipPlane(f,p,charge){
    // Intersect with the part of the local bounding rectangle on the
    // positive side of the plane. Overlay preserves holes and separate islands.
    const sides=f.pts.map(q=>dot(sub(q,p.o),p.n));
    if(Math.min(...sides)>=-EPS)return f;
    if(Math.max(...sides)<=EPS)return group([]);
    const u=unit(add(p.n,f.n,-dot(p.n,f.n))),v=cross(f.n,u);
    const o=add(f.o,u,dot(sub(p.o,f.o),p.n)/dot(u,p.n));
    const [,r]=extent(f,o,u),[a,b]=extent(f,o,v);
    const ps=[[0,a],[r,a],[r,b],[0,b]].map(([x,y])=>add(add(o,u,x),v,y));
    return pack(G.regions.combine(f,face(ps,u,v,f.n),"intersection",charge));
  }
  function trim(a,b,extend,charge,edge){
    if(edge){
      if(a.kind!=="face"||edge.kind!=="line")throw Error("请指定区域和需要延伸的边");
      return extendEdge(a,edge,b,charge);
    }
    if(a.kind==="face"){
      if(extend)throw Error("延伸区域需要指定一条外边");
      if(b.kind==="plane")return clipPlane(a,b,charge);
      if(b.kind!=="face"||len(cross(a.n,b.n))>EPS)throw Error("修剪区域需要同面区域或切割平面");
      return intersect(a,b,charge);
    }
    if(!extend&&a.kind==="line"&&b.kind==="face"&&Math.abs(dot(sub(a.b,a.a),b.n))<EPS)
      return intersect(a,b,charge);
    if(a.kind!=="line")throw Error("请指定有向线段");
    const d=unit(sub(a.b,a.a));
    const ts=flat(b).flatMap(t=>{
      if(t.kind==="face"&&Math.abs(dot(d,t.n))<EPS&&Math.abs(dot(sub(a.a,t.o),t.n))<EPS)
        return spans(t,a.a,d,charge).flat();
      return hits(a.a,d,t,charge);
    })
      .filter(t=>extend?t>=a.length-EPS:t>EPS&&t<=a.length+EPS);
    if(!ts.length)throw Error("指定方向上没有边界交点");
    return line(a.a,add(a.a,d,Math.min(...ts)),a.host);
  }
  function project(v,target,axis,charge){
    const plane=surface(target),d=axis?direction(axis):plane?target.n:null;
    const one=p=>{
      if(!d){
        if(target.kind!=="line")throw Error("投影到路径时需要指定方向");
        return nearestPoint(target,p);
      }
      if(plane){
        const den=dot(d,target.n);
        if(Math.abs(den)<EPS)throw Error("投影方向平行于目标面");
        return add(p,d,dot(sub(target.o,p),target.n)/den);
      }
      const ps=unique(hits(p,d,target,charge).map(t=>point(add(p,d,t))));
      if(ps.length!==1)throw Error("沿此方向没有唯一投影点");
      return ps[0].p;
    };
    if(v.kind==="point")return point(one(v.p),plane?target:undefined);
    if(v.kind==="line"){
      const a=one(v.a),b=one(v.b);
      return near(a,b)?point(a,plane?target:undefined):line(a,b,plane?target:undefined);
    }
    if(!v.pts)throw Error("投影需要点、线或面");
    charge(v.pts.length);
    if(!region(v))return {kind:"path",pts:v.pts.map(one),closed:false};
    const out=simple(face(v.pts.map(one)));
    out.holes=region(v).holes.map(ps=>ps.map(one));
    return v.kind==="face"?out:boundary(out);
  }
  // A directed seed fixes both the contour to look for and its local X axis.
  // Split crossings, prune loose ends, then follow the one cycle through it.
  function seededLoop(segments,base,charge){
    const missing=()=>{throw new G.geo.OpenBoundary("找不到沿基边闭合的边界");};
    if(base.kind==="group")missing();
    if(base.kind!=="line")throw Error("填面的基边需要一条线段");
    // Follow the handedness of the source board. Reflection reverses its
    // winding, whereas rotation alone leaves it unchanged.
    const frame=base.host;
    if(frame?.n&&dot(cross(frame.u,frame.v),frame.n)>0)base=line(base.b,base.a,frame);
    const links=new Map(),points=[];
    function vertex(p){
      charge(points.length);
      let q=points.find(x=>near(x,p));
      if(!q){q=p;points.push(q);links.set(q,new Set());}
      return q;
    }
    const a=vertex(base.a),b=vertex(base.b);
    const all=[base,...segments],cuts=all.map(e=>[e.a,e.b]);
    for(let i=0;i<all.length;i++)for(let j=0;j<i;j++){
      for(const hit of crossings(all[i],all[j],charge)){
        const ps=hit.kind==="point"?[hit.p]:[hit.a,hit.b];
        cuts[i].push(...ps);cuts[j].push(...ps);
      }
    }
    for(const [i,ps] of cuts.entries()){
      const e=all[i],d=sub(e.b,e.a);
      const vs=[...new Set(ps.map(vertex))].sort((p,q)=>dot(sub(p,q),d));
      if(!i&&vs.length!==2)missing();
      for(let j=1;j<vs.length;j++){
        links.get(vs[j-1]).add(vs[j]);links.get(vs[j]).add(vs[j-1]);
      }
    }
    const ends=points.filter(p=>links.get(p).size===1);
    for(const p of ends){
      for(const q of links.get(p)){
        links.get(q).delete(p);
        if(links.get(q).size===1)ends.push(q);
      }
      links.get(p).clear();
    }
    if(!links.get(a).has(b))missing();
    const ps=[a,b];
    for(;;){
      const next=links.get(ps.at(-1));
      if(next.size!==2||ps.length>points.length)missing();
      const q=[...next].find(x=>x!==ps.at(-2));
      if(q===a)break;
      ps.push(q);
    }
    const u=direction(base),n=unit(cross(u,sub(ps[2],b)));
    return simple(face(ps,u,cross(n,u),n));
  }
  function fill(v,charge,base){
    if(region(v)&&!base)return region(v);
    const segments=flat(v).flatMap(e=>{
      if(!["line","path"].includes(e.kind))throw Error("填面需要闭合边界");
      return edges(e);
    });
    charge(segments.length**2);
    if(base)return seededLoop(segments,base,charge);
    if(segments.length<3)throw new G.geo.OpenBoundary("填面需要闭合边界");
    const first=segments.shift(),ps=[first.a,first.b];
    while(segments.length){
      const p=ps.at(-1),next=segments.filter(e=>near(e.a,p)||near(e.b,p));
      if(next.length!==1)throw new G.geo.OpenBoundary("填面边界未闭合或存在分支");
      const e=next[0];segments.splice(segments.indexOf(e),1);
      ps.push(near(e.a,p)?e.b:e.a);
    }
    if(!near(ps.pop(),ps[0]))throw new G.geo.OpenBoundary("填面边界未闭合");
    return simple(face(ps));
  }
  function loft(profiles,charge){
    const sections=profiles.flatMap(flat),panels=[];
    if(sections.length<2)throw Error("放样至少需要两个截面");
    const closed=v=>!!region(v);
    const vertices=v=>v.kind==="line"?[v.a,v.b]:v.pts;
    function patch(ps,center){
      // Preserve profile order. A twisted strip is two explicit triangles.
      const f=simple(face(ps));
      if(center&&dot(f.n,sub(mean(ps),center))<0)f.n=neg(f.n);
      panels.push(f);
    }
    for(let k=1;k<sections.length;k++){
      const a=sections[k-1],b=sections[k];
      if(a.kind==="point"||b.kind==="point"){
        const [base,tip]=a.kind==="point"?[b,a]:[a,b];
        if(!vertices(base))throw Error("放样需要路径");
        charge(vertices(base).length*8);
        const center=closed(base)?mean(base.pts):null;
        for(const e of edges(base))patch([e.a,e.b,tip.p],center);
        continue;
      }
      if(!vertices(a)||!vertices(b)||closed(a)!==closed(b))throw Error("放样的截面需要同为开放或闭合路径");
      if(a.holes?.length||b.holes?.length)throw Error("请分别指定放样的外轮廓和内轮廓");
      let left=vertices(a),right=vertices(b);
      if(left.length!==right.length){
        // Split at all arc-length breakpoints so no original corner is lost.
        function breaks(v){
          const es=edges(v),n=es.reduce((s,e)=>s+e.length,0);
          let t=0;return [0,...es.map(e=>(t+=e.length)/n)];
        }
        const ts=[...breaks(a),...breaks(b)].sort((x,y)=>x-y).filter((t,i,vs)=>!i||t>vs[i-1]+EPS);
        if(closed(a))ts.pop();
        charge(ts.length*(left.length+right.length));
        left=ts.map(t=>pathPoint(a,t).p);right=ts.map(t=>pathPoint(b,t).p);
      }
      const center=closed(a)?mean([...left,...right]):null;
      const end=left.length-(closed(a)?0:1);
      charge(end*8);
      for(let i=0;i<end;i++){
        const j=(i+1)%left.length;
        const ps=[left[i],left[j],right[j],right[i]].filter((p,k,all)=>!near(p,all[(k+3)%4]));
        if(ps.length<3)throw Error("放样截面重合");
        if(ps.length===4&&Math.abs(dot(cross(sub(ps[1],ps[0]),sub(ps[2],ps[0])),sub(ps[3],ps[0])))>EPS){
          patch(ps.slice(0,3),center);patch([ps[0],ps[2],ps[3]],center);
        }else patch(ps,center);
      }
    }
    const base=region(sections[0]);
    return group(panels,base?{axes:[base.u,base.v],closed:sections.length===2}:{closed:false});
  }
  G.space={cutLine,offset,intersect,crossings,trim,project,fill,loft,distance,spans,slices};
})();
