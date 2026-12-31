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
  const each=x=>x.kind==="group"?x.items:[x];
  const flat=x=>x.kind==="group"?x.items.flatMap(flat):[x];
  const sides=(ps,closed=true,host)=>ps.slice(0,closed?ps.length:-1).map((p,i)=>line(p,ps[(i+1)%ps.length],host));
  const edges=v=>v.kind==="line"?[v]:sides(v.pts,v.closed!==false,v);
  function face(pts,u,v,n,meta={}){
    if(pts.length<3)throw Error("面至少需要三个顶点");
    if(pts.length>512)throw Error("一个轮廓最多 512 个顶点");
    const o=pts[0];
    if(!u)u=unit(sub(pts[1],o));
    if(!n){
      const d=pts.map(p=>cross(u,sub(p,o))).find(a=>len(a)>EPS);
      if(!d)throw Error("共线的点不能成面");
      n=unit(d);
      if(dot(n,Y)<0)n=n.map(x=>-x);
    }
    if(!v)v=unit(cross(n,u));
    if(pts.some(p=>Math.abs(dot(sub(p,o),n))>EPS))throw Error("边界不在同一个平面");
    const f={kind:"face",pts,u,v,n,o,holes:[],supportKey:{},...meta};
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
  function inset(f,d){
    if(f.kind!=="face")throw Error("内退需要一个面");
    if(f.circle){
      const c=mean(f.pts),r=f.circle-d;
      if(r<=EPS)throw Error("内退后轮廓消失");
      return face(f.pts.map(p=>add(c,sub(p,c),r/f.circle)),f.u,f.v,f.n,{circle:r});
    }
    const ps=f.pts, sign=Math.sign(area(ps.map(p=>uv(f,p))));
    const normals=sides(ps).map(e=>unit(cross(cross(f.u,f.v),sub(e.b,e.a))));
    const points=ps.map((p,i)=>{
      const a=normals[(i+ps.length-1)%ps.length],b=normals[i],k=1+dot(a,b);
      if(k<EPS)throw Error("内退在此处没有唯一交点");
      return add(p,add(a,b),d*sign/k);
    });
    if(sides(points).some((e,i)=>dot(sub(e.b,e.a),sub(ps[(i+1)%ps.length],ps[i]))<=0))
      throw Error("内退后外环分裂或消失");
    return simple(face(points,f.u,f.v,f.n));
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
      return line(a.p,b.p);
    }
    if(a.kind==="point")[a,b]=[b,a];
    if(a.kind!=="line"||!["point","line"].includes(b.kind))throw Error("连 需要点或直边");
    let pts=[a.a,a.b];
    if(b.kind==="point")pts.push(b.p);
    else {
      const choices=[[b.b,b.a],[b.a,b.b]];
      const ok=choices.map(pair=>{try{return simple(face(pts.concat(pair)));}catch{return null;}}).filter(Boolean);
      if(ok.length!==1)throw Error(ok.length?"两端的对应不唯一":"两边需要共面且不相交");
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
  function moved(f,m){
    const go=p=>apply(m,p),axis=p=>dir(m,p);
    switch(f.kind){
      case "point":return point(go(f.p),f.host&&moved(f.host,m));
      case "line":return line(go(f.a),go(f.b),f.host&&moved(f.host,m));
      case "path":return {...f,pts:f.pts.map(go)};
      case "face":return {...f,supportKey:{},o:go(f.o),u:axis(f.u),v:axis(f.v),n:axis(f.n),
        pts:f.pts.map(go),holes:f.holes.map(ps=>ps.map(go))};
      default:throw Error("需要可变换的几何");
    }
  }
  Object.assign(G,{bounds,transform,shift,rotation,multiply,scale});
  G.geo={X,Y,Z,O,EPS,dot,cross,add,sub,len,unit,mid,mean,basis,apply,dir,xyz,uv,range,area,
    point,line,group,each,flat,sides,edges,face,rect,regular,inset,edgeRole,pathPoint,link,simple,moved,section};
})();
