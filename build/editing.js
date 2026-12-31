/* Source-aware tools shared by the inspector and the inline formula editor. */
(() => {
  "use strict";
  const G=GuestLang;
  const isColor=n=>n.kind==="call"&&Object.hasOwn(G.colors,n.name);
  const isLiteral=n=>n.kind==="number"||isColor(n);
  function fillCall(node,result){
    let found;
    const seen=new Set();
    function visit(n,scope){
      if(found)return;
      if(n.name==="填充"){found=n;return;}
      const d=n.kind==="call"&&!scope?.params.includes(n.name)&&result.defs.get(n.name);
      if(d&&!seen.has(d)){
        seen.add(d);
        visit(d.body,d);
      }
      n.args?.forEach(a=>visit(a,scope));
    }
    visit(node);
    return found;
  }
  function labels(n,result){
    if(n.name==="缩放"&&n.args.length===2)return ["物","整体倍率"];
    return G.materials.get(n.name)?.fields||G.ops.get(n.name)?.fields||result.defs.get(n.name)?.params||[];
  }
  function describe(n){
    if(!n)return "空白";
    if(n.kind==="group")return describe(n.args[0]);
    if(n.kind!=="call")return "表达式";
    const child=n.args[0];
    if(!child)return n.name;
    if(n.name==="填充")return describe(n.args[1])+"填充 · "+describe(child);
    if(n.name==="摆放")return "摆放"+describe(child);
    if(["移动","缩放","旋转","镜像","锚定","染色"].includes(n.name))return describe(child);
    if(["一排","环绕","散布","沿线","阵列"].includes(n.name)){
      const color=child.args?.find(isColor);
      return n.name+(n.name==="一排"?"":" · ")+describe(child)+(color?"（"+color.name+"）":"");
    }
    if(["组合","固定"].includes(n.name))return n.name+" · "+n.args.slice(0,2).map(describe).join("、")+(n.args.length>2?"…":"");
    return n.name;
  }

  // Follow free names through functions, but never treat their local parameters
  // as global references, nor every literal inside a function as a control.
  function fieldsFor(result,selected){
    const local=[],globals=new Map(),seen=new Set();
    // A user parameter such as n can stand for a count, an angle, or a size.
    // Follow direct argument forwarding, keeping the author's own display name.
    const roles=new Map();
    function parameterRoles(def){
      if(roles.has(def))return roles.get(def);
      const found=new Map();
      roles.set(def,found);
      G.walk(def.body,n=>{
        if(n.kind!=="call"||!n.args.length)return;
        const callee=result.defs.get(n.name);
        const names=labels(n,result);
        n.args.forEach((a,i)=>{
          if(a.kind!=="call"||!def.params.includes(a.name)||found.has(a.name))return;
          const role=callee?parameterRoles(callee).get(names[i]):names[i];
          if(role)found.set(a.name,role);
        });
      });
      return found;
    }
    function collect(n,path,label,parent,scope,role){
      if(isLiteral(n)){
        if(!scope)local.push({n,key:path,parent,label:label||"数值",role});
        return;
      }
      const d=n.kind==="call"&&!scope?.params.includes(n.name)&&result.defs.get(n.name);
      if(d&&!seen.has(d)){
        seen.add(d);
        if(isLiteral(d.body))globals.set(d,{key:d.name,n:d.body,label:d.name,parent:"引用参数",role:role||label});
        else collect(d.body,null,null,null,d,role||label);
      }
      const stock=parent==="填充"&&label==="板";
      const names=stock&&n.name==="木板"?["板长","板厚","板宽","颜色"]:
        stock&&n.name==="玻璃"?[null,null,"厚度","颜色"]:labels(n,result);
      n.args?.forEach((child,i)=>{
        if(names[i]===null||n.name==="填充"&&n.args[1].name==="玻璃"&&i===2)return;
        collect(child,path+"."+i,names[i]||label,n.kind==="call"?n.name:parent,scope,
          d?parameterRoles(d).get(names[i]):names[i]||role);
      });
    }
    const root=result.roots[selected];
    if(!root)return [];
    collect(root,"main."+selected);
    const refs=[...result.defs.values()].filter(d=>globals.has(d)).map(d=>globals.get(d));
    const fields=refs.concat(local);
    for(const f of fields)if(f.role==="区域"){
      f.regionCount=result.parts.find(p=>p.root===root.start&&p.infill)?.infill.count;
    }
    return fields;
  }

  // All sliders operate in integer display units. Converting to source units
  // happens only on a user edit, so code-only precision survives a tab switch.
  function grid({label,role,n,parent,regionCount}){
    const hint=label+" "+(role||"");
    const spec=(min,max,step,factor,unit)=>({
      min,max,step,factor,unit,
      snap:value=>Math.min(max,Math.max(min,min+step*Math.round((value*factor-min)/step))),
      value:tick=>Number((tick/factor).toFixed(4))
    });
    if(/朝外/.test(hint))return spec(0,1,1,1,"");
    if(/边数/.test(hint))return spec(3,64,1,1," 边");
    if(/区域/.test(hint))return spec(0,regionCount||64,1,1,"");
    if(/起拱/.test(hint))return spec(0,600,5,100," cm");
    if(/转角|左右转|抬头|侧倾|角度/.test(hint))return spec(-180,180,15,1,"°");
    if(/数量|株数|行数|列数|个数|件数/.test(hint))return spec(1,64,1,1," 件");
    if(/倍率|大小/.test(hint)||parent==="缩放")return spec(10,300,5,100,"%");
    if(/左右|前后|横偏移|横距|纵距|高差|偏移|间距|行距|列距/.test(hint)||["摆放","移动"].includes(parent)||role==="高度")return spec(-1000,1000,5,100," cm");
    if(/厚|粗细|褶深|直径/.test(hint)||["瓦片","玻璃","砖"].includes(parent)||parent==="木板"&&label==="高")return spec(1,300,1,100," cm");
    if(/底高|内缩|拱高/.test(hint))return spec(0,300,5,100," cm");
    return spec(n.value<0?-1000:5,1200,5,100," cm");
  }

  // Insert the separator at the end of the previous argument, before any
  // trailing comments. Whitespace before the closing bracket belongs to it.
  function appendCall(result,text){
    const {source,body,roots}=result;
    if(roots!==body.args||!/[)）]/.test(source[body.end-1])){
      return G.patch(source,[[body,"组合(\n  "+source.slice(body.start,body.end)+",\n  "+text+"\n)"]]);
    }
    const last=roots.at(-1);
    const end=last?.end??body.start+source.slice(body.start,body.end).search(/[（(]/)+1;
    const suffix=source.slice(end,body.end-1);
    const comments=suffix.match(/\/\/[^\n]*|#[^\n]*/g)||[];
    const sep=(last?",":"")+(comments.length?" "+comments.join("\n  "):"");
    return G.patch(source,[[{start:end,end:body.end-1},sep+"\n  "+text+"\n"]]);
  }

  function format(source){
    const {defs}=G.parse(source);
    const str=n=>source.slice(n.start,n.end);
    function print(n,level){
      const text=str(n);
      if(n.kind==="number"||/#|\/\//.test(text))return text;
      if(n.kind==="group")return "("+print(n.args[0],level)+")";
      if(n.kind==="op"){
        if(n.args.length===1)return n.name+print(n.args[0],level);
        return n.args.map(a=>print(a,level)).join(" "+n.name+" ");
      }
      if(!n.args.length)return n.name+(/[（(]/.test(text)?"()":"");
      const args=n.args.map(a=>print(a,level+1));
      const inline=n.name+"("+args.join(", ")+")";
      if(!inline.includes("\n")&&inline.length<54&&!(["组合","固定"].includes(n.name)&&args.length>1))return inline;
      const pad="  ".repeat(level);
      return n.name+"(\n"+pad+"  "+args.join(",\n"+pad+"  ")+"\n"+pad+")";
    }
    const edits=[];
    for(const d of defs.values()){
      const head=source.slice(d.start,d.body.start);
      const before=head.includes("=")||head.includes("＝");
      const prefix=before?d.name+(d.params.length||/[（(]/.test(head)?"("+d.params.join(", ")+")":"")+" = ":"";
      if(!/#|\/\//.test(head))edits.push([d,prefix+print(d.body,0)]);
    }
    // Handle legacy line-leading commas without moving comment text.
    const formatted=G.patch(source,edits);
    return formatted.split("\n").reduce((lines,line)=>{
      const prev=lines.at(-1);
      if(/^\s*[,，]/.test(line)&&prev&&!/#|\/\//.test(prev)){
        lines[lines.length-1]=prev.trimEnd()+",";
        const rest=line.replace(/^(\s*)[,，]\s*/,"$1");
        if(rest.trim())lines.push(rest);
      }else lines.push(line);
      return lines;
    },[]).join("\n");
  }
  Object.assign(G,{fieldsFor,grid,describe,labels,isColor,isLiteral,appendCall,format,fillCall});
})();
