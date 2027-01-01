// Offline mixed-file benchmark. Run with an optional path to another standalone build.
const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
async function main(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM})
 try{
 const p=await browser.newPage({offline:true,acceptDownloads:true})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto(pathToFileURL(path.resolve(process.argv[2]||'dist/PDF-Studio.html')).href)
 await p.waitForFunction(()=>!!document.getElementById('demo').onclick)
 await p.evaluate(async()=>{
   const input=document.getElementById('files'),batch=new DataTransfer()
   const c=document.createElement('canvas'),g=c.getContext('2d')
   c.width=1600;c.height=2000
   for(let i=0;i<4;i++){
     let doc=await PDFLib.PDFDocument.create()
     let page=doc.addPage([595,842])
     for(let line=0;line<36;line++)page.drawText('Course notes '+i+'    Question '+line,{x:40,y:790-20*line,size:14})
     batch.items.add(new File([await doc.save()],'notes'+i+'.pdf',{type:'application/pdf'}))
     const gradient=g.createLinearGradient(0,0,1600,2000)
     gradient.addColorStop(0,'#eef');gradient.addColorStop(1,'#bee')
     g.fillStyle=gradient;g.fillRect(0,0,c.width,c.height)
     g.font='38px sans-serif';g.fillStyle='#125'
     for(let n=0;n<36;n++)g.fillText('Sample '+i+'   page '+n,75,90+n*50)
     const type=i%2?'image/png':'image/jpeg'
     batch.items.add(new File([await new Promise(r=>c.toBlob(r,type,.94))],'scan'+i+(i%2?'.png':'.jpg'),{type}))
   }
   input.files=batch.files
   window.stalls=[]
   new PerformanceObserver(list=>stalls.push(...list.getEntries().map(e=>Math.round(e.duration)))).observe({type:'longtask'})
   window.started=performance.now()
   input.dispatchEvent(new Event('change'))
 })
 const elapsed=()=>p.evaluate(()=>Math.round(performance.now()-window.started))
 await p.waitForFunction(()=>document.querySelectorAll('.tile').length===8)
 const imported=await elapsed()
 await p.waitForFunction(()=>document.getElementById('sizePair').textContent.includes('≈'))
 const sized=await elapsed()
 const times={imported,sized}
 for(const mode of ['original','small']){
   await p.selectOption('#qualityMode',mode)
   const download=p.waitForEvent('download')
   await p.evaluate(()=>{window.startExport=performance.now();document.getElementById('save').click()})
   const item=await download
   const data=fs.readFileSync(await item.path())
   times[mode]=await p.evaluate(()=>Math.round(performance.now()-window.startExport))
   times[mode+'Bytes']=data.length
   assert.equal(data.subarray(0,5).toString(),'%PDF-')
 }
 for(const [action,id] of [['reorder','later'],['rotate','turnPage']]){
   await p.evaluate(id=>{window.startEdit=performance.now();document.getElementById(id).click()},id)
   await p.waitForFunction(()=>document.getElementById('sizePair').textContent.includes('≈'))
   times[action]=await p.evaluate(()=>Math.round(performance.now()-window.startEdit))
 }
 times.longestTask=await p.evaluate(()=>Math.max(0,...stalls))
 assert.deepEqual(errors,[])
 console.log(JSON.stringify(times))
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
