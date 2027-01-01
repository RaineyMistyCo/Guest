(() => {
  "use strict";
  const G=GuestLang,S=G.store,E=G.editing,I=G.intelligence;
  const $=id=>document.getElementById(id);
  if(location.hostname.endsWith(".cn.raineymisty.com"))$("hall").href="https://cn.raineymisty.com/";
  const entry=$("entry"),status=$("status"),dialog=$("dialog"),pos=$("position");
  const panel=$("panel"),body=$("panelBody"),mode=$("previewMode");
  let view,project,model,displayed,editor,pending,noticeTimer,gesture,handles=[],handle,picking=false;
  let historyTimer,hovering,lastValid,previewing=false,marked="",hints=S.read("ide-hints",true);
  let font=Number(S.read("ide-font",14));
  const current=()=>project?.version===G.version;
  const labelFor=s=>s.decl.fn?s.role:I.label(editor.info.symbolType(s));
  const rowOf=p=>editor.view.state.doc.lineAt(p).number;
  function notice(text){
    clearTimeout(noticeTimer);
    $("notice").textContent=text;$("notice").hidden=false;
    noticeTimer=setTimeout(()=>$("notice").hidden=true,3000);
  }
  function button(parent,text,action,key){
    const b=node("button",text,parent);
    if(key)node("small",key,b);
    b.onclick=action;
    return b;
  }
  try{view=G.viewer($("view"));}
  catch{notice("此设备无法显示 3D 预览，仍可编写和检查源码");}

  function updateStatus(text,level=""){
    status.textContent=text;
    for(const k of ["error","warn","info"])status.toggleAttribute("data-"+k,k===level);
  }
  function display(result,fit=false,temp=false){
    if(!temp){displayed=result;previewing=false;mode.hidden=!picking;}
    const sketch=result.sketch?.length;
    const parts=sketch?E.guides(result):result.parts;
    view?.set(parts,null,fit);marked="";
    $("stats").textContent=result.value?.kind==="attributes"?"属性集 · "+result.value.props.size+" 项":
      sketch?(typeof result.value==="number"?"数值 "+result.value:"草图 · "+sketch+" 项"):
      parts.length+" 件"+(result.contacts?.length?" · "+result.contacts.length+" 处连接":"");
  }
  function paintSelection(s,axes=false){
    if(!view||!current()||previewing||gesture||!model||!s||s.name==="main"){
      if(marked){view?.select(null);view?.axes(null);marked="";}
      return;
    }
    const key=s.from+":"+axes;
    if(marked===key)return;
    const parts=editor.info.selectedParts(s,displayed);
    marked=key;
    view.select(parts.length?new Set(parts):null);
    view.axes(axes?parts[0]:null);
  }
  function preview(item){
    if(!view||!current()||gesture||picking)return;
    if(previewing&&displayed){
      display(displayed);
      if(!item)caret(editor.info,editor.selection,editor.view.hasFocus);
    }
    if(!item||item.text===project.source||item.insert.endsWith("="))return;
    try{
      const result=G.compile(item.text,project.seed,entry.value);
      if(!result.parts.length&&!result.sketch.length)return;
      display(result,!displayed?.parts.length,true);previewing=true;
      mode.textContent="试放 · "+item.label+"　Tab 采用";mode.hidden=false;
    }catch{/* An incomplete candidate never overwrites the last valid view. */}
  }
  function choices(defs){
    const names=[...defs.values()].filter(d=>d.name!=="main"&&!d.params.some(p=>!p.fallback)).map(d=>d.name);
    let name=entry.value;
    if(!names.includes(name))name="main";
    if(!defs.has("main")&&name==="main"&&names.length)name=names.at(-1);
    entry.replaceChildren(new Option("完整作品","main"),...names.map(k=>new Option("单独看 · "+k,k)));
    entry.value=name;
    return name;
  }
  function rebuild(fit=false){
    clearTimeout(pending);
    if(editor.view.composing)return;
    if(previewing)preview(null);
    handles=[];model=null;
    $("place").disabled=$("save").disabled=true;
    let error,partial=false,trace=new Map(),shown;
    try{
      model=current()?G.compile(project.source,project.seed,"main",false,trace):G.compileProject(project);
      const name=choices(current()?model.defs:new Map());
      $("save").disabled=false;
      $("place").disabled=!model.parts.length;
      if(current())handles=E.handles(model);
      shown=name==="main"?model:G.compileProject(project,name);
      display(shown,fit);
    }catch(e){
      error=e;
      if(!model&&current()){
        try{
          const name=choices(G.parse(project.source).defs);
          if(name!=="main"){
            display(G.compile(project.source,project.seed,name,true),fit);partial=true;
          }
        }catch{/* Keep the last valid scene. */}
      }
      if(!partial)$("stats").textContent="预览未更新";
    }
    let diagnostics=[];
    if(current()){
      const info=editor.analyze(project.source,{model,error,trace});
      if(model&&!error)lastValid=info;
      editor.refresh(info);diagnostics=info.diagnostics;
    }
    const problem=diagnostics[0]??shown?.warnings?.[0];
    if(error){
      const via=problem?.path?.length>1?" · "+problem.path.join(" → "):"";
      updateStatus((partial?"仅预览 "+entry.value+" · ":"")+(error.line?"第 "+error.line+" 行 · "+error.column+" 列　":"")+error.message+via,"error");
    }else if(problem)updateStatus(problem.message,problem.severity==="info"?"info":"warn");
    else updateStatus(current()&&!model.defs.has("main")?"可保存草稿 · 写下 main = 成品 后即可放到岛上":
      entry.value==="main"?"已生成":"单独预览 "+entry.value);
    caret(editor.info,editor.selection,editor.view.hasFocus);
  }
  const draftKey=new URLSearchParams(location.search).has("town")?"town-draft":"draft";
  function draft(){
    $("saved").textContent=S.write(draftKey,project)?"已存草稿":"草稿未保存";
  }
  const versions=()=>S.read("ide-versions",[]);
  function remember(p=project){
    if(!p?.id||!p.source.trim()||p.source.length>32000)return;
    const list=versions();
    if(list.find(r=>r.id===p.id)?.source===p.source)return;
    const record={...p,time:Date.now()};
    // Limit total storage across projects as well as individual timelines.
    let count=0,size=0;
    const kept=[record,...list].filter(r=>{
      if(r.id===p.id&&++count>16)return false;
      size+=r.source.length;return size<500000;
    }).slice(0,65);
    if(!S.write("ide-versions",kept))notice("本机空间不足，未写入版本历史");
  }
  function input(text,composing){
    if(model&&model.source===project.source)remember();
    project.source=text;
    if(picking)pickMode(false);
    if(previewing)preview(null);
    gesture=null;model=null;handles=[];
    $("place").disabled=$("save").disabled=true;
    clearTimeout(pending);clearTimeout(historyTimer);
    closePanel(false);
    updateStatus("检查中…");
    if(!composing)settle();
  }
  function settle(){
    draft();
    clearTimeout(pending);pending=setTimeout(()=>rebuild(),155);
    clearTimeout(historyTimer);historyTimer=setTimeout(()=>remember(),3200);
  }
  function open(p){
    clearTimeout(historyTimer);clearTimeout(pending);
    if(project)remember();
    project={...p,source:p.source.replace(/\r\n?/g,"\n")};
    $("title").value=p.name;
    $("place").firstChild.textContent=p.placement?.startsWith("bay:")?"放回小镇 ":"放到岛上 ";
    $("version").textContent=current()?"Guest "+G.version:"旧版作品 · v1";
    entry.value="main";
    pickMode(false);closePanel(false);displayed=model=lastValid=null;handles=[];previewing=false;
    editor.open(project.source,!current());editor.hints(hints);
    view?.set([]);rebuild(true);dialog.close();
  }
  function caret(a,range,focused){
    if(!project||!editor)return;
    const i=range.head,s=a.scopeAt(i),parent=s?.parent??s;
    const row=editor.view.state.doc.lineAt(i);
    handle=handles.find(h=>i>=h.expr.start&&i<=h.expr.end);
    if(!gesture){
      pos.toggleAttribute("data-handle",!!handle);
      pos.textContent=handle?handle.key+" "+handle.target.value+" "+I.unit(handle.key)+"  ↔":row.number+" 行  "+(i-row.from+1)+" 列";
      pos.title=handle?"横向拖动调整，松开写回源码":"光标位置";
    }
    const crumbs=$("crumbs");
    crumbs.replaceChildren();
    button(crumbs,project.name,()=>command("outline"));
    for(const n of parent===s?[s]:[parent,s])if(n){
      node("span","›",crumbs);
      button(crumbs,n.name,()=>editor.goto(n.from,n.to));
    }
    if(!hovering){
      const sym=a.tokenAt(range.from)?.symbol??s;
      paintSelection(focused?sym:null);
    }
  }
  function signature(sig,rect){
    const box=$("signature");
    box.hidden=true;
    if(!sig||!rect||!panel.hidden||gesture||!current())return;
    const paper=$("paper").getBoundingClientRect();
    if(rect.bottom<paper.top||rect.top>paper.bottom)return;
    box.replaceChildren();
    const header=node("div",sig.name+(sig.proto?"{":"("),box);
    sig.params.forEach((p,i)=>{
      if(i)header.append(", ");
      const type=p.key===p.type?"":" "+p.type;
      node(i===sig.active?"strong":"span",p.key+type+(p.initial===undefined?"":" = "+p.initial),header);
    });
    header.append((sig.proto?"}":")")+" → "+sig.returns);
    const p=sig.params[sig.active];
    node("small",[p?.note,p?.unit,p&&(p.required?"必填":"可选"),sig.description].filter(Boolean).join(" · "),box);
    box.hidden=false;
    box.style.left=Math.max(6,Math.min(rect.left-15,innerWidth-box.offsetWidth-8))+"px";
    const y=rect.top-box.offsetHeight-7;
    box.style.top=(y>=4?y:rect.bottom+5)+"px";
  }
  function sticky(s){
    const button=$("sticky");
    button.hidden=!s||!!editor.view.dom.querySelector(".cm-search");
    if(s){
      button.textContent=editor.text.slice(s.from,s.decl.body.start).split("\n")[0];
      button.onclick=()=>editor.goto(s.from,s.to);
    }
  }
  function thumbnail(info){
    let parts=info.parts;
    if(parts.length)return parts;
    try{
      if(info.s&&!info.s.parent&&info.s.name!=="main"||G.materials.has(info.token.v)){
        const r=info.s?G.compile(project.source,project.seed,info.s.name,true):G.compile("main = "+info.token.v);
        return r.parts.length?r.parts:E.guides(r);
      }
      if(info.value)return E.guides({sketch:G.geo.flat(info.value)});
    }catch{/* Parameterized functions may require arguments. */}
    return [];
  }
  function hover(info,a){
    const dom=document.createElement("div");
    dom.className="guest-hover";
    const {token,s}=info;
    hovering=s;paintSelection(s,true);
    const header=node("div","",dom);
    node("strong",token.v,header);node("small",info.subtitle,header);
    for(const line of info.info)node("div",line,dom);
    if(info.fields.length||s||G.materials.has(token.v)){
      const details=node("details","",dom);
      node("summary","属性与预览",details);
      const summary=node("div","",details);summary.className="guest-fields";
      for(const field of info.fields){
        const [name,kind]=field.split(" · ");
        node("small",kind,node("div",name,summary));
      }
      details.ontoggle=()=>{
        if(!details.open||details.querySelector("img"))return;
        try{
          const image=G.thumbnail(thumbnail(info));
          if(image){
            const img=document.createElement("img");img.src=image;img.alt=token.v+" 预览";details.insertBefore(img,summary);
          }
        }catch{/* The text tooltip also works without WebGL. */}
      };
    }
    if(s){
      const actions=node("div","",dom);
      for(const [cmd,title] of [["definition","定义"],["peek","展开"],["refs",s.refs.length+" 处引用"],["rename","重命名"]])
        button(actions,title,()=>{if(a.source===editor.text)command(cmd,token.from);});
    }
    return dom;
  }
  function hoverEnd(){hovering=null;caret(editor.info,editor.selection,editor.view.hasFocus);}
  function pickMode(on){
    picking=on;$("pick").setAttribute("aria-pressed",String(on));$("scene").classList.toggle("picking",on);
    mode.hidden=!on;
    if(on)mode.textContent="点选构件插入引用 · Esc 取消";
  }
  if(view)view.events.select=part=>{
    if(!part||!current()){view.select(null);return;}
    const a=editor.info;
    const prior=lastValid?.pick(part);
    const s=prior?a.globals.get(prior.name):a.pick(part);
    if(picking){
      if(!s||s.name==="main"){notice("请选择有独立声明的构件");return;}
      pickMode(false);editor.insert(s.name);
    }else if(s)editor.goto(s.from,s.to);
    else if(model)editor.goto(part.source,part.source+1);
    view.select(new Set(s&&model?a.selectedParts(s,displayed):[part]));
  };
  // Horizontal dragging previews a transaction but records only one undo step.
  function drag(e,offset){
    const h=offset===undefined?handle:handles.find(h=>offset>=h.expr.start&&offset<=h.expr.end);
    if(!h||!model||!current()||gesture||!e.isPrimary)return false;
    const base=model,start=e.clientX,source=editor.text;
    gesture={base,h};
    const connection=new AbortController(),options={signal:connection.signal};
    const move=e=>{
      if(gesture?.base!==base)return;
      const steps=Math.round((e.clientX-start)/12);
      if(steps===gesture.steps)return;
      gesture.steps=steps;gesture.next=null;
      try{
        const next=E.transaction(base,[[h,steps*h.step]],source);
        const result=G.compileProject({...project,source:next},entry.value);
        display(result,false,true);gesture.next=next;
        const value=steps?Math.round(h.target.value/h.step+steps)*h.step:h.target.value;
        const s=editor.info.globals.get(h.name);
        const count=s?editor.info.affected(s).length:0;
        pos.textContent=h.key+" "+value+" "+I.unit(h.key)+(count?" · 影响 "+count+" 项":"");
        pos.setAttribute("data-handle","");
      }catch(e){pos.textContent=e.message;}
    };
    const end=commit=>{
      connection.abort();
      if(!gesture)return;
      const {next}=gesture;gesture=null;
      if(commit&&next&&editor.text===source&&source!==next){
        const {start,end}=h.target,insert=next.slice(start,end+next.length-source.length);
        editor.changes([{from:start,to:end,insert}],{anchor:start+insert.length});
        editor.focus();rebuild();
      }else{
        if(displayed)display(displayed);
        if(commit&&offset!==undefined)editor.goto(offset);
        caret(editor.info,editor.selection,editor.view.hasFocus);
      }
    };
    gesture.cancel=()=>end(false);
    window.addEventListener("pointermove",move,options);
    window.addEventListener("pointerup",()=>end(true),options);
    window.addEventListener("pointercancel",()=>end(false),options);
    window.addEventListener("blur",()=>end(false),options);
    return true;
  }

  function closePanel(focus=true){
    panel.hidden=true;body.replaceChildren();
    if(focus)editor.focus();
  }
  function showPanel(title,kind){
    $("signature").hidden=true;
    $("panelTitle").textContent=title;
    panel.dataset.kind=kind;body.replaceChildren();body.scrollTop=0;panel.hidden=false;
  }
  function escape(){
    if(picking){pickMode(false);return true;}
    if(!panel.hidden){closePanel();return true;}
    if(!$("signature").hidden){$("signature").hidden=true;return true;}
    return false;
  }
  const actions={rename:"重命名",variable:"提取变量",parameter:"提取参数",function:"提取函数",component:"提取构件",
    inline:"内联变量",named:"转换为具名参数",format:"格式化源码"};
  const tools=[
    ["definition","跳转定义","F12"],["peek","内嵌定义","Alt F12"],["refs","查看引用","Shift F12"],["rename","重命名","F2"],
    ["problems","问题与修复","Ctrl ."],["complete","补全","Ctrl 空格"],["variable"],["parameter"],["function"],["component"],
    ["inline"],["named"],["format","格式化源码","Alt Shift F"],["comment","切换注释","Ctrl /"],["duplicate","复制当前行"],
    ["history","版本历史"],["hints","行内提示"],["larger","放大字号","Ctrl +"],["smaller","缩小字号","Ctrl −"],["help","快捷键"]
  ];
  function command(cmd,where){
    const a=editor.info,{from,to}=editor.selection;
    const offset=where??from,t=a.tokenAt(offset),s=t?.symbol;
    const jump=r=>{closePanel(false);editor.goto(r.from,r.to);};
    if(cmd==="tools"){
      if(!panel.hidden&&panel.dataset.kind==="tools"){closePanel();return;}
      showPanel("编辑工具","tools");
      for(const [action,label,key] of tools){
        const row=button(body,label??actions[action],()=>command(action),action==="hints"?(hints?"开":"关"):key);
        row.dataset.action=action;
        if(!current()&&!["comment","duplicate","history","larger","smaller","help"].includes(action))row.disabled=true;
      }
      return;
    }
    if(cmd==="help"){
      showPanel("编辑快捷键","help");
      for(const [label,key] of [["补全 / 接受","Ctrl 空格 / Tab"],["上一个占位符","Shift Tab"],["定义 / 展开 / 引用","F12 / Alt F12 / Shift F12"],
        ["重命名 / 大纲","F2 / Ctrl Shift O"],["快速修复 / 工具","Ctrl . / Ctrl Shift P"],["查找替换","Ctrl F"],
        ["切换注释","Ctrl /"],["上移 / 下移整行","Alt ↑ ↓"],["复制到上方 / 下方","Shift Alt ↑ ↓"],
        ["多光标","Alt 点击 / Ctrl Alt ↑ ↓"],["选中下一处","Ctrl D"],["折叠 / 展开","Ctrl Shift [ / ]"],
        ["撤销 / 重做","Ctrl Z / Ctrl Y"],["拾取场景引用","Ctrl Shift K"],["保存 / 重新生成","Ctrl S / Ctrl Enter"]]){
        const row=node("div",label,body);node("small",key,row);
      }
      return;
    }
    if(cmd==="history"){
      showPanel("版本历史 · 本机","history");
      const list=versions().filter(r=>r.id===project.id&&r.version===project.version);
      if(!list.length)node("p","编辑后会自动保存历史版本。",body);
      for(const r of list){
        const time=new Date(r.time).toLocaleString();
        const detail=node("details","",body);
        node("summary",time+" · "+r.source.split("\n").length+" 行"+(r.source===project.source?" · 当前":""),detail);
        node("pre",r.source,detail);
        button(detail,"恢复此版本",()=>{
          remember();closePanel(false);
          editor.changes([{from:0,to:editor.text.length,insert:r.source}],{anchor:0});editor.focus();rebuild(true);
        });
      }
      return;
    }
    if(cmd==="outline"){
      if(!panel.hidden&&panel.dataset.kind==="outline"){closePanel();return;}
      showPanel("文档大纲","outline");
      for(const v of a.symbols)if(v.role!=="参数"){
        const b=button(body,v.name,()=>jump(v),labelFor(v)+"  ·  "+rowOf(v.from));
        if(v.parent)b.className="local";
        if(v===a.scopeAt(offset))b.classList.add("active");
      }
      if(!a.symbols.length)node("p","还没有声明",body);
      return;
    }
    if(cmd==="problems"){
      showPanel("问题与快速修复","problems");
      if(!a.diagnostics.length)node("p",current()?"当前作品没有诊断。":status.textContent,body);
      for(const d of a.diagnostics){
        const group=node("div","",body);group.className=d.severity;
        button(group,"第 "+rowOf(d.from)+" 行　"+d.message,()=>jump(d));
        if(d.path.length>1)node("p",d.path.join(" → "),group);
        for(const f of d.fixes)button(group,f.title,()=>{
          if(editor.text!==a.source)return;
          closePanel(false);editor.changes(f.changes);editor.focus();rebuild();
        }).className="fix";
      }
      if(a.diagnostics[0])editor.goto(a.diagnostics[0].from,a.diagnostics[0].to);
      return;
    }
    if(cmd==="rebuild"){rebuild(true);return;}
    if(cmd==="save"){rebuild();save();return;}
    if(cmd==="larger"||cmd==="smaller"){
      font=Math.min(24,Math.max(11,font+(cmd==="larger"?1:-1)));
      S.write("ide-font",font);setFont();notice("字号 "+font);return;
    }
    if(cmd==="hints"){
      hints=!hints;S.write("ide-hints",hints);editor.hints(hints);closePanel();return;
    }
    if(cmd==="pick"){
      editor.close();closePanel();
      if(!current()||!view||!displayed?.parts.length){notice("请先生成可拾取的实体");return;}
      pickMode(!picking);return;
    }
    if(["search","complete","undo","redo","comment","duplicate","tab","newline"].includes(cmd)){
      closePanel(false);editor.run(cmd);return;
    }
    if(!current()){notice("此功能适用于 Guest 0.4 作品");return;}
    if(["definition","peek","refs","rename"].includes(cmd)&&!s){
      const lib=G.library.get(t?.v);
      if(lib&&["definition","peek"].includes(cmd)){
        showPanel("构造库 · "+t.v,"peek");node("pre",lib.source,body);return;
      }
      notice("请将光标放在已声明的名称上");return;
    }
    if(cmd==="definition"){jump(s);return;}
    if(cmd==="peek"){
      showPanel("定义 · "+s.name,"peek");
      node("pre",a.source.slice(s.from,s.decl.end??s.decl.fallback?.end??s.to),body);
      button(body,"跳到第 "+rowOf(s.from)+" 行",()=>jump(s));
      return;
    }
    if(cmd==="refs"){
      showPanel(s.name+" · "+s.refs.length+" 处引用","refs");
      for(const r of [s,...s.refs]){
        const line=editor.view.state.doc.lineAt(r.from);
        button(body,(r===s?"定义 ":"")+line.number+"　"+line.text.trim(),()=>jump(r));
      }
      return;
    }
    if(!actions[cmd])return;
    function apply(name){
      if(a.source!==editor.text){notice("源码已更新，请重新选择");return;}
      try{
        const edits=I.refactor(a,cmd,{from:offset,to:where===undefined?to:offset,name});
        closePanel(false);
        if(edits.length){editor.changes(edits);rebuild();}
        editor.focus();
      }catch(e){notice(e.message);}
    }
    if(["inline","named","format"].includes(cmd)){apply();return;}
    if(cmd!=="rename"&&from===to){notice("请先选中要提取的源码");return;}
    showPanel(actions[cmd],"name");
    const form=node("form","",body);
    const input=node("input","",form);
    input.setAttribute("aria-label","名称");
    input.placeholder="输入名称";input.value=cmd==="rename"?s.name:"";
    const submit=node("button","确认",form);submit.className="accent";
    form.onsubmit=e=>{e.preventDefault();apply(input.value);};
    input.focus();input.select();
  }
  function setFont(){
    $("code").style.setProperty("--font-size",font+"px");
    editor.view.requestMeasure();
  }
  editor=window.GuestEditor.create($("code"),{command,caret,input,signature,sticky,hover,hoverEnd,escape,preview,drag,settle});
  setFont();
  // The only public adapter surface used by integration tests and extensions.
  G.studio={editor,command};
  pos.onpointerdown=e=>{if(drag(e))e.preventDefault();};
  entry.onchange=()=>rebuild(true);
  status.onclick=()=>command("problems");
  $("reset").onclick=()=>view?.frame();
  $("title").oninput=()=>{project.name=$("title").value.trim()||"未命名";draft();caret(editor.info,editor.selection,false);};
  for(const b of document.querySelectorAll("[data-command]"))b.onclick=()=>command(b.dataset.command);
  $("dismiss").onclick=()=>closePanel();
  for(const key of ["撤销","重做","补全","Tab","{}","()","[]","=",".",",","+","-","*","/","在","沿","铺","贴","//"]){
    const action={撤销:"undo",重做:"redo",补全:"complete",Tab:"tab"}[key];
    const b=button($("symbols"),key,()=>action?command(action):editor.insert(I.words.includes(key)?" "+key+" ":key));
    b.onpointerdown=e=>e.preventDefault();
  }
  const split=$("split"),main=split.parentElement;
  const narrow=matchMedia("(max-width:850px)");
  function adjust(value){
    const size=Math.max(narrow.matches?20:26,Math.min(narrow.matches?68:70,value));
    main.style.setProperty(narrow.matches?"--top":"--left",size+"%");
    split.setAttribute("aria-valuenow",Math.round(size));
  }
  split.onpointerdown=e=>{split.setPointerCapture(e.pointerId);e.preventDefault();};
  split.onpointermove=e=>{
    if(!split.hasPointerCapture(e.pointerId))return;
    const r=main.getBoundingClientRect();
    adjust((narrow.matches?(e.clientY-r.top)/r.height:(e.clientX-r.left)/r.width)*100);
  };
  split.onkeydown=e=>{
    if(!e.key.startsWith("Arrow"))return;
    const key=narrow.matches?"clientHeight":"clientWidth";
    adjust($("scene")[key]/main[key]*100+(/Left|Up/.test(e.key)?-3:3));e.preventDefault();
  };
  split.ondblclick=()=>{main.style.removeProperty("--left");main.style.removeProperty("--top");};
  window.addEventListener("pagehide",()=>{remember();});
  const saved=()=>S.read("library",[]).filter(S.valid);
  function save(){
    if(!model||!S.valid(project))return;
    if(!S.write("library",[{...project},...saved().filter(p=>p.id!==project.id)])){
      notice("作品未保存，请检查本机存储空间");return;
    }
    remember();draft();notice("已保存到本机作品集");
  }
  $("save").onclick=save;
  $("place").onclick=()=>{
    if(!model?.parts.length)return;
    draft();location.href=S.link("../index.html",project);
  };
  document.addEventListener("keydown",e=>{
    if(e.defaultPrevented||dialog.open)return;
    if(e.key==="Escape"){gesture?.cancel();escape();}
    if(!(e.ctrlKey||e.metaKey)||dialog.open)return;
    if(e.key.toLowerCase()==="s"){e.preventDefault();rebuild();save();}
    if(e.key==="Enter"){e.preventDefault();rebuild(true);}
  });
  function node(tag,text,parent=$("content")){
    const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
  }
  function choose(p){
    if(project.source!==p.source&&!saved().some(v=>v.id===project.id&&v.source===project.source)
      &&G.examples[project.name]!==project.source&&project.source.trim()
      &&!confirm("当前草稿还没有存入作品集。要替换草稿吗？"))return;
    if(project.placement?.startsWith("bay:")&&p.version===G.version)p={...p,placement:project.placement};
    open(p);draft();
  }
  $("close").onclick=()=>dialog.close();
  $("library").onclick=()=>{
    $("heading").textContent="作品集";
    $("content").replaceChildren();
    function choice(p,parent,label){
      const button=node("button",p.name,parent);
      if(label)node("small",label,button);
      button.onclick=()=>choose(p);
    }
    const list=saved();
    if(list.length){
      node("h3","保存在这台设备上");
      for(const p of list)choice(p,$("content"),p.version===G.version?G.version:"v1");
    }
    for(const [heading,titles] of Object.entries(G.exampleSections)){
      const section=node("section","");
      node("h3",heading,section);
      const grid=node("div","",section);
      grid.className="examples";
      for(const name of titles)choice(S.example(name),grid);
    }
    const row=node("div","");row.className="row";
    choice(S.example("空白作品"),row);
    node("button","导入文件",row).onclick=()=>{
      const file=document.createElement("input");file.type="file";file.accept=".json,.guest";
      file.onchange=async()=>{
        if(!file.files.length)return;
        try{choose(S.copy(JSON.parse(await file.files[0].text())));}
        catch{notice("无法读取这个作品文件");}
      };
      file.click();
    };
    node("button","导出当前作品",row).onclick=()=>{
      const a=document.createElement("a");
      a.href=URL.createObjectURL(new Blob([JSON.stringify(project,null,2)],{type:"application/json"}));
      a.download=project.name+".guest.json";a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    };
    dialog.showModal();
    dialog.scrollTop=0;
  };
  const incoming=S.incoming(),initial=S.read(draftKey,null);
  open(incoming??(S.valid(initial)?initial:S.example("杏子小屋")));
  if(incoming!==undefined){
    if(!incoming)notice("无法读取分享的作品");
    else if(draftKey==="town-draft")draft();
    history.replaceState(null,"",location.pathname+location.search);
  }
})();
