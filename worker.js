self.onmessage=async e=>{
 try{
 let M=await TesseractCore()
 M.FS.writeFile('/eng.traineddata',new Uint8Array(e.data.lang))
 M.FS.writeFile('/input',new Uint8Array(e.data.img))
 let api=new M.TessBaseAPI()
 if(api.Init('/','eng',1,'')!==0)throw Error('init')
 api.SetVariable('tessedit_pageseg_mode','6')
 if(api.SetImageFile(1,0)!==0)throw Error('image')
 let text=api.GetUTF8Text()
 self.postMessage(api.MeanTextConf()>38?text:'')
 }catch(e){self.postMessage('')}
}
