import { registerPush, pushProjectRecord } from './push.mjs'
import express from 'express'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import multer from 'multer'
import { randomBytes, randomUUID, createHash, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { existsSync, readFileSync } from 'node:fs'
import { zipSync, strToU8 } from 'fflate'
import ICAL from 'ical.js'
import { get, all, run, transaction, now, unpack, insertRecord, note, backupList, backupPath, saveBackup, storageSize } from './database.mjs'
import { defaultColumns, seedStructure } from './seed.mjs'
import { fieldKinds, measurementIssue, numeric } from './measurement-schema.mjs'
import { exportPlan, preparePlan } from './planning-transfer.mjs'
import { parseSourceLinks } from './source-links.mjs'

import { normalizePresentation } from './presentation.mjs'
import { captureWorkspace } from './checkpoint-content.mjs'
import { validCodePath } from './code-path.mjs'
import { sensorTemplate } from './sensor-templates.mjs'
import { cleanDashboard } from './sensor-dashboard.mjs'
import { cleanCircuit } from './circuit-schema.mjs'
import { cleanSensorPreset,standardParts,studentCircuitAllowed } from './sensor-catalog.mjs'
import { gitUpload } from './project-git.mjs'
import { recovery, sendRecoveryMail } from './recovery-mail.mjs'

const app = express()
const derive = promisify(scrypt)
const secure = process.env.SECURE_COOKIES !== '0'
const unoCompiler=process.env.JUFO_UNO_COMPILER_URL
const sessionLifetime = 7 * 86400_000
const types = new Set(['task','phase','milestone','event','journal','source','experiment','dataset','sensor','sensorPreset','sensorDashboard','code','folder','file','onenote','report','comment','message'])
const templateTypes = new Set(['phase','task','milestone','report'])
const labels = {task:'Aufgabe',phase:'Phase',milestone:'Meilenstein',event:'Termin',journal:'Tagebucheintrag',source:'Quelle',experiment:'Experiment',dataset:'Messreihe',sensor:'Schaltung',sensorPreset:'Sensorvorlage',sensorDashboard:'Sensor-Dashboard',code:'Code-Datei',folder:'Ordner',file:'Datei',onenote:'OneNote-Link',report:'Berichtskapitel',comment:'Kommentar',message:'Nachricht'}
const bad=(status,message)=>{throw Object.assign(new Error(message),{status})}
const string=(value,max=160)=>typeof value==='string'?value.trim().slice(0,max):''
const hash=value=>createHash('sha256').update(value).digest('hex')
const cookie=(req)=>req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith('jufo='))?.slice(5)
const account=(username)=>get('SELECT * FROM users WHERE username=?',string(username,64).toLowerCase())
const profile=({id,username,name,role,enabled})=>({id,username,name,role,enabled:!!enabled})
const loginGuard=rateLimit({windowMs:15*60_000,limit:30,standardHeaders:'draft-7',legacyHeaders:false,message:{error:'Zu viele Anmeldeversuche. Versuche es später erneut.'}})
if(process.env.TRUST_PROXY === '1') app.set('trust proxy',1)
app.disable('x-powered-by')
app.use(helmet({strictTransportSecurity:secure?undefined:false,contentSecurityPolicy:{directives:{
  defaultSrc:["'self'"],frameSrc:["'self'",'https:'],imgSrc:["'self'",'blob:','data:'],styleSrc:["'self'","'unsafe-inline'"],upgradeInsecureRequests:null
}}}))
app.use('/api',(req,res,next)=>{
  res.set('Cache-Control','no-store')
  if(!['GET','HEAD'].includes(req.method) && (req.get('X-JuFo-Request')!=='1'||req.get('Sec-Fetch-Site')==='cross-site')) return next(Object.assign(new Error('Anfrage abgelehnt.'),{status:403}))
  next()
})
app.use('/api',express.json({limit:'3mb'}))
async function password(value){
  if(typeof value!=='string'||value.length<12||value.length>200) bad(400,'Das Passwort muss 12–200 Zeichen lang sein.')
  const salt=randomBytes(16).toString('hex')
  return salt+':'+(await derive(value,salt,64)).toString('hex')
}
async function verify(value,encoded){
  if(typeof value!=='string'||value.length>200) return false
  const [salt,expected] = (encoded || '00000000000000000000000000000000:'+ '0'.repeat(128)).split(':')
  return timingSafeEqual(await derive(value,salt,64),Buffer.from(expected,'hex')) && !!encoded
}
async function makeUser({username,name,secret,role}){
  username=string(username,64).toLowerCase()
  name=string(name,90)
  if(!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(username)||!name) bad(400,'Anzeigename und Benutzername (3–64 Zeichen, a–z, 0–9, Punkt, Bindestrich oder Unterstrich) sind erforderlich.')
  const encoded=await password(secret), id=randomUUID()
  if(account(username)) bad(409,'Dieser Benutzername ist bereits vergeben.')
  run('INSERT INTO users(id,username,name,password,role) VALUES(?,?,?,?,?)',id,username,name,encoded,role)
  return account(username)
}
function makeSession(res,user,extra={}){
  const token=randomBytes(32).toString('hex')
  run('DELETE FROM sessions WHERE expires<?',Date.now())
  run('INSERT INTO sessions VALUES(?,?,?)',hash(token),user.id,Date.now()+sessionLifetime)
  res.cookie('jufo',token,{secure,httpOnly:true,sameSite:'strict',maxAge:sessionLifetime,path:'/'})
  res.json({...profile(user),...extra})
}
function session(req){
  const token=cookie(req)
  if(!token) return undefined
  return get('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>? AND u.enabled=1',hash(token),Date.now())
}
function projectAccess(pid,user,teacher=false){
  const project=unpack(get('SELECT p.* FROM projects p JOIN members m ON m.project_id=p.id WHERE p.id=? AND m.user_id=?',pid,user.id))
  if(!project) bad(404,'Projekt nicht gefunden.')
  if(teacher&&user.role==='student') bad(403,'Diese Funktion ist betreuenden Lehrkräften vorbehalten.')
  return project
}
function writable(project){if(project.data.archived) bad(409,'Dieses Projekt ist archiviert.')}
function admin(req,res,next){if(req.user.role!=='admin') bad(403,'Administrationsrechte erforderlich.');next()}
function teacher(req,res,next){if(req.user.role==='student') bad(403,'Lehrkraftkonto erforderlich.');next()}
const projectRoute=(req,res,next)=>{req.project=projectAccess(req.params.pid,req.user);next()}
const uploadMB=()=>Number(get("SELECT value FROM settings WHERE key='uploadMB'")?.value || 20)
function createProject(user,data,fill){
  const pid=randomUUID()
  run('INSERT INTO projects(id,data,updated) VALUES(?,?,?)',pid,JSON.stringify(data),now())
  run('INSERT INTO members VALUES(?,?)',pid,user)
  fill?.((type,d)=>insertRecord(pid,type,d,user))
  note(pid,user,'erstellt',data.title)
  return pid
}
const bootstrap = process.argv.includes('--setup-admin')
const bootstrapPassword = bootstrap ? readFileSync(0, 'utf8') : process.env.ADMIN_PASSWORD
const existingAdmin = get("SELECT id FROM users WHERE role='admin'")
if(bootstrap && existingAdmin){
  console.error('Ein Administrationskonto existiert bereits. Das Passwort wurde nicht verändert.')
  process.exit(0)
}
if(bootstrapPassword && !existingAdmin){
  await makeUser({username:process.env.ADMIN_USERNAME||'admin',name:'Administration',secret:bootstrapPassword,role:'admin'})
}
if(!get("SELECT id FROM users WHERE role='admin'")) throw new Error('Richte das erste Administrationskonto mit ./install.sh ein.')
if(bootstrap){
  console.log('Administrationskonto angelegt.')
  process.exit(0)
}
if(process.env.BACKUP_INTERVAL_HOURS!=='0'){
  const interval=Math.max(1,Number(process.env.BACKUP_INTERVAL_HOURS)||24)*3600_000
  if(!backupList().length) await saveBackup()
  setInterval(()=>saveBackup().catch(err=>console.error('Backup fehlgeschlagen',err.message)),interval).unref()
}

app.get('/api/config',(req,res)=>res.json({demo:false,passwordRecovery:!!recovery}))
app.post('/api/login',loginGuard,async(req,res)=>{
  const user=account(req.body.username)
  const valid = await verify(req.body.password,user?.password)
  const current = account(req.body.username)
  if(!valid||!current?.enabled||current.id!==user.id||current.password!==user.password) bad(401,'Benutzername oder Passwort ist ungültig.')
  makeSession(res,current)
})
function invite(code){
  const item=get('SELECT i.*,p.data FROM invites i JOIN projects p ON p.id=i.project_id WHERE i.token=? AND i.expires>?',hash(string(code,100).toLowerCase()),Date.now())
  if(!item || JSON.parse(item.data).archived) bad(404,'Dieser Einladungscode ist ungültig oder abgelaufen.')
  return item
}
app.post('/api/register',loginGuard,async(req,res)=>{
  const item=invite(req.body.code)
  if(item.role!=='student') bad(403,'Für diese Einladung ist ein bereits freigeschaltetes Lehrkraftkonto erforderlich.')
  const username=string(req.body.username,64).toLowerCase(), name=string(req.body.name,90)
  if(!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(username)||!name) bad(400,'Anzeigename und gültigen Benutzernamen eingeben.')
  const encoded=await password(req.body.password)
  const user=transaction(()=>{
    const current=invite(req.body.code)
    if(account(username)) bad(409,'Dieser Benutzername ist bereits vergeben.')
    const id=randomUUID()
    run('INSERT INTO users(id,username,name,password,role) VALUES(?,?,?,?,?)',id,username,name,encoded,'student')
    run('INSERT INTO members VALUES(?,?)',current.project_id,id)
    note(current.project_id,id,'beigetreten',name)
    return account(username)
  })
  makeSession(res,user,{projectId:item.project_id})
})
const resetGuard = rateLimit({windowMs:15*60_000,limit:8,standardHeaders:'draft-7',legacyHeaders:false,message:{error:'Zu viele Anfragen. Versuche es später erneut.'}})
const resetLifetime = 30*60_000
const resetCooldown = 2*60_000
const recoveryAccount = () => account(recovery?.username)
const recoveryHash = token => hash(recovery.email+'\n'+token)

