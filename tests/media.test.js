import test from 'node:test';
import assert from 'node:assert/strict';
import {videoId,validateFormat,chooseTracks,payload} from '../lib/media.js';
test('normalizes YouTube links only',()=>{assert.equal(videoId('https://youtu.be/abcdefghijk'),'abcdefghijk');assert.equal(videoId('https://www.youtube.com/watch?v=abcdefghijk'),'abcdefghijk');assert.throws(()=>videoId('https://evil.example/watch?v=abcdefghijk'));assert.throws(()=>videoId('https://youtube.com@evil.example/watch?v=abcdefghijk'));});
test('formats validated',()=>{validateFormat('audio','192');validateFormat('video','1080');assert.throws(()=>validateFormat('video','9999'));});
test('chooses available non-DRM tracks',()=>{const video={has_video:true,has_audio:true,height:360,mime_type:'video/mp4',bitrate:1000};assert.equal(chooseTracks({streaming_data:{formats:[video]}},'video','720').combined,video);assert.throws(()=>chooseTracks({streaming_data:{formats:[{...video,drm_families:['test']}]}},'video','720'));});
test('requires authorization',async()=>{await assert.rejects(payload(new Request('https://kaly.example/api/download',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})));});
