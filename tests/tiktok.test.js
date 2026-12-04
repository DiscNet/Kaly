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
