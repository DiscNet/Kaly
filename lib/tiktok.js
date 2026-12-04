const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
export const json=(body,status=200)=>Response.json(body,{status,headers});
const canonicalHosts=new Set(['tiktok.com','www.tiktok.com','m.tiktok.com','vm.tiktok.com','vt.tiktok.com']);
function https(raw){
  try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u:null;}catch{return null;}
}
export function postUrl(raw){
  const u=typeof raw==='string'&&raw.length<=2048?https(raw):null;
  if(!u||!canonicalHosts.has(u.hostname))return null;
  if(/^\/@[\w.-]+\/video\/\d+\/?$/.test(u.pathname))return 'https://www.tiktok.com'+u.pathname.replace(/\/$/,'');
  if((u.hostname==='vm.tiktok.com'||u.hostname==='vt.tiktok.com')&&/^\/[A-Za-z0-9]+\/?$/.test(u.pathname))return u.origin+u.pathname;
  if(u.hostname==='www.tiktok.com'&&/^\/t\/[A-Za-z0-9]+\/?$/.test(u.pathname))return u.origin+u.pathname;
  return null;
}
function clean(v,max=200){return typeof v==='string'?v.trim().slice(0,max):'';}
function safeText(value,token,max=200){return clean(value,max).replaceAll(token,'[chave oculta]');}
export function searchResults(body,token){
  if(body?.status===false||body?.success===false||body?.error)throw Error('rejected');
  let rows;
  let recognized=false;
  const queue=[body];
  for(let i=0;i<queue.length&&i<30;i++){
    const obj=queue[i];
    if(Array.isArray(obj)){rows=obj;recognized=true;break;}
    if(obj&&typeof obj==='object'){
      for(const key of ['videos','results','result','resultado','data','resposta','items','aweme_list'])if(obj[key]&&typeof obj[key]==='object')queue.push(obj[key]);
    }
  }
  if(!recognized)throw Error('unknown_schema');
  return rows.slice(0,30).flatMap(row=>{
    const item=row?.aweme_info||row?.video_info||row;
    if(!item||typeof item!=='object'||item.private===true||item.is_private===true||item.age_restricted===true||item.is_adult===true) return [];
    const author=item.author;
    const handle=clean(typeof author==='object'?(author.unique_id||author.uniqueId||author.username):author||item.username,80).replace(/^@/,'');
    const id=item.aweme_id||item.video_id||item.id;
    const constructed=typeof id==='string'&&/^\d+$/.test(id)&&/^[\w.-]+$/.test(handle)?'https://www.tiktok.com/@'+handle+'/video/'+id:'';
    const url=[item.share_url,item.shareUrl,item.url,item.link,item.video_url,constructed].map(postUrl).find(Boolean);
    if(!url||url.includes(token))return [];
    return [{title:safeText(item.title||item.desc||item.description||item.caption,token,280)||'Vídeo do TikTok',author:safeText(typeof author==='object'?(author.nickname||handle):handle,token,80),url}];
  });
}
export function downloadLink(body,token){
  if(body?.status===false||body?.success===false||body?.error)throw Error('rejected');
  const queue=[body];
  for(let i=0;i<queue.length&&i<30;i++){
    const obj=queue[i];
    if(!obj||typeof obj!=='object')continue;
    // Do not use watermark-removal fields or undocumented playback-only URLs.
    if(obj.downloadable===false||obj.allow_download===false||obj.is_private===true||obj.age_restricted===true||obj.is_adult===true)throw Error('restricted');
    // Documented Tokito response: arquivo, tipo and tamanho.
    const file=typeof obj.arquivo==='string'?https(obj.arquivo):null;
    if(file && file.hostname==='tokito-apis.com.br' &&
        /^\/uploads\/executions\/[A-Za-z0-9_-]+\.mp4$/i.test(file.pathname) &&
        !file.search && !file.hash && !file.href.includes(token) &&
        obj.tipo==='video/mp4' &&
        Number.isSafeInteger(obj.tamanho) && obj.tamanho>0 &&
        obj.tamanho<=150*1024*1024){
      return file.href;
    }
    for(const key of ['download_url','downloadUrl','download','download_link','downloadLink']){
      const raw=obj[key];
      const u=typeof raw==='string'?https(raw):null;
      if(u&&['tiktokcdn.com','tiktokcdn-us.com','tiktokv.com'].some(host=>u.hostname===host||u.hostname.endsWith('.'+host))&&!u.href.includes(token)&&!u.searchParams.has('apikey'))return u.href;
    }
    for(const key of ['data','result','resultado','resposta','video'])if(obj[key]&&typeof obj[key]==='object')queue.push(obj[key]);
  }
  return null;
}
// Keep binary responses below the conservative Vercel response size budget.
const DIRECT_LIMIT=4*1024*1024;
const JSON_LIMIT=1000000;
async function readBounded(response,limit){
  const declared=Number(response.headers.get('content-length'));
  if(declared>limit){await response.body?.cancel();throw Error('too_large');}
  if(!response.body)return Buffer.alloc(0);
  const reader=response.body.getReader(),chunks=[];
  let size=0;
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>limit){await reader.cancel();throw Error('too_large');}
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks,size);
  }finally{reader.releaseLock();}
}
function isMp4(bytes){
  return bytes.length>=16 && bytes.toString('ascii',4,8)==='ftyp' &&
    bytes.readUInt32BE(0)>=16 && bytes.readUInt32BE(0)<=bytes.length;
}
export async function handle(request,kind){
  if(request.method!=='POST')return json({error:'Método inválido.'},405);
  const origin=request.headers.get('origin');
  if(origin&&origin!==new URL(request.url).origin)return json({error:'Origem não autorizada.'},403);
  if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'Solicitação inválida.'},400);
  const token=process.env.TOKITO_API_KEY?.trim();
  if(!token||token==='SEU_TOKEN'||token==='TOKITO_API_KEY')return json({error:'A chave da Tokito não foi configurada.'},503);
  let data;
  try{const raw=await request.text();if(Buffer.byteLength(raw)>8192)return json({error:'Solicitação muito grande.'},413);data=JSON.parse(raw);}catch{return json({error:'Solicitação inválida.'},400);}
  const isSearch=kind==='search';
  const query=isSearch?clean(data?.query,151):postUrl(data?.url);
  if(!query||(isSearch&&query.length>150))return json({error:isSearch?'Informe um termo de até 150 caracteres.':'Informe um link válido de vídeo do TikTok.'},400);
  if(!isSearch&&data?.authorized!==true)return json({error:'Confirme a autorização de download.'},400);
  const endpoint=new URL('https://tokito-apis.com.br/api/'+(isSearch?'tiktok-search':'tiktok-video'));
  endpoint.searchParams.set(isSearch?'query':'url',query);
  endpoint.searchParams.set('apikey',token);
  try{
    const res=await fetch(endpoint,{headers:{Accept:isSearch?'application/json':'application/json, video/mp4, application/octet-stream','User-Agent':'Kaly/3.4.2 (https://github.com/DiscNet/Kaly)'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(35000)});
    if(!res.ok){
      console.warn('Tokito TikTok HTTP',kind,res.status);
      return json({error:'A Tokito recusou a solicitação (HTTP '+res.status+').',upstreamStatus:res.status},res.status===429?429:502);
    }
    const mime=(res.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
    const bytes=await readBounded(res,isSearch?JSON_LIMIT:DIRECT_LIMIT);
    if(!isSearch&&isMp4(bytes)){
      if(mime==='text/html')return json({error:'Tipo de arquivo incompatível.',code:'TOKITO_FILE_TYPE'},502);
      return new Response(bytes,{headers:{...headers,'Content-Type':'video/mp4','Content-Disposition':'attachment; filename="kaly-tiktok.mp4"','Content-Length':String(bytes.length)}});
    }
    if(bytes.length>JSON_LIMIT)return json({error:'Resposta JSON muito grande.',code:'TOKITO_TOO_LARGE'},502);
    const raw=bytes.toString('utf8').replace(/^\uFEFF/,'').trim();
    let body;
    try{body=JSON.parse(raw);}catch{
      const category=mime==='text/html'||/^\s*<(?:!doctype|html|head|body)\b/i.test(raw)?'html':mime==='video/mp4'||mime==='application/octet-stream'?'invalid_media':'non_json';
      console.warn('Tokito TikTok unexpected response',kind,res.status,category);
      return json({error:category==='html'?'A Tokito retornou uma página HTML em vez do arquivo (HTTP '+res.status+').':category==='invalid_media'?'A Tokito retornou um arquivo que não foi reconhecido como MP4.':'A Tokito retornou uma resposta que não é JSON nem MP4 (HTTP '+res.status+').',code:'TOKITO_INVALID_JSON',responseType:category},502);
    }
    if(isSearch)return json({results:searchResults(body,token)});
    const url=downloadLink(body,token);
    if(!url)return json({error:'A Tokito não retornou um link de download compatível e autorizado.',code:'TOKITO_DOWNLOAD_SCHEMA'},422);
    return json({url});
  }catch(e){
    const category=['unknown_schema','restricted','rejected','too_large'].includes(e?.message)?e.message:['TimeoutError','AbortError'].includes(e?.name)?'timeout':'network';
    console.warn('Tokito TikTok failure',kind,category);
    return json({error:category==='too_large'?'A resposta direta excede o limite de tamanho (4 MiB para vídeos).':category==='unknown_schema'?'Formato da resposta da pesquisa ainda não reconhecido.':category==='restricted'?'Download não autorizado para este vídeo.':category==='rejected'?'A Tokito recusou a solicitação.':category==='timeout'?'A Tokito excedeu o tempo limite.':'Falha de comunicação entre a Vercel e a Tokito.',code:'TOKITO_'+category.toUpperCase()},category==='too_large'?413:502);
  }
}