app.post('/api/password-reset/request',resetGuard,(req,res)=>{
  if(!recovery) bad(503,'Die Passwort-Wiederherstellung ist auf diesem Server nicht eingerichtet.')
  res.json({})
  if(string(req.body?.email,254).toLowerCase()!==recovery.email.toLowerCase()) return
  const user = recoveryAccount()
  if(user?.role!=='admin'||!user.enabled) return
  const previous = get('SELECT expires FROM password_resets WHERE user_id=?',user.id)
  if(previous && previous.expires>Date.now()+resetLifetime-resetCooldown) return

  const token = randomBytes(32).toString('hex')
  const tokenHash = recoveryHash(token)
  run('INSERT OR REPLACE INTO password_resets VALUES(?,?,?)',user.id,tokenHash,Date.now()+resetLifetime)
  const link = new URL('/',recovery.origin)
  link.hash = 'passwort='+token
  void sendRecoveryMail(link.href).catch(()=>{
    run('DELETE FROM password_resets WHERE token_hash=?',tokenHash)
    console.error('JuFo: Wiederherstellungs-E-Mail fehlgeschlagen. Prüfe die SMTP-Konfiguration.')
  })
})
app.post('/api/password-reset/confirm',resetGuard,async(req,res)=>{
  const token = req.body?.token
  const user = recoveryAccount()
  if(!recovery||user?.role!=='admin'||!user.enabled||typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token)) bad(400,'Der Link ist ungültig oder abgelaufen.')
  const tokenHash = recoveryHash(token)
  if(!get('SELECT 1 FROM password_resets WHERE user_id=? AND token_hash=? AND expires>?',user.id,tokenHash,Date.now())) bad(400,'Der Link ist ungültig oder abgelaufen.')
  const encoded = await password(req.body.password)
  transaction(()=>{
    const current = recoveryAccount()
    if(current?.id!==user.id||current.role!=='admin'||!current.enabled) bad(400,'Der Link ist ungültig oder abgelaufen.')
    const consumed = run('DELETE FROM password_resets WHERE user_id=? AND token_hash=? AND expires>?',user.id,tokenHash,Date.now())
    if(!consumed.changes) bad(400,'Der Link ist ungültig oder abgelaufen.')
    run('UPDATE users SET password=? WHERE id=?',encoded,user.id)
    run('DELETE FROM sessions WHERE user_id=?',user.id)
  })
  res.json({})
})
const gitGuard=rateLimit({windowMs:60000,limit:30,standardHeaders:'draft-7',legacyHeaders:false})
function gitAccess(req,res,next){
  if(secure&&!req.secure)bad(403,'Git benötigt HTTPS.')
  const basic=/^Basic ([A-Za-z0-9+/=]{1,250})$/i.exec(req.get('Authorization')||'')
  const credential=basic?Buffer.from(basic[1],'base64').toString(): ''
  const token=/^jufo:([a-f0-9]{64})$/.exec(credential)
  const access=token&&get(`SELECT 1 FROM project_git_keys k
    JOIN members m ON m.project_id=k.project_id AND m.user_id=k.user_id
    JOIN users u ON u.id=k.user_id AND u.enabled=1
    WHERE k.project_id=? AND k.token_hash=? AND k.expires>?`,req.params.pid,hash(token[1]),Date.now())
  res.set('Cache-Control','no-store')
  if(!access){res.set('WWW-Authenticate','Basic realm="JuFo Git"').status(401).end();return}
  next()
}
let gitTransfers=0
async function serveGit(req,res,advertise){
  if(gitTransfers>=2)bad(503,'Zu viele gleichzeitige Git-Übertragungen.')
  const checkpoints=all('SELECT message,created,snapshot FROM project_checkpoints WHERE project_id=? ORDER BY id',req.params.pid)
  if(!checkpoints.length)bad(404,'Speichere zuerst einen Projektstand.')
  gitTransfers++
  try{
    const payload=await gitUpload(checkpoints,advertise,advertise?undefined:req.body,
      digest=>get('SELECT data FROM checkpoint_blobs WHERE project_id=? AND digest=?',req.params.pid,digest)?.data)
    res.type(advertise?'application/x-git-upload-pack-advertisement':'application/x-git-upload-pack-result').send(payload)
  }finally{gitTransfers--}
}
app.get('/git/:pid/info/refs',gitGuard,gitAccess,(req,res)=>{
  if(req.query.service!=='git-upload-pack')bad(403,'Dieses Repository hat Git-Lesezugriff.')
  return serveGit(req,res,true)
})
app.post('/git/:pid/git-upload-pack',gitGuard,gitAccess,express.raw({type:'application/x-git-upload-pack-request',limit:'1mb'}),(req,res)=>{
  if(!Buffer.isBuffer(req.body))bad(415,'Ungültige Git-Anfrage.')
  return serveGit(req,res,false)
})

app.use('/api',(req,res,next)=>{req.user=session(req);if(!req.user) bad(401,'Bitte melde dich an.');next()})
registerPush(app, req=>hash(cookie(req)), bad)
app.get('/api/me',(req,res)=>res.json(profile(req.user)))
app.post('/api/logout',(req,res)=>{
  run('DELETE FROM sessions WHERE token=?',hash(cookie(req)))
  res.clearCookie('jufo',{secure,httpOnly:true,sameSite:'strict',path:'/'})
  res.json({})
})
app.put('/api/me/password',loginGuard,async(req,res)=>{
  if(!await verify(req.body.current,req.user.password)) bad(401,'Das aktuelle Passwort stimmt nicht.')
  const encoded=await password(req.body.password)
  transaction(()=>{
    const changed = run('UPDATE users SET password=? WHERE id=? AND password=? AND enabled=1',encoded,req.user.id,req.user.password)
    if(!changed.changes) bad(409,'Das Konto wurde geändert. Melde dich erneut an.')
    run('DELETE FROM password_resets WHERE user_id=?',req.user.id)
    run('DELETE FROM sessions WHERE user_id=? AND token<>?',req.user.id,hash(cookie(req)))
  })
  res.json({})
})
app.get('/api/me/export',(req,res)=>{
  const id=req.user.id
  res.attachment('meine-daten.json').json({account:profile(req.user),memberships:all('SELECT project_id FROM members WHERE user_id=?',id),entries:all('SELECT * FROM records WHERE author=?',id).map(unpack),activity:all('SELECT * FROM activity WHERE actor=?',id)})
})
app.delete('/api/me',loginGuard,async(req,res)=>{
  if(req.user.role==='admin') bad(403,'Dieses Konto muss bestehen bleiben.')
  if(!await verify(req.body.password,req.user.password)) bad(401,'Das Passwort stimmt nicht.')
  deleteUser(req.user.id)
  res.clearCookie('jufo',{secure,httpOnly:true,sameSite:'strict',path:'/'})
  res.json({})
})
function deleteUser(id){
  if(get(`SELECT 1 FROM members mine WHERE user_id=? AND NOT EXISTS(
    SELECT 1 FROM members m JOIN users u ON u.id=m.user_id WHERE m.project_id=mine.project_id AND u.id<>? AND u.role IN ('teacher','admin') AND u.enabled=1)`,id,id)) bad(409,'Übertrage die Projektbetreuung zuerst an eine weitere aktive Lehrkraft.')
  run('DELETE FROM users WHERE id=?',id)
}

