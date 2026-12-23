import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout } from 'node:timers/promises'
import { unzipSync, strFromU8 } from 'fflate'

async function port(){
  const server=createServer()
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const p=server.address().port
  await new Promise(resolve=>server.close(resolve))
  return p
}
test('Authentifizierung, Autorisierung, Zusammenarbeit und dauerhafte Daten', {timeout:25000}, async()=>{
  const folder=await mkdtemp(join(tmpdir(),'jufo-test-'))
  const basePort=await port()
  const secret=randomBytes(18).toString('hex')
  let proc
  async function start(){
    proc=spawn(process.execPath,['server/index.mjs'],{env:{...process.env,DATA_DIR:folder,PORT:String(basePort),HOST:'127.0.0.1',ADMIN_USERNAME:'admin',ADMIN_PASSWORD:secret,SECURE_COOKIES:'0',BACKUP_INTERVAL_HOURS:'0'},stdio:['ignore','pipe','pipe']})
    let logs=''
    proc.stderr.on('data',text=>logs+=text)
    await new Promise((resolve,reject)=>{
      proc.stdout.on('data',chunk=>{if(chunk.toString().includes('bereit'))resolve()})
      proc.once('exit',code=>reject(new Error('Server exit '+code+' '+logs)))
    })
  }
  async function stop(){if(proc?.exitCode===null){const done=once(proc,'exit');proc.kill();await done}}
  function client(){
    let cookie=''
    return async(path,{method='GET',body,status=200,raw=false,headers={},signal}={})=>{
      const multipart=body instanceof FormData
      const response=await fetch('http://127.0.0.1:'+basePort+'/api'+path,{method,body:body===undefined||multipart?body:JSON.stringify(body),signal,headers:{'X-JuFo-Request':'1',Cookie:cookie,...(!multipart&&body!==undefined?{'Content-Type':'application/json'}:{}),...headers}})
      const set=response.headers.get('set-cookie')
      if(set)cookie=set.split(';')[0]
      if(raw&&response.status===status)return response
      const data=await response.json()
      assert.equal(response.status,status,JSON.stringify(data))
      return data
    }
  }
  try{
    await start()
    const admin=client(), teacher=client(), student=client(), outsider=client(), publicClient=client()
    await publicClient('/projects',{status:401})
    assert.deepEqual(await publicClient('/config'),{demo:false,passwordRecovery:false})
    await admin('/login',{method:'POST',body:{username:'admin',password:secret}})
    assert.deepEqual((await admin('/projects')).projects,[])
    assert.deepEqual((await admin('/admin')).users.map(user=>user.username),['admin'])
    await admin('/admin/users',{method:'POST',status:201,body:{username:'teacher',name:'Lehrkraft',password:secret,role:'teacher'}})
    const t=await teacher('/login',{method:'POST',body:{username:'teacher',password:secret}})
    await teacher('/admin',{status:403})
    const {id}=await teacher('/projects',{method:'POST',status:201,body:{title:'Testprojekt',year:2027}})
    const p='/projects/'+id
    const {code}=await teacher(p+'/invites',{method:'POST',body:{role:'student'}})
    const s=await student('/register',{method:'POST',body:{code,username:'test-student',name:'Schülerin',password:secret,role:'admin'}})
    assert.equal(s.role,'student')
    assert.equal((await student('/projects')).projects[0].id,id)
    await student('/projects',{method:'POST',status:403,body:{title:'Unbefugt'}})
    await student(p+'/invites',{method:'POST',status:403,body:{role:'teacher'}})
    await admin('/admin/users',{method:'POST',status:201,body:{username:'other',name:'Andere Lehrkraft',password:secret,role:'teacher'}})
    await outsider('/login',{method:'POST',body:{username:'other',password:secret}})
    await outsider(p,{status:404})
    await admin(p,{status:404})
    await publicClient('/push/key',{status:401})
    const {publicKey}=await student('/push/key')
    assert.match(publicKey,/^[A-Za-z0-9_-]{87}$/)
    const pushEndpoint='https://fcm.googleapis.com/fcm/send/test-only'
    const subscription={endpoint:pushEndpoint,keys:{p256dh:publicKey,auth:randomBytes(16).toString('base64url')}}
    await student('/push/subscription',{method:'PUT',status:400,body:{...subscription,endpoint:'https://127.0.0.1/push'}})
    await student('/push/subscription',{method:'PUT',body:subscription})
    assert.equal((await student('/push/status',{method:'POST',body:{endpoint:pushEndpoint}})).active,true)
    assert.equal((await outsider('/push/status',{method:'POST',body:{endpoint:pushEndpoint}})).active,false)
    await outsider('/push/test',{method:'POST',status:404,body:{endpoint:pushEndpoint}})
    await student('/push/subscription',{method:'DELETE',body:{endpoint:pushEndpoint}})
    assert.equal((await student('/push/status',{method:'POST',body:{endpoint:pushEndpoint}})).active,false)
    await teacher(p+'/records',{method:'POST',headers:{'X-JuFo-Request':'0'},status:403,body:{type:'task',data:{title:'Unerlaubte Mutation'}}})
    const initial=await teacher(p)
    assert.equal(initial.records.filter(r=>r.type==='phase').length,8)
    assert.equal(initial.records.filter(r=>r.type==='report').length,10)
    await student(p+'/presentation',{method:'PUT',status:403,body:{version:initial.project.version,presentation:{profile:'starter'}}})
    await teacher(p+'/presentation',{method:'PUT',body:{version:initial.project.version,presentation:{profile:'starter',modules:['tasks','bad','tasks'],layout:'list'}}})
    const presentation=(await student(p)).project.data.presentation
    assert.deepEqual(presentation.modules,['overview','tasks'])
    assert.equal(presentation.taskDetail,'guided')
    assert.equal(presentation.layout,'list')
    const phase=initial.records.find(r=>r.type==='phase')
    const record=(type,data)=>student(p+'/records',{method:'POST',status:201,body:{type,data}})
    {
      const {id:sourceId}=await teacher('/projects',{method:'POST',status:201,body:{title:'Importquelle'}})
      const source='/projects/'+sourceId
      const sourceInvite=await teacher(source+'/invites',{method:'POST',body:{role:'student'}})
      await student('/join',{method:'POST',body:{code:sourceInvite.code}})
      const transfer=source+'/planning-transfer'
      const send=(path,body,status=200)=>teacher(path,{method:'POST',body,status})
      const plan={
        format:'jufo-plan',version:1,planId:'wasserfilter',columns:[{id:'peer-review',label:'Prüfen'}],
        records:[
          {id:'messung',type:'task',data:{title:'Filter testen',start:'2027-01-11',end:'2027-01-12',status:'peer-review',phase:'testphase',milestone:'fertig',dependencies:['aufbau'],assignees:['test-student','fehlendes-konto'],checklist:[{text:'Dreimal messen',done:true}]}},
          {id:'aufbau',type:'task',data:{title:'Messaufbau vorbereiten'}},
          {id:'testphase',type:'phase',data:{title:'Versuche'}},
          {id:'fertig',type:'milestone',data:{title:'Messreihe abgeschlossen',date:'2027-01-12',phase:'testphase',done:true}},
          {id:'termin',type:'event',data:{title:'Besprechung',date:'2027-01-13',time:'15:30',rrule:'FREQ=WEEKLY;COUNT=3',reminder:'15',links:['messung']}}
        ]
      }
      await student(transfer,{status:403})
      await student(transfer+'/preview',{method:'POST',body:plan,status:403})
      await outsider(transfer,{status:404})
      const invalid=structuredClone(plan)
      invalid.records[1].data.dependencies=['messung']
      assert.match((await send(transfer+'/preview',invalid,400)).error,/Kreis/)
      invalid.records[1].data.dependencies=['nicht-im-plan']
      assert.match((await send(transfer+'/preview',invalid,400)).error,/fehlt/)
      const preview=await send(transfer+'/preview',plan)
      assert.deepEqual(preview.counts,{add:5,update:0,same:0})
      assert.deepEqual(preview.missingAssignees,['fehlendes-konto'])
      assert.deepEqual(preview.addedColumns,plan.columns)
      assert.equal((await teacher(source)).records.some(item=>item.data.title==='Filter testen'),false)
      await send(transfer,{plan,token:'invalid'},409)
      assert.deepEqual(await send(transfer,{plan,token:preview.token}),preview.counts)
      assert.deepEqual((await send(transfer+'/preview',plan)).counts,{add:0,update:0,same:5})
      const exported=await teacher(transfer)
      const exportedEntry=title=>exported.records.find(row=>row.data.title===title)
      const task=exportedEntry('Filter testen')
      const event=exportedEntry('Besprechung')
      assert.deepEqual(task.data.assignees,['test-student'])
      assert.deepEqual(task.data.dependencies,[exportedEntry('Messaufbau vorbereiten').id])
      assert.equal(task.data.milestone,exportedEntry('Messreihe abgeschlossen').id)
      assert.equal(exportedEntry('Messreihe abgeschlossen').data.done,true)
      assert.equal(task.data.status,'peer-review')
      assert.deepEqual(event.data.links,[task.id])
      assert.equal(event.data.rrule,'FREQ=WEEKLY;COUNT=3')
      assert.equal(event.data.reminder,'15')
      const {id:targetId}=await teacher('/projects',{method:'POST',status:201,body:{title:'Importziel'}})
      const target='/projects/'+targetId+'/planning-transfer'
      const cross=await send(target+'/preview',exported)
      assert.equal(cross.counts.add,exported.records.length)
      await send(target,{plan:exported,token:cross.token})
      const crossExport=await teacher(target)
      const crossTask=crossExport.records.find(row=>row.data.title==='Filter testen')
      assert.notEqual(crossTask.id,task.id)
      assert.deepEqual(crossTask.data.assignees,[])
      assert.equal(crossTask.data.phase,crossExport.records.find(row=>row.data.title==='Versuche').id)
      assert.deepEqual(crossExport.records.find(row=>row.data.title==='Besprechung').data.links,[crossTask.id])
      assert.equal((await send(target+'/preview',crossExport)).counts.same,crossExport.records.length)
      const changed=structuredClone(plan)
      changed.records[0].data.title='Filter erneut testen'
      const changedPreview=await send(transfer+'/preview',changed)
      assert.deepEqual(changedPreview.counts,{add:0,update:1,same:4})
      await send(transfer,{plan:changed,token:changedPreview.token})
      await send(transfer,{plan:changed,token:changedPreview.token},409)
      assert.equal((await teacher(transfer)).records.find(row=>row.data.title==='Filter erneut testen').id,task.id)
    }
    {
      const path=p+'/apps'
      const form=new FormData()
      const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mNgAAAAAgABSK+kcQAAAABJRU5ErkJggg=='
      const html='<h1>Schüler-App</h1><script>document.title="Test"</script><img src="data:image/png;base64,'+png+'">'
      form.set('file',new Blob([html],{type:'text/html'}),'versuch.html')
      await student(path,{method:'POST',body:form,status:403})
      const {id:appId}=await teacher(path,{method:'POST',body:form,status:201})
      const link=path+'/'+appId
      assert.deepEqual(await student(path),[])
      await student(link+'/download',{status:404})
      await student(link+'/preview',{status:404})
      await student(link+'/thumbnail',{status:404})
      await student(link,{method:'PATCH',body:{visible:true,browser:true},status:403})
      await outsider(link+'/download',{status:404})
      await teacher(link,{method:'PATCH',body:{visible:true,browser:true}})
      assert.equal((await student(path))[0].id,appId)
      assert.equal((await student(path))[0].has_thumbnail,1)
      const thumbnail=await student(link+'/thumbnail',{raw:true})
      assert.match(thumbnail.headers.get('content-type'),/^image\/png/)
      assert.deepEqual(Buffer.from(await thumbnail.arrayBuffer()),Buffer.from(png,'base64'))
      const preview=await student(link+'/preview',{raw:true})
      assert.match(preview.headers.get('content-security-policy'),/^sandbox allow-scripts;/)
      assert.equal(await preview.text(),html)
      const download=await student(link+'/download',{raw:true})
      assert.match(download.headers.get('content-disposition'),/^attachment/)
      assert.equal(await download.text(),html)
      await teacher(link,{method:'PATCH',body:{visible:true,browser:false}})
      await student(link+'/preview',{status:404})
      await student(link+'/download',{raw:true})
      await teacher(link,{method:'PATCH',body:{visible:false,browser:false}})
      await student(link+'/download',{status:404})
      const {id:secondId}=await teacher('/projects',{method:'POST',status:201,body:{title:'Zweites App-Projekt'}})
      const second='/projects/'+secondId
      const {code:secondCode}=await teacher(second+'/invites',{method:'POST',body:{role:'student'}})
      await student('/join',{method:'POST',body:{code:secondCode}})
      const {id:privateId}=await outsider('/projects',{method:'POST',status:201,body:{title:'Fremdes App-Projekt'}})
      const grant=(projectId,enabled,status=200)=>teacher(link,{method:'PATCH',status,body:{visible:false,browser:true,share:{projectId,enabled}}})
      const secondLink=second+'/apps/'+appId
      await grant(privateId,true,404)
      await student(secondLink+'/download',{status:404})
      await grant(secondId,true)
      assert.equal((await student(second+'/apps'))[0].id,appId)
      assert.deepEqual(await student(path),[])
      assert.equal(await (await student(secondLink+'/preview',{raw:true})).text(),html)
      await teacher(secondLink,{method:'PATCH',body:{visible:true,browser:true},status:404})
      const replacement=new FormData()
      replacement.set('title','Überarbeiteter Versuch')
      replacement.set('file',new Blob(['<h1>Version 2</h1>']),'version2.html')
      await student(link,{method:'PUT',body:replacement,status:403})
      await teacher(secondLink,{method:'PUT',body:replacement,status:404})
      await teacher(link,{method:'PUT',body:replacement})
      assert.equal((await student(second+'/apps'))[0].title,'Überarbeiteter Versuch')
      assert.equal((await student(second+'/apps'))[0].has_thumbnail,1)
      assert.equal(await (await student(secondLink+'/preview',{raw:true})).text(),'<h1>Version 2</h1>')
      await grant(secondId,false)
      await student(secondLink+'/download',{status:404})
      const web=new FormData()
      web.set('webUrl','javascript:alert(1)')
      await teacher(path,{method:'POST',body:web,status:400})
      web.set('webUrl','https://user:pw@example.org/')
      await teacher(path,{method:'POST',body:web,status:400})
      web.set('webUrl','https://example.org/versuch')
      await student(path,{method:'POST',body:web,status:403})
      const {id:webId}=await teacher(path,{method:'POST',body:web,status:201})
      const webPath=path+'/'+webId
      assert.equal((await student(path)).some(app=>app.id===webId),false)
      await teacher(webPath,{method:'PATCH',body:{visible:true,browser:true}})
      const webApp=(await student(path)).find(app=>app.id===webId)
      assert.equal(webApp.kind,'link')
      assert.equal(webApp.web_url,'https://example.org/versuch')
      assert.equal(webApp.browser,0)
      await student(webPath+'/download',{status:404})
      await student(webPath+'/preview',{status:404})
      web.set('webUrl','https://example.org/version2')
      await teacher(webPath,{method:'PUT',body:web})
      assert.equal((await student(path)).find(app=>app.id===webId).web_url,'https://example.org/version2')
      await student(path+'/export',{status:403})
      const bundle=await teacher(path+'/export',{raw:true})
      const toolZip=unzipSync(new Uint8Array(await bundle.arrayBuffer()))
      assert.equal(strFromU8(toolZip['tools/'+webId+'/webadresse.txt']),'https://example.org/version2\n')
      assert.equal(strFromU8(toolZip['tools/'+appId+'/version2.html']),'<h1>Version 2</h1>')
      await teacher(webPath,{method:'PATCH',body:{visible:false,browser:false}})
      const zip=new FormData()
      zip.set('file',new Blob([Buffer.from('504b0506000000000000000000000000000000000000','hex')]),'projekt.zip')
      const archive=await teacher(path,{method:'POST',body:zip,status:201})
      await teacher(path+'/'+archive.id,{method:'PATCH',body:{visible:true,browser:true}})
      assert.equal((await student(path))[0].kind,'zip')
      await student(path+'/'+archive.id+'/preview',{status:404})
    }
    {
      const raw=new FormData()
      const bytes=Buffer.from([0,10,128,255])
      raw.set('measurement','1')
      raw.set('file',new Blob([bytes]),'sensorformat.unbekannt')
      const uploaded=await student(p+'/files',{method:'POST',body:raw,status:201})
      assert.equal(uploaded.data.measurement,true)
      const download=await student(p+'/files/'+uploaded.id,{raw:true})
      assert.deepEqual(Buffer.from(await download.arrayBuffer()),bytes)
    }
    const sqlitePath=join(folder,'test.db')
    const localDb=new DatabaseSync(sqlitePath)
    localDb.exec('CREATE TABLE messungen(wert REAL); INSERT INTO messungen VALUES (22.5)')
    localDb.close()
    const sqlite=await readFile(sqlitePath)
    function dbUpload(bytes,version){
      const form=new FormData()
      form.append('file',new Blob([bytes]),'Experiment.sqlite')
      if(version)form.append('version',String(version))
      return form
    }
    await outsider(p+'/sql-databases',{method:'POST',status:404,body:dbUpload(sqlite)})
    await student(p+'/sql-databases',{method:'POST',status:400,body:dbUpload('Daten ohne SQLite-Format')})
    const savedDatabase=await student(p+'/sql-databases',{method:'POST',status:201,body:dbUpload(sqlite)})
    const dbPath=p+'/sql-databases/'+savedDatabase.id
    const savedAgain=await teacher(dbPath,{method:'PUT',body:dbUpload(sqlite,savedDatabase.version)})
    assert.equal(savedAgain.version,savedDatabase.version+1)
    await student(dbPath,{method:'PUT',status:409,body:dbUpload(sqlite,savedDatabase.version)})
    const databaseResponse=await student(p+'/files/'+savedDatabase.id,{raw:true})
    assert.deepEqual(Buffer.from(await databaseResponse.arrayBuffer()),sqlite)
    await outsider(p+'/files/'+savedDatabase.id,{status:404})
    await student(p+'/records/'+savedDatabase.id,{method:'DELETE',body:{version:savedAgain.version}})
    const probe=await record('dataset',{title:'Dashboard-Messreihe',columns:[{name:'Zeit'}]})
    const graph=[{id:'quelle',kind:'dataset',dataset:probe.id},{id:'mittel',kind:'average',input:'quelle'},{id:'wert',kind:'value',input:'mittel'}]
    await student(p+'/records',{method:'POST',status:400,body:{type:'sensorDashboard',data:{title:'Zirkular',nodes:[{id:'a',kind:'average',input:'b'},{id:'b',kind:'scale',input:'a'}]}}})
    await student(p+'/records',{method:'POST',status:400,body:{type:'sensorDashboard',data:{title:'Fremde Reihe',nodes:[{id:'a',kind:'dataset',dataset:'fremd'}]}}})
    const dashboard=await record('sensorDashboard',{title:'Verlauf',nodes:graph})
    assert.deepEqual(dashboard.data.links,[probe.id])
    await student(p+'/records/'+probe.id,{method:'DELETE',body:{version:probe.version}})
    const withoutSource=(await student(p)).records.find(candidate=>candidate.id===dashboard.id)
    assert.equal(withoutSource.data.nodes[0].dataset,'')
    assert.deepEqual(withoutSource.data.links,[])
    await student(p+'/records/'+dashboard.id,{method:'DELETE',body:{version:withoutSource.version}})
    const milestone=await record('milestone',{title:'Probemessung',date:'2027-01-08',phase:phase.id})
    const task=await record('task',{title:'Auswertung',assignees:[s.id,t.id],status:'open',start:'2027-01-03',end:'2027-01-08',phase:phase.id,milestone:milestone.id})
    const ctl=new AbortController()
    const stream=await teacher('/updates',{raw:true,signal:ctl.signal})
    const reader=stream.body.getReader()
    assert.match(Buffer.from((await reader.read()).value).toString(),new RegExp(id))
    const action=teacher(p+'/records/'+task.id,{method:'PUT',body:{version:task.version,data:{...task.data,status:'working',end:'2027-01-09'}}})
    await action
    let event
    do {event=Buffer.from((await reader.read()).value).toString()} while(!event.includes('event: update'))
    ctl.abort()
    assert.match(event,new RegExp(id))
    await student(p+'/records/'+task.id,{method:'PUT',status:409,body:{version:task.version,data:{...task.data,status:'done'}}})
    const visible=(await student(p)).records.find(r=>r.id===task.id)
    assert.equal(visible.data.status,'working')
    assert.equal(visible.data.end,'2027-01-09')
    await record('event',{title:'Teamtreffen',date:'2027-01-07',time:'17:00',rrule:'FREQ=WEEKLY'})
    const source=await record('source',{title:'Projektquelle',type:'Fachartikel',url:'https://example.org/paper'})
    const importPath=p+'/sources/import'
    const linkList='Übersicht | https://example.org/\nhttps://example.org/spektrum\nhttps://example.org/paper\nhttps://example.org'
    await student(importPath,{method:'POST',status:403,body:{text:linkList}})
    await outsider(importPath,{method:'POST',status:404,body:{text:linkList}})
    await teacher(importPath,{method:'POST',status:400,body:{text:'https://example.org/ungueltiger-import\nkeine Adresse'}})
    assert.ok(!(await teacher(p)).records.some(r=>r.data.url==='https://example.org/ungueltiger-import'))
    const materials=await teacher(importPath,{method:'POST',status:201,body:{text:linkList,tags:'Grundlagen'}})
    assert.equal(materials.ids.length,2)
    assert.equal(materials.duplicates,2)
    const projectSources=(await student(p)).records.filter(r=>materials.ids.includes(r.id))
    assert.deepEqual(projectSources.map(r=>r.data.title).sort(),['example.org/spektrum','Übersicht'])
    assert.ok(projectSources.every(r=>r.data.tags==='Grundlagen'))
    assert.deepEqual(await teacher(importPath,{method:'POST',body:{text:linkList}}),{ids:[],duplicates:4})
    const experiment=await record('experiment',{title:'Testreihe',links:[source.id]})
    const equipment=await record('sensor',{title:'Helligkeitssensor',stage:'Prototyp',pins:[{from:'SDA',to:'GPIO 21'}],links:[experiment.id]})
    const sensorTemplates=p+'/sensors/from-template'
    const sensorInput={board:'esp32',sensor:'bh1750',data:{title:'Luxmeter',links:[experiment.id],pins:[{from:'SDA',to:'GPIO 21'}]}}
    await outsider(sensorTemplates,{method:'POST',status:404,body:sensorInput})
    await student(sensorTemplates,{method:'POST',status:400,body:{...sensorInput,sensor:'ungueltig'}})
    await student(sensorTemplates,{method:'POST',status:400,body:{...sensorInput,data:{title:'Fehler',links:['fremd']}}})
    assert.ok(!(await teacher(p)).records.some(r=>r.type==='code'))
    const luxmeter=await student(sensorTemplates,{method:'POST',status:201,body:sensorInput})
    const sketchId=luxmeter.data.links[0]
    const sketch=(await teacher(p)).records.find(r=>r.id===sketchId)
    assert.deepEqual(luxmeter.data.links,[sketchId,experiment.id])
    assert.match(sketch.data.title,/^sensoren\/(esp32-bh1750-[a-f0-9]+)\/\1\.ino$/)
    assert.match(sketch.data.content,/Wire\.begin\(21, 22\);/)
    assert.match(sketch.data.content,/readLightLevel/)
    const duplicate=await teacher(sensorTemplates,{method:'POST',status:201,body:sensorInput})
    assert.notEqual(duplicate.data.links[0],sketchId)
    await student(p+'/simulation/compile',{method:'POST',status:404,body:{file:task.id}})
    await outsider(p+'/simulation/compile',{method:'POST',status:404,body:{file:sketch.id}})
    const definition={name:'Eigenes Luxmeter',protocol:'i2c',address:64,register:12,value:240}
    const simulation={board:'uno',parts:[{...definition,id:'sensor1',type:'sensor'}],wires:[['board:A4','sensor1:SDA']]}
    const updateCircuit=(status,model,version=equipment.version)=>student(p+'/records/'+equipment.id,{
      method:'PUT',status,body:{version,data:{...equipment.data,simulation:model}}})
    await updateCircuit(400,{...simulation,wires:[['board:A4','sensor1:MOSI']]})
    await updateCircuit(403,simulation)
    const addPreset={type:'sensorPreset',data:{title:definition.name,part:definition}}
    await student(p+'/records',{method:'POST',status:403,body:addPreset})
    const preset=await teacher(p+'/records',{method:'POST',status:201,body:addPreset})
    await student(p+'/records/'+preset.id,{method:'PUT',status:403,body:{version:preset.version,data:addPreset.data}})
    await student(p+'/records/'+preset.id,{method:'DELETE',status:403,body:{version:preset.version}})
    const shared=await admin('/admin/sensor-catalog',{method:'POST',status:201,body:{...definition,name:'Gemeinsame Sonde'}})
    await teacher('/admin/sensor-catalog',{status:403})
    const catalog=await student(p+'/sensor-catalog')
    assert.equal(catalog.project[0].id,preset.id)
    assert.equal(catalog.shared[0].id,shared.id)
    const changedShared={...shared.part,name:'Gemeinsamer Sensor'}
    await admin('/admin/sensor-catalog/'+shared.id,{method:'PUT',body:{part:changedShared,previous:shared.part}})
    await admin('/admin/sensor-catalog/'+shared.id,{method:'DELETE',status:409,body:{previous:shared.part}})
    await admin('/admin/sensor-catalog/'+shared.id,{method:'DELETE',body:{previous:changedShared}})
    await outsider(p+'/sensor-catalog',{status:404})
    await updateCircuit(200,simulation)
    const saved=(await teacher(p)).records.find(item=>item.id===equipment.id).data.simulation
    assert.deepEqual(saved.wires,simulation.wires)
    assert.equal(saved.parts[0].register,12)
    const sketchEndpoint=p+'/simulation/sketch'
    const beforeSketch=(await student(p)).records.length
    await student(sketchEndpoint,{method:'POST',status:409,body:{circuit:equipment.id,version:equipment.version,simulation}})
    assert.equal((await student(p)).records.length,beforeSketch)
    const circuitSketch=await student(sketchEndpoint,{method:'POST',status:201,body:{circuit:equipment.id,version:equipment.version+1,simulation}})
    assert.match(circuitSketch.data.title,/\.ino$/)
    assert.equal((await student(p)).records.find(item=>item.id===equipment.id).data.program,circuitSketch.id)
    await teacher(p+'/records/'+preset.id,{method:'DELETE',body:{version:preset.version}})
    const savedEquipment=(await teacher(p)).records.find(item=>item.id===equipment.id)
    await student(p+'/records/'+equipment.id,{method:'PUT',body:{version:savedEquipment.version,
      data:{...savedEquipment.data,simulation:{...saved,parts:[{...saved.parts[0],value:321}]}}}})
    if(process.env.JUFO_UNO_COMPILER_URL){
      const uno=await record('code',{title:'sim/Start.ino',content:'void setup(){ Serial.begin(115200); Serial.println(42); } void loop(){}'})
      const result=await student(p+'/simulation/compile',{method:'POST',body:{file:uno.id}})
      assert.match(result.hex,/^:[0-9A-F]+/)
    }
    const columns=[
      {name:'Licht',kind:'choice',choices:['an','aus'],required:true},
      {name:'Helligkeit',kind:'number',unit:'lx',uncertainty:'0,1',resolution:'0,01'},
      {name:'Standort',kind:'text',repeat:true}
    ]
    await student(p+'/records',{method:'POST',status:400,body:{type:'dataset',data:{title:'Ungültig',columns,rows:[['an','Blau','Schulhof']]}}})
    const protocol=[
      {type:'table',title:'Messwerte',lines:8},
      {type:'diagram',title:'Helligkeit',x:'index',y:'1'},
      {type:'text',title:'Beobachtung',lines:4,hint:'Wetter',text:'Bewölkt'}
    ]
    const typed=await record('dataset',{title:'Vergleichsmessung',columns,rows:[['an','1,5','Schulhof']],links:[experiment.id],protocol})
    assert.deepEqual(typed.data.protocol,protocol)
    assert.equal(typed.data.columns[1].uncertainty,'0,1')
    assert.equal(typed.data.columns[2].repeat,true)
    assert.equal(equipment.data.pins[0].to,'GPIO 21')
    await student(p+'/checkpoints',{method:'POST',status:403,body:{message:'Kein Zugriff'}})
    const database=new DatabaseSync(join(folder,'workspace.sqlite'))
    try{
      database.prepare('INSERT INTO project_checkpoints(project_id,message,created,snapshot) VALUES(?,?,?,?)')
        .run(id,'Alter Versionsstand','2026-11-01T14:00:00.000Z',JSON.stringify({title:'Forschungsprojekt',records:[{id:typed.id,type:'dataset',data:typed.data}]}))
    }finally{database.close()}
    const endpoint='http://127.0.0.1:'+basePort+'/git/'+id
    assert.equal((await fetch(endpoint+'/info/refs?service=git-upload-pack')).status,401)
    await outsider(p+'/git-key',{method:'POST',status:404,body:{}})
    const key=await student(p+'/git-key',{method:'POST',body:{}})
    const authorization='Authorization: Basic '+Buffer.from('jufo:'+key.token).toString('base64')
    const git=(...args)=>promisify(execFile)('git',['-c','http.extraHeader='+authorization,...args],{env:{...process.env,GIT_TERMINAL_PROMPT:'0'}})
    const repo=join(folder,'git-repository')
    await git('clone','--quiet',endpoint,repo)
    assert.equal(JSON.parse((await git('-C',repo,'show','HEAD:dataset/'+typed.id+'.json')).stdout).rows[0][1],'1,5')
    const legacyHead=(await git('-C',repo,'rev-parse','HEAD')).stdout.trim()
    const codeText='def messen():\n    return 42\n'
    const script=await record('code',{title:'src/messen.py',content:codeText})
    await student(p+'/records',{method:'POST',status:400,body:{type:'code',data:{title:'src/../probe.py',content:''}}})
    await student(p+'/records',{method:'POST',status:409,body:{type:'code',data:{title:'SRC/MESSEN.py',content:''}}})
    await student(p+'/records',{method:'POST',status:409,body:{type:'code',data:{title:'src',content:''}}})
    const reportChapter=await record('report',{title:'Auswertung',position:100,blocks:[{type:'Text',text:'Ergebnis der Vergleichsmessung.'}]})
    const archiveUpload=new FormData()
    const binary=Buffer.from([0,7,255,10,29])
    archiveUpload.append('file',new Blob([binary]), 'raw.bin')
    const recordedFile=await student(p+'/files',{method:'POST',status:201,body:archiveUpload})
    const uploadedPath='dateien/'+recordedFile.id+'/raw.bin'
    const firstCheckpoint=await teacher(p+'/checkpoints',{method:'POST',status:201,body:{message:'Erste Stichprobe'}})
    await teacher(p+'/records/'+recordedFile.id,{method:'DELETE',body:{version:1}})
    await student(p+'/records/'+script.id,{method:'PUT',body:{version:1,data:{...script.data,content:'print(43)\n'}}})
    assert.equal((await teacher(p+'/records/'+script.id+'/versions/1')).content,codeText)
    await student(p+'/records/'+typed.id,{method:'PUT',body:{version:1,data:{...typed.data,rows:[['an','2,0','Schulhof']]}}})
    const revised=await teacher(p+'/records/'+typed.id+'/history')
    assert.equal(revised[0].data.rows[0][1],'1,5')
    const listed=await teacher(p+'/records/'+typed.id+'/versions')
    assert.equal(listed[0].version,1)
    assert.equal((await teacher(p+'/records/'+typed.id+'/versions/1')).rows[0][1],'1,5')
    await student(p+'/records/'+typed.id+'/restore',{method:'POST',status:403,body:{version:2,revision:1}})
    const checkpoint=await teacher(p+'/checkpoints',{method:'POST',status:201,body:{message:'Messwert korrigiert'}})
    assert.ok(checkpoint.id>firstCheckpoint.id)
    assert.ok((await student(p+'/checkpoints/'+checkpoint.id)).some(item=>item.change==='Geändert'&&item.title==='Vergleichsmessung'))
    await git('-C',repo,'fetch','--quiet','origin')
    assert.equal((await git('-C',repo,'rev-list','--count','origin/main')).stdout.trim(),'3')
    assert.equal((await git('-C',repo,'rev-parse','origin/main~2')).stdout.trim(),legacyHead)
    assert.equal((await git('-C',repo,'show','origin/main~1:code/src/messen.py')).stdout,codeText)
    assert.equal((await git('-C',repo,'show','origin/main:code/src/messen.py')).stdout,'print(43)\n')
    assert.match((await git('-C',repo,'show','origin/main:forschungsbericht.md')).stdout,/Ergebnis der Vergleichsmessung/)
    assert.equal(JSON.parse((await git('-C',repo,'show','origin/main:report/'+reportChapter.id+'.json')).stdout).title,'Auswertung')
    assert.match((await git('-C',repo,'show','origin/main:task/'+task.id+'.json')).stdout,/Auswertung/)
    const originalBinary=await promisify(execFile)('git',['-C',repo,'show','origin/main~1:'+uploadedPath],{encoding:'buffer'})
    assert.deepEqual(originalBinary.stdout,binary)
    assert.equal((await git('-C',repo,'ls-tree','-r','--name-only','origin/main',uploadedPath)).stdout,'')
    assert.equal(JSON.parse((await git('-C',repo,'show','origin/main:dataset/'+typed.id+'.json')).stdout).rows[0][1],'2,0')
    assert.equal((await fetch(endpoint+'/info/refs?service=git-receive-pack',{headers:{Authorization:authorization.slice(15)}})).status,403)
    await teacher(p+'/records/'+typed.id+'/restore',{method:'POST',body:{version:2,revision:1}})
    assert.equal((await student(p)).records.find(item=>item.id===typed.id).data.rows[0][1],'1,5')
    await student(p+'/git-key',{method:'DELETE'})
    assert.equal((await fetch(endpoint+'/info/refs?service=git-upload-pack',{headers:{Authorization:authorization.slice(15)}})).status,401)
    const journal=await record('journal',{title:'Eingangsmessung',blocks:[{type:'Formel',text:'x^2'}],links:[experiment.id]})
    await record('dataset',{title:'Messwerte',columns:[{name:'Zeit',unit:'s'},{name:'Abstand',unit:'m'}],rows:[['0','1,2'],['1','2,4']],links:[experiment.id]})
    await teacher(p+'/records/'+journal.id,{method:'PUT',body:{version:1,data:{...journal.data,title:'Überarbeitete Messung'}}})
    assert.equal((await student(p+'/records/'+journal.id+'/history'))[0].data.title,'Eingangsmessung')
    await teacher(p+'/records',{method:'POST',status:201,body:{type:'comment',data:{title:'Rückmeldung',target:journal.id,body:'@Schülerin Bitte Einheit angeben.'}}})
    const upload=new FormData()
    upload.append('file',new Blob(['demo fits raw']), 'demo.fits')
    const file=await student(p+'/files',{method:'POST',status:201,body:upload})
    assert.equal(await (await teacher(p+'/files/'+file.id,{raw:true})).text(),'demo fits raw')
    await outsider(p+'/files/'+file.id,{status:404})
    await publicClient(p+'/files/'+file.id,{status:401})
    const invalidPdf=new FormData()
    invalidPdf.append('source','1')
    invalidPdf.append('file',new Blob(['HTML']), 'keine-pdf.pdf')
    const before=(await student(p)).records.length
    await student(p+'/files',{method:'POST',status:400,body:invalidPdf})
    assert.equal((await student(p)).records.length,before)
    const pdfUpload=new FormData()
    pdfUpload.append('source','1')
    pdfUpload.append('file',new Blob(['%PDF-1.7']), 'Unterlagen.pdf')
    const pdfSource=await student(p+'/files',{method:'POST',status:201,body:pdfUpload})
    assert.equal(pdfSource.type,'source')
    assert.equal(pdfSource.data.title,'Unterlagen')
    const pdfFile=pdfSource.data.links[0]
    const pdfResponse=await teacher(p+'/files/'+pdfFile+'?inline=1',{raw:true})
    assert.match(pdfResponse.headers.get('content-type'),/^application\/pdf/)
    await outsider(p+'/files/'+pdfFile+'?inline=1',{status:404})
    await publicClient(p+'/files/'+pdfFile+'?inline=1',{status:401})
    const currentJournal=(await student(p)).records.find(r=>r.id===journal.id)
    await student(p+'/records/'+journal.id,{method:'PUT',body:{version:currentJournal.version,data:{...currentJournal.data,links:[experiment.id,file.id]}}})
    const diaryZip=unzipSync(new Uint8Array(await (await student(p+'/journal-export',{raw:true})).arrayBuffer()))
    assert.match(strFromU8(diaryZip['Forschungstagebuch.md']),/Überarbeitete Messung/)
    assert.equal(strFromU8(diaryZip['anhaenge/'+file.id+'/demo.fits']),'demo fits raw')
    await outsider(p+'/journal-export',{status:404})
    const response=await teacher(p+'/export',{raw:true})
    const zip=unzipSync(new Uint8Array(await response.arrayBuffer()))
    assert.equal(strFromU8(zip['dateien/'+file.id+'/demo.fits']),'demo fits raw')
    assert.equal(JSON.parse(strFromU8(zip['projekt.json'])).project.id,id)
    const copy=await teacher(p+'/copy',{method:'POST',body:{title:'Projektkopie'}})
    const copiedRecords=(await teacher('/projects/'+copy.id)).records
    const copiedFile=copiedRecords.find(r=>r.type==='file'&&r.data.title==='demo.fits')
    const copiedExperiment=copiedRecords.find(r=>r.type==='experiment')
    assert.notEqual(copiedFile.id,file.id)
    assert.equal(await (await teacher('/projects/'+copy.id+'/files/'+copiedFile.id,{raw:true})).text(),'demo fits raw')
    assert.equal(copiedRecords.find(r=>r.type==='journal').data.links[0],copiedExperiment.id)
    await student('/projects/'+copy.id,{status:404})
    const backup=await admin('/admin/backup',{method:'POST',body:{}})
    const backupFile=new Uint8Array(await (await admin('/admin/backup/'+backup.name,{raw:true})).arrayBuffer())
    assert.match(Buffer.from(backupFile.subarray(0,16)).toString(),/^SQLite format 3/)
    await stop()
    await start()
    assert.equal((await student(p)).records.find(r=>r.id===task.id).data.end,'2027-01-09')
    assert.equal(await (await student(p+'/files/'+file.id,{raw:true})).text(),'demo fits raw')
    await teacher(p+'/members/'+s.id,{method:'DELETE'})
    await student(p,{status:404})
  } finally {await stop();await rm(folder,{recursive:true,force:true})}
})

