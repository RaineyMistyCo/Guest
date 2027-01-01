/* Lower expressions to memoized computations. Source order only constrains
   installation batches. It never changes name lookup or duplicates a binding. */
(() => {
  "use strict";
  const G=GuestLang,{ops,constants,field,binary}=G.relations;
  const {group,flat}=G.geo;
  const library=new Map(),plans=new WeakMap();
  const reserved=k=>G.materials.has(k)||ops.has(k)||constants.has(k);
  const properties=(stock,def)=>stock?[...stock.keys,"颜色","材料"]:def?.proto?def.params.map(p=>p.name):null;

  // Brackets bind to the nearest call or spatial operator. Fields and
  // arithmetic in its arguments run at the selected position. A nested call
  // owns its own positions, so a group of groups stays a group of groups.
  function plan(root){
    if(!root)return;
    const selectors=[],varying=new Set();
    function visit(n,layer=false){
      if(!n)return;
      const boundary=n.kind==="call"&&n.explicit||n.kind==="record"||n.kind==="attributes"||
        n.kind==="binary"&&["在","沿","铺","贴"].includes(n.op);
      if(n!==root&&boundary&&!layer){plan(n);return;}
      const start=selectors.length;
      if(n.kind==="each"){
        plan(n.base);
        selectors.push(n);
      }else{
        for(const {expr} of n.args??[])visit(expr);
        // Consecutive configuration layers describe one item per row.
        visit(n.base,n.kind==="attributes"&&n.base?.kind==="attributes");
        for(const child of [n.inner,n.left,n.right])visit(child);
      }
      if(selectors.length>start)varying.add(n);
    }
    visit(root);
    if(selectors.length)plans.set(root,{selectors,varying});
  }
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
        plan(node);
        G.walk(node,n=>{
          if(n.kind==="attributes"&&n.base?.kind==="call"&&!n.base.explicit&&!scope.has(n.base.name)){
            const name=n.base.name,keys=properties(G.materials.get(name),defs.get(name));
            if(keys)for(const a of n.args)if(a.key&&!keys.includes(a.key))fail(a.start,name+" 没有属性 "+a.key);
          }
          if(n.kind!=="call")return;
          const name=n.name;
          const bound=scope.get(name);
          if(bound){
            if(n.explicit)fail(n.start,"不能调用局部值 "+name);
            if(bound.body)dependencies.add(bound);
            return;
          }
          const def=defs.get(name)??library.get(name);
          try{
            if(def){
              if(!def.library)dependencies.add(def);
              else n.libraryDef=def;
              if(def.proto&&n.explicit)throw Error("物品 "+name+" 请用花括号配置，例如 "+name+"{…}");
              if(!def.proto&&def.fn!==n.explicit)throw Error(def.fn?"函数 "+name+" 需要括号":"不能调用数值或作品 "+name);
              const params=def.params;
              n.slots=argumentsFor(n,params.map(p=>p.name),params.filter(p=>!p.fallback).length);
            }else if(G.materials.has(name)){
              if(n.explicit)throw Error("物品 "+name+" 请用花括号配置，例如 "+name+"{…}");
            }else if(ops.has(name)){
              const op=ops.get(name);
              if(!n.explicit)throw Error("运算 "+name+" 需要小括号");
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
  // Library functions are parsed and checked in their own lexical scope.
  // Only the named export is visible from a project, which can shadow it.
  function defineLibrary(name,source){
    const module=G.parse(source);
    check(module,"main");
    const exported=module.defs.get(name);
    if(!exported?.fn)throw Error("构造库缺少函数 "+name);
    for(const d of module.defs.values()){
      if(!d.fn)throw Error("库的顶层只接受函数");
      d.library=true;
      for(const expr of [d.body,...d.params.map(p=>p.fallback),...[...d.locals.values()].map(v=>v.body)]){
        G.walk(expr,n=>{
          n.inLibrary=true;
          if(n.kind==="call"&&n.explicit&&module.defs.has(n.name))n.libraryDef=module.defs.get(n.name);
        });
      }
    }
    exported.source=source;
    library.set(name,exported);
  }
  function lexical(a,b){
    const n=Math.min(a.path.length,b.path.length);
    for(let i=0;i<n;i++)if(a.path[i]!==b.path[i])return a.path[i]-b.path[i];
    return a.path.length-b.path.length;
  }
  function compile(source,seed=1,entry="main",isolated=false,trace=null){
    if(typeof seed==="string"){entry=seed;seed=1;}
    const program=G.parse(source),{defs,fail}=program;
    const graph=check(program,entry);
    let work=0,size=0,current=0;
    const reads=new WeakMap(),sizes=new WeakMap(),warnings=[],occupied=new Map();
    function sizeOf(v){
      if(v.kind!=="group")return 1;
      if(!sizes.has(v))sizes.set(v,1+v.items.reduce((sum,x)=>sum+sizeOf(x),0));
      return sizes.get(v);
    }
    const ctx={
      occupied,fail,later:(a,b)=>lexical(a,b)>0,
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
    let nodes=0,depth=0,mapping=0;
    function thunk(ast,fn,path){
      let state=0,result;
      const at=ast.inLibrary?path[0]:ast.at??ast.start;
      function read(){
        if(state===2)return result;
        if(state===3)throw result;
        if(state===1)fail(at,"安装顺序与引用形成循环");
        state=1;
        const last=current;current=at;
        try{
          ctx.charge();
          result=fn();
          if((result?.kind==="face"||result?.kind==="path")&&!result.originKey)result.originKey={};
          if(result?.kind==="item")for(const p of result.parts)p.source??=path[0]??ast.start;
          // Opt-in for the IDE. Never force an unused binding or change scheduling.
          if(trace&&!ast.inLibrary&&ast.end!==undefined&&!trace.has(ast)&&!(result instanceof Map)&&
            !(ast.kind==="attributes"&&ast.base&&result?.kind==="attributes"))trace.set(ast,result);
          state=2;return result;
        }catch(e){
          if(e instanceof G.Diagnostic){
            if(trace&&ast.name&&ast.explicit&&!ast.inLibrary){
              e.calls??=[];
              e.calls.unshift({name:ast.name,at:ast.start});
            }
            throw e;
          }
          if(mapping&&e instanceof G.geo.OpenBoundary){state=3;result=e;throw e;}
          fail(at,e.message);
        }finally{current=last;}
      }
      return {read,path,get ready(){return state===2;}};
    }
    // A binding may be used only by an empty batch. Discover its source
    // order now, but reserve space only if some caller actually has a row.
    const active=queue=>!queue.enabled||queue.enabled();
    function binding(build,queue){
      const users=new Set(),local=[];
      local.enabled=()=>users.has(schedules)||[...users].some(active);
      let slot;
      return (caller=queue,derive=false)=>{
        // A derived item needs the recipe, not an instance of its parent.
        // In particular, an unbuilt parent must never occupy a position.
        if(derive)return build(caller,true);
        users.add(caller);
        if(!slot){
          slot=build(local);
          queue.push(...local);
        }
        return slot;
      };
    }
    function lazyBinding(def,env,path,jobs=schedules){
      return binding((local,derive)=>lower(def.body,env,path,null,local,derive),jobs);
    }
    function schedule(jobs,slot){
      slot.enabled=jobs.enabled;
      jobs.push(slot);
    }
    function runScheduled(slots){
      slots.sort(lexical);
      for(const slot of slots)if(active(slot))slot.read();
    }
    // Keep explicit expressions suspended across all layers of a recipe.
    // An overridden installation must not reserve a place or create parts.
    function configure(n,entries,path,jobs){
      const inputs=entries.map(({key,start,build})=>{
        if(!key)return {start,set:build(jobs)};
        const pending=[];
        pending.enabled=()=>active(jobs)&&winners.read().props.get(key)===value;
        const value=build(pending);
        jobs.push(...pending);
        return {key,start,value};
      });
      const winners=thunk(n,()=>G.relations.attributes(inputs.map(entry=>
        entry.set?{start:entry.start,value:entry.set.read()}:entry),ctx),path);
      return thunk(n,()=>{
        const result=winners.read(),props=new Map();
        for(const [key,v] of result.props)props.set(key,v.read?v.read():v);
        return {...result,props};
      },path);
    }
    function mapped(n,env,path,{selectors,varying},jobs){
      const sources=selectors.map(s=>lower(s.base,env,path,null,jobs));
      const shared=new Map(),trail=[...path,n.start];
      // Link one invocation before sorting. This discovers earlier global
      // installations referenced only inside a function. Keep its own jobs
      // local until a valid row exists. Unused parameters stay lazy.
      function invocation(index){
        const row={values:new Map(),varying,shared,path},local=[];
        if(!index)local.enabled=()=>active(jobs)&&domain().end>domain().start;
        const result=lower(n,env,[...trail,index],row,local);
        return {result,local,row};
      }
      const firstCall=invocation(0);
      let bounds;
      function domain(){
        if(bounds)return bounds;
        const inputs=sources.map((s,j)=>{
          const value=s.read();
          if(value.kind!=="group")fail(selectors[j].inLibrary?trail[0]:selectors[j].at,"方括号需要一组有序成员");
          return value;
        });
        const first=inputs[0],count=first.items.length;
        let start=0,end=count;
        inputs.forEach((v,j)=>{
          if(v.items.length!==count)fail(selectors[j].inLibrary?trail[0]:selectors[j].at,"方括号对应的组必须等长");
          if(v.closed)return;
          start=Math.max(start,-selectors[j].offset);
          end=Math.min(end,count-selectors[j].offset);
        });
        return bounds={inputs,first,count,start,end};
      }
      const task=thunk(n,()=>{
        const {inputs,first,count,start,end}=domain();
        ctx.charge(count*inputs.length);
        const items=[],positions=[];
        for(let i=start;i<end;i++){
          const {result,local,row}=items.length?invocation(i):firstCall;
          selectors.forEach((pick,j)=>{
            const source=inputs[j],k=source.closed?(i+pick.offset%count+count)%count:i+pick.offset;
            row.values.set(pick,source.items[k]);
          });
          positions.push(first.positions?.[i]??i);
          mapping++;
          try{
            runScheduled(local);
            const value=result.read();
            ctx.charge(sizeOf(value));
            items.push(value);
          }catch(e){
            if(!(e instanceof G.geo.OpenBoundary))throw e;
            ctx.warn("第 "+(i+1)+" 项"+e.message+"，保留其余结果");
            items.push(group([]));
          }finally{mapping--;}
        }
        return G.geo.regroup(first,items,{positions,closed:inputs.every(v=>v.closed)});
      },trail);
      schedule(jobs,task);
      return task;
    }
    function lower(n,env,path,row,jobs=schedules,derive=false){
      if(row&&!row.varying.has(n)){
        if(!row.shared.has(n))row.shared.set(n,lower(n,env,row.path,null,jobs,derive));
        return row.shared.get(n);
      }
      if(++nodes>40000)fail(n.start,"表达式展开超过 40,000 个节点");
      if(++depth>240)fail(n.start,"表达式展开超过 240 层");
      try{
        if(derive&&(!["call","group","attributes"].includes(n.kind)||n.explicit||!row&&plans.has(n)))
          fail(n.start,"只能从物品原型或已配置的物品派生");
        if(!row&&plans.has(n))return mapped(n,env,path,plans.get(n),jobs);
        if(n.kind==="each")return thunk(n,()=>row.values.get(n),path);
        const go=a=>lower(a,env,path,row,jobs);
        if(n.kind==="record"){
          const fields=n.args.map(({key,expr})=>[key,go(expr)]);
          return thunk(n,()=>G.matter.component(new Map(fields.map(([key,s])=>[key,s.read()]))),path);
        }
        if(n.kind==="group")return lower(n.inner,env,path,row,jobs,derive);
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
          const slot=thunk(n,()=>binary(ctx,n.op,a.read(),b.read(),slot),[...path,n.at]);
          if(n.op==="贴"||n.op==="在")schedule(jobs,slot);
          return slot;
        }
        if(env.has(n.name))return env.get(n.name)(jobs,derive);
        let d=n.libraryDef??defs.get(n.name);
        if(d&&!d.fn)return scope.get(n.name)(jobs,derive);
        let stock=G.materials.get(n.name),entries=[],settings;
        if(n.kind==="attributes"){
          const parent=n.base&&lower(n.base,env,path,row,jobs,true);
          entries=(parent?.entries??[]).concat(n.args.map(({key,start,expr})=>
            ({key,start,build:queue=>lower(expr,env,path,row,queue)})));
          if(!parent){
            if(derive)fail(n.start,"请用 + 合并属性集");
            return configure(n,entries,path,jobs);
          }
          ({stock,d}=parent);
        }
        if(derive){
          if(!stock&&!d?.proto)fail(n.start,"只能从物品原型或已配置的物品派生");
          return {stock,d,entries};
        }
        if(stock||d?.proto){
          const allowed=properties(stock,d);
          const overrides=entries.length?configure(n,entries,path,jobs):null;
          settings=thunk(n,()=>{
            const values=overrides?.read();
            if(!values)return new Map();
            for(const key of values.props.keys())if(!allowed.includes(key))
              fail(values.origins.get(key), (stock??d).name+" 没有属性 "+key);
            return values.props;
          },path);
          if(stock)return thunk(n,()=>G.relations.stockItem(stock,settings.read()),path);
        }
        if(constants.has(n.name))return thunk(n,()=>constants.get(n.name),path);
        if(d){
          const local=new Map(),trail=[...path,n.start];
          const fields=new Map();
          d.params.forEach((p,i)=>{
            const expr=n.slots?.[i];
            const defaults=expr?null:new Map(local);
            if(d.proto){
              // Inherit explicit overrides only. Defaults may reference an
              // earlier property whose value changed on this particular item.
              const pending=[];
              pending.enabled=()=>active(jobs)&&!settings.read().has(p.name);
              const fallback=lower(p.fallback,defaults,trail,null,pending);
              jobs.push(...pending);
              const field=thunk(p.fallback,()=>{
                const values=settings.read();
                return values.has(p.name)?values.get(p.name):fallback.read();
              },trail);
              fields.set(p.name,field);
              local.set(p.name,(_,derive)=>{
                if(derive)fail(p.start,"配置属性不是物品原型");
                return field;
              });
            }else local.set(p.name,binding((queue,derive)=>expr?lower(expr,env,path,row,queue,derive):
              lower(p.fallback,defaults,trail,null,queue,derive),jobs));
          });
          for(const [name,binding] of d.locals)local.set(name,lazyBinding(binding,local,trail,jobs));
          const body=lower(d.body,local,trail,null,jobs);
          return thunk(n,()=>{
            let value=body.read();
            if(d.proto){
              settings.read();
              if(value.kind==="group")value=G.matter.component(new Map([["实体",value]]));
              if(value.kind!=="item")fail(n.start,"物品原型 "+d.name+" 需要返回实体");
            }
            // Each work invocation has its own physical instance, even when
            // the function simply returned a shared template or argument.
            // Geometry and numeric results keep their original provenance.
            if(value.kind!=="item"&&!(value.kind==="group"&&flat(value).some(v=>v.kind==="item")))return value;
            const count=G.matter.collect(value).length;
            ctx.make(count);
            const copy=G.matter.move(value,G.shift());
            if(d.proto)copy.fields={...copy.fields,...Object.fromEntries(
              [...fields].map(([key,slot])=>[key,slot.read()]))};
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
      scope.set(name,(caller,derive)=>{
        if(derive)return get(caller,true);
        const slot=get(caller);expanded.set(name,slot);return slot;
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
    runScheduled(schedules.splice(0));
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
    return {...program,seed,version:G.version,entry,parts:output,box,value,sketch,warnings,...(trace?{partIds:ids}:{}),
      contacts:[...joints.values()],body:defs.get(entry)?.body,
      values:new Map([...expanded].filter(([,s])=>s.ready).map(([k,s])=>[k,s.read()]))};
  }
  Object.assign(G,{compile,reserved,ops,library,defineLibrary});
})();
