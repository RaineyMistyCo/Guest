(() => {
  "use strict";
  const G=window.GuestLang;
  const colors = {
    蜜木:"#d99857",胡桃:"#875039",奶油:"#fff1cc",赤陶:"#df6849",鼠尾草:"#7ba978",
    海蓝:"#488eae",蜂蜜:"#ffbb44",玫瑰:"#f88e97",松绿:"#287967",石灰:"#a7afb0",
    雪白:"#fff9eb",丁香:"#ac91cc",咖啡:"#593e37",青草:"#aaca61",番茄:"#e64e3b"
  };
  const swatches=Object.keys(colors);
  const materials=new Map(), ops=new Map();
  // Each dimension is measured in metres. Local origin is the bottom centre.
  function matter(name,fields,defaults,dimensions,weight=1) {
    materials.set(name,{fields:fields.split(" "),defaults,dimensions,weight});
  }
  const size=([w,h,d])=>[w,h,d];
  matter("木板","宽 高 深 颜色",[2,.16,.5,0],size);
  matter("玻璃","宽 高 深 颜色",[1,1,.06,5],size);
  matter("砖","宽 高 深 颜色",[.6,.28,.3,3],size);
  matter("土","宽 高 深 颜色",[3,.2,3,13],size);
  matter("柱","直径 高 颜色",[.24,2,0],([d,h])=>[d,h,d]);
  matter("瓦片","长 拱高 宽 颜色",[.56,.1,.36,3],size);
  matter("窗","宽 高 颜色",[.92,1.05,2],([w,h])=>[w,h,.2],4);
  matter("门","宽 高 颜色",[1.02,1.86,8],([w,h])=>[w,h,.2],4);
  matter("绳","跨度 下垂 粗细 颜色",[3,.5,.06,1],([w,h,d])=>[w+d,h+d,d],4);
  matter("布","宽 高 褶深 颜色",[2,1.6,.12,7],([w,h,d])=>[w,h,d*2],4);
  for (const [name,hue,w,h,d,weight] of [
    ["花",7,.36,.52,.36,3],["树",4,1.84,3,1.84,5],["松树",8,1.65,3.4,1.65,3],
    ["石头",9,1,.7,.84,1],["苹果",14,.28,.34,.28,2],["球",6,.42,.42,.42,1],
    ["灌木",4,1.05,.67,.86,3],["灯",6,.32,.54,.32,3]
  ]) matter(name,"大小 颜色",[1,hue],([s])=>[s*w,s*h,s*d],weight);
  function op(name,fields,required) {
    fields=fields.split(" ");
    ops.set(name,{fields,min:required??fields.length,max:fields.at(-1)==="…" ? 512 : fields.length});
  }
  op("组合","物 …",0); op("固定","物 …",1); op("锚定","物");
  op("摆放","物 左右 高度 前后 转角",4); op("移动","物 左右 高度 前后");
  op("旋转","物 左右转 抬头 侧倾",2); op("缩放","物 宽度倍率 高度倍率 深度倍率",2); op("镜像","物");
  for(const dir of ["上","下","左","右","前","后","种植"]) op(dir,"基准 物 间距",2);
  op("裁切","板 宽 高 深"); op("开孔","板 宽 高 横偏移 底高",3);
  op("弯曲","板 拱高"); op("染色","物 颜色");
  op("围框","宽 高 起拱 梁厚 颜色",2);
  op("多边框","边数 半径 梁厚 颜色",2);
  op("填充","框架 板 铺设角度 区域 门窗",2);
  const anchors={
    居中:[0,0,0],左端:[-1,0,0],右端:[1,0,0],顶面:[0,1,0],底面:[0,-1,0],前面:[0,0,1],后面:[0,0,-1],
    左上角:[-1,1,0],右上角:[1,1,0],左下角:[-1,-1,0],右下角:[1,-1,0],
    左前上角:[-1,1,1],右前上角:[1,1,1],左后上角:[-1,1,-1],右后上角:[1,1,-1],
    左前下角:[-1,-1,1],右前下角:[1,-1,1],左后下角:[-1,-1,-1],右后下角:[1,-1,-1],
    前上沿:[0,1,1],后上沿:[0,1,-1],前下沿:[0,-1,1],后下沿:[0,-1,-1]
  };
  for(const k of Object.keys(anchors))ops.set(k,{fields:[],min:0,max:0});
  op("粘合","基准 物 基准面 对齐方式 接触面",2);
  op("对齐","基准 物 对齐方式",3);
  op("取点","基准 位置",2);
  op("连板","起点 终点 板",2);
  op("跨接","起件 终件 板 起始位置 终止位置",2);
  op("自动排列","基准 物 数量 离地高度 朝向",3);
  op("平铺","基准 材料",2);
  op("合脊","支架 升高 出檐 板",2);
  op("围合","地板 前墙 右墙 后墙 左墙");
  op("一排","物 数量 间距",2); op("环绕","物 数量 半径 朝外",3);
  op("阵列","物 列数 行数 列距 行距",3); op("散布","物 数量 宽 深");
  op("上四角","基准 物 内缩",2); op("下四角","基准 物 内缩",2);
  op("沿线","物 数量 横距 高差 纵距"); op("随机","下限 上限");
  op("选择","选项 …",1); op("序号","",0); ops.get("序号").max=0;
  for(const name of ["正弦","余弦","绝对值","平方根","反正切","向上取整"]) op(name,"数");
  for(const name of ["最小","最大"]) op(name,"数 …",1);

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
  const reserved=name=>materials.has(name)||ops.has(name)||Object.hasOwn(colors,name);
  function compile(source,seed=1,imports=new Map(),entry="main") {
    const {defs,fail}=G.parse(source);
    const checked=new Set(),stack=new Set();
    function check(def) {
      if(stack.has(def)) fail(def.start,"循环调用 "+def.name);
      if(checked.has(def)) return;
      if(stack.size>=40) fail(def.start,"函数调用过深");
      if(reserved(def.name)) fail(def.start,"请换个名字，已内置 "+def.name);
      stack.add(def);
      G.walk(def.body,n=>{
        if(n.kind!=="call")return;
        const name=n.name;
        let min=0,max=0;
        if(!def.params.includes(name)) {
          if(defs.has(name)) {
            const next=defs.get(name);
            min=max=next.params.length;
            check(next);
          } else if(materials.has(name)) max=materials.get(name).fields.length;
          else if(ops.has(name)) ({min,max}=ops.get(name));
          else if(!Object.hasOwn(colors,name)&&!imports.has(name)) fail(n.start,"找不到 “"+name+"”");
        }
        if(n.args.length<min||n.args.length>max)
          fail(n.start,name+" 需要 "+(min===max?min:min+" 至 "+max)+" 个参数");
      });
      stack.delete(def);
      checked.add(def);
    }
    for(const def of defs.values()) check(def);

    let state=seed>>>0, cost=0,work=0,group=0,fillWork=0;
    function random() {
      state=(Math.imul(1664525,state)+1013904223)>>>0;
      return state/4294967296;
    }
    function copyJoints(parts) {
      const ids=new Map();
      return parts.map(p=>{
        if(!p.joint)return p;
        if(!ids.has(p.joint))ids.set(p.joint,++group);
        return {...p,joint:ids.get(p.joint)};
      });
    }
    function evaluate(node,env,index=0,depth=0) {
      const error=msg=>fail(node.start,msg);
      if(++work>50000||depth>128)error("展开步骤过多，请减少嵌套或重复");
      const {kind,name,args}=node;
      const run=(child,i=index)=>visit(child,env,i,depth+1);
      const number=(x,at=node)=> {
        if(!Number.isFinite(x)||Math.abs(x)>1e6)fail(at.start,"需要 ±1,000,000 以内的数");
        return x;
      };
      const num=(i,fallback)=>args[i]?number(run(args[i]),args[i]):fallback;
      const count=i=>{
        const v=num(i);
        if(!Number.isInteger(v)||v<1||v>256)fail(args[i].start,"数量需要是 1 到 256 的整数");
        return v;
      };
      const object=(v,at=node)=>{
        if(!Array.isArray(v))fail(at.start,"这里需要物质或作品");
        return v;
      };
      const obj=i=>object(run(args[i]),args[i]);
      if(kind==="number")return number(node.value);
      if(kind==="group")return run(args[0]);
      if(kind==="op"){
        const x=num(0),y=num(1);
        if(y===undefined)return name==="-"?-x:x;
        if(name==="/"&&y===0)error("不能除以零");
        return number(name==="+"?x+y:name==="-"?x-y:name==="*"?x*y:x/y);
      }
      if(env.has(name)){
        const value=env.get(name);
        return Array.isArray(value)?copyJoints(value):value;
      }
      if(imports.has(name))return copyJoints(imports.get(name));
      if(Object.hasOwn(anchors,name))return {anchorName:name};
      if(Object.hasOwn(colors,name))return swatches.indexOf(name);
      if(defs.has(name)){
        const d=defs.get(name);
        const local=new Map(d.params.map((key,i)=>[key,run(args[i])]));
        const result=visit(d.body,local,index,depth+1);
        return Array.isArray(result)?result.map(p=>({...p,source:node.start})):result;
      }
      if(materials.has(name)){
        const type=materials.get(name);
        const values=type.defaults.map((v,i)=>num(i,v));
        const hue=values.at(-1);
        if(!swatches[hue])error("请使用调色板中的颜色");
        if(values.slice(0,-1).some(n=>n<.01||n>100))error(name+" 的尺寸应在 0.01 到 100 之间");
        return [{name,values,hue,dims:type.dimensions(values),m:shift(),weight:type.weight,source:node.start}];
      }
      if(name==="序号")return index;
      if(name==="随机"){const a=num(0);return a+(num(1)-a)*random();}
      if(name==="选择")return run(args[Math.floor(random()*args.length)]);
      if(name==="正弦")return Math.sin(num(0)*deg);
      if(name==="余弦")return Math.cos(num(0)*deg);
      if(name==="绝对值")return Math.abs(num(0));
      if(name==="反正切")return Math.atan(num(0))/deg;
      if(name==="向上取整")return Math.ceil(num(0));
      if(name==="平方根"){
        const x=num(0);
        if(x<0)error("平方根需要非负数");
        return Math.sqrt(x);
      }
      if(name==="最小"||name==="最大")return (name==="最小"?Math.min:Math.max)(...args.map((_,i)=>num(i)));
      if(name==="围框"||name==="多边框"){
        const regular=name==="多边框",i=regular?2:3;
        const frame=G.frame(regular,num(0),num(1),regular?0:num(2,0),num(i,.16),num(i+1,1),error);
        const joint=++group;
        return frame.map(p=>({...p,source:node.start,joint}));
      }
      if(name==="组合"||name==="固定"){
        const result=args.flatMap((_,i)=>obj(i));
        if(name==="组合")return result;
        const id=++group;
        return result.map(p=>({...p,joint:id}));
      }
      if(["一排","阵列","沿线","散布","环绕"].includes(name)){
        const n=count(1),rows=name==="阵列"?count(2):1;
        const a=name==="阵列"?num(3,1):num(2,1),b=name==="阵列"?num(4,a):num(3,0);
        const c=name==="沿线"?num(4):0;
        const result=[];
        for(let j=0;j<n*rows;j++){
          const copy=copyJoints(object(run(args[0],j)));
          if(result.length+copy.length>1800)error("排列的物件太多，请减少数量");
          let m;
          if(name==="环绕"){
            const angle=360*j/n;
            m=shift(a*Math.sin(angle*deg),0,a*Math.cos(angle*deg));
            if(b)m=multiply(m,rotation(angle));
          } else if(name==="散布")m=shift((random()-.5)*a,0,(random()-.5)*b);
          else if(name==="沿线")m=shift(j*a,j*b,j*c);
          else m=shift((j%n-(n-1)/2)*a,0,(Math.floor(j/n)-(rows-1)/2)*b);
          result.push(...transform(copy,m));
        }
        return result;
      }
      const charge=steps=>{
        if((fillWork+=steps)>400000)error("填充计算太多，请减少框架或分格");
      };
      if(G.spatial?.has(name)){
        const params=args.map(a=>run(a));
        const values=G.relate(name,params,error,charge);
        if(!Array.isArray(values))return values;
        const joint=++group;
        return values.map(p=>({...p,joint,source:node.start}));
      }
      const parts=obj(0);
      if(name==="填充"){
        const stock=obj(1),angle=num(2,0),region=num(3,0),fixtures=args[4]?obj(4):[];
        const filled=G.fillStructure(parts,stock,angle,region,fixtures,error,charge);
        const joint=++group;
        return filled.map(p=>({...p,joint,source:node.start}));
      }
      if(name==="锚定")return parts.map(p=>({...p,anchor:true}));
      if(name==="染色"){
        const hue=num(1);
        if(!swatches[hue])error("颜色无效");
        return parts.map(p=>({...p,hue}));
      }
      if(name==="摆放"||name==="移动")return transform(parts,multiply(shift(num(1),num(2),num(3)),rotation(num(4,0))));
      if(name==="旋转")return transform(parts,multiply(rotation(num(1)),multiply(rotation(num(2,0),0),rotation(num(3,0),2))));
      if(name==="镜像")return transform(parts,scale(-1,1,1));
      if(name==="缩放"){
        const x=num(1),y=num(2,x),z=num(3,x);
        if(Math.min(x,y,z)<=0)error("缩放倍数必须大于零");
        return transform(parts,scale(x,y,z));
      }
      if(["开孔","裁切","弯曲"].includes(name)){
        const p=parts[0];
        if(parts.length!==1||!["木板","玻璃","砖"].includes(p.name)||p.bend||p.profile)error(name+" 需要单块平直板材或砖");
        const [w,h,d]=p.dims;
        if(name==="弯曲"){
          const bend=num(1);
          if(bend<0||bend>50)error("拱高应在 0 到 50 之间");
          return [{...p,bend,dims:[w,h+bend,d],weight:4}];
        }
        const a=num(1),b=num(2);
        if(a<=0||b<=0||a>w||b>h)error("切割尺寸超出原板");
        if(name==="裁切"){
          const depth=num(3);
          if(depth<=0||depth>d)error("裁切深度超出原板");
          return [{...p,dims:[a,b,depth]}];
        }
        const x=num(3,0),y=num(4,(h-b)/2);
        const l=(w-a)/2+x,r=(w-a)/2-x;
        if(Math.min(l,r,y,h-y-b)<-1e-8)error("孔超出板边");
        const id=++group;
        return [[l,h,(l-w)/2,0],[r,h,(w-r)/2,0],[a,y,x,0],[a,h-y-b,x,y+b]]
          .filter(([u,v])=>Math.min(u,v)>1e-8)
          .map(([u,v,x,y])=>({...p,dims:[u,v,d],joint:id,m:multiply(p.m,shift(x,y,0))}));
      }
      const other=obj(1),a=bounds(parts),b=bounds(other),gap=num(2,0);
      if(name==="上四角"||name==="下四角"){
        const y=name==="上四角"?a.max[1]-b.min[1]:a.min[1]-b.max[1];
        const result=parts.slice();
        for(const i of [0,1])for(const j of [0,1]){
          const x=i?a.max[0]-b.max[0]-gap:a.min[0]-b.min[0]+gap;
          const z=j?a.max[2]-b.max[2]-gap:a.min[2]-b.min[2]+gap;
          result.push(...transform(copyJoints(other),shift(x,y,z)));
        }
        return result;
      }
      const axis="左右".includes(name)?0:"前后".includes(name)?2:1;
      const positive=["上","右","前","种植"].includes(name);
      const delta=a.center.map((v,i)=>v-b.center[i]);
      delta[axis]=positive?a.max[axis]-b.min[axis]+gap:a.min[axis]-b.max[axis]-gap;
      const planted=transform(other,shift(...delta));
      return parts.concat(name==="种植"?planted.map(p=>({...p,planted:true})):planted);
    }
    function visit(node,env,index,depth) {
      const value=evaluate(node,env,index,depth);
      if(Array.isArray(value)) {
        cost+=value.length;
        if(cost>65000||value.length>1800)fail(node.start,"展开的物件太多，请减少数量");
      }
      return value;
    }
    const target=defs.get(entry);
    if(!target||target.params.length)fail(0,"请选择无需传参的部件");
    const body=target.body;
    const roots=body.kind==="call"&&body.name==="组合"?body.args:[body];
    const parts=[];
    for(const root of roots){
      const result=visit(root,new Map());
      if(!Array.isArray(result))fail(root.start,"main 需要生成物件");
      if(parts.length+result.length>1800)fail(root.start,"最多生成 1800 件物质");
      parts.push(...result.map(p=>({...p,root:root.start})));
    }
    const weight=parts.reduce((s,p)=>s+p.weight,0);
    if(weight>2200)fail(body.start,"模型太复杂，请减少数量");
    const box=bounds(parts);
    if([...box.min,...box.max].some(x=>!Number.isFinite(x)||Math.abs(x)>500))
      fail(body.start,"超出工作区，请检查缩放与位移");
    return {source,seed,defs,body,roots,parts,box,weight};
  }
  Object.assign(G,{compile,colors,swatches,materials,ops,bounds,transform,shift,rotation,multiply,scale,reserved,anchors});
})();
