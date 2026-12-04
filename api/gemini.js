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
  const token=process.env.TOKITO_API_KEY;
  if(!token)return json({error:'Assistente temporariamente indisponível.'},503);
  let question;
  try{
    const raw=await request.text();
    if(Buffer.byteLength(raw)>8192)return json({error:'Solicitação muito grande.'},413);
    question=JSON.parse(raw)?.question;
    if(typeof question!=='string'||!question.trim()||question.length>1000)return json({error:'Escreva uma pergunta de até 1000 caracteres.'},400);
  }catch{return json({error:'Solicitação inválida.'},400);}
  try{
    const endpoint=new URL('https://tokito-apis.com.br/api/gemini-pro');
    endpoint.searchParams.set('texto',question.trim());
    endpoint.searchParams.set('apikey',token);
    const response=await fetch(endpoint,{method:'GET',headers:{Accept:'application/json, text/plain'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(35000)});
    if(response.status===429)return json({error:'Limite de solicitações atingido. Tente novamente mais tarde.'},429);
    if(!response.ok)return json({error:'O Gemini está temporariamente indisponível.'},502);
    const raw=await response.text();
    if(raw.length>200000)return json({error:'A resposta excedeu o limite permitido.'},502);
    let value;
    try{value=JSON.parse(raw);}catch{if(!response.headers.get('content-type')?.includes('text/plain'))return json({error:'Resposta inesperada da API.'},502);value=raw;}
    const answer=extractAnswer(value);
    if(!answer)return json({error:'O Gemini não retornou uma resposta válida.'},502);
    return json({answer:answer.replaceAll(token,'[chave oculta]').slice(0,MAX_ANSWER)});
  }catch{return json({error:'Não foi possível acessar o Gemini. Tente novamente.'},502);}
}};
