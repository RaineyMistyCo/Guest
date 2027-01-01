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
    page.setDefaultTimeout(10000);
    page.on("pageerror",e=>{errors.push(e);console.error(e);});
    page.on("dialog",d=>d.accept());
    await page.route("https://estate.raineymisty.com/**",route=>route.abort());
    const home=pathToFileURL(path.join(__dirname,"../index.html")).href;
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
    await page.goto(home);
    assert.equal(await page.locator("#works").isDisabled(),false);
    await click(".build");
    await status("已生成");
    const examples=await page.evaluate(()=>GuestLang.examples);
    assert.equal(await code(),examples["杏子小屋"]);
    assert(await page.evaluate(()=>!!document.querySelector("#view").getContext("webgl2")));
    await shot("guest03");
    await page.selectOption("#entry","屋檐轮廓");
    await status("单独预览");
    assert.match(await page.textContent("#stats"),/草图/);
    await page.selectOption("#entry","正门");
    assert.match(await page.textContent("#stats"),/3 件/);
    await page.selectOption("#entry","main");
    await click("#library");
    assert.deepEqual(await page.locator("#content section h3").allTextContents(),["建造作品","原型与属性","改动对照","几何试验"]);
    assert.equal(await page.locator(".examples button").count(),Object.keys(examples).length-1);
    await shot("gallery");
    for(const name of ["风车","风车·六叶","吊桥","小船","椅子","螺旋楼梯","杏子小屋·展开围面","木板派生","木窗派生","屋顶缺口"]){
      await page.getByRole("button",{name,exact:true}).click();
      assert.equal(await code(),examples[name]);
      assert(!await page.isDisabled("#place"));
      if(name==="风车"||name==="吊桥")await shot(name);
      if(name==="木板派生"){
        await shot(name);
        await page.selectOption("#entry","薄桃木");
        assert.match(await page.textContent("#stats"),/属性集 · 2 项/);
        await page.selectOption("#entry","main");
      }
      if(name==="木窗派生"){
        await shot(name);
        assert.match(await page.textContent("#stats"),/50 件/);
        assert.match(await page.locator("#source .gi-prototype").first().textContent(),/木窗/);
        await page.selectOption("#entry","木窗");
        await status("单独预览");
        await page.selectOption("#entry","main");
      }
      if(name==="屋顶缺口"){
        await status("第 3 项");
        await fill(examples[name].replace("缺口前后偏移 = 2","缺口前后偏移 = 4"));
        await status("已生成");
      }
      await click("#library");
    }
    await page.getByRole("button",{name:/围面试验/}).click();
    assert.equal(await code(),examples["围面试验"]);
    assert.match(await code(),/立柱组\[\+1\]/);
    assert.match(await page.textContent("#stats"),/14 件/);
    await shot("enclosure");
    await fill(examples["围面试验"].replace("边数=6","边数=8"));
    await page.waitForFunction(()=>document.querySelector("#stats").textContent.includes("18 件"));
    await fill("甲=矩形(2,2).顶点\n乙=正多边形(5,2).顶点\nmain=木梁 沿 连(甲[],乙[])");
    await status("必须等长");
    assert(await page.isDisabled("#place"));
    await fill("基面 = 矩形(4, 3)");
    await status("可保存");
    assert(await page.isDisabled("#place"));
    await fill("main = 不存在");
    await status("找不到名称");
    assert(await page.isDisabled("#place"));
    assert(await page.isDisabled("#save"));
    await fill("main = 木板(宽=2)");
    await status("花括号");
    await fill("main = 木板{宽=2}");
    await status("已生成");
    await source.focus();await source.press("End");await source.press("ArrowLeft");
    const pos=await page.locator("#position[data-handle]").boundingBox();
    await page.mouse.move(pos.x+6,pos.y+7);
    await page.mouse.down();await page.mouse.move(pos.x+30,pos.y+7);await page.mouse.up();
    assert.equal(await code(),"main = 木板{宽=2.5}");
    await source.press("Control+z");
    assert.equal(await code(),"main = 木板{宽=2}");
    await status("已生成");
    await click("#library");
    await page.getByRole("button",{name:/玻璃廊架/}).click();
    assert.equal(await code(),examples["玻璃廊架"]);
    await click("#save");
    await page.reload();
    await status("已生成");
    assert.equal(await code(),examples["玻璃廊架"]);
    await click("#place");
    await page.waitForSelector("#placement:not([hidden])");
    assert.equal(await page.textContent("#name"),"玻璃廊架");
    await click("#turn");await click("#confirm");
    await page.reload();
    assert.equal(await page.evaluate(()=>GuestLang.store.read("land",[])[0].project.version),"0.4");
    await click("summary");await click("#works");
    await page.getByRole("button",{name:"编辑"}).click();
    await status("已生成");
    assert.equal(await code(),examples["玻璃廊架"]);
    await page.evaluate(()=>GuestLang.store.write("draft",GuestLang.v1.store.example("一箱苹果")));
    await page.goto(build);await page.reload();await status("已生成");
    assert.match(await page.textContent("#version"),/v1/);
    await click("#place");await click("#confirm");
    await page.reload();
    assert.deepEqual(await page.evaluate(()=>GuestLang.store.read("land",[]).map(s=>s.project.version)),["0.4",1]);
    await page.setViewportSize({width:390,height:844});
    await page.goto(build);await status("已生成");
    await click("#library");
    await shot("gallery-mobile");
    await page.getByRole("button",{name:"风车",exact:true}).click();
    await status("已生成");
    await shot("windmill-mobile");
    assert(await source.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await click("#library");
    await page.getByRole("button",{name:/圆形花坛/}).click();
    await status("已生成");
    await shot("guest03-mobile");
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    console.log("Guest 0.4 browser preview, draft, undo, land, v1 and mobile checks passed");
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
