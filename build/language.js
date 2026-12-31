/* Guest 1 — expressions are data. Source ranges are UTF-16 offsets, as in a textarea. */
(() => {
  "use strict";
  class Diagnostic extends Error {
    constructor(source, at, text) {
      super(text);
      this.at = at;
      const lines = source.slice(0, at).split("\n");
      this.line = lines.length;
      this.column = lines.at(-1).length + 1;
    }
  }

  function parse(source) {
    const fail = (at, text) => { throw new Diagnostic(source, at, text); };
    if (typeof source !== "string" || source.length > 32000) fail(0, "源码限 32,000 字");
    const tokens = [];
    const pattern = /[ \t\r]+|\/\/[^\n]*|#[^\n]*|\d+(?:\.\d*)?|\.\d+|[\p{L}_][\p{L}\p{N}_]*|./gsu;
    const map = {"，":",","（":"(","）":")","＝":"=","＋":"+","－":"-","×":"*","÷":"/","；":";"};
    let level = 0;
    for (const m of source.matchAll(pattern)) {
      const text = m[0], start = m.index;
      if (/^[ \t\r#]|^\/\//.test(text)) continue;
      let value = Object.hasOwn(map, text) ? map[text] : text;
      if (value === "(") level++;
      if (value === ")" && --level < 0) fail(start, "多了一个右括号");
      if (value === "\n") {
        if (level || ["=",",","+","-","*","/"].includes(tokens.at(-1)?.value)) continue;
        value = ";";
      }
      tokens.push({value,start,end:start+text.length});
    }
    tokens.push({value:"",start:source.length,end:source.length});
    const defs = new Map();
    let pos = 0;
    const peek = () => tokens[pos];
    function take(value) {
      if (peek().value !== value) fail(peek().start, "这里需要 “"+value+"”");
      return tokens[pos++];
    }
    const prec = {"+":1,"-":1,"*":2,"/":2};
    function expression(depth=0, priority=0) {
      if (depth > 52) fail(peek().start,"表达式嵌套过深");
      const token = peek(), {start,value} = token;
      let node;
      if (/^[\d.]/.test(value) && Number.isFinite(+value)) {
        pos++;
        node = {kind:"number",start,end:token.end,value:+value};
      } else if (/^[\p{L}_]/u.test(value)) {
        pos++;
        const args = [];
        let end = token.end;
        if (peek().value === "(") {
          pos++;
          while (peek().value !== ")") {
            args.push(expression(depth+1));
            if (peek().value !== ",") break;
            pos++;
          }
          end = take(")").end;
        }
        node = {kind:"call",name:value,start,end,args};
      } else if (value === "(") {
        pos++;
        node = {kind:"group",start,args:[expression(depth+1)],end:take(")").end};
      } else if (value === "-" || value === "+") {
        pos++;
        const child = expression(depth+1,3);
        node = child.kind === "number" ?
          {...child,start,value:value==="-" ? -child.value : child.value} :
          {kind:"op",name:value,start,end:child.end,args:[child]};
      } else fail(start,"需要数值、物质或函数");
      let chain=0;
      while (Object.hasOwn(prec,peek().value) && prec[peek().value]>priority) {
        if (++chain>64) fail(start,"计算太长，请拆成几个定义");
        const op = tokens[pos++].value;
        const right = expression(depth+1,prec[op]);
        node = {kind:"op",name:op,start,end:right.end,args:[node,right]};
      }
      return node;
    }
    while (peek().value) {
      if (peek().value === ";") { pos++; continue; }
      let body=expression(), name="main", params=[];
      const start=body.start;
      if (peek().value === "=") {
        if (body.kind!=="call") fail(start,"等号左边需要名称");
        name=body.name;
        for (const p of body.args) {
          if (p.kind!=="call" || p.args.length || params.includes(p.name)) fail(p.start,"参数必须是不同的名字");
          params.push(p.name);
        }
        pos++;
        body=expression();
      }
      if (defs.has(name)) fail(start,"重复定义 "+name);
      if (peek().value && peek().value!==";") fail(peek().start,"定义之间需要换行，参数之间需要逗号");
      defs.set(name,{name,start,params,body,end:body.end});
    }
    if (!defs.has("main")) fail(source.length,"加一行 main = 你的作品");
    if (defs.get("main").params.length) fail(defs.get("main").start,"main 不接受参数");
    return {source,defs,fail};
  }

  function walk(node, visit, depth=0) {
    visit(node,depth);
    for (const arg of node.args || []) walk(arg,visit,depth+1);
  }
  // Apply simultaneous source edits without normalizing comments or whitespace.
  function patch(source, edits) {
    let boundary=source.length;
    for (const [node,text] of edits.slice().sort((a,b)=>b[0].start-a[0].start)) {
      if (node.end>boundary) throw Error("编辑范围重叠");
      source=source.slice(0,node.start)+text+source.slice(node.end);
      boundary=node.start;
    }
    return source;
  }
  window.GuestLang={Diagnostic,parse,walk,patch};
})();
