const fs=require('node:fs'),assert=require('node:assert/strict')
const source=fs.readFileSync('app.html','utf8')
const url='https://paperdrop.orangemagpie512.chatgpt.site/#'+Buffer.alloc(32,1).toString('base64url')
const label='📄 PaperDrop — Download PDF'
const copy=source.slice(source.indexOf("$('copyLink').onclick="),source.indexOf("$('qrDownload').onclick="))
const el={}
const clipboard={}
const setup=Function('$','navigator','ClipboardItem','liveLink',copy)
async function run(){
 setup(()=>el,{clipboard},class{constructor(data){this.data=data}},{url})
 let rich,plain
 clipboard.write=async ([item])=>{rich=await item.data['text/html'].text();plain=await item.data['text/plain'].text()}
 await el.onclick()
 assert.equal(plain,url)
 assert.equal(rich,'<a href="'+url+'"><strong>'+label+'</strong></a>')
 delete clipboard.write
 plain=null
 clipboard.writeText=async value=>{plain=value}
 await el.onclick()
 assert.equal(plain,url)
 const code=fs.readFileSync('paperdrop/index.js','utf8')
 const worker=(await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))).default
 const page=await (await worker.fetch(new Request(url),{})).text()
 const script=page.split('<script>')[1].split('</script>')[0].trim()
 const elements={}
 const doc={getElementById:id=>elements[id]??={}}
 let requests=0
 await Function('document','location','fetch','return '+script)(doc,new URL(url),async()=>{requests++;return new Response('',{status:410})})
 assert.equal(requests,0)
 elements.no.onclick()
 assert.equal(requests,0)
 assert.equal(elements.title.textContent,'Download declined')
 console.log('Rich text, plain text and recipient consent passed')
}
run().catch(e=>{console.error(e);process.exitCode=1})