app.get('/api/projects',(req,res)=>{
  const projects=all('SELECT p.* FROM projects p JOIN members m ON m.project_id=p.id WHERE m.user_id=? ORDER BY p.updated DESC',req.user.id).map(unpack)
  const summary=all(`SELECT r.id,r.project_id,r.type,r.data,r.version,r.updated,r.author FROM records r JOIN members m ON m.project_id=r.project_id WHERE m.user_id=? AND r.type IN ('task','event','milestone')`,req.user.id).map(unpack)
  const members=all(`SELECT m.project_id,u.id,u.name,u.role FROM members m JOIN users u ON u.id=m.user_id WHERE m.project_id IN (SELECT project_id FROM members WHERE user_id=?)`,req.user.id)
  res.json({projects,summary,members})
})
app.get('/api/templates',teacher,(req,res)=>res.json(all('SELECT id,name FROM templates WHERE owner=? ORDER BY name',req.user.id)))
app.delete('/api/templates/:id',teacher,(req,res)=>{
  run('DELETE FROM templates WHERE owner=? AND id=?',req.user.id,req.params.id);res.json({})
})
function shapeProject(body,old={}){
  const title=string(body.title,300)
  if(!title) bad(400,'Ein Projekttitel ist erforderlich.')
  const columns=Array.isArray(body.columns)?body.columns.slice(0,16).map(x=>({id:string(x.id,70),label:string(x.label,60)})):old.columns||defaultColumns
  if(columns.some(x=>!x.id||!x.label)||new Set(columns.map(x=>x.id)).size!==columns.length||!columns.some(x=>x.id==='open')||!columns.some(x=>x.id==='done')) bad(400,'Die Spalten Offen und Erledigt sowie eindeutige Spalten sind erforderlich.')
  return {...old,title,shortTitle:string(body.shortTitle,90),field:string(body.field,80),year:Number(body.year)||new Date().getFullYear(),grade:string(body.grade,24),goal:string(body.goal,1800),columns,presentation:normalizePresentation(body.presentation??old.presentation,old.demo?'research':'advanced')}
}
function copyRecords(records, add, {structureOnly=true}={}) {
  const ids=new Map()
  for(const item of records) ids.set(item.id,add(item.type,{...item.data}).id)
  for(const item of records) {
    const data=structuredClone(item.data)
    for(const key of ['links','dependencies','assignees']) if(Array.isArray(data[key])) data[key]=data[key].filter(id=>ids.has(id)).map(id=>ids.get(id))
    for(const key of ['phase','milestone','folder','target','program']) if(key in data) data[key]=ids.get(data[key])||''
    for(const block of data.blocks||[]) if(block.file)block.file=ids.get(block.file)||''
    if(item.type==='task'&&structureOnly) Object.assign(data,{status:'open',progress:0,checklist:(data.checklist||[]).map(x=>({...x,done:false}))})
    if(item.type==='milestone'&&structureOnly) data.done=false
    if(item.type==='sensorDashboard')data.nodes=data.nodes.map(node=>node.dataset?{...node,dataset:ids.get(node.dataset)||''}:node)
    if(item.type==='file')run('INSERT INTO blobs SELECT ?,data FROM blobs WHERE record_id=?',ids.get(item.id),item.id)
    run('UPDATE records SET data=? WHERE id=?',JSON.stringify(data),ids.get(item.id))
  }
}
app.post('/api/projects',teacher,(req,res)=>{
  const body=req.body, data=shapeProject(body)
  const template=body.template&&get('SELECT data FROM templates WHERE id=? AND owner=?',body.template,req.user.id)
  if(body.template&&!template) bad(404,'Vorlage nicht gefunden.')
  const pid=transaction(()=>createProject(req.user.id,data,add=>{
    if(template) copyRecords(JSON.parse(template.data),add)
    else seedStructure(add,body.structure!==false)
  }))
  res.status(201).json({id:pid})
})
app.post('/api/join',loginGuard,(req,res)=>{
  const result=transaction(()=>{
    const item=invite(req.body.code)
    if(item.role==='teacher'&&req.user.role==='student') bad(403,'Ein freigeschaltetes Lehrkraftkonto ist erforderlich.')
    if(item.role==='student'&&req.user.role!=='student') bad(403,'Verwende einen Einladungscode für betreuende Lehrkräfte.')
    if(run('INSERT OR IGNORE INTO members VALUES(?,?)',item.project_id,req.user.id).changes) note(item.project_id,req.user.id,'beigetreten',req.user.name)
    return item.project_id
  })
  res.json({id:result})
})
app.get('/api/projects/:pid',projectRoute,(req,res)=>{
  const pid=req.project.id
  const members=all('SELECT u.id,u.name,u.role FROM members m JOIN users u ON u.id=m.user_id WHERE m.project_id=? AND u.enabled=1 ORDER BY u.name',pid)
  const activity=all('SELECT a.*,u.name FROM activity a LEFT JOIN users u ON u.id=a.actor WHERE a.project_id=? ORDER BY seq DESC LIMIT 100',pid)
  const seen=get('SELECT seq FROM seen WHERE project_id=? AND user_id=?',pid,req.user.id)?.seq||0
  res.json({project:req.project,records:all('SELECT * FROM records WHERE project_id=? ORDER BY created,id',pid).map(unpack),members,activity,seen,uploadMB:uploadMB(),simulatorCompiler:!!unoCompiler})
})
function updateProject(project,user,data,version){
  transaction(()=>{
    for(const task of all("SELECT data FROM records WHERE project_id=? AND type='task'",project.id).map(unpack)){
      if(task.data.status&&!data.columns.some(x=>x.id===task.data.status)) bad(409,'Verschiebe zuerst alle Aufgaben aus der zu löschenden Spalte.')
    }
    const result=run('UPDATE projects SET data=?,version=version+1,updated=? WHERE id=? AND version=?',JSON.stringify(data),now(),project.id,Number(version)||0)
    if(!result.changes) bad(409,'Das Projekt wurde zwischenzeitlich geändert. Lade es neu.')
    note(project.id,user.id,'bearbeitet',data.title)
  })
}
app.put('/api/projects/:pid',teacher,projectRoute,(req,res)=>{
  const {project,user,body}=req
  const data={...shapeProject(body,project.data),archived:!!body.archived}
  updateProject(project,user,data,body.version)
  res.json({})
})
app.put('/api/projects/:pid/presentation',teacher,projectRoute,(req,res)=>{
  const {project,user,body}=req
  updateProject(project,user,{...project.data,presentation:normalizePresentation(body.presentation)},body.version)
  res.json({})
})
app.put('/api/projects/:pid/columns',projectRoute,(req,res)=>{
  const {project,user,body}=req
  writable(project)
  const {columns}=shapeProject({...project.data,columns:body.columns},project.data)
  updateProject(project,user,{...project.data,columns},body.version)
  res.json({})
})
app.get('/api/projects/:pid/checkpoints',projectRoute,(req,res)=>{
  res.json(all(`SELECT c.id,c.message,c.created,u.name FROM project_checkpoints c
    LEFT JOIN users u ON u.id=c.author WHERE c.project_id=? ORDER BY c.id DESC`,req.project.id))
})
app.post('/api/projects/:pid/checkpoints',teacher,projectRoute,(req,res)=>{
  writable(req.project)
  const message=string(req.body?.message,160).replace(/\s+/g,' ')
  if(!message)bad(400,'Gib dem Projektstand eine kurze Beschreibung.')
  const {project,user}=req
  const id=transaction(()=>{
    const snapshot=JSON.stringify(captureWorkspace(project))
    const usage=get('SELECT count(*) AS count,coalesce(sum(length(CAST(snapshot AS BLOB))),0) AS bytes FROM project_checkpoints WHERE project_id=?',project.id)
    if(usage.count>=50||usage.bytes+Buffer.byteLength(snapshot)>12*1024*1024)bad(409,'Das Versionsarchiv hat sein Limit erreicht.')
    const previous=get('SELECT snapshot FROM project_checkpoints WHERE project_id=? ORDER BY id DESC LIMIT 1',project.id)
    if(previous?.snapshot===snapshot)bad(409,'Seit dem letzten gespeicherten Stand wurden diese Inhalte nicht geändert.')
    const saved=run('INSERT INTO project_checkpoints(project_id,author,message,created,snapshot) VALUES(?,?,?,?,?)',project.id,user.id,message,now(),snapshot)
    note(project.id,user.id,'gesichert','Projektstand · '+message)
    return Number(saved.lastInsertRowid)
  })
  res.status(201).json({id})
})
app.get('/api/projects/:pid/checkpoints/:id',projectRoute,(req,res)=>{
  const current=get('SELECT snapshot FROM project_checkpoints WHERE project_id=? AND id=?',req.project.id,req.params.id)
  if(!current)bad(404,'Projektstand nicht gefunden.')
  const older=get('SELECT snapshot FROM project_checkpoints WHERE project_id=? AND id<? ORDER BY id DESC LIMIT 1',req.project.id,req.params.id)
  const present=JSON.parse(current.snapshot), past=older?JSON.parse(older.snapshot):{records:[]}
  const currentRows=present.records, previousRows=past.records
  const before=new Map(previousRows.map(row=>[row.id,row])), after=new Set(currentRows.map(row=>row.id))
  const differences=currentRows.flatMap(row=>{
    const previous=before.get(row.id)
    return !previous||JSON.stringify(previous.data)!==JSON.stringify(row.data)||past.files?.[row.id]!==present.files?.[row.id]?[{title:row.data.title,type:row.type,change:previous?'Geändert':'Hinzugefügt'}]:[]
  })
  for(const row of previousRows)if(!after.has(row.id))differences.push({title:row.data.title,type:row.type,change:'Entfernt'})
  if(present.format>=2&&JSON.stringify(past.project)!==JSON.stringify(present.project)){
    differences.unshift({title:present.title,type:'project',change:past.project?'Geändert':'Hinzugefügt'})
  }
  res.json(differences)
})
app.post('/api/projects/:pid/git-key',projectRoute,(req,res)=>{
  const token=randomBytes(32).toString('hex')
  const expires=Date.now()+30*86400_000
  run(`INSERT INTO project_git_keys VALUES(?,?,?,?) ON CONFLICT(project_id,user_id)
    DO UPDATE SET token_hash=excluded.token_hash,expires=excluded.expires`,req.project.id,req.user.id,hash(token),expires)
  res.json({token,expires})
})
app.delete('/api/projects/:pid/git-key',projectRoute,(req,res)=>{
  run('DELETE FROM project_git_keys WHERE project_id=? AND user_id=?',req.project.id,req.user.id)
  res.json({})
})
app.post('/api/projects/:pid/copy',teacher,projectRoute,(req,res)=>{
  const data={...req.project.data,title:string(req.body.title,300)||req.project.data.title+' (Kopie)',shortTitle:'',archived:false}
  const structureOnly=req.body.structureOnly===true
  const records=all('SELECT * FROM records WHERE project_id=?',req.project.id).map(unpack).filter(x=>structureOnly?templateTypes.has(x.type):!['message','comment'].includes(x.type))
  const id=transaction(()=>createProject(req.user.id,data,add=>copyRecords(records,add,{structureOnly})))
  res.json({id})
})
app.post('/api/projects/:pid/template',teacher,projectRoute,(req,res)=>{
  const name=string(req.body.name)
  if(!name) bad(400,'Ein Vorlagenname ist erforderlich.')
  const records=all('SELECT id,type,data FROM records WHERE project_id=?',req.project.id).map(unpack).filter(x=>templateTypes.has(x.type))
  run('INSERT INTO templates VALUES(?,?,?,?)',randomUUID(),req.user.id,name,JSON.stringify(records))
  res.json({})
})
app.post('/api/projects/:pid/invites',teacher,projectRoute,(req,res)=>{
  writable(req.project)
  const code=randomBytes(12).toString('hex')
  const days=Math.min(30,Math.max(1,Number(req.body.days)||7))
  const expires=Date.now()+days*86400_000
  run('INSERT INTO invites VALUES(?,?,?,?)',hash(code),req.project.id,expires,req.body.role==='teacher'?'teacher':'student')
  res.json({code,expires})
})
app.delete('/api/projects/:pid/invites',teacher,projectRoute,(req,res)=>{
  run('DELETE FROM invites WHERE project_id=?',req.project.id);res.json({})
})
app.delete('/api/projects/:pid/members/:id',teacher,projectRoute,(req,res)=>{
  writable(req.project)
  if(req.params.id===req.user.id) bad(400,'Entferne dein eigenes Konto über eine weitere betreuende Lehrkraft.')
  transaction(()=>{
    const member=get('SELECT name FROM users WHERE id=?',req.params.id)
    run('DELETE FROM project_git_keys WHERE project_id=? AND user_id=?',req.project.id,req.params.id)
    if(run('DELETE FROM members WHERE project_id=? AND user_id=?',req.project.id,req.params.id).changes) note(req.project.id,req.user.id,'aus dem Team entfernt',member.name)
  })
  res.json({})
})
app.post('/api/projects/:pid/seen',projectRoute,(req,res)=>{
  const max=get('SELECT MAX(seq) AS n FROM activity WHERE project_id=?',req.project.id)?.n||0
  run(`INSERT INTO seen VALUES(?,?,?) ON CONFLICT(user_id,project_id) DO UPDATE SET seq=MAX(seen.seq,excluded.seq)`,req.user.id,req.project.id,Math.max(0,Math.min(max,Number(req.body.seq)||0)))
  res.json({})
})

