const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const mimes={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
module.exports=async function testFixture(root,visit){
 const route='/oscillation-puzzle/';
 const server=http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://localhost');
   if(!url.pathname.startsWith(route))throw Error('route mismatch');
   const name=url.pathname.slice(route.length)||'index.html';
   const ext=path.extname(name);
   if(!mimes[ext]||!/^[A-Za-z0-9_.-]+$/.test(name))throw Error('not approved');
   res.setHeader('Content-Type',mimes[ext]);res.end(await fs.readFile(path.join(root,name)));
  }catch{res.writeHead(404).end();}
 });
 await new Promise((ok,no)=>{server.on('error',no);server.listen(0,'127.0.0.1',ok);});
 const url='http://127.0.0.1:'+server.address().port+route;let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true});
  const receipts=[];
  for(const width of [320,390,1280]){
   const page=await browser.newPage({viewport:{width,height:800},reducedMotion:'reduce'}),requests=[],errors=[];
   page.on('request',r=>requests.push([r.method(),r.url()]));page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
   const res=await page.goto(url,{waitUntil:'networkidle'});assert.equal(res.status(),200);
   const receipt=await visit(page,{width,url});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width,'overflow');
   assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
   assert.deepEqual(errors,[]);
   assert.ok(requests.every(([method,u])=>method==='GET'&&u.startsWith(url)),JSON.stringify(requests));
   receipts.push({width,...receipt,externalRequests:0,storageKeys:0,errors:[]});
   await page.close();
  }
  console.log(JSON.stringify({chromium:browser.version(),receipts}));
 }finally{await browser?.close();await new Promise(ok=>server.close(ok));}
};
