const {app, BrowserWindow, dialog, session, Menu, shell} = require('electron')
const path = require('node:path')
const {pathToFileURL} = require('node:url')
const editor = pathToFileURL(path.join(__dirname,'index.html')).href
app.setName('PDF Studio')
app.commandLine.appendSwitch('disable-background-networking')
app.commandLine.appendSwitch('disable-component-update')
app.enableSandbox()
let win
function openEditor(){
  if(win){win.focus();return}
  win = new BrowserWindow({
    width:1280,height:880,minWidth:720,minHeight:540,backgroundColor:'#f6f6f9',
    webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,webviewTag:false,devTools:false}
  })
  const view = win.webContents
  // Open only the fixed GitHub destinations in the user's browser.
  // No query strings, document paths or other user data are forwarded.
  const destinations = new Set([
    'https://github.com/devesh813/pdfstudio/releases/latest',
    'https://github.com/devesh813',
    'https://github.com/devesh813/pdfstudio',
    'https://github.com/devesh813/pdfstudio/issues/new'
  ])
  view.setWindowOpenHandler(({url})=>{
    if(view.getURL()===editor && destinations.has(url)){
      shell.openExternal(url).catch(()=>dialog.showMessageBox(win,{message:'Could not open your browser.',detail:url}))
    }
    return {action:'deny'}
  })
  view.on('will-navigate',event=>event.preventDefault())
  view.on('will-prevent-unload',event=>{
    const answer=dialog.showMessageBoxSync(win,{type:'question',message:'Leave without exporting your latest edits?',buttons:['Keep editing','Leave'],defaultId:0,cancelId:0})
    if(answer===1)event.preventDefault()
  })
  win.on('closed',()=>{win=null})
  if(process.argv.includes("--smoke-test")){
    view.once("did-finish-load",async()=>{
      try{
        const passed=await view.executeJavaScript(`(async()=>{
          const el=id=>document.getElementById(id)
          const waitFor=async(test,step)=>{
            for(let i=0;i<250;i++){
              if(test())return
              await new Promise(r=>setTimeout(r,80))
            }
            throw Error('Desktop check timed out during '+step)
          }
          const count=()=>document.querySelectorAll('#grid .tile').length
          const sized=()=>el('sizePair').textContent.includes('≈')
          await waitFor(()=>el('demo').onclick,'startup')
          if(el('share'))return false
          await el('demo').onclick()
          await waitFor(()=>count()===4&&sized(),'sample import and PDF assembly')
          const first=document.querySelector('#grid .tile')
          el('later').click()
          await waitFor(()=>first===el('grid').children[1]&&sized(),'reorder')
          el('blank').click()
          if(count()!==5)return false
          el('undo').click()
          await waitFor(()=>count()===4&&sized(),'undo and size calculation')
          return true
        })()`)
        console.log("Local desktop smoke test",passed)
        app.exit(passed?0:1)
      }catch(err){console.error(err);app.exit(1)}
    })
  }
  win.loadURL(editor)
}
app.whenReady().then(()=>{
  const s=session.defaultSession
  s.webRequest.onBeforeRequest((request,done)=>{
    const allowed=request.url===editor || /^(blob:|data:)/.test(request.url)
    done({cancel:!allowed})
  })
  const trusted=wc=>wc && wc===win?.webContents && wc.getURL()===editor
  s.setPermissionCheckHandler((wc,type,origin,details)=>
    trusted(wc)&&type==='media'&&details.mediaType==='video')
  s.setPermissionRequestHandler((wc,type,reply,details)=>{
    if(!trusted(wc)||type!=='media'||details.mediaTypes?.join()!=='video')return reply(false)
    reply(dialog.showMessageBoxSync(win,{message:'Allow PDF Studio to use this camera?',detail:'Photos stay on this computer.',buttons:['Cancel','Allow'],defaultId:0,cancelId:0})===1)
  })
  s.on('will-download',(e,item,wc)=>{
    if(!trusted(wc)||!item.getURL().startsWith('blob:')||!/[.](pdf|zip)$/i.test(item.getFilename()))return e.preventDefault()
    item.setSaveDialogOptions({title:'Save locally',defaultPath:path.join(app.getPath('downloads'),path.basename(item.getFilename()))})
    item.once('done',(_,result)=>{
      if(result!=='completed'&&win){
        dialog.showMessageBox(win,{message:'File was not saved. Export again before closing.'})
      }
    })
  })
  Menu.setApplicationMenu(process.platform==='darwin'?Menu.buildFromTemplate([{role:'appMenu'},{role:'editMenu'},{role:'windowMenu'}]):null)
  openEditor()
  app.on('activate',openEditor)
})
app.on('window-all-closed',()=>app.quit())
