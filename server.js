const express=require('express'),helmet=require('helmet'),rateLimit=require('express-rate-limit'),crypto=require('node:crypto'),fs=require('node:fs/promises'),path=require('node:path');
const app=express(),PORT=Number(process.env.PORT||10000),ADMIN=process.env.ADMIN_PASSWORD,ENC=process.env.CONFIG_ENCRYPTION_KEY,SESSION=process.env.SESSION_SECRET,STORE=process.env.CONFIG_FILE||path.join('/var/data','provider.enc');
if(!ADMIN||ADMIN.length<20||!ENC||!/^[a-f0-9]{64}$/i.test(ENC)||!SESSION||SESSION.length<32){console.error('Missing/weak security environment variables');process.exit(1)}
app.disable('x-powered-by');app.set('trust proxy',1);app.use(helmet({contentSecurityPolicy:{directives:{defaultSrc:["'self'"],styleSrc:["'self'","'unsafe-inline'"],scriptSrc:["'self'"],imgSrc:["'self'","data:"],connectSrc:["'self'"]}}}));app.use(express.json({limit:'32kb'}));
const limiter=rateLimit({windowMs:60000,limit:60}),loginLimit=rateLimit({windowMs:900000,limit:8}),sessions=new Map(),key=Buffer.from(ENC,'hex');
const sign=x=>crypto.createHmac('sha256',SESSION).update(x).digest('hex'),cookie=req=>(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('iptv_session='))?.slice(13);
function auth(req){const raw=cookie(req);if(!raw)return false;const [id,mac]=raw.split('.');if(!id||!mac||!crypto.timingSafeEqual(Buffer.from(mac),Buffer.from(sign(id))))return false;const exp=sessions.get(id);if(!exp||exp<Date.now()){sessions.delete(id);return false}sessions.set(id,Date.now()+28800000);return true}
const guard=(req,res,next)=>auth(req)?next():res.status(401).json({error:'Authentication required'});
const equal=(a,b)=>{a=Buffer.from(String(a));b=Buffer.from(String(b));return a.length===b.length&&crypto.timingSafeEqual(a,b)};
async function save(c){const iv=crypto.randomBytes(12),ci=crypto.createCipheriv('aes-256-gcm',key,iv),data=Buffer.concat([ci.update(JSON.stringify(c)),ci.final()]);await fs.mkdir(path.dirname(STORE),{recursive:true});const tmp=STORE+'.tmp';await fs.writeFile(tmp,Buffer.concat([iv,ci.getAuthTag(),data]),{mode:0o600});await fs.rename(tmp,STORE)}
async function load(){try{const b=await fs.readFile(STORE),d=crypto.createDecipheriv('aes-256-gcm',key,b.subarray(0,12));d.setAuthTag(b.subarray(12,28));return JSON.parse(Buffer.concat([d.update(b.subarray(28)),d.final()]).toString())}catch(e){if(e.code==='ENOENT')return null;throw e}}
function host(v){const u=new URL(v);if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.search||u.hash||u.hostname==='localhost'||!u.hostname.includes('.'))throw Error('أدخل رابط السيرفر الأساسي فقط، دون بيانات الدخول أو مسار API.');return u.origin}
async function request(c,action,extra={}){const u=new URL('/player_api.php',c.host);u.searchParams.set('username',c.username);u.searchParams.set('password',c.password);if(action)u.searchParams.set('action',action);for(const [k,v] of Object.entries(extra))u.searchParams.set(k,String(v));const ac=new AbortController(),t=setTimeout(()=>ac.abort(),12000);try{const r=await fetch(u,{signal:ac.signal,headers:{'user-agent':'IPTV-Provider-Gateway/1.0','accept':'application/json'}});if(!r.ok)throw Error('HTTP '+r.status+' من المزود');if(!(r.headers.get('content-type')||'').includes('json'))throw Error('استجابة غير متوافقة مع Xtream');return await r.json()}finally{clearTimeout(t)}}
app.get('/healthz',(q,s)=>s.json({ok:true,service:'iptv-provider-gateway',version:'1.0.0'}));
app.post('/api/login',loginLimit,(q,s)=>{if(typeof q.body?.password!=='string'||!equal(q.body.password,ADMIN))return s.status(401).json({error:'كلمة المرور غير صحيحة'});const id=crypto.randomBytes(24).toString('hex');sessions.set(id,Date.now()+28800000);s.setHeader('Set-Cookie','iptv_session='+id+'.'+sign(id)+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=28800');s.json({ok:true})});
app.post('/api/logout',guard,(q,s)=>{const x=cookie(q);if(x)sessions.delete(x.split('.')[0]);s.setHeader('Set-Cookie','iptv_session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0');s.json({ok:true})});
app.get('/api/status',guard,async(q,s)=>{try{const c=await load();s.json({configured:!!c,host:c?.host||'',username:c?.username||'',passwordSaved:!!c?.password,lastUpdated:c?.updatedAt||null})}catch{s.status(500).json({error:'تعذر قراءة الإعدادات المشفرة'})}});
app.post('/api/provider',guard,limiter,async(q,s)=>{try{const c={host:host(q.body?.host||''),username:String(q.body?.username||'').trim(),password:String(q.body?.password||'')};if(!c.username||c.username.length>256||!c.password||c.password.length>512)return s.status(400).json({error:'أكمل بيانات الاشتراك'});const a=await request(c,'');if(!a||typeof a!=='object'||(!a.user_info&&!a.server_info))return s.status(400).json({error:'استجابة Xtream غير معروفة'});const status=String(a.user_info?.status||'Unknown');if(status.toLowerCase()!=='active')return s.status(400).json({error:'حالة الاشتراك: '+status+' — لم نحفظ البيانات'});await save({...c,updatedAt:new Date().toISOString()});s.json({ok:true,message:'تم التحقق وحفظ بيانات المزود مشفرة',account:{status,activeCons:a.user_info?.active_cons??null,maxConnections:a.user_info?.max_connections??null,expiresAt:a.user_info?.exp_date??null}})}catch(e){s.status(400).json({error:e.name==='AbortError'?'انتهت مهلة الاتصال':e.message||'فشل الاتصال'})}});
app.post('/api/test',guard,limiter,async(q,s)=>{try{const c=await load();if(!c)return s.status(400).json({error:'أضف بيانات المزود أولاً'});const a=await request(c,'');s.json({ok:true,status:a.user_info?.status||'Unknown',message:'الاتصال يعمل'})}catch(e){s.status(502).json({error:e.name==='AbortError'?'انتهت مهلة الاتصال':e.message})}});
app.get('/api/catalog/:kind',guard,limiter,async(q,s)=>{const map={live:['get_live_categories','get_live_streams'],movies:['get_vod_categories','get_vod_streams'],series:['get_series_categories','get_series']},m=map[q.params.kind];if(!m)return s.status(404).json({error:'نوع غير معروف'});try{const c=await load();if(!c)return s.status(400).json({error:'أضف بيانات المزود أولاً'});const [cats,items]=await Promise.all([request(c,m[0]),request(c,m[1])]);s.json({kind:q.params.kind,categories:Array.isArray(cats)?cats:[],count:Array.isArray(items)?items.length:0,items:Array.isArray(items)?items:[]})}catch(e){s.status(502).json({error:e.name==='AbortError'?'انتهت مهلة الاتصال':e.message})}});

const OUT_USER=process.env.OUTPUT_USERNAME,OUT_PASS=process.env.OUTPUT_PASSWORD,LAB_TOKEN=process.env.PLAYER_LAB_TOKEN;
if(!OUT_USER||!OUT_PASS){console.error('Missing output Xtream credentials');process.exit(1)}
const catalogCache=new Map(),idMap=new Map();
async function cachedAction(c,action,extra={}){const k=action+':'+JSON.stringify(extra),hit=catalogCache.get(k);if(hit&&hit.until>Date.now())return hit.data;const data=await request(c,action,extra);catalogCache.set(k,{data,until:Date.now()+60000});return data}

function labGuard(req,res,next){
 const supplied=Buffer.from(String(req.headers.authorization||''));
 const expected=Buffer.from('Bearer '+String(LAB_TOKEN||''));
 if(!LAB_TOKEN||supplied.length!==expected.length||!crypto.timingSafeEqual(supplied,expected))return res.status(401).json({error:'Player Lab authentication required'});
 next();
}
app.get('/lab/api/live/categories',labGuard,async(q,s)=>{
 try{const c=await load();if(!c)return s.status(503).json({error:'Provider not configured'});const rows=await cachedAction(c,'get_live_categories');return s.json(Array.isArray(rows)?rows:[])}
 catch(e){return s.status(502).json({error:e.name==='AbortError'?'Upstream timeout':'Provider catalogue error'})}
});
app.get('/lab/api/live/streams',labGuard,async(q,s)=>{
 try{
  const c=await load();if(!c)return s.status(503).json({error:'Provider not configured'});
  const [rows,cats]=await Promise.all([cachedAction(c,'get_live_streams'),cachedAction(c,'get_live_categories')]);
  const names=new Map((Array.isArray(cats)?cats:[]).map(x=>[String(x.category_id),String(x.category_name||'')]));
  return s.json((Array.isArray(rows)?rows:[]).map(x=>({...x,category_name:names.get(String(x.category_id))||''})));
 }catch(e){return s.status(502).json({error:e.name==='AbortError'?'Upstream timeout':'Provider catalogue error'})}
});
async function relayLabResource(req,res,resourcePath){
 try{
  const c=await load();if(!c)return res.status(503).end('Provider not configured');
  const base=new URL(c.host),url=new URL(resourcePath,base);
  if(url.origin!==base.origin)return res.status(400).end('Invalid provider path');
  const headers={};if(req.headers.range)headers.range=req.headers.range;
  const upstream=await fetch(url,{headers,redirect:'follow',signal:AbortSignal.timeout(30000)});
  res.status(upstream.status);
  for(const h of ['content-type','content-length','content-range','accept-ranges','cache-control']){
   const v=upstream.headers.get(h);if(v)res.setHeader(h,v);
  }
  const contentType=upstream.headers.get('content-type')||'';
  const playlist=/\.m3u8(?:$|[?#])/i.test(url.pathname)||/mpegurl/i.test(contentType);
  if(playlist&&upstream.ok){
   const body=await upstream.text(),finalUrl=new URL(upstream.url||url.href);
   const rewriteUri=raw=>{
    try{const absolute=new URL(raw,finalUrl);if(absolute.origin!==base.origin)return raw;return '/stream-segment?path='+encodeURIComponent(absolute.pathname+absolute.search)}
    catch{return raw}
   };
   const rewritten=body.split(/\r?\n/).map(line=>{
    const trimmed=line.trim();if(!trimmed)return line;
    if(trimmed.startsWith('#'))return line.replace(/URI="([^"]+)"/g,(_,uri)=>'URI="'+rewriteUri(uri)+'"');
    return rewriteUri(trimmed);
   }).join('\n');
   res.setHeader('Content-Type','application/vnd.apple.mpegurl');
   res.setHeader('Cache-Control','no-store');
   res.setHeader('Content-Length',Buffer.byteLength(rewritten));
   return res.end(rewritten);
  }
  if(!upstream.body)return res.end();
  return require('node:stream').Readable.fromWeb(upstream.body).pipe(res);
 }catch(e){if(!res.headersSent)return res.status(502).end(e.name==='AbortError'?'Upstream stream timeout':'Upstream stream error');return res.destroy(e)}
}
app.get('/lab/stream/:id.:ext',labGuard,async(q,s)=>{
 const id=String(q.params.id||''),ext=String(q.params.ext||'').toLowerCase();
 if(!/^\d+$/.test(id)||!['ts','m3u8'].includes(ext))return s.status(400).end('Invalid stream id or extension');
 const c=await load();if(!c)return s.status(503).end('Provider not configured');
 return relayLabResource(q,s,'/'+encodeURIComponent(c.username)+'/'+encodeURIComponent(c.password)+'/'+id+'.'+ext);
});
app.get('/lab/segment',labGuard,async(q,s)=>{
 const pathValue=typeof q.query.path==='string'?q.query.path:'';
 if(!pathValue.startsWith('/')||pathValue.startsWith('//')||pathValue.includes('\\'))return s.status(400).end('Invalid segment path');
 return relayLabResource(q,s,pathValue);
});

function outputAuth(q,s){if(q.query.username!==OUT_USER||q.query.password!==OUT_PASS){s.status(401).json({user_info:{auth:0,status:'Disabled'}});return false}return true}
app.get('/player_api.php',async(q,s)=>{if(!outputAuth(q,s))return;try{const c=await load();if(!c)return s.status(503).json({error:'Provider not configured'});const action=String(q.query.action||'');if(!action){const a=await request(c,'');return s.json({user_info:{username:OUT_USER,status:'Active',auth:1,exp_date:null,is_trial:'0',active_cons:'0',max_connections:'10'},server_info:{url:new URL(c.host).hostname,port:new URL(c.host).port||'443',https_port:'443',server_protocol:new URL(c.host).protocol.replace(':',''),timezone:'UTC'}})}const map={get_live_categories:'get_live_categories',get_live_streams:'get_live_streams',get_vod_categories:'get_vod_categories',get_vod_streams:'get_vod_streams',get_series_categories:'get_series_categories',get_series:'get_series'};if(map[action]){const data=await cachedAction(c,map[action]);return s.json(Array.isArray(data)?data:[])}if(action==='get_series_info'){const data=await request(c,'get_series_info',{series_id:q.query.series_id||''});return s.json(data)}if(action==='get_vod_info'){const data=await request(c,'get_vod_info',{vod_id:q.query.vod_id||''});return s.json(data)}return s.status(400).json({error:'Unsupported action'})}catch(e){return s.status(502).json({error:e.name==='AbortError'?'Upstream timeout':'Upstream API error'})}});
app.get('/get.php',async(q,s)=>{if(!outputAuth(q,s))return;try{const c=await load();if(!c)return s.status(503).end();const type=String(q.query.type||'m3u');const action=type==='series'?'get_series':type==='movie'?'get_vod_streams':'get_live_streams';const rows=await cachedAction(c,action);const kind=type==='series'?'series':type==='movie'?'movie':'live';let out='#EXTM3U\n';for(const x of (Array.isArray(rows)?rows:[])){const id=x.stream_id??x.series_id;if(id==null)continue;const name=String(x.name||x.title||'Channel').replace(/[\r\n]/g,' ');const group=String(x.category_name||'').replace(/[\r\n]/g,' ');out+='#EXTINF:-1 tvg-id="'+String(x.epg_channel_id||'')+'" tvg-name="'+name.replace(/"/g,'&quot;')+'" group-title="'+group.replace(/"/g,'&quot;')+'",'+name+'\n'+(kind==='live'?'/live/':'/'+kind+'/')+OUT_USER+'/'+OUT_PASS+'/'+id+'.'+(kind==='live'?'ts':'mp4')+'\n'}s.set('Content-Type','application/x-mpegURL; charset=utf-8');s.set('Cache-Control','private, max-age=60');return s.send(out)}catch(e){return s.status(502).end('Upstream error')}});
async function streamProxy(q,s,kind){if(q.params.user!==OUT_USER||q.params.pass!==OUT_PASS)return s.status(401).end();try{const c=await load();if(!c)return s.status(503).end();const id=q.params.id;if(!/^\\d+$/.test(id))return s.status(400).end();const ext=(q.params.ext|| (kind==='live'?'ts':'mp4')).replace(/[^a-z0-9]/gi,'');const sourcePath=kind==='live'?'/'+encodeURIComponent(c.username)+'/'+encodeURIComponent(c.password)+'/'+id+'.'+ext:'/'+kind+'/'+encodeURIComponent(c.username)+'/'+encodeURIComponent(c.password)+'/'+id+'.'+ext;const url=new URL(sourcePath,c.host);const headers={};if(q.headers.range)headers.range=q.headers.range;const r=await fetch(url,{headers,redirect:'follow',signal:AbortSignal.timeout(30000)});s.status(r.status);for(const h of ['content-type','content-length','content-range','accept-ranges','cache-control']){const v=r.headers.get(h);if(v)s.set(h,v)}if(!r.body)return s.end();const {Readable}=require('node:stream');Readable.fromWeb(r.body).pipe(s)}catch(e){if(!s.headersSent)s.status(502).end('Upstream stream error')}}
app.get('/live/:user/:pass/:id.:ext', (q,s)=>streamProxy(q,s,'live'));
app.get('/movie/:user/:pass/:id.:ext', (q,s)=>streamProxy(q,s,'movie'));
app.get('/series/:user/:pass/:id.:ext', (q,s)=>streamProxy(q,s,'series'));

app.use(express.static(path.join(__dirname,'public'),{etag:true,maxAge:'1h'}));app.get('*',(q,s)=>s.sendFile(path.join(__dirname,'public','index.html')));app.listen(PORT,'0.0.0.0',()=>console.log('Gateway listening on '+PORT));