import { spawn } from 'node:child_process'
import { mkdtemp,rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

function git(directory,args,input){
  return new Promise((resolve,reject)=>{
    const process=spawn('git',args,{cwd:directory,stdio:['pipe','pipe','ignore'],timeout:20000,killSignal:'SIGKILL'})
    const chunks=[]
    let length=0
    process.stdout.on('data',chunk=>{
      length+=chunk.length
      if(length>72*1024*1024){process.kill('SIGKILL');return}
      chunks.push(chunk)
    })
    process.once('error',reject)
    process.once('close',code=>code===0?resolve(Buffer.concat(chunks)):reject(new Error('Git-Verarbeitung fehlgeschlagen.')))
    process.stdin.on('error',reject)
    process.stdin.end(input)
  })
}

const REPORT_PATH='forschungsbericht.md'
function formattedReport(snapshot){
  const sections=snapshot.records.filter(item=>item.type==='report')
    .sort((a,b)=>a.data.position-b.data.position)
    .map(({data:chapter})=>['## '+chapter.title,...(chapter.blocks||[]).map(block=>[
      block.type==='Text'?'':'### '+block.type,
      block.type==='Formel'&&block.text?'$$\n'+block.text+'\n$$':block.text,
      block.file&&snapshot.files[block.file]?'[Anhang]('+attachmentPath(snapshot.records.find(item=>item.id===block.file))+')':''
    ].filter(Boolean).join('\n\n'))].filter(Boolean).join('\n\n'))
  return ['# '+snapshot.title,...sections].join('\n\n')+'\n'
}
function attachmentPath(item){
  const name=item.data.title.replace(/[^a-z0-9._-]/gi,'_').replace(/^\.+/,'_').slice(0,180)||'datei'
  return 'dateien/'+item.id+'/'+name
}

function history(checkpoints,readBlob){
  const chunks=[]
  const append=value=>chunks.push(Buffer.from(value))
  const data=value=>{
    const bytes=Buffer.from(value)
    append(`data ${bytes.length}\n`)
    chunks.push(bytes)
    append('\n')
  }
  const snapshots=checkpoints.map(({snapshot})=>JSON.parse(snapshot))
  const marks=new Map()
  for(const snapshot of snapshots){
    for(const digest of Object.values(snapshot.files||{})){
      if(marks.has(digest))continue
      const bytes=readBlob(digest)
      if(!bytes)throw new Error('Eine Datei fehlt im Git-Archiv.')
      const mark=checkpoints.length+marks.size+1
      marks.set(digest,mark)
      append(`blob\nmark :${mark}\n`)
      data(bytes)
    }
  }
  checkpoints.forEach((checkpoint,index)=>{
    const snapshot=snapshots[index]
    append(`commit refs/heads/main\nmark :${index+1}\ncommitter JuFo Workspace <workspace@jufo.invalid> ${Math.floor(Date.parse(checkpoint.created)/1000)} +0000\n`)
    data(checkpoint.message)
    if(index)append(`from :${index}\n`)
    append('deleteall\nM 100644 inline projekt.json\n')
    data(JSON.stringify(snapshot.format===2?snapshot.project:{title:snapshot.title},null,2)+'\n')
    for(const item of snapshot.records){
      if(item.type==='code'&&snapshot.format===2){
        const {content,...metadata}=item.data
        append(`M 100644 inline code/${metadata.title}\n`)
        data(content)
        append(`M 100644 inline code-meta/${item.id}.json\n`)
        data(JSON.stringify(metadata,null,2)+'\n')
        continue
      }
      append(`M 100644 inline ${item.type}/${item.id}.json\n`)
      data(JSON.stringify(item.data,null,2)+'\n')
      const digest=snapshot.files?.[item.id]
      if(digest)append(`M 100644 :${marks.get(digest)} ${attachmentPath(item)}\n`)
    }
    if(snapshot.format===2&&snapshot.records.some(item=>item.type==='report')){
      append(`M 100644 inline ${REPORT_PATH}\n`)
      data(formattedReport(snapshot))
    }
    append('\n')
  })
  append('done\n')
  return Buffer.concat(chunks)
}
export async function gitUpload(checkpoints,advertise,request,readBlob){
  const directory=await mkdtemp(join(tmpdir(),'jufo-git-'))
  try{
    await git(directory,['init','--bare','--initial-branch=main','--object-format=sha1'])
    await git(directory,['fast-import','--quiet','--done'],history(checkpoints,readBlob))
    const flags=['upload-pack','--stateless-rpc',...(advertise?['--advertise-refs']:[]),'.']
    const result=await git(directory,flags,request)
    return advertise?Buffer.concat([Buffer.from('001e# service=git-upload-pack\n0000'),result]):result
  }finally{await rm(directory,{recursive:true,force:true})}
}
