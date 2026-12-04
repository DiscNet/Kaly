import test from 'node:test';
import assert from 'node:assert/strict';
import {parseVideo,handleVideo} from '../lib/tikwm.js';
const video={code:0,data:{id:'123',title:'Teste',wmplay:'/video/media/wmplay/123.mp4',wm_size:1234}};
const req=(action='prepare',authorized=true)=>new Request('https://kaly.example/api/tiktok-video',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:'https://www.tiktok.com/@abc/video/123',authorized,action})});
test('uses watermarked media only',()=>{
 assert.equal(parseVideo(video).url,'https://www.tikwm.com/video/media/wmplay/123.mp4');
 assert.equal(parseVideo({code:0,data:{play:'/video/media/play/123.mp4'}}),null);
 assert.equal(parseVideo({code:0,data:{...video.data,wmplay:'https://evil.test/file.mp4'}}),null);
 assert.equal(parseVideo({code:0,data:{...video.data,downloadable:false}}),null);
});
test('prepares video without Tokito token',async t=>{
 t.mock.method(globalThis,'fetch',async (url,options)=>{assert.equal(url,'https://www.tikwm.com/api/');assert.equal(options.body.get('url'),'https://www.tiktok.com/@abc/video/123');return Response.json(video);});
 const res=await handleVideo(req());assert.equal(res.status,200);assert.equal((await res.json()).filename,'kaly-tiktok-123.mp4');
});
test('download streams accepted media and rejects unauthorized requests',async t=>{
 t.mock.method(globalThis,'fetch',async url=>url.endsWith('/api/')?Response.json(video):new Response(new Uint8Array([1,2,3]),{headers:{'Content-Type':'video/mp4'}}));
 assert.equal((await handleVideo(req('download',false))).status,400);
 const response=await handleVideo(req('download'));assert.equal(response.status,200);assert.match(response.headers.get('content-disposition'),/attachment/);assert.deepEqual(new Uint8Array(await response.arrayBuffer()),new Uint8Array([1,2,3]));
});
