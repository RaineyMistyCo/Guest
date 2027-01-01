// Optional browser integration test. Supply Playwright and set EDGE_PATH or use bundled Chromium.
"use strict";
const assert=require("node:assert/strict");
const {pathToFileURL}=require("node:url");
const path=require("node:path");
const {chromium}=require("playwright");

(async()=>{
  const browser=await chromium.launch({
    executablePath:process.env.EDGE_PATH||undefined,
    args:["--enable-unsafe-swiftshader","--use-angle=swiftshader"]
  });
  try {
    const page=await browser.newPage({viewport:{width:1160,height:740},reducedMotion:"reduce"});
    const errors=[];
    page.setDefaultTimeout(3900);
    page.on("pageerror",e=>{errors.push(e);console.error(e);});
    page.on("dialog",d=>d.accept());
    await page.route("https://estate.raineymisty.com/**",route=>route.abort());
    const build=pathToFileURL(path.join(__dirname,"../build/index.html")).href;
    const source=page.locator("#source");
    const code=()=>page.evaluate(()=>GuestLang.studio.editor.text);
    const fill=src=>page.evaluate(src=>{
      const ed=GuestLang.studio.editor;
      ed.changes([{from:0,to:ed.text.length,insert:src}],{anchor:src.length});
    },src);
    const click=s=>page.locator(s).first().click();
    const status=t=>page.waitForFunction(t=>document.querySelector("#status")?.textContent.includes(t),t);
    const shot=async name=>{
      if(process.env.GUEST_SCREENSHOTS)await page.screenshot({path:path.join(process.env.GUEST_SCREENSHOTS,name+".png")});
    };

    page.on("console",msg=>{if(msg.type()==="error"&&!msg.text().includes("net::ERR")){errors.push(msg.text());console.log("console:",msg.text().slice(0,320));}});
    await page.goto(build);await status("已生成");
    const go=(from,to=from)=>page.evaluate(([from,to])=>GuestLang.studio.editor.goto(from,to),[from,to]);
    const ready=()=>page.waitForFunction(()=>document.querySelector("#status").textContent!=="检查中…");
    const info=()=>page.evaluate(()=>({text:GuestLang.studio.editor.text,sel:GuestLang.studio.editor.selection.from,
      status:document.querySelector("#status").textContent,options:[...document.querySelectorAll(".cm-completionLabel")].map(n=>n.textContent)}));
    const type=async text=>{await source.focus();await page.keyboard.insertText(text);};
    const wait=ms=>page.waitForTimeout(ms);
    const put=async text=>{await fill(text);await ready();await go(text.length);};
    const waitOptions=async label=>{
      await page.waitForFunction(label=>[...document.querySelectorAll(".cm-completionLabel")].some(e=>e.textContent===label),label,{timeout:3000});
    };
    const press=key=>page.keyboard.press(key);
    try{
      await page.setViewportSize({width:1366,height:820});
      await page.locator(".gi-variable").filter({hasText:"四周木窗"}).first().hover();
      await page.waitForSelector(".guest-hover");await click(".guest-hover summary");
      await page.waitForSelector(".guest-hover img");await wait(200);await shot("hover");
      assert.match(await page.textContent(".guest-hover"),/零件 40/);
      await page.mouse.move(2,4);
      await put("木窗{宽=1}=木板{宽=宽}\n地板=木板\nmain=");
      await type("mc");await waitOptions("木窗");await press("Tab");
      assert.match(await code(),/main=木窗$/);
      await press("Control+z");
      await put("地板=木板\nmain=");await type("db");await waitOptions("地板");await press("Tab");
      assert.match(await code(),/main=地板$/);
      await type(".");await waitOptions("顶面");await shot("member");
      await press("Escape");
      await put("main=木板");await page.keyboard.type("{");await wait(230);
      assert.match(await code(),/木板\{\}/);
      await type("颜色=");await waitOptions("松绿");await wait(450);await shot("palette");
      assert(await page.isVisible("#signature"));
      assert.match(await page.textContent("#signature strong"),/颜色/);
      await press("ArrowDown");await wait(250);
      assert.equal(await code(),"main=木板{颜色=}");
      assert(await page.isVisible("#previewMode"));
      await page.locator(".cm-completionLabel").filter({hasText:"松绿"}).click();await status("已生成");
      assert.equal(await code(),"main=木板{颜色=松绿}");
      await put("柱脚=矩形(2,3).内部\nmain=木柱 在");await type(" ");await wait(300);
      await page.waitForSelector(".gi-ghost");await shot("ghost");await press("Tab");
      assert.match(await code(),/在 柱脚.顶点$/);await status("已生成");
      await put("");await type("函数");await press("Tab");assert.match(await code(),/函数名\(参数\)/);
      await type("制作");await press("Tab");await type("尺寸");assert.match(await code(),/制作\(尺寸\)/);
      await put("main=木板 铺 矩形(4,5)");await status("需要材料和区域");
      await press("Control+.");await wait(200);await shot("repair");await click("button.fix");await status("已生成");
      assert.match(await code(),/\.内部$/);
      const src="地板 = 木板{宽=3}\n顶板 = 上移(地板, 2)\nmain = 地板 + 顶板";
      await put(src);await go(src.lastIndexOf("地板")+1);await press("F12");
      assert.equal((await info()).sel,0);
      assert(await page.locator(".gi-ref").count()>=3);
      await press("Shift+F12");assert.equal(await page.locator("#panelBody button").count(),3);await press("Escape");
      await press("Alt+F12");assert.match(await page.textContent("#panelBody pre"),/宽=3/);await press("Escape");
      await press("F2");await page.locator("#panelBody input").fill("底板");await press("Enter");await status("已生成");
      assert.equal(await code(),src.replaceAll("地板","底板"));
      await press("Control+z");assert.equal(await code(),src);await ready();
      await press("Control+Shift+o");await shot("outline");await press("Escape");
      await press("Control+f");await page.waitForSelector(".cm-search");await press("Escape");
      await click('[data-command="tools"]');await shot("tools");await click('[data-action="history"]');
      assert(await page.locator("#panelBody details").count()>0);await click("#dismiss");
      await put("main=木板{宽=2}");await status("已生成");
      const num=await page.locator(".gi-number").first().boundingBox();
      await page.mouse.move(num.x+3,num.y+5);await page.mouse.down();await page.mouse.move(num.x+27,num.y+5);await page.mouse.up();
      assert.equal(await code(),"main=木板{宽=2.5}");await press("Control+z");assert.equal(await code(),"main=木板{宽=2}");
      await put("板材=木板{宽=2}\nmain=板材");await press("Control+Enter");await wait(250);
      const scene=await page.locator("#view").boundingBox();await page.mouse.click(scene.x+scene.width/2,scene.y+scene.height/2);
      assert.equal((await info()).sel,0);await go((await code()).length);
      await click("#pick");await page.mouse.click(scene.x+scene.width/2,scene.y+scene.height/2);
      assert.match(await code(),/板材板材$/);
      await put("地板=木板\nmain=");await source.focus();
      const client=await page.context().newCDPSession(page);
      await client.send("Input.imeSetComposition",{text:"diban",selectionStart:5,selectionEnd:5});
      await client.send("Input.insertText",{text:"地板"});await status("已生成");
      assert.equal(await code(),"地板=木板\nmain=地板");
      await put("main=木板 铺 矩形(4,5).内部");
      await go(13);await click('[data-command="tools"]');await click('[data-action="named"]');await ready();
      assert.equal(await code(),"main=木板 铺 矩形(宽=4,高=5).内部");
      await click('[data-command="tools"]');await click('[data-action="history"]');
      await click("#panelBody summary");await click("#panelBody details button");await ready();
      assert.equal(await code(),"main=木板 铺 矩形(4,5).内部");
      await press("Control+z");assert.equal(await code(),"main=木板 铺 矩形(宽=4,高=5).内部");
      await press("Control+y");assert.equal(await code(),"main=木板 铺 矩形(4,5).内部");
      await put("main=木板");await press("Control+/");assert.match(await code(),/^\/\//);await press("Control+/");
      await press("Shift+Alt+ArrowDown");assert.equal((await code()).split("\n").length,2);
      await press("Control+Alt+ArrowUp");assert.equal(await page.evaluate(()=>GuestLang.studio.editor.view.state.selection.ranges.length),2);
      await put("层高 = 2.5\n地板 = 木板{厚=0.15}\n实际柱高 = 层高 - 地板.厚\nmain = 地板 + 木柱{高=实际柱高}");
      assert.equal(await page.textContent(".gi-value"),"= 2.35 m");
      await page.evaluate(()=>{window.clip="";document.addEventListener("copy",e=>{window.clip=e.clipboardData.getData("text/plain");e.preventDefault();},{once:true});});
      await press("Control+a");await press("Control+c");assert.equal(await page.evaluate(()=>window.clip),await code());
      await put("制板() = {\n    地板 = 木板\n    返回(地板)\n}\nmain = 制板()");
      await page.locator(".gi-lens").first().click();assert.equal(await page.locator("#panelBody button").count(),2);await press("Escape");
      await page.locator('.cm-foldGutter span[title="折叠"]:visible').first().click();
      assert(await page.isVisible(".cm-foldPlaceholder"));await click(".cm-foldPlaceholder");
      await put("制板() = ");await page.keyboard.type("{");await press("Enter");
      assert.match(await code(),/\n    /);
      await page.setViewportSize({width:390,height:844});
      await put("main=木板{颜色=");await type("松");await waitOptions("松绿");await wait(250);await shot("phone-palette");
      await press("Escape");await click("#symbols button:nth-child(5)");assert.match(await code(),/松\{\}/);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.deepEqual(errors,[]);
      console.log("Guest IDE navigation, completion, live preview, snippets, rename, quick fixes, 3D pick, drag, IME and mobile passed");
    }catch(e){const log=await info();console.log({...log,text:log.text.slice(0,120)});await shot("failure");throw e;}
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
