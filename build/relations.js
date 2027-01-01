/* The public vocabulary is independent of gallery names and the editor. */
(() => {
  "use strict";
  const G=GuestLang;
  const {X,Z,O,add,sub,dot,len,mean,point,group,flat,each,edges,rect,regular,
    face,inset,edgeRole,pathPoint,link,range,uv,simple,direction,region,boundary,pack,neg,EPS}=G.geo;
  const {collect,positive,requireNum,create,move,cover,along,footprint}=G.matter;
  const {shift,rotation,multiply}=G;
  const ops=new Map();
  function op(name,signature,run){
    const keys=signature?signature.split(" "):[];
    const required=keys.filter(k=>!k.endsWith("?")).length;
    ops.set(name,{keys:keys.map(k=>k.replace("?","")),required,run});
  }
  function select(v,fn){
    return v.kind==="group"?G.geo.regroup(v,v.items.map(x=>select(x,fn))):fn(v);
  }
  function getPoint(x){
    if(x?.kind!=="point")throw Error("需要几何点");
    return x.p;
  }
  function points(args){
    const vs=args.flatMap(flat);
    if(vs.length<2||vs.length>512)throw Error("路径需要 2 至 512 个点");
    return vs.map(getPoint);
  }
  function supported(v,host){
    if(host?.kind!=="face")return v;
    if(v.kind==="group")return G.geo.regroup(v,v.items.map(x=>supported(x,host)));
    if(v.kind==="face")return {...v,support:host};
    if(v.region)return boundary(supported(v.region,host));
    return v;
  }
  function best(v,score,minimum=-Infinity){
    const ranked=flat(v).map(x=>[x,score(x)]).filter(([,s])=>s>minimum);
    if(!ranked.length)throw Error("没有符合条件的几何对象");
    const max=Math.max(...ranked.map(x=>x[1]));
    return pack(ranked.filter(([,s])=>s>=max-EPS).map(([x])=>x));
  }
  function relation(v,other,parallel){
    const n=direction(other);
    const aligned=flat(v).filter(x=>{
      const dotProduct=Math.abs(dot(direction(x),n));
      // A line parallel to a plane is perpendicular to its normal.
      const unlike=[x,other].some(y=>region(y)||y.kind==="plane")&&[x,other].some(y=>y.kind==="line");
      return parallel!==unlike?dotProduct>1-EPS:dotProduct<EPS;
    });
    return pack(aligned);
  }
  function field(v,k,ctx){
    if(v.props?.has(k))return supported(v.props.get(k),v.host);
    if(k==="轴线"){
      if(v.kind==="line")return v;
      if(v.path?.kind==="line")return v.path;
      if(v.kind==="item")return link(ctx.read(v,"底端"),ctx.read(v,"顶端"));
    }
    if(v.kind==="group"){
      if(k==="数量")return v.items.length;
      if(["前","后","左","右"].includes(k)&&flat(v).every(x=>x.kind==="face")){
        const [u,w]=v.axes??(v.frame?.u?[v.frame.u,v.frame.v]:[X,Z]),axis={前:w,后:neg(w),左:neg(u),右:u}[k];
        const matches=flat(v).filter(f=>dot(axis,f.n)>1-EPS);
        if(matches.length!==1)throw Error("找不到唯一的"+k+"面");
        return matches[0];
      }
      return G.geo.regroup(v,v.items.map(x=>ctx.read(x,k)));
    }
    if(v.kind==="box"){
      if(["宽","高","深"].includes(k))return v.size["宽高深".indexOf(k)];
      return G.matter.feature(v,k);
    }
    if(v.kind==="item"){
      if(Object.hasOwn(v.fields??{},k))return v.fields[k];
      if(k==="局部包围盒"||k==="世界包围盒")return G.matter.box(v,k==="世界包围盒");
      if(["顶端","底端","左端","右端","中心","宽","高","深"].includes(k))
        return ctx.read(ctx.read(v,"局部包围盒"),k);
      if(k==="顶面"||k==="底面"){
        const top=k==="顶面";
        return (top?v.top:v.bottom)??footprint(v,top);
      }
      if(v.path){
        if(k==="路径")return v.path;
        if(["起点","终点","中点","长度"].includes(k))return ctx.read(v.path,k);
      }
      if(k==="位置"&&v.at)return point(v.at,v.host);
      if(k==="承载面"&&v.host)return v.host;
    }
    if(v.kind==="direction"||v.kind==="axis"){
      if(["x","y","z"].includes(k))return direction(v)["xyz".indexOf(k)];
    }
    if(v.kind==="point"&&["x","y","z"].includes(k))return v.p["xyz".indexOf(k)];
    if(k==="承载面"&&(v.host||v.support))return v.host??v.support;
    if(v.kind==="line"||v.kind==="path"||v.kind==="face"){
      if(k==="长度")return v.circle?2*Math.PI*v.circle:edges(v).reduce((a,b)=>a+b.length,0);
      if(k==="中点")return pathPoint(v,.5);
      if(k==="起点"||k==="终点")return pathPoint(v,k==="起点"?0:1);
      const f=region(v);
      const meta={closed:!!f,frame:f??v};
      if(k==="顶点"&&v.pts)return group(v.circle?[]:v.pts.map(p=>point(p,f??v)),meta);
      if(k==="边")return group(v.circle?[v]:edges(v),meta);
      if(f){
        if(k==="内部")return f;
        if(k==="轮廓"||k==="圆周"&&f.circle)return v.region?v:boundary(f);
        if(k==="孔")return group(f.holes.map(ps=>face(ps,f.u,f.v,f.n,{circle:ps.circle})));
        if(k==="法向")return {kind:"direction",vector:f.n};
        if(k==="中心"||k==="圆心"&&f.circle)return point(mean(f.pts),f);
        if(k==="半径"&&f.circle)return f.circle;
        if(["左边","右边","底边","顶边","前边","后边"].includes(k))return edgeRole(f,k);
        if(k==="横中线"||k==="纵中线")return G.space.cutLine(f,constants.get(k[0]+"向"),.5,ctx.charge);
        const ps=f.pts.map(p=>uv(f,p)),[a,b]=range(ps,0),[c,d]=range(ps,1);
        if(k==="宽")return b-a;
        if(k==="高"||k==="深")return d-c;
      }
    }
    throw Error("这个结果没有公开「"+k+"」");
  }
  // With two coordinates draw on XZ. A three-coordinate point uses XYZ.
  op("点","横 纵 深?",(_,x,y,z)=>point(z===undefined?[requireNum(x),0,requireNum(y)]:[x,y,z].map(requireNum)));
  op("线段","起点 终点",(_,a,b)=>{getPoint(a);getPoint(b);return link(a,b);});
  op("折线","",(_, ...args)=>{
    const pts=points(args);
    if(pts.some((p,i)=>i&&len(sub(p,pts[i-1]))<G.geo.EPS))throw Error("折线有重合的相邻顶点");
    return {kind:"path",pts,closed:false};
  });
  op("轮廓","",(_, ...args)=>{
    const ps=points(args),f=args[0]?.frame;
    if(len(sub(ps[0],ps.at(-1)))<1e-7)ps.pop();
    return boundary(simple(face(ps,f?.u,f?.v,f?.n)));
  });
  op("矩形","宽 高 起点?",(_,w,h,a)=>boundary(rect(positive(w),positive(h),a?add(getPoint(a),[w/2,0,h/2]):O)));
  op("正多边形","边数 半径 中心?",(_,n,r,c)=>boundary(regular(requireNum(n),positive(r),c?getPoint(c):O)));
  op("圆","中心 半径",(_,c,r)=>boundary(regular(64,positive(r),getPoint(c),true)));
  op("内退","面 距离",(ctx,v,d)=>select(v,x=>inset(x,requireNum(d),ctx.charge)));
  op("方向","横 纵 深?",(_,x,y,z)=>z===undefined?
    {kind:"local",local:G.geo.unit([x,y].map(requireNum))}:
    {kind:"direction",vector:G.geo.unit([x,y,z].map(requireNum))});
  op("平面","原点 法向",(_,p,n)=>G.geo.plane(getPoint(p),direction(n)));
  op("取线","区域 方向 比例",(ctx,v,d,t)=>select(v,f=>G.space.cutLine(f,d,requireNum(t),ctx.charge)));
  op("偏移","基线 距离 方向?",(ctx,v,d,a)=>select(v,e=>G.space.offset(e,requireNum(d),a,ctx.charge)));
  op("求交","甲 乙",(ctx,a,b)=>G.space.intersect(a,b,ctx.charge));
  op("截面","目标 平面",(ctx,v,f)=>{
    const p=region(f)??f;
    if(!p.n)throw Error("截面需要指定切割平面");
    return G.space.intersect(v,G.geo.plane(p.o,p.n),ctx.charge);
  });
  op("投影","目标 基准 方向?",(ctx,v,f,d)=>select(v,x=>G.space.project(x,f,d,ctx.charge)));
  op("延伸","目标 边界 边?",(ctx,v,f,e)=>select(v,x=>G.space.trim(x,f,true,ctx.charge,e)));
  op("修剪","目标 边界",(ctx,v,f)=>select(v,x=>G.space.trim(x,f,false,ctx.charge)));
  op("填面","边界 孔? 基边?",(ctx,v,holes,base)=>{
    const f=G.space.fill(v,ctx.charge,base);
    return holes?G.layout.subtract(f,select(holes,h=>G.space.fill(h,ctx.charge)),ctx):f;
  });
  op("放样","",(ctx,...sections)=>G.space.loft(sections,ctx.charge));
  for(const name of ["放样","折线","轮廓"])ops.get(name).variadic=true;
  op("朝向","面组 方向",(_,v,d)=>best(v,f=>dot(direction(f),direction(d)),EPS));
  op("最接近","目标 点",(ctx,v,p)=>best(v,x=>-G.space.distance(x,getPoint(p),ctx.charge)));
  op("最远离","目标 点",(ctx,v,p)=>best(v,x=>G.space.distance(x,getPoint(p),ctx.charge)));
  op("平行于","目标 基准",(_,v,f)=>relation(v,f,true));
  op("垂直于","目标 基准",(_,v,f)=>relation(v,f,false));
  op("极点","目标 方向",(ctx,v,d)=>select(v,x=>G.matter.extreme(x,direction(d),ctx.charge)));
  op("取点","路径 比例",(_,v,t)=>select(v,x=>pathPoint(x,requireNum(t))));
  op("连","甲 乙",(_,a,b)=>{
    if(a.kind==="group"&&b.kind==="group"){
      if(!a.frame?.originKey||a.frame.originKey!==b.frame?.originKey)throw Error("独立的两组请用 连(甲[], 乙[]) 指明对应");
      if(a.items.length!==b.items.length)throw Error("目标数量不同");
      return G.geo.regroup(a,a.items.map((v,i)=>link(v,b.items[i])));
    }
    return select(a,x=>select(b,y=>link(x,y)));
  });
  op("整片","材料 基准?",(_,m,b)=>{
    if(!m.stock)throw Error("整片需要材料");
    if(b&&b.kind!=="anchor")throw Error("基准应为顶面或底面");
    return {...m,whole:true,onBottom:b?.name==="底面"};
  });
  op("均布","目标 数量? 每面? 底高? 留边?",(ctx,target,n,per,y=0,margin=false)=>{
    const count=n??per;
    if(typeof margin!=="boolean")throw Error("留边需要真或假");
    if(n!==undefined&&per!==undefined||!Number.isInteger(count)||count<0)throw Error("请指定非负整数的数量或每面数量");
    if(count>6000)throw Error("均布超过 6000 件预算");
    requireNum(y);
    if(per===undefined)return G.layout.distribute(target,count,margin,ctx);
    // Compatibility syntax lowers to a set of ordinary installation lines.
    const paths=select(target,t=>{
      const f=region(t);
      if(!f)throw Error("每面需要平面区域");
      const low=range(f.pts.map(p=>uv(f,p)),1)[0];
      return G.space.slices(f,add(f.o,f.v,low+y),f.u,ctx.charge);
    });
    const positions=G.layout.distribute(paths,count,margin,ctx);
    positions.plan.install=true;
    return positions;
  });
  // Old constructors are just records with a conventional export name.
  op("装件","物件 基准 洞口?",(_,v,p,hole)=>{
    const fields=new Map([["实体",v],["基准",p],["洞口",hole??group([])]]);
    if(hole)fields.set("占位",hole);
    return G.matter.component(fields);
  });
  op("固定","作品",(_,v)=>({...v,clusters:[...(v.clusters??[]),collect(v)]}));
  op("移动","目标 横 高 深",(_,v,x,y,z)=>move(v,shift(...[x,y,z].map(requireNum))));
  op("上移","目标 距离",(_,v,d)=>move(v,shift(0,requireNum(d),0)));
  const about=(v,m,c)=>{
    const p=c?getPoint(c):O;
    return move(v,multiply(shift(...p),multiply(m,shift(...p.map(x=>-x)))));
  };
  op("旋转","目标 角度 中心? 轴?",(_,v,a,c,k)=>{
    const axis=k===undefined?1:k.kind==="axis"?k.axis:direction(k);
    const center=c??(k?.kind==="line"?point(k.a):undefined);
    return about(v,rotation(requireNum(a),axis),center);
  });
  op("镜像","目标 中心? 轴?",(_,v,c,k)=>{
    const normal=k?direction(k):X;
    const reflect=p=>add(p,normal,-2*dot(p,normal));
    const m=G.geo.basis(reflect(X),reflect(G.geo.Y),reflect(Z),O);
    return about(v,m,c??(k?.o?point(k.o):undefined));
  });
  // Immutable, ordered overlays. Remember the source of a winning field so
  // diagnostics can point into the named set where it was written.
  function attributes(entries,ctx){
    const props=new Map(),origins=new Map();
    for(const {key,value,start} of entries){
      if(key!==undefined){
        props.set(key,value);origins.set(key,start);
      }else{
        if(value.kind!=="attributes")ctx.fail(start,"花括号内需要属性集或 属性名=值");
        ctx.charge(value.props.size);
        for(const [k,v] of value.props){
          props.set(k,v);origins.set(k,value.origins.get(k));
        }
      }
    }
    return {kind:"attributes",props,origins};
  }
  function stockItem(spec,props){
    return create(spec,spec.keys.map(k=>props.get(k)),props.get("颜色"),props.get("材料"));
  }
  const constants=new Map(G.swatches.map((name,index)=>[name,{kind:"color",index}]));
  for(const name of ["底面","顶面"])constants.set(name,{kind:"anchor",name});
  for(const [axis,name] of ["X轴","Y轴","Z轴"].entries())constants.set(name,{kind:"axis",axis});
  constants.set("横向",{kind:"local",local:[1,0]});
  constants.set("纵向",{kind:"local",local:[0,1]});
  constants.set("真",true);constants.set("假",false);

  function binary(ctx,op,a,b,order){
    if(a.kind==="attributes"||b.kind==="attributes"){
      if(op!=="+"||a.kind!==b.kind)throw Error("属性集只能与另一个属性集相加");
      return attributes([{value:a},{value:b}],ctx);
    }
    if(op==="在"||op==="贴")return G.layout.mount(a,b,ctx,op==="贴",order);
    if(op==="沿"||op==="铺")return select(b,t=>op==="沿"?along(a,t,ctx):cover(a,t,ctx));
    if(typeof a==="number"&&typeof b==="number"){
      if(op==="/"&&b===0)throw Error("除数不能为零");
      return requireNum(op==="+"?a+b:op==="-"?a-b:op==="*"?a*b:a/b);
    }
    if(op==="-")return G.layout.subtract(a,b,ctx);
    if(op==="+"){
      const members=[...each(a),...each(b)];
      ctx.charge(members.length);
      const leaves=members.flatMap(flat),kinds=new Set(leaves.map(v=>v.kind));
      ctx.charge(leaves.length);
      if(kinds.size>1||leaves.some(v=>!["item","line","point","path","face","color"].includes(v.kind)))
        throw Error("只能组合物件或同类几何");
      const clusters=[...new Set([...(a.clusters??[]),...(b.clusters??[])])];
      return group([...new Set(members)],{clusters});
    }
    throw Error("运算需要两个数");
  }
  G.relations={ops,constants,field,binary,attributes,stockItem};
})();