function sanitize(type,d,pid,context){
  if(!d||typeof d!=='object'||Array.isArray(d)) bad(400,'Ungültiger Inhalt.')
  const title=string(d.title,240)
  if(!title) bad(400,'Ein Titel ist erforderlich.')
  const clean={title}
  const textKeys={
    task:['description','priority','tags','status'],milestone:['description'],event:['eventType','description','time','rrule','reminder'],
    journal:['time'],source:['type','author','url','summary','notes','tags'],experiment:['question','hypothesis','materials','setup','procedure','independent','dependent','constants','protocol','observations','results','errors','conclusion','series'],
    sensor:['purpose','hardware','interface','range','resolution','uncertainty','calibration','sampling','tests'],
    onenote:['kind','url','description'],comment:['body'],message:['body']
  }
  for(const key of textKeys[type]||[]) clean[key]=string(d[key],['status','time','priority','type','eventType','kind','reminder','rrule'].includes(key)?300:24000)
  for(const key of ['start','end','date','published','accessed']){
    if(!Object.hasOwn(d,key)) continue
    const value=string(d[key],10), date=new Date(value+'T00:00:00Z')
    if(value&&(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(+date)||date.toISOString().slice(0,10)!==value)) bad(400,'Ungültiges Datum.')
    clean[key]=value
  }
  if(clean.start&&clean.end&&clean.start>clean.end) bad(400,'Der Start muss vor oder am Ende liegen.')
  if(['event','milestone'].includes(type)&&!clean.date) bad(400,'Ein Datum ist erforderlich.')
  if(clean.time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(clean.time)) bad(400,'Ungültige Uhrzeit.')
  if(clean.rrule){
    if(!/^[A-Z0-9=,;+-]+$/i.test(clean.rrule)) bad(400,'Ungültige Wiederholungsregel.')
    try{clean.rrule=ICAL.Recur.fromString(clean.rrule).toString()}catch{bad(400,'Ungültige Wiederholungsregel.')}
  }
  if(type==='event')clean.reminder=String(Math.round(Math.max(0,Math.min(10080,Number(clean.reminder)||0))))
  if(clean.url){
    let parsed
    try{parsed=new URL(clean.url)}catch{bad(400,'Gib eine gültige Webadresse ein.')}
    if(!['https:','http:','onenote:'].includes(parsed.protocol)||parsed.protocol==='onenote:'&&type!=='onenote') bad(400,'Diese Webadresse wird nicht unterstützt.')
  }
  function ref(value,kind){
    if(!value) return ''
    const record=context?context.lookup(value):get('SELECT type FROM records WHERE id=? AND project_id=?',string(value,64),pid)
    if(!record||kind&&record.type!==kind) bad(400,'Eine Verknüpfung ist in diesem Projekt nicht verfügbar.')
    return value
  }
  if(d.links) clean.links=Array.from(new Set(d.links)).slice(0,80).map(id=>ref(id)).filter(Boolean)
  if(type==='task'){
    const columns=context?.columns??unpack(get('SELECT data FROM projects WHERE id=?',pid)).data.columns
    clean.status=columns.some(c=>c.id===clean.status)?clean.status:'open'
    clean.progress=clean.status==='done'?100:Math.min(99,Math.max(0,Number(d.progress)||0))
    clean.checklist=Array.isArray(d.checklist)?d.checklist.slice(0,100).map(x=>({text:string(x.text,300),done:!!x.done})).filter(x=>x.text):[]
    clean.dependencies=Array.isArray(d.dependencies)?Array.from(new Set(d.dependencies)).slice(0,50).map(id=>ref(id,'task')).filter(Boolean):[]
    clean.assignees=Array.isArray(d.assignees)?Array.from(new Set(d.assignees)).slice(0,40).filter(id=>context?context.memberIds.has(id):get('SELECT 1 FROM members WHERE project_id=? AND user_id=?',pid,string(id,64))):[]
    clean.milestone=ref(d.milestone,'milestone')
  }
  if(['task','milestone'].includes(type)) clean.phase=ref(d.phase,'phase')
  if(type==='milestone')clean.done=d.done===true
  if(['journal','report'].includes(type)){
    clean.blocks=Array.isArray(d.blocks)?d.blocks.slice(0,100).map(x=>({type:string(x.type,40),text:string(x.text,20000),file:x.file?ref(x.file,'file'):''})):[]
    clean.position=Math.max(0,Math.min(999,Number(d.position)||0))
  }
  if(type==='dataset'){
    clean.columns=Array.isArray(d.columns)?d.columns.slice(0,48).map(column=>{
      const normalized={name:string(column.name,100),unit:string(column.unit,40)}
      if(Object.hasOwn(fieldKinds,column.kind))normalized.kind=column.kind
      if(column.required===true)normalized.required=true
      if(column.repeat===true)normalized.repeat=true
      if(normalized.kind==='choice'){
        normalized.choices=Array.isArray(column.choices)?[...new Set(column.choices.map(value=>string(value,180)).filter(Boolean))].slice(0,50):[]
        if(!normalized.choices.length)bad(400,`„${normalized.name}“ braucht Auswahlwerte.`)
      }
      if(!normalized.kind||normalized.kind==='number')for(const key of ['resolution','uncertainty']){
        const value=string(column[key],40)
        if(!value)continue
        const amount=numeric(value)
        if(amount===null||amount<0||key==='resolution'&&amount===0)bad(400,`Prüfe Auflösung und Unsicherheit von „${normalized.name}“.`)
        normalized[key]=value
      }
      return normalized
    }):[]
    if(!clean.columns.length||clean.columns.some(column=>!column.name)) bad(400,'Gib jeder Spalte einen Namen.')
    clean.rows=Array.isArray(d.rows)?d.rows.slice(0,5000).map((row,index)=>{
      const cells=clean.columns.map((_,i)=>string(String(row?.[i]??''),180))
      if(cells.some(Boolean))clean.columns.forEach((column,i)=>{
        const issue=measurementIssue(column,cells[i])
        if(issue)bad(400,`Zeile ${index+1}: „${column.name}“ ${issue}.`)
      })
      return cells
    }):[]
    if(Object.hasOwn(d,'protocol')){
      if(!Array.isArray(d.protocol)||d.protocol.length>16)bad(400,'Ein Messprotokoll erlaubt bis zu 16 Blöcke.')
      const axis=(value,fallback)=>{
        if(typeof value!=='string'||!/^\d+$/.test(value))return fallback
        const column=clean.columns[Number(value)]
        return column&&(!column.kind||column.kind==='number')?String(Number(value)):fallback
      }
      clean.protocol=d.protocol.map(block=>{
        if(!block||!['table','diagram','text'].includes(block.type))bad(400,'Unbekannter Protokollblock.')
        const base={type:block.type,title:string(block.title,100)}
        if(block.type==='diagram')return {...base,x:axis(block.x,'index'),y:axis(block.y,'')}
        const lines=Math.max(1,Math.min(50,Math.trunc(Number(block.lines))|| (block.type==='text'?4:12)))
        if(block.type==='text')return {...base,lines,hint:string(block.hint,1000),text:string(block.text,6000)}
        return {...base,lines}
      })
    }
  }
  if(type==='code'){
    if(!validCodePath(title))bad(400,'Ungültiger Dateipfad. Nutze Ordnernamen, Buchstaben, Zahlen, Punkt, Unterstrich oder Bindestrich.')
    if(typeof d.content!=='string'||d.content.length>240000||d.content.includes('\0'))bad(400,'Code-Dateien dürfen bis zu 240.000 Zeichen enthalten.')
    clean.content=d.content
  }
  if(type==='sensorDashboard'){
    try{clean.nodes=cleanDashboard(d.nodes,id=>ref(id,'dataset'))}catch(error){bad(400,error.message)}
    clean.baud=[9600,19200,38400,57600,115200,230400,460800].includes(d.baud)?d.baud:115200
    clean.links=[...new Set(clean.nodes.filter(node=>node.dataset).map(node=>node.dataset))]
  }
  if(type==='sensorPreset'){
    try{clean.part=cleanSensorPreset({...d.part,name:title})}catch(error){bad(400,error.message)}
  }
  if(type==='sensor'){
    if(Object.hasOwn(d,'program')){
      clean.program=ref(d.program,'code')
      if(clean.program&&!/\.ino$/i.test(unpack(get('SELECT data FROM records WHERE id=?',clean.program)).data.title))bad(400,'Wähle eine Arduino-Sketchdatei (.ino).')
    }
    if(d.simulation){
      try{clean.simulation=cleanCircuit(d.simulation)}catch(error){bad(400,error.message)}
    }
    clean.stage=['Entwurf','Prototyp','Erprobt'].includes(d.stage)?d.stage:'Entwurf'
    clean.pins=Array.isArray(d.pins)?d.pins.slice(0,60).map(pin=>({
      from:string(pin?.from,160),to:string(pin?.to,160),note:string(pin?.note,500)
    })).filter(pin=>pin.from||pin.to||pin.note):[]
  }
  if(['folder','file'].includes(type)) clean.folder=ref(d.folder,'folder')
  if(type==='comment'){
    clean.target=ref(d.target)
    if(!clean.target) bad(400,'Bezug für den Kommentar fehlt.')
  }
  return clean
}
function orderedReferences(pid,id,data,type,lookup=next=>unpack(get('SELECT data FROM records WHERE project_id=? AND id=?',pid,next))){
  const field=type==='task'?'dependencies':type==='folder'?'folder':null
  if(!field) return
  const seen=new Set(), pending=[data[field]].flat().filter(Boolean)
  while(pending.length){
    const next=pending.pop()
    if(next===id) bad(400,type==='task'?'Diese Aufgabenabhängigkeit erzeugt einen Kreis.':'Dieser Ordner liegt bereits im Zielordner.')
    if(seen.has(next)) continue
    seen.add(next)
    const record=lookup(next)
    if(record) pending.push(...[record.data[field]].flat().filter(Boolean))
  }
}
function planningContext(project){
  const records=all('SELECT id,type,version,data FROM records WHERE project_id=? ORDER BY created,id',project.id).map(unpack)
  const members=all('SELECT u.id,u.username FROM members m JOIN users u ON u.id=m.user_id WHERE m.project_id=? ORDER BY u.username',project.id)
  return {project,records,members,sanitize,checkDependencies:orderedReferences}
}
app.get('/api/projects/:pid/planning-transfer',teacher,projectRoute,(req,res)=>{
  const {project,records,members}=planningContext(req.project)
  res.json(exportPlan(project,records,members))
})
app.post('/api/projects/:pid/planning-transfer/preview',teacher,projectRoute,(req,res)=>{
  writable(req.project)
  res.json(preparePlan(req.body,planningContext(req.project)).preview)
})
app.post('/api/projects/:pid/planning-transfer',teacher,projectRoute,(req,res)=>{
  const {id:pid}=req.project
  const result=transaction(()=>{
    const project=projectAccess(pid,req.user)
    writable(project)
    const {updates,columns,preview}=preparePlan(req.body?.plan,planningContext(project))
    if(req.body?.token!==preview.token)bad(409,'Die Planung hat sich geändert. Prüfe die Vorschau erneut.')
    if(preview.addedColumns.length)run('UPDATE projects SET data=?,version=version+1,updated=? WHERE id=?',
      JSON.stringify({...project.data,columns}),now(),pid)
    for(const entry of updates){
      if(entry.status==='same')continue
      const time=now(), data=JSON.stringify(entry.data)
      if(entry.status==='add')run('INSERT INTO records VALUES(?,?,?,?,1,?,?,?)',entry.id,pid,entry.type,data,time,time,req.user.id)
      else run('UPDATE records SET data=?,version=version+1,updated=? WHERE id=? AND project_id=?',data,time,entry.id,pid)
      note(pid,req.user.id,entry.status==='add'?'importiert':'per Import aktualisiert',labels[entry.type]+' · '+entry.data.title,entry.id)
    }
    if(preview.addedColumns.length)note(pid,req.user.id,'importiert','Kanban-Spalten ergänzt')
    return preview.counts
  })
  res.json(result)
})
app.post('/api/projects/:pid/sources/import',teacher,projectRoute,(req,res)=>{
  const {project,user}=req
  writable(project)
  const tags=string(req.body?.tags,100)
  const result=transaction(()=>{
    const urls=all("SELECT json_extract(data,'$.url') AS url FROM records WHERE project_id=? AND type='source'",project.id).map(row=>row.url)
    const {entries,duplicates,errors}=parseSourceLinks(req.body?.text,urls)
    if(errors.length) bad(400,errors[0])
    if(!entries.length&&!duplicates) bad(400,'Füge mindestens einen Link ein.')
    const ids=entries.map(entry=>{
      const data=sanitize('source',{...entry,type:'Webseite',tags},project.id)
      const source=insertRecord(project.id,'source',data,user.id)
      note(project.id,user.id,'erstellt',labels.source+' · '+data.title,source.id)
      return source.id
    })
    return {ids,duplicates}
  })
  res.status(result.ids.length?201:200).json(result)
})
function checkCodePath(projectId,path,exclude){
  const normalized=path.toLowerCase()
  const paths=all("SELECT json_extract(data,'$.title') AS path FROM records WHERE project_id=? AND type='code' AND id<>?",projectId,exclude||'')
  if(paths.some(row=>{
    const existing=row.path.toLowerCase()
    return existing===normalized||existing.startsWith(normalized+'/')||normalized.startsWith(existing+'/')
  }))bad(409,'Der Dateiname ist belegt oder kollidiert mit einem Ordner.')
}
app.post('/api/projects/:pid/simulation/compile',projectRoute,async(req,res)=>{
  const record=unpack(get("SELECT data FROM records WHERE project_id=? AND id=? AND type='code'",req.project.id,string(req.body?.file,64)))
  if(!record||!/\.ino$/i.test(record.data.title))bad(404,'Arduino-Sketch in diesem Projekt nicht gefunden.')
  if(!unoCompiler)return res.status(503).json({error:'Der lokale Uno-Compiler ist deaktiviert. Verwende eine kompilierte HEX-Datei.'})
  const source=record.data.content
  if(!source.trim())bad(400,'Der Sketch ist leer.')
  if(Buffer.byteLength(source)>256*1024)bad(413,'Der Sketch überschreitet 256 KiB.')
  let response,result
  try{
    response=await fetch(unoCompiler,{method:'POST',headers:{'Content-Type':'text/plain'},
      body:source,redirect:'error',signal:AbortSignal.timeout(45000)})
    result=await response.json()
  }catch{return res.status(503).json({error:'Der lokale Uno-Compiler ist gerade nicht erreichbar.'})}
  if(!response.ok)return res.status(response.status).json({error:String(result?.error||'Der Sketch konnte nicht kompiliert werden.').slice(0,8000)})
  if(typeof result?.hex!=='string'||result.hex.length>200000)bad(502,'Der Compiler hat keine gültige HEX-Datei geliefert.')
  res.json({hex:result.hex})
})
const globalSensorKey='sensor-preset:'
function globalSensorPresets(){
  return all('SELECT key,value FROM settings WHERE key GLOB ? ORDER BY key',globalSensorKey+'*')
    .map(row=>({id:row.key.slice(globalSensorKey.length),part:JSON.parse(row.value)}))
}
function projectSensorPresets(pid){
  return all("SELECT id,data,version FROM records WHERE project_id=? AND type='sensorPreset' ORDER BY created,id",pid)
    .map(row=>{const record=unpack(row);return {id:record.id,version:record.version,part:record.data.part}})
}
function projectSensorCatalog(pid){
  return [...standardParts,...globalSensorPresets(),...projectSensorPresets(pid)]
}
function checkStudentCircuit(user,project,data,previous){
  if(user.role==='student'&&!studentCircuitAllowed(data.simulation,previous?.simulation,projectSensorCatalog(project.id))){
    bad(403,'Verwende Sensoren aus der Bibliothek. Eigene Vorlagen können betreuende Lehrkräfte anlegen.')
  }
}
app.get('/api/projects/:pid/sensor-catalog',projectRoute,(req,res)=>{
  res.json({shared:globalSensorPresets(),project:projectSensorPresets(req.project.id)})
})
app.get('/api/admin/sensor-catalog',admin,(req,res)=>res.json(globalSensorPresets()))
app.post('/api/admin/sensor-catalog',admin,(req,res)=>{
  let part
  try{part=cleanSensorPreset(req.body)}catch(error){bad(400,error.message)}
  if(globalSensorPresets().length>=100)bad(409,'Die gemeinsame Bibliothek fasst bis zu 100 Sensorvorlagen.')
  const id=randomUUID()
  run('INSERT INTO settings(key,value) VALUES(?,?)',globalSensorKey+id,JSON.stringify(part))
  res.status(201).json({id,part})
})
app.put('/api/admin/sensor-catalog/:id',admin,(req,res)=>{
  let part
  try{part=cleanSensorPreset(req.body?.part)}catch(error){bad(400,error.message)}
  const result=run('UPDATE settings SET value=? WHERE key=? AND value=?',JSON.stringify(part),globalSensorKey+req.params.id,JSON.stringify(req.body?.previous??null))
  if(!result.changes)bad(409,'Die Vorlage wurde inzwischen geändert oder entfernt.')
  res.json({})
})
app.delete('/api/admin/sensor-catalog/:id',admin,(req,res)=>{
  const result=run('DELETE FROM settings WHERE key=? AND value=?',globalSensorKey+req.params.id,JSON.stringify(req.body?.previous??null))
  if(!result.changes)bad(409,'Die Vorlage wurde inzwischen geändert oder entfernt.')
  res.json({})
})

