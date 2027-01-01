import {EditorState,StateEffect,StateField,Prec} from "@codemirror/state";
import {EditorView,Decoration,WidgetType,drawSelection,keymap,lineNumbers,highlightActiveLine,highlightActiveLineGutter,
  hoverTooltip,rectangularSelection,crosshairCursor,dropCursor,placeholder,tooltips} from "@codemirror/view";
import {history,historyKeymap,defaultKeymap,undo,redo,indentWithTab,insertNewlineAndIndent,
  toggleComment,moveLineUp,moveLineDown,copyLineDown,copyLineUp,addCursorAbove,addCursorBelow,isolateHistory} from "@codemirror/commands";
import {bracketMatching,indentService,indentUnit,foldGutter,foldService,foldKeymap,unfoldEffect,foldedRanges} from "@codemirror/language";
import {search,searchKeymap,openSearchPanel,selectNextOccurrence} from "@codemirror/search";
import {autocompletion,acceptCompletion,closeBrackets,closeBracketsKeymap,snippet,selectedCompletion,
  startCompletion,closeCompletion,nextSnippetField,hasNextSnippetField,insertCompletionText} from "@codemirror/autocomplete";
import {setDiagnostics} from "@codemirror/lint";
import {pinyin} from "pinyin-pro";

const G=window.GuestLang,I=G.intelligence;
const pronounce=new Map();
function phonetic(name){
  if(!pronounce.has(name)){
    if(pronounce.size>2000)pronounce.clear();
    const syllables=pinyin(name,{toneType:"none",type:"array",nonZh:"consecutive"});
    pronounce.set(name,[syllables.map(s=>s[0]).join(""),syllables.join("")].map(s=>s.toLowerCase()));
  }
  return pronounce.get(name);
}
const phrases={"Find":"查找","Replace":"替换","next":"下一个","previous":"上一个","all":"全部","replace":"替换",
  "replace all":"全部替换","match case":"区分大小写","regexp":"正则","by word":"整词","close":"关闭","Fold line":"折叠",
  "Unfold line":"展开","Go to line":"跳到行","go":"前往","No matches":"无匹配","Completions":"补全","Diagnostics":"问题"};
