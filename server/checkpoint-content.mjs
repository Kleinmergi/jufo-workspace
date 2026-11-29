import { createHash } from 'node:crypto'
import { all,get,run,unpack } from './database.mjs'

export const checkpointFileLimit=48*1024*1024

export function captureWorkspace(project){
  const records=all('SELECT id,type,data FROM records WHERE project_id=? ORDER BY id',project.id).map(unpack)
  const files={}
  let total=get('SELECT coalesce(sum(length(data)),0) AS bytes FROM checkpoint_blobs WHERE project_id=?',project.id).bytes
  const stored=new Set(all('SELECT digest FROM checkpoint_blobs WHERE project_id=?',project.id).map(row=>row.digest))
  const attachments=all("SELECT r.id,length(b.data) AS bytes FROM records r JOIN blobs b ON b.record_id=r.id WHERE r.project_id=? AND r.type='file' ORDER BY r.id",project.id)
  for(const attachment of attachments){
    if(attachment.bytes>checkpointFileLimit)throw Object.assign(new Error('Eine Datei ist zu groß für das Versionsarchiv (48 MiB).'),{status:409})
    const {data}=get('SELECT data FROM blobs WHERE record_id=?',attachment.id)
    const digest=createHash('sha256').update(data).digest('hex')
    files[attachment.id]=digest
    if(stored.has(digest))continue
    total+=attachment.bytes
    if(total>checkpointFileLimit)throw Object.assign(new Error('Das Versionsarchiv fasst insgesamt 48 MiB unterschiedliche Dateiinhalte.'),{status:409})
    run('INSERT INTO checkpoint_blobs(project_id,digest,data) VALUES(?,?,?)',project.id,digest,data)
    stored.add(digest)
  }
  return {format:2,title:project.data.title,project:project.data,records,files}
}
