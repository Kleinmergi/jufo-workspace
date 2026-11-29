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
      if(length>28*1024*1024){process.kill('SIGKILL');return}
      chunks.push(chunk)
    })
    process.once('error',reject)
    process.once('close',code=>code===0?resolve(Buffer.concat(chunks)):reject(new Error('Git-Verarbeitung fehlgeschlagen.')))
    process.stdin.on('error',reject)
    process.stdin.end(input)
  })
}

function history(checkpoints){
  const chunks=[]
  const append=value=>chunks.push(Buffer.from(value))
  const data=value=>{
    const bytes=Buffer.from(value)
    append(`data ${bytes.length}\n`)
    chunks.push(bytes)
    append('\n')
  }
  checkpoints.forEach((checkpoint,index)=>{
    const snapshot=JSON.parse(checkpoint.snapshot)
    append(`commit refs/heads/main\nmark :${index+1}\ncommitter JuFo Workspace <workspace@jufo.invalid> ${Math.floor(Date.parse(checkpoint.created)/1000)} +0000\n`)
    data(checkpoint.message)
    if(index)append(`from :${index}\n`)
    append('deleteall\nM 100644 inline projekt.json\n')
    data(JSON.stringify({title:snapshot.title},null,2)+'\n')
    for(const item of snapshot.records){
      append(`M 100644 inline ${item.type}/${item.id}.json\n`)
      data(JSON.stringify(item.data,null,2)+'\n')
    }
    append('\n')
  })
  append('done\n')
  return Buffer.concat(chunks)
}
export async function gitUpload(checkpoints,advertise,request){
  const directory=await mkdtemp(join(tmpdir(),'jufo-git-'))
  try{
    await git(directory,['init','--bare','--initial-branch=main','--object-format=sha1'])
    await git(directory,['fast-import','--quiet','--done'],history(checkpoints))
    const flags=['upload-pack','--stateless-rpc',...(advertise?['--advertise-refs']:[]),'.']
    const result=await git(directory,flags,request)
    return advertise?Buffer.concat([Buffer.from('001e# service=git-upload-pack\n0000'),result]):result
  }finally{await rm(directory,{recursive:true,force:true})}
}
