const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Access-Control-Allow-Origin':'*'}
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json'}})
const screen=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PaperDrop · Shared PDF</title>
<style>*{box-sizing:border-box}body{background:#f5f5fb;margin:0;min-height:100dvh;display:grid;place-items:center;color:#202035;font:16px/1.5 system-ui}main{padding:36px;background:white;border:1px solid #dedfe9;border-radius:22px;width:min(92%,470px);box-shadow:0 16px 65px #28206e0a}b{color:#4740cf;font-size:20px}h1{font-size:26px;line-height:1.24;overflow-wrap:anywhere;margin:26px 0 10px}p{color:#626781}a{display:block;padding:14px;background:#4740cf;color:white;font-weight:600;border-radius:10px;text-align:center;text-decoration:none;margin-top:24px}[hidden]{display:none!important}section{display:flex;gap:12px;margin-top:26px}button{border:0;flex:1;cursor:pointer;border-radius:10px;font:600 16px system-ui;padding:14px;background:#efeff9;color:#414160}#yes{flex:2;background:#4740cf;color:white}button:hover{filter:brightness(.95)}</style>
<main><b>PaperDrop</b><h1 id="title">Temporary PDF downloads</h1><p id="state">Open the full link or scan the QR code from the person sharing your PDF.</p><section hidden id="choose"><button id="no">No</button><button id="yes">Yes, download</button></section><a hidden id="download">Download PDF</a></main>
<script>
(async()=>{
let [id,key]=location.hash.slice(1).split('.'),title=document.getElementById('title'),state=document.getElementById('state'),link=document.getElementById('download')
if(!id)return
let choice=document.getElementById('choose'),yes=document.getElementById('yes'),no=document.getElementById('no')
let short=/^[A-Za-z0-9_-]{43}$/.test(id)&&key===undefined
if(!short&&(!/^[a-f0-9]{32}$/.test(id)||!/^[a-f0-9]{64}$/.test(key))){title.textContent='Incomplete link';return}
title.textContent='Someone shared a PDF with you.'
state.textContent='Would you like to download it? Only accept files from people you trust.'
choice.hidden=false
no.onclick=()=>{choice.hidden=true;title.textContent='Download declined';state.textContent='Nothing was downloaded. You can close this tab.'}
yes.onclick=async()=>{
choice.hidden=true;yes.disabled=true
try{
let raw=short?Uint8Array.from(atob(id.replaceAll('-','+').replaceAll('_','/')+'='),x=>x.charCodeAt(0)):Uint8Array.from(key.match(/../g),s=>parseInt(s,16))
if(short)id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)).slice(0,16),b=>b.toString(16).padStart(2,'0')).join('')
title.textContent='Preparing your PDF';state.textContent='Opening the encrypted document on this device…'
let res=await fetch('/file/'+id,{cache:'no-store'})
if(res.status===410||res.status===404){title.textContent='Link unavailable';state.textContent='This link expired or was revoked. Ask the sender for a new one.';return}
if(!res.ok)throw Error()
let bytes=new Uint8Array(await res.arrayBuffer()),k=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt'])
let content=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},k,bytes.slice(12)))
let n=new DataView(content.buffer).getUint16(0),pdf=content.slice(2+n)
if(new TextDecoder().decode(pdf.slice(0,5))!=='%PDF-')throw Error()
let name=new TextDecoder().decode(content.slice(2,n+2)).replace(/[^a-zA-Z0-9 _.-]/g,'_').slice(0,100)||'Document'
link.download=name+'.pdf';link.href=URL.createObjectURL(new Blob([pdf],{type:'application/pdf'}))
title.textContent=link.download;state.textContent='Your download is ready. If it does not start automatically, use the button below.'
link.hidden=false;link.click()
}catch{title.textContent='Could not open the PDF';state.textContent='Check your connection and open the complete original link in your browser.'}
}
})()
</script></html>`
export default {async fetch(req,env){
 let path=new URL(req.url).pathname,db=env.BUCKET
 if(path==='/'&&req.method==='GET')return new Response(screen,{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'"}})
 if(req.method==='OPTIONS')return new Response(null,{headers:{...headers,'Access-Control-Allow-Methods':'POST, GET, OPTIONS','Access-Control-Allow-Headers':'Content-Type'}})
 const match=path.match(/^\/(file|revoke)\/([a-f0-9]{32})$/)
 if(match){
 let key='share/'+match[2],obj=await db.head(key)
 if(!obj)return json({error:'Expired or revoked'},410)
 if(+obj.customMetadata.until<=Date.now()){await db.delete(key);return json({error:'Expired'},410)}
 if(match[1]==='revoke'&&req.method==='POST'){
 if(+req.headers.get('Content-Length')>128||await req.text()!==obj.customMetadata.secret)return json({error:'Unauthorized'},403)
 await db.delete(key);return json({ok:true})
 }
 if(match[1]==='file'&&req.method==='GET'){
 let data=await db.get(key)
 if(!data)return json({error:'Gone'},410)
 return new Response(data.body,{headers:{...headers,'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="encrypted.bin"'}})
 }
 }
 let create=path.match(/^\/create\/(10|60|1440)(?:\/([a-f0-9]{32}))?$/)
 if(create&&req.method==='POST'){
 let size=Number(req.headers.get('Content-Length'))
 if(!size||size<35||size>10001000)return json({error:'Share a PDF up to 10 MB.'},413)
 let list=await db.list({prefix:'share/',include:['customMetadata'],limit:1000}),expired=list.objects.filter(o=>Number(o.customMetadata.until)<=Date.now())
 if(expired.length)await db.delete(expired.map(o=>o.key))
 if(list.truncated||list.objects.length-expired.length>=64)return json({error:'Sharing is busy. Try later.'},429)
 let id=create[2]||crypto.randomUUID().replaceAll('-',''),secret=crypto.randomUUID(),until=Date.now()+Number(create[1])*60000
 let stored=await db.put('share/'+id,req.body,{onlyIf:{etagDoesNotMatch:'*'},customMetadata:{secret,until:String(until)}})
 if(!stored)return json({error:'Retry sharing.'},409)
 return json({id,secret,until})
 }
 return json({error:'Not found'},404)
}}
