/* Houses, street visits and the address book use the same camera and one
   contextual card. Previewing a colour, a plan or an invitation never saves it. */
(() => {
  "use strict";
  const G=GuestLang,T=G.town,S=G.store;
  const $=id=>document.getElementById(id);
  const card=$("porch"),letter=$("letter"),choices=$("choices"),list=$("list");
  const dialog=document.querySelector("dialog"),menu=document.querySelector("details");
  const total=T.doors.length;
  const number=i=>String(i+1).padStart(2,"0");
  const street=i=>"杏子镇 · 第 "+(i+1)+" 街区";
  const postcards={
    杏花小径:"窗外就是西坡风车。去挑一只小风车，摆在白篱笆旁吧。",
    薄荷邮局:"信箱的小红旗升起来，就说明有人给这间屋子留了话。",
    玫瑰花房:"从粉色长檐下出发，沿着花田走到周末果集。",
    南坡面包房:"把面包带到海边茶座去，隔着树梢能看见杏子号的帆。",
    松针书屋:"走过松木桥，绿屋顶下的条纹篷给你留了一片阴凉。",
    铃兰阁:"从阁楼望向海湾，最近的邻居是晚霞灯塔。",
    海盐小筑:"离潮水最近的小屋。小院里放一艘码头的木帆船吧。"
  };
  function node(parent,tag,text){
    const el=document.createElement(tag);
    if(text!==undefined)el.textContent=text;
    parent.append(el);
    return el;
  }
  function button(parent,text,onClick,style){
    const b=node(parent,"button",text);
    if(style)b.className=style;
    b.onclick=onClick;
    return b;
  }
  function action(label,onClick,primary=false){
    return button(choices,label,onClick,primary?"primary":"");
  }
  function field(parent,label,value,max){
    const input=node(parent,"input");
    input.setAttribute("aria-label",label);
    input.placeholder=label;input.value=value;input.maxLength=max;
    return input;
  }
  function panel(title){
    menu.open=false;
    $("heading").textContent=title;
    list.replaceChildren();
    dialog.showModal();dialog.scrollTop=0;
  }
  function studio(project){
    location.href=S.link("./build/index.html?town",project);
  }

  T.start=async function(view,copy,notice){
    const book=T.book();
    let visit=null,plan,home=-1,preview=false,pointOfInterest,postman;
    const plots=()=>visit?.plots??book.current.plots;
    const label=()=>visit?"远方的邀请":street(book.active);
    document.body.classList.add("town");
    document.title="杏子镇 · Guest";
    document.querySelector("main").setAttribute("aria-label","风车岛的杏子镇");
    document.querySelector("canvas").setAttribute("aria-label","点地面散步，点房子串门，拖动转向，双指缩放和平移");
    view.town(true);

    function render(houses=plots()){
      plan=T.assemble(houses);
      view.set(plan.parts);
      $("settle").textContent=visit?"查看邀请":plots().some(Boolean)?"去串门":"选间小屋";
    }
    function propose(i,value){
      render(plots().map((p,k)=>k===i?value:p));
      preview=true;
    }
    function revert(){
      if(preview){preview=false;render();}
    }
    function persist(save){
      try{save();return true;}
      catch(e){notice(e.message);return false;}
    }
    function local(){
      visit=null;
      history.replaceState(null,"",location.pathname+location.search);
    }
    function showCard(title,caption,atDoor=false){
      menu.open=false;dialog.close();
      $("address").textContent=title;
      $("street").textContent=caption;
      $("neighbors").hidden=!atDoor;
      choices.replaceChildren();letter.replaceChildren();
      $("actions").hidden=true;card.hidden=false;
    }
    function leave(){
      revert();
      home=-1;pointOfInterest=null;
      card.hidden=true;$("actions").hidden=false;
      view.frame();
    }

    // Frame the subject in the space left by the card. On phones the
    // footprint remains above the letter even when the keyboard opens.
    function frame(){
      if(!pointOfInterest)return false;
      const {x,y,z,angle,width,height,tilt}=pointOfInterest;
      const portrait=innerWidth<=600&&innerHeight>585;
      const heading=angle*Math.PI/180,aspect=innerWidth/innerHeight;
      const span=Math.max(height,width/(portrait?aspect:Math.max(.38,aspect-370/innerHeight)));
      const side=portrait?0:span*Math.min(186/innerHeight,aspect*.25);
      const down=portrait?span*(card.offsetHeight/2+42)/innerHeight:0;
      view.visit(x+Math.cos(heading)*side,y-down,z-Math.sin(heading)*side,span,angle,tilt);
      return true;
    }
    view.events.focused=()=>!!pointOfInterest;
    view.events.reframe=frame;
    function focusDoor(i){
      const d=T.doors[i];
      pointOfInterest={...T.origin(d,0,.45),angle:d.angle+10,
        y:2.45*d.scale,width:9.5*d.scale,height:10.64*d.scale,tilt:30};
      frame();
      postman.walk(T.origin(d,0,3.83));
    }
    function repaintDoor(i){
      preview=false;
      render();door(i);
    }
    function edit(i,building){
      // Persist an empty local address before leaving the page, so an IDE
      // round trip always returns to the same district, including first use.
      if(!persist(()=>book.use(book.active)))return;
      const project=T.recipe(i,building);
      studio({...project,placement:"bay:"+book.current.id+":"+i});
    }
    function door(i){
      revert();
      home=i;
      const d=T.doors[i],r=plots()[i];
      const name=r?r.name+"的家":d.name;
      const address=number(i)+" 号 · "+(r?d.name:label());
      showCard(name,address,true);
      if(r?.note)node(letter,"p",r.note);
      if(r?.gift)node(letter,"small","门前摆着"+T.gifts[r.gift].name);
      node(letter,"small",(r?.project?"自建 · "+r.project.name:T.roofs[r?.roof??d.roof]+" · "+d.style+"小屋")+
        " · "+T.gardens[r?.garden??d.garden]);
      if(visit){
        node(letter,"p","这是朋友寄来的小镇。收下后，你可以在自己的副本里布置房子。");
        action("回我的镇",()=>{local();render();leave();});
        if(r)action("带回这间",()=>bringHome(i,r));
        action("收下小镇",()=>{
          if(!persist(()=>book.add(visit.plots)))return;
          local();repaintDoor(i);notice("已另存为第 "+(book.active+1)+" 街区");
        },true);
      }else if(r){
        action("改门牌",()=>decorate(i));
        action("改建",()=>edit(i,r));
        action("邀请做客",()=>invite(i),true);
      }else{
        node(letter,"p",postcards[d.name]);
        action("看图纸",()=>edit(i,d));
        action("住这里",()=>decorate(i),true);
      }
      focusDoor(i);
    }
    function decorate(i,project,gift){
      revert();home=i;
      const d=T.doors[i],current=plots()[i];
      const record=current?{...current}:{name:"",note:"",garden:d.garden,roof:d.roof};
      if(project)record.project=project;
      if(gift)record.gift=gift;
      showCard(gift?"送一件"+T.gifts[gift].name:project?"确认改建":current?"布置小家":"挂上门牌",number(i)+" 号 · "+d.name);
      const name=field(letter,"住客昵称",record.name,16);
      const note=field(letter,"信箱里的短笺（选填）",record.note,72);
      function chooser(key,options,style){
        const row=node(letter,"div");
        row.className=style;
        options.forEach((label,index)=>{
          const b=button(row,key==="roof"?"":label,()=>{
            if(index===record[key])return;
            record[key]=index;
            for(const child of row.children)child.setAttribute("aria-pressed",String(child===b));
            propose(i,record);
          });
          b.title=label;b.setAttribute("aria-label",label);
          b.setAttribute("aria-pressed",String(index===record[key]));
          if(key==="roof")b.style.background=G.colors[label];
        });
      }
      if(record.project){
        node(letter,"small","自建 · "+record.project.name+"　屋色随图纸");
      }else chooser("roof",T.roofs,"swatches");
      chooser("garden",T.gardens,"options");
      if(project||gift)propose(i,record);
      if(current&&!project){
        action("腾空",()=>{
          if(!confirm("将这间小屋恢复原样？门牌、院子、短笺和这份改建图纸都会从本街区移除。"))return;
          if(persist(()=>book.set(i,null)))repaintDoor(i);
        });
      }
      action("取消",()=>door(i));
      const save=action(project?"确认改建":current?"保存":"入住",()=>{
        record.name=name.value.trim();record.note=note.value.trim();
        if(!record.name){name.focus();notice("先写下住客的昵称");return;}
        if(!persist(()=>book.set(i,record)))return;
        repaintDoor(i);
        notice("已保存到本机 · "+d.name+" "+number(i)+" 号");
      },true);
      for(const input of [name,note])input.onkeydown=e=>{
        if(e.key==="Enter"&&!e.isComposing)save.click();
      };
      focusDoor(i);
    }
    function bringHome(i,r){
      const current=book.current.plots[i];
      panel("带回 "+number(i)+" 号");
      node(list,"p",current?"本机第 "+(book.active+1)+" 街区的这个门牌属于「"+current.name+
        "」。确认后会用「"+r.name+"」的房屋、院子和短笺替换它。":
        "把「"+r.name+"」的房屋、院子和短笺收进本机第 "+(book.active+1)+" 街区的空门牌，其他房子保持原样。");
      button(list,"取消",()=>dialog.close());
      button(list,current?"确认替换":"确认带回",()=>{
        if(!persist(()=>book.set(i,r)))return;
        local();repaintDoor(i);
      },"primary");
    }
    async function invite(i){
      const houses=plots();
      panel("寄一张邀请");
      node(list,"p","朋友打开会先到 "+number(i)+" 号。链接包含本街区所有门牌、短笺和房屋源码，之后有改动需要重新寄出。");
      const fieldLink=field(list,"邀请链接","",100000);
      fieldLink.readOnly=true;
      try{
        const hash=await T.pack(houses,i);
        if(!fieldLink.isConnected)return;
        fieldLink.value=location.href.split(/[?#]/)[0]+hash;
        fieldLink.onclick=()=>fieldLink.select();
        const copyLink=button(list,"复制邀请链接",async()=>{
          try{await navigator.clipboard.writeText(fieldLink.value);copyLink.textContent="已复制";}
          catch{fieldLink.focus();fieldLink.select();copyLink.textContent="已选中，请复制";}
        },"primary");
        if(navigator.share)button(list,"分享",async()=>{
          try{await navigator.share({title:"来杏子镇做客",url:fieldLink.value});}
          catch(e){if(e.name!=="AbortError")fieldLink.select();}
        });
      }catch(e){fieldLink.replaceWith(e.message);}
    }
    function directory(gift){
      panel(gift?"把"+T.gifts[gift].name+"送到哪一户？":visit?"朋友的门牌簿":"小镇门牌簿");
      const row=node(list,"div");row.className="switcher";
      if(!visit&&book.all.length>1){
        const change=offset=>{
          const next=(book.active+offset+book.all.length)%book.all.length;
          if(!persist(()=>book.use(next)))return;
          preview=false;render();leave();directory(gift);
        };
        button(row,"上一街区",()=>change(-1));
        node(row,"b","第 "+(book.active+1)+" 街区");
        button(row,"下一街区",()=>change(1));
      }else node(row,"b",label());
      T.doors.forEach((d,i)=>{
        const r=plots()[i];
        const entry=button(list,"",()=>gift?decorate(i,null,gift):door(i),"entry");
        entry.style.setProperty("--roof",G.colors[T.roofs[r?.roof??d.roof]]);
        node(entry,"span",number(i)+"   "+d.name);
        node(entry,"small",r?.name??"空着");
      });
      if(gift){
        node(list,"p","选一间小屋试摆。每家门口有一个展示位，保存时替换原来的纪念品。");
      }else if(visit){
        button(list,"回我的镇",()=>{local();preview=false;render();leave();dialog.close();});
      }else{
        button(list,"开新街区",()=>{
          if(!persist(()=>book.add()))return;
          preview=false;render();leave();directory();
        });
        button(list,"邀请做客",()=>invite(home>=0?home:0),"primary");
      }
    }
    function blueprint(site){
      studio({name:site.name,source:site.source,seed:617,version:G.version});
    }
    function blueprints(){
      panel("全镇图纸");
      const shelf=title=>{
        node(list,"h3",title);
        const section=node(list,"div");section.className="group";
        return section;
      };
      button(list,"查看街区总图",()=>blueprint({name:"杏子镇总图",source:T.atlas}),"primary");
      const houses=shelf("小屋"),yards=shelf("院子"),streets=shelf("风物和地形");
      for(const [id,site] of plan.district){
        if(id.startsWith("home")){
          const i=Number(id.slice(4));
          button(houses,site.name,()=>visit?studio(T.recipe(i,plots()[i])):edit(i,plots()[i]));
        }else if(id.startsWith("yard")){
          button(yards,site.name,()=>blueprint({...site,name:site.name+"的院子"}));
        }else button(streets,site.name,()=>blueprint(site));
      }
      button(streets,"草帽信使",()=>blueprint({name:"草帽信使",source:T.courier}));
    }
    function landmark(part){
      revert();home=-1;
      const site=plan.district.get(part.root);
      const {center:[x,y,z],size:[w,h,d]}=G.bounds(site.key==="picnic"?[part]:site.parts);
      const island={hall:"钟声岛",stars:"星屿",lodge:"白帆岛",glasshouse:"晴雨岛"}[site.key];
      showCard(site.name,island?label()+" · "+island:label());
      node(letter,"small","Guest "+G.version+" · "+site.parts.length+" 件零件");
      const gift=["boat","sail"].includes(site.key)?"dock":site.key;
      if(!visit&&T.gifts[gift]){
        action("看图纸",()=>blueprint(site));
        action("送"+T.gifts[gift].name,()=>directory(gift),true);
      }else if(site.key==="hall"){
        action("看图纸",()=>blueprint(site));
        action("小镇门牌簿",()=>directory(),true);
      }else{
        action("回全景",leave);
        action("看图纸",()=>blueprint(site),true);
      }
      const bridge=!!site.deck;
      pointOfInterest={x,y,z,angle:site.angle+(bridge?21:12),width:Math.max(7,w+2,d+2),
        height:Math.max(8.4,h+4,w+3,d+3),tilt:bridge?32:28};
      frame();
      postman.walk(T.entrance(plan,site)??{x,z:z+1.92});
    }

    $("directory").onclick=()=>directory();$("plans").onclick=blueprints;
    $("works").onclick=()=>location.href="?mode=free&list=1";
    $("settle").onclick=()=>visit?door(visit.focus):plots().some(Boolean)?directory():door(0);
    $("leave").onclick=leave;
    $("previous").onclick=()=>door((home+total-1)%total);
    $("next").onclick=()=>door((home+1)%total);
    $("reset").onclick=()=>{menu.open=false;leave();};
    window.addEventListener("keydown",e=>{
      if(!e.defaultPrevented&&e.key==="Escape"&&!dialog.open&&!menu.open&&!card.hidden)leave();
    });
    view.events.select=(part,point)=>{
      if(!postman)return;
      if(!card.hidden&&$("neighbors").hidden&&home>=0)return;
      if(part){
        const match=/^(?:home|yard)(\d+)$/.exec(part.root);
        if(match)door(Number(match[1]));
        else landmark(part);
      }else if(postman.floor(point.x,point.z)>=0)postman.walk(point);
      else if(!card.hidden)leave();
    };

    // Open a visit without changing the active district. Keep the fragment
    // until it is explicitly saved or dismissed so the page can be reloaded.
    if(location.hash.startsWith("#visit=")){
      try{visit=await T.unpack(location.hash);render();}
      catch{local();notice("这份邀请无法打开，已回到本机小镇");}
    }
    if(!visit)render();
    T.animate(view,plan);
    postman=T.messenger(view,plan);
    $("directory").hidden=$("plans").hidden=$("settle").hidden=false;
    if(visit)door(visit.focus);
    if(copy){
      history.replaceState(null,"",location.pathname+location.search);
      try{
        const [,id,value]=copy.placement.split(":");
        const at=book.all.findIndex(d=>d.id===id);
        if(at<0||!/^\d$/.test(value)||Number(value)>=total)throw Error("找不到原来的门牌");
        const project=T.projectData(copy),i=Number(value);
        T.fit(G.compileProject(project));
        if(at!==book.active){book.use(at);render();}
        decorate(i,project);
      }catch(e){notice("图纸未放置，"+e.message);}
    }
    window.addEventListener("hashchange",()=>{
      if(location.hash.startsWith("#visit=")||location.hash.startsWith("#copy="))location.reload();
    });
    window.addEventListener("pageshow",e=>{if(e.persisted&&!visit)location.reload();});
  };
})();
