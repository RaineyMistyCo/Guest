(() => {
  "use strict";
  const G=GuestLang,S=G.store;
  const $=id=>document.getElementById(id);
  const menu=document.querySelector("details"),dialog=document.querySelector("dialog");
  const output=document.querySelector("output"),build=document.querySelector(".build");
  const cache=new Map();
  let view,slots,plan,active=-1,draft,origin,canPlace,timeout,loadError=false;
  function notice(text){
    output.hidden=false;output.textContent=text;
    clearTimeout(timeout);
    timeout=setTimeout(()=>output.hidden=true,3800);
  }
  if(location.hostname.endsWith(".cn.raineymisty.com"))$("hall").href="https://cn.raineymisty.com/";
  document.addEventListener("click",event=>{
    if(!menu.contains(event.target))menu.open=false;
  });
  document.addEventListener("keydown",event=>{
    if(event.key!=="Escape"||dialog.open)return;
    if(menu.open){event.preventDefault();menu.open=false;menu.querySelector("summary").focus();}
    else if(draft)cancel();
  });
  const copy=S.incoming(),params=new URLSearchParams(location.search);
  const free=copy===undefined?params.get("mode")==="free":!copy?.placement?.startsWith("bay:");
  try {
    view=G.viewer(document.querySelector("canvas"),true);
    if(free)G.landscape(view.scene);
  } catch(e) {
    console.error(e);
    output.hidden=false;
    output.textContent="岛屿预览需要 WebGL 2，请检查浏览器和图形加速";
    $("waves").disabled=$("works").disabled=$("reset").disabled=true;
    return;
  }

  $("close").onclick=()=>dialog.close();
  if(!free){
    G.town.start(view,copy,notice).catch(e=>{
      console.error(e);notice("小镇暂时无法打开，"+e.message);
    });
    return;
  }
  $("switch").href="./index.html";
  $("switch").textContent="回小镇";
  function display(){
    plan=G.land(slots,cache);
    view.set(plan.parts);
  }
  function load(){
    slots=S.read("land",[]);
    try{
      display();
      loadError=false;
    }catch(e){
      loadError=true;
      notice("土地读取失败，已保留原记录："+e.message);
    }
  }
  function save(next){
    if(loadError)return;
    if(JSON.stringify(S.read("land",[]))!==JSON.stringify(slots)){
      load();cancel();notice("另一页已更新土地，请重新放置");return;
    }
    if(!S.write("land",next)){notice("保存失败，请检查本机存储空间");return;}
    slots=next;
    cancel();
    notice("已保存到本机岛屿");
  }

  const round=x=>Math.round(x*100)/100;
  const positions=()=>active===slots.length?slots.concat(draft):slots.map((s,i)=>i===active?draft:s);
  function preview(){
    try{
      plan=G.land(positions(),cache);
      const key=plan.roots[active].start;
      const here=plan.parts.filter(p=>p.root===key);
      canPlace=here.length>0&&here.every(p=>{
        const {min,max}=G.bounds([p]);
        return [min[0],max[0]].every(x=>[min[2],max[2]].every(z=>G.inside(x,z,.15)));
      });
      view.set(plan.parts,key);
      $("hint").textContent=canPlace?
        "点击草地或拖动作品 · "+Math.round(draft.scale*100)+"%":"超出草地，请移回或缩小";
    }catch(e){
      canPlace=false;$("hint").textContent=e.message;
    }
    $("confirm").disabled=!canPlace;
  }
  function start(slot,index,replacing=false){
    if(loadError)return;
    dialog.close();menu.open=false;
    draft={...slot};active=index;
    $("name").textContent=draft.project.name;
    $("duplicate").hidden=!replacing;
    $("confirm").textContent=replacing?"确认更新":"确认放置";
    $("placement").hidden=false;
    build.hidden=true;
    $("works").disabled=true;
    preview();
  }
  function cancel(){
    draft=null;active=-1;
    $("placement").hidden=true;build.hidden=false;$("works").disabled=false;
    display();
  }
  $("cancel").onclick=cancel;
  $("duplicate").onclick=()=>{
    start({...draft,id:S.id(),x:round(draft.x+1),z:round(draft.z+1)},slots.length);
  };
  $("confirm").onclick=()=>{if(canPlace)save(positions());};
  $("turn").onclick=()=>{draft.angle=(draft.angle+45)%360;preview();};
  $("smaller").onclick=()=>{draft.scale=Math.max(.1,round(draft.scale*.85));preview();};
  $("larger").onclick=()=>{draft.scale=Math.min(10,round(draft.scale/.85));preview();};
  $("reset").onclick=()=>{menu.open=false;view.frame();};
  $("works").onclick=()=>list();
  function list(index){
    menu.open=false;
    $("list").replaceChildren();
    if(!slots.length)$("list").textContent="岛上还没有作品，去建造室做第一件吧。";
    slots.forEach((slot,i)=>{
      const row=document.createElement("section");
      const title=document.createElement("b");
      title.textContent=slot.project.name;
      row.append(title);
      function action(label,click){
        const b=document.createElement("button");
        b.textContent=label;b.onclick=click;row.append(b);
      }
      action("移动",()=>start(slot,i));
      action("编辑",()=>location.href=S.link("./build/index.html",{...slot.project,placement:slot.id}));
      action("收起",()=>{
        if(!confirm("将「"+slot.project.name+"」收回本机作品集？"))return;
        const saved={...slot.project,id:S.id()};
        if(!S.write("library",[saved,...S.read("library",[])])){
          alert("本机存储空间不足");return;
        }
        dialog.close();save(slots.filter((_,j)=>i!==j));
      });
      if(index===i)row.className="picked";
      $("list").append(row);
    });
    dialog.showModal();
    dialog.querySelector(".picked")?.scrollIntoView({block:"center"});
  }
  view.events.select=(part,point)=>{
    if(draft){draft.x=round(point.x);draft.z=round(point.z);preview();}
    else if(part)list(plan.roots.findIndex(node=>node.start===part.root));
  };
  view.events.canMove=part=>{
    if(!draft||!part||part.root!==plan.roots[active]?.start)return false;
    origin={x:draft.x,z:draft.z};return true;
  };
  view.events.drag=delta=>{
    if(!draft)return;
    draft.x=round(origin.x+delta.x);draft.z=round(origin.z+delta.z);preview();
  };
  load();
  if(params.has("list")){
    history.replaceState(null,"",location.pathname+"?mode=free");
    list();
  }
  if(copy!==undefined){
    if(copy&&!loadError){
      try{
        const model=G.compileProject(copy);
        if(!model.parts.length)throw Error("空作品");
        const index=slots.findIndex(s=>s.id&&s.id===copy.placement);
        delete copy.placement;
        if(index<0)start({id:S.id(),project:copy,x:0,z:0,scale:1,angle:0},slots.length);
        else start({...slots[index],project:copy},index,true);
      }catch(e){notice("无法摆放："+e.message);}
    }else notice("无法读取作品");
    history.replaceState(null,"",location.pathname+"?mode=free");
  }
  window.addEventListener("pageshow",e=>{if(e.persisted&&!draft)load();});
})();