app.post('/api/projects/:pid/simulation/sketch',projectRoute,(req,res)=>{
  const {project,user,body}=req
  writable(project)
  const circuit=unpack(get("SELECT * FROM records WHERE id=? AND project_id=? AND type='sensor'",string(body?.circuit,64),project.id))
  if(!circuit)bad(404,'Schaltung nicht gefunden.')
  const file=transaction(()=>{
    const name='sketch-'+randomUUID().slice(0,12)
    const data={title:`schaltungen/${name}/${name}.ino`,content:'void setup() {\n  Serial.begin(115200);\n}\n\nvoid loop() {\n}\n'}
    checkCodePath(project.id,data.title)
    const sketch=insertRecord(project.id,'code',data,user.id)
    writeRecord(circuit,project,user,body.version,{...circuit.data,simulation:body.simulation,program:sketch.id})
    note(project.id,user.id,'erstellt',labels.code+' · '+data.title,sketch.id)
    return sketch
  })
  res.status(201).json(file)
})
app.post('/api/projects/:pid/sensors/from-template',projectRoute,(req,res)=>{
  const {project,user,body}=req
  writable(project)
  const board=string(body?.board,30), sensor=string(body?.sensor,30)
  const template=sensorTemplate(board,sensor)
  if(!template)bad(400,'Diese Sensorvorlage ist nicht verfügbar.')
  const equipment=transaction(()=>{
    const data=sanitize('sensor',body.data,project.id)
    checkStudentCircuit(user,project,data)
    const name=`${board}-${sensor}-${randomUUID().slice(0,8)}`
    const codeData=sanitize('code',{title:`sensoren/${name}/${name}.ino`,content:template.sketch},project.id)
    checkCodePath(project.id,codeData.title)
    const code=insertRecord(project.id,'code',codeData,user.id)
    note(project.id,user.id,'erstellt',labels.code+' · '+codeData.title,code.id)
    data.program=code.id
    data.links=[...new Set([code.id,...(data.links||[])])].slice(0,80)
    const device=insertRecord(project.id,'sensor',data,user.id)
    note(project.id,user.id,'erstellt',labels.sensor+' · '+data.title,device.id)
    return device
  })
  res.status(201).json(equipment)
})
app.post('/api/projects/:pid/records',projectRoute,(req,res)=>{
  const {project,user,body}=req
  writable(project)
  if(!types.has(body.type)||body.type==='file') bad(400,'Unbekannter Inhaltstyp.')
  if(body.type==='sensorPreset'&&user.role==='student')bad(403,'Nur betreuende Lehrkräfte können Sensorvorlagen anlegen.')
  const result=transaction(()=>{
    if(body.type==='sensorPreset'&&projectSensorPresets(project.id).length>=100)bad(409,'Das Projekt kann bis zu 100 Sensorvorlagen enthalten.')
    const data=sanitize(body.type,body.data,project.id)
    if(body.type==='sensor')checkStudentCircuit(user,project,data)
    if(body.type==='code')checkCodePath(project.id,data.title)
    const record=insertRecord(project.id,body.type,data,user.id)
    note(project.id,user.id,'erstellt',labels[record.type]+' · '+data.title,record.id)
    return record
  })
  pushProjectRecord(project.id,user.id,result)
  res.status(201).json(result)
})
const recordRoute=(req,res,next)=>{
  req.record=unpack(get('SELECT * FROM records WHERE project_id=? AND id=?',req.project.id,req.params.id))
  if(!req.record) bad(404,'Eintrag nicht gefunden.')
  next()
}
app.put('/api/projects/:pid/records/:id',projectRoute,recordRoute,(req,res)=>{
  const {record,project,user,body}=req
  writable(project)
  if(['message','comment'].includes(record.type)&&record.author!==user.id&&user.role==='student') bad(403,'Du kannst nur deine eigenen Beiträge bearbeiten.')
  const data=transaction(()=>writeRecord(record,project,user,body.version,body.data))
  if(record.type==='task')pushProjectRecord(project.id,user.id,{...record,data},record.data.assignees || [])
  res.json({})
})
function writeRecord(record,project,user,version,input){
  if(Number(version)!==record.version)bad(409,'Jemand hat den Eintrag inzwischen bearbeitet. Schließe den Editor und öffne ihn erneut.')
  if(record.type==='sensorPreset'&&user.role==='student')bad(403,'Nur betreuende Lehrkräfte können Sensorvorlagen bearbeiten.')
  const data=sanitize(record.type,input,project.id)
  if(record.type==='sensor')checkStudentCircuit(user,project,data,record.data)
  orderedReferences(project.id,record.id,data,record.type)
  if(record.type==='code')checkCodePath(project.id,data.title,record.id)
  if(record.type==='file')Object.assign(data,{size:record.data.size,mime:record.data.mime,measurement:record.data.measurement})
  if(['journal','report','dataset','experiment','sensor','sensorDashboard','code'].includes(record.type)){
    const previousEditor=get("SELECT actor FROM activity WHERE project_id=? AND target=? AND action='bearbeitet' ORDER BY seq DESC LIMIT 1",project.id,record.id)
    run('INSERT INTO revisions VALUES(?,?,?,?,?)',record.id,record.version,JSON.stringify(record.data),previousEditor?previousEditor.actor:record.author,record.updated)
  }
  const result=run('UPDATE records SET data=?,version=version+1,updated=? WHERE id=? AND version=?',JSON.stringify(data),now(),record.id,record.version)
  if(!result.changes)bad(409,'Der Eintrag wurde zwischenzeitlich geändert.')
  note(project.id,user.id,'bearbeitet',labels[record.type]+' · '+data.title,record.id)
  return data
}
app.post('/api/projects/:pid/records/:id/restore',teacher,projectRoute,recordRoute,(req,res)=>{
  const {record,project,user,body}=req
  writable(project)
  if(!['experiment','dataset','sensor','sensorDashboard','code'].includes(record.type))bad(400,'Für diesen Eintrag ist keine Wiederherstellung möglich.')
  const revision=unpack(get('SELECT data FROM revisions WHERE record_id=? AND version=?',record.id,Number(body.revision)))
  if(!revision)bad(404,'Version nicht gefunden.')
  const data={...revision.data,links:revision.data.links?.filter(id=>get('SELECT id FROM records WHERE project_id=? AND id=?',project.id,id))||[]}
  if(data.program&&!get('SELECT id FROM records WHERE project_id=? AND id=?',project.id,data.program))data.program=''
  if(record.type==='sensorDashboard')data.nodes=data.nodes.map(node=>node.dataset&&!data.links.includes(node.dataset)?{...node,dataset:''}:node)
  transaction(()=>writeRecord(record,project,user,body.version,data))
  res.json({})
})
app.delete('/api/projects/:pid/records/:id',projectRoute,recordRoute,(req,res)=>{
  const {record,project,user}=req
  writable(project)
  if(['message','comment'].includes(record.type)&&record.author!==user.id&&user.role==='student') bad(403,'Du kannst nur deine eigenen Beiträge löschen.')
  if(record.type==='sensorPreset'&&user.role==='student')bad(403,'Nur betreuende Lehrkräfte können Sensorvorlagen löschen.')
  transaction(()=>{
    if(Number(req.body?.version)!==record.version) bad(409,'Eintrag wurde zwischenzeitlich geändert.')
    const siblings=all('SELECT id,type,data FROM records WHERE project_id=? AND id<>?',project.id,record.id).map(unpack)
    if(record.type==='folder'&&siblings.some(x=>x.data.folder===record.id)) bad(409,'Leere den Ordner vor dem Löschen.')
    for(const item of siblings){
      const data=item.data
      if(data.target===record.id){run('DELETE FROM records WHERE id=?',item.id);continue}
      let changed=false
      if(item.type==='sensorDashboard'&&data.nodes.some(node=>node.dataset===record.id)){
        data.nodes=data.nodes.map(node=>node.dataset===record.id?{...node,dataset:''}:node)
        changed=true
      }
      for(const key of ['links','dependencies']) if(data[key]?.includes(record.id)) {data[key]=data[key].filter(id=>id!==record.id);changed=true}
      for(const key of ['milestone','phase','program']) if(data[key]===record.id){data[key]='';changed=true}
      for(const block of data.blocks||[]) if(block.file===record.id){block.file='';changed=true}
      if(changed) run('UPDATE records SET data=?,version=version+1,updated=? WHERE id=?',JSON.stringify(data),now(),item.id)
    }
    run('DELETE FROM records WHERE id=?',record.id)
    note(project.id,user.id,'gelöscht',labels[record.type]+' · '+record.data.title)
  })
  res.json({})
})
app.get('/api/projects/:pid/records/:id/history',projectRoute,recordRoute,(req,res)=>{
  res.json(all('SELECT r.*, u.name FROM revisions r LEFT JOIN users u ON u.id=r.author WHERE record_id=? ORDER BY version DESC',req.record.id).map(unpack))
})
app.get('/api/projects/:pid/records/:id/versions',projectRoute,recordRoute,(req,res)=>{
  const before=Number(req.query.before)||Number.MAX_SAFE_INTEGER
  res.json(all(`SELECT r.version,r.updated,u.name FROM revisions r LEFT JOIN users u ON u.id=r.author
    WHERE r.record_id=? AND r.version<? ORDER BY r.version DESC LIMIT 51`,req.record.id,before))
})
app.get('/api/projects/:pid/records/:id/versions/:version',projectRoute,recordRoute,(req,res)=>{
  const revision=unpack(get('SELECT data FROM revisions WHERE record_id=? AND version=?',req.record.id,Number(req.params.version)))
  if(!revision)bad(404,'Version nicht gefunden.')
  res.json(revision.data)
})
function upload(req,res,next){
  writable(req.project)
  multer({storage:multer.memoryStorage(),limits:{fileSize:uploadMB()*1024*1024,files:1,fields:3}}).single('file')(req,res,next)
}
const projectApps='/api/projects/:pid/apps'
const appMetadata="id,title,filename,CASE WHEN web_url IS NULL THEN kind ELSE 'link' END AS kind,web_url,visible,browser,length(bytes) AS size,thumbnail IS NOT NULL AS has_thumbnail"
const appAccess=`((project_id=? AND (? OR visible=1)) OR EXISTS (
  SELECT 1 FROM project_app_shares s WHERE s.app_id=project_apps.id AND s.project_id=?
))`
function visibleApp(req,extra=''){
  const pid=req.project.id
  const item=get('SELECT '+appMetadata+extra+' FROM project_apps WHERE id=? AND '+appAccess,
    req.params.appId,pid,req.user.role==='student'?0:1,pid)
  if(!item)bad(404,'App nicht gefunden.')
  return item
}
app.get(projectApps,projectRoute,(req,res)=>{
  const pid=req.project.id
  const canManage=req.user.role!=='student'
  const items=all('SELECT '+appMetadata+',project_id FROM project_apps WHERE '+appAccess+' ORDER BY title,id',pid,canManage?1:0,pid)
  res.json(items.map(({project_id,...item})=>({
    ...item,managed:canManage&&project_id===pid,
    ...(canManage&&project_id===pid?{shares:all(`SELECT s.project_id FROM project_app_shares s
      JOIN members m ON m.project_id=s.project_id WHERE s.app_id=? AND m.user_id=?`,item.id,req.user.id).map(row=>row.project_id)}:{})
  })))
})
const thumbnailSignatures={png:'89504e470d0a1a0a',jpeg:'ffd8ff',gif:'47494638',webp:'52494646'}
function embeddedThumbnail(html){
  const images=html.matchAll(/<img\b[^>]*?\ssrc\s*=\s*(["'])(data:image\/(png|jpeg|gif|webp);base64,([A-Za-z0-9+/=]+))\1/gi)
  for(const [, ,source,type,data] of images){
    if(data.length>350000)continue
    const bytes=Buffer.from(data,'base64')
    const kind=type.toLowerCase(), signature=thumbnailSignatures[kind]
    if(bytes.subarray(0,8).toString('hex').startsWith(signature)&&
      (kind!=='webp'||bytes.subarray(8,12).toString()==='WEBP'))return source
  }
  return null
}
const validThumbnail=value=>typeof value==='string'&&value.length<=350000&&
  /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(value)
function toolWebAddress(raw){
  const value=typeof raw==='string'?raw.trim():''
  const target=URL.parse(value)
  if(value.length>2048||!target||!['https:','http:'].includes(target.protocol)||target.username||target.password)
    bad(400,'Gib eine vollständige HTTP- oder HTTPS-Adresse ohne Anmeldedaten ein.')
  return target
}
function toolFile(file){
  if(!file?.size)bad(400,'Wähle eine HTML- oder ZIP-Datei aus.')
  const filename=string(file.originalname,240)
  const kind=/\.html?$/i.test(filename)?'html':/\.zip$/i.test(filename)?'zip':''
  const bytes=file.buffer
  if(!kind||kind==='zip'&&!['504b0304','504b0506'].includes(bytes.subarray(0,4).toString('hex')))bad(400,'Unterstützt werden HTML-Dateien und ZIP-Archive.')
  return {filename,kind,bytes}
}
app.post(projectApps,teacher,projectRoute,upload,(req,res)=>{
  const supplied=req.body.thumbnail
  if(supplied!==undefined&&!validThumbnail(supplied))bad(400,'Das Vorschaubild ist ungültig.')
  const id=randomUUID()
  const title=string(req.body.title,160)
  if(req.body.webUrl!==undefined){
    if(req.file)bad(400,'Wähle einen Weblink oder eine Datei.')
    const target=toolWebAddress(req.body.webUrl)
    run("INSERT INTO project_apps(id,project_id,title,filename,kind,bytes,thumbnail,web_url) VALUES(?,?,?,'','html',?,?,?)",
      id,req.project.id,title||target.hostname,Buffer.alloc(0),supplied??null,target.href)
  }else{
    const {filename,kind,bytes}=toolFile(req.file)
    const thumbnail=supplied??(kind==='html'?embeddedThumbnail(bytes.toString('utf8')):null)
    run('INSERT INTO project_apps(id,project_id,title,filename,kind,browser,bytes,thumbnail) VALUES(?,?,?,?,?,?,?,?)',
      id,req.project.id,title||filename,filename,kind,kind==='html'?1:0,bytes,thumbnail)
  }
  res.status(201).json({id})
})
app.put(projectApps+'/:appId',teacher,projectRoute,upload,(req,res)=>{
  const item=get('SELECT id,title,kind,web_url FROM project_apps WHERE id=? AND project_id=?',req.params.appId,req.project.id)
  if(!item)bad(404,'Tool nicht gefunden.')
  const thumbnail=req.body.thumbnail
  if(thumbnail!==undefined&&!validThumbnail(thumbnail))bad(400,'Das Vorschaubild ist ungültig.')
  const title=string(req.body.title,160)||item.title
  transaction(()=>{
    if(item.web_url){
      if(req.file)bad(400,'Ein Weblink kann nur durch eine Webadresse ersetzt werden.')
      const target=toolWebAddress(req.body.webUrl??item.web_url)
      run('UPDATE project_apps SET web_url=? WHERE id=?',target.href,item.id)
    }else if(req.file){
      const {filename,kind,bytes}=toolFile(req.file)
      if(kind!==item.kind)bad(400,'Die neue Datei muss denselben Dateityp haben.')
      run('UPDATE project_apps SET filename=?,bytes=? WHERE id=?',filename,bytes,item.id)
    }else if(req.body.webUrl!==undefined)bad(400,'Dieses Tool erwartet eine Datei.')
    run('UPDATE project_apps SET title=?,thumbnail=COALESCE(?,thumbnail) WHERE id=?',title,thumbnail??null,item.id)
  })
  res.json({ok:true})
})
app.patch(projectApps+'/:appId',teacher,projectRoute,(req,res)=>{
  writable(req.project)
  const item=get('SELECT id,kind,web_url FROM project_apps WHERE project_id=? AND id=?',req.project.id,req.params.appId)
  if(!item)bad(404,'App nicht gefunden.')
  const {visible,browser,share}=req.body||{}
  if(typeof visible!=='boolean'||typeof browser!=='boolean')bad(400,'Die Freigabe ist ungültig.')
  transaction(()=>{
    if(share!==undefined){
      if(typeof share?.projectId!=='string'||share.projectId===req.project.id||typeof share.enabled!=='boolean')bad(400,'Wähle ein anderes Projekt.')
      const target=projectAccess(share.projectId,req.user)
      if(share.enabled){
        writable(target)
        run('INSERT OR IGNORE INTO project_app_shares VALUES(?,?)',item.id,target.id)
      }else run('DELETE FROM project_app_shares WHERE app_id=? AND project_id=?',item.id,target.id)
    }
    run('UPDATE project_apps SET visible=?,browser=? WHERE id=?',visible?1:0,item.kind==='html'&&!item.web_url&&browser?1:0,item.id)
  })
  res.json({ok:true})
})
app.get(projectApps+'/:appId/thumbnail',projectRoute,(req,res)=>{
  const item=visibleApp(req,',thumbnail')
  if(!item.thumbnail)bad(404,'Kein Vorschaubild vorhanden.')
  const [header,data]=item.thumbnail.split(',',2)
  res.type(header.slice(5,header.indexOf(';'))).send(Buffer.from(data,'base64'))
})
app.put(projectApps+'/:appId/thumbnail',teacher,projectRoute,(req,res)=>{
  writable(req.project)
  const thumbnail=req.body?.thumbnail
  if(!validThumbnail(thumbnail))bad(400,'Das Vorschaubild ist ungültig.')
  const changed=run("UPDATE project_apps SET thumbnail=? WHERE id=? AND project_id=? AND kind='html' AND web_url IS NULL",
    thumbnail,req.params.appId,req.project.id)
  if(!changed.changes)bad(404,'App nicht gefunden.')
  res.json({ok:true})
})
app.get(projectApps+'/:appId/download',projectRoute,(req,res)=>{
  const item=visibleApp(req,',bytes')
  if(item.web_url)bad(404,'Für dieses Tool gibt es keine Download-Datei.')
  res.attachment(item.filename).type('application/octet-stream').send(Buffer.from(item.bytes))
})
const thumbnailRenderer=readFileSync(createRequire(import.meta.url).resolve('html-to-image/dist/html-to-image.js'),'utf8')
app.get(projectApps+'/:appId/preview',projectRoute,(req,res)=>{
  const capture=req.query.capture==='1'
  if(capture&&req.user.role==='student')bad(403,'Lehrkraftkonto erforderlich.')
  const item=visibleApp(req,',bytes')
  if(item.kind!=='html'||!item.browser&&!capture)bad(404,'Die Browseransicht ist nicht verfügbar.')
  res.set('Content-Security-Policy',"sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; frame-ancestors 'self'; base-uri 'none'; form-action 'none'")
  res.set('Referrer-Policy','no-referrer')
  const nonce=req.query.data
  if(!capture&&typeof nonce==='string'&&/^[a-f0-9]{32}$/.test(nonce)){
    const bridge=`<script>
      if(parent!==window){
        const channel=new MessageChannel();
        channel.port1.onmessage=({data})=>window.dispatchEvent(new CustomEvent('jufo:data',{detail:data}));
        window.addEventListener('jufo:export',({detail})=>{
          try{channel.port1.postMessage({type:'jufo:result',result:detail});}catch{}
        });
        parent.postMessage({type:'jufo:data-ready',nonce:${JSON.stringify(nonce)}},new URL(location.href).origin,[channel.port2]);
      }
    </script>`
    return res.type('html').send(Buffer.concat([Buffer.from(item.bytes),Buffer.from(bridge)]))
  }
  if(!capture)return res.type('html').send(Buffer.from(item.bytes))
  const script=`<script>${thumbnailRenderer}
</script><script>
    setTimeout(async () => {
      let image = '';
      try {
        await Promise.race([document.fonts.ready,new Promise(resolve=>setTimeout(resolve,300))]);
        const root = document.documentElement;
        image = await htmlToImage.toSvg(root,{width:960,height:540,skipFonts:true});
      } catch (error) { console.warn('Thumbnail:',String(error)); }
      parent.postMessage({type:'jufo-app-thumbnail',image}, '*');
    }, 350);
  </script>`
  res.type('html').send(Buffer.concat([Buffer.from(item.bytes),Buffer.from(script)]))
})
app.post('/api/projects/:pid/files',projectRoute,upload,(req,res)=>{
  if(!req.file) bad(400,'Wähle eine Datei aus.')
  const data=sanitize('file',{title:req.file.originalname,folder:req.body.folder},req.project.id), bytes=req.file.buffer
  const magic=bytes.subarray(0,12).toString('hex')
  let mime='application/octet-stream'
  if(magic.startsWith('89504e470d0a1a0a')) mime='image/png'
  else if(magic.startsWith('ffd8ff')) mime='image/jpeg'
  else if(magic.startsWith('4749463837')||magic.startsWith('4749463839')) mime='image/gif'
  else if(magic.startsWith('52494646')&&magic.endsWith('57454250')) mime='image/webp'
  else if(magic.startsWith('255044462d')) mime='application/pdf'
  else if(req.body.measurement!=='1'&&isSQLite(bytes)){
    if(bytes.length>2*1024*1024)bad(413,'Die SQLite-Datei überschreitet das Größenlimit.')
    checkSqliteQuota(req.project.id)
    mime=sqliteMime
  }
  const asSource=req.body.source==='1'
  if(asSource&&mime!=='application/pdf') bad(400,'Wähle eine gültige PDF-Datei.')
  Object.assign(data,{size:bytes.length,mime,...(req.body.measurement==='1'?{measurement:true}:{})})
  const record=transaction(()=>{
    const result=insertRecord(req.project.id,'file',data,req.user.id)
    run('INSERT INTO blobs VALUES(?,?)',result.id,bytes)
    note(req.project.id,req.user.id,'hochgeladen',data.title,result.id)
    if(!asSource) return result
    const source=sanitize('source',{title:data.title.replace(/\.pdf$/i,'')||data.title,type:'Dokument',links:[result.id]},req.project.id)
    const entry=insertRecord(req.project.id,'source',source,req.user.id)
    note(req.project.id,req.user.id,'erstellt',labels.source+' · '+source.title,entry.id)
    return entry
  })
  res.status(201).json(record)
})
const sqliteMime='application/vnd.sqlite3'
function isSQLite(bytes){
  return bytes.length>=512&&bytes.subarray(0,16).equals(Buffer.from('SQLite format 3\0'))
}
function checkSqliteQuota(projectId){
  const count=get("SELECT COUNT(*) AS n FROM records WHERE project_id=? AND type='file' AND json_extract(data,'$.mime')=?",projectId,sqliteMime).n
  if(count>=15)bad(409,'Das Projekt kann bis zu 15 SQL-Datenbanken enthalten.')
}
function uploadSQLite(req,res,next){
  writable(req.project)
  multer({storage:multer.memoryStorage(),limits:{fileSize:2*1024*1024,files:1,fields:1}}).single('file')(req,res,next)
}
function sqliteUpload(req){
  if(!req.file||!isSQLite(req.file.buffer))bad(400,'Wähle eine gültige SQLite-Datei.')
  const filename=string(req.file.originalname,120).replace(/[\\/]/g,'_')
  if(!filename)bad(400,'Gib der Datenbank einen Dateinamen.')
  return {bytes:req.file.buffer,data:{title:/\.(?:sqlite3?|db)$/i.test(filename)?filename:filename+'.sqlite',folder:'',mime:sqliteMime,size:req.file.size}}
}
app.post('/api/projects/:pid/sql-databases',projectRoute,uploadSQLite,(req,res)=>{
  const {bytes,data}=sqliteUpload(req)
  const record=transaction(()=>{
    checkSqliteQuota(req.project.id)
    const file=insertRecord(req.project.id,'file',data,req.user.id)
    run('INSERT INTO blobs VALUES(?,?)',file.id,bytes)
    note(req.project.id,req.user.id,'Datenbank angelegt',data.title,file.id)
    return file
  })
  res.status(201).json(record)
})
app.put('/api/projects/:pid/sql-databases/:id',projectRoute,uploadSQLite,recordRoute,(req,res)=>{
  const {record,project,user}=req
  if(record.type!=='file'||record.data.mime!==sqliteMime)bad(404,'Datenbank nicht gefunden.')
  const {bytes,data}=sqliteUpload(req)
  if(Number(req.body.version)!==record.version)bad(409,'Die Datenbank wurde bereits von jemand anderem geändert. Lade deinen Arbeitsstand herunter und öffne dann die aktuelle Projektversion.')
  const next={...record,data:{...record.data,...data,folder:record.data.folder},version:record.version+1,updated:now()}
  transaction(()=>{
    if(!run('UPDATE records SET data=?,version=?,updated=? WHERE id=? AND version=?',JSON.stringify(next.data),next.version,next.updated,record.id,record.version).changes)
      bad(409,'Die Datenbank wurde zwischenzeitlich geändert.')
    run('UPDATE blobs SET data=? WHERE record_id=?',bytes,record.id)
    note(project.id,user.id,'Datenbank gespeichert',data.title,record.id)
  })
  res.json(next)
})
app.get('/api/projects/:pid/files/:id',projectRoute,recordRoute,(req,res)=>{
  if(req.record.type!=='file') bad(404,'Datei nicht gefunden.')
  const {data}=req.record
  const stored=get('SELECT data FROM blobs WHERE record_id=?',req.record.id)
  if(!stored) bad(404,'Datei nicht gefunden.')
  if(req.query.inline==='1'&&(data.mime.startsWith('image/')||data.mime==='application/pdf')){res.type(data.mime);res.set('Content-Disposition','inline')}
  else {res.attachment(data.title);res.type('application/octet-stream')}
  res.send(Buffer.from(stored.data))
})
app.get('/api/projects/:pid/journal-export',projectRoute,(req,res)=>{
  const pid=req.project.id
  const entries=all("SELECT r.*,u.name FROM records r LEFT JOIN users u ON r.author=u.id WHERE r.project_id=? AND r.type='journal' ORDER BY r.created",pid).map(unpack)
  const revisions=all("SELECT v.* FROM revisions v JOIN records r ON r.id=v.record_id WHERE r.project_id=? AND r.type='journal'",pid).map(unpack)
  const ids=new Set([...entries,...revisions].flatMap(r=>[...(r.data.links||[]),...(r.data.blocks||[]).map(block=>block.file)].filter(Boolean)))
  const attachments=all("SELECT id,data FROM records WHERE project_id=? AND type='file'",pid).map(unpack).filter(r=>ids.has(r.id))
  if(attachments.reduce((sum,r)=>sum+r.data.size,0)>150*1024*1024) bad(413,'Das Tagebuch enthält mehr als 150 MB Anhänge.')
  const locations=new Map(), files={}
  for(const r of attachments){
    const location='anhaenge/'+r.id+'/'+r.data.title.replace(/[^a-z0-9._-]/gi,'_').replace(/^\.+/,'_')
    const blob=get('SELECT data FROM blobs WHERE record_id=?',r.id)
    if(blob){files[location]=blob.data;locations.set(r.id,location)}
  }
  const sections=entries.map(r=>[
    '## '+r.data.title,
    [r.data.date,r.data.time,r.name].filter(Boolean).join(' · '),
    ...(r.data.blocks||[]).map(b=>[
      b.type==='Text'?'':'### '+b.type,
      b.type==='Formel'?'$$\n'+b.text+'\n$$':b.text,
      locations.has(b.file)?'['+(b.type==='Bild / Skizze'?'Bild':'Anhang')+']('+locations.get(b.file)+')':''
    ].filter(Boolean).join('\n\n')),
    ...(r.data.links||[]).filter(id=>locations.has(id)).map(id=>'[Verknüpfter Anhang]('+locations.get(id)+')')
  ].filter(Boolean).join('\n\n'))
  files['Forschungstagebuch.md']=strToU8(['# Forschungstagebuch',...sections].join('\n\n'))
  files['Versionen-und-Verknuepfungen.json']=strToU8(JSON.stringify({entries,revisions},null,2))
  res.attachment('JuFo-Forschungstagebuch.zip').send(Buffer.from(zipSync(files,{level:1})))
})
function toolsForExport(projectId){
  return all('SELECT id,title,filename,kind,browser,visible,web_url,length(bytes) AS size FROM project_apps WHERE project_id=? ORDER BY title,id',projectId)
}
function appendProjectTools(files,projectTools){
  if(projectTools.length){
    files['tools/tools.json']=strToU8(JSON.stringify(projectTools,null,2))
    for(const tool of projectTools){
      const directory='tools/'+tool.id+'/'
      if(tool.web_url)files[directory+'webadresse.txt']=strToU8(tool.web_url+'\n')
      else {
        const {bytes}=get('SELECT bytes FROM project_apps WHERE id=?',tool.id)
        files[directory+tool.filename.replace(/[\\/\u0000-\u001f]/g,'_').replace(/^\.+/,'_')]=bytes
      }
    }
  }
}
app.get(projectApps+'/export',teacher,projectRoute,(req,res)=>{
  const projectTools=toolsForExport(req.project.id)
  if(projectTools.reduce((sum,tool)=>sum+tool.size,0)>150*1024*1024)
    bad(413,'Tool-Dateien über 150 MB bitte einzeln herunterladen.')
  const files={}
  appendProjectTools(files,projectTools)
  if(!projectTools.length)files['tools/tools.json']=strToU8('[]')
  res.type('application/zip').attachment('JuFo-Projekt-Tools.zip').send(Buffer.from(zipSync(files,{level:1})))
})

app.get('/api/projects/:pid/export',teacher,projectRoute,(req,res)=>{
  const {project}=req
  const records=all('SELECT * FROM records WHERE project_id=?',project.id).map(unpack)
  const projectTools=toolsForExport(project.id)
  const bytes=records.filter(r=>r.type==='file').reduce((sum,r)=>sum+r.data.size,0)+projectTools.reduce((sum,tool)=>sum+tool.size,0)
  if(bytes>150*1024*1024) bad(413,'Für einen ZIP-Export sind maximal 150 MB an Anhängen möglich. Größere Dateien kannst du einzeln herunterladen.')
  const revisions=all('SELECT v.* FROM revisions v JOIN records r ON r.id=v.record_id WHERE r.project_id=?',project.id).map(unpack)
  const members=all('SELECT u.id,u.name,u.role FROM members m JOIN users u ON u.id=m.user_id WHERE m.project_id=?',project.id)
  const activity=all('SELECT * FROM activity WHERE project_id=? ORDER BY seq',project.id)
  const files={'projekt.json':strToU8(JSON.stringify({project,records,revisions,members,activity},null,2))}
  for(const record of records.filter(record=>record.type==='code'))files['code/'+record.data.title]=strToU8(record.data.content)
  for(const r of records.filter(r=>r.type==='file')){
    const blob=get('SELECT data FROM blobs WHERE record_id=?',r.id)
    if(blob) files['dateien/'+r.id+'/'+r.data.title.replace(/[\\/\u0000-\u001f]/g,'_').replace(/^\.+/,'_')]=blob.data
  }
  appendProjectTools(files,projectTools)
  res.attachment('JuFo-Projektexport.zip').send(Buffer.from(zipSync(files,{level:1})))
})

app.get('/api/updates',(req,res)=>{
  const user=req.user.id
  res.set({'Content-Type':'text/event-stream','X-Accel-Buffering':'no','Connection':'keep-alive'})
  res.flushHeaders()
  let last
  const tick=()=>{
    if(!session(req)){res.end();return}
    const values=all(`SELECT m.project_id,MAX(a.seq) AS seq FROM members m LEFT JOIN activity a ON a.project_id=m.project_id WHERE m.user_id=? GROUP BY m.project_id ORDER BY m.project_id`,user)
    const snapshot=JSON.stringify(values)
    if(snapshot!==last) {res.write('event: update\ndata: '+snapshot+'\n\n');last=snapshot}
    else res.write(': ping\n\n')
  }
  tick()
  const timer=setInterval(tick,2200)
  res.on('close',()=>clearInterval(timer))
})

app.get('/api/admin',admin,(req,res)=>{
  res.json({users:all('SELECT id,username,name,role,enabled FROM users ORDER BY username'),uploadMB:uploadMB(),bytes:storageSize(),backups:backupList(),uptime:Math.floor(process.uptime())})
})
app.post('/api/admin/users',admin,async(req,res)=>{
  const role=req.body.role==='teacher'?'teacher':req.body.role==='admin'?'admin':'student'
  res.status(201).json(profile(await makeUser({...req.body,role,secret:req.body.password})))
})
app.put('/api/admin/users/:id',admin,async(req,res)=>{
  const u=get('SELECT * FROM users WHERE id=?',req.params.id)
  if(!u) bad(404,'Konto nicht gefunden.')
  const role=['admin','teacher','student'].includes(req.body.role)?req.body.role:u.role
  if(u.id===req.user.id&&(!req.body.enabled||role!=='admin')) bad(400,'Das eigene Administrationskonto muss aktiv bleiben.')
  const encoded=req.body.password?await password(req.body.password):u.password
  transaction(()=>{
    if((!req.body.enabled||role==='student')&&u.role!=='student'&&get(`SELECT 1 FROM members mine WHERE user_id=? AND NOT EXISTS(
      SELECT 1 FROM members m JOIN users u ON m.user_id=u.id WHERE m.project_id=mine.project_id AND u.id<>? AND u.role IN ('teacher','admin') AND u.enabled=1)`,u.id,u.id)) bad(409,'Übertrage zuerst die Projektbetreuung.')
    run('UPDATE users SET role=?,enabled=?,password=? WHERE id=?',role,req.body.enabled?1:0,encoded,u.id)
    if(!req.body.enabled||req.body.password||role!==u.role){
      run('DELETE FROM sessions WHERE user_id=?',u.id)
      run('DELETE FROM password_resets WHERE user_id=?',u.id)
    }
  })
  res.json({})
})
app.delete('/api/admin/users/:id',admin,(req,res)=>{
  if(req.params.id===req.user.id) bad(400,'Das eigene Konto muss bestehen bleiben.')
  transaction(()=>deleteUser(req.params.id));res.json({})
})
app.put('/api/admin/settings',admin,(req,res)=>{
  const mb=Math.min(80,Math.max(1,Math.round(Number(req.body.uploadMB)||20)))
  run("INSERT INTO settings VALUES('uploadMB',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",String(mb))
  res.json({uploadMB:mb})
})
app.post('/api/admin/backup',admin,async(req,res)=>res.json({name:await saveBackup()}))
app.get('/api/admin/backup/:name',admin,(req,res)=>{
  if(!backupList().includes(req.params.name)) bad(404,'Sicherung nicht gefunden.')
  res.download(resolve(backupPath(req.params.name)))
})
app.use('/api',(req,res)=>res.status(404).json({error:'Schnittstelle nicht gefunden.'}))
const client=resolve('dist')
if(existsSync(client)){
  app.use(express.static(client,{setHeaders(res,path){
    if(path===join(client,'jufo-tool-vorlage.html')){
      res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; sandbox allow-scripts")
    }
    if(path===join(client,'simulation-runner.html')){
      res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; worker-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'; sandbox allow-scripts")
    }
    if(/[/\\]sql-worker-[\w-]+\.js$/.test(path)){
      res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'")
    }
  }}))
  app.get(/.*/,(req,res)=>res.sendFile(join(client,'index.html')))
}
app.use((err,req,res,next)=>{
  if(res.headersSent) return next(err)
  const status=err.code==='LIMIT_FILE_SIZE'?413:err.status || (err instanceof TypeError?400:500)
  if(status>=500) console.error(err)
  res.status(status).json({error:status===413?'Die Datei oder Anfrage überschreitet das Größenlimit.':status>=500?'Interner Fehler. Versuche es erneut.':err instanceof TypeError?'Die Anfrage enthält ungültige Daten.':err.message})
})
app.listen(Number(process.env.PORT)||8080,process.env.HOST||'0.0.0.0',()=>console.log('JuFo Workspace ist bereit.'))
