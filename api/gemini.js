import {renderMarkdown} from '../lib/markdown.js';
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const json=(body,status=200)=>Response.json(body,{status,headers});
const MAX_ANSWER=24000;
export function extractAnswer(value){
  if(typeof value==='string')return value.trim();
  if(!value||typeof value!=='object'||value.status===false||value.success===false||value.error)return '';
  const candidates=value.candidates;
  if(Array.isArray(candidates)){
    const parts=candidates[0]?.content?.parts;
    if(Array.isArray(parts))return parts.filter(p=>typeof p?.text==='string'&&!p.thought).map(p=>p.text).join('\n').trim();
  }
  for(const key of ['resposta','response','answer','result','resultado','text','texto','content','data','message']){
    const v=value[key];
    if(typeof v==='string'&&v.trim())return v.trim();
    if(v&&typeof v==='object'){const nested=extractAnswer(v);if(nested)return nested;}
  }
  return '';
}
export default {async fetch(request){
  if(request.method!=='POST')return json({error:'Método inválido.'},405);
  const origin=request.headers.get('origin');
  if(origin&&origin!==new URL(request.url).origin)return json({error:'Origem não autorizada.'},403);
  if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'Solicitação inválida.'},400);
  const token=process.env.TOKITO_API_KEY?.trim();
  if(!token||token==='SEU_TOKEN'||token==='TOKITO_API_KEY')return json({error:'A chave da Tokito não está configurada no servidor.',code:'TOKITO_KEY_MISSING'},503);
  let question;
  try{
    const raw=await request.text();
    if(Buffer.byteLength(raw)>8192)return json({error:'Solicitação muito grande.'},413);
    question=JSON.parse(raw)?.question;
    if(typeof question!=='string'||!question.trim()||question.length>1000)return json({error:'Escreva uma pergunta de até 1000 caracteres.'},400);
  }catch{return json({error:'Solicitação inválida.'},400);}
  try{
    const endpoint=new URL('https://tokito-apis.com.br/api/gemini-pro?texto='+encodeURIComponent(question.trim())+'&apikey='+encodeURIComponent(token));
    const response=await fetch(endpoint,{method:'GET',headers:{Accept:'application/json, text/plain','User-Agent':'Kaly/2.3 (https://github.com/DiscNet/Kaly)'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(35000)});
    if(!response.ok){
      // Never log the URL, token, question or upstream response body.
      const challenge=response.headers.get('cf-mitigated')==='challenge';
      const edge=response.headers.get('x-vercel-mitigated')==='deny';
      const ray=response.headers.get('cf-ray')||'';
      const requestId=/^[a-f0-9]{8,32}(?:-[A-Z0-9]{3,8})?$/i.test(ray)?ray:null;
      console.warn('Tokito HTTP diagnostic:',JSON.stringify({status:response.status,challenge,edgeDenied:edge,requestId}));
      if(response.status===403&&(challenge||edge)){
        return json({error:'A proteção de acesso da Tokito recusou a requisição da Vercel (HTTP 403). Solicite a liberação ao provedor.',code:'TOKITO_EDGE_DENIED',upstreamStatus:403,...(requestId?{requestId}:{})},502);
      }
      const upstreamStatus=response.status;
      const code='TOKITO_HTTP_'+upstreamStatus;
      const messages={
        400:'A Tokito recusou os parâmetros da requisição.',
        401:'A Tokito recusou a autenticação. Verifique a chave configurada na Vercel.',
        403:'A Tokito negou o acesso. Verifique as permissões da chave e se o acesso pela Vercel é permitido.',
        404:'A rota Gemini da Tokito não foi encontrada.',
        429:'A Tokito atingiu o limite de solicitações. Tente novamente mais tarde.'
      };
      return json({error:(messages[upstreamStatus]||'A Tokito retornou um erro.')+' (HTTP '+upstreamStatus+')',code,upstreamStatus},upstreamStatus===429?429:502);
    }
    const raw=await response.text();
    if(raw.length>200000)return json({error:'A resposta excedeu o limite permitido.'},502);
    let value;
    try{value=JSON.parse(raw);}catch{if(!response.headers.get('content-type')?.includes('text/plain'))return json({error:'Resposta inesperada da API.'},502);value=raw;}
    if(value && typeof value==='object' && (value.status===false||value.success===false||value.error)){
      console.warn('Tokito returned an unsuccessful payload');
      return json({error:'A Tokito recusou a solicitação. Verifique a chave e a cota da API.',code:'TOKITO_REJECTED'},502);
    }
    const answer=extractAnswer(value);
    if(!answer)return json({error:'O Gemini não retornou uma resposta válida.'},502);
    const safeAnswer=answer.replaceAll(token,'[chave oculta]').slice(0,MAX_ANSWER);
    return json({answer:safeAnswer,answerHtml:renderMarkdown(safeAnswer)});
  }catch(error){
    const timeout=error?.name==='TimeoutError'||error?.name==='AbortError';
    console.warn('Tokito request failed:',timeout?'timeout':'network_or_redirect');
    return json({error:timeout?'A Tokito excedeu o tempo limite.':'Não foi possível acessar a Tokito a partir da Vercel (rede ou redirecionamento).',code:timeout?'TOKITO_TIMEOUT':'TOKITO_NETWORK'},timeout?504:502);
  }
}};
