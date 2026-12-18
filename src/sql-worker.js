import initSqlJs from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'

const engine=initSqlJs({locateFile:()=>wasmUrl})
const cap=2*1024*1024
const tooLarge='Die Datenbank darf höchstens 2 MB groß sein.'
let database
let baseline

function rowsFor(sql,params=[]){
  const statement=database.prepare(sql,params)
  try{
    const columns=statement.getColumnNames()
    const rows=[]
    while(rows.length<201&&statement.step())rows.push(statement.get())
    return {columns,rows:rows.slice(0,200),truncated:rows.length>200}
  }finally{statement.free()}
}

function exposed(value){
  if(value instanceof Uint8Array)return '[BLOB · '+value.length+' Bytes]'
  return typeof value==='string'&&value.length>10000?value.slice(0,10000)+'…':value
}

function mutate(work){
  database.exec('SAVEPOINT jufo_operation')
  try{
    const value=work()
    const pageCount=rowsFor('PRAGMA page_count').rows[0][0]
    const pageSize=rowsFor('PRAGMA page_size').rows[0][0]
    if(pageCount*pageSize>cap)throw new Error(tooLarge)
    database.exec('RELEASE jufo_operation')
    return value
  }catch(error){
    try{database.exec('ROLLBACK TO jufo_operation; RELEASE jufo_operation')}catch{/* SQLite can already have unwound the savepoint. */}
    throw error
  }
}

function runSql(sql){
  return mutate(()=>{
    let result=null, statements=0
    for(const statement of database.iterateStatements(sql)){
      if(++statements>60)throw new Error('Führe höchstens 60 Anweisungen auf einmal aus.')
      const source=statement.getSQL().replace(/^(?:[\s;]|--[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/)+/,'')
      if(/^(?:BEGIN|END|COMMIT|ROLLBACK|SAVEPOINT|RELEASE|ATTACH|DETACH|VACUUM|PRAGMA)\b/i.test(source))
        throw new Error('Diese SQL-Anweisung wird im Projekteditor nicht unterstützt.')
      const columns=statement.getColumnNames()
      const rows=[]
      let size=0,truncated=false
      while(statement.step()){
        if(!columns.length)continue
        if(rows.length>=200||size>=250000){truncated=true;continue}
        const row=statement.get().map(exposed)
        size+=row.reduce((sum,value)=>sum+String(value??'').length,0)
        rows.push(row)
      }
      if(columns.length)result={columns,rows,truncated}
    }
    return result
  })
}

function state(){
  const tables=rowsFor("SELECT name FROM sqlite_schema WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY name").rows.map(row=>row[0])
  const snapshot=exportBytes()
  const changed=snapshot.length!==baseline.length||snapshot.some((byte,i)=>byte!==baseline[i])
  return {tables,changed}
}

function exportBytes(){
  const bytes=database.export()
  database.exec('PRAGMA trusted_schema=OFF; PRAGMA temp_store=MEMORY; PRAGMA foreign_keys=ON;')
  return bytes
}

function checkedValues(data){
  const declared=new Map(rowsFor('SELECT name,type FROM pragma_table_info(?)',[data.name]).rows)
  return data.values.map((value,index)=>{
    const column=data.columns[index]
    const type=declared.get(column)?.trim().toUpperCase()
    if(value==null||!type?.includes('INT'))return value
    const text=String(value).trim()
    if(text==='')return null
    if(!/^[+-]?\d+$/.test(text)||text.length>21||BigInt(text)<-9223372036854775808n||BigInt(text)>9223372036854775807n)
      throw new Error('„'+column+'“ ist ein Ganzzahlfeld. Gib eine ganze Zahl ohne Dezimalpunkt oder Komma ein.')
    return text
  })
}

function operate(action,data,SQL){
  if(action==='open'){
    database?.close()
    database=data.bytes?new SQL.Database(new Uint8Array(data.bytes)):new SQL.Database()
    if(!data.bytes)database.exec('PRAGMA user_version=1')
    baseline=exportBytes()
    return state()
  }
  if(action==='sql'){
    const result=runSql(data.sql)
    return {...state(),result}
  }
  if(action==='table'){
    const name=quote(data.name)
    const result=rowsFor('SELECT * FROM '+name+' LIMIT 201')
    const columns=rowsFor('SELECT name,type,pk FROM pragma_table_info(?)',[data.name]).rows
    const keys=columns.filter(column=>column[2]>0).sort((a,b)=>a[2]-b[2]).map(column=>column[0])
    result.editable=result.rows.map(row=>keys.length>0&&row.every(cell=>cell===exposed(cell))
      &&keys.every(key=>row[result.columns.indexOf(key)]!=null)
      &&row.every(value=>typeof value!=='number'||!Number.isInteger(value)||Number.isSafeInteger(value)))
    result.rows=result.rows.map(row=>row.map(exposed))
    return {result,columns}
  }
  if(action==='insert'){
    const fields=data.columns.map(quote)
    mutate(()=>fields.length?database.run('INSERT INTO '+quote(data.name)+' ('+fields.join(',')+') VALUES ('+fields.map(()=>'?').join(',')+')',checkedValues(data))
      :database.run('INSERT INTO '+quote(data.name)+' DEFAULT VALUES'))
    return state()
  }
  if(action==='update'||action==='delete'){
    const match=data.keys.map(key=>quote(key)+' IS ?').join(' AND ')
    if(!match)throw new Error('Diese Tabelle hat keinen Primärschlüssel. Verwende den SQL-Editor.')
    const name=quote(data.name)
    const update=data.columns.map(field=>quote(field)+' = ?').join(',')
    mutate(()=>{
      if(action==='delete')database.run('DELETE FROM '+name+' WHERE '+match,data.original)
      else database.run('UPDATE '+name+' SET '+update+' WHERE '+match,[...checkedValues(data),...data.original])
    })
    return state()
  }
  if(action==='import'){
    const name=quote(data.name),fields=data.columns.map(quote)
    mutate(()=>{
      database.run('CREATE TABLE '+name+' ("id" INTEGER PRIMARY KEY, '+fields.map((field,i)=>field+' '+(data.types[i]==='REAL'?'REAL':'TEXT')).join(',')+')')
      const stmt=database.prepare('INSERT INTO '+name+' ('+fields.join(',')+') VALUES ('+fields.map(()=>'?').join(',')+')')
      try{for(const row of data.rows)stmt.run(row)}finally{stmt.free()}
    })
    return state()
  }
  if(action==='snapshot')return {bytes:exportBytes().buffer}
  if(action==='saved'){baseline=exportBytes();return state()}
  throw new Error('Unbekannter Datenbankvorgang.')
}

function quote(identifier){return '"'+String(identifier).replaceAll('"','""')+'"'}

self.onmessage=async({data:{id,action,data}})=>{
  try{
    const value=operate(action,data,await engine)
    self.postMessage({id,value},value.bytes?[value.bytes]:[])
  }catch(error){self.postMessage({id,error:error.message})}
}
