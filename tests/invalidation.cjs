// Exercise the actual editor as a local file, including worker cancellation.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {pathToFileURL}=require('node:url')
async function run(){
 const {createPageCache}=await import('../src/pageCache.mjs')
 const cache=createPageCache({limit:5}),a={},other={},third={}
 cache.put(a,'A4',new Uint8Array(3))
 cache.put(other,'A4',new Uint8Array(2))
 assert.equal(cache.get(a,'A3'),undefined)
 assert.equal(cache.get(a,'A4').length,3)
 cache.put(third,'A4',new Uint8Array(2))
 assert.equal(cache.get(other,'A4'),undefined,'Evict least recently used page')
 cache.put(a,'A3',new Uint8Array(1))
 assert.equal(cache.get(a,'A4'),undefined)
 cache.prune([third])
 assert.equal(cache.get(a,'A3'),undefined)
 assert.equal(cache.get(third,'A4').length,2)
 const b=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{
  const p=await b.newPage({offline:true,acceptDownloads:true})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  await p.addInitScript(()=>{
   window.encoded=0
   const encode=HTMLCanvasElement.prototype.toBlob
   HTMLCanvasElement.prototype.toBlob=function(callback,type,quality){
    if(type==='image/jpeg'&&quality===0.78)window.encoded++
    return encode.call(this,callback,type,quality)
   }
   window.assemblies=0
   window.Worker=class extends Worker{
    postMessage(payload,...rest){
     if(payload.sheets)window.assemblies++
     return super.postMessage(payload,...rest)
    }
   }
  })
  await p.goto(pathToFileURL(path.resolve('dist/PDF-Studio.html')).href)
  await p.waitForFunction(()=>!!document.getElementById('demo').onclick)
  const links=await p.locator('footer a').evaluateAll(nodes=>nodes.map(n=>n.href))
  assert.deepEqual(links,['https://github.com/devesh813','https://github.com/devesh813/pdfstudio','https://github.com/devesh813/pdfstudio/issues/new'])
  const finished=()=>p.waitForFunction(()=>document.getElementById('sizePair').textContent.includes('≈'))
  const count=()=>p.evaluate(()=>window.assemblies)
  async function save(){
   const [d]=await Promise.all([p.waitForEvent('download'),p.click('#save')])
   return fs.readFileSync(await d.path())
  }
  await p.click('#demo')
  await p.waitForFunction(()=>window.assemblies>0)
  await p.selectOption('#format','A3')
  await p.click('#blank')
  await finished()
  const initial=await count(),first=await save()
  await p.fill('#filename','A renamed document')
  assert.ok(first.equals(await save()))
  assert.equal(await count(),initial,'An unchanged document was rebuilt')
  await p.selectOption('#scope','range')
  await p.fill('#ranges','2, 1')
  const range=await save()
  await finished()
  assert.equal(await count(),initial+1,'Sizing and immediate export must share one assembly')
  assert.ok(!first.equals(range))
  await p.selectOption('#color','Grayscale')
  await p.selectOption('#format','A5')
  const gray=await save()
  assert.ok(!range.equals(gray))
  await p.click('#clear')
  await p.setInputFiles('#files',{name:'check.pdf',mimeType:'application/pdf',buffer:gray})
  await p.waitForSelector('.tile:nth-child(2)')
  assert.equal(await p.locator('.tile').count(),2)
  await p.selectOption('#scope','all')
  await p.selectOption('#color','Original')
  await p.selectOption('#format','A4')
  await p.check('#numbering')
  await finished()
  const numbered=await save()
  assert.ok(!gray.equals(numbered))
  const encodes=()=>p.evaluate(()=>window.encoded)
  const before=await encodes()
  await p.evaluate(()=>{window.firstTile=document.querySelector('.tile')})
  await p.click('#later')
  await finished()
  assert.equal(await encodes(),before+2,'Both page numbers must change')
  assert.ok(await p.evaluate(()=>document.querySelectorAll('.tile')[1]===window.firstTile))
  await p.uncheck('#numbering')
  await finished()
  const plain=await encodes()
  assert.equal(plain,before+4)
  await p.click('#earlier')
  await finished()
  assert.equal(await encodes(),plain,'Unnumbered reorder should reuse both pages')
  await p.click('#turnPage')
  await finished()
  assert.equal(await encodes(),plain+1,'Rotate should encode just the edited page')
  await p.locator('.tile').nth(1).click()
  await p.click('#enlarge')
  assert.equal(await p.locator('#zCount').textContent(),'2 / 2')
  assert.deepEqual(errors,[])
  console.log('In-flight changes, cache reuse, range, grayscale, A5, PDF reimport, A4, numbering, footer and offline checks passed')
 }finally{await b.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
