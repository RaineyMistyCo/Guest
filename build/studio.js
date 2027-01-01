(() => {
  "use strict";
  const G=GuestLang,S=G.store,E=G.editing;
  const $=id=>document.getElementById(id);
  if(location.hostname.endsWith(".cn.raineymisty.com"))$("hall").href="https://cn.raineymisty.com/";
  const source=$("source"),entry=$("entry"),status=$("status"),dialog=$("dialog");
  let view,project,model,errorAt,pending,noticeTimer,handles=[],handle,gesture;
  function notice(text){
    clearTimeout(noticeTimer);
    $("notice").textContent=text;$("notice").hidden=false;
    noticeTimer=setTimeout(()=>$("notice").hidden=true,3200);
  }
  try{view=G.viewer($("view"));}
  catch{notice("此设备无法显示 3D 预览，仍可编写和检查源码");}

  function scroll(){
    $("lines").scrollTop=$("ink").scrollTop=source.scrollTop;
    $("ink").scrollLeft=source.scrollLeft;
  }
  function highlight(){
    const text=source.value;
    const prototypes=new Set(G.materials.keys());
    if(project.version===G.version){
      try{
        for(const d of G.parse(text).defs.values())if(d.proto)prototypes.add(d.name);
      }catch{/* Keep highlighting while editing an incomplete expression. */}
    }
    $("lines").textContent=Array.from({length:text.split("\n").length},(_,i)=>i+1).join("\n");
    const escape=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
    const syntax=/#[^\n]*|\/\/[^\n]*|\[(?:[+-]\d+)?\]|[\p{L}_][\p{L}\p{N}_]*|\d+(?:\.\d+)?|\.\d+/gu;
    $("ink").innerHTML=escape(text).replace(syntax,t=>{
      const tag=/^[#/]/.test(t)?"em":/^[.\d]/.test(t)?"i":
        t.startsWith("[")||["main","在","铺","沿","贴","返回"].includes(t)?"strong":
        prototypes.has(t)?"span":G.ops.has(t)||G.library.has(t)?"b":null;
      return tag?"<"+tag+">"+t+"</"+tag+">":t;
    })+"\n";
    scroll();
  }
  function caret(){
    const i=source.selectionStart,before=source.value.slice(0,i);
    handle=handles.find(h=>i>=h.expr.start&&i<=h.expr.end);
    const pos=$("position");
    pos.toggleAttribute("data-handle",!!handle);
    pos.textContent=handle?handle.key+"  "+handle.target.value+"   ↔ 拖动调整":
      "第 "+before.split("\n").length+" 行 · "+(i-before.lastIndexOf("\n"))+" 列";
  }
  function locate(at){
    if(!Number.isInteger(at))return;
    const code=source.value;
    source.focus();
    source.setSelectionRange(at,at+(/^[\p{L}\p{N}_]+/u.exec(code.slice(at))?.[0].length??1));
    source.scrollTop=Math.max(0,(code.slice(0,at).split("\n").length-3)*parseFloat(getComputedStyle(source).lineHeight));
    caret();
  }
  function display(result,fit){
    const sketch=result.sketch?.length;
    const parts=sketch?E.guides(result):result.parts;
    view?.set(parts,null,fit);
    $("stats").textContent=result.value?.kind==="attributes"?"属性集 · "+result.value.props.size+" 项":
      sketch?(typeof result.value==="number"?"数值 "+result.value:"草图 · "+sketch+" 项"):
      parts.length+" 件"+(result.contacts?.length?" · "+result.contacts.length+" 处连接":"");
  }
  function rebuild(fit=false){
    clearTimeout(pending);
    status.removeAttribute("data-error");status.removeAttribute("data-warn");
    errorAt=null;handles=[];model=null;
    $("place").disabled=$("save").disabled=true;
    try{
      const full=G.compileProject(project);
      const current=project.version===G.version;
      const names=current?[...full.defs.values()].filter(d=>!d.params.some(p=>!p.fallback)&&d.name!=="main").map(d=>d.name):[];
      let name=entry.value;
      if(!names.includes(name)&&name!=="main")name="main";
      if(current&&!full.defs.has("main")&&name==="main"&&names.length)name=names.at(-1);
      entry.replaceChildren(new Option("完整作品","main"),...names.map(k=>new Option("单独看 · "+k,k)));
      entry.value=name;
      model=full;
      $("save").disabled=false;
      $("place").disabled=!full.parts.length;
      if(current)handles=E.handles(full);
      const preview=name==="main"?full:G.compileProject(project,name);
      display(preview,fit);
      const warning=preview.warnings?.[0];
      if(warning){
        status.dataset.warn="";errorAt=warning.at;
        status.textContent=warning.message;
      }else status.textContent=current&&!full.defs.has("main")?"可保存草稿 · 写下 main = 成品 后即可放到岛上":
        name==="main"?"已生成 · 点击构件定位源码":"单独预览 "+name+" · 放到岛上时使用完整作品";
    }catch(e){
      // An unrelated invalid definition must not make a sound sketch disappear.
      if(!model&&project.version===G.version){
        try{
          const {defs}=G.parse(project.source);
          const name=entry.value;
          entry.replaceChildren(new Option("完整作品","main"),...[...defs.values()]
            .filter(d=>d.name!=="main"&&!d.params.some(p=>!p.fallback)).map(d=>new Option("单独看 · "+d.name,d.name)));
          if(name&&name!=="main"&&defs.has(name)){
            entry.value=name;
            display(G.compile(project.source,project.seed,name,true),fit);
            status.dataset.error="";errorAt=e.at;
            status.textContent="仅预览 "+name+" · 完整作品待修正 · "+e.message;
            caret();return;
          }
        }catch{/* Keep the original diagnostic and last valid preview. */}
      }
      errorAt=e.at??0;status.dataset.error="";
      const path=e.dependencies?.length>1?" · "+e.dependencies.join(" → "):"";
      status.textContent=(e.line?"第 "+e.line+" 行，第 "+e.column+" 列 · ":"")+e.message+path;
      $("stats").textContent="预览未更新";
    }
    caret();
  }
  function draft(){
    $("saved").textContent=S.write("draft",project)?"已存草稿":"草稿未保存";
  }
  function edit(){
    project.source=source.value;
    gesture=null;model=null;handles=[];
    $("place").disabled=$("save").disabled=true;
    draft();highlight();caret();
    clearTimeout(pending);pending=setTimeout(()=>rebuild(),180);
  }
  function open(p){
    project={...p};
    $("title").value=p.name;
    source.value=p.source;
    project.source=source.value;
    $("version").textContent=p.version===G.version?"空间声明 · "+G.version:"旧版作品 · v1";
    entry.value="main";
    source.setSelectionRange(0,0);source.scrollTop=source.scrollLeft=0;
    view?.set([]);
    highlight();rebuild(true);
    dialog.close();
  }
  source.oninput=edit;source.onscroll=scroll;
  source.onselect=source.onclick=source.onkeyup=caret;
  entry.onchange=()=>rebuild(true);
  status.onclick=()=>locate(errorAt);
  $("reset").onclick=()=>view?.frame();
  if(view)view.events.select=part=>{
    if(model&&project.version===G.version)locate(part?.source);
    view.select(part?.root??null);
  };
  $("title").oninput=()=>{project.name=$("title").value.trim()||"未命名";draft();};

  // The only drag control is attached to a writable argument at the caret.
  const pos=$("position");
  pos.onpointerdown=e=>{
    if(!handle||!model)return;
    pos.setPointerCapture(e.pointerId);
    gesture={base:model,h:handle,x:e.clientX};
  };
  pos.onpointermove=e=>{
    if(!gesture)return;
    const {base,h,x}=gesture,steps=Math.round((e.clientX-x)/12);
    if(steps===gesture.steps)return;
    gesture.steps=steps;gesture.next=null;
    try{
      const next=E.transaction(base,[[h,steps*h.step]],source.value);
      display(G.compileProject({...project,source:next},entry.value),false);
      gesture.next=next;
      pos.textContent=h.key+"  "+(steps?Math.round(h.target.value/h.step+steps)*h.step:h.target.value);
    }catch(e){pos.textContent=e.message;}
  };
  pos.onlostpointercapture=pos.onpointercancel=()=>{
    if(gesture){gesture=null;rebuild();}
  };
  pos.onpointerup=()=>{
    if(!gesture)return;
    const {base,next,h}=gesture;gesture=null;
    if(!next||source.value!==base.source||next===source.value){rebuild();return;}
    const {start,end}=h.target;
    source.focus();source.setSelectionRange(start,end);
    const replacement=next.slice(start,end+next.length-source.value.length);
    // A single native edit also preserves browser undo and input method history.
    if(!document.execCommand("insertText",false,replacement)){
      source.setRangeText(replacement,start,end,"end");edit();
    }
    rebuild();
  };
  const saved=()=>S.read("library",[]).filter(S.valid);
  function save(){
    if(!model||!S.valid(project))return;
    if(!S.write("library",[{...project},...saved().filter(p=>p.id!==project.id)])){
      notice("作品未保存，请检查本机存储空间");return;
    }
    draft();notice("已保存到本机作品集");
  }
  $("save").onclick=save;
  $("place").onclick=()=>{
    if(!model?.parts.length)return;
    draft();location.href=S.link("../index.html",project);
  };
  document.addEventListener("keydown",e=>{
    if(e.key==="Escape"&&gesture)pos.onpointercancel();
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
  const incoming=S.incoming(),initial=S.read("draft",null);
  open(incoming??(S.valid(initial)?initial:S.example("杏子小屋")));
  if(incoming!==undefined){
    if(!incoming)notice("无法读取分享的作品");
    history.replaceState(null,"",location.pathname+location.search);
  }
})();
