import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

function readRecoveryConfig(){
  const email = process.env.ADMIN_RECOVERY_EMAIL
  if(!email) return null

  const site = new URL(process.env.PUBLIC_ORIGIN)
  if(site.protocol!=='https:' || site.username || site.password || site.href!==site.origin+'/'){
    throw new Error('PUBLIC_ORIGIN muss eine HTTPS-Adresse ohne Pfad sein.')
  }
  return {
    email,
    origin:site.origin,
    username:process.env.ADMIN_USERNAME || 'admin',
    from:process.env.MAIL_FROM,
  }
}

export const recovery = readRecoveryConfig()
const script = fileURLToPath(new URL('./send-recovery.php',import.meta.url))

export function sendRecoveryMail(link){
  return new Promise((resolve,reject)=>{
    const php = spawn('php', [script], {stdio:['pipe','ignore','ignore'],timeout:20000,killSignal:'SIGKILL'})
    php.on('error',reject)
    php.on('close',code=>code===0 ? resolve() : reject(new Error('PHP mail failed')))
    php.stdin.on('error',reject)
    php.stdin.end(JSON.stringify({to:recovery.email,from:recovery.from,link}))
  })
}
