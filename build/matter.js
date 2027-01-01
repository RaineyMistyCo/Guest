/* Materials describe fabrication and contact, never a structural permission. */
(() => {
  "use strict";
  const G=GuestLang;
  const colors = {
    蜜木:"#d99857",胡桃:"#875039",奶油:"#fff1cc",赤陶:"#df6849",鼠尾草:"#7ba978",
    海蓝:"#488eae",蜂蜜:"#ffbb44",玫瑰:"#f88e97",松绿:"#287967",石灰:"#a7afb0",
    雪白:"#fff9eb",丁香:"#ac91cc",咖啡:"#593e37",青草:"#aaca61",番茄:"#e64e3b",
    桃色:"#f4ab94",嫩草绿:"#a7cf70",苔草绿:"#88b957",芽绿:"#badc79",苹果绿:"#70aa52",
    海松青:"#388586",深海蓝:"#3d6688",琉璃蓝:"#5895c6",杏橙:"#ed8750",莓果红:"#ca5145",
    香芋紫:"#9883b0",芒果黄:"#eca749",浅杏色:"#ffe3a6",雾蓝:"#a9d8df",樱粉:"#e7888d",
    贝壳白:"#fff4da",燕麦色:"#eac487",蜜沙色:"#ffdf9c",潮水色:"#80d6c4",海沫白:"#ddfcdf"
  };
  const swatches=Object.keys(colors);

  const {X,Y,Z,O,EPS,add,sub,cross,dot,len,unit,mid,basis,apply,dir,xyz,face,rect,edges,point,flat,group,moved,range,uv,area}=G.geo;
  const {shift,multiply}=G;
  const materials=new Map();
  // A new stock chooses a process independently of the mesh used to draw it.
  const sheet={grain:"u",fit:false,stagger:false,overlay:false,overlap:1,
    path:"stretch",datum:"center",offset:0,mount:"xy"};
  const board={grain:"v"},masonry={stagger:true};
  const shingle={grain:"v",fit:true,overlay:true,overlap:1.06,path:"repeat",datum:"base"};
  function stock(name,fields,defaults,hue,shape=name,process={},profile="box"){
    const spec={name,shape,profile,keys:fields.split(" "),defaults,hue,process:{...sheet,...process}};
    materials.set(name,spec);
    return spec;
  }
  stock("木板","宽 厚 深",[2,.16,.5],0,"木板",board);
  stock("木梁","宽 厚 深",[2,.16,.16],1,"木板",board);
  stock("木条","宽 厚 深",[1,.045,.045],1,"木板",board);
  stock("软木条","宽 厚 深",[1,.06,.09],0,"木板",board);
  stock("柱","直径 高",[.25,2.5],1,"柱",{},"cylinder");
  stock("木柱","直径 高",[.25,2.5],1,"柱",{},"cylinder");
  stock("玻璃","宽 厚 深",[1,.045,1],5);
  stock("砖块","宽 厚 深",[.55,.14,.26],3,"砖",masonry);
  stock("石块","宽 厚 深",[.72,.3,.42],9,"砖",masonry);
  stock("砖","宽 厚 深",[.55,.14,.26],3,"砖",masonry);
  stock("土","宽 厚 深",[2,.2,2],13);
  stock("瓦片","长 拱高 宽",[.56,.1,.36],3,"瓦片",shingle,"arched");
  stock("脊瓦件","长 拱高 宽",[.56,.15,.36],3,"瓦片",{...shingle,offset:.17},"arched");
  stock("绳子","长 直径",[1,.05],0,"绳",{},"cord");
  for(const [name,h,w,y,d,process] of [["花",7,.36,.52,.36],["树",4,1.84,3,1.84],
    ["松树",8,1.65,3,1.65],["石头",9,.6,.32,.5,masonry],["苹果",14,.28,.34,.28],
    ["球",6,.42,.42,.42],["灌木",4,1.05,.67,.86],["灯",6,.32,.54,.32]]){
    stock(name,"大小",[1],h,name,{...process,mount:"xz"},"prop");
    materials.get(name).size=[w,y,d];
  }
  const item=(parts,extra={})=>({kind:"item",entity:"body",pose:shift(),parts,...extra});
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
    const dims=spec.size?spec.size.map(x=>x*w):spec.profile==="cylinder"?[w,h,w]:spec.profile==="cord"?[w,h,h]:[w,h,d];
    if(material!==undefined&&!material?.stock)throw Error("材料需要一种物质");
    if(tint!==undefined&&tint.kind!=="color")throw Error("颜色需要色板中的名称");
    const substance=material?.stock?.name??spec.name;
    const hue=tint?.index??material?.parts[0].hue??spec.hue;
    const fields=Object.fromEntries(spec.keys.map((k,i)=>[k,sizes[i]]));
    fields.颜色={kind:"color",index:hue};
    if(material)fields.材料=material;
    const process=material?.process??spec.process;
    return item([{name:spec.shape,shape:spec.profile,substance,hue,dims,m:shift(),weight:1}],{stock:spec,process,fields});
  }
  function connections(v){
    const clusters=new Set(v.clusters);
    if(v.kind==="group")for(const member of v.items)
      for(const cluster of connections(member))clusters.add(cluster);
    return clusters;
  }
  // Bodies own geometry. An assembly publishes handles and named geometry
  // in the same local frame without copying its children into the scene.
  function component(props){
    const source=props.get("实体"),anchor=props.get("基准"),extent=props.get("占位");
    if(anchor!==undefined&&anchor.kind!=="point")throw Error("基准需要一个点");
    if(extent!==undefined&&!G.geo.region(extent))throw Error("占位需要一个区域");
    if(!props.has("实体"))return {kind:"record",props};
    const parts=collect(source);
    return item(parts,{entity:"assembly",props,pose:source.pose??shift(),
      anchor:anchor?.p,clusters:[...connections(source)]});
  }
  function move(v,m,instances=new Map()){
    if(!v?.kind||["color","anchor","local"].includes(v.kind))return v;
    if(instances.has(v))return instances.get(v);
    const copy=x=>move(x,m,instances);
    const remap=()=>v.clusters?.map(ps=>ps.map(p=>instances.get(p)));
    if(v.kind==="group"){
      const items=v.items.map(copy);
      const result=G.geo.regroup(v,items,{frame:v.frame&&copy(v.frame),clusters:remap()});
      if(v.axes)result.axes=v.axes.map(a=>dir(m,a));
      if(v.baseline){
        const {host,o,d}=v.baseline;
        result.baseline={host:copy(host),o:apply(m,o),d:dir(m,d)};
      }
      if(v.plan)result.plan={...v.plan,target:copy(v.plan.target)};
      instances.set(v,result);
      return result;
    }
    if(v.kind!=="item"&&v.kind!=="record")return moved(v,m,instances);
    const out={...v};
    instances.set(v,out);
    if(v.kind==="item"){
      out.pose=multiply(m,v.pose);
      out.parts=v.parts.map(p=>{
        if(!instances.has(p))instances.set(p,{...p,m:multiply(m,p.m)});
        return instances.get(p);
      });
      if(v.clusters)out.clusters=remap();
      // The support is an external reference. Copying an installed component
      // must not give its apertures a new, unrelated support identity.
      for(const k of ["top","bottom","path"])if(v[k])out[k]=copy(v[k]);
      for(const k of ["anchor","at"])if(v[k])out[k]=apply(m,v[k]);
    }
    if(v.props)out.props=new Map([...v.props].map(([k,x])=>[k,copy(x)]));
    return out;
  }
  function box(v,world=false){
    if(v.kind!=="item")throw Error("包围盒需要实体或装配体");
    const pose=world?shift():v.pose;
    const parts=world?v.parts:G.transform(v.parts,G.geo.inverse(pose));
    return {kind:"box",...G.bounds(parts),pose};
  }
  function feature(b,k){
    const {min,max,center,pose,size:[w,,d]}=b;
    const p=center.slice();
    if(k==="顶端"||k==="顶面")p[1]=max[1];
    else if(k==="底端"||k==="底面")p[1]=min[1];
    else if(k==="左端")p[0]=min[0];
    else if(k==="右端")p[0]=max[0];
    else if(k!=="中心")throw Error("包围盒没有该特征 "+k);
    if(k==="顶面"||k==="底面")return supportSurface(rect(w,d,apply(pose,p),dir(pose,X),dir(pose,Z),dir(pose,Y)),k==="顶面");
    return point(apply(pose,p));
  }
  function place(v,p){
    const parts=collect(v);
    if(!parts.length)throw Error("在 的左侧需要物件");
    const box=G.bounds(parts);
    const anchor=v.anchor??(v.stock?apply(parts[0].m,O):[box.center[0],box.min[1],box.center[2]]);
    let m=shift(...sub(p.p,anchor));
    if(p.host?.n){
      const n=p.host.up??p.host.n,u=p.host.u;
      m=multiply(basis(u,n,cross(u,n),p.p),shift(...anchor.map(x=>-x)));
    }
    return {...move(v,m),at:p.p,host:p.host};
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
  // A bottom surface faces outwards. Locations derived from its sketch still
  // use the object's local up axis. A flush installation uses the normal.
  function supportSurface(f,top){
    return top?f:{...f,up:f.n,n:G.geo.neg(f.n)};
  }
  function footprint(v,top){
    const p=v.parts[0];
    if(v.entity==="assembly"){
      const body=v.props.get("实体");
      if(body?.kind==="item")return (top?body.top:body.bottom)??footprint(body,top);
    }
    if(!v.stock||v.parts.length!==1)throw Error("作品未公开支撑面");
    const [w,h,d]=p.dims;
    if(!["box","cylinder"].includes(p.shape))throw Error("这个物件未公开平面支撑");
    if(p.shape==="cylinder"){
      const circle=G.geo.regular(64,w/2,[0,top?h:0,0],true);
      return supportSurface(moved(circle,p.m),top);
    }
    return supportSurface(rect(w,d,apply(p.m,[0,top?h:0,0]),dir(p.m,X),dir(p.m,Z),dir(p.m,Y)),top);
  }
  function cover(template,f,ctx){
    if(!template.stock||f.kind!=="face")throw Error("铺 需要材料和区域，请先取闭合轮廓的内部");
    const proto=template.parts[0],[w,t,d]=proto.dims;
    const process=template.process;
    const across=process.grain==="v";
    const style={whole:template.whole,pitchX:across?d:w,pitchY:across?w:d,
      fit:process.fit,stagger:process.stagger};
    const offset=template.onBottom||process.overlay?0:-t;
    const cuts=G.cut(f,style,ctx.charge);
    ctx.make(cuts.length);
    const parts=cuts.map(({w:dx,h:dy,x,y,profile,col,row})=>{
      const origin=xyz(f,x,y,offset+t/2);
      if(process.overlay && Math.abs(profile.reduce((a,p)=>a+area(p),0)-dx*dy)<EPS){
        const m=basis(f.v,f.n,unit(cross(f.v,f.n)),xyz(f,x,y+dy/2,offset));
        return {...proto,m,dims:[dy*process.overlap,t,dx]};
      }
      return {...proto,m:basis(f.u,f.v,f.n,origin),dims:[dx,dy,t],profile,infill:{col,row}};
    });
    const layer=z=>moved({...f,up:f.n},shift(...f.n.map(x=>z*x)));
    return item(parts,{pose:basis(f.u,f.n,f.v,f.o),top:layer(offset+t),bottom:supportSurface(layer(offset),false)});
  }
  function along(v,path,ctx){
    if(!v.stock||!["line","path","face"].includes(path.kind))throw Error("沿 需要材料和路径");
    const part=v.parts[0],parts=[],process=v.process;
    // The curved stock is one continuous annular solid. The sampled rings
    // are only a tessellation for clipping, never independent straight beams.
    if(path.circle&&process.path==="stretch"){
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
      const count=process.path==="stretch"?1:Math.ceil(e.length/s[0]);
      const pitch=process.path==="segment"?s[0]:e.length/count;
      ctx.make(count);
      for(let i=0;i<count;i++){
        const step=Math.min(pitch,e.length-i*pitch),c=add(e.a,axis,i*pitch+step/2);
        const seat=process.offset-(process.datum==="base"?0:s[1]/2);
        const m=basis(axis,y,z,add(c,y,seat));
        parts.push({...part,m,dims:[step*process.overlap,s[1],s[2]]});
      }
    }
    return item(parts,{path});
  }
  // A sawn part is a union of convex prisms, including around its holes.
  // Only use the bounding box to discard impossible pairs.
  function prisms({p,axes:[x,y,z]}){
    const [w,h,d]=p.dims;
    if(!p.profile&&p.shape!=="cylinder")return [{
      axes:[x,y,z],normals:[x,y,z],center:apply(p.m,[0,h/2,0]),dims:p.dims
    }];
    const column=p.shape==="cylinder"&&!p.profile;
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
  // Convex pieces used both by contact detection and plane sectioning.
  function hulls(body,charge,plane){
    const result=[];
    for(const p of collect(body)){
      const axes=[X,Y,Z].map(a=>dir(p.m,a));
      // An axial slice through round stock is a rectangle. Its width is the
      // chord of the design circle, independent of the collision tessellation.
      if(plane&&!p.profile&&p.shape==="cylinder"&&Math.abs(dot(axes[1],plane.n))<EPS){
        const center=apply(p.m,O),distance=dot(sub(plane.o,center),plane.n);
        const r=p.dims[0]/2;
        if(Math.abs(distance)>=r-EPS)continue;
        const foot=add(center,plane.n,distance),axis=unit(cross(axes[1],plane.n));
        const half=Math.sqrt(r*r-distance*distance);
        const lo=[add(foot,axis,-half),add(foot,axis,half)];
        result.push({lo,hi:lo.map(q=>add(q,axes[1],p.dims[1]))});
        charge(4);
        continue;
      }
      for(const h of prisms({p,axes})){
        const [w,,d]=p.dims;
        const ring=h.pts??[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>
          add(add(h.center,axes[0],x*w/2),axes[2],z*d/2));
        const n=h.extrusion??axes[1],half=h.depth??p.dims[1]/2;
        const lo=ring.map(v=>add(v,n,-half)),hi=ring.map(v=>add(v,n,half));
        charge(ring.length);
        result.push({lo,hi});
      }
    }
    return result;
  }
  function extreme(body,n,charge){
    const points=hulls(body,charge).flatMap(({lo,hi})=>lo.concat(hi));
    if(!points.length)throw Error("空物件没有极点");
    let best=-Infinity,tip;
    for(const p of points)if(dot(n,p)>best){best=dot(n,p);tip=p;}
    return point(tip);
  }
  function sections(body,plane,charge){
    let regions=[];
    for(const {lo,hi} of hulls(body,charge,plane)){
      const pts=[];
      function hit(a,b){
        const u=dot(sub(a,plane.o),plane.n),v=dot(sub(b,plane.o),plane.n);
        if(Math.abs(u)<EPS)pts.push(a);
        else if(u*v<0)pts.push(add(a,sub(b,a),u/(u-v)));
      }
      lo.forEach((p,i)=>{
        const j=(i+1)%lo.length;
        hit(p,lo[j]);hit(hi[i],hi[j]);hit(p,hi[i]);
      });
      const unique=pts.filter((p,i)=>!pts.slice(0,i).some(q=>len(sub(p,q))<EPS));
      if(unique.length<3)continue;
      const center=G.geo.mean(unique);
      const angle=p=>Math.atan2(dot(sub(p,center),plane.v),dot(sub(p,center),plane.u));
      unique.sort((p,q)=>angle(p)-angle(q));
      if(Math.abs(area(unique.map(p=>uv(plane,p))))<EPS*EPS)continue;
      let f=face(unique,plane.u,plane.v,plane.n);
      const rest=[];
      for(const other of regions){
        const union=G.regions.combine(f,other,"union",charge);
        if(union.length===1)f=union[0];
        else rest.push(other);
      }
      regions=[...rest,f];
    }
    return regions;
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
          if(a.p.profile||b.p.profile||a.p.shape==="cylinder"||b.p.shape==="cylinder"){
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
  G.matter={sections,extreme,component,box,feature,item,connections,requireNum,positive,create,move,place,collect,footprint,cover,along,contacts};
})();
