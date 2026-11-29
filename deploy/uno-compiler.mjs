import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { mkdir,mkdtemp,readFile,rm,writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

let busy=false
const maxSourceBytes=256*1024
function compile(directory){
  const executable=process.env.ARDUINO_CLI||'/usr/local/bin/arduino-cli'
  return new Promise((resolve,reject)=>{
    const child=spawn(executable,['compile','--fqbn','arduino:avr:uno','--jobs','1','--build-path',join(directory,'build'),
      '--output-dir',join(directory,'output'),join(directory,'Sketch')],{detached:true,stdio:['ignore','ignore','pipe']})
    let diagnostics='', timedOut=false
    child.stderr.setEncoding('utf8')
    child.stderr.on('data',chunk=>{diagnostics=(diagnostics+chunk).slice(-8000)})
    const timer=setTimeout(()=>{
      timedOut=true
      if(child.pid)try{process.kill(-child.pid,'SIGKILL')}catch{}
    },40000)
    child.once('error',error=>{clearTimeout(timer);reject(error)})
    child.once('close',status=>{
      clearTimeout(timer)
      if(timedOut)return reject(Object.assign(Error('Der Build hat das Zeitlimit überschritten.'),{status:408}))
      if(status!==0)return reject(Object.assign(Error(diagnostics.replaceAll(directory+'/Sketch/','').trim()||'Der Sketch konnte nicht kompiliert werden.'),{status:422}))
      resolve()
    })
  })
}
const server=createServer(async(req,res)=>{
  const send=(status,data)=>{
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'})
    res.end(JSON.stringify(data))
  }
  if(req.method!=='POST'||req.url!=='/compile'){req.resume();return send(404,{error:'Unbekannte Route.'})}
  if(busy){req.resume();return send(429,{error:'Es wird schon ein Sketch kompiliert. Versuche es gleich erneut.'})}
  busy=true
  let directory
  try{
    const source=[]
    let size=0
    for await(const chunk of req){
      size+=chunk.length
      if(size>maxSourceBytes){send(413,{error:'Der Sketch überschreitet 256 KiB.'});break}
      source.push(chunk)
    }
    if(size>maxSourceBytes)return
    if(!size)return send(400,{error:'Der Sketch ist leer.'})
    directory=await mkdtemp(join(tmpdir(),'jufo-uno-'))
    const sketchPath=join(directory,'Sketch')
    await mkdir(sketchPath)
    await writeFile(join(sketchPath,'Sketch.ino'),Buffer.concat(source))
    await compile(directory)
    const hex=await readFile(join(directory,'output','Sketch.ino.hex'),'ascii')
    send(200,{hex})
  }catch(error){
    if(!res.headersSent)send(error.status||500,{error:error.status?error.message:'Der Compiler ist nicht verfügbar.'})
  }finally{
    try{if(directory)await rm(directory,{recursive:true,force:true})}finally{busy=false}
  }
})
server.requestTimeout=10000
server.headersTimeout=5000
server.listen(Number(process.env.PORT)||8040,'0.0.0.0')
