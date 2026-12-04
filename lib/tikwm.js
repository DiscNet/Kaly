import {postUrl,json} from './tiktok.js';
const ROOT='https://www.tikwm.com';
const MAX=50*1024*1024;
const HEADERS={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
function mediaUrl(raw,cdn=false){
  try{
    if(typeof raw!=='string'||raw.length>4096)return null;
    const input=raw.trim();
    // A double slash on TikWM's relative media paths is not a hostname.
    const normalized=input.replace(/^\/{2,}(?=video\/media\/wmplay\/)/,'/');
    const u=new URL(normalized,ROOT);
    if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash)return null;
    const path=u.pathname.replace(/\/{2,}/g,'/');
    if(['www.tikwm.com','tikwm.com'].includes(u.hostname)&&/^\/video\/media\/wmplay\/[A-Za-z0-9_-]+\.mp4$/i.test(path)){
      u.pathname=path;return u.href;
    }
    if(cdn&&['tiktokcdn.com','tiktokcdn-us.com','tiktokv.com'].some(host=>u.hostname===host||u.hostname.endsWith('.'+host))&&(/^\/video\//.test(path)||/\.mp4$/i.test(path)))return u.href;
  }catch{}
  return null;
}
function classifyVideo(body){
  const d=body?.data;
  if(body?.code!==0&&body?.code!=='0'){
    const code=typeof body?.code==='number'&&Number.isSafeInteger(body.code)?body.code:typeof body?.code==='string'&&/^-?\d{1,8}$/.test(body.code)?Number(body.code):null;
    // Classify the provider message but never expose raw provider text or URLs.
    const msg=typeof body?.msg==='string'?body.msg.toLowerCase():'';
    if(/rate limit|too many|frequency|limit exceeded/.test(msg)||code===429)return {error:'O TikWM atingiu o limite de requisições. Tente novamente mais tarde.',status:429,code:'TIKWM_RATE_LIMIT'};
    return {error:'O TikWM recusou a solicitação'+(code!==null?' (código '+code+')':'')+'.',status:422,code:'TIKWM_REJECTED'};
  }
  if(!d||typeof d!=='object')return {error:'O TikWM não retornou dados do vídeo.',status:502,code:'TIKWM_MISSING_DATA'};
  if(d.is_private===true||d.private===true||d.age_restricted===true||d.is_adult===true||d.downloadable===false||d.allow_download===false)return {error:'O provedor informou uma restrição de acesso ou download.',status:403,code:'TIKWM_RESTRICTED'};
  if(Array.isArray(d.images)&&d.images.length)return {error:'Esta publicação é um álbum de fotos, não um vídeo MP4.',status:422,code:'TIKWM_PHOTO'};
  const url=mediaUrl(d.wmplay,true);
  if(!url)return {error:typeof d.wmplay==='string'&&d.wmplay.trim()?'O TikWM retornou um endereço de vídeo não reconhecido.':'O TikWM não disponibilizou a versão do vídeo com marca d’água.',status:422,code:'TIKWM_MEDIA_UNAVAILABLE'};
  const size=Number(d.wm_size);
  if(Number.isFinite(size)&&size>MAX)return {error:'O vídeo ultrapassa o limite de 50 MiB.',status:413,code:'TIKWM_TOO_LARGE'};
  return {video:{url,title:typeof d.title==='string'?d.title.slice(0,280):'Vídeo do TikTok',author:typeof d.author?.nickname==='string'?d.author.nickname.slice(0,80):'',filename:'kaly-tiktok-'+(/^\d+$/.test(String(d.id))?String(d.id):'video')+'.mp4'}};
}
export function parseVideo(body){return classifyVideo(body).video||null;}
async function resolveVideo(url){
  const response=await fetch(ROOT+'/api/',{method:'POST',headers:{Accept:'application/json','Content-Type':'application/x-www-form-urlencoded','User-Agent':'Kaly/3.5.1 (https://github.com/DiscNet/Kaly)'},body:new URLSearchParams({url,web:'1'}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
  if(!response.ok)return {error:'TikWM retornou HTTP '+response.status+'.',status:response.status===429?429:502,code:'TIKWM_HTTP_'+response.status};
  let body;
  try{body=await response.json();}catch{return {error:'O TikWM retornou uma resposta que não é JSON.',status:502,code:'TIKWM_INVALID_JSON'};}
  return classifyVideo(body);
}
async function fileResponse(video){
  let url=video.url;
  const signal=AbortSignal.timeout(35000);
  for(let i=0;i<4;i++){
    const res=await fetch(url,{redirect:'manual',cache:'no-store',signal,headers:{Accept:'video/mp4, application/octet-stream'}});
    if([301,302,303,307,308].includes(res.status)){
      const location=res.headers.get('location');
      await res.body?.cancel();
      const next=location?mediaUrl(new URL(location,url).href,true):null;
      if(!next)return json({error:'Destino de vídeo não compatível.'},502);
      url=next;continue;
    }
    const mime=(res.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
    const length=Number(res.headers.get('content-length'));
    if(!res.ok||!res.body||!['video/mp4','application/octet-stream'].includes(mime)||length>MAX){
      await res.body?.cancel();
      return json({error:length>MAX?'Vídeo maior que 50 MiB.':'Não foi possível obter o arquivo MP4.'},length>MAX?413:502);
    }
    const reader=res.body.getReader();
    let total=0;
    const stream=new ReadableStream({
      async pull(controller){
        try{
          const {done,value}=await reader.read();
          if(done){controller.close();return;}
          total+=value.byteLength;
          if(total>MAX){await reader.cancel();controller.error(new Error('Arquivo muito grande.'));return;}
          controller.enqueue(value);
        }catch(e){controller.error(e);}
      },
      cancel(){return reader.cancel();}
    });
    return new Response(stream,{headers:{...HEADERS,'Content-Type':'video/mp4','Content-Disposition':'attachment; filename="'+video.filename+'"'}});
  }
  return json({error:'Redirecionamentos excessivos no provedor.'},502);
}
export async function handleVideo(request){
  if(request.method!=='POST')return json({error:'Método inválido.'},405);
  const origin=request.headers.get('origin');
  if(origin&&origin!==new URL(request.url).origin)return json({error:'Origem não autorizada.'},403);
  if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'Solicitação inválida.'},400);
  let data;
  try{const raw=await request.text();if(Buffer.byteLength(raw)>8192)return json({error:'Solicitação muito grande.'},413);data=JSON.parse(raw);}catch{return json({error:'Solicitação inválida.'},400);}
  const url=postUrl(data?.url);
  if(!url)return json({error:'Informe um link válido de vídeo do TikTok.'},400);
  if(data.action!==undefined&&!['prepare','download'].includes(data.action))return json({error:'Ação inválida.'},400);
  try{
    const result=await resolveVideo(url);
    if(result.error){console.warn('TikWM diagnostic',result.code);return json({error:result.error,code:result.code},result.status);}
    if(data.action==='download')return await fileResponse(result.video);
    return json(result.video);
  }catch(e){
    const timeout=['TimeoutError','AbortError'].includes(e?.name);
    return json({error:timeout?'O TikWM excedeu o tempo limite.':'Não foi possível acessar ou interpretar a resposta do TikWM.'},timeout?504:502);
  }
}
