/* A second view of the same parsed expressions, never a second project format. */
(() => {
  "use strict";
  const G=GuestLang;
  const names=/^[\p{L}_][\p{L}\p{N}_]*$/u;
  const templates={
    粘合:"$, 木板, 前面, 底面",对齐:"$, 木板, 底面",跨接:"$, 移动(柱, 3, 0, 0), 木板, 顶面, 顶面",
    自动排列:"$, 窗, 2, 1",平铺:"$, 瓦片",合脊:"$, 1.25, 0.5",
    围合:"$, 木板, 木板, 木板, 木板",取点:"$, 顶面",连板:"取点(柱, 顶面), 取点(移动(柱, 3, 1, 0), 顶面)",
    填充:"$, 木板(4, 0.1, 0.3, 蜜木), 0, 0",围框:"4, 2.5, 1",多边框:"7, 2",
    摆放:"$, 0, 0, 0, 0",移动:"$, 0, 0, 0",旋转:"$, 45, 0, 0",缩放:"$, 1",
    镜像:"$",固定:"$",组合:"$",锚定:"$",染色:"$, 海蓝",
    一排:"$, 3, 1",阵列:"$, 2, 2, 1, 1",环绕:"$, 6, 2, 1",散布:"$, 6, 3, 3",
    沿线:"$, 4, 1, 0, 0",开孔:"$, 0.5, 0.1",弯曲:"$, 0.3",裁切:"$, 1, 0.1, 0.4",
    上:"$, 花",下:"$, 柱",左:"$, 灌木",右:"$, 灌木",前:"$, 花",后:"$, 花",
    上四角:"$, 灯",下四角:"$, 柱",种植:"$, 花",
    随机:"0.5, 1",选择:"赤陶, 松绿",正弦:"45",余弦:"45",平方根:"2",绝对值:"1",
    向上取整:"1",反正切:"1",最小:"1, 2",最大:"1, 2",序号:""
  };
  const dragType="application/x-guest-expression";
  const common=["粘合","跨接","对齐","自动排列","填充","平铺","合脊","围合","摆放","缩放","一排","环绕","固定"];
  const $=id=>document.getElementById(id);
  function mount({button,element,modal,edit,tell,showCode}){
    let result,chosen,activeDef;
    const text=n=>result.source.slice(n.start,n.end);
    const apply=(edits,index)=>{
      const next=G.patch(result.source,edits);
      try{G.compile(next,result.seed);}catch(e){
        if($("dialog").open){
          let issue=$("chipError");
          if(!issue){
            issue=element("p");issue.id="chipError";issue.role="alert";
            $("content").prepend(issue);
          }
          issue.textContent=e.message;issue.scrollIntoView({block:"nearest"});
        }else tell(e.message);
        return false;
      }
      $("dialog").close();chosen=null;
      edit(next,index);
      return true;
    };
    const isName=(name,except)=>names.test(name)&&name!=="main"&&!G.reserved(name)&&
      (!result.defs.has(name)||name===except);
    function rename(def,param){
      const local=param!==undefined,from=param??def.name;
      const content=modal(local?"参数改名":"变量或函数改名");
      const input=element("input");input.value=from;input.maxLength=30;
      input.setAttribute("aria-label","新名称");
      const go=()=>{
        const next=input.value.trim();
        if(next===from){$("dialog").close();return;}
        if(!isName(next)||[...result.defs.values()].some(d=>d.params.includes(next))){
          input.setCustomValidity("换一个不会与现有名称冲突的名字");input.reportValidity();return;
        }
        const edits=[];
        const header=result.source.slice(def.start,def.body.start);
        const words=[...header.matchAll(/\/\/[^\n]*|#[^\n]*|[\p{L}_][\p{L}\p{N}_]*/gu)].filter(m=>!/^#|^\//.test(m[0]));
        const start=def.start+words[local?def.params.indexOf(from)+1:0].index;
        edits.push([{start,end:start+from.length},next]);
        for(const d of result.defs.values()){
          if(local?def!==d:d.params.includes(from))continue;
          G.walk(d.body,n=>{
            if(n.kind==="call"&&n.name===from)edits.push([{start:n.start,end:n.start+from.length},next]);
          });
        }
        activeDef=local?def.name:next;
        apply(edits);
      };
      input.oninput=()=>input.setCustomValidity("");
      input.onkeydown=e=>{if(!e.isComposing&&e.key==="Enter")go();};
      content.append(input,button("同步改名",go,"accent"),element("p","定义和同一作用域里的引用会一起更新。"));
      input.select();
    }
    function define(node){
      const content=modal(node?"将这个值提取成变量":"新变量");
      const input=element("input");input.maxLength=30;input.placeholder="名字，例如 窗框颜色";
      input.setAttribute("aria-label","变量名");
      const initial=element("input");initial.value=node?text(node):"1";
      initial.setAttribute("aria-label","初始值");
      initial.oninput=()=>initial.setCustomValidity("");
      const presets=element("div",undefined,"choices");
      const choose=v=>{initial.value=v;initial.setCustomValidity("");};
      for(const v of ["1","赤陶","木板","花","树","一排(花, 4, 0.4)"])
        presets.append(chip(v,()=>choose(v)));
      const existing=element("div",undefined,"choices");
      for(const name of result.defs.keys()){
        if(name!=="main")existing.append(chip(name,()=>choose(recipe(name))));
      }
      function go(){
        const name=input.value.trim();
        if(!isName(name)||[...result.defs.values()].some(d=>d.params.includes(name))){
          input.setCustomValidity("请输入未使用的变量名");input.reportValidity();return;
        }
        const value=initial.value.trim();
        try{
          const test=G.parse("main = "+value);
          if(test.defs.size!==1||test.defs.get("main").end!==value.length+7)throw Error();
        }catch{
          initial.setCustomValidity("请填写一个有效的值或表达式");initial.reportValidity();return;
        }
        const body=node?G.patch(result.source,[[node,name]]):result.source;
        $("kind").selectedIndex=0;
        if(apply([[{start:0,end:result.source.length},name+" = "+value+"\n"+body]]))
          $("expressions").scrollTop=0;
      }
      input.oninput=()=>input.setCustomValidity("");
      content.append(element("p","名称"),input,element("p","初始值"),initial,presets);
      if(existing.childElementCount)content.append(element("h3","已声明的名称"),existing);
      content.append(button("创建变量",go,"accent"));
      input.focus();
    }
    function recipe(name,target,def){
      if(def?.params.includes(name)||Object.hasOwn(G.colors,name))return name;
      if(G.materials.has(name))return G.stockRecipe(name);
      if(Object.hasOwn(templates,name)){
        const defaults={填充:"多边框(7, 2)",自动排列:"木板(4, 3, 0.15)",围合:"木板(3, 0.15, 3)",合脊:"一排(柱, 2, 4)"};
        const value=templates[name].replace("$",target?text(target):defaults[name]||"木板");
        return value?name+"("+value+")":name;
      }
      const d=result.defs.get(name);
      if(!d||name==="main")return null;
      if(!d.params.length)return name;
      // Prefer a valid argument list already used in this project.
      let invocation;
      for(const owner of result.defs.values()){
        G.walk(owner.body,n=>{
          if(n.kind==="call"&&n.name===name&&!owner.params.length)invocation??=text(n);
        });
      }
      if(invocation)return invocation;
      return name+"("+d.params.map(p=>/色|瓦/.test(p)?"赤陶":"1").join(", ")+")";
    }
    function insert(name,node,def){
      const value=recipe(name,node,def);
      if(!value)return;
      if(!node){
        const text=G.appendCall(result,value);
        apply([[{start:0,end:result.source.length},text]],result.roots.length);
      }else{
        activeDef=def.name;
        apply([[node,value]]);
      }
    }
    function drop(b,node,def){
      b.addEventListener("dragover",e=>{
        if(!e.dataTransfer.types.includes(dragType))return;
        e.preventDefault();b.classList.add("over");
      });
      b.ondragleave=()=>b.classList.remove("over");
      b.ondrop=e=>{
        e.preventDefault();b.classList.remove("over");
        insert(e.dataTransfer.getData(dragType),node,def);
      };
    }
    function chip(name,click,cls=""){
      const b=button(name,click,"token "+cls);
      if(Object.hasOwn(G.colors,name))b.style.setProperty("--paint",G.colors[name]);
      return b;
    }
    function palette(){
      const tray=$("symbols");
      tray.replaceChildren();
      const lists=[[...result.defs.keys()].filter(x=>x!=="main"),common,[...G.materials.keys()],G.swatches];
      for(const name of lists[$("kind").selectedIndex]){
        const b=chip(name,()=>{chosen=chosen===name?null:name;palette();},"symbol");
        b.setAttribute("aria-pressed",chosen===name);
        b.draggable=true;
        b.ondragstart=e=>{e.dataTransfer.setData(dragType,name);e.dataTransfer.effectAllowed="copy";};
        tray.append(b);
      }
      $("chipHint").textContent=chosen?"已选「"+chosen+"」· 点目标气泡":"悬停预览 · 点开编辑";
    }
    function picker(node,def,label){
      const content=modal(label||"更改表达式");
      const input=element("input");input.value=text(node);input.setAttribute("aria-label","表达式");
      input.style.width="70%";
      function save(){
        const value=input.value.trim();
        if(value)apply([[node,value]]);
      }
      input.onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing)save();};
      content.append(input,button("替换",save,"accent"));
      if(G.isLiteral(node))content.append(button("提取变量",()=>define(node)));
      function choices(title,list,action){
        if(!list.length)return;
        const area=element("div",undefined,"choices");
        content.append(element("h3",title),area);
        for(const name of list)area.append(chip(name,()=>action(name)));
      }
      const replace=name=>insert(name,node,def);
      if(Object.hasOwn(G.anchors,node.name)){
        const positions=Object.keys(G.anchors).filter(k=>!["基准面","接触面"].includes(label)||G.anchors[k].filter(Boolean).length===1);
        choices("连接位置",positions,name=>apply([[node,name]]));
      }
      if(G.isColor(node)||/色|屋瓦/.test(label))choices("颜色",G.swatches,replace);
      choices("当前函数的参数",def.params,replace);
      choices("已声明的名称",[...result.defs.keys()].filter(x=>x!=="main"&&x!==def.name),replace);
      if(node.kind==="call"&&node.args.length){
        const compatible=[];
        for(const [name,d] of G.ops){
          if(node.name!==name&&node.args.length>=d.min&&node.args.length<=d.max)compatible.push(name);
        }
        for(const [name,d] of result.defs){
          if(name!=="main"&&name!==node.name&&name!==def.name&&d.params.length===node.args.length)compatible.push(name);
        }
        choices("换函数，保留实参",compatible,name=>apply([[{start:node.start,end:node.start+node.name.length},name]]));
      }
      if(!G.isColor(node)&&node.kind!=="number"){
        choices("添加操作",common,replace);
        choices("换成物质",[...G.materials.keys()],replace);
      }
      content.append(button("跳到源码",()=>{$("dialog").close();showCode(node);}));
    }
    const drawer=$("arguments");
    let pinned=false,timer,active;
    function close(){
      clearTimeout(timer);
      drawer.replaceChildren();drawer.hidden=true;pinned=false;
      active?.classList.remove("inspecting");active=null;
    }
    function later(){
      clearTimeout(timer);
      if(!pinned)timer=setTimeout(close,300);
    }
    drawer.onpointerenter=()=>clearTimeout(timer);
    drawer.onpointerleave=later;
    document.addEventListener("keydown",e=>{
      if(e.key==="Escape"&&!$("dialog").open)close();
    });
    function peek(button,show){
      button.onpointerenter=e=>{
        if(e.pointerType==="touch"||pinned)return;
        clearTimeout(timer);timer=setTimeout(show,140);
      };
      button.onpointerleave=later;
      button.onfocus=()=>{if(!pinned&&button.matches(":focus-visible"))show();};
    }
    function token(node,def,label,inside=false){
      const name=node.kind==="call"?node.name:text(node);
      const cls=node.kind!=="call"?"literal":G.isColor(node)?"tone":G.reserved(node.name)?"fun":"reference";
      const expandable=node.kind==="call"&&node.args.length>0;
      const inspect=()=>open(node,def,label,b);
      const b=chip(name,()=>{
        if(chosen){insert(chosen,node,def);return;}
        if(!expandable){picker(node,def,label);return;}
        pinned=true;inspect();
      },cls);
      drop(b,node,def);
      b.setAttribute("aria-label",label+" · "+name);
      if(expandable&&!inside)peek(b,inspect);
      if(expandable)b.setAttribute("aria-controls","arguments");
      return b;
    }
    function open(node,def,label,b){
      clearTimeout(timer);
      drawer.replaceChildren();drawer.hidden=false;
      if(active)active.classList.remove("inspecting");
      active=b;
      active.classList.add("inspecting");
      const title=element("div",undefined,"row spread");
      title.append(element("strong",node.name||label),button("×",close));
      title.lastChild.setAttribute("aria-label","收起参数");
      drawer.append(title);
      const names=G.labels(node,result);
      node.args.forEach((v,i)=>{
        const key=names[i]&&names[i]!=="…"?names[i]:"第 "+(i+1)+" 项";
        const line=element("div",undefined,"param");
        line.append(element("span",key),token(v,def,key,true));
        drawer.append(line);
      });
      const more=element("div",undefined,"drawerActions");
      more.append(button("替换",()=>picker(node,def,label)),button("源码",()=>{close();showCode(node);}));
      if(G.removable.has(node.name)||G.detachable.has(node.name)||node.name==="固定"){
        more.append(button("解除"+node.name,()=>apply([[node,G.unwrap(node,text)]])));
      }
      drawer.append(more);
      drawer.scrollTop=0;
    }
    drawer.addEventListener("pointerdown",()=>pinned=true);
    // Keep the tree readable. Argument values and arithmetic live in the
    // inspector, while objects remain visible as drop targets.
    function outline(line,node,def,level=0){
      if(node.kind!=="call"){line.append(token(node,def,def.name));return;}
      line.append(token(node,def,node.name));
      if(level>=3||G.materials.has(node.name)||result.defs.has(node.name))return;
      const names=G.labels(node,result);
      node.args.forEach((a,i)=>{
        if(a.kind!=="call"||G.isColor(a)||Object.hasOwn(G.anchors,a.name))return;
        if(!["固定","组合","围合"].includes(node.name)&&
          !["物","基准","板","框架","支架","材料","起件","终件"].includes(names[i]))return;
        line.append(element("span"," › ","join"));
        outline(line,a,def,level+1);
      });
    }
    function render(next){
      result=next;
      close();
      const host=$("expressions"),scroll=host.scrollTop;
      host.replaceChildren();
      palette();
      const defs=[...result.defs.values()];
      for(const d of defs){
        const line=element("div",undefined,"formula");
        const name=chip(d.name,()=>d.name==="main"?showCode(d.body):rename(d),"binding");
        name.draggable=d.name!=="main";
        name.ondragstart=e=>e.dataTransfer.setData(dragType,d.name);
        line.append(name);
        if(d.params.length){
          const params=button("ƒ",()=>{
            close();pinned=true;drawer.hidden=false;
            const header=element("div",undefined,"row spread");
            header.append(element("strong",d.name+" 的参数"),button("×",close));
            drawer.append(header);
            for(const p of d.params)drawer.append(chip(p,()=>rename(d,p),"local"));
          },"params");
          params.setAttribute("aria-label",d.name+" 的参数");
          line.append(params);
        }
        line.append(element("span"," = ","join"));
        if(d.name==="main"&&d.body.name==="组合"){
          line.append(token(d.body,d,"组合"));
          for(const child of d.body.args){
            const branch=element("div",undefined,"argline");
            outline(branch,child,d);line.append(branch);
          }
        }else outline(line,d.body,d);
        host.append(line);
        if(d.name===activeDef)line.classList.add("changed");
      }
      host.scrollTop=scroll;
      activeDef=null;
    }
    render.close=close;
    $("kind").onchange=()=>{chosen=null;palette();};
    $("define").onclick=()=>define();
    $("append").onclick=()=>{
      if(chosen)insert(chosen);
      else tell("先在上方选择作品、物质或操作");
    };
    drop($("append"));
    render.recipe=recipe;
    return render;
  }
  G.chipEditor=mount;
})();
