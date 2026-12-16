import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {providers} from '../providers.js'
const ref='0123456789abcde',total=2500
const env={PAYPAL_CLIENT_ID:'test',PAYPAL_SECRET:'test',PF_CCLW:'test',YAPPY_MERCHANT_ID:'demo',
  YAPPY_SECRET_BASE64:Buffer.from('sample.test').toString('base64'),JON_ORIGIN:'https://shop.example.org'}
function mock(...fixtures){
  return providers(env,async(url,options)=>Response.json(fixtures.shift()(url,options)))
}
test('Sin credenciales no se anuncian métodos',()=>assert.deepEqual(providers({}).methods,[]))
test('Tarjeta usa formulario alojado y limita redirecciones',async()=>{
  const input={method:'card',ref,total}
  const result=await mock((url,{body})=>{
    assert.equal(body.get('CMTN'),'25.00')
    assert.equal(body.get('CARD_TYPE'),'CARD')
    return {success:true,data:{code:'TEST',url:'https://sandbox.paguelofacil.com/demo'}}
  }).execute('start',input)
  assert.equal(result.remote,'TEST')
  await assert.rejects(mock(()=>({success:true,data:{code:'bad',url:'https://example.org'}})).execute('start',input))
})
test('PayPal valida orden, referencia, divisa e importe',async()=>{
  const input={method:'paypal',ref,total,remote:'ORDERTEST'}
  const token=()=>({access_token:'mock'})
  const order=await mock(token,()=>({id:input.remote,links:[{rel:'payer-action',href:'https://www.sandbox.paypal.com/test'}]})).execute('start',input)
  assert.equal(order.remote,input.remote)
  for(const value of ['25.00','0.01']){
    const capture={id:'CAPTURE',status:'COMPLETED',amount:{currency_code:'USD',value}}
    const result=mock(token,()=>({id:input.remote,status:'COMPLETED',purchase_units:[{reference_id:ref,payments:{captures:[capture]}}]})).execute('capture',input)
    if(value==='25.00')assert.equal((await result).state,'verified')
    else await assert.rejects(result)
  }
})
test('Yappy entrega los parámetros del botón y valida el IPN',async()=>{
  const input={method:'yappy',ref,total,alias:'60000000'}
  const p=mock(()=>({body:{token:'mock'}}),()=>({body:{transactionId:'TX',documentName:'doc',token:'test'}}))
  assert.equal((await p.execute('start',input)).widget.transactionId,'TX')
  const domain=env.JON_ORIGIN
  const notice={domain,orderId:ref,status:'E',hash:createHmac('sha256','sample').update(ref+'E'+domain).digest('hex')}
  assert.equal((await p.execute('notice',{...input,notice})).state,'verified')
  notice.status='C'
  await assert.rejects(p.execute('notice',{...input,notice}))
})

test('PayPal comparte la autenticación concurrente y permite reintentar',async()=>{
  let tokens=0
  const service=providers(env,async url=>{
    if(url.endsWith('/token')){
      if(++tokens===1) throw Error('offline')
      return Response.json({access_token:'mock'})
    }
    return Response.json({id:'ORDERTEST',links:[{rel:'approve',href:'https://sandbox.paypal.com/test'}]})
  })
  const start=()=>service.execute('start',{method:'paypal',ref,total})
  await assert.rejects(start,/offline/)
  await Promise.all([start(),start()])
  assert.equal(tokens,2)
})
