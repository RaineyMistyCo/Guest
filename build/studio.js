(() => {
  "use strict";
  const G=GuestLang,S=G.store;
  const $=id=>document.getElementById(id);
  const element=(tag,text,cls)=>{
    const el=document.createElement(tag);
    if(text!==undefined)el.textContent=text;
    if(cls)el.className=cls;
    return el;
  };
  function button(text,action,cls){
    const el=element("button",text,cls);
    el.type="button"; el.onclick=action;return el;
  }
  function row(...items){
    const r=element("div",undefined,"row spread");
    r.append(...items);return r;
  }
  let timer;
  function tell(text) {
    $("notice").textContent=text;$("notice").hidden=false;
    clearTimeout(timer);
    timer=setTimeout(()=>$("notice").hidden=true,3000);
  }
  if(location.hostname.endsWith(".cn.raineymisty.com"))$("hall").href="https://cn.raineymisty.com/";
  let viewer;
  try {viewer=G.viewer($("scene"));} catch(e) {
    $("tips").textContent="预览需要 WebGL 2，仍可编辑源码";
    $("tips").style.display="block";
    console.warn(e);
  }
  const source=$("source");
  function fullSource(){
    $("folded").hidden=true;$("text").hidden=false;
    $("folded").replaceChildren();
    $("fold").textContent="折叠函数";
    $("fold").setAttribute("aria-pressed","false");
  }
  const incoming=S.incoming();
  let project=S.read("draft",null);
  if(!S.valid(project))project=S.example("杏子小屋");
  let result,error,selected=0,code=false,bubbles=false,fields=[],queued,drag,test,dirty=false;
  dirty=project.source!==G.examples[project.name]&&!library().some(p=>
    p.id===project.id&&p.source===project.source&&p.seed===project.seed&&p.name===project.name);
  const undo=[],redo=[],marked=new Set(),locks=new Set();
  const snapshot=()=>({...project,selected});
  const current=()=>result?.roots[selected];
  let preview=null,layer="all";
  function setLayer(name){
    if(layer===name)return;
    layer=name;
    for(const b of $("layers").children)b.setAttribute("aria-pressed",b.dataset.layer===layer);
    viewer?.layer(layer);
  }
  for(const b of $("layers").children)b.onclick=()=>{
    stopTest();
    setLayer(b.dataset.layer);
  };
  const round=v=>Math.round(v*1000)/1000;
  const raw=node=>project.source.slice(node.start,node.end);
  const cut=(node,text)=>G.patch(project.source,[[node,text]]);
  const drawChips=G.chipEditor({button,element,modal,tell,showCode:reveal,
    edit:(text,index)=>{locks.clear();marked.clear();replace(text,index);}});
  function buttons(){
    $("undo").disabled=!undo.length;
    $("redo").disabled=!redo.length;
    $("place").disabled=!!error||!result?.parts.length;
    for(const id of ["random","seed","test","group","fill"])$(id).disabled=!!error||!result?.parts.length;
  }
  function remember(s=snapshot()){
    undo.push(s);if(undo.length>80)undo.shift();
    redo.length=0;
    buttons();
  }
  function saveDraft(){
    const ok=S.write("draft",project);
    $("saved").textContent=ok?"草稿已存":"仅本次有效";
    if(!ok)tell("本地存储不可用，请导出作品");
  }
  function cursor(){
    const text=source.value.slice(0,source.selectionStart).split("\n");
    $("cursor").textContent="行 "+text.length+"  列 "+(text.at(-1).length+1)+"  ·  输入后自动编译";
    const word=text.at(-1).match(/[\p{L}_][\p{L}\p{N}_]*$/u)?.[0]||"";
    const choices=[...G.ops.keys(),...G.materials.keys(),...G.swatches,...(result?.defs.keys()||[])];
    $("suggestions").replaceChildren();
    if(!word||!code)return;
    for(const name of choices.filter(k=>k.startsWith(word)&&k!=="main").slice(0,6)){
      const insert=()=>{
        const at=source.selectionStart-word.length;
        const brackets=!G.swatches.includes(name)&&!["(","（"].includes(source.value[source.selectionEnd]);
        source.setRangeText(name+(brackets?"()":""),at,source.selectionEnd,"end");
        const next=at+name.length+(brackets?1:0);
        source.setSelectionRange(next,next);
        source.focus();
        source.oninput();
      };
      $("suggestions").append(button(name,insert));
    }
    const fields=G.ops.get(word)?.fields||G.materials.get(word)?.fields||result?.defs.get(word)?.params;
    if(fields)$("cursor").textContent+="　"+word+"("+fields.join(", ")+")";
  }
  function coloredSource(text,badAt){
    const content=document.createDocumentFragment();
    for(const match of text.matchAll(/\/\/[^\n]*|#[^\n]*|[\p{L}_][\p{L}\p{N}_]*|[\d.]+|./gsu)){
      const word=match[0];
      const cls=badAt===match.index?"bad":/^(#|\/\/)/.test(word)?"comment":
        G.swatches.includes(word)?"color":G.reserved(word)?"function":/^[\d.]/.test(word)?"number":"";
      content.append(cls?element("span",word,cls):document.createTextNode(word));
    }
    content.normalize();
    return content;
  }
  function highlight(){
    const layer=$("highlight");
    layer.replaceChildren(coloredSource(source.value,error?.at));
    layer.scrollTo(source.scrollLeft,source.scrollTop);
  }
  function lines(){
    highlight();
    $("lines").textContent=source.value.split("\n").map((_,i)=>i+1).join("\n");
    $("lines").scrollTop=source.scrollTop;
    cursor();
  }
  function message(e) {
    error=e;
    if(code)highlight();
    $("status").className=e?"error":"";
    $("status").textContent=e?
      "行 "+(e.line||1)+" · 列 "+(e.column||1)+"　"+e.message+"（预览保留上次结果）":
      "✓ 已生成　"+result.parts.length+" 件物质　·　"+result.box.size.map(v=>Math.round(v*100)).join(" × ")+" cm";
    buttons();
  }
  const part=$("part");
  const slices=[
    ["立柱",p=>p.upright],["坡板",p=>p.slope],["填充板",p=>p.infill],
    ["门",p=>p.name==="门"],["窗",p=>p.name==="窗"],["瓦片",p=>p.name==="瓦片"]
  ];
  // Keep the complete compilation for editing, saving and island placement.
  // Only the viewer receives the isolated definition or material selection.
  function showPart(fit){
    if(!viewer||!result)return;
    const last=part.value;
    part.replaceChildren(new Option("整个作品",""));
    if(code||bubbles){
      for(const d of result.defs.values()){
        if(d.name==="main"||d.params.length||d.body.kind!=="call"||G.isColor(d.body)||d.body.name==="取点")continue;
        part.add(new Option(d.name,d.name));
      }
      for(const [name,match] of slices)if(result.parts.some(match))part.add(new Option("仅"+name,"."+name));
    }
    $("partView").hidden=part.length===1;
    part.value=last;
    let pieces=result.parts;
    if(part.value){
      try{
        const slice=slices.find(([key])=>"."+key===part.value);
        pieces=slice?pieces.filter(slice[1]):G.compile(result.source,result.seed,new Map(),part.value).parts;
        if(!pieces.length)throw Error("部件为空");
      }catch(e){part.value="";pieces=result.parts;tell(e.message);}
    }else part.value="";
    $("partCount").textContent=part.value?pieces.length+" 件":"";
    $("test").disabled=!!part.value||!!error||!result.parts.length;
    $("layers").hidden=!!part.value||!pieces.some(p=>p.infill);
    if($("layers").hidden)setLayer("all");
    viewer.set(pieces,part.value?null:current()?.start??null,fit||last!==part.value);
  }
  part.onchange=()=>{stopTest();showPart(true);};
  function render(fit=false,updateUI=true) {
    clearTimeout(queued);
    stopTest();
    preview=null;
    const previous=result;
    try {result=G.compile(project.source,project.seed);}
    catch(e){message(e); return false;}
    if((code||bubbles)&&previous){
      const size=Math.max(1,...previous.box.size),now=Math.max(1,...result.box.size);
      if(now/size>1.5||size/now>1.5||result.box.center.some((v,i)=>Math.abs(v-previous.box.center[i])>size))fit=true;
    }
    selected=Math.min(selected,Math.max(0,result.roots.length-1));
    $("seed").textContent="种子 "+project.seed+" ↻";
    message(null);
    showPart(fit);
    if(updateUI)visual();
    return true;
  }
  function sync(){
    if(source.value!==project.source){fullSource();source.value=project.source;}
    $("title").value=project.name;
    lines();
  }
  function replace(text,index=selected,opts={}){
    if(error)return;
    stopTest();
    try {G.compile(text,project.seed);}
    catch(e){tell(e.message);sync();visual();return false;}
    remember();
    project.source=text;selected=index;
    sync();render(opts.fit);
    saveDraft();
    dirty=true;
    return true;
  }
  function restore(from,to){
    if(!from.length)return;
    to.push(snapshot());
    const {selected:i,...prev}=from.pop();
    project=prev;selected=i;marked.clear();locks.clear();
    sync();if(!render())tab(true);saveDraft();dirty=true;
  }
  function tab(active,showChips=false){
    if(preview)render();
    drawChips.close();
    if(!active)fullSource();
    code=active;bubbles=showChips;
    showPart(false);
    $("editor").hidden=!code;
    $("formulas").hidden=!bubbles;
    $("controls").hidden=code||bubbles;
    $("visual").setAttribute("aria-pressed",!active&&!bubbles);
    $("chips").setAttribute("aria-pressed",bubbles);
    $("code").setAttribute("aria-pressed",active);
    if(code)lines();
    else if(!error)visual();
  }
  function reveal(node){
    fullSource();
    tab(true);
    source.focus();
    const start=node?.start??error?.at??0;
    source.setSelectionRange(start,node?.end??start+1);
    source.scrollTop=Math.max(0,(source.value.slice(0,start).split("\n").length-3)*24);
    source.scrollLeft=0;
  }
  $("undo").onclick=()=>restore(undo,redo);
  $("redo").onclick=()=>restore(redo,undo);
  $("visual").onclick=()=>{if(render())tab(false);else reveal();};
  $("code").onclick=()=>tab(true);
  $("chips").onclick=()=>{if(render())tab(false,true);else reveal();};
  $("fold").onclick=()=>{
    if(!$("folded").hidden){fullSource();return;}
    if(!render()){reveal();return;}
    $("text").hidden=true;$("folded").hidden=false;
    $("fold").textContent="展开源码";
    $("fold").setAttribute("aria-pressed","true");
    // Preserve every gap (including comments) between editable definitions.
    // Hidden definitions never become placeholder text in the actual source.
    const segments=[];
    let at=0;
    for(const d of result.defs.values()){
      const box=element("details"),summary=element("summary");
      const input=element("textarea");
      input.setAttribute("aria-label","编辑定义 "+d.name);
      input.value=project.source.slice(d.start,d.end);input.spellcheck=false;
      input.rows=Math.min(12,input.value.split("\n").length+1);
      const title=()=>{
        const first=input.value.split(/[=＝\n]/)[0].trim();
        summary.textContent=first.slice(0,40)+(input.value.length>first.length?"  …":"");
      };
      title();
      segments.push(project.source.slice(at,d.start),input);
      at=d.end;
      input.oninput=()=>{
        const next=segments.map(v=>typeof v==="string"?v:v.value).join("");
        if(next.length>32000){tell("源码限 32,000 字");fullSource();return;}
        title();
        source.value=next;
        source.oninput();
      };
      box.append(summary,input);box.open=d.name==="main";
      $("folded").append(box);
    }
    segments.push(project.source.slice(at));
    $("suggestions").replaceChildren();
    $("cursor").textContent="展开任意定义即可编辑 · 输入后自动编译";
  };
  $("format").onclick=()=>{
    if(!render()){reveal();return;}
    const text=G.format(project.source);
    if(text!==project.source)replace(text);
    tell("已整理代码");
  };
  $("run").onclick=()=>render(true);
  $("status").onclick=()=>{if(error)reveal();};
  $("title").oninput=()=>{project.name=$("title").value;dirty=true;saveDraft();};
  $("title").onchange=()=>{$("title").value=project.name=project.name.trim()||"未命名";saveDraft();};
  source.oninput=()=>{
    remember();project.source=source.value;dirty=true;
    lines();marked.clear();locks.clear();saveDraft();
    clearTimeout(queued);
    queued=setTimeout(()=>render(),180);
  };
  source.onscroll=()=>{
    $("lines").scrollTop=source.scrollTop;
    $("highlight").scrollTo(source.scrollLeft,source.scrollTop);
  };
  source.onkeyup=source.onclick=cursor;
  source.onkeydown=e=>{
    if(e.isComposing)return;
    if(e.key==="Enter"&&!e.ctrlKey&&!e.metaKey){
      const before=source.value.slice(0,source.selectionStart).split("\n").at(-1);
      const indent=before.match(/^\s*/)[0]+(/[（(]\s*$/.test(before)?"  ":"");
      e.preventDefault();source.setRangeText("\n"+indent,source.selectionStart,source.selectionEnd,"end");source.oninput();
    }
    if(e.key==="Tab"&&!e.shiftKey){
      e.preventDefault();source.setRangeText("  ",source.selectionStart,source.selectionEnd,"end");source.oninput();
    }
  };
  document.addEventListener("keydown",e=>{
    if(preview&&e.key==="Escape")render();
    if($("dialog").open||e.isComposing||!(e.ctrlKey||e.metaKey))return;
    const k=e.key.toLowerCase();
    if(k==="s"){e.preventDefault();save();}
    if(k==="enter"){e.preventDefault();render(true);}
    if(k==="f"&&e.shiftKey){e.preventDefault();$("format").click();}
    if(k==="z"||k==="y"){
      e.preventDefault();$(k==="y"||e.shiftKey?"redo":"undo").click();
    }
  });

  // Only rewrite the affected span. New siblings are appended inside main.
  function add(text,prefix=""){
    if(!render()){reveal();return;}
    const change=G.appendCall(result,text);
    if(replace(prefix+change,result.roots.length,{fit:true})){
      marked.clear();locks.clear();tab(false,bubbles);
      $("outline").scrollTop=$("outline").scrollHeight;
      $("controls").scrollTop=0;
    }
  }
  function remove(nodes){
    const keep=result.roots.filter(n=>!nodes.includes(n));
    return cut(result.body,"组合(\n  "+keep.map(raw).join(",\n  ")+"\n)");
  }
  function move(node,x,y,z,angle=0){
    const offset=[x,y,z,angle].map(round);
    if(node.name==="摆放"&&node.args.length===5&&node.args.slice(1).every(a=>a.kind==="number")){
      return G.patch(project.source,node.args.slice(1).flatMap((a,i)=>{
        if(!offset[i])return [];
        const step=i===3?15:.25;
        return [[a,String(Math.round((a.value+offset[i])/step)*step)]];
      }));
    }
    return cut(node,"摆放("+raw(node)+", "+offset.join(", ")+")");
  }
  function select(i){
    if(preview)render();
    selected=i;
    viewer?.select(current()?.start??null);
    if(code)reveal(current());
    visual();
    if(!code&&!bubbles){
      const controls=$("controls");
      controls.scrollTop=controls.clientHeight<380?Math.max(0,$("inspector").getBoundingClientRect().top-controls.getBoundingClientRect().top+controls.scrollTop-40):0;
    }
  }
  function visual(){
    if(code)return;
    if(bubbles){drawChips(result);return;}
    const outline=$("outline"), scroll=outline.scrollTop;
    outline.replaceChildren();
    if(!result.roots.length)outline.append(element("p","从下方选一件物质，就可以开始搭建。"));
    result.roots.forEach((n,i)=>{
      const entry=element("div",undefined,"item");
      const check=element("input");
      check.type="checkbox";check.checked=marked.has(i);
      check.setAttribute("aria-label","加入组合 "+(i+1));
      check.onchange=()=>{
        if(check.checked)marked.add(i);else marked.delete(i);
        if(preview)render();
      };
      const b=button((i+1)+"　"+G.describe(n),()=>select(i));
      b.title=raw(n);
      b.setAttribute("aria-pressed",i===selected);
      b.append(element("small",result.parts.filter(p=>p.root===n.start).length+" 件"));
      entry.append(check,b);outline.append(entry);
    });
    outline.scrollTop=scroll;
    inspector();
  }
  const editable=G.isLiteral;
  function inspector(){
    const panel=$("inspector"),node=current();
    panel.replaceChildren();
    $("fill").hidden=!node;
    fields=G.controlsFor(result,selected);
    if(!node)return;
    const actions=row(button("连接",()=>relations(node),"connect"),button("操作",()=>operations(node)),button("源码",()=>reveal(node)),
      button("移除",()=>{marked.clear();replace(remove([node]),selected-1<0?0:selected-1);}));
    actions.classList.add("section");
    panel.append(actions);
    const wrappers=element("div",undefined,"wrappers");
    for(let n=node;n?.args?.length&&(G.removable.has(n.name)||G.detachable.has(n.name)||n.name==="固定");n=n.args[0]){
      const name=n.name;
      const label=(G.detachable.has(name)||name==="固定"?"解除":"移除")+name;
      const undoOp=button(name+" ×",()=>{
        let text=G.unwrap(n,raw);
        if((G.detachable.has(name)||name==="固定")&&n===node&&result.body!==node)
          text=text.slice(3,-1);
        if(replace(cut(n,text),selected,{fit:true})){locks.clear();marked.clear();visual();}
      });
      undoOp.title=label+"，保留物件";undoOp.setAttribute("aria-label",label);
      wrappers.append(undoOp);
      if(G.detachable.has(name)||name==="固定"&&n.args.length>1)break;
    }
    if(wrappers.childElementCount)panel.append(wrappers);
    const boards=result.parts.filter(p=>p.root===node.start&&p.infill);
    const shell=result.parts.some(p=>p.root===node.start&&p.edge!==undefined);
    const wall=boards.length>0&&!shell&&!boards.some(p=>p.bay!==undefined);
    $("fill").hidden=!!boards.length&&!boards.some(p=>p.infill.count>1);
    if(shell||wall)actions.querySelector(".connect").hidden=true;
    if(boards.length){
      const info=row(element("small","自动裁切 · "+boards.length+" 块板"));
      const call=G.fillCall(node,result);
      if(call)info.append(button("查看填充",()=>reveal(call)));
      panel.append(info);
    }
    let section;
    for(const f of fields){
      if(section!==f.parent){
        const title=element("h4",f.parent==="引用参数"?G.describe(node):f.parent||"数值","field-group");
        if(f.parent==="引用参数")title.title="修改共用变量会更新所有引用处";
        panel.append(title);
      }
      section=f.parent;
      panel.append(field(f));
    }
    const extra=row();
    if(!fields.length)panel.append(element("p","可在场景中拖动位置。"));
    for(const [label,call,tail] of [["移动","摆放","0, 0, 0, 0"],["缩放","缩放","1"],["环绕","环绕","6, 2, 1"],["排开","一排","3, 1"]]){
      if(!node.args?.length||!wrappers.querySelector('[aria-label="移除'+call+'"]'))
        extra.append(button(label,()=>replace(cut(node,call+"("+raw(node)+", "+tail+")"),selected,{fit:true})));
    }
    extra.classList.add("group");
    if(!shell&&!wall)panel.append(extra);
  }

  // The temporary model never writes to the draft or the island. Confirmation
  // commits one ordinary language expression, including for multiple roots.
  $("fill").onclick=()=>{
    if(!render())return;
    const nodes=marked.size?result.roots.filter((_,i)=>marked.has(i)):[current()];
    const first=nodes[0],panel=$("inspector");
    if(!first)return;
    const frame=nodes.length===1?raw(first):"固定(\n    "+nodes.map(raw).join(",\n    ")+"\n  )";
    const rest=result.roots.filter(n=>n===first||!nodes.includes(n));
    const index=rest.indexOf(first);
    const existing=nodes.length===1&&G.fillCall(first,result);
    const multi=result.parts.some(p=>p.root===first.start&&p.infill?.count>1);
    if(existing&&(!multi||first.name!=="填充")){
      reveal(existing);
      tell("这里已有填充，选中的表达式控制铺板方式");
      return;
    }
    setLayer("all");
    const box=element("div",undefined,"fillChooser");
    const info=element("div");info.id="fillInfo";info.role="status";
    const area=element("select");area.setAttribute("aria-label","填充区域");
    const cancel=button("取消",()=>render());
    const accept=button("确认填充",()=>{
      if(!preview?.source)return;
      const next=preview.source;
      marked.clear();locks.clear();
      replace(next,index);
    },"accent");
    let angle=0,material="木板",width=.3;
    const build=region=>{
      const stock=material==="木板"?"木板(4, 0.1, "+width+", 蜜木)":"玻璃(1, 1, 0.06, 海蓝)";
      const base=existing&&!region&&first.args.length<5&&!G.fillCall(first.args[0],result)?raw(first.args[0]):frame;
      const call="填充("+base+", "+stock+", "+angle+", "+region+")";
      return nodes.length===1?cut(first,call):cut(result.body,"组合(\n  "+rest.map(n=>n===first?call:raw(n)).join(",\n  ")+"\n)");
    };
    function update(){
      const region=+area.value;
      const source=build(region);
      try{
        const model=G.compile(source,project.seed),root=model.roots[index].start;
        const boards=model.parts.filter(p=>p.root===root&&p.infill&&(!region||p.infill.id===region));
        const count=boards[0].infill.count;
        if(!area.length){
          area.append(new Option("全部区域","0"));
          for(let i=1;i<=count;i++)area.append(new Option("区域 "+i,i));
        }
        area.parentElement.hidden=count===1;
        info.className="";
        const faces=boards[0].bay===undefined?count:new Set(boards.map(p=>p.bay)).size;
        info.textContent=faces+" 个闭合面 · 预览 "+boards.length+" 块"+material+(count>1?"，点画面中的板可单选区域。":"");
        accept.disabled=false;
        preview={source,pick:p=>{
          if(p?.root!==root||!p.infill||count===1)return;
          area.value=region===p.infill.id?"0":String(p.infill.id);update();
        }};
        viewer?.set(model.parts,root);
      }catch(e){
        info.textContent=e.message;info.className="error";
        preview={};accept.disabled=true;
        viewer?.set(result.parts,first.start);
      }
    }
    function options(label,values,chosen,onchange){
      const group=row(element("span",label));
      for(const [text,value] of values){
        const b=button(text,()=>{
          for(const child of group.querySelectorAll("button"))child.setAttribute("aria-pressed",child===b);
          onchange(value);update();
        });
        b.setAttribute("aria-pressed",chosen===value);group.append(b);
      }
      return group;
    }
    const direction=options("方向",[["竖铺",0],["斜铺",45],["横铺",90]],0,v=>angle=v);
    const widths=options("板宽",[["20 cm",.2],["30 cm",.3],["40 cm",.4]],width,v=>width=v);
    const materials=options("材料",[["逐块木板","木板"],["整面玻璃","玻璃"]],material,v=>{
      material=v;direction.hidden=widths.hidden=v==="玻璃";
    });
    area.onchange=update;
    if(existing){
      const count=result.parts.find(p=>p.root===first.start&&p.infill).infill.count;
      const used=new Set(result.parts.filter(p=>p.root===first.start&&p.infill).map(p=>p.infill.id));
      area.append(new Option("全部区域","0"));
      for(let i=1;i<=count;i++)area.append(new Option("区域 "+i,i));
      area.value=String(Array.from({length:count},(_,i)=>i+1).find(id=>!used.has(id))||1);
    }
    box.append(element("strong","填充框架"),info,materials,widths,direction,row(element("span","范围"),area),row(cancel,accept));
    panel.replaceChildren(box);
    update();
    $("controls").scrollTop=panel.offsetTop-panel.parentElement.offsetTop;
  };
  function relations(node){
    const content=modal("空间关系");
    const choices=element("div",undefined,"choices");
    const settings=element("div",undefined,"settings");
    const report=element("p");report.role="status";
    const submit=button("应用",()=>{
      if(!candidate)return;
      $("dialog").close();
      marked.clear();locks.clear();
      replace(candidate.text,candidate.index,{fit:true});
    },"accent");
    const pieces=n=>result.parts.filter(p=>p.root===n.start);
    const children=pieces(node),single=children.length===1?children[0].name:null;
    const windowPiece=single==="窗",door=single==="门";
    const others=result.roots.map((r,i)=>[String(i),(i+1)+"　"+G.describe(r)]).filter(([i])=>{
      if(+i===selected)return false;
      if(!windowPiece&&!door)return true;
      const target=pieces(result.roots[i]);
      return target.some(p=>p.infill)||target.length===1&&["木板","砖"].includes(target[0].name);
    });
    let candidate,recipe;
    let quantity;
    const check=()=>{
      candidate=null;
      try{
        const {call,used=[selected]}=recipe();
        if(new Set(used).size!==used.length)throw Error("请为每一面选择不同的物件");
        const keep=result.roots.filter((_,i)=>i===used[0]||!used.includes(i));
        const index=keep.indexOf(result.roots[used[0]]);
        const text=used.length===1?cut(node,call):cut(result.body,"组合(\n  "+keep.map((p,i)=>index===i?call:raw(p)).join(",\n  ")+"\n)");
        const model=G.compile(text,project.seed);
        if(quantity){
          const last=model.parts.findLast(p=>p.root===model.roots[index].start&&p.name==="窗");
          quantity.max=Math.min(4,last?.capacity||4);
        }
        candidate={text,index};
        report.textContent="";
      }catch(e){report.textContent=e.message;}
      report.className=candidate?"":"error";
      submit.disabled=!candidate;
    };
    function dropdown(title,options,initial){
      const s=element("select");s.setAttribute("aria-label",title);
      for(const opt of options){
        const [value,text]=Array.isArray(opt)?opt:[opt,opt];
        s.append(new Option(text,value));
      }
      if(initial!==undefined)s.value=initial;
      s.onchange=check;
      settings.append(row(element("span",title),s));
      return ()=>s.value;
    }
    function scale(title,min,max,step,value,unit=" cm"){
      const s=element("input"),output=element("output");
      s.type="range";Object.assign(s,{min,max,step,value});
      s.setAttribute("aria-label",title);
      if(windowPiece&&title==="数量")quantity=s;
      const sync=()=>output.textContent=s.value+unit;
      s.oninput=()=>{sync();check();};sync();
      settings.append(row(element("span",title),s,output));
      return ()=>unit===" cm"?+s.value/100:+s.value;
    }
    const item=node.name==="摆放"&&(!node.args[4]||node.args[4].value===0)?raw(node.args[0]):raw(node);
    function show(mode){
      for(const b of choices.children)b.setAttribute("aria-pressed",b.textContent===mode);
      settings.replaceChildren();
      if(mode==="合脊"){
        const rise=scale("升高",75,225,25,125);
        recipe=()=>({call:"合脊("+raw(node)+", "+rise()+")"});
      }else if(mode==="平铺"){
        const pick=dropdown("材料",["瓦片","木板","砖"]);
        recipe=()=>({call:"平铺("+raw(node)+", "+pick()+")"});
      }else if(mode==="围合"){
        const walls=["前墙","右墙","后墙","左墙"].map((label,i)=>dropdown(label,others,others[i][0]));
        recipe=()=>{
          const used=[selected,...walls.map(read=>+read())];
          return {call:"围合("+used.map(i=>raw(result.roots[i])).join(", ")+")",used};
        };
      }else{
        const base=others.length===1?()=>others[0][0]:dropdown(mode==="跨接"?"起件":"贴到",others);
        if(others.length===1)settings.append(element("small","连接到 "+G.describe(result.roots[+base()])));
        let args;
        const shellTarget=(door||windowPiece)&&others.some(([i])=>pieces(result.roots[+i]).some(p=>p.slab));
        const direction=shellTarget?dropdown("位置",[
          ...(windowPiece?[["","四周"]]:[]),["前面","正面"],["右端","右侧"],["后面","背面"],["左端","左侧"]
        ]):null;
        if(mode==="粘合"){
          const presets=[["顶面","叠在上面"],["前面","贴在正面"],["前面, 底面","前沿台阶"],
            ["右端","首尾相接"],["底面, 右端, 右端","末端垂直"]];
          const how=door?()=>"前面, 底面":dropdown("接法",presets);
          args=()=>[how()];
        }else if(mode==="对齐"){
          const align=dropdown("对齐",["底面","顶面","左端","右端","居中"]);args=()=>[align()];
        }else if(mode==="跨接"){
          const how=dropdown("连接两端",[["顶面, 顶面","顶部之间"],["右端, 左端","首尾之间"],["居中, 居中","中心之间"]]);
          args=()=>["木板",how()];
        }else{
          const count=scale("数量",1,windowPiece?4:6,1,2,windowPiece?" 扇":" 件");
          const height=scale("离地高度",windowPiece?50:0,windowPiece?150:300,25,100);
          args=()=>[count(),height()];
        }
        recipe=()=>{
          const i=+base(),target=raw(result.roots[i]);
          const child=["粘合","自动排列"].includes(mode)?item:raw(node);
          const params=args();
          if(direction&&direction()&&pieces(result.roots[i]).some(p=>p.slab)){
            if(door)params[0]=direction()+", 底面";
            else params.push(direction());
          }
          return {call:mode+"("+[target,child,...params].join(", ")+")",used:[i,selected]};
        };
      }
      check();
    }
    const modes=[];
    if(others.length){
      if(windowPiece)modes.push("自动排列");
      else if(door)modes.push("粘合");
      else{
        modes.push("粘合","对齐");
        if(["木板","柱","砖"].includes(single))modes.push("跨接");
        else modes.push("自动排列");
      }
    }
    if(children.some(p=>p.slope)||["木板","砖","土","玻璃"].includes(single))modes.push("平铺");
    if(single==="木板"||children.length>1&&!children.some(p=>p.slope)&&children.every(p=>p.edge!==undefined||["木板","柱","砖"].includes(p.name)))modes.push("合脊");
    if(others.length>=4&&single==="木板")modes.push("围合");
    for(const mode of modes){
      const b=button(mode,()=>show(mode));choices.append(b);
    }
    if(!modes.length){
      content.append(element("p",windowPiece||door?"先添加一面墙或一块木板。":"再添加一件物品，就可以连接了。"));
      return;
    }
    if(modes.length===1)$("heading").textContent=windowPiece?"自动排窗":door?"安装门":modes[0];
    else content.append(choices);
    content.append(settings,report,submit);
    show(modes[0]);
    if(windowPiece&&quantity&&!candidate){
      quantity.value=1;quantity.oninput();
    }
  }
  function operations(node){
    const content=modal("零件操作");
    const choices=()=>{
      const div=element("div",undefined,"choices");
      content.append(div);return div;
    };
    const commit=(text,index=selected)=>{
      $("dialog").close();
      if(replace(text,index,{fit:true})){marked.clear();locks.clear();visual();}
    };
    const wrap=(name,args="")=>commit(cut(node,name+"("+raw(node)+args+")"));
    choices().append(button("转 90°",()=>commit(move(node,0,0,0,90))),button("复制",()=>{
      $("dialog").close();add("摆放("+raw(node)+", 0.5, 0, 0.5, 0)");
    }));
    if(result.roots.length>1){
      content.append(element("h3","把选中件贴到另一件上"));
      const target=element("select");
      target.setAttribute("aria-label","选择基准件");
      result.roots.forEach((n,i)=>{
        if(i===selected)return;
        const option=element("option",(i+1)+"　"+G.describe(n));
        option.value=i;
        target.append(option);
      });
      const keep=element("input"),label=element("label");
      keep.type="checkbox";keep.checked=true;
      label.append(keep,"固定连接，试放时一起移动");
      content.append(target,label);
      const sides=choices();
      for(const dir of ["上","下","左","右","前","后","上四角","下四角","种植","原位组合"])sides.append(button(dir,()=>{
        const index=Number(target.value);
        const peer=result.roots[index];
        let call=(dir==="原位组合"?"组合":dir)+"("+raw(peer)+", "+raw(node)+")";
        if(keep.checked&&dir!=="种植")call="固定("+call+")";
        const rest=result.roots.filter(n=>n!==node);
        const text=rest.map(n=>n===peer?call:raw(n)).join(",\n  ");
        commit(cut(result.body,"组合(\n  "+text+"\n)"),rest.indexOf(peer));
      }));
    }
    const advanced=element("details");
    advanced.append(element("summary","更多操作"));
    const ops=choices();
    advanced.append(ops);
    for(const [label,name,args] of [
      ["定位","摆放",", 0, 0, 0, 0"],["三轴旋转","旋转",", 0, 0, 0"],["缩放","缩放",", 1"],
      ["镜像","镜像",""],["锚定","锚定",""],["染色","染色",", 松绿"],
      ["阵列","阵列",", 2, 2, 2, 2"],["沿线","沿线",", 4, 1, 0.3, 0"],["散布","散布",", 8, 4, 4"]
    ])ops.append(button(label,()=>wrap(name,args)));
    const piece=["摆放","移动","旋转"].includes(node.name)?node.args[0]:node;
    if(["木板","玻璃","砖"].includes(piece.name)){
      content.append(element("h3","板材加工"));
      const board=choices();
      const {defaults}=G.materials.get(piece.name);
      const [w,h,d]=defaults.map((v,i)=>piece.args[i]?raw(piece.args[i]):v);
      for(const [name,args] of [["开孔","("+w+")/2, ("+h+")/2"],["裁切","("+w+")/2, "+h+", "+d],["弯曲","0.35"]]){
        board.append(button(name,()=>commit(cut(piece,name+"("+raw(piece)+", "+args+")"))));
      }
    }
    content.append(advanced);
    const def=result.defs.get(node.name);
    if(def){
      content.append(element("h3","只改这一份"));
      content.append(button("展开函数调用",()=>{
        const edits=[];
        G.walk(def.body,child=>{
          const i=def.params.indexOf(child.name);
          if(child.kind==="call"&&i>=0)
            edits.push([{start:child.start-def.body.start,end:child.end-def.body.start},"("+raw(node.args[i])+")"]);
        });
        commit(cut(node,G.patch(raw(def.body),edits)));
      },"accent"));
    }else if(["组合","固定"].includes(node.name)&&node.args.length){
      content.append(element("h3","拆出独立零件"));
      content.append(button("解除分组与固定",()=>{
        const args=node.args.map(raw).join(",\n  ");
        commit(cut(node,node===result.body?"组合("+args+")":args));
      },"accent"));
    }
  }
  function field(f) {
    const {key,n,label}=f;
    const el=element("div",undefined,"field");
    const title=element("span",label);title.title=(f.parent||"全局")+" · "+label;
    el.append(title);
    if(n.kind==="call"||label==="颜色"||f.role==="颜色"){
      const palette=element("div",undefined,"colors");
      const selectedTone=n.name??G.swatches[n.value];
      for(const name of new Set([...G.paints(f),selectedTone])){
        const value=G.colors[name];
        const swatch=button("",()=>replace(cut(n,name)),"swatch");
        swatch.title=name;swatch.setAttribute("aria-label",name);
        swatch.style.background=value;
        swatch.setAttribute("aria-pressed",name===(n.name??G.swatches[n.value]));
        palette.append(swatch);
      }
      el.append(palette);
    }else{
      const scale=G.grid(f);
      const range=element("input"),value=element("output");
      range.type="range";
      range.min=scale.min;range.max=scale.max;range.step=scale.step;
      range.value=scale.snap(n.value);
      range.setAttribute("aria-label",label);
      const display=()=>{
        value.textContent=f.role==="区域"&&range.value==="0"?"全部":range.value+scale.unit;
        range.setAttribute("aria-valuetext",value.textContent);
      };
      display();
      if(Math.abs(scale.value(+range.value)-n.value)>1e-7){
        value.textContent="≈"+value.textContent;
        value.title="源码值 "+n.value+"，移动后吸附到档位";
      }
      range.title=scale.min+" – "+scale.max+scale.unit+" · 每档 "+scale.step+scale.unit;
      let original,last=range.value;
      range.oninput=()=>{
        const text=G.patch((original||project).source,[[n,String(scale.value(+range.value))]]);
        try{G.compile(text,project.seed);}catch(e){range.value=last;tell(e.message);return;}
        if(!original){original=snapshot();remember(original);}
        last=range.value;display();
        project.source=text;dirty=true;sync();render(false,false);
      };
      range.onchange=range.onblur=()=>{
        if(!original)return;
        const focused=document.activeElement===range;
        const index=fields.indexOf(f);
        original=null;saveDraft();render();
        if(focused)$("inspector").querySelectorAll(".field")[index]?.querySelector("input[type=range]")?.focus({preventScroll:true});
      };
      const ruler=element("div",undefined,"ruler");
      const ticks=Math.max(1,(scale.max-scale.min)/scale.step);
      range.disabled=scale.max===scale.min;
      ruler.style.setProperty("--tick",100/(ticks>36?ticks/5:ticks)+"%");
      ruler.append(range);
      el.append(ruler,value);
    }
    const lock=element("input");
    lock.type="checkbox";lock.className="lock";lock.checked=locks.has(key);
    lock.setAttribute("aria-label","锁定 "+label);
    lock.title="随机变化时锁定"+label;
    lock.onchange=()=>lock.checked?locks.add(key):locks.delete(key);
    el.append(lock);
    return el;
  }
  $("group").onclick=()=>{
    const nodes=result.roots.filter((_,i)=>marked.has(i));
    if(!nodes.length)nodes.push(current());
    const content=modal("组合成函数");
    const title=element("input");
    title.maxLength=24;
    title.placeholder="函数名，例如花架";
    title.setAttribute("aria-label","函数名");
    const settings=element("div");
    const fields=[];
    function inspect(n,host,label){
      if(editable(n)){
        if(fields.length>=100)return;
        const line=element("label"),check=element("input"),key=element("input");
        check.type="checkbox";
        key.placeholder="参数名";
        key.maxLength=24;
        key.value=(label||"参数")+(fields.length+1);
        key.disabled=true;
        check.onchange=()=>key.disabled=!check.checked;
        line.append(check,element("span",(host||"")+" · "+(label||"数值")+" = "+raw(n)),key);
        settings.append(line);fields.push({n,check,key});
        return;
      }
      const names=G.labels(n,result);
      n.args?.forEach((child,i)=>inspect(child,n.name,names?.[i]));
    }
    nodes.forEach(n=>inspect(n));
    const status=element("p");
    content.append(title,element("p","选中 "+nodes.length+" 项。勾选希望以后能调整的值，可以直接改参数名。"),settings,status,
      button("创建函数",()=>{
        const key=title.value.trim();
        const args=fields.filter(f=>f.check.checked);
        const names=args.map(f=>f.key.value.trim());
        const all=[key,...names];
        if(new Set(all).size!==all.length||all.some(k=>!/^[_\p{L}][_\p{L}\p{N}]*$/u.test(k)||result.defs.has(k)||G.reserved(k))){
          status.textContent="请为函数和参数使用不同的未占用名称";return;
        }
        const remaining=result.roots.filter(n=>!nodes.includes(n));
        const chunks=nodes.map(n=>G.patch(raw(n),args.filter(f=>f.n.start>=n.start&&f.n.end<=n.end)
          .map(f=>[{start:f.n.start-n.start,end:f.n.end-n.start},f.key.value.trim()])));
        const prefix=key+"("+names.join(", ")+") = 组合(\n  "+chunks.join(",\n  ")+"\n)\n";
        const call=key+"("+args.map(f=>raw(f.n)).join(", ")+")";
        const body="组合(\n  "+[...remaining.map(raw),call].join(",\n  ")+"\n)";
        $("dialog").close();marked.clear();locks.clear();
        replace(prefix+cut(result.body,body),remaining.length);
      },"accent"));
    title.focus();
  };
  const randomSeed=()=>Math.floor(Math.random()*999999);
  $("seed").onclick=()=>{
    if(!render())return;
    const seed=randomSeed();
    try{G.compile(project.source,seed);}catch(e){tell(e.message);return;}
    remember();project.seed=seed;dirty=true;render();saveDraft();
    tell("随机函数已使用新种子");
  };
  $("random").onclick=()=>{
    if(!render())return;
    for(let attempt=0;attempt<12;attempt++){
      const edits=[];
      for(const f of G.controlsFor(result,selected)){
        const {key,n,label}=f;
        if(locks.has(key))continue;
        if(n.kind==="call"||label==="颜色"||f.role==="颜色"){
          const palette=G.paints(f);
          edits.push([n,palette[Math.floor(Math.random()*palette.length)]]);
        }
        else if(!/左右|高度|前后|朝外|转角|厚|底高|偏移|区域/.test(label)&&n.value){
          const value=n.value*(.78+Math.random()*.46);
          const grid=G.grid(f);
          edits.push([n,String(grid.value(grid.snap(value)))]);
        }
      }
      if(!edits.length){tell("选中含尺寸或颜色的部分，或解锁参数");return;}
      const text=G.patch(project.source,edits);
      try{G.compile(text,project.seed);}catch{continue;}
      replace(text,selected,{fit:true});return;
    }
    tell("没有找到符合当前尺寸的变化");
  };

  if(viewer){
    $("home").onclick=viewer.frame;
    $("top").onclick=viewer.top;
    $("minus").onclick=()=>viewer.zoom(.8);
    $("plus").onclick=()=>viewer.zoom(1.25);
    viewer.events.select=part=>{
      if($("part").value)return;
      if(preview){preview.pick?.(part);return;}
      if(!part||error||test)return;
      select(result.roots.findIndex(n=>n.start===part.root));
      if(!code)$("outline").querySelector('[aria-pressed=true]')?.scrollIntoView({block:"nearest"});
    };
    viewer.events.canMove=part=>{
      if(!part||code||error||test||preview||layer!=="all"||part.root!==current()?.start)return false;
      return true;
    };
    viewer.events.drag=(delta,e)=>{
      if(!drag)drag={node:current(),before:snapshot()};
      const step=.25;
      const x=round(Math.round(delta.x/step)*step),z=round(Math.round(delta.z/step)*step);
      viewer.set(result.parts.map(p=>p.root===drag.node.start?G.transform([p],G.shift(x,0,z))[0]:p),drag.node.start);
      drag.x=x;drag.z=z;
    };
    viewer.events.end=()=>{
      if(!drag)return;
      if(project.source===drag.before.source)replace(move(drag.node,drag.x,0,drag.z));
      drag=null;render();
    };
  }

  // A reversible vertical drop test with per-part bounding boxes and rigid groups.
  function stopTest(){
    if(!test)return;
    cancelAnimationFrame(test.frame);
    test=null;
    $("test").textContent="▷ 试放";
    $("test").setAttribute("aria-pressed","false");
    if(result)viewer?.set(result.parts,current()?.start);
  }
  $("test").onclick=()=>{
    if(test){stopTest();return;}
    if(!render()||!viewer)return;
    setLayer("all");
    if(result.parts.length>320){tell("试放限 320 件物质");return;}
    const groups=new Map();
    result.parts.forEach((p,i)=>{
      const key=p.joint||-i;
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(p);
    });
    const bodies=[...groups.values()].map(parts=>({parts,box:G.bounds(parts),dy:0,
      fixed:parts.some(p=>p.anchor||p.planted),shapes:parts.map(p=>G.bounds([p]))}));
    bodies.sort((a,b)=>Number(b.fixed)-Number(a.fixed)||a.box.min[1]-b.box.min[1]);
    const settled=[];
    for(const body of bodies){
      if(!body.fixed) {
        let space=Math.max(0,body.box.min[1]);
        for(const a of body.shapes)for(const b of settled){
          if(a.min[0]>=b.max[0]||a.max[0]<=b.min[0]||a.min[2]>=b.max[2]||a.max[2]<=b.min[2])continue;
          const gap=a.min[1]-b.max[1];
          if(gap>=-1e-6)space=Math.min(space,Math.max(0,gap));
        }
        body.dy=space;
      }
      for(const box of body.shapes){box.max[1]-=body.dy;settled.push(box);}
    }
    $("test").textContent="■ 还原";
    $("test").setAttribute("aria-pressed","true");
    tell("垂直落地测试 · 不写入作品");
    const start=performance.now();
    test={};
    function tick(now){
      const distance=4.9*((now-start)/1000)**2;
      viewer.set(bodies.flatMap(b=>G.transform(b.parts,G.shift(0,-Math.min(distance,b.dy),0))));
      if(bodies.some(b=>b.dy>distance))test.frame=requestAnimationFrame(tick);
    }
    test.frame=requestAnimationFrame(tick);
  };

  // Tiny turntable renders keep the palette faithful to the actual objects.
  let mini,miniScene,miniCamera;
  const icons=new Map();
  function thumbnail(name) {
    if(!viewer)return;
    if(!mini){
      mini=new THREE.WebGLRenderer({alpha:true,antialias:true});
      mini.setSize(112,104,false);
      miniScene=new THREE.Scene();
      const sun=new THREE.DirectionalLight("#fff6de",2.1);
      sun.position.set(-2,4,2);
      miniScene.add(sun,new THREE.HemisphereLight("#fffef6","#ffdec9",2.1));
      miniCamera=new THREE.OrthographicCamera(-1,1,1,-1,.01,60);
    }
    if(!icons.has(name)){
      const {parts,box}=G.compile(name);
      const size=Math.max(...box.size)*.79;
      const [x,y,z]=box.center;
      miniCamera.left=miniCamera.bottom=-size;miniCamera.top=miniCamera.right=size;
      miniCamera.position.set(x+4,y+4,z+7);miniCamera.lookAt(x,y,z);
      miniCamera.updateProjectionMatrix();
      const clear=G.draw(miniScene,parts);
      mini.render(miniScene,miniCamera);
      icons.set(name,mini.domElement.toDataURL());clear();
    }
    const img=element("img");img.alt="";img.src=icons.get(name);return img;
  }
  const frames={"方框":"围框(3, 2.5, 0, 0.15, 胡桃)","尖顶框":"围框(4, 2.5, 1.25, 0.15, 胡桃)","多边框":"多边框(7, 2, 0.15, 胡桃)",
    "四柱架":"上四角(木板(4.5, 0.15, 3.5), 柱(0.25, 2.5, 胡桃))"};
  const categories={"建材":["木板","柱","砖","玻璃","瓦片","窗","门","土"],"框架":Object.keys(frames),"花木":["树","松树","花","灌木","石头"],"物件":["灯","苹果","球","绳","布"]};
  function shelf(name) {
    for(const b of $("categories").children)b.setAttribute("aria-pressed",b.textContent===name);
    $("shelf").replaceChildren();
    for(const key of categories[name]){
      const material=frames[key]||drawChips.recipe(key);
      const b=button(key,()=>{
        const x=result?.parts.length?Math.ceil((result.box.max[0]+G.compile(material).box.size[0]/2+.25)*4)/4:0;
        add("摆放("+material+", "+x+", 0, 0, 0)");
      });
      b.draggable=true;
      b.ondragstart=e=>{
        e.dataTransfer.setData("application/x-guest-expression",key);
        e.dataTransfer.effectAllowed="copy";
      };
      const img=thumbnail(frames[key]||key);
      if(img){img.draggable=false;b.prepend(img);}
      $("shelf").append(b);
    }
  }
  $("scene").ondragover=e=>{
    if(e.dataTransfer.types.includes("application/x-guest-expression"))e.preventDefault();
  };
  $("scene").ondrop=e=>{
    e.preventDefault();
    if(!viewer||!result||error)return;
    const name=e.dataTransfer.getData("application/x-guest-expression");
    if(!G.materials.has(name)&&!result.defs.has(name)&&!Object.hasOwn(frames,name))return;
    const value=Object.hasOwn(frames,name)?frames[name]:drawChips.recipe(name);
    if(!value)return;
    const {x,z}=viewer.ground(e),snap=v=>Math.round(v*4)/4;
    add("摆放("+value+", "+snap(x)+", 0, "+snap(z)+", 0)");
  };
  function modal(title){
    $("heading").textContent=title;
    $("content").replaceChildren();
    if(!$("dialog").open)$("dialog").showModal();
    return $("content");
  }
  $("close").onclick=()=>$("dialog").close();
  function library(){
    return S.read("library",[]).filter(S.valid);
  }
  function save(copy=false) {
    if(!render()){reveal();return;}
    const list=library();
    const next={...project};
    if(copy){next.id=S.id();delete next.placement;next.name=next.name.slice(0,24)+" 副本";}
    if(!S.write("library",[next,...list.filter(p=>p.id!==next.id)])){
      tell("保存失败，存储空间不足，请导出");return;
    }
    project=next;sync();saveDraft();dirty=false;
    tell("已保存到本机作品集");
  }
  function open(next,asCode=false) {
    if(dirty&&!confirm("替换当前草稿？如需保留，请先保存到作品集。"))return;
    $("dialog").close();
    setLayer("all");
    project={...next};
    part.value="";
    selected=0;undo.length=redo.length=0;marked.clear();locks.clear();
    sync();tab(!render(true)||asCode);
    if(asCode){
      fullSource();
      source.setSelectionRange(0,0);
      source.scrollTo(0,0);
      lines();
    }
    saveDraft();dirty=false;
  }
  function exportFile(){
    const a=element("a");
    a.download=project.name+".guest.json";
    a.href=URL.createObjectURL(new Blob([JSON.stringify(project,null,2)],{type:"application/json"}));
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
  function showLibrary(){
    const content=modal("作品集");
    const file=element("input");
    file.type="file";file.accept=".json,application/json";
    file.onchange=async()=>{
      try{
        const input=file.files[0];
        if(!input||input.size>256000)throw Error("文件过大");
        const p=S.upgrade(JSON.parse(await input.text()));
        if(!S.valid(p))throw Error("需要 Guest v1 作品文件");
        G.compile(p.source,p.seed);
        open({name:p.name,source:p.source,seed:p.seed,version:1,id:S.id()});
      }catch(e){alert("无法导入："+e.message);}
    };
    content.append(row(button("另存副本",()=>{$("dialog").close();save(true);}),
      button("导入",()=>file.click()),button("导出",exportFile)));
    function entry(p,saved) {
      const line=row(element("strong",p.name),element("span","","fill"));
      line.classList.add("entry");
      let listing;
      if(!saved&&p.source!==G.examples["空白作品"]){
        listing=element("pre",undefined,"example-source");
        listing.id="example-"+p.name;
        listing.hidden=true;
        const toggle=button("看代码",()=>{
          if(!listing.hasChildNodes())listing.append(coloredSource(p.source));
          listing.hidden=!listing.hidden;
          toggle.textContent=listing.hidden?"看代码":"收起";
          toggle.setAttribute("aria-expanded",String(!listing.hidden));
          if(!listing.hidden&&listing.getBoundingClientRect().bottom>$("dialog").getBoundingClientRect().bottom)
            line.scrollIntoView({block:"start"});
        },"small");
        toggle.setAttribute("aria-expanded","false");
        toggle.setAttribute("aria-controls",listing.id);
        line.append(toggle);
      }
      line.append(button("打开",()=>open(p,listing?.hidden===false),"small"));
      if(p.source!==G.examples["空白作品"])line.append(button("插入",()=>{
        try{
          const def=S.include(project,p);
          $("dialog").close();add(def.name+"()",def.text);
        }catch(e){alert(e.message);}
      },"small"));
      if(saved)line.append(button("删除",()=>{
        if(!confirm("删除作品集中的「"+p.name+"」？岛上的副本不受影响。"))return;
        if(!S.write("library",library().filter(x=>x.id!==p.id)))alert("无法写入本机");
        showLibrary();
      },"small"));
      content.append(line);
      if(listing)content.append(listing);
    }
    content.append(element("h3","从范例开始"));
    for(const name of Object.keys(G.examples))entry(S.example(name),false);
    content.append(element("h3","我保存的函数与作品"));
    const saved=library();
    if(!saved.length)content.append(element("p","点击「保存」留下一个版本。插入时会复制对方的函数定义。"));
    saved.forEach(p=>entry(p,true));
  }
  $("library").onclick=showLibrary;
  $("save").onclick=()=>save();
  $("place").onclick=()=>{
    if(!render()||!result.parts.length)return;
    if(Math.hypot(result.box.size[0],result.box.size[2])>20||result.box.size[1]>18){
      tell("作品超出岛屿范围，试试用缩放缩小作品");return;
    }
    saveDraft();
    location.href=S.link("../index.html",project);
  };
  $("guide").onclick=()=>{
    const content=modal("建造手册");
    content.append(element("p","拖动物件，每格 25 厘米。拖动空白转动视角，滚轮或双指缩放。"),
      element("p","选中一件，点「连接」。点操作旁的 ×，只去掉那一步。"),
      element("p","左侧坐标轴随视角转动。红 X 是宽，绿 Y 是高，蓝 Z 是深。"));
    function section(title){
      const block=element("details");block.append(element("summary",title));content.append(block);return block;
    }
    section("连接与填充").append(
      element("p","两根柱子用「跨接」架板。选窗户后点「连接」，调数量和高度。选木板可以合脊，再用平铺铺瓦。"),
      element("p","从底部添加框架，或勾选同一平面的多根梁，点「填充」。试试作品集的「分格木框」。"),
      element("code","支架 = 一排(柱, 2, 4)\nmain = 平铺(合脊(支架, 1.25), 瓦片)"));
    section("编辑与试放").append(
      element("p","气泡悬停预览，点开编辑。代码可折叠，距离单位为米，角度为度。"),
      element("p","勾选参数可锁定随机变化。试放仅预览垂直落地，不模拟翻倒。"));
    const materials=section("材料与颜色");
    for(const [name,m] of G.materials){
      const args=m.defaults.map((v,i)=>i===m.fields.length-1?G.swatches[v]:v);
      materials.append(element("code",name+"("+args.join(", ")+")　"+m.fields.join(" · ")));
    }
    materials.append(element("p",G.swatches.join("、")));
    const ops=section("全部运算");
    ops.append(element("p","方括号内可省略。位置可用 "+Object.keys(G.anchors).join("、")+"。"));
    for(const [name,m] of G.ops)if(!Object.hasOwn(G.anchors,name))
      ops.append(element("code",name+"("+m.fields.map((s,i)=>i>=m.min&&s!=="…"?"["+s+"]":s).join(", ")+")"));
  };

  sync();tab(!render(true));
  for(const key of Object.keys(categories))$("categories").append(button(key,()=>shelf(key)));
  $("categories").append(button("＋ 作品",showLibrary));
  shelf("建材");
  if(incoming!==undefined){
    if(incoming){
      try{
        G.compile(incoming.source,incoming.seed);
        if(project.source===incoming.source&&project.seed===incoming.seed&&project.name===incoming.name){
          project.placement=incoming.placement;saveDraft();tell("已打开当前草稿");
        }
        else {
          const content=modal("编辑岛上作品");
          content.append(element("p","打开「"+incoming.name+"」的独立副本将替换这里的草稿，岛上不会改变。"),
            button("替换草稿",()=>open(incoming),"accent"),button("保留草稿",()=>$("dialog").close()));
        }
      }catch(e){tell(e.message);}
    }else tell("作品链接无效");
    history.replaceState(null,"",location.pathname+location.search);
  }
})();
