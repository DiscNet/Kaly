import test from 'node:test';
import assert from 'node:assert/strict';
import handler,{extractAnswer} from '../api/gemini.js';
test('recognizes common answer shapes',()=>{assert.equal(extractAnswer({resultado:{resposta:'Olá'}}),'Olá');assert.equal(extractAnswer({candidates:[{content:{parts:[{text:'Olá'}]}}]}),'Olá');assert.equal(extractAnswer({success:false,message:'invalid key'}),'');});
test('rejects foreign origins',async()=>{const response=await handler.fetch(new Request('https://kaly.example/api/gemini',{method:'POST',headers:{Origin:'https://other.example','Content-Type':'application/json'},body:'{}'}));assert.equal(response.status,403);});
test('key is server only and query is encoded',async t=>{const original=process.env.TOKITO_API_KEY;process.env.TOKITO_API_KEY='test-secret';t.after(()=>{if(original===undefined)delete process.env.TOKITO_API_KEY;else process.env.TOKITO_API_KEY=original;});t.mock.method(globalThis,'fetch',async url=>{assert.equal(url.origin,'https://tokito-apis.com.br');assert.equal(url.pathname,'/api/gemini-pro');assert.equal(url.searchParams.get('texto'),'Olá & tudo bem?');assert.equal(url.searchParams.get('apikey'),'test-secret');return Response.json({resultado:'Tudo bem!'});});const response=await handler.fetch(new Request('https://kaly.example/api/gemini',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:'Olá & tudo bem?'})}));assert.equal(response.status,200);assert.deepEqual(await response.json(),{answer:'Tudo bem!',answerHtml:'<p>Tudo bem!</p>\n'});});

test('accepts the actual Tokito response shape',()=>{assert.equal(extractAnswer({status:true,provedor:'TOKITO APIS',author:'Dylan Modz',resposta:'Resposta de teste',timestamp:'2026-12-04T17:14:25.150Z',response_time:'1043ms'}),'Resposta de teste');});
test('uses percent encoding, trims token and reports upstream status safely',async t=>{
 const original=process.env.TOKITO_API_KEY;
 process.env.TOKITO_API_KEY=' test-secret ';
 t.after(()=>{if(original===undefined)delete process.env.TOKITO_API_KEY;else process.env.TOKITO_API_KEY=original;});
 t.mock.method(globalThis,'fetch',async url=>{
   assert.equal(url.href,'https://tokito-apis.com.br/api/gemini-pro?texto=Seu%20texto%20aqui&apikey=test-secret');
   return new Response('secret: test-secret',{status:403});
 });
 const response=await handler.fetch(new Request('https://kaly.example/api/gemini',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:'Seu texto aqui'})}));
 assert.equal(response.status,502);
 const body=await response.json();
 assert.equal(body.code,'TOKITO_HTTP_403');
 assert.equal(body.upstreamStatus,403);
 assert.ok(!JSON.stringify(body).includes('test-secret'));
});

test('identifies an explicit edge challenge without exposing the token',async t=>{
 const original=process.env.TOKITO_API_KEY;
 process.env.TOKITO_API_KEY='test-secret';
 t.after(()=>{if(original===undefined)delete process.env.TOKITO_API_KEY;else process.env.TOKITO_API_KEY=original;});
 t.mock.method(globalThis,'fetch',async (url,options)=>{
   assert.match(options.headers['User-Agent'],/^Kaly\//);
   return new Response('denied',{status:403,headers:{'cf-mitigated':'challenge','cf-ray':'1234567890abcdef-GRU'}});
 });
 const response=await handler.fetch(new Request('https://kaly.example/api/gemini',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:'Olá'})}));
 const body=await response.json();
 assert.equal(body.code,'TOKITO_EDGE_DENIED');
 assert.equal(body.requestId,'1234567890abcdef-GRU');
 assert.ok(!JSON.stringify(body).includes('test-secret'));
});

test('formats actual response field in the API before returning it',async t=>{
 const original=process.env.TOKITO_API_KEY;process.env.TOKITO_API_KEY='test-secret';
 t.after(()=>{if(original===undefined)delete process.env.TOKITO_API_KEY;else process.env.TOKITO_API_KEY=original;});
 const markdown='**Título**\n\n### Subtítulo\n\n1. **Primeiro**\n2. Segundo\n\n- Item\n\n<script>alert(1)</script>\n\n![Imagem](https://example.com/tracker.png)';
 t.mock.method(globalThis,'fetch',async ()=>Response.json({status:true,provedor:'TOKITO APIS',resposta:markdown}));
 const response=await handler.fetch(new Request('https://kaly.example/api/gemini',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:'Explique um conceito'})}));
 assert.equal(response.status,200);
 const body=await response.json();
 assert.equal(body.answer,markdown);
 assert.match(body.answerHtml,/<strong>Título<\/strong>/);
 assert.match(body.answerHtml,/<h3>Subtítulo<\/h3>/);
 assert.match(body.answerHtml,/<ol>/);assert.match(body.answerHtml,/<ul>/);
 assert.doesNotMatch(body.answerHtml,/<script\b/i);
 assert.doesNotMatch(body.answerHtml,/<img\b/i);
});
