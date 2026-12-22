import {createServer} from 'node:http'
import {existsSync} from 'node:fs'
import {timingSafeEqual} from 'node:crypto'
import {providers} from './providers.js'

if(existsSync('.env'))process.loadEnvFile('.env')
const key=process.env.JON_PAYMENTS_KEY
if(!key||key.length<32)throw Error('Define JON_PAYMENTS_KEY de al menos 32 caracteres en .env')
const expected=Buffer.from('Bearer '+key)
const gateway=providers(process.env)
const simulation=process.env.JON_SIMULATION==='1'
const methods=Buffer.from(JSON.stringify({
  simulation,methods:simulation?['card','paypal','yappy']:gateway.methods
}))

// Conservar el límite en bytes incluso cuando el cuerpo llega por fragmentos.
function readBody(req){
  return new Promise((resolve,reject)=>{
    const parts=[]
    let length=0
    req.once('error',reject)
    req.once('aborted',()=>reject(new Error('Solicitud interrumpida')))
    req.on('data',chunk=>{
      length+=chunk.length
      if(length>4096){
        req.pause()
        resolve(null)
        return
      }
      parts.push(chunk)
    })
    req.once('end',()=>resolve(length>4096?null:parts.length===1?parts[0]:Buffer.concat(parts,length)))
  })
}

let active=0
createServer({requestTimeout:15000,headersTimeout:10000},async(req,res)=>{
  res.setHeader('Content-Type','application/json')
  res.setHeader('Cache-Control','no-store')
  const provided=Buffer.from(req.headers.authorization||'')
  if(req.method!=='POST'||provided.length!==expected.length||!timingSafeEqual(provided,expected)){
    res.writeHead(403);return res.end('{}')
  }
  if(active>=8){
    res.writeHead(429,{'Retry-After':'2'});return res.end('{"error":"El servicio está ocupado"}')
  }
  active++
  try{
    if(req.headers['content-type']?.split(';')[0]!=='application/json'){
      res.writeHead(415);return res.end('{"error":"Se requiere JSON"}')
    }
    const raw=await readBody(req)
    if(!raw){
      res.writeHead(413,{'Connection':'close'})
      return res.end('{"error":"Solicitud demasiado grande"}')
    }
    const body=JSON.parse(raw.toString('utf8'))
    if(!body||typeof body!=='object'||Array.isArray(body))throw Error()
    if(body.action==='methods')return res.end(methods)
    const {action,...data}=body
    let result
    if(simulation&&action==='start')result={simulation:true}
    else if(simulation&&['approve','decline'].includes(action))result={state:action==='approve'?'verified':'failed'}
    else if(!simulation)result=await gateway.execute(action,data)
    else throw Error()
    res.end(JSON.stringify(result))
  }catch{
    if(res.destroyed||res.headersSent)return
    res.writeHead(422);res.end('{"error":"No se pudo verificar la operación"}')
  }finally{
    active--
  }
}).listen(3040,'127.0.0.1',()=>console.log('Pulso Pagos · 127.0.0.1:3040',simulation?'Simulación local':gateway.methods))
