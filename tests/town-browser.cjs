// Independent browser contexts stand in for the host and a visiting friend.
"use strict";
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const {pathToFileURL}=require("node:url"),path=require("node:path");
const url=pathToFileURL(path.resolve(__dirname,"../index.html")).href;
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.EDGE_PATH||undefined,
    args:["--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
  const errors=[];
  async function guest(viewport){
    const page=await browser.newPage({viewport,reducedMotion:"reduce"});
    page.on("pageerror",e=>{errors.push(e.message);console.error(e);});
    page.setDefaultTimeout(14000);
    await page.route("https://estate.raineymisty.com/**",r=>r.abort());
    return page;
  }
  const click=(page,name)=>page.getByRole("button",{name,exact:true}).click();
  const book=p=>p.evaluate(()=>GuestLang.store.read("town-v1",null));
  const address=(page,name)=>page.waitForFunction(n=>document.getElementById("address")?.textContent===n,name);
  async function share(page){
    await click(page,"邀请做客");
    await page.waitForFunction(()=>document.querySelector("#list input")?.value.includes("#visit="));
    const link=await page.locator("#list input").inputValue();
    await page.click("#close");
    return link;
  }
  try{
    const host=await guest({width:1440,height:880});
    await host.goto(url);
    await host.waitForSelector("#settle");
    // Keep an outlying island under the pointer while approaching it.
    await host.mouse.move(267,685);
    await host.mouse.wheel(0,-570);
    await host.waitForTimeout(180);
    await host.mouse.click(267,685);
    await address(host,"白帆船屋");
    await host.click("#leave");
    for(const [x,y,name] of [[771,170,"潮汐会堂"],[1145,176,"北斗观星台"],
      [267,685,"白帆船屋"],[1186,671,"晴雨温室"]]){
      await host.mouse.click(x,y);
      await address(host,name);
      await host.click("#leave");
    }
    await host.mouse.click(503,373);
    await address(host,"杏花小径");
    await click(host,"住这里");
    await host.getByPlaceholder("住客昵称").fill("海风");
    await host.getByPlaceholder(/短笺/).fill("码头见！<b>花</b>");
    await click(host,"松绿");await click(host,"菜园");await click(host,"入住");
    await address(host,"海风的家");
    assert.equal(await host.locator("#letter p").innerText(),"码头见！<b>花</b>");
    await host.click("#leave");await host.mouse.click(314,394);
    await click(host,"送小风车");await host.locator(".entry").first().click();
    await click(host,"保存");
    const saved=await book(host);
    const home=saved.districts[0].plots[0];
    assert.equal(home.garden,2);assert.equal(home.gift,"mill");assert.equal(home.roof,6);
    const link=await share(host);
    const friend=await guest({width:390,height:844});
    await friend.goto(link);
    await address(friend,"海风的家");
    assert.equal(await book(friend),null);
    assert.equal(await friend.locator("#letter b").count(),0);
    assert.ok(await friend.evaluate(()=>document.getElementById("porch").getBoundingClientRect().bottom<
      document.querySelector("footer").getBoundingClientRect().top));
    await click(friend,"收下小镇");
    await click(friend,"改门牌");await click(friend,"琉璃蓝");
    await friend.getByPlaceholder(/短笺/).fill("跟你一起去！");
    await click(friend,"保存");
    await click(friend,"改建");
    await friend.waitForFunction(()=>window.GuestLang?.studio?.editor?.text.includes("屋瓦色 = 琉璃蓝"));
    assert.match(await friend.textContent("#place"),/放回小镇/);
    await friend.evaluate(()=>{
      const ed=GuestLang.studio.editor;
      const from=ed.text.indexOf("墙色 = 奶油");
      ed.changes([{from,to:from+7,insert:"墙色 = 浅杏色"}],{anchor:from});
    });
    await friend.waitForFunction(()=>!document.getElementById("place").disabled);
    await friend.click("#place");
    await address(friend,"确认改建");
    assert.equal((await book(friend)).districts[1].plots[0].project,undefined);
    await friend.locator("#choices .primary").click();
    await address(friend,"海风的家");
    assert.match((await book(friend)).districts[1].plots[0].project.source,/墙色 = 浅杏色/);
    const returned=await share(friend);
    await host.goto(returned);
    await host.waitForSelector('#choices button:text("带回这间")');
    assert.deepEqual(await book(host),saved);
    await click(host,"带回这间");await click(host,"取消");
    assert.deepEqual(await book(host),saved);
    await click(host,"带回这间");await click(host,"确认替换");
    assert.equal((await book(host)).districts[0].plots[0].note,"跟你一起去！");
    await host.reload();await host.click("#settle");
    assert.equal(await host.locator(".entry").count(),7);
    await click(host,"开新街区");
    assert.equal((await book(host)).active,1);
    await click(host,"上一街区");await host.locator(".entry").first().click();
    await address(host,"海风的家");await host.click("#leave");
    await host.click("summary");await host.click("#plans");
    assert.equal(await host.locator(".group button").count(),42);
    await click(host,"潮间海岸");
    await host.waitForFunction(()=>window.GuestLang?.studio?.editor?.text.includes("西岸 = 轮廓"));
    assert.ok(!await host.isDisabled("#place"));
    await friend.goto(url+"?mode=free");
    await friend.click("summary");
    await friend.waitForSelector("#switch");
    assert.equal(await friend.textContent("#switch"),"回小镇");
    assert.deepEqual(errors,[]);
    console.log("Town desktop / mobile, gifts, two-browser invitations, parcel rebuild and safe return passed");
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
