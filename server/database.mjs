import { DatabaseSync, backup } from 'node:sqlite'
import { mkdirSync, readdirSync, unlinkSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { randomUUID } from 'node:crypto'

export const DATA = process.env.DATA_DIR || './data'
const filename = join(DATA,'workspace.sqlite')
mkdirSync(dirname(filename),{recursive:true,mode:0o700})
export const db = new DatabaseSync(filename)
db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA trusted_schema=OFF;')
const migrations = [`
CREATE TABLE users(id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','teacher','student')), enabled INTEGER NOT NULL DEFAULT 1);
CREATE TABLE sessions(token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE TABLE projects(id TEXT PRIMARY KEY, data TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, updated TEXT NOT NULL);
CREATE TABLE members(project_id TEXT REFERENCES projects(id) ON DELETE CASCADE, user_id TEXT REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY(project_id,user_id));
CREATE TABLE invites(token TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, expires INTEGER NOT NULL, role TEXT NOT NULL);
CREATE TABLE records(id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, type TEXT NOT NULL, data TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, created TEXT NOT NULL, updated TEXT NOT NULL, author TEXT REFERENCES users(id) ON DELETE SET NULL);
CREATE INDEX records_project ON records(project_id,type);
CREATE TABLE revisions(record_id TEXT REFERENCES records(id) ON DELETE CASCADE, version INTEGER NOT NULL, data TEXT NOT NULL, author TEXT REFERENCES users(id) ON DELETE SET NULL, updated TEXT NOT NULL, PRIMARY KEY(record_id,version));
CREATE TABLE blobs(record_id TEXT PRIMARY KEY REFERENCES records(id) ON DELETE CASCADE, data BLOB NOT NULL);
CREATE TABLE activity(seq INTEGER PRIMARY KEY AUTOINCREMENT, project_id TEXT REFERENCES projects(id) ON DELETE CASCADE, actor TEXT REFERENCES users(id) ON DELETE SET NULL, action TEXT NOT NULL, title TEXT NOT NULL, target TEXT, created TEXT NOT NULL);
CREATE INDEX activity_project ON activity(project_id,seq);
CREATE TABLE seen(user_id TEXT REFERENCES users(id) ON DELETE CASCADE, project_id TEXT REFERENCES projects(id) ON DELETE CASCADE, seq INTEGER NOT NULL, PRIMARY KEY(user_id,project_id));
CREATE TABLE templates(id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, data TEXT NOT NULL);
CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
`, `
CREATE TABLE password_resets (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires INTEGER NOT NULL
);
`, `
CREATE TABLE project_checkpoints (
  id INTEGER PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  author TEXT REFERENCES users(id) ON DELETE SET NULL,
  message TEXT NOT NULL,
  created TEXT NOT NULL,
  snapshot TEXT NOT NULL
);
CREATE INDEX project_checkpoints_project ON project_checkpoints(project_id,id);
CREATE TABLE project_git_keys (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires INTEGER NOT NULL,
  PRIMARY KEY(project_id,user_id)
);
`, `
CREATE TABLE checkpoint_blobs (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  digest TEXT NOT NULL,
  data BLOB NOT NULL,
  PRIMARY KEY(project_id,digest)
);
`, `
CREATE TABLE project_apps (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  filename TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('html','zip')),
  visible INTEGER NOT NULL DEFAULT 0,
  browser INTEGER NOT NULL DEFAULT 0,
  bytes BLOB NOT NULL
);
CREATE INDEX project_apps_project ON project_apps(project_id);
`, `
CREATE TABLE project_app_shares (
  app_id TEXT NOT NULL REFERENCES project_apps(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  PRIMARY KEY(app_id,project_id)
);
CREATE INDEX project_app_shares_project ON project_app_shares(project_id);
`, `
ALTER TABLE project_apps ADD COLUMN thumbnail TEXT;
`, `
ALTER TABLE project_apps ADD COLUMN web_url TEXT;
`, `
CREATE TABLE push_subscriptions(
  endpoint TEXT PRIMARY KEY,
  session_token TEXT NOT NULL REFERENCES sessions(token) ON DELETE CASCADE,
  subscription TEXT NOT NULL
);
CREATE INDEX push_subscriptions_session ON push_subscriptions(session_token);
`]
export const get=(sql,...args)=>db.prepare(sql).get(...args)
export const all=(sql,...args)=>db.prepare(sql).all(...args)
export const run=(sql,...args)=>db.prepare(sql).run(...args)
export function transaction(work) {
  db.exec('BEGIN IMMEDIATE')
  try { const result = work(); db.exec('COMMIT'); return result }
  catch (err) { db.exec('ROLLBACK'); throw err }
}
const version = get('PRAGMA user_version').user_version
for (let i=version;i<migrations.length;i++) transaction(()=>db.exec(migrations[i] + ('PRAGMA user_version='+(i+1))))
export const now=()=>new Date().toISOString()
export const unpack = row => row && ({...row,data:JSON.parse(row.data)})
export function insertRecord(projectId,type,data,author) {
  const id=randomUUID(), time=now()
  run('INSERT INTO records VALUES(?,?,?,?,1,?,?,?)',id,projectId,type,JSON.stringify(data),time,time,author)
  return {id,type,data,version:1,created:time,updated:time,author}
}
export const note=(project,actor,action,title,target=null)=>run('INSERT INTO activity(project_id,actor,action,title,target,created) VALUES(?,?,?,?,?,?)',project,actor,action,title,target,now())
const backupDir=join(DATA,'backups')
mkdirSync(backupDir,{recursive:true,mode:0o700})
export const backupList=()=>readdirSync(backupDir).filter(name=>/^workspace-[\dTZ-]+\.sqlite$/.test(name)).sort().reverse()
export const backupPath=name=>join(backupDir,name)
let pendingBackup
export function saveBackup() {
  if (pendingBackup) return pendingBackup
  const name='workspace-'+now().replace(/[:.]/g,'-')+'.sqlite'
  pendingBackup=backup(db,backupPath(name+'.tmp')).then(()=>{
    renameBackup(name)
    for(const old of backupList().slice(14)) unlinkSync(backupPath(old))
    return name
  }).finally(()=>{pendingBackup=null})
  return pendingBackup
}
import { renameSync } from 'node:fs'
function renameBackup(name){renameSync(backupPath(name+'.tmp'),backupPath(name))}
export const storageSize=()=>[filename,filename+'-wal'].reduce((sum,file)=>sum+(statSync(file,{throwIfNoEntry:false})?.size||0),0)
