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
    const parts=[]
    let length=0
    for await(const chunk of req){
      length+=chunk.length
      if(length>4096){
        res.writeHead(413,{'Connection':'close'})
        return res.end('{"error":"Solicitud demasiado grande"}')
      }
      parts.push(chunk)
    }
    const body=JSON.parse(Buffer.concat(parts,length).toString('utf8'))
    if(!body||typeof body!=='object'||Array.isArray(body))throw Error()
    const {action,...data}=body
    let result
    if(action==='methods')result={simulation,methods:simulation?['card','paypal','yappy']:gateway.methods}
    else if(simulation&&action==='start')result={simulation:true}
    else if(simulation&&['approve','decline'].includes(action))result={state:action==='approve'?'verified':'failed'}
    else if(!simulation)result=await gateway.execute(action,data)
    else throw Error()
    res.end(JSON.stringify(result))
  }catch{
    res.writeHead(422);res.end('{"error":"No se pudo verificar la operación"}')
  }finally{
    active--
  }
}).listen(3040,'127.0.0.1',()=>console.log('Jon Payments · 127.0.0.1:3040',simulation?'Simulación local':gateway.methods))
