/* Source-aware tools shared by the inspector and the inline formula editor. */
(() => {
  "use strict";
  const G=GuestLang;
  const isColor=n=>n.kind==="call"&&Object.hasOwn(G.colors,n.name);
  const isLiteral=n=>n.kind==="number"||isColor(n);
  function paints({label,parent}){
    if(/瓦/.test(label)||parent==="瓦片")return ["赤陶","松绿","海蓝","石灰","胡桃"];
    if(/树|灌木|土/.test(parent))return ["青草","鼠尾草","松绿"];
    if(parent==="花")return ["蜂蜜","玫瑰","雪白","丁香","赤陶"];
    if(parent==="木板"||parent==="柱")return ["蜜木","胡桃","奶油","鼠尾草","雪白"];
    if(parent==="砖"||parent==="石头")return ["赤陶","奶油","胡桃","石灰"];
    return ["蜜木","奶油","松绿","海蓝","赤陶","胡桃"];
  }
  // Only expose design choices that belong to the active relation. The
  // component recipes remain intact and editable in the source view.
  function controlsFor(result,selected){
    const fields=fieldsFor(result,selected);
    let node=result.roots[selected];
    if(!node)return [];
    const parts=result.parts.filter(p=>p.root===node.start);
    // Follow the carrier through named steps. Edit the original literals,
    // without making the author declare a second set of global parameters.
    if(parts.some(p=>p.slab)&&parts.some(p=>p.infill)&&!fields.length){
      const knobs=[];
      function add(n,label,limits){
        if(n&&isLiteral(n))knobs.push({n,key:"part."+n.start,label,limits,parent:"木板",role:limits?label:"颜色"});
      }
      let step=node;
      while(step?.kind==="call"){
        const def=result.defs.get(step.name);
        if(def?.params.length)break;
        if(step.name==="填充"&&step.args[1].name==="染色")add(step.args[1].args[1],"板色");
        if(step.name==="合脊")add(step.args[1],"升高",[75,175,25]);
        if(step.name==="木板"){
          add(step.args[0],"宽度",[400,550,25]);
          add(step.args[2],"进深",[300,450,25]);
        }
        step=def?def.body:step.args[0];
      }
      if(knobs.length)return knobs;
    }
    // Keep the starter cottage's window bays, roof pitch and timber proportions
    // within the range designed for this recipe. Hand-written values stay exact.
    if(node.name==="小屋"&&parts.some(p=>p.slope)&&parts.some(p=>p.edge!==undefined)){
      const sizes={宽度:[400,550,25],进深:[300,450,25],升高:[125,175,25],板宽:[25,45,5]};
      for(const f of fields)if(Object.hasOwn(sizes,f.label))f.limits=sizes[f.label];
    }
    while(["摆放","移动","旋转","缩放"].includes(node.name))node=node.args[0];
    if(node.name==="自动排列"){
      if(node.args[1].name==="窗")for(const f of fields){
        if(f.label==="离地高度")f.limits=[50,150,25];
        if(f.label==="数量")f.windowCount=Math.min(4,parts.findLast(p=>p.name==="窗")?.capacity||4);
      }
      return fields.filter(f=>(["数量","离地高度"].includes(f.role||f.label)&&
        (node.args.slice(2).includes(f.n)||f.parent==="引用参数"))||
        (["摆放","移动","旋转","缩放"].includes(f.parent)&&f.n.start>node.end));
    }
    return fields.filter(f=>{
      if(["窗","门"].includes(f.parent))return f.label==="颜色";
      if(["瓦片","砖"].includes(f.parent))return f.label==="颜色";
      if(["多边框","围框"].includes(f.parent)&&f.label==="梁厚")return false;
      if(f.role==="区域"&&f.regionCount===1)return false;
      if(f.parent==="合脊"&&f.label==="出檐")return false;
      return true;
    });
  }
  const removable=new Set(["摆放","移动","缩放","旋转","镜像","锚定","染色","一排","阵列","散布","环绕","沿线","弯曲","裁切","开孔","合脊","平铺","填充"]);
  const detachable=new Set(["粘合","对齐","自动排列","跨接","前","后","左","右","上","下","种植","上四角","下四角"]);
  function unwrap(n,raw){
    if(detachable.has(n.name))return "组合("+raw(n.args[0])+", "+raw(n.args[1])+")";
    if(n.name==="固定")return "组合("+n.args.map(raw).join(", ")+")";
    if(removable.has(n.name))return raw(n.args[0]);
  }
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
    if(n.name==="平铺")return "平铺"+describe(n.args[1]);
    if(detachable.has(n.name))return describe(child)+" · "+n.name+describe(n.args[1]);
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
  function grid({label,role,n,parent,regionCount,limits,windowCount}){
    const hint=label+" "+(role||"");
    const spec=(min,max,step,factor,unit)=>({
      min,max,step,factor,unit,
      snap:value=>Math.min(max,Math.max(min,min+step*Math.round((value*factor-min)/step))),
      value:tick=>Number((tick/factor).toFixed(4))
    });
    if(limits)return spec(...limits,100," cm");
    if(windowCount)return spec(1,windowCount,1,1," 扇");
    if(/朝外/.test(hint))return spec(0,1,1,1,"");
    if(/边数/.test(hint))return spec(3,12,1,1," 边");
    if(/区域/.test(hint))return spec(0,regionCount||64,1,1,"");
    if(/离地高度/.test(hint))return spec(0,300,25,100," cm");
    if(/起拱|出檐|底高|内缩/.test(hint))return spec(0,300,25,100," cm");
    if(/升高/.test(hint))return spec(75,225,25,100," cm");
    if(/转角|左右转|抬头|侧倾|角度/.test(hint))return spec(-180,180,15,1,"°");
    if(parent==="自动排列"&&label==="数量")return spec(1,6,1,1," 件");
    if(/数量|株数|行数|列数|个数|件数/.test(hint))return spec(1,32,1,1," 件");
    if(/倍率|大小/.test(hint)||parent==="缩放")return spec(50,180,10,100,"%");
    if(/左右|前后|横偏移|横距|纵距|高差|偏移|间距|行距|列距/.test(hint)||["摆放","移动"].includes(parent)||role==="高度")return spec(-1000,1000,25,100," cm");
    if(/板宽/.test(hint))return spec(20,50,5,100," cm");
    if(/厚|粗细|褶深|直径/.test(hint)||["瓦片","玻璃","砖"].includes(parent)||parent==="木板"&&label==="高")return spec(5,300,5,100," cm");
    if(/拱高/.test(hint))return spec(0,300,5,100," cm");
    return spec(n.value<0?-1000:25,1200,25,100," cm");
  }
  function stockRecipe(name){
    const {fields,defaults}=G.materials.get(name);
    const values=defaults.map((value,i)=>{
      if(i===fields.length-1)return G.swatches[value];
      if(name==="门"&&i===1)return 2;
      const scale=grid({label:fields[i],parent:name,n:{value}});
      return scale.value(scale.snap(value));
    });
    return name+"("+values.join(", ")+")";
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
  Object.assign(G,{fieldsFor,controlsFor,paints,grid,describe,labels,isColor,isLiteral,appendCall,format,fillCall,removable,detachable,unwrap,stockRecipe});
})();
