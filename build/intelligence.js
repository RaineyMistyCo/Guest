/* Guest language service. Offsets are UTF-16; no editor, browser or renderer dependency. */
(() => {
  "use strict";
  const G=GuestLang;
  const {constants}=G.relations;
  const words=["在","沿","铺","贴"];
  const names={item:"实体",point:"点",line:"线段",path:"轮廓",open:"折线",face:"区域",group:"组",record:"记录",
    attributes:"属性集",box:"包围盒",color:"颜色",number:"数值",boolean:"布尔",plane:"平面",local:"局部方向",
    direction:"方向",axis:"坐标轴",anchor:"基准面",unknown:"待推断"};
  const resultTypes={
    点:"point",线段:"line",折线:"open",轮廓:"path",矩形:"path",正多边形:"path",圆:"path",方向:"direction",平面:"plane",
    内退:"face",取线:"line",偏移:"line",投影:"same",延伸:"line",修剪:"line",填面:"face",放样:"face[]",朝向:"face",
    极点:"point",取点:"point",连:"line",整片:"item",均布:"point[]",装件:"item",固定:"same",移动:"same",上移:"same",
    旋转:"same",镜像:"same",最接近:"same",最远离:"same",平行于:"same",垂直于:"same",求交:"unknown",截面:"unknown"
  };
  const descriptions={
    点:"两个坐标落在 XZ 平面，三个坐标按 X、Y、Z 排列",线段:"连接两个点",折线:"按顺序连接顶点",轮廓:"将一组顶点首尾闭合",
    矩形:"创建矩形轮廓，可用 .内部 取得区域",正多边形:"以外接圆半径生成轮廓",圆:"用圆心和半径创建圆周",内退:"将区域边界向内偏移，保留孔",
    方向:"指定平面内或空间方向",平面:"用原点和法向定义平面",取线:"按比例截取区域内的线段",偏移:"沿指定方向或向区域内部偏移",
    求交:"计算两个几何对象的交集",截面:"用平面截取实体或区域",投影:"将目标投到基准上",延伸:"把线段延长到边界",
    修剪:"保留边界内的部分",填面:"从闭合边界构造区域",放样:"依次连接截面",朝向:"按法向选择面",
    最接近:"按距离选最近的对象",最远离:"按距离选最远的对象",平行于:"选取平行的几何",垂直于:"选取垂直的几何",
    极点:"沿方向取几何极值点",取点:"按路径长度的比例取点",连:"连接点或边界",整片:"在一个区域上使用整片用料",
    均布:"沿路径分配位置，数量和每面二选一",装件:"指定基准和开孔",固定:"记录接触零件的连接意图",
    移动:"沿 X、Y、Z 方向平移",上移:"沿 Y 方向平移",旋转:"按角度旋转，默认绕 Y 轴",镜像:"沿指定法向镜像",
    在:"将物件放到点或点组上",沿:"顺着线段或路径布置用料",铺:"按区域边界自动裁切用料",贴:"按声明顺序安装，避开已占位置"
  };
  const fieldTypes={
    中心:"point",位置:"point",顶端:"point",底端:"point",左端:"point",右端:"point",宽:"number",高:"number",深:"number",
    顶面:"face",底面:"face",局部包围盒:"box",世界包围盒:"box",轴线:"line",承载面:"face",路径:"line",
    起点:"point",终点:"point",中点:"point",长度:"number",顶点:"point[]",边:"line[]",内部:"face",轮廓:"path",
    孔:"face[]",法向:"direction",圆心:"point",半径:"number",圆周:"path",横中线:"line",纵中线:"line",
    前边:"line",后边:"line",左边:"line",右边:"line",底边:"line",顶边:"line",x:"number",y:"number",z:"number"
  };
  const physical="顶面 底面 中心 宽 高 深 顶端 底端 左端 右端";
  const linear="起点 终点 中点 长度 边";
  const region=linear+" 顶点 内部 轮廓 孔 法向 中心 宽 高 深 前边 后边 左边 右边 底边 顶边 横中线 纵中线";
  const members={item:physical+" 局部包围盒 世界包围盒 轴线",box:physical,point:"x y z",axis:"x y z",direction:"x y z",
    line:linear+" 轴线",open:linear+" 顶点",path:region,face:region};
  const units={宽:"m",厚:"m",深:"m",高:"m",长:"m",距离:"m",直径:"m",半径:"m",拱高:"m",底高:"m",角度:"°",数量:"件",每面:"件",边数:"边"};
  const lookup=(table,key)=>Object.hasOwn(table,key)?table[key]:undefined;
  const unit=key=>lookup(units,key)??(/角(度)?$/.test(key)?"°":/[长宽厚高深径距]$/.test(key)?"m":/[数]$/.test(key)?"件":"");
  const types={中心:"点",原点:"点",起点:"点",终点:"点",点:"点",颜色:"颜色",材料:"物质",面:"区域",面组:"区域组",区域:"区域",轴:"方向 / 线段",
    基线:"线段",平面:"平面",路径:"线段 / 轮廓",留边:"布尔",方向:"方向",法向:"方向",基边:"线段",作品:"实体 / 组",物件:"实体",边界:"几何",目标:"几何 / 实体",基准:"基准",洞口:"区域"};
  const short=n=>String(Math.round(n*10000)/10000);
  const shape=type=>type?.endsWith("[]")?{kind:"group",of:shape(type.slice(0,-2))}:{kind:type||"unknown"};
  const group=of=>({kind:"group",of});
  const label=t=>t?.kind==="group"?(t.of?.kind==="item"?"物件":!t.of||t.of.kind==="unknown"?"":label(t.of))+"组":names[t?.kind]||"待推断";
  const scalar=t=>t?.kind==="group"?scalar(t.of):t;
  const sample=v=>v?.kind==="group"?sample(v.items[0]):v;
  function actual(v,base=shape()){
    if(v===undefined)return base;
    if(v?.kind==="group")return {...group(actual(v.items[0],base.of??base)),value:v};
    const kind=v.kind==="path"&&!v.region&&!v.closed?"open":v.kind??typeof v;
    return {...base,kind,value:v};
  }
  function parameter(key,required,initial,owner){
    let u=unit(key);
    if(["移动","点"].includes(owner)&&["横","纵","深"].includes(key))u="m";
    if(owner==="方向")u="";
    const type=owner==="整片"&&key==="基准"?"基准面":owner==="装件"&&key==="基准"?"点":lookup(types,key)||
      (u||["比例","大小","横","纵"].includes(key)||/^[-+.\d]/.test(initial)?"数值":lookup(G.colors,initial)?"颜色":"值");
    const note={比例:"从起点到终点，0 至 1",留边:"两端保留间距",宽:"局部宽度",高:"局部高度",厚:"材料厚度",深:"局部进深",颜色:"选取色板中的名称",角度:"旋转角度",数量:"非负整数",边数:"至少三条边",材料:"决定用料与铺设方式"}[key];
    return {key,required,initial,type,unit:u,note:typeof note==="string"?note:key};
  }
  function builtin(name){
    const stock=G.materials.get(name),op=G.ops.get(name),lib=G.library.get(name);
    if(stock)return {name,proto:true,returns:"实体",description:"配置物品属性，省略时沿用默认值",params:[
      ...stock.keys.map((k,i)=>parameter(k,false,String(stock.defaults[i]),name)),
      parameter("颜色",false,G.swatches[stock.hue],name),parameter("材料",false,undefined,name)]};
    if(lib)return {name,returns:"区域组",description:"由底部边界、立柱和顶部边界构造围合面",params:lib.params.map(p=>parameter(p.name,!p.fallback,undefined,name))};
    if(!op)return;
    const kind=resultTypes[name];
    const defaults={旋转:{轴:"Y轴"},镜像:{轴:"X轴"},均布:{底高:"0",留边:"假"},整片:{基准:"顶面"}};
    const params=op.variadic?[{key:name==="放样"?"截面…":"顶点…",required:true,type:name==="放样"?"几何":"点 / 点组",note:"依次传入"}]:
      op.keys.map((k,i)=>parameter(k,i<op.required,defaults[name]?.[k],name));
    return {name,params,variadic:op.variadic,description:descriptions[name],returns:kind==="same"?"原类型":kind==="unknown"?"几何":label(shape(kind))};
  }

  // Tolerant scanner preserves incomplete calls, comments, IME and unmatched braces.
  const opening={"(":")","{":"}","[":"]"};
  const normalize=Object.fromEntries(Array.from("（），｛｝［］【】。．＝＋－×÷；",(c,i)=>[c,"(),{}[][]..=+-*/;"[i]]));
  function scan(text){
    const tokens=[],stack=[],broken=[],pairs=[];
    const pattern=/\/\/[^\n]*|#[^\n]*|\d+(?:\.\d+)?|\.\d+|[\p{L}_][\p{L}\p{N}_]*|[^\s]/gu;
    for(const m of text.matchAll(pattern)){
      const raw=m[0],v=Object.hasOwn(normalize,raw)?normalize[raw]:raw;
      const token={v,from:m.index,to:m.index+raw.length,i:tokens.length,depth:stack.length,outer:stack.at(-1),
        kind:/^[#/]/.test(v)&&v!=="/"?"comment":/^[\p{L}_]/u.test(v)?"id":/^(?:\d|\.\d)/.test(v)?"number":"punct"};
      tokens.push(token);
      if(Object.hasOwn(opening,v)){
        stack.push(token);token.close=opening[v];token.commas=[];
      }else if(")}]".includes(v)){
        const left=stack.at(-1);
        if(left?.close===v){
          stack.pop();left.match=token;token.match=left;token.depth=stack.length;token.outer=stack.at(-1);pairs.push(left);
        }else broken.push(token);
      }else if(v===","&&stack.length)stack.at(-1).commas.push(token);
    }
    const at=pos=>{
      let a=0,b=tokens.length;
      while(a<b){const i=a+b>>1;if(tokens[i].from<=pos)a=i+1;else b=i;}
      return tokens[a-1];
    };
    return {tokens,at,pairs,broken,stack};
  }
  function recover(source){
    // A trailing member separator is common halfway through a local binding.
    // Blank it without shifting the source spans of the enclosing prototype.
    const partial=source.replace(/[.。．](?=[ \t]*(?:\n|$|[,，)）}｝]))/g," ");
    if(partial!==source)try{return G.parse(partial).defs;}catch{/* recover per declaration */}
    const defs=new Map();
    // Keep independent declarations including those below the line being edited.
    const starts=Array.from(source.matchAll(/^[\p{L}_][\p{L}\p{N}_]*[ \t]*(?=[=＝({（｛])/gmu),m=>m.index);
    for(let i=0;i<Math.min(450,starts.length);i++){
      const from=starts[i],part=source.slice(from,starts[i+1]);
      try{
        const program=G.parse(" ".repeat(from)+part);
        for(const [k,v] of program.defs)if(!defs.has(k))defs.set(k,v);
      }catch{/* incomplete statement */}
    }
    return defs;
  }
  function similarity(a,b){
    if(a===b)return 100;
    if(b.startsWith(a))return 90;
    if(b.includes(a))return 70;
    let i=0;for(const c of b)if(c===a[i])i++;
    return i===a.length?50:0;
  }
  function partsOf(v){
    if(!v||!["item","group"].includes(v.kind))return [];
    try{return G.matter.collect(v);}catch{return [];}
  }
  const snippets={
    函数:"#{1:函数名}(#{2:参数}) = {\n    返回 {\n        实体 = #{3:对象}\n        基准 = 点(0, 0)\n    }\n}#{0}",
    原型:"#{1:构件名}{宽=#{2:2}, 厚=#{3:0.1}} = {\n    返回(木板{宽=宽, 厚=厚})\n}#{0}",
    属性集:"#{1:规格} = {#{2:厚}=#{3:0.1}}#{0}",
    入口:"main = #{1:成品}#{0}"
  };
  const lexeme=k=>/^[\p{L}_][\p{L}\p{N}_]*$/u.test(k);
  function analyze(source,{model,error,trace=new Map(),phonetic}={}){
    const {tokens,at,pairs,stack,broken}=scan(source);
    let defs=model?.defs;
    if(!defs)try{defs=G.parse(source).defs;}catch(e){error??=e;defs=recover(source);}
    const symbols=[],globals=new Map(),ast=[],hints=[],diagnostics=[],exports=new Map();
    const symbol=(decl,parent,role)=>{
      const s={name:decl.name,from:decl.start,to:decl.start+decl.name.length,decl,parent,role,children:new Map(),refs:[],deps:new Set()};
      symbols.push(s);(parent?.children??globals).set(s.name,s);
      const token=at(s.from);token.symbol=s;token.definition=true;
      return s;
    };
    for(const d of defs.values()){
      const owner=symbol(d,null,d.proto?"原型":d.fn?"函数":"变量");
      for(const p of d.params)symbol(p,owner,"参数");
      for(const local of d.locals.values())symbol(local,owner,"局部变量");
    }
    function ownerAt(pos){
      return [...globals.values()].find(s=>s.from<=pos&&s.decl.end>=pos);
    }
    function scopeAt(pos){
      const owner=ownerAt(pos);
      return owner&&[...owner.children.values()].find(s=>s.from<=pos&&s.decl.end>=pos)||owner;
    }
    function resolve(name,owner,pos=Infinity){
      const local=owner?.children.get(name);
      if(local){
        const param=owner.decl.params.find(p=>p.start<=pos&&pos<=p.fallback?.end);
        if(!param||local.role==="参数"&&local.from<param.start)return local;
      }
      return globals.get(name);
    }
    function reference(token,s,context){
      if(!token||!s||token.definition||token.symbol)return;
      token.symbol=s;s.refs.push(token);
      if(context){
        context.deps.add(s);
        if(context.parent&&context.parent!==s.parent)context.parent.deps.add(s);
      }
    }
    function inspect(context,expr){
      const owner=context.parent??context;
      G.walk(expr,n=>{
        ast.push({n,context,owner});
        if(n.kind==="call")reference(at(n.start),resolve(n.name,owner,n.start),context);
        if(n.kind==="field")at(n.at).member=true;
        for(const arg of n.args??[])if(arg.key){
          const key=at(arg.start);
          key.key=true;
          // Public geometry has its own namespace, independent of a local
          // with the same spelling. Structural exports have fixed names.
          if(n.kind==="record"&&!["实体","基准","占位"].includes(arg.key)){
            const field={name:arg.key,role:"公开属性",from:key.from,to:key.to,parent:owner,refs:[],deps:new Set(),
              decl:{name:arg.key,start:key.from,end:arg.expr.end,body:arg.expr}};
            exports.set(arg.start,field);key.definition=true;key.symbol=field;
          }
        }
      });
    }
    for(const s of symbols)inspect(s,s.decl.body??s.decl.fallback);
    for(const token of tokens){
      const prev=tokens[token.i-1],next=tokens[token.i+1];
      if(token.kind!=="id")continue;
      if(prev?.v===".")token.member=true;
      if(!token.definition&&next?.v==="="&&token.outer)token.key=true;
      if(!token.symbol&&!token.member&&!token.key)reference(token,resolve(token.v,ownerAt(token.from),token.from),scopeAt(token.from));
    }
    const cache=new Map(),pending=new Set();
    function fields(t){
      const out=new Map();
      if(!t)return out;
      if(t.kind==="group"){
        out.set("数量",shape("number"));
        if(t.of?.kind==="face")for(const name of ["前","后","左","右"])out.set(name,shape("face"));
        for(const [k,v] of fields(t.of))if(!out.has(k))out.set(k,group(v));
        return out;
      }
      const v=t.value;
      for(const k of members[t.kind]?.split(" ")??[])out.set(k,shape(fieldTypes[k]));
      if(t.circle||v?.circle)for(const k of ["圆心","半径","圆周"])out.set(k,shape(fieldTypes[k]));
      if(v?.host||v?.support||t.host)out.set("承载面",shape("face"));
      if(v?.at||t.host)out.set("位置",shape("point"));
      if(v?.path||t.path)for(const k of ["路径","起点","终点","中点","长度"])out.set(k,shape(fieldTypes[k]));
      if(t.stock)for(const k of [...t.stock.keys,"颜色"])out.set(k,shape(k==="颜色"?"color":"number"));
      for(const [k,info] of t.custom??[])out.set(k,info);
      for(const [k,val] of Object.entries(v?.fields??{}))out.set(k,actual(val,out.get(k)));
      for(const [k,val] of v?.props??[])out.set(k,actual(val,out.get(k)));
      return out;
    }
    function symbolType(s){
      if(!s||pending.has(s)||pending.size>=64)return shape();
      if(cache.has(s))return cache.get(s);
      pending.add(s);
      const d=s.decl,expr=d.body??d.fallback;
      let t=infer(expr,s.parent??s);
      if(d.proto){
        const custom=new Map(t.custom);
        for(const p of d.params)if(!custom.has(p.name))custom.set(p.name,{...symbolType(s.children.get(p.name)),param:s.children.get(p.name)});
        t={...t,kind:"item",custom,proto:s};
      }
      if(!s.parent)t=actual(model?.values.get(s.name),t);
      pending.delete(s);cache.set(s,t);
      return t;
    }
    function infer(n,owner){
      if(!n)return shape();
      const read=x=>infer(x,owner);
      let t=shape();
      switch(n.kind){
        case "number":t=actual(n.value);break;
        case "sign":{const x=read(n.inner);t=actual(typeof x.value==="number"?(n.op==="-"?-1:1)*x.value:undefined,shape("number"));break;}
        case "group":t=read(n.inner);break;
        case "each":t=read(n.base).of??t;break;
        case "field":{
          const base=read(n.base);t=fields(base).get(n.key)??t;
          if(!trace.has(n)&&base.value?.kind&&["item","box","point","face","path","line"].includes(base.value.kind)){
            try{
              const ctx={read:(v,k)=>G.relations.field(v,k,ctx),charge:()=>{}};
              if(["宽","厚","深","高","长度","直径","半径","x","y","z","颜色"].includes(n.key))t=actual(ctx.read(base.value,n.key),t);
            }catch{/* not available for this geometry */}
          }
          break;
        }
        case "attributes":case "record":{
          const base=n.base?read(n.base):null;
          const custom=new Map(base?.custom);
          for(const {key,expr,start} of n.args){
            const item=read(expr);
            if(key)custom.set(key,{...item,param:exports.get(start)??custom.get(key)?.param});
            else for(const [k,v] of item.custom??[])custom.set(k,v);
          }
          t=base?{...base,value:undefined,custom}:{kind:n.kind==="record"?(custom.has("实体")?"item":"record"):"attributes",custom};
          break;
        }
        case "call":{
          const s=resolve(n.name,owner,n.start),stock=G.materials.get(n.name);
          if(s)t=symbolType(s);
          else if(stock)t={kind:"item",stock};
          else if(constants.has(n.name))t=actual(constants.get(n.name));
          else if(G.library.has(n.name))t=shape("face[]");
          else if(resultTypes[n.name]==="same")t=read(n.args[0]?.expr);
          else t={...shape(lookup(resultTypes,n.name)),circle:n.name==="圆"};
          break;
        }
        case "binary":{
          const a=read(n.left),b=read(n.right);
          if(words.includes(n.op)){
            const item={...scalar(a),kind:"item",host:["在","贴"].includes(n.op),path:n.op==="沿",value:undefined};
            t=b.kind==="group"?group(item):item;
          }else if(a.kind==="attributes"&&b.kind==="attributes")t={kind:"attributes",custom:new Map([...a.custom??[],...b.custom??[]])};
          else if(a.kind==="number"||["*","/"].includes(n.op)){
            const x=a.value,y=b.value;
            const value=typeof x==="number"&&typeof y==="number"?({"+":x+y,"-":x-y,"*":x*y,"/":x/y})[n.op]:undefined;
            t=actual(Number.isFinite(value)?value:undefined,shape("number"));
          }else t=n.op==="-"?a:group(a.of??a);
          break;
        }
      }
      return actual(trace.get(n),t);
    }
    function signature(name){
      const s=globals.get(name);
      if(!s)return builtin(name);
      const d=s.decl,t=symbolType(s);
      if(!d.fn)return t.proto?{...signature(t.proto.name),name}:t.stock?{...builtin(t.stock.name),name}:null;
      return {name,proto:d.proto,description:d.proto?"物品原型，未指定的属性使用默认值":"作品中声明的函数",returns:label(t),params:d.params.map(p=>
        parameter(p.name,!p.fallback,p.fallback&&source.slice(p.fallback.start,p.fallback.end),name))};
    }

    function typeBefore(dot){
      let i=dot.i-1;
      const end=tokens[i]?.to;
      if(!end)return shape();
      for(let count=0;count<64&&i>=0;count++){
        const last=tokens[i];
        if(last.match){
          i=last.match.i;
          if(last.v==="]"||last.v==="}"||last.v===")"&&tokens[i-1]?.kind==="id"&&!words.includes(tokens[i-1].v)){i--;continue;}
        }
        if(tokens[i-1]?.v!==".")break;
        i-=2;
      }
      if(!tokens[i])return shape();
      const owner=ownerAt(dot.from);
      try{
        const n=G.parse("值="+source.slice(tokens[i].from,end)).defs.get("值").body;
        return infer(n,owner);
      }catch{return symbolType(resolve(tokens[i].v,owner));}
    }
    for(const {n,owner,context} of ast){
      if(n.kind==="field"){
        const info=infer(n.base,owner),target=scalar(fields(info).get(n.key));
        reference(at(n.at),target?.param,context);
      }
      if(n.kind==="attributes"||n.kind==="call"&&n.explicit){
        const origin=n.base?infer(n.base,owner).proto:globals.get(n.name);
        if(origin)for(const a of n.args)if(a.key){
          const param=origin.children.get(a.key);
          if(param?.role==="参数")reference(at(a.start),param,context);
        }
      }
    }
    function role(t){
      if(t.kind!=="id")return t.kind;
      if(t.member)return "member";
      if(t.key)return "key";
      if(t.v==="main"||t.v==="返回"||words.includes(t.v))return "operator";
      const s=t.symbol;
      if(s)return s.decl.fn?(s.decl.proto?"prototype":"function"):s.role==="参数"?"parameter":"variable";
      if(G.materials.has(t.v))return "material";
      if(G.ops.has(t.v)||G.library.has(t.v))return "builtin";
      if(constants.has(t.v))return "constant";
      return "variable";
    }
    for(const t of tokens)t.role=role(t);
    const tokenAt=pos=>{
      const t=at(pos),prev=tokens[t?.i-1];
      return t?.from===pos&&prev?.to===pos&&t.kind==="punct"&&prev.kind!=="punct"?prev:t?.to>=pos?t:undefined;
    };
    function callAt(pos){
      const last=at(pos-1);
      let open=last?.close?last:last?.outer;
      while(open){
        const head=tokens[open.i-1];
        if(head?.kind==="id"&&head.to<=open.from&&!head.definition&&open.v!=="["){
          const sig=signature(head.v);
          if(sig){
            const commas=open.commas.filter(t=>t.from<pos);
            const start=commas.at(-1)?.to??open.to;
            const segment=source.slice(start,pos).trim(),key=/^([\p{L}\w]+)\s*[=＝]/u.exec(segment)?.[1];
            const active=key?sig.params.findIndex(p=>p.key===key):sig.variadic?0:commas.length;
            const keys=new Set(tokens.slice(open.i+1,open.match?.i).filter(t=>t.outer===open&&t.key).map(t=>t.v));
            return {...sig,head,open,active,segment,key,keys};
          }
        }
        open=open.outer;
      }
    }
    function publicSymbols(pos){
      const owner=ownerAt(pos);
      const map=new Map(globals);
      if(owner)for(const [k,v] of owner.children)map.set(k,v);
      map.delete("main");return map;
    }
    function matches(input,name){
      if(!input)return 1;
      let score=similarity(input,name.toLowerCase());
      if(phonetic&&/^[a-z]+$/.test(input)){
        const [initials,full]=phonetic(name);
        score=Math.max(score,similarity(input,initials)-3,similarity(input,full)-4);
      }
      return score;
    }
    function complete(pos,explicit=false){
      const last=at(pos-1);
      if(last?.kind==="comment"&&!source.slice(last.to,pos).includes("\n"))return;
      const afterOperator=last?.to===pos&&words.includes(last.v);
      const word=!afterOperator&&last?.kind==="id"&&last.to>=pos?last:null;
      const from=word?.from??pos,to=word?.to??pos;
      const input=source.slice(from,pos).toLowerCase();
      const prev=word?tokens[word.i-1]:at(from-1);
      const sig=callAt(pos),op=words.includes(prev?.v)?prev.v:null;
      const wantsColor=sig?.key==="颜色"||prev?.v==="="&&tokens[prev.i-1]?.v==="颜色";
      const params=sig&&!sig.key&&["{","(",",",";"].includes(prev?.v);
      if(!explicit&&!input&&!op&&prev?.v!=="."&&!wantsColor&&!params&&prev?.v!=="=")return;
      const choices=new Map();
      const add=(name,detail,priority=0,extra={})=>{
        const match=matches(input,name);
        if(match<=0)return;
        const item={label:name,detail,score:priority+match,...extra};
        if(!choices.has(name)||choices.get(name).score<item.score)choices.set(name,item);
      };
      const current=scopeAt(pos),vars=publicSymbols(pos);
      if(prev?.v==="."){
        for(const [k,t] of fields(typeBefore(prev)))add(k,label(t),0,{type:"property"});
      }else if(wantsColor){
        for(const k of G.swatches)add(k,"颜色",0,{color:G.colors[k],type:"constant"});
      }else{
        const expected=op==="铺"?["face"]:op==="沿"?["line","path","open"]:op?["point"]:null;
        if(params)for(const p of sig.params)if(!sig.keys.has(p.key)&&!sig.variadic)
          add(p.key,p.type+(p.unit?" · "+p.unit:""),sig.proto?90:25,{type:"property",insert:p.key+(source.slice(to).trimStart().startsWith("=")?"":"=")});
        for(const [name,s] of vars){
          if(s===current||s===current?.parent)continue;
          const t=symbolType(s),k=scalar(t)?.kind;
          const priority=expected?.includes(k)?115:params&&k==="attributes"?72:5;
          add(name,s.decl.fn?s.role:label(t),priority,{type:s.decl.fn?"function":"variable",call:s.decl.fn&&!s.decl.proto});
          if(expected){
            const prop=op==="铺"&&k==="path"?"内部":op==="铺"&&k==="item"?"顶面":
              op==="沿"&&k==="face"?"轮廓":expected[0]==="point"&&["path","face"].includes(k)?"顶点":
              expected[0]==="point"&&k==="line"?"中点":null;
            if(prop)add(name+"."+prop,label(fields(t).get(prop)),op==="在"&&/脚|位置|底/.test(name)?135:99,{type:"property"});
          }
        }
        for(const k of G.materials.keys())add(k,"材料",8,{type:"class",stock:k});
        for(const k of [...G.ops.keys(),...G.library.keys()])if(!vars.has(k))
          add(k,"函数 · "+builtin(k).returns,expected?.includes(resultTypes[k])?40:0,{type:"function",call:true});
        for(const k of constants.keys())add(k,G.colors[k]?"颜色":"常量",0,{color:G.colors[k],type:"constant"});
        if(prev&&prev.v!=="=")for(const k of words)add(k,"空间关系",0,{type:"keyword"});
        for(const [k,snippet] of Object.entries(snippets))add(k,"代码片段",input?18:0,{type:"text",snippet});
      }
      const items=[...choices.values()].sort((a,b)=>b.score-a.score||a.label.length-b.label.length);
      if(!items.length)return;
      const top=items[0];
      if(afterOperator)for(const item of items)item.insert=" "+(item.insert??item.label);
      const ghost=!word&&op&&top.score>90&&!source.slice(pos).split("\n")[0].trim()?top.insert??top.label:"";
      return {from,to,items,ghost};
    }
    function affected(s){
      const seen=new Set([s]),queue=[s];
      for(const v of queue){
        for(const other of symbols)if(!seen.has(other)&&(other.deps.has(v)||other===v.parent)){
          seen.add(other);queue.push(other);
        }
      }
      return queue.slice(1);
    }
    function valuesFor(s){return symbolType(s).value;}
    function rootsFor(s){
      const direct=partsOf(valuesFor(s));
      const roots=new Set(direct.map(p=>p.source).filter(Number.isFinite));
      if(!roots.size)for(const v of affected(s)){
        if(v.name==="main")continue;
        for(const p of partsOf(valuesFor(v)))if(Number.isFinite(p.source))roots.add(p.source);
      }
      return roots;
    }
    function selectedParts(s,output=model){
      const parts=partsOf(valuesFor(s));
      if(output?.partIds&&output===model){
        const ids=parts.map(p=>output.partIds.get(p)).filter(Number.isInteger);
        if(ids.length)return ids.map(i=>output.parts[i]);
      }
      const roots=rootsFor(s);
      return output?.parts.filter(p=>roots.has(p.source))??[];
    }
    function pick(part){
      if(!part||part.source==null)return;
      if(model?.partIds&&model.parts[part.id]===part){
        let best,size=Infinity;
        for(const s of globals.values()){
          if(s.name==="main"||s.decl.fn)continue;
          const parts=partsOf(valuesFor(s));
          if(parts.length<size&&parts.some(p=>model.partIds.get(p)===part.id)){
            best=s;size=parts.length;
          }
        }
        if(best)return best;
      }
      let fallback;
      for(const s of globals.values()){
        if(s.name==="main")continue;
        const v=valuesFor(s);
        if(partsOf(v).some(p=>p.source===part.source)){
          if(v.kind==="group"||v.host)return s;
          fallback??=s;
        }
      }
      return fallback??ownerAt(part.source);
    }
    function hover(pos){
      const token=tokenAt(pos);
      if(!token||token.kind==="comment")return;
      const s=token.symbol;
      const t=s?symbolType(s):token.member?fields(typeBefore(tokens[token.i-1])).get(token.v):
        G.materials.has(token.v)?{kind:"item",stock:G.materials.get(token.v)}:actual(constants.get(token.v));
      const sig=signature(token.v);
      const info=[];
      const description=lookup(descriptions,token.v)||sig?.description;
      if(description)info.push(description);
      if(!s&&!sig&&!info.length&&!token.member&&!constants.has(token.v)&&token.kind!=="number")return;
      const value=t?.value,one=sample(value),parts=partsOf(value);
      if(typeof value==="number")info.push("当前值 "+short(value)+(unit(token.v)?" "+unit(token.v):""));
      if(one?.kind==="point")info.push("坐标 ("+one.p.map(short).join(", ")+") m");
      if(value?.kind==="group")info.push("数量 "+value.items.length);
      if(parts.length)info.push("零件 "+parts.length);
      if(one?.fields){
        const dims=Object.entries(one.fields).filter(([,n])=>typeof n==="number").map(([k,n])=>k+" "+short(n)+" "+unit(k));
        if(dims.length)info.push(dims.join("  "));
      }
      if(one?.host){
        const host=[...globals.values()].find(g=>{
          const v=valuesFor(g);
          return v===one.host||v?.kind==="group"&&v.items.includes(one.host);
        });
        info.push("承载 "+(host?.name??names[one.host.kind]??"安装面"));
      }
      if(token.kind==="number"){
        const h=hints.find(h=>h.from===token.to&&h.kind==="unit");
        info.push(h?"单位 "+h.text:"数值 "+token.v);
      }
      const origin=s??(token.kind==="number"?scopeAt(pos):null);
      const related=origin?affected(origin).filter(r=>r.name!=="main").map(r=>r.name):[];
      if(related.length)info.push("影响 "+related.slice(0,6).join("、")+(related.length>6?" 等 "+related.length+" 项":""));
      const subtitle=s?.role==="原型"?"原型 · 实体":s?.role==="函数"?"函数 → "+label(t):sig&&!s?"内置 · "+sig.returns:token.kind==="number"?"数值":label(t);
      return {token,s,subtitle,info,fields:[...fields(t)].map(([k,f])=>k+" · "+label(f)),value,sig,parts};
    }
    // All inlays are zero-width views of source positions, never actual edits.
    const hint=(from,text,kind,extra={})=>hints.push({from,text,kind,...extra});
    for(const s of symbols){
      if(s.role==="参数")continue;
      const t=symbolType(s),v=t.value,expr=s.decl.body;
      if(s.decl.fn)hint(s.from,s.refs.length+" 处引用","lens",{symbol:s});
      else if(s.name!=="main"&&t.kind!=="unknown")hint(s.to," "+label(t),"type");
      const count=partsOf(v).length;
      if(count&&!s.decl.fn&&s.name!=="main")hint(s.decl.end,count+" 件","cost");
      if(typeof v==="number"&&["field","binary","call"].includes(expr.kind)&&!s.decl.fn)
        hint(expr.end,"= "+short(v)+(unit(s.name)?" "+unit(s.name):""),"value");
    }
    for(const {n} of ast){
      if(!["attributes","call"].includes(n.kind))continue;
      const sig=n.kind==="call"&&n.explicit?signature(n.name):null;
      n.args.forEach(({key,expr},i)=>{
        const p=sig?.params[i],k=key??p?.key;
        if(!key&&p&&!sig.variadic&&expr.name!==p.key)hint(expr.start,p.key+" :","param");
        const u=key?unit(key):p?.unit;
        if(u&&(expr.kind==="number"||expr.kind==="sign"))hint(expr.end,u,"unit");
      });
    }
    for(const token of tokens){
      if(token.role==="constant"&&G.colors[token.v])hint(token.from,token.v,"color");
      if(token.role==="material")hint(token.from,token.v,"stock");
    }

    function report(from,to,severity,message,fixes=[],path=[]){
      diagnostics.push({from,to,severity,message,fixes,path});
    }
    const change=(title,from,to,insert)=>({title,changes:[{from,to,insert}]});
    if(error){
      const pos=error.at??0,t=at(pos);
      const fixes=[];
      const from=t?.from??pos,to=t?.to??pos;
      const badCall=ast.find(({n})=>n.kind==="call"&&n.start===pos)?.n;
      const binary=ast.find(({n})=>n.kind==="binary"&&n.at===pos);
      if(binary?.n.op==="铺"&&scalar(infer(binary.n.right,binary.owner))?.kind==="path"){
        const right=binary.n.right;
        fixes.push(change("添加 .内部",right.end,right.end,".内部"));
      }
      if(t&&/找不到名称|没有公开|没有属性/.test(error.message)){
        let pool=[...publicSymbols(pos).keys(),...G.ops.keys(),...G.materials.keys(),...constants.keys(),...G.library.keys()];
        if(t.member)pool=[...fields(typeBefore(tokens[t.i-1])).keys()];
        if(t.key)pool=callAt(t.to)?.params.map(p=>p.key)??pool;
        const ranked=pool.map(k=>[k,distance(t.v,k)]).filter(([,d])=>d<=Math.max(1,Math.floor(t.v.length/2))).sort((a,b)=>a[1]-b[1]);
        for(const [name] of ranked.slice(0,3))fixes.push(change("改为 "+name,from,to,name));
      }
      if(badCall){
        const sig=signature(badCall.name);
        if(badCall.explicit&&sig?.proto){
          const open=tokens[t.i+1];
          fixes.push({title:"改用花括号配置",changes:[{from:open.from,to:open.to,insert:"{"},
            {from:badCall.end-1,to:badCall.end,insert:"}"},
            ...badCall.args.flatMap((a,i)=>!a.key&&sig.params[i]?[{from:a.start,to:a.start,insert:sig.params[i].key+"="}]:[])]});
        }else if(sig&&!sig.variadic){
          const provided=badCall.args.map((a,i)=>a.key??sig.params[i]?.key);
          const missing=sig.params.filter(p=>p.required&&!provided.includes(p.key));
          if(sig.name==="均布"&&!provided.some(x=>["数量","每面"].includes(x)))missing.push(sig.params[1]);
          const defaults={点:"点(0, 0)",颜色:"蜜木",区域:"矩形(1, 1).内部",方向:"X轴",物质:"木板",布尔:"假",线段:"线段(点(0, 0), 点(1, 0))"};
          if(missing.length||!badCall.explicit){
            const fill=missing.map(p=>p.key+"="+(defaults[p.type]??(p.key==="边数"?"4":"1"))).join(", ");
            const end=badCall.end-(badCall.explicit?1:0);
            fixes.push(change("补齐调用参数",end,end,badCall.explicit?(provided.length?", ":"")+fill:"("+fill+")"));
          }
        }
      }
      if(stack.length&&!broken.length){
        const end=source.trimEnd().length,where=at(end-1)?.kind==="comment"?at(end-1).from:end;
        fixes.push(change("补齐括号",where,where,[...stack].reverse().map(t=>t.close).join("")));
      }else if(broken.length){
        const token=broken[0],replacement=token.outer?.close??"";
        fixes.push(change(replacement?"改用 "+replacement:"移除多余括号",token.from,token.to,replacement));
      }
      const path=error.dependencies??error.calls?.map(c=>c.name)??[];
      if(!path.length){
        let parent=ownerAt(pos);
        while(parent&&!path.includes(parent.name)&&path.length<12){
          path.unshift(parent.name);
          parent=ownerAt(parent.refs[0]?.from);
        }
      }
      report(from,to,"error",error.message,fixes,path);
    }
    for(const w of model?.warnings??[]){
      const t=at(w.at);report(t?.from??0,t?.to??0,"warning",w.message);
    }
    if(!error){
      for(const s of symbols)if(!s.refs.length&&s.name!=="main"&&(s.parent||defs.has("main")))
        report(s.from,s.to,"warning","未使用的"+s.role+" "+s.name);
      for(const {n} of ast){
        if(n.kind==="attributes"&&n.base&&!n.args.length&&G.materials.has(n.base.name))
          report(n.at,n.end,"info","使用默认属性时可以省略空括号",[change("省略空括号",n.at,n.end,"")]);
        if(n.kind==="call"&&n.explicit&&["取点","取线"].includes(n.name)){
          const ratio=n.args.find(x=>x.key==="比例")??n.args.at(-1);
          if(ratio?.expr.value>1)report(ratio.start,ratio.expr.end,"warning","比例通常在 0 和 1 之间");
        }
      }
    }
    return {source,model,error,defs,tokens,pairs,at,tokenAt,ast,globals,symbols,scopeAt,ownerAt,resolve,fields,symbolType,valuesFor,
      signature,callAt,complete,hover,hints,diagnostics,affected,selectedParts,pick};
  }
  function distance(a,b){
    if(a.length>80||b.length>80)return Infinity;
    let row=Array.from({length:b.length+1},(_,i)=>i);
    for(let i=0;i<a.length;i++){
      const next=[i+1];
      for(let j=0;j<b.length;j++)next.push(Math.min(next[j]+1,row[j+1]+1,row[j]+(a[i]===b[j]?0:1)));
      row=next;
    }
    return row[b.length];
  }
  G.intelligence={analyze,scan,unit,partsOf,label,lexeme,words,snippets};
})();
