/* The public vocabulary is independent of gallery names and the editor. */
(() => {
  "use strict";
  const G=GuestLang;
  const {X,Y,Z,O,add,sub,dot,len,mid,mean,point,line,group,flat,each,edges,rect,regular,
    face,inset,edgeRole,pathPoint,link,range,uv,xyz,simple,apply}=G.geo;
  const {collect,item,positive,requireNum,create,move,cover,along,footprint}=G.matter;
  const {shift,rotation,multiply,scale}=G;
  const ops=new Map();
  function op(name,signature,run){
    const keys=signature?signature.split(" "):[];
    const required=keys.filter(k=>!k.endsWith("?")).length;
    ops.set(name,{keys:keys.map(k=>k.replace("?","")),required,run});
  }
  function select(v,fn){
    return v.kind==="group"?group(v.items.map(x=>select(x,fn)),{closed:v.closed,frame:v.frame}):fn(v);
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
  function frameOf(v){
    if(v.kind==="face")return v;
    throw Error("需要一个平面区域");
  }
  function field(v,k,ctx){
    if(v?.kind==="group"){
      if(k==="数量")return v.items.length;
      if(["前","后","左","右"].includes(k)){
        const matches=v.items.filter(f=>f.role===k);
        if(matches.length!==1)throw Error("找不到唯一的"+k+"面");
        return matches[0];
      }
      return group(v.items.map(x=>ctx.read(x,k)),{closed:v.closed,frame:v.frame});
    }
    if(v.kind==="item"){
      if(Object.hasOwn(v.fields??{},k))return v.fields[k];
      const p=v.parts[0], box=()=>G.bounds(v.parts);
      if(k==="顶面"||k==="底面"){
        const top=k==="顶面";
        return (top?v.top:v.bottom)??footprint(v,top);
      }
      if(v.path){
        if(k==="路径")return v.path;
        if(["起点","终点","中点","长度"].includes(k))return ctx.read(v.path,k);
      }
      if(k==="洞口")return v.hole?{...v.hole,support:v.host}:group([]);
      if(k==="顶端"||k==="底端"){
        if(v.stock)return point(apply(p.m,[0,k==="顶端"?p.dims[1]:0,0]));
        const b=box();return point([b.center[0],(k==="顶端"?b.max:b.min)[1],b.center[2]]);
      }
      if(k==="中心")return point(box().center);
      if(k==="位置"&&v.at)return point(v.at,v.host);
      if(k==="承载面"&&v.host)return v.host;
      if(["左端","右端"].includes(k)&&v.stock)return point(apply(p.m,[p.dims[0]*(k==="左端"?-.5:.5),p.dims[1]/2,0]));
      if(["宽","高","深"].includes(k))return box().size["宽高深".indexOf(k)];
    }
    if(v.kind==="point"){
      if(["x","y","z"].includes(k))return v.p["xyz".indexOf(k)];
      if(k==="承载面"&&v.host?.kind==="face")return v.host;
    }
    if(v.kind==="line"||v.kind==="path"||v.kind==="face"){
      if(k==="长度")return v.circle?2*Math.PI*v.circle:edges(v).reduce((a,b)=>a+b.length,0);
      if(k==="中点")return pathPoint(v,.5);
      if(k==="起点"||k==="终点")return pathPoint(v,k==="起点"?0:1);
      if(k==="顶点"&&v.pts)return group(v.circle?[]:v.pts.map(p=>point(p,v)),{closed:v.kind==="face",frame:v});
      if(k==="边")return group(v.circle?[v]:edges(v),{closed:v.kind==="face",frame:v.kind==="line"?null:v});
    }
    if(v.kind==="face"){
      if(k==="内部")return v.outline?{...v,outline:false}:v;
      if(k==="轮廓"||k==="圆周"&&v.circle)return v.outline?v:{...v,outline:true};
      if(k==="孔")return group(v.holes.map(ps=>face(ps,v.u,v.v,v.n)));
      if(k==="中心"||k==="圆心"&&v.circle)return point(mean(v.pts),v);
      if(k==="半径"&&v.circle)return v.circle;
      if(["左边","右边","底边","顶边","前边","后边"].includes(k))return edgeRole(v,k);
      const ps=v.pts.map(p=>uv(v,p)),[a,b]=range(ps,0),[c,d]=range(ps,1);
      if(["横中线","纵中线"].includes(k)&&(v.pts.length!==4||v.circle))throw Error("此轮廓没有矩形中线");
      if(k==="横中线")return line(xyz(v,a,(c+d)/2),xyz(v,b,(c+d)/2),v);
      if(k==="纵中线")return line(xyz(v,(a+b)/2,c),xyz(v,(a+b)/2,d),v);
      if(k==="宽")return b-a;
      if(k==="高"||k==="深")return d-c;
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
    return simple(face(ps,f?.u,f?.v,f?.n,{outline:true}));
  });
  op("矩形","宽 高 起点?",(_,w,h,a)=>({...rect(positive(w),positive(h),a?add(getPoint(a),[w/2,0,h/2]):O),outline:true}));
  op("正多边形","边数 半径 中心?",(_,n,r,c)=>({...regular(requireNum(n),positive(r),c?getPoint(c):O),outline:true}));
  op("圆","中心 半径",(_,c,r)=>({...regular(64,positive(r),getPoint(c),true),outline:true}));
  op("内退","面 距离",(_,v,d)=>select(v,x=>inset(x,requireNum(d))));
  op("取点","路径 比例",(_,v,t)=>select(v,x=>pathPoint(x,requireNum(t))));
  op("逐对","甲 乙",(_,a,b)=>{
    if(a.kind!=="group"||b.kind!=="group"||a.items.length!==b.items.length)throw Error("逐对需要两组等长的对象");
    return {kind:"pairs",a,b};
  });
  op("连","甲 乙?",(_,a,b)=>{
    const explicit=a.kind==="pairs";
    if(explicit)({a,b}=a);
    if(!b)throw Error("连 需要两个目标");
    if(a.kind==="group"&&b.kind==="group"){
      if(!explicit&&(!a.frame||a.frame.originKey!==b.frame?.originKey||!a.frame.originKey))throw Error("独立的两组请用 逐对 指明对应");
      if(a.items.length!==b.items.length)throw Error("目标数量不同");
      return group(a.items.map((v,i)=>link(v,b.items[i])));
    }
    return select(a,x=>select(b,y=>link(x,y)));
  });
  op("围面","下界 立柱组 上界",(ctx,b,p,t)=>G.layout.walls(b,p,t,ctx));
  op("整片","材料 基准?",(_,m,b)=>{
    if(!m.stock)throw Error("整片需要材料");
    if(b&&b.kind!=="anchor")throw Error("基准应为顶面或底面");
    return {...m,whole:true,onBottom:b?.name==="底面"};
  });
  op("均布","目标 数量? 每面? 底高? 留边?",(_,target,n,per,y=0,margin=false)=>{
    const count=n??per;
    if(typeof margin!=="boolean")throw Error("留边需要真或假");
    if(n!==undefined&&per!==undefined||!Number.isInteger(count)||count<0)throw Error("请指定非负整数的数量或每面数量");
    if(count>6000)throw Error("均布超过 6000 件预算");
    return {kind:"layout",target,count,byFace:per!==undefined,bottom:requireNum(y),margin};
  });
  op("装件","物件 基准 洞口?",(_,v,p,hole)=>item(collect(v),{
    anchor:getPoint(p),hole:hole&&frameOf(hole),clusters:[...G.matter.connections(v)]
  }));
  op("固定","作品",(_,v)=>({...v,clusters:[...(v.clusters??[]),collect(v)]}));
  op("移动","目标 横 高 深",(_,v,x,y,z)=>move(v,shift(...[x,y,z].map(requireNum))));
  op("上移","目标 距离",(_,v,d)=>move(v,shift(0,requireNum(d),0)));
  const about=(v,m,c)=>{
    const p=c?getPoint(c):O;
    return move(v,multiply(shift(...p),multiply(m,shift(...p.map(x=>-x)))));
  };
  const axis=(k,defaultAxis)=>{
    if(k===undefined)return defaultAxis;
    if(k.kind!=="axis")throw Error("请明确指定 X轴、Y轴 或 Z轴");
    return k.axis;
  };
  op("旋转","目标 角度 中心? 轴?",(_,v,a,c,k)=>about(v,rotation(requireNum(a),axis(k,1)),c));
  op("镜像","目标 中心? 轴?",(_,v,c,k)=>about(v,scale(...[0,1,2].map(i=>i===axis(k,0)?-1:1)),c));
  for(const [name,s] of G.materials){
    op(name,[...s.keys,"颜色","材料"].map(k=>k+"?").join(" "),(_, ...args)=>create(s,args,args[s.keys.length],args[s.keys.length+1]));
  }
  const constants=new Map(G.swatches.map((name,index)=>[name,{kind:"color",index}]));
  for(const name of ["底面","顶面"])constants.set(name,{kind:"anchor",name});
  for(const [axis,name] of ["X轴","Y轴","Z轴"].entries())constants.set(name,{kind:"axis",axis});
  constants.set("真",true);constants.set("假",false);

  function binary(ctx,op,a,b,order){
    if(op==="在"||op==="贴")return G.layout.mount(a,b,ctx,op==="贴",order);
    if(op==="沿"||op==="铺")return select(b,t=>op==="沿"?along(a,t,ctx):cover(a,t,ctx));
    if(typeof a==="number"&&typeof b==="number"){
      if(op==="/"&&b===0)throw Error("除数不能为零");
      return requireNum(op==="+"?a+b:op==="-"?a-b:op==="*"?a*b:a/b);
    }
    if(op==="-")return G.layout.subtract(a,b);
    if(op==="+"){
      const members=[...each(a),...each(b)];
      ctx.charge(members.length);
      const kinds=new Set(members.map(v=>v.kind));
      if(kinds.size>1||members.some(v=>!["item","line","point","path","face","group"].includes(v.kind)))
        throw Error("只能组合物件或同类几何");
      const clusters=[...new Set([...(a.clusters??[]),...(b.clusters??[])])];
      return group([...new Set(members)],{clusters});
    }
    throw Error("运算需要两个数");
  }
  G.relations={ops,constants,field,binary};
})();
