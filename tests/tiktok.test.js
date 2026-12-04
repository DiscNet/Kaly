import test from 'node:test';
import assert from 'node:assert/strict';
import {postUrl,searchResults,downloadLink,handle} from '../lib/tiktok.js';
test('normalizes only TikTok post URLs',()=>{assert.equal(postUrl('https://www.tiktok.com/@abc/video/123?share=x'),'https://www.tiktok.com/@abc/video/123');assert.equal(postUrl('https://evil.test/@abc/video/123'),null);});
test('normalizes search rows without exposing secrets',()=>{assert.deepEqual(searchResults({status:true,resultado:[{title:'Teste',author:{unique_id:'abc'},id:'123'}]},'secret'),[{title:'Teste',author:'abc',url:'https://www.tiktok.com/@abc/video/123'}]);});
test('download only uses explicit download fields from expected CDN',()=>{assert.equal(downloadLink({download_url:'https://v.tiktokcdn.com/file.mp4'},'secret'),'https://v.tiktokcdn.com/file.mp4');assert.equal(downloadLink({play:'https://v.tiktokcdn.com/file.mp4'},'secret'),null);assert.equal(downloadLink({download_url:'https://evil.test/video.mp4'},'secret'),null);});
test('calls provided routes with token server-side',async t=>{
 const original=process.env.TOKITO_API_KEY;process.env.TOKITO_API_KEY='test-secret';t.after(()=>{if(original===undefined)delete process.env.TOKITO_API_KEY;else process.env.TOKITO_API_KEY=original;});
 t.mock.method(globalThis,'fetch',async u=>{assert.equal(u.pathname,'/api/tiktok-search');assert.equal(u.searchParams.get('query'),'Teste & vídeo');assert.equal(u.searchParams.get('apikey'),'test-secret');return Response.json({data:[]});});
 const res=await handle(new Request('https://kaly.example/api/tiktok-search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query:'Teste & vídeo'})}),'search');assert.equal(res.status,200);assert.deepEqual(await res.json(),{results:[]});
});

test('recognizes documented Tokito arquivo response and validates its destination',()=>{
 const payload={arquivo:'https://tokito-apis.com.br/uploads/executions/test-123.mp4',tipo:'video/mp4',tamanho:585391};
 assert.equal(downloadLink(payload,'test-secret'),payload.arquivo);
 for(const bad of [{arquivo:'https://evil.test/uploads/executions/test.mp4'},{arquivo:'https://tokito-apis.com.br/other.mp4'},{arquivo:payload.arquivo+'?apikey=test-secret'},{tipo:'text/html'},{tamanho:0},{downloadable:false}]){
   if(bad.downloadable===false)assert.throws(()=>downloadLink({...payload,...bad},'test-secret'));
   else assert.equal(downloadLink({...payload,...bad},'test-secret'),null);
 }
});
test('video endpoint accepts the documented response',async t=>{
 const original=process.env.TOKITO_API_KEY;process.env.TOKITO_API_KEY='test-secret';
 t.after(()=>{if(original===undefined)delete process.env.TOKITO_API_KEY;else process.env.TOKITO_API_KEY=original;});
 const file='https://tokito-apis.com.br/uploads/executions/test-123.mp4';
 t.mock.method(globalThis,'fetch',async u=>{
   assert.equal(u.pathname,'/api/tiktok-video');
   assert.equal(u.searchParams.get('url'),'https://www.tiktok.com/@example/video/123');
   assert.equal(u.searchParams.get('apikey'),'test-secret');
   return Response.json({arquivo:file,tipo:'video/mp4',tamanho:585391});
 });
 const response=await handle(new Request('https://kaly.example/api/tiktok-video',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:'https://www.tiktok.com/@example/video/123',authorized:true})}),'video');
 assert.equal(response.status,200);assert.deepEqual(await response.json(),{url:file});
});
test('distinguishes invalid JSON from network failure',async t=>{
 const original=process.env.TOKITO_API_KEY;process.env.TOKITO_API_KEY='test-secret';
 t.after(()=>{if(original===undefined)delete process.env.TOKITO_API_KEY;else process.env.TOKITO_API_KEY=original;});
 t.mock.method(globalThis,'fetch',async ()=>new Response('<html>Unexpected</html>',{status:200}));
 const response=await handle(new Request('https://kaly.example/api/tiktok-video',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:'https://www.tiktok.com/@example/video/123',authorized:true})}),'video');
 assert.equal(response.status,502);assert.equal((await response.json()).code,'TOKITO_INVALID_JSON');
});
