/* Refactorings work on the Guest syntax tree, not a search-and-replace buffer. */
(() => {
  "use strict";
  const G=GuestLang,I=G.intelligence;
  const fail=message=>{throw Error(message);};
  const lineStart=(src,p)=>src.lastIndexOf("\n",p-1)+1;
  const indent=(src,p)=>src.slice(lineStart(src,p),p).match(/^\s*/)[0];
  const edit=(from,to,insert)=>({from,to,insert});
  function apply(source,changes){
    return G.patch(source,changes.map(({from,to,insert})=>[{start:from,end:to},insert]));
  }
  function format(a){
    const lines=a.source.split("\n"),byLine=new Map();
    let line=0,start=0;
    for(const t of a.tokens){
      while(t.from>start+lines[line].length)start+=lines[line++].length+1;
      if(!byLine.has(line))byLine.set(line,[]);
      byLine.get(line).push(t);
    }
    let last,previous,blank=false;
    const result=[],binary=["+","-","*","/","="];
    for(let i=0;i<lines.length;i++){
      const tokens=byLine.get(i);
      if(!tokens){blank=true;continue;}
      const first=tokens[0];
      if(blank&&result.length)result.push("");
      blank=false;
      const continuation=last&&(binary.includes(last.v)||I.words.includes(last.v));
      const depth=first.depth+(continuation?1:0);
      let text="",prev,unary=false;
      for(const t of tokens){
        const v=t.v,p=prev?.v;
        const sign=["+","-"].includes(v)&&(!prev||binary.includes(p)||prev.close||p===",");
        const tight=t.kind!=="comment"&&(".,;)]}".includes(v)||p==="."||prev?.close||unary||
          (["(","{"].includes(v)&&prev?.kind==="id"&&!I.words.includes(p)&&p!=="返回")||v==="[");
        if(prev&&!tight)text+=t.kind==="comment"?"  ":" ";
        if(v===","&&!prev&&result.length&&previous?.kind!=="comment"&&result.at(-1)){
          result[result.length-1]+=",";
          continue;
        }
        text+=v;
        if(t.kind!=="comment")last=t;
        prev=previous=t;unary=sign;
      }
      if(text)result.push("    ".repeat(Math.min(depth,48))+text.trimEnd());
    }
    return result.join("\n")+(a.source.endsWith("\n")?"\n":"");
  }
  function rewrite(a,action,{from=0,to=from,name=""}={}){
    const {source,globals,symbols,ast}=a;
    const token=a.tokenAt(from),s=token?.symbol;
    const owner=a.ownerAt(from);
    const snippet=n=>source.slice(n.start,n.end);
    const isTaken=k=>globals.has(k)||owner?.children.has(k);
    const getName=()=>{
      name=name.trim();
      if(!I.lexeme(name)||G.reserved(name)||["main","返回",...I.words].includes(name))fail("请输入可用的中文或字母名称");
      if(isTaken(name)||action!=="rename"&&symbols.some(s=>s.name===name))fail("这个名字已被占用");
      return name;
    };
    const selected=()=>{
      while(from<to&&/\s/.test(source[from]))from++;
      while(to>from&&/\s/.test(source[to-1]))to--;
      return source.slice(from,to);
    };
    const declaration=s=>{
      let end=s.decl.end,start=s.from;
      const left=lineStart(source,start);
      if(!source.slice(left,start).trim())start=left;
      if(source[end]==="\n"||source[end]===";")end++;
      return edit(start,end,"");
    };
    switch(action){
      case "format":return [edit(0,source.length,format(a))];
      case "rename":{
        if(!s||s.name==="main")fail("先选择已声明的名称");
        if(name===s.name)return [];
        getName();
        if(s.parent?.children.has(name)||s.refs.some(r=>a.ownerAt(r.from)?.children.has(name)))fail("新名字会遮蔽另一个声明");
        if(s.role==="公开属性"&&["实体","基准","占位"].includes(name))fail("这个名称有固定的装配含义");
        if(s.role==="参数"&&s.parent.decl.proto&&s.parent.decl.body.kind==="record"&&
          s.parent.decl.body.args.some(x=>x.key===name))fail("与这个原型的公开属性同名");
        return [s,...s.refs].map(r=>edit(r.from,r.to,name));
      }
      case "named":{
        const call=ast.map(x=>x.n).filter(n=>n.kind==="call"&&n.explicit&&n.start<=from&&n.end>=to)
          .sort((u,v)=>u.end-u.start-(v.end-v.start))[0];
        const sig=call&&a.signature(call.name);
        if(!sig||sig.variadic)fail("请选择带固定参数的函数调用");
        const changes=call.args.flatMap(({key,start},i)=>key||!sig.params[i]?[]:[edit(start,start,sig.params[i].key+"=")]);
        if(!changes.length)fail("这个调用没有位置参数");
        return changes;
      }
      case "inline":{
        if(!s||s.role==="公开属性"||s.decl.fn||!s.decl.body||s.name==="main"||!s.refs.length)fail("先选择一个被引用的变量");
        const body=s.decl.body;
        if(s.refs.length>1&&["item","group"].includes(a.symbolType(s).kind))fail("多处引用会生成重复实体，保留共享声明更合适");
        for(const ref of s.refs)for(const dep of s.deps)if(a.resolve(dep.name,a.ownerAt(ref.from),ref.from)!==dep)
          fail("目标作用域里有重名变量");
        const insert=["binary","sign"].includes(body.kind)?"("+snippet(body)+")":snippet(body);
        return [declaration(s),...s.refs.map(r=>edit(r.from,r.to,insert))];
      }
      case "variable":case "parameter":{
        const text=selected();
        if(!text)fail(action==="variable"?"请先选择一段表达式":"请先选择固定数值");
        getName();
        const item=ast.find(({n})=>n.start===from&&n.end===to);
        if(!item)fail("请选择完整表达式");
        const replacement=edit(from,to,name);
        if(action==="parameter"){
          if(!["number","sign"].includes(item.n.kind))fail("请选择一个数值");
          if(owner?.decl.fn){
            const close=a.tokens[a.at(owner.from).i+1]?.match;
            if(!close||from<=close.to)fail("请选择定义体内的数值");
            const prefix=owner.decl.params.length&&!/,\s*$/.test(source.slice(owner.from,close.from))?", ":"";
            return [edit(close.from,close.from,prefix+name+"="+text),replacement];
          }
        }
        const block=owner?.decl.fn&&source.slice(owner.from,owner.decl.body.start).includes("返回");
        if(owner?.decl.fn&&!block){
          const body=owner.decl.body;
          if(from<body.start)fail("请在函数体中选择表达式");
          const result=source.slice(body.start,from)+name+source.slice(to,body.end);
          return [edit(body.start,body.end,"{\n    "+name+" = "+text+"\n    返回("+result+")\n}")];
        }
        const before=block?(owner.decl.locals.values().next().value?.start??source.lastIndexOf("返回",item.context.decl.body.start)):owner.from;
        return [edit(before,before,name+" = "+text+"\n"+indent(source,before)),replacement];
      }
      case "function":case "component":{
        const text=selected();getName();
        if(!text)fail("请选择完整表达式，或一组连续的声明");
        const components=action==="component";
        const range=symbols.filter(s=>s.from>=from&&s.decl.end<=to&&s.role!=="参数"&&!s.decl.fn&&s.parent===(owner?.decl.fn?owner:null));
        const expr=ast.find(({n})=>n.start===from&&n.end===to);
        if(!expr&&(!range.length||range[0].from!==from||range.at(-1).decl.end!==to))fail("选择范围应从第一个声明的名字开始，到最后一个表达式结束");
        const result=range.at(-1);
        const usedOutside=r=>r.from<from||r.to>to;
        if(range.slice(0,-1).some(s=>s.refs.some(usedOutside)))fail("中间变量仍在外部使用，请把相关声明一起选中");
        const free=symbols.filter(s=>!range.includes(s)&&!s.decl.fn&&s.refs.some(r=>!usedOutside(r)&&!r.key&&!r.member));
        const params=free.map(s=>s.name).join(", ");
        if(components&&free.some(s=>s.parent))fail("构件引用了局部值，请改用提取函数传入这些值");
        const signature=name+(components?"{}":"("+params+")");
        const call=name+(components?"":"("+params+")");
        if(expr&&components&&!["group","item"].includes(a.symbolType(expr.context).kind))
          fail("提取构件需要物件或物件组");
        let definition;
        if(expr)definition=signature+" = "+(expr.n.kind==="attributes"&&!expr.n.base?"("+text+")":text);
        else{
          const output=result.name==="main"?snippet(result.decl.body):result.name;
          const body=(result.name==="main"?source.slice(from,result.from).trimEnd():text)
            .split("\n").map(line=>"    "+line).join("\n");
          definition=signature+" = {\n"+(body.trim()?body+"\n":"")+"    返回("+output+")\n}";
        }
        return [edit(from,to,expr?call:result.name+" = "+call),edit(source.length,source.length,"\n\n"+definition)];
      }
      default:fail("没有这项重构");
    }
  }
  function refactor(a,action,options){
    const changes=rewrite(a,action,options),source=apply(a.source,changes);
    if(source===a.source)return [];
    // Validate as one transaction. Never replace the document with a failed edit.
    const next=G.compile(source,a.model?.seed??1);
    if(a.model){
      const same=m=>JSON.stringify([m.parts.map(({source,root,...part})=>part),m.contacts]);
      if(same(a.model)!==same(next))fail("重构会改变成品或连接关系，已保留原文");
    }
    return changes;
  }
  Object.assign(I,{refactor,apply,format});
})();
