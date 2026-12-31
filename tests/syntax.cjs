const fs=require('node:fs'),{execFileSync}=require('node:child_process')
for(const name of fs.readdirSync('dist').filter(n=>n.endsWith('.html'))){
 const html=fs.readFileSync('dist/'+name,'utf8')
 const script=html.split('<script type="module">')[1].split('</script>')[0]
 execFileSync(process.execPath,['--input-type=module','--check'],{input:script})
 if(!name.includes('PaperDrop')&&(/fetch\(|paperdrop\.orangemagpie512/.test(script)||!html.includes("connect-src 'none'")))throw Error('Unexpected network capability')
 console.log(name,'OK')
}
