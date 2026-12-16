import {createHmac,timingSafeEqual} from 'node:crypto'

const paypal='https://api-m.sandbox.paypal.com'
const yappy='https://api-comecom-uat.yappycloud.com/payments'
const json={'Content-Type':'application/json'}
const amount=cents=>(cents/100).toFixed(2)
function requireValue(value){
  if(!value) throw Error('Respuesta o datos inválidos')
  return value
}
function redirect(url,hosts){
  const u=new URL(url)
  requireValue(u.protocol==='https:'&&hosts.includes(u.hostname)&&!u.username&&!u.password&&!u.port)
  return u.href
}
export function providers(env,request=fetch){
  const origin=env.JON_ORIGIN||'http://127.0.0.1:3035'
  requireValue(new URL(origin).origin===origin && (origin.startsWith('https://')||/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)))
  const methods=[]
  if(env.PAYPAL_CLIENT_ID&&env.PAYPAL_SECRET)methods.push('paypal')
  if(env.PF_CCLW)methods.push('card')
  const secret=Buffer.from(env.YAPPY_SECRET_BASE64||'','base64').toString().split('.')[0]
  if(env.YAPPY_MERCHANT_ID&&secret&&origin.startsWith('https://'))methods.push('yappy')
  async function post(url,headers,data){
    const r=await request(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(6000),
      headers,body:data instanceof URLSearchParams?data:JSON.stringify(data)})
    requireValue(r.ok)
    return r.json()
  }
  let pendingToken
  async function paypalToken(){
    const basic=Buffer.from(env.PAYPAL_CLIENT_ID+':'+env.PAYPAL_SECRET).toString('base64')
    const auth=await post(paypal+'/v1/oauth2/token',{Authorization:'Basic '+basic},new URLSearchParams({grant_type:'client_credentials'}))
    return requireValue(auth.access_token)
  }
  async function pp(path,id,data){
    // Compartir solo la solicitud en curso, incluso si falla.
    pendingToken ??= paypalToken().finally(()=>{pendingToken=undefined})
    const token=await pendingToken
    return post(paypal+'/v2/checkout/orders'+path,{...json,Authorization:'Bearer '+token,'PayPal-Request-Id':id},data)
  }
  async function execute(action,{method,ref,total,remote,alias,notice}){
    requireValue(methods.includes(method)&&/^[0-9a-f]{15}$/.test(ref)&&Number.isSafeInteger(total)&&total>0)
    const value=amount(total)
    if(method==='paypal'){
      if(action==='start'){
        const data=await pp('','create-'+ref,{intent:'CAPTURE',purchase_units:[{reference_id:ref,invoice_id:ref,amount:{currency_code:'USD',value}}],
          payment_source:{paypal:{experience_context:{shipping_preference:'NO_SHIPPING',user_action:'PAY_NOW',
            return_url:origin+'/?paypal='+ref,cancel_url:origin+'/?cancel='+ref}}}})
        const link=Array.isArray(data.links)&&data.links.find(l=>['payer-action','approve'].includes(l.rel))
        return {remote:requireValue(data.id),url:redirect(requireValue(link?.href),['www.sandbox.paypal.com','sandbox.paypal.com'])}
      }
      requireValue(action==='capture'&&/^[A-Z0-9]{5,32}$/.test(remote))
      const data=await pp('/'+remote+'/capture','capture-'+ref,{})
      const unit=data.purchase_units[0], capture=unit.payments.captures[0]
      requireValue(data.id===remote&&data.status==='COMPLETED'&&unit.reference_id===ref&&capture.status==='COMPLETED'
        &&capture.amount.currency_code==='USD'&&capture.amount.value===value&&capture.id)
      return {state:'verified'}
    }
    if(method==='card'){
      requireValue(action==='start')
      const fields=new URLSearchParams({CCLW:env.PF_CCLW,CMTN:value,CDSC:'Jon Commerse '+ref,CARD_TYPE:'CARD',EXPIRES_IN:'1800',PARM_1:ref})
      const data=await post('https://sandbox.paguelofacil.com/LinkDeamon.cfm',{'Content-Type':'application/x-www-form-urlencoded'},fields)
      requireValue(data.success===true)
      return {remote:requireValue(data.data.code),url:redirect(data.data.url,['sandbox.paguelofacil.com','checkout.paguelofacil.com','checkout-sandbox.paguelofacil.com','checkout-sandbox.pfserver.net','checkout-sand.pfserver.net'])}
    }
    if(action==='notice'){
      const {domain,orderId,status,hash}=notice
      requireValue(domain===origin&&orderId===ref&&['E','R','C','X'].includes(status)&&/^[a-f0-9]{64}$/i.test(hash))
      const signature=createHmac('sha256',secret).update(ref+status+domain).digest()
      requireValue(timingSafeEqual(signature,Buffer.from(hash,'hex')))
      return {state:status==='E'?'verified':'failed'}
    }
    requireValue(action==='start'&&/^6\d{7}$/.test(alias))
    const merchantId=env.YAPPY_MERCHANT_ID
    const auth=await post(yappy+'/validate/merchant',json,{merchantId,urlDomain:origin})
    const result=await post(yappy+'/payment-wc',{...json,Authorization:requireValue(auth.body.token)},
      {merchantId,orderId:ref,domain:origin,paymentDate:Date.now(),aliasYappy:alias,ipnUrl:origin+'/api/v1/yappy',
       discount:'0.00',taxes:'0.00',subtotal:value,total:value})
    const {transactionId,documentName,token}=result.body
    requireValue(transactionId&&documentName&&token)
    return {remote:String(transactionId),widget:{transactionId,documentName,token}}
  }
  return {execute,methods}
}
