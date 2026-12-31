/* Cut arbitrary planar polygons into convex strips. Changes in vertical order
   occur only at endpoints and crossings. A through-cut separates a board. */
(() => {
  "use strict";
  const G=GuestLang,{uv,area,range,EPS}=G.geo;
  const yAt=(e,x)=>e.y+(x-e.x)*e.s;
  function segments(poly){
    const lines=[];
    for(let i=0;i<poly.length;i++){
      const [x,y]=poly[i],[u,v]=poly[(i+1)%poly.length];
      if(Math.abs(u-x)>EPS)lines.push({x,y,s:(v-y)/(u-x),l:Math.min(x,u),r:Math.max(x,u)});
    }
    return lines;
  }
  function pairs(edges,x){
    const lines=edges.filter(e=>e.l<x&&x<e.r).sort((a,b)=>yAt(a,x)-yAt(b,x));
    const spans=[];
    for(let i=1;i<lines.length;i+=2)spans.push([lines[i-1],lines[i]]);
    return spans;
  }
  function strips(outline,holes,charge){
    const rings=[outline,...holes], [outer,...cuts]=rings.map(segments);
    const all=[outer,...cuts].flat(),xs=rings.flat().map(p=>p[0]);
    charge(all.length**2);
    for(let i=0;i<all.length;i++)for(let j=0;j<i;j++){
      const a=all[i],b=all[j],x=Math.max(a.l,b.l);
      if(a.s===b.s)continue;
      const t=x+(yAt(b,x)-yAt(a,x))/(a.s-b.s);
      if(t>x&&t<Math.min(a.r,b.r))xs.push(t);
    }
    xs.sort((a,b)=>a-b);
    const marks=xs.filter((x,i)=>!i||x-xs[i-1]>EPS);
    charge(marks.length*all.length);
    const spans=[];
    for(let i=1;i<marks.length;i++){
      const l=marks[i-1],r=marks[i],x=(l+r)/2;
      const blockers=cuts.flatMap(c=>pairs(c,x)).sort(([a],[b])=>yAt(a,x)-yAt(b,x));
      for(const [a,b] of pairs(outer,x)){
        let low=a;
        for(const [u,v] of blockers){
          if(yAt(u,x)>=yAt(b,x))break;
          if(yAt(u,x)>yAt(low,x))spans.push({l,r,low,high:u});
          if(yAt(v,x)>yAt(low,x))low=v;
        }
        if(yAt(b,x)>yAt(low,x))spans.push({l,r,low,high:b});
      }
    }
    return spans;
  }
  function clip(ps,y,s){
    const out=[];
    ps.forEach((a,i)=>{
      const b=ps[(i+1)%ps.length],inside=s*(a[1]-y)>=0;
      if(inside)out.push(a);
      if(inside!==(s*(b[1]-y)>=0))out.push([a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]),y]);
    });
    return out;
  }
  function root(a){
    while(a.parent)a=a.parent;
    return a;
  }
  function cut(f,stock,charge){
    const poly=f.pts.map(p=>uv(f,p)),holes=f.holes.map(h=>h.map(p=>uv(f,p)));
    const [left,right]=range(poly,0),[bottom,top]=range(poly,1);
    const w=right-left,h=top-bottom;
    const nx=stock.whole?1:Math.max(1,Math.ceil(w/stock.pitchX-EPS));
    const ny=stock.whole?1:Math.max(1,Math.ceil(h/stock.pitchY-EPS));
    if(nx*ny>6000)throw Error("铺设网格超过 6000 格");
    const dx=stock.fit||stock.whole?w/nx:stock.pitchX,dy=stock.fit||stock.whole?h/ny:stock.pitchY;
    const cells=new Map(),pieces=[];
    for(const {l,r,low,high} of strips(poly,holes,charge)){
      const y0=Math.min(yAt(low,l),yAt(low,r)),y1=Math.max(yAt(high,l),yAt(high,r));
      for(let j=Math.max(0,Math.floor((y0-bottom)/dy));j<ny&&bottom+j*dy<y1-EPS;j++){
        const y=bottom+j*dy;
        const start=left+(w-nx*dx)/2-(stock.stagger&&j%2?dx/2:0);
        for(let i=Math.max(0,Math.floor((l-start)/dx));start+i*dx<r-EPS;i++){
          charge(1);
          const a=Math.max(l,start+i*dx),b=Math.min(r,start+(i+1)*dx);
          if(b-a<EPS)continue;
          const p=[[a,yAt(low,a)],[b,yAt(low,b)],[b,yAt(high,b)],[a,yAt(high,a)]];
          const shape=clip(clip(p,y,1),y+dy,-1);
          if(shape.length<3||area(shape)<EPS*EPS)continue;
          const key=i+"/"+j,prev=cells.get(key)||[],part={i,j,a,b,shape};
          charge(prev.length);
          const ends=(piece,x)=>range(piece.shape.filter(pt=>Math.abs(pt[0]-x)<EPS),1);
          for(const other of prev){
            if(Math.abs(other.b-a)>EPS)continue;
            const [u,v]=ends(other,a),[t,q]=ends(part,a);
            if(Math.min(v,q)-Math.max(u,t)>EPS){
              const origin=root(other),target=root(part);
              if(origin!==target)target.parent=origin;
            }
          }
          prev.push(part);cells.set(key,prev);pieces.push(part);
        }
      }
    }
    const groups=new Map();
    for(const p of pieces){
      const id=root(p);
      if(!groups.has(id))groups.set(id,[]);
      groups.get(id).push(p.shape);
    }
    return [...groups].map(([{i,j},polys])=>{
      const points=polys.flat(),[l,r]=range(points,0),[b,t]=range(points,1),cx=(l+r)/2;
      return {col:i,row:j,x:cx,y:b,w:r-l,h:t-b,
        profile:polys.map(poly=>poly.map(([x,y])=>[x-cx,y-b]))};
    });
  }
  G.cut=cut;
})();
