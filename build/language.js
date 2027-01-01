/* Guest 0.4. Standalone grammar, UTF-16 source spans, no host evaluation. */
(() => {
  "use strict";
  class Diagnostic extends Error {
    constructor(source, at, message) {
      super(message);
      this.name = "Diagnostic";
      this.at = at;
      const lines = source.slice(0, at).split("\n");
      this.line = lines.length;
      this.column = lines.at(-1).length + 1;
    }
  }
  const words = new Set(["在","沿","铺","贴"]);
  const punctuation = {"，":",","（":"(","）":")","。":".","．":".","＝":"=","＋":"+","－":"-","×":"*","÷":"/","；":";","｛":"{","｝":"}","［":"[","］":"]","【":"[","】":"]"};
  const prec = new Map([["+",2],["-",2],["*",3],["/",3],...[...words].map(k=>[k,1])]);
  const isID = s => /^[\p{L}_][\p{L}\p{N}_]*$/u.test(s);
  function parse(source) {
    const fail = (at,text) => { throw new Diagnostic(source,at,text); };
    if(typeof source!=="string" || source.length>32000) fail(0,"源码上限为 32,000 字");
    const tokens=[];
    const delimiters=[];
    const pattern=/[ \t\r]+|\/\/[^\n]*|#[^\n]*|\d+(?:\.\d+)?|\.\d+|[\p{L}_][\p{L}\p{N}_]*|./gsu;
    for(const m of source.matchAll(pattern)){
      const raw=m[0], start=m.index;
      if(/^[ \t\r#]|^\/\//.test(raw))continue;
      let value=Object.hasOwn(punctuation,raw)?punctuation[raw]:raw;
      if(value==="("||value==="{")delimiters.push(value);
      if(value===")"||value==="}"){
        if(delimiters.pop()!==(value===")"?"(":"{"))fail(start,"括号不匹配 "+value);
      }
      if(value==="\n"){
        const last=tokens.at(-1)?.value;
        if(delimiters.at(-1)==="("||last==="="||prec.has(last))continue;
        value=";";
      }
      tokens.push({value,start,end:start+raw.length});
    }
    tokens.push({value:"",start:source.length,end:source.length});
    let pos=0;
    const peek=(i=0)=>tokens[pos+i], at=x=>peek().value===x;
    const take=()=>tokens[pos++];
    const need=x=>{
      if(!at(x))fail(peek().start,"这里需要 “"+x+"”");
      return take();
    };
    const skip=()=>{while(at(";"))take();};
    const identifier=()=>{
      const t=peek();
      if(!isID(t.value)||words.has(t.value)||t.value==="返回")fail(t.start,"这里需要一个名称");
      return take();
    };
    function list(read){
      need("(");
      const items=[];
      while(!at(")")){
        items.push(read());
        if(!at(","))break;
        take();
      }
      need(")");
      return items;
    }
    // The same entries form either a reusable set or a layer of overrides.
    // A bare expression imports another set, never a positional argument.
    function attributes(level,base){
      const atBrace=need("{").start,args=[],seen=new Set();
      skip();
      while(!at("}")){
        const start=peek().start;
        let key;
        if(isID(peek().value)&&peek(1).value==="="){
          key=identifier().value;need("=");
          if(seen.has(key))fail(start,"重复的属性 "+key);
          seen.add(key);
        }
        args.push({key,start,expr:expression(level+1)});
        if(!at("}")&&!at(","))need(";");
        skip();
        if(at(",")){take();skip();}
      }
      return {kind:"attributes",base,at:atBrace,start:base?.start??atBrace,args,end:need("}").end};
    }
    function expression(level=0,min=0){
      if(level>72)fail(peek().start,"表达式嵌套过深");
      let node;
      const {value,start}=peek();
      if(at("{")){
        node=attributes(level);
      }else if(at("(")){
        take();
        const inner=expression(level+1);
        node={kind:"group",inner,start,end:need(")").end};
      }else if(at("+")||at("-")){
        take();
        const inner=expression(level+1,4);
        node={kind:"sign",op:value,inner,start,end:inner.end};
      }else if(/^[\d.]/.test(value)&&Number.isFinite(Number(value))){
        node={kind:"number",start,end:take().end,value:Number(value)};
      }else {
        const id=identifier(), explicit=at("(");
        let named=false;
        const args=explicit?list(()=>{
          const argStart=peek().start;
          let key;
          if(isID(peek().value)&&peek(1)?.value==="="){
            key=identifier().value;need("=");named=true;
          }else if(named)fail(argStart,"位置参数应写在具名参数之前");
          return {key,start:argStart,expr:expression(level+1)};
        }):[];
        node={kind:"call",start,name:id.value,explicit,args,end:tokens[pos-1].end};
      }
      let chain=0;
      while(at(".")||at("[")||at("{")||prec.get(peek().value)>min){
        if(++chain>96)fail(start,"表达式过长，请为中间结果命名");
        if(at("{")){
          node=attributes(level,node);
        }else if(at("[")){
          const bracket=take();
          let offset=0;
          if(!at("]")){
            if(!at("+")&&!at("-"))fail(peek().start,"相对位置请写 []、[+1] 或 [-1]，不使用固定下标");
            const sign=take().value==="-"?-1:1,amount=peek();
            if(!/^\d+$/.test(amount.value)||!Number.isSafeInteger(Number(amount.value)))
              fail(amount.start,"位置偏移需要整数");
            offset=sign*Number(take().value);
          }
          node={kind:"each",base:node,start,at:bracket.start,offset,end:need("]").end};
        }else if(at(".")){
          take();
          const key=identifier();
          node={kind:"field",start,at:key.start,base:node,key:key.value,end:key.end};
        }else{
          const op=take(), right=expression(level+1,prec.get(op.value));
          if(words.has(op.value)&&[node,right].some(n=>n.kind==="binary"&&prec.get(n.op)<=2))
            fail(op.start,"空间词两侧的组合、扣除或其他空间声明请加括号");
          node={kind:"binary",op:op.value,at:op.start,start,left:node,right,end:right.end};
        }
      }
      return node;
    }
    // An export name labels an expression. It does not introduce a local
    // binding, so an export may use the same name as an existing local.
    function record(){
      const start=need("{").start,args=[],keys=new Set();
      skip();
      while(!at("}")){
        const {value:key,start}=identifier();
        if(keys.has(key))fail(start,"重复的公开属性 "+key);
        keys.add(key);need("=");
        args.push({key,start,expr:expression()});
        if(at(","))take();
        else if(!at("}"))need(";");
        skip();
      }
      if(!args.length)fail(start,"请声明至少一个公开属性");
      return {kind:"record",start,args,end:need("}").end};
    }
    function binding(local=false){
      const {value:name,start}=identifier(), proto=at("{"),fn=proto||at("(");
      if(local&&fn)fail(start,"局部定义只能绑定结果");
      const locals=new Map(), names=new Set();
      let optional=false;
      const params=proto?attributes(0).args.map(({key,expr,start})=>{
        if(!key)fail(start,"物品原型需要 属性名=默认值");
        return {name:key,start,fallback:expr};
      }):fn?list(()=>{
        const t=identifier();
        if(names.has(t.value))fail(t.start,"参数重名 "+t.value);
        names.add(t.value);
        let fallback;
        if(at("=")){take();fallback=expression();optional=true;}
        else if(optional)fail(t.start,"有默认值的参数放在最后");
        return {name:t.value,start:t.start,fallback};
      }):[];
      if(proto)for(const p of params)names.add(p.name);
      need("=");
      let body;
      if(fn&&at("{")){
        take();skip();
        while(!at("返回")){
          if(at("}")||at(""))fail(peek().start,"函数需要 返回(结果)");
          const d=binding(true);
          if(names.has(d.name))fail(d.start,"局部名字重复 "+d.name);
          names.add(d.name);locals.set(d.name,d);
          need(";");skip();
        }
        take();
        if(at("{"))body=record();
        else {need("(");body=expression();need(")");}
        skip();need("}");
      }else body=expression();
      return {name,start,fn,proto,params,locals,body,end:tokens[pos-1].end};
    }
    const defs=new Map();
    skip();
    while(!at("")){
      const d=binding();
      if(defs.has(d.name))fail(d.start,"重复定义 "+d.name);
      if(d.name==="main"&&d.fn)fail(d.start,"用 main = 成品 指定入口");
      defs.set(d.name,d);
      if(!at("")&&!at(";"))fail(peek().start,"声明之间需要换行，空间词两侧请留空格");
      skip();
    }
    return {source,defs,fail,tokens};
  }

  function walk(n,visit){
    if(!n)return;
    visit(n);
    if(n.args)for(const {expr} of n.args)walk(expr,visit);
    for(const child of [n.inner,n.base,n.left,n.right])if(child)walk(child,visit);
  }
  function patch(source,edits){
    let stop=source.length;
    for(const [{start,end},text] of edits.slice().sort(([a],[b])=>b.start-a.start)){
      if(start<0||end>stop||end<start)throw Error("重叠的源码修改");
      source=source.slice(0,start)+text+source.slice(end);stop=start;
    }
    return source;
  }
  window.GuestLang={version:"0.4",v1:window.GuestLang,Diagnostic,parse,walk,patch};
})();
