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
    assert.equal(await source.inputValue(),examples["杏子小屋"]);
    assert(await page.evaluate(()=>!!document.querySelector("#view").getContext("webgl2")));
    await shot("guest03");
    await page.selectOption("#entry","檐线");
    await status("单独预览");
    assert.match(await page.textContent("#stats"),/草图/);
    await page.selectOption("#entry","入口");
    assert.match(await page.textContent("#stats"),/3 件/);
    await page.selectOption("#entry","main");
    await source.fill("基面 = 矩形(4, 3)");
    await status("可保存");
    assert(await page.isDisabled("#place"));
    await source.fill("main = 不存在");
    await status("找不到名称");
    assert(await page.isDisabled("#place"));
    assert(await page.isDisabled("#save"));
    await source.fill("main = 木板(宽=2)");
    await status("已生成");
    await source.focus();await source.press("End");await source.press("ArrowLeft");
    const pos=await page.locator("#position[data-handle]").boundingBox();
    await page.mouse.move(pos.x+6,pos.y+7);
    await page.mouse.down();await page.mouse.move(pos.x+30,pos.y+7);await page.mouse.up();
    assert.equal(await source.inputValue(),"main = 木板(宽=2.5)");
    await source.press("Control+z");
    assert.equal(await source.inputValue(),"main = 木板(宽=2)");
    await status("已生成");
    await click("#library");
    await page.getByRole("button",{name:/玻璃廊架/}).click();
    assert.equal(await source.inputValue(),examples["玻璃廊架"]);
    await click("#save");
    await page.reload();
    await status("已生成");
    assert.equal(await source.inputValue(),examples["玻璃廊架"]);
    await click("#place");
    await page.waitForSelector("#placement:not([hidden])");
    assert.equal(await page.textContent("#name"),"玻璃廊架");
    await click("#turn");await click("#confirm");
    await page.reload();
    assert.equal(await page.evaluate(()=>GuestLang.store.read("land",[])[0].project.version),"0.3");
    await click("summary");await click("#works");
    await page.getByRole("button",{name:"编辑"}).click();
    await status("已生成");
    assert.equal(await source.inputValue(),examples["玻璃廊架"]);
    await page.evaluate(()=>GuestLang.store.write("draft",GuestLang.v1.store.example("一箱苹果")));
    await page.goto(build);await page.reload();await status("已生成");
    assert.match(await page.textContent("#version"),/v1/);
    await click("#place");await click("#confirm");
    await page.reload();
    assert.deepEqual(await page.evaluate(()=>GuestLang.store.read("land",[]).map(s=>s.project.version)),["0.3",1]);
    await page.setViewportSize({width:390,height:844});
    await page.goto(build);await status("已生成");
    await click("#library");
    await page.getByRole("button",{name:/圆形花坛/}).click();
    await status("已生成");
    await shot("guest03-mobile");
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    console.log("Guest 0.3 browser preview, draft, undo, land, v1 and mobile checks passed");
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