const el=(name,cls,text)=>{
  const node=document.createElement(name);node.className=cls;if(text)node.textContent=text;return node;
};
const refresh=StateEffect.define(),repaint=StateEffect.define();
const staticInfo=source=>I.analyze(source,{phonetic});
const lineWidget=(info,ui)=>{
  const node=el(info.kind==="lens"?"button":"span","gi-"+info.kind);
  node.setAttribute("aria-hidden","true");
  if(info.kind==="color"||info.kind==="stock"){
    const spec=G.materials.get(info.text);
    node.style.setProperty("--chip",G.colors[info.text]??G.colors[G.swatches[spec.hue]]);
    if(spec)node.dataset.shape=spec.profile;
    node.title=info.text;
  }else{
    node.textContent=info.text;
    if(info.kind==="lens"){
      node.tabIndex=-1;
      node.onclick=()=>ui.command("refs",info.from);
    }
  }
  return node;
};
class Hint extends WidgetType{
  constructor(info,ui){super();this.info=info;this.ui=ui;}
  eq(other){const {from,text,kind}=this.info;return from===other.info.from&&text===other.info.text&&kind===other.info.kind;}
  toDOM(){return lineWidget(this.info,this.ui);}
}
function create(parent,ui){
  let legacy=false,showHints=true,previewTimer,layoutTimer,previewKey=null;
  let view;
  const analyze=(text,options)=>I.analyze(text,{...options,phonetic});
  const data=StateField.define({
    create:state=>staticInfo(legacy?"":state.doc.toString()),
    update(a,tr){
      for(const e of tr.effects)if(e.is(refresh))return e.value;
      if(!tr.docChanged||legacy)return a;
      return staticInfo(tr.newDoc.toString());
    }
  });
  function suggest(a,pos,explicit){
    if(legacy||pos!==view?.state.selection.main.head&&!explicit)return;
    return a.complete(pos,explicit);
  }
  function decorations(state){
    const a=state.field(data),ranges=[],selection=state.selection.main;
    const current=a.tokenAt(selection.head);
    for(const t of a.tokens){
      const classes=[];
      if(t.kind!=="punct")classes.push("gi-"+t.role);
      if(t.match||t.close)classes.push("gi-pair"+(t.depth%3));
      if(current?.symbol&&t.symbol===current.symbol&&view?.hasFocus)classes.push("gi-ref");
      if(classes.length)ranges.push(Decoration.mark({class:classes.join(" ")}).range(t.from,t.to));
    }
    const lines=state.doc;
    for(let i=1;i<=lines.lines;i++){
      const line=lines.line(i);
      const width=line.text.match(/^[ \t]+/)?.[0].replace(/\t/g,"    ").length;
      if(width>=4)ranges.push(Decoration.line({attributes:{class:"gi-indent",style:"--indent:"+Math.floor(width/4)*4+"ch"}}).range(line.from));
    }
    const add=h=>{
      const before=["stock","color","param","lens"].includes(h.kind);
      const block=h.kind==="lens";
      const pos=block?lines.lineAt(h.from).from:h.from;
      const side=block?-10:h.kind==="param"?-3:before?-1:h.kind==="unit"?1:2;
      ranges.push(Decoration.widget({widget:new Hint(h,ui),side,block}).range(pos));
    };
    if(showHints)for(const h of a.hints)add(h);
    if(!legacy&&selection.empty&&view?.hasFocus&&!view.composing){
      const before=a.source.slice(Math.max(0,selection.head-10),selection.head);
      if(/[在贴铺沿][ \t]*$/.test(before)){
        const ghost=a.complete(selection.head)?.ghost;
        if(ghost)add({kind:"ghost",from:selection.head,text:ghost});
      }
    }
    return Decoration.set(ranges,true);
  }
  const visual=StateField.define({
    create:decorations,
    update(old,tr){
      if(tr.docChanged||tr.selection||tr.effects.some(e=>e.is(refresh)||e.is(repaint)))return decorations(tr.state);
      return old;
    },
    provide:f=>EditorView.decorations.from(f)
  });
  function completion(context){
    if(view.composing)return null;
    const result=suggest(context.state.field(data),context.pos,context.explicit);
    if(!result)return null;
    return {from:result.from,to:result.to,filter:false,options:result.items.map(item=>{
      const insert=item.insert??item.label;
      const option={...item,range:result,insert};
      if(item.snippet)option.apply=snippet(item.snippet);
      else if(item.call&&!context.state.sliceDoc(result.to,result.to+1).match(/[(（]/)){
        option.apply=snippet(insert+"(#{0})");option.insert=insert+"()";
      }else option.apply=insert;
      return option;
    })};
  }
  function tab(v){
    if(v.composing)return false;
    const range=v.state.selection.main;
    const a=v.state.field(data),t=a.tokenAt(range.head);
    if(range.empty&&!legacy&&t&&Object.hasOwn(I.snippets,t.v)&&t.to===range.head){
      snippet(I.snippets[t.v])(v,undefined,t.from,t.to);return true;
    }
    if(hasNextSnippetField(v.state))return nextSnippetField(v);
    if(range.empty&&/[在贴铺沿][ \t]*$/.test(a.source.slice(Math.max(0,range.head-10),range.head))){
      const ghost=a.complete(range.head)?.ghost;
      if(ghost&&!selectedCompletion(v.state)){
        v.dispatch(insertCompletionText(v.state,ghost,range.head,range.head));return true;
      }
    }
    return acceptCompletion(v);
  }
  function showPreview(){
    const item=selectedCompletion(view.state);
    if(item===previewKey)return;
    previewKey=item;
    clearTimeout(previewTimer);
    if(!item||item.snippet||view.composing){ui.preview(null);return;}
    previewTimer=setTimeout(()=>{
      const text=view.state.doc.toString(),{from,to}=item.range;
      ui.preview({...item,text:text.slice(0,from)+item.insert+text.slice(to)});
    },125);
  }
  function goto(from,to=from){
    if(!Number.isInteger(from))return;
    const state=view.state;
    from=Math.max(0,Math.min(state.doc.length,from));to=Math.max(from,Math.min(state.doc.length,to));
    const effects=[EditorView.scrollIntoView(from,{y:"nearest",yMargin:48})];
    foldedRanges(state).between(from,to,(a,b)=>{effects.push(unfoldEffect.of({from:a,to:b}));});
    view.dispatch({selection:{anchor:from,head:to},effects});
    view.focus();
  }
  function changes(edits,selection){
    if(!edits.length)return;
    view.dispatch({changes:edits,selection,scrollIntoView:true,annotations:isolateHistory.of("full"),userEvent:"input.guest"});
  }
  function refreshAnalysis(a){
    const diagnostics=a.diagnostics.map(d=>({
      from:d.from,to:d.to,severity:d.severity,message:d.message+(d.path?.length>1?" · "+d.path.join(" → "):""),
      actions:d.fixes.map(f=>({name:f.title,apply:()=>{if(view.state.doc.toString()===a.source)changes(f.changes);}}))
    }));
    const spec=setDiagnostics(view.state,diagnostics);
    view.dispatch(spec,{effects:refresh.of(a)});
  }
  function scheduleLayout(){
    cancelAnimationFrame(layoutTimer);
    layoutTimer=requestAnimationFrame(()=>{
      const state=view.state,a=state.field(data),p=state.selection.main;
      const sig=!legacy&&p.empty&&view.hasFocus&&!view.composing&&a.callAt(p.head);
      ui.signature(sig,sig&&view.coordsAtPos(p.head));
      const top=view.lineBlockAtHeight(Math.max(0,view.scrollDOM.scrollTop+view.documentPadding.top)).from;
      const owner=a.ownerAt(top);
      ui.sticky(owner?.decl.fn&&top>owner.from?owner:null);
    });
  }
  const command=name=>()=>{ui.command(name);return true;};
  const bindings=[
    {key:"F2",run:command("rename")},{key:"F12",run:command("definition")},
    {key:"Alt-F12",run:command("peek")},{key:"Shift-F12",run:command("refs")},
    {key:"Mod-.",run:command("problems")},{key:"Mod-Shift-o",run:command("outline")},
    {key:"Mod-Shift-p",run:command("tools")},{key:"Shift-Alt-f",run:command("format")},
    {key:"Mod-Shift-f",run:command("format")},{key:"Mod-/",run:toggleComment},
    {key:"Alt-ArrowUp",run:moveLineUp},{key:"Alt-ArrowDown",run:moveLineDown},
    {key:"Shift-Alt-ArrowDown",run:copyLineDown},{key:"Shift-Alt-ArrowUp",run:copyLineUp},
    {key:"Mod-Alt-ArrowUp",run:addCursorAbove},{key:"Mod-Alt-ArrowDown",run:addCursorBelow},
    {key:"Mod-d",run:selectNextOccurrence},{key:"Mod-Shift-k",run:command("pick")},
    {key:"Mod-=",run:command("larger")},{key:"Mod--",run:command("smaller")},
    {key:"Ctrl-Space",run:startCompletion},{key:"Tab",run:tab},
    {key:"Escape",run:v=>closeCompletion(v)||ui.escape()},
    {key:"Mod-Enter",run:command("rebuild")},{key:"Mod-s",run:command("save")}
  ];
  const extensions=[
    data,visual,EditorState.allowMultipleSelections.of(true),EditorState.tabSize.of(4),indentUnit.of("    "),
    EditorState.phrases.of(phrases),EditorState.languageData.of(()=>[{commentTokens:{line:"//"},closeBrackets:{brackets:["(","[","{","（","【","｛"]}}]),
    lineNumbers(),highlightActiveLineGutter(),highlightActiveLine(),drawSelection(),dropCursor(),rectangularSelection(),crosshairCursor(),
    history(),search({top:true}),bracketMatching(),closeBrackets(),placeholder("main = 木板"),
    EditorView.lineWrapping,EditorView.contentAttributes.of({id:"source","aria-label":"作品源码",spellcheck:"false",autocapitalize:"off",autocomplete:"off"}),
    foldGutter(),foldService.of((state,from,to)=>{
      const open=state.field(data).pairs.filter(p=>p.from>=from&&p.from<=to&&p.match.from>to).sort((a,b)=>a.from-b.from)[0];
      return open?{from:open.to,to:open.match.from}:null;
    }),
    indentService.of((context,pos)=>{
      const state=context.state,a=state.field(data);
      const line=state.doc.lineAt(pos),before=state.sliceDoc(line.from,pos),next=context.textAfterPos(pos).trimStart();
      const t=a.at(pos-1),open=t?.close?t:t?.outer;
      if(!open)return /[=+*/在贴铺沿-]\s*$/.test(before)?4:0;
      return (open.depth+(next.startsWith(open.close)?0:1))*4;
    }),
    tooltips({parent:document.body}),
    hoverTooltip((v,pos)=>{
      if(legacy||v.composing||selectedCompletion(v.state))return null;
      const a=v.state.field(data),info=a.hover(pos);
      if(!info)return null;
      return {pos:info.token.from,end:info.token.to,above:true,create:()=>{
        const dom=ui.hover(info,a);return {dom,destroy:()=>ui.hoverEnd()};
      }};
    },{hoverTime:330,hideOnChange:true}),
    autocompletion({override:[completion],activateOnTypingDelay:65,interactionDelay:0,maxRenderedOptions:24,
      icons:false,addToOptions:[{position:10,render:c=>{
        const node=el("span","gi-option",c.stock||c.color?"":c.type==="function"?"ƒ":c.type==="property"?"·":c.type==="text"?"{}":"◇");
        if(c.color||c.stock)node.style.background=c.color??G.colors[G.swatches[G.materials.get(c.stock).hue]];
        return node;
      }}]}),
    Prec.highest(keymap.of(bindings)),keymap.of([...closeBracketsKeymap,...historyKeymap,...searchKeymap,...foldKeymap,...defaultKeymap,indentWithTab]),
    EditorView.domEventHandlers({
      scroll:scheduleLayout,
      pointerdown(event,v){
        if(event.button||event.pointerType==="touch"||event.altKey||event.shiftKey||v.composing)return;
        const p=v.posAtCoords({x:event.clientX,y:event.clientY});
        if(p==null)return;
        if(event.metaKey||event.ctrlKey){ui.command("definition",p);event.preventDefault();return true;}
        if(event.target.closest(".gi-number")&&ui.drag(event,p)){event.preventDefault();return true;}
      },
      compositionend(){setTimeout(()=>{if(!view.composing&&!legacy){ui.settle();scheduleLayout();}},35);}
    }),
    EditorView.updateListener.of(u=>{
      if(u.docChanged)ui.input(u.state.doc.toString(),u.view.composing);
      if(u.docChanged||u.selectionSet||u.focusChanged||u.transactions.some(tr=>tr.effects.some(e=>e.is(refresh)))){
        ui.caret(u.state.field(data),u.state.selection.main,u.view.hasFocus);
      }
      if(u.focusChanged)queueMicrotask(()=>view.dispatch({effects:repaint.of(null)}));
      if(u.docChanged||u.selectionSet||u.focusChanged||u.geometryChanged||u.viewportChanged)scheduleLayout();
      if(!legacy)queueMicrotask(showPreview);
    })
  ];
  const state=doc=>EditorState.create({doc,extensions});
  view=new EditorView({state:state(""),parent});
  view.scrollDOM.addEventListener("scroll",scheduleLayout);
  return {
    view,analyze,refresh:refreshAnalysis,get info(){return view.state.field(data);},
    get text(){return view.state.doc.toString();},get selection(){return view.state.selection.main;},
    open(text,old){
      legacy=old;clearTimeout(previewTimer);previewKey=null;
      view.setState(state(text));view.scrollDOM.scrollTop=view.scrollDOM.scrollLeft=0;scheduleLayout();
    },
    goto,changes,focus:()=>view.focus(),close:()=>closeCompletion(view),
    hints(enabled){showHints=enabled;view.dispatch({effects:repaint.of(null)});},
    insert(text){
      view.focus();
      const pos=view.state.selection.main.from;
      const pair=["()","[]","{}"].includes(text);
      view.dispatch({...view.state.replaceSelection(text),...(pair?{selection:{anchor:pos+1}}:{}),scrollIntoView:true,userEvent:"input.type"});
    },
    run(action){
      view.focus();
      const fn={search:openSearchPanel,complete:startCompletion,undo,redo,comment:toggleComment,
        newline:insertNewlineAndIndent,duplicate:copyLineDown,tab:v=>tab(v)||indentWithTab.run(v)}[action];
      return fn?.(view);
    }
  };
}
window.GuestEditor={create};
