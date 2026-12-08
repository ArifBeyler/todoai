// Invoked by pg_net after commit and by pg_cron for retries. Device tokens,
// job data, and APNs credentials never appear in the function response or logs.
type Mode = 'sandbox' | 'production';
type Job = { job_id: string; job_lease: string };
type SocialKind = 'request' | 'accepted' | 'event_plan';
const SOCIAL_TEXT: Record<SocialKind, { tr: string; en: string }> = {
  request: { tr: 'Yeni bir tanışma isteğin var.', en: 'You have a new request to connect.' },
  accepted: { tr: 'Tanışma isteğin kabul edildi. Artık yazışabilirsiniz.', en: 'Your request was accepted. You can message each other now.' },
  event_plan: { tr: 'Etkinliğine biri katıldı.', en: 'Someone joined your event.' },
};
type Push = { language?: string; type?: 'crush_suggestions' | 'social'; kind?: SocialKind; subject?: string | null; other?: string | null; token: string; environment: Mode; topic: string; sender: string; recipient: string; message: string; thread: string; badge: number };
const get = (key: string) => Deno.env.get(key);
const credentials = (mode: Mode) => ({
  team: get('DM_APNS_TEAM_ID'),
  keyId: get('DM_APNS_' + mode.toUpperCase() + '_KEY_ID') ?? get('DM_APNS_KEY_ID'),
  privateKey: get('DM_APNS_' + mode.toUpperCase() + '_PRIVATE_KEY') ?? get('DM_APNS_PRIVATE_KEY'),
});
const configured = (mode: Mode) => Object.values(credentials(mode)).every(Boolean);
const json = (status: number, value: unknown) => Response.json(value, {status});
const base64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
const encodeJson = (v: unknown) => base64url(new TextEncoder().encode(JSON.stringify(v)));
const cache = new Map<Mode, {jwt:string; expires:number}>();
async function providerJWT(mode: Mode) {
  const now = Math.floor(Date.now()/1000);
  const cached=cache.get(mode);
  if (cached && cached.expires>now) return cached.jwt;
  const {team,keyId,privateKey}=credentials(mode);
  if(!team || !keyId || !privateKey) throw Error('unconfigured');
  const raw=privateKey.replace(/\\n/g,'\n').replace(/-----[A-Z ]+-----|\s/g,'');
  const key=await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(raw), x=>x.charCodeAt(0)),
    {name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  const payload=encodeJson({alg:'ES256',kid:keyId})+'.'+encodeJson({iss:team,iat:now});
  const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,new TextEncoder().encode(payload));
  const jwt=payload+'.'+base64url(new Uint8Array(signature));
  cache.set(mode,{jwt,expires:now+40*60});
  return jwt;
}
async function rpc<T>(name:string, body:Record<string, unknown>):Promise<T> {
  const service=get('SUPABASE_SERVICE_ROLE_KEY');
  const url=get('SUPABASE_URL');
  if(!service || !url) throw Error('backend_unavailable');
  const response=await fetch(url+'/rest/v1/rpc/'+name,{method:'POST',
    headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},
    body: JSON.stringify(body),signal:AbortSignal.timeout(10000)});
  if(!response.ok) throw Error('backend_unavailable');
  const text=await response.text();
  return text ? JSON.parse(text) as T : undefined as T;
}
async function deliver(job:Job) {
  const arg={job_id:job.job_id,job_lease:job.job_lease};
  const finish=(outcome:string,status:number|null=null,invalidBefore:string|null=null)=>
    rpc<void>('finish_dm_push',{...arg,outcome,http_status:status,invalid_before:invalidBefore});
  const record=await rpc<Push|null>('prepare_dm_push',arg);
  if(!record) return finish('skipped');
  if(!['sandbox','production'].includes(record.environment) ||
      !['com.arifbeyler.dayframe','com.arifbeyler.dayframe.pushqa'].includes(record.topic)) return finish('failed');
  if(!configured(record.environment)) return finish('retry');
  let response:Response;
  try {
    const host=record.environment==='sandbox'?'api.sandbox.push.apple.com':'api.push.apple.com';
    response=await fetch('https://'+host+'/3/device/'+record.token,{
      method:'POST',signal:AbortSignal.timeout(10000),
      headers:{authorization:'bearer '+await providerJWT(record.environment),'apns-topic':record.topic,
        'apns-push-type':'alert','apns-priority':'10','apns-id':job.job_id,
        'apns-collapse-id':record.thread,'apns-expiration':String(Math.floor(Date.now()/1000)+3600),'content-type':'application/json'},
      body:JSON.stringify(record.type === 'social' && record.kind && SOCIAL_TEXT[record.kind] ? {
        aps:{alert:{title:'Crushdot',body:SOCIAL_TEXT[record.kind][record.language==='en'?'en':'tr']},sound:'default'},
        type:'social',kind:record.kind,recipient_id:record.recipient,
        ...(record.subject ? {subject:record.subject} : {}),...(record.other ? {other_id:record.other} : {}),
      } : record.type === 'crush_suggestions' ? {
        aps:{alert:{title:'Crushdot',body:record.language==='en'?'Your potential crushes are ready':'Potansiyel crush’ların hazır'},sound:'default'},
        type:'crush_suggestions',recipient_id:record.recipient,
      } : {aps:{alert:{title:'Crushdot',body:record.language==='en'?'You have a new message.':'Yeni bir mesajın var.'},sound:'default',badge:record.badge},
        type:'direct_message',other_id:record.sender,recipient_id:record.recipient,message_id:record.message})});
  } catch { return finish('retry'); }
  if(response.ok) return finish('sent',response.status);
  const result=await response.json().catch(()=>({})) as {reason?:string;timestamp?:number};
  if(result.reason==='Unregistered' || result.reason==='BadDeviceToken'){
    const invalidBefore=typeof result.timestamp==='number' && Number.isFinite(result.timestamp)
      ?new Date(result.timestamp).toISOString():null;
    return finish('invalid_token',response.status,invalidBefore);
  }
  if(result.reason==='ExpiredProviderToken') cache.delete(record.environment);
  if(response.status===403 || response.status===429 || response.status>=500) return finish('retry',response.status);
  return finish('failed',response.status);
}
// WidgetKit treats the push as an invalidation. Private picture and account
// information are fetched by the extension with its own scoped credential.
type WidgetTarget = { token: string; environment: Mode };
async function wakeGiftWidgets(giftId: string) {
  const targets = await rpc<WidgetTarget[]>('widget_gift_push_targets', { p_gift: giftId });
  let accepted = 0;
  const errors: string[] = [];
  for (const target of targets) {
    if (!['production', 'sandbox'].includes(target.environment) || !configured(target.environment)) {
      errors.push('unconfigured');
      continue;
    }
    const host = target.environment === 'production' ? 'api.push.apple.com' : 'api.sandbox.push.apple.com';
    const response = await fetch(`https://${host}/3/device/${target.token}`, {
      method: 'POST',
      signal: AbortSignal.timeout(5000),
      headers: {
        authorization: 'bearer ' + await providerJWT(target.environment),
        'apns-topic': 'com.arifbeyler.dayframe.push-type.widgets',
        'apns-push-type': 'widgets',
        'apns-priority': '5',
        'apns-collapse-id': 'latest-widget-gift',
        'apns-expiration': String(Math.floor(Date.now() / 1000) + 3600),
        'content-type': 'application/json',
      },
      body: JSON.stringify({ aps: { 'content-changed': true } }),
    });
    if (response.ok) accepted++;
    else {
      const data = await response.json().catch(() => ({}));
      errors.push(typeof data.reason === 'string' ? data.reason : String(response.status));
      if (data.reason === 'Unregistered' || data.reason === 'BadDeviceToken')
        await rpc<void>('clear_widget_push_token', { p_token: target.token }).catch(() => undefined);
    }
  }
  return json(errors.length ? 502 : 200, { accepted, errors });
}
Deno.serve(async request=>{
  if(request.method!=='POST') return json(405,{error:'method_not_allowed'});
  const secret=request.headers.get('x-worker-secret');
  if(!secret || secret.length!==64) return json(401,{error:'unauthorized'});
  try {
    if(!await rpc<boolean>('authorize_dm_dispatch',{presented:secret})) return json(401,{error:'unauthorized'});
    if(!configured('sandbox') && !configured('production')) return json(503,{error:'provider_unconfigured'});
    const body = await request.json().catch(() => ({}));
    if (body?.type === 'widget_gift') {
      if (typeof body.gift !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.gift)) return json(400, { error: 'invalid_gift' });
      return await wakeGiftWidgets(body.gift);
    }
    const batch=await rpc<Job[]>('claim_dm_push',{});
    // Bound APNs concurrency, keeping dispatch within the database lease.
    for(let i=0;i<batch.length;i+=4) await Promise.all(batch.slice(i,i+4).map(deliver));
    return json(200,{processed:batch.length});
  } catch { return json(503,{error:'dispatch_unavailable'}); }
});
