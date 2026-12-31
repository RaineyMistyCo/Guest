/* A second view of the same parsed expressions, never a second project format. */
(() => {
  "use strict";
  const G=GuestLang;
  const names=/^[\p{L}_][\p{L}\p{N}_]*$/u;
  const templates={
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
      if(G.materials.has(name)){
        const defaults=G.materials.get(name).defaults.slice();
        defaults[defaults.length-1]=G.swatches[defaults.at(-1)];
        return name+"("+defaults.join(", ")+")";
      }
      if(Object.hasOwn(templates,name)){
        const value=templates[name].replace("$",target?text(target):name==="填充"?"多边框(7, 2)":"木板");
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
      const lists=[[...result.defs.keys()].filter(x=>x!=="main"),Object.keys(templates),[...G.materials.keys()],G.swatches];
      for(const name of lists[$("kind").selectedIndex]){
        const b=chip(name,()=>{chosen=chosen===name?null:name;palette();},"symbol");
        b.setAttribute("aria-pressed",chosen===name);
        b.draggable=true;
        b.ondragstart=e=>{e.dataTransfer.setData(dragType,name);e.dataTransfer.effectAllowed="copy";};
        tray.append(b);
      }
      $("chipHint").textContent=chosen?"已选「"+chosen+"」· 点目标气泡，或再次点名称取消":"点气泡选值，或把上方名称拖到参数上";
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
        choices("在外面加一层",Object.keys(templates).filter(k=>templates[k].includes("$")),replace);
        choices("换成物质",[...G.materials.keys()],replace);
      }
      content.append(button("跳到源码",()=>{$("dialog").close();showCode(node);}));
    }
    function expression(parent,node,def,label,depth=0){
      const emit=str=>parent.append(document.createTextNode(str));
      if(node.kind==="group"){emit("(");expression(parent,node.args[0],def,label,depth+1);emit(")");return;}
      if(node.kind==="op"){
        if(node.args.length===1)emit(node.name);
        else {expression(parent,node.args[0],def,label,depth+1);emit(" "+node.name+" ");}
        expression(parent,node.args.at(-1),def,label,depth+1);return;
      }
      const cls=node.kind==="number"?"literal":G.isColor(node)?"tone":G.reserved(node.name)?"fun":"reference";
      const b=chip(node.name||text(node),()=>chosen?insert(chosen,node,def):picker(node,def,label),cls);
      drop(b,node,def);
      b.title=label+" · 点击更改";
      parent.append(b);
      if(!node.args?.length)return;
      const nested=depth<3&&node.args.length>1&&["组合","固定"].includes(node.name);
      const labels=G.labels(node,result);
      emit("(");
      node.args.forEach((child,i)=>{
        const host=nested?element("div",undefined,"argline"):parent;
        if(nested)parent.append(host);
        expression(host,child,def,labels[i]||node.name,depth+1);
        if(i<node.args.length-1)host.append(", ");
      });
      emit(")");
    }
    function render(next){
      result=next;
      const host=$("expressions");
      const scroll=host.scrollTop;
      const opened=new Set([...host.querySelectorAll("details[open]")].map(x=>x.dataset.key));
      if(activeDef)opened.add(activeDef);
      host.replaceChildren();
      palette();
      for(const d of result.defs.values()){
        const compact=G.isLiteral(d.body)||d.name==="main";
        const container=element(compact?"div":"details",undefined,"formula");
        const line=compact?container:element("summary");
        const name=chip(d.name,()=>d.name==="main"?showCode(d.body):rename(d),"binding");
        name.draggable=d.name!=="main";
        name.ondragstart=e=>e.dataTransfer.setData(dragType,d.name);
        line.append(name);
        if(d.params.length){
          line.append("(");
          d.params.forEach((p,i)=>{
            if(i)line.append(", ");
            line.append(chip(p,()=>rename(d,p),"local"));
          });
          line.append(")");
        }
        line.append(" = ");
        if(compact)expression(line,d.body,d,d.name);
        else {
          line.append(G.describe(d.body));
          container.append(line);
          container.dataset.key=d.name;
          const show=()=>{
            if(!container.open||container.children.length>1)return;
            const body=element("div",undefined,"formulaBody");
            expression(body,d.body,d,d.name);
            container.append(body);
          };
          container.open=opened.has(d.name);
          container.ontoggle=show;
          show();
        }
        host.append(container);
      }
      host.scrollTop=scroll;
      activeDef=null;
    }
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
