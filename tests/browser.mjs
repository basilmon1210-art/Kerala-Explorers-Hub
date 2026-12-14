// Optional offline browser smoke. Install playwright-core and provide CHROMIUM_PATH.
import {chromium} from "playwright-core";
export async function smoke(app,check){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:[...process.env.KEH_CHROMIUM_ARGS?.split(" ").filter(Boolean)??[],'--disable-dev-shm-usage']});
 try{
 for(const [width,height] of [[390,844],[820,1180],[1440,900]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:width<1000,isMobile:width<1000});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",r=>{
    if(process.env.KEH_IMAGE_FIXTURE&&r.request().resourceType()==="image")return r.fulfill({path:process.env.KEH_IMAGE_FIXTURE,contentType:"image/jpeg"});
    if(!r.request().url().startsWith(app))return r.abort();
    return r.continue();
  });
  for(const path of ["/","/destinations/munnar-tea-gardens"]){
    const result=await page.goto(app+path,{waitUntil:"domcontentloaded"});
    await page.waitForTimeout(500);
    const dims=await page.evaluate(async()=>{
      await document.fonts.ready;
      const start=performance.now();
      for(let i=0;i<8;i++){window.scrollBy({top:200,behavior:"instant"});await new Promise(requestAnimationFrame)}
      return [document.documentElement.scrollWidth,window.innerWidth,scrollY,document.querySelector("h1")?.textContent,performance.now()-start,[...document.images].filter(i=>i.naturalWidth>0).length,performance.getEntriesByType("resource").length]
    });
    console.log("METRICS",width,path,JSON.stringify(dims.slice(4)));
    check("Chromium "+width+" "+path+" scroll, heading and width",result.ok()&&dims[0]<=dims[1]+1&&dims[2]>0&&!!dims[3],JSON.stringify(dims));
  }
  check("Chromium "+width+" no page exceptions",!errors.length,errors.join(",").slice(0,150));await page.close();
 }
 }finally{await browser.close()}
}
