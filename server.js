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
createServer(async(req,res)=>{
  res.setHeader('Content-Type','application/json')
  res.setHeader('Cache-Control','no-store')
  const provided=Buffer.from(req.headers.authorization||'')
  if(req.method!=='POST'||provided.length!==expected.length||!timingSafeEqual(provided,expected)){
    res.writeHead(403);return res.end('{}')
  }
  try{
    req.setEncoding('utf8')
    let body=''
    for await(const chunk of req){
      body+=chunk
      if(body.length>4096)throw Error()
    }
    const {action,...data}=JSON.parse(body)
    let result
    if(action==='methods')result={simulation,methods:simulation?['card','paypal','yappy']:gateway.methods}
    else if(simulation&&action==='start')result={simulation:true}
    else if(simulation&&['approve','decline'].includes(action))result={state:action==='approve'?'verified':'failed'}
    else if(!simulation)result=await gateway.execute(action,data)
    else throw Error()
    res.end(JSON.stringify(result))
  }catch{
    res.writeHead(422);res.end('{"error":"No se pudo verificar la operación"}')
  }
}).listen(3040,'127.0.0.1',()=>console.log('Jon Payments · 127.0.0.1:3040',simulation?'Simulación local':gateway.methods))
