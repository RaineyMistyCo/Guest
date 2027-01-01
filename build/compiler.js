/* Lower expressions to memoized computations. Source order only constrains
   installation batches. It never changes name lookup or duplicates a binding. */
(() => {
  "use strict";
  const G=GuestLang,{ops,constants,field,binary}=G.relations;
  const {group,flat}=G.geo;
  const reserved=k=>ops.has(k)&&!ops.get(k).library||constants.has(k);
  function argumentsFor(node,keys,required){
    const slots=[];
    node.args.forEach(({expr,key},i)=>{
      const index=key===undefined?i:keys.indexOf(key);
      if(index<0)throw Error(node.name+" 没有参数 "+key);
      if(index>=keys.length)throw Error(node.name+" 参数过多");
      if(slots[index])throw Error("参数重复 "+keys[index]);
      slots[index]=expr;
    });
    for(let i=0;i<required;i++)if(!slots[i])throw Error(node.name+" 缺少参数 "+keys[i]);
    return slots;
  }

  function check({defs,fail},entry){
    const graph=new Map(),errors=new Map();
    function inspect(owner,node,scope){
      const dependencies=graph.get(owner);
      try{
        G.walk(node,n=>{
          if(n.kind!=="call")return;
          const name=n.name;
          const bound=scope.get(name);
          if(bound){
            if(n.explicit)fail(n.start,"不能调用局部值 "+name);
            if(bound.body)dependencies.add(bound);
            return;
          }
          const def=defs.get(name);
          try{
            if(def){
              dependencies.add(def);
              if(def.fn!==n.explicit)throw Error(def.fn?"函数 "+name+" 需要括号":"不能调用数值或作品 "+name);
              const params=def.params;
              n.slots=argumentsFor(n,params.map(p=>p.name),params.filter(p=>!p.fallback).length);
            }else if(ops.has(name)){
              const op=ops.get(name);
              if(op.variadic){
                if(n.args.some(a=>a.key))throw Error(name+" 请依次提供几何对象");
                n.slots=n.args.map(a=>a.expr);
              }else n.slots=argumentsFor(n,op.keys,op.required);
            }else if(!constants.has(name)||n.explicit)throw Error("找不到名称 "+name);
          }catch(e){fail(n.start,e.message);}
        });
      }catch(e){if(!errors.has(owner))errors.set(owner,e);}
    }
    for(const def of defs.values()){
      if(reserved(def.name))fail(def.start,"名称已由系统提供 "+def.name);
      const deps=new Set(),scope=new Map();
      graph.set(def,deps);
      for(const p of def.params){
        inspect(def,p.fallback,scope);scope.set(p.name,p);
      }
      for(const [k,d] of def.locals)scope.set(k,d);
      for(const d of def.locals.values()){
        graph.set(d,new Set());inspect(d,d.body,scope);
      }
      inspect(def,def.body,scope);
    }
    const done=new Set(),stack=new Set();
    function visit(d){
      if(errors.has(d)){
        const diagnostic=errors.get(d);
        diagnostic.dependencies=[...stack,d].map(x=>x.name);
        throw diagnostic;
      }
      if(stack.has(d))fail(d.start,"循环依赖 "+[...stack,d].map(x=>x.name).join(" → "));
      if(done.has(d))return;
      if(stack.size>64)fail(d.start,"依赖超过 64 层");
      stack.add(d);
      for(const next of graph.get(d))visit(next);
      stack.delete(d);done.add(d);
    }
    if(entry==="main")for(const d of graph.keys())visit(d);
    else if(defs.has(entry))visit(defs.get(entry));
    return graph;
  }
  function lexical(a,b){
    const n=Math.min(a.path.length,b.path.length);
    for(let i=0;i<n;i++)if(a.path[i]!==b.path[i])return a.path[i]-b.path[i];
    return a.path.length-b.path.length;
  }
  function compile(source,seed=1,entry="main",isolated=false){
    if(typeof seed==="string"){entry=seed;seed=1;}
    const program=G.parse(source),{defs,fail}=program;
    const graph=check(program,entry);
    let work=0,size=0,current=0;
    const reads=new WeakMap(),warnings=[],occupied=new Map();
    const ctx={
      occupied,
      warn:message=>warnings.push({at:current,message}),
      charge(n=1){
        if(!Number.isFinite(n)||(work+=n)>3000000)throw Error("超出几何计算预算（3,000,000）");
      },
      make(n){if(!Number.isSafeInteger(n)||n<0||(size+=n)>18000)throw Error("超出实例生成预算（18,000）");},
      read(value,key){
        if(!value?.kind)throw Error("该值不能读取属性 "+key);
        if(!reads.has(value))reads.set(value,new Map());
        const cache=reads.get(value);
        if(!cache.has(key))cache.set(key,field(value,key,ctx));
        return cache.get(key);
      }
    };
    const schedules=[],expanded=new Map(),scope=new Map();
    let nodes=0,depth=0;
    function thunk(ast,fn,path){
      let state=0,result;
      const at=ast.at??ast.start;
      function read(){
        if(state===2)return result;
        if(state===1)fail(at,"安装顺序与引用形成循环");
        state=1;
        const last=current;current=at;
        try{
          ctx.charge();
          result=fn();
          if((result?.kind==="face"||result?.kind==="path")&&!result.originKey)result.originKey={};
          if(result?.kind==="item")for(const p of result.parts)p.source??=path[0]??ast.start;
          state=2;return result;
        }catch(e){
          if(e instanceof G.Diagnostic)throw e;
          fail(at,e.message);
        }finally{current=last;}
      }
      return {read,path,get ready(){return state===2;}};
    }
    function lazyBinding(def,env,path){
      let slot;
      return ()=>{
        if(!slot)slot=lower(def.body,env,path);
        return slot;
      };
    }
    function lower(n,env,path){
      if(++nodes>40000)fail(n.start,"表达式展开超过 40,000 个节点");
      if(++depth>240)fail(n.start,"表达式展开超过 240 层");
      try{
        const go=a=>lower(a,env,path);
        if(n.kind==="record"){
          const fields=n.args.map(({key,expr})=>[key,go(expr)]);
          return thunk(n,()=>G.matter.component(new Map(fields.map(([key,s])=>[key,s.read()]))),path);
        }
        if(n.kind==="group")return go(n.inner);
        if(n.kind==="number")return thunk(n,()=>n.value,path);
        if(n.kind==="sign"){
          const x=go(n.inner);
          return thunk(n,()=>G.matter.requireNum(x.read())*(n.op==="-"?-1:1),path);
        }
        if(n.kind==="field"){
          const base=go(n.base);return thunk(n,()=>ctx.read(base.read(),n.key),path);
        }
        if(n.kind==="binary"){
          const a=go(n.left),b=go(n.right);
          const slot=thunk(n,()=>binary(ctx,n.op,a.read(),b.read(),slot.order),[...path,n.at]);
          if(n.op==="贴"||n.op==="在")schedules.push(slot);
          return slot;
        }
        if(env.has(n.name))return env.get(n.name)();
        if(constants.has(n.name))return thunk(n,()=>constants.get(n.name),path);
        const d=defs.get(n.name);
        if(d&&!d.fn)return scope.get(n.name)();
        if(d){
          const local=new Map(),trail=[...path,n.start];
          d.params.forEach((p,i)=>{
            const expr=n.slots[i];
            const defaults=expr?null:new Map(local);
            let child;
            // An unused argument must not reserve a space on a support.
            local.set(p.name,()=>child??=(expr?go(expr):lower(p.fallback,defaults,trail)));
          });
          for(const [name,binding] of d.locals)local.set(name,lazyBinding(binding,local,trail));
          const body=lower(d.body,local,trail);
          return thunk(n,()=>{
            const value=body.read();
            // Each work invocation has its own physical instance, even when
            // the function simply returned a shared template or argument.
            // Geometry and numeric results keep their original provenance.
            if(value.kind!=="item"&&!(value.kind==="group"&&flat(value).some(v=>v.kind==="item")))return value;
            const count=G.matter.collect(value).length;
            ctx.make(count);
            const copy=G.matter.move(value,G.shift());
            for(const p of G.matter.collect(copy))p.source=trail[0];
            return copy;
          },trail);
        }
        const args=n.slots.map(go);
        return thunk(n,()=>ops.get(n.name).run(ctx,...args.map(x=>x?.read())),path);
      }finally{depth--;}
    }
    for(const [name,d] of defs)if(!d.fn){
      const get=lazyBinding(d,new Map(),[]);
      scope.set(name,()=>{
        const slot=get();expanded.set(name,slot);return slot;
      });
    }
    const target=defs.get(entry);
    if(entry!=="main"&&(!target||target.params.some(p=>!p.fallback)))fail(0,"无法单独查看 "+entry);
    const root=target?.fn?lower({kind:"call",name:entry,slots:[],start:target.start},new Map(),[]):scope.get(entry)?.();
    // Inspect a member in its original layout, with earlier occupants present.
    if(!isolated&&entry!=="main"&&defs.has("main")&&!target.fn){
      const active=new Set();
      function mark(d){if(!active.has(d)){active.add(d);graph.get(d).forEach(mark);}}
      mark(defs.get("main"));
      if(active.has(target)){check(program,"main");scope.get("main")();}
    }
    schedules.sort(lexical);
    schedules.forEach((slot,i)=>slot.order=i);
    for(const slot of schedules)slot.read();
    const value=root?.read()??group([]);
    let parts=[],sketch=[];
    if(root){
      try{
        if(entry!=="main"&&flat(value).some(v=>v.kind!=="item"))sketch=flat(value);
        else parts=G.matter.collect(value);
      }catch(e){fail(defs.get(entry).start,e.message);}
    }
    const ids=new Map(parts.map((p,i)=>[p,i]));
    const output=parts.map((p,id)=>({...p,id,root:p.source}));
    const box=G.bounds(output);
    if([...box.min,...box.max].some(x=>!Number.isFinite(x)||Math.abs(x)>1e6))fail(0,"坐标超出计算范围");
    const joints=new Map();
    try{
      for(const cluster of G.matter.connections(value)){
        const members=cluster.filter(p=>ids.has(p)).map(p=>output[ids.get(p)]);
        for(const pair of G.matter.contacts(members,ctx.charge))joints.set(pair.join(","),pair);
      }
    }catch(e){fail(0,e.message);}
    return {...program,seed,version:G.version,entry,parts:output,box,value,sketch,warnings,
      contacts:[...joints.values()],body:defs.get(entry)?.body,
      values:new Map([...expanded].filter(([,s])=>s.ready).map(([k,s])=>[k,s.read()]))};
  }
  Object.assign(G,{compile,reserved,ops});
})();
