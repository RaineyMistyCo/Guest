/* Only literals and direct references are handles. No inverse solving.
   A gesture is a transaction against the source at pointer-down. */
(() => {
  "use strict";
  const G=GuestLang;
  function handles(program){
    const result=[],handled=new Set();
    function direct(expr,seen=new Set()){
      if(!expr||seen.has(expr))return;
      seen.add(expr);
      if(expr.kind==="group")return direct(expr.inner,seen);
      if(expr.kind==="call"&&!expr.explicit)return direct(program.defs.get(expr.name)?.body,seen);
      if(expr.kind==="number")return expr;
      if(expr.kind==="sign"&&expr.inner.kind==="number")
        return {...expr,value:expr.inner.value*(expr.op==="-"?-1:1)};
    }
    for(const d of program.defs.values()){
      const localNames=new Set([...d.locals.keys(),...d.params.map(p=>p.name)]);
      function offer(expr,key){
        if(!expr||handled.has(expr)||localNames.has(expr.name))return;
        const target=direct(expr);
        if(!target)return;
        result.push({name:d.name,expr,key,target});
        handled.add(expr);
        // A signed literal has a single handle, including its minus sign.
        if(target.kind==="sign")handled.add(target.inner);
        if(expr.kind==="group")handled.add(expr.inner);
      }
      if(!d.fn)offer(d.body,d.name);
      for(const p of d.params)offer(p.fallback,p.name);
      function inspect(n){
        if(n.kind==="number"||n.kind==="sign")offer(n,"数值");
        if(n.kind==="attributes"){
          for(const {key,expr} of n.args)if(key)offer(expr,key);
          return;
        }
        if(n.kind!=="call")return;
        const fn=program.defs.get(n.name)??G.library.get(n.name);
        const keys=fn?.params.map(p=>p.name)??G.ops.get(n.name)?.keys;
        n.args.forEach(({key,expr},i)=>offer(expr,key??keys?.[i]));
      }
      G.walk(d.body,inspect);
      for(const p of d.params)G.walk(p.fallback,inspect);
      for(const local of d.locals.values())G.walk(local.body,inspect);
    }
    const counts=new Set(result.filter(h=>["数量","每面","边数"].includes(h.key)).map(h=>h.target.start));
    for(const h of result)h.step=counts.has(h.target.start)?1:.25;
    return result;
  }
  function transaction(program,changes,current=program.source){
    if(program.source!==current)throw Error("源码已更新，请重新调整");
    const edits=new Map();
    for(const [h,delta] of changes){
      if(!Number.isFinite(delta))throw Error("无效的调整量");
      const {target,step}=h;
      const value=delta?Math.round((target.value+delta)/step)*step:target.value;
      const last=edits.get(target.start);
      if(last&&last.value!==value)throw Error("共享参数的两个目标值冲突");
      edits.set(target.start,{target,value});
    }
    const replacements=[...edits.values()].filter(e=>e.target.value!==e.value).map(e=>[e.target,String(e.value)]);
    const source=G.patch(current,replacements);
    if(source!==current)G.compile(source,program.seed);
    return source;
  }
  function bind(program,h,name){
    const source=G.patch(program.source,[[h.expr,name??program.source.slice(h.target.start,h.target.end)]]);
    const next=G.compile(source,program.seed);
    if(name!=null&&!handles(next).some(k=>k.expr.start===h.expr.start&&k.expr.name===name))
      throw Error("需要可直接引用的数值");
    return next;
  }
  // Separate guide geometry. These strokes are never included in land output.
  function guides(model){
    const {edges,sides,X,Y,Z,sub,cross,dot,unit,basis,mid,add}=G.geo;
    const parts=[];
    function stroke(e){
      if(e.length<1e-7)return;
      const x=unit(sub(e.b,e.a)),z=unit(cross(x,Math.abs(dot(x,Y))>.99?Z:Y));
      const y=cross(z,x);
      parts.push({name:"木板",dims:[e.length,.04,.04],hue:8,m:basis(x,y,z,add(mid(e.a,e.b),y,-.02))});
    }
    for(const v of model.sketch){
      if(v.kind==="point")parts.push({name:"球",dims:[.12,.12,.12],hue:3,m:G.shift(...add(v.p,Y,-.06))});
      if(["line","face","path"].includes(v.kind)){
        edges(v).forEach(stroke);
        for(const hole of v.holes??[])sides(hole).forEach(stroke);
      }
      if(parts.length>6000)throw Error("草图超出预览预算");
    }
    return parts;
  }
  G.editing={handles,transaction,bind,guides};
})();
