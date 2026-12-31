/* Materials describe fabrication and contact, never a structural permission. */
(() => {
  "use strict";
  const G=GuestLang;
  const colors = {
    蜜木:"#d99857",胡桃:"#875039",奶油:"#fff1cc",赤陶:"#df6849",鼠尾草:"#7ba978",
    海蓝:"#488eae",蜂蜜:"#ffbb44",玫瑰:"#f88e97",松绿:"#287967",石灰:"#a7afb0",
    雪白:"#fff9eb",丁香:"#ac91cc",咖啡:"#593e37",青草:"#aaca61",番茄:"#e64e3b"
  };
  const swatches=Object.keys(colors);

  const {X,Y,Z,O,EPS,add,sub,cross,dot,len,unit,mid,basis,apply,dir,xyz,face,rect,edges,point,flat,group,moved,range,uv,area}=G.geo;
  const {shift,multiply}=G;
  const materials=new Map();
  function stock(name,fields,defaults,hue,shape=name){
    materials.set(name,{name,shape,keys:fields.split(" "),defaults,hue});
  }
  stock("木板","宽 厚 深",[2,.16,.5],0);
  stock("木梁","宽 厚 深",[2,.16,.16],1,"木板");
  stock("木条","宽 厚 深",[1,.045,.045],1,"木板");
  stock("软木条","宽 厚 深",[1,.06,.09],0,"木板");
  stock("柱","直径 高",[.25,2.5],1);
  stock("木柱","直径 高",[.25,2.5],1,"柱");
  stock("玻璃","宽 厚 深",[1,.045,1],5);
  stock("砖块","宽 厚 深",[.55,.14,.26],3,"砖");
  stock("石块","宽 厚 深",[.72,.3,.42],9,"砖");
  stock("砖","宽 厚 深",[.55,.14,.26],3);
  stock("土","宽 厚 深",[2,.2,2],13);
  stock("瓦片","长 拱高 宽",[.56,.1,.36],3);
  stock("脊瓦件","长 拱高 宽",[.56,.15,.36],3,"瓦片");
  stock("绳子","长 直径",[1,.05],0,"绳");
  for(const [name,h,w,y,d] of [["花",7,.36,.52,.36],["树",4,1.84,3,1.84],
    ["松树",8,1.65,3,1.65],["石头",9,.6,.32,.5],["苹果",14,.28,.34,.28],
    ["球",6,.42,.42,.42],["灌木",4,1.05,.67,.86],["灯",6,.32,.54,.32]]){
    stock(name,"大小",[1],h);
    materials.get(name).size=[w,y,d];
  }
  const item=(parts,extra={})=>({kind:"item",parts,...extra});
  function requireNum(n){
    if(typeof n!=="number"||!Number.isFinite(n))throw Error("需要有限数值");
    return n;
  }
  function positive(n){
    if(requireNum(n)<=0)throw Error("尺寸必须大于零");
    return n;
  }
  function create(spec,values,tint,material){
    const sizes=spec.keys.map((k,i)=>positive(values[i]??spec.defaults[i]));
    const [w,h,d]=sizes;
    const dims=spec.size?spec.size.map(x=>x*w):spec.shape==="柱"?[w,h,w]:spec.shape==="绳"?[w,h,h]:[w,h,d];
    if(material!==undefined&&!material?.stock)throw Error("材料需要一种物质");
    if(tint!==undefined&&tint.kind!=="color")throw Error("颜色需要色板中的名称");
    const substance=material?.stock?.name??spec.name;
    const hue=tint?.index??material?.parts[0].hue??spec.hue;
    const fields=Object.fromEntries(spec.keys.map((k,i)=>[k,sizes[i]]));
    return item([{name:spec.shape,substance,hue,dims,m:shift(),weight:1}],{stock:spec,fields});
  }
  function connections(v){
    const clusters=new Set(v.clusters);
    if(v.kind==="group")for(const member of v.items)
      for(const cluster of connections(member))clusters.add(cluster);
    return clusters;
  }
  function move(v,m,instances=new Map()){
    const remap=()=>v.clusters?.map(ps=>ps.map(p=>instances.get(p)));
    if(v.kind==="group"){
      const items=v.items.map(x=>move(x,m,instances));
      return group(items,{closed:v.closed,frame:v.frame&&moved(v.frame,m),clusters:remap()});
    }
    if(v.kind!=="item")return moved(v,m);
    const out={...v,parts:v.parts.map(p=>{
      if(!instances.has(p))instances.set(p,{...p,m:multiply(m,p.m)});
      return instances.get(p);
    })};
    if(v.clusters)out.clusters=remap();
    for(const k of ["top","bottom","hole","contact","path"])if(v[k])out[k]=moved(v[k],m);
    if(v.anchor)out.anchor=apply(m,v.anchor);
    if(v.at)out.at=apply(m,v.at);
    return out;
  }
  function place(v,p){
    const parts=collect(v);
    if(!parts.length)throw Error("在 的左侧需要物件");
    const box=G.bounds(parts);
    const anchor=v.anchor??(v.stock?apply(parts[0].m,O):[box.center[0],box.min[1],box.center[2]]);
    let m=shift(...sub(p.p,anchor));
    if(p.host?.n){
      const n=p.host.n,u=p.host.u;
      m=multiply(basis(u,n,cross(u,n),p.p),shift(...anchor.map(x=>-x)));
    }
    return move(v,m);
  }
  function collect(v){
    const parts=new Set();
    for(const x of flat(v)){
      if(x.kind!=="item")throw Error("需要物件或物件组，几何可以单独预览");
      for(const p of x.parts)parts.add(p);
      if(parts.size>6000)throw Error("超过 6000 件物质预算");
    }
    return [...parts];
  }
  function footprint(v,top){
    const p=v.parts[0];
    if(!v.stock||v.parts.length!==1)throw Error("作品未公开支撑面");
    const [w,h,d]=p.dims;
    if(v.stock.size||["绳","瓦片"].includes(p.name))throw Error("这个物件未公开平面支撑");
    if(p.name==="柱"){
      const circle=G.geo.regular(64,w/2,[0,top?h:0,0],true);
      return moved(circle,p.m);
    }
    return rect(w,d,apply(p.m,[0,top?h:0,0]),dir(p.m,X),dir(p.m,Z),dir(p.m,Y));
  }
  function cover(template,f,ctx){
    if(!template.stock||f.kind!=="face"||f.outline)throw Error("铺 需要材料和区域，请先取闭合轮廓的内部");
    const proto=template.parts[0],[w,t,d]=proto.dims;
    const tile=proto.name==="瓦片",wood=proto.name==="木板";
    const style={whole:template.whole,pitchX:wood||tile?d:w,pitchY:wood||tile?w:d,
      fit:tile,stagger:["砖","石头"].includes(proto.name)};
    const offset=template.onBottom||tile?0:-t;
    const cuts=G.cut(f,style,ctx.charge);
    ctx.make(cuts.length);
    const parts=cuts.map(({w:dx,h:dy,x,y,profile,col,row})=>{
      const origin=xyz(f,x,y,offset+t/2);
      if(tile && Math.abs(profile.reduce((a,p)=>a+area(p),0)-dx*dy)<EPS){
        const m=basis(f.v,f.n,unit(cross(f.v,f.n)),xyz(f,x,y+dy/2,offset));
        return {...proto,m,dims:[dy*1.06,t,dx]};
      }
      return {...proto,m:basis(f.u,f.v,f.n,origin),dims:[dx,dy,t],profile,infill:{col,row}};
    });
    const layer=z=>moved(f,shift(...f.n.map(x=>z*x)));
    return item(parts,{top:layer(offset+t),bottom:layer(offset)});
  }
  function along(v,path,ctx){
    if(!v.stock||!["line","path","face"].includes(path.kind))throw Error("沿 需要材料和路径");
    const part=v.parts[0],parts=[];
    // The curved stock is one continuous annular solid. The sampled rings
    // are only a tessellation for clipping, never independent straight beams.
    if(path.circle&&part.name!=="瓦片"){
      const half=part.dims[2]/2;
      const band=G.geo.inset(path,-half);
      if(path.circle>half+EPS)band.holes.push(G.geo.inset(path,half).pts);
      const centered=moved(band,shift(...band.n.map(x=>x*part.dims[1]/2)));
      const result=cover({...v,whole:true},centered,ctx);
      return {...result,path};
    }
    for(const e of edges(path)){
      const axis=unit(sub(e.b,e.a)),s=part.dims;
      const up=Math.abs(dot(axis,Y))>.999?Z:Y;
      const z=unit(cross(axis,up)),y=cross(z,axis);
      const count=part.name==="瓦片"?Math.ceil(e.length/s[0]):1;
      ctx.make(count);
      for(let i=0;i<count;i++){
        const step=e.length/count,c=add(e.a,axis,step*(i+.5)),tile=part.name==="瓦片";
        const seat=v.stock.name==="脊瓦件"?.17:0;
        const m=basis(axis,y,z,add(c,y,tile?seat:-s[1]/2));
        parts.push({...part,m,dims:[step*(tile?1.06:1),s[1],s[2]]});
      }
    }
    return item(parts,{path});
  }
  // A sawn part is a union of convex prisms, including around its holes.
  // Only use the bounding box to discard impossible pairs.
  function prisms({p,axes:[x,y,z]}){
    const [w,h,d]=p.dims;
    if(!p.profile&&p.name!=="柱")return [{
      axes:[x,y,z],normals:[x,y,z],center:apply(p.m,[0,h/2,0]),dims:p.dims
    }];
    const column=p.name==="柱"&&!p.profile;
    const rings=column?[Array.from({length:18},(_,i)=>{
      const angle=i*Math.PI/9;
      return [Math.sin(angle)*w/2,Math.cos(angle)*d/2];
    })]:p.profile;
    const extrusion=column?y:z;
    return rings.map(poly=>{
      const pts=poly.map(([a,b])=>apply(p.m,column?[a,h/2,b]:[a,b,0]));
      const tangents=pts.map((q,i)=>sub(q,pts[(i+1)%pts.length])).filter(v=>len(v)>EPS).map(unit);
      return {pts,depth:(column?h:d)/2,extrusion,axes:[extrusion,...tangents],
        normals:[extrusion,...tangents.map(e=>cross(e,extrusion))]};
    });
  }
  function support(prism,n){
    if(prism.pts){
      const extra=prism.depth*Math.abs(dot(n,prism.extrusion));
      let a=Infinity,b=-Infinity;
      for(const p of prism.pts){
        const s=dot(p,n);a=Math.min(a,s);b=Math.max(b,s);
      }
      return [a-extra,b+extra];
    }
    const center=dot(prism.center,n);
    const radius=prism.axes.reduce((s,x,i)=>s+Math.abs(dot(n,x))*prism.dims[i]/2,0);
    return [center-radius,center+radius];
  }
  function overlaps(a,b,charge){
    charge(a.axes.length*b.axes.length);
    function separated(n){
      if(len(n)<EPS)return false;
      const [l,r]=support(a,n),[u,v]=support(b,n);
      return l>v+EPS||u>r+EPS;
    }
    if(a.normals.some(separated)||b.normals.some(separated))return false;
    for(const u of a.axes)for(const v of b.axes)if(separated(cross(u,v)))return false;
    return true;
  }
  // A fixed assembly only links touching pieces. Broad phase filters by X,
  // then oriented boxes are tested on face normals and cross-product axes.
  function contacts(parts,charge){
    const boxes=parts.map(p=>{
      const box=G.bounds([p]),axes=[X,Y,Z].map(a=>dir(p.m,a));
      return {...box,p,axes,c:apply(p.m,[0,p.dims[1]/2,0])};
    }).sort((a,b)=>a.min[0]-b.min[0]);
    const result=[];
    const radius=(b,n)=>b.axes.reduce((s,x,i)=>s+Math.abs(dot(n,x))*b.p.dims[i]/2,0);
    for(let i=0;i<boxes.length;i++){
      const a=boxes[i];
      for(let j=i+1;j<boxes.length&&boxes[j].min[0]<=a.max[0]+EPS;j++){
        const b=boxes[j];charge(1);
        if([1,2].some(k=>a.max[k]+EPS<b.min[k]||b.max[k]+EPS<a.min[k]))continue;
        charge(20);
        const axes=[...a.axes,...b.axes,...a.axes.flatMap(u=>b.axes.map(v=>cross(u,v)))];
        const delta=sub(b.c,a.c);
        if(axes.every(n=>Math.abs(dot(n,delta))<=radius(a,n)+radius(b,n)+EPS)){
          if(a.p.profile||b.p.profile||a.p.name==="柱"||b.p.name==="柱"){
            a.prisms??=prisms(a);b.prisms??=prisms(b);
            if(!a.prisms.some(x=>b.prisms.some(y=>overlaps(x,y,charge))))continue;
          }
          result.push([a.p.id,b.p.id]);
          if(result.length>30000)throw Error("连接数量超出预算");
        }
      }
    }
    return result;
  }
  Object.assign(G,{colors,swatches,materials});
  G.matter={item,connections,requireNum,positive,create,move,place,collect,footprint,cover,along,contacts};
})();