test('Admin-Ersteinrichtung und einmaliger Rücksetzlink per E-Mail', {timeout:15000}, async()=>{
  const folder=await mkdtemp(join(tmpdir(),'jufo-recovery-'))
  const listener=await port()
  const address='recovery@example.org'
  const initial='erste-passphrase-123'
  const replacement='neue-passphrase-456'
  const capture=join(folder,'mail.json')
  const env={...process.env,ADMIN_USERNAME:'admin',ADMIN_PASSWORD:'',ADMIN_RECOVERY_EMAIL:address,
    PUBLIC_ORIGIN:'https://jufo.example.org',MAIL_FROM:'sender@example.org',DATA_DIR:folder,
    PORT:String(listener),HOST:'127.0.0.1',BACKUP_INTERVAL_HOURS:'0',PATH:folder+delimiter+process.env.PATH}
  await writeFile(join(folder,'php'), `#!${process.execPath}
const fs = require('node:fs');
fs.writeFileSync(${JSON.stringify(capture)}, fs.readFileSync(0));
`, {mode:0o700})
  let proc
  try{
    const bootstrap=spawn(process.execPath,['server/index.mjs','--setup-admin'],{env})
    bootstrap.stdin.end(initial)
    assert.equal((await once(bootstrap,'exit'))[0],0)
    proc=spawn(process.execPath,['server/index.mjs'],{env,stdio:['ignore','pipe','inherit']})
    await once(proc.stdout,'data')
    async function call(path,{body,cookie,status=200}={}){
      const response=await fetch('http://127.0.0.1:'+listener+'/api'+path,{
        method:body?'POST':'GET',
        headers:{'X-JuFo-Request':'1','Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},
        body:body&&JSON.stringify(body)
      })
      const data=await response.json()
      assert.equal(response.status,status,JSON.stringify(data))
      return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]}
    }
    const {cookie}=await call('/login',{body:{username:'admin',password:initial}})
    const wrong=await call('/password-reset/request',{body:{email:'unbekannt@example.org'}})
    await assert.rejects(readFile(capture),{code:'ENOENT'})
    const right=await call('/password-reset/request',{body:{email:address}})
    assert.deepEqual(wrong.data,right.data)
    assert.deepEqual(right.data,{})
    let message
    for(let attempt=0;attempt<30&&!message;attempt++){
      try{message=JSON.parse(await readFile(capture,'utf8'))}
      catch(error){if(error.code!=='ENOENT'&&!(error instanceof SyntaxError))throw error;await setTimeout(30)}
    }
    assert.equal(message?.to,address)
    assert.equal(message?.from,'sender@example.org')
    const link=new URL(message.link)
    assert.equal(link.origin,'https://jufo.example.org')
    assert.equal(link.search,'')
    const token=new URLSearchParams(link.hash.slice(1)).get('passwort')
    assert.match(token,/^[a-f0-9]{64}$/)
    const database=new DatabaseSync(join(folder,'workspace.sqlite'),{readOnly:true})
    try{
      const row=database.prepare('SELECT token_hash,expires FROM password_resets').get()
      assert.notEqual(row.token_hash,token)
      assert.ok(row.expires>Date.now())
      assert.ok(row.expires<=Date.now()+30*60_000)
    }finally{database.close()}
    await call('/password-reset/confirm',{body:{token,password:replacement}})
    await call('/password-reset/confirm',{body:{token,password:initial},status:400})
    await call('/me',{cookie,status:401})
    await call('/login',{body:{username:'admin',password:initial},status:401})
    await call('/login',{body:{username:'admin',password:replacement}})
  }finally{
    if(proc?.exitCode===null){const exit=once(proc,'exit');proc.kill();await exit}
    await rm(folder,{force:true,recursive:true})
  }
})
