import { Innertube } from 'youtubei.js';
import ffmpeg from 'ffmpeg-static';
import { access, mkdtemp, rm, stat, open } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const MAX = 150 * 1024 * 1024;
const MAX_DURATION = 1800;
let session;
export class MediaError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
export function videoId(raw) {
  try {
    if (typeof raw !== 'string' || raw.length > 2048) throw Error();
    const u = new URL(raw.trim());
    if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password || u.port) throw Error();
    const parts = u.pathname.split('/').filter(Boolean);
    let id;
    if (u.hostname === 'youtu.be' && parts.length === 1) id = parts[0];
    else if (['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com'].includes(u.hostname)) {
      if (u.pathname === '/watch') id = u.searchParams.get('v');
      else if (parts.length === 2 && ['shorts','live'].includes(parts[0])) id = parts[1];
    }
    if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) throw Error();
    return id;
  } catch { throw new MediaError('Cole o link de um único vídeo do YouTube.'); }
}
const jsonHeaders = {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
export function json(data,status=200){ return Response.json(data,{status,headers:jsonHeaders}); }
export function errorResponse(e){
  if (e instanceof MediaError) return json({error:e.message},e.status);
  console.error('Kaly:', e?.name, e?.message?.slice(0,150));
  return json({error:'Não foi possível processar este conteúdo. O YouTube ou a plataforma pode estar indisponível.'},502);
}
export async function payload(req){
  if (req.method !== 'POST') throw new MediaError('Método inválido.',405);
  if (req.headers.get('origin') && req.headers.get('origin') !== new URL(req.url).origin) throw new MediaError('Origem não autorizada.',403);
  if (!req.headers.get('content-type')?.startsWith('application/json')) throw new MediaError('Solicitação inválida.');
  const raw = await req.text();
  if (Buffer.byteLength(raw)>4096) throw new MediaError('Solicitação muito grande.',413);
  let data;
  try {data=JSON.parse(raw);} catch {throw new MediaError('Solicitação inválida.');}
  if (!data || data.authorized !== true) throw new MediaError('Confirme que possui autorização para baixar o conteúdo.');
  return {...data,id:videoId(data.url)};
}
async function yt(){
  if (!session) session=Innertube.create().catch(e=>{session=undefined;throw e;});
  return session;
}
export async function getMedia(id){
  const client=await yt();
  const info=await client.getInfo(id);
  const b=info.basic_info;
  if (info.playability_status?.status !== 'OK' || !b || b.is_private || b.is_family_safe !== true || b.has_ypc_metadata) {
    throw new MediaError('Vídeo privado, restrito ou indisponível.',422);
  }
  if (b.is_live || b.is_live_content || b.is_upcoming || !Number.isFinite(b.duration) || b.duration<=0 || b.duration>MAX_DURATION) {
    throw new MediaError('Escolha um vídeo disponível com duração de até 30 minutos.');
  }
  return {info,title:b.title||'Vídeo',channel:b.author||'',duration:b.duration};
}
export async function ready(){
  if (!ffmpeg) return false;
  try { await access(ffmpeg); return true; } catch { return false; }
}
export function validateFormat(kind,quality){
  if (kind==='audio' && ['128','192','320'].includes(quality)) return;
  if (kind==='video' && ['360','480','720','1080'].includes(quality)) return;
  throw new MediaError('Formato ou qualidade inválidos.');
}
function usable(f){
  return f && !f.drm_families?.length && !f.drm_track_type && !f.fair_play_key_uri;
}
export function chooseTracks(info,kind,quality){
  const s=info.streaming_data;
  const all=[...(s?.formats||[]),...(s?.adaptive_formats||[])].filter(usable);
  const audio=all.filter(f=>f.has_audio&&!f.has_video).sort((a,b)=>b.bitrate-a.bitrate)[0];
  const combined=all.filter(f=>f.has_audio&&f.has_video&&f.mime_type?.startsWith('video/mp4')&&f.height<=Number(quality)).sort((a,b)=>b.height-a.height||b.bitrate-a.bitrate)[0];
  const video=all.filter(f=>f.has_video&&!f.has_audio&&f.mime_type?.startsWith('video/mp4')&&f.height<=Number(quality)).sort((a,b)=>b.height-a.height||b.bitrate-a.bitrate)[0];
  if(kind==='audio'){
    const track=audio||all.find(f=>f.has_audio&&f.has_video);
    if(track) return {audio:track};
  }else{
    if(video&&audio&&(!combined||video.height>combined.height)) return {video,audio};
    if(combined) return {combined};
  }
  throw new MediaError('Não há um formato compatível disponível para este vídeo.',422);
}
async function saveTrack(info,format,path,budget,signal){
  if (format.content_length && Number(format.content_length)>budget.left) throw new MediaError('Arquivo maior que 150 MiB.',413);
  const type=format.has_audio&&format.has_video?'video+audio':format.has_audio?'audio':'video';
  const source=await info.download({itag:format.itag,type,format:'any'});
  const limiter=new Transform({transform(chunk,_,cb){
    budget.left-=chunk.length;
    if(budget.left<0) cb(new MediaError('Arquivo maior que 150 MiB.',413));
    else cb(null,chunk);
  }});
  await pipeline(Readable.fromWeb(source),limiter,createWriteStream(path),{signal});
}
function fileName(title,ext){
  return (title.normalize('NFKD').replace(/[^a-zA-Z0-9 _.-]/g,'').trim().slice(0,100)||'kaly-media')+'.'+ext;
}
export async function downloadMedia(data){
  validateFormat(data.kind,data.quality);
  if (!await ready()) throw new MediaError('Conversor temporariamente indisponível.',503);
  const {info,title}=await getMedia(data.id);
  const tracks=chooseTracks(info,data.kind,data.quality);
  const folder=await mkdtemp(join(tmpdir(),'kaly-'));
  const clean=()=>rm(folder,{recursive:true,force:true});
  const budget={left:MAX};
  const signal=AbortSignal.timeout(150000);
  try {
    let output;
    const ext=data.kind==='audio'?'mp3':'mp4';
    if(tracks.combined){
      output=join(folder,'media.mp4');
      await saveTrack(info,tracks.combined,output,budget,signal);
    }else{
      const audio=join(folder,'audio.input');
      await saveTrack(info,tracks.audio,audio,budget,signal);
      output=join(folder,'media.'+ext);
      if(data.kind==='audio'){
        await exec(ffmpeg,['-nostdin','-hide_banner','-loglevel','error','-i',audio,'-vn','-c:a','libmp3lame','-b:a',data.quality+'k','-fs',String(MAX),output],{timeout:70000,maxBuffer:128*1024,signal});
      }else{
        const video=join(folder,'video.input');
        await saveTrack(info,tracks.video,video,budget,signal);
        await exec(ffmpeg,['-nostdin','-hide_banner','-loglevel','error','-i',video,'-i',audio,'-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-movflags','+faststart','-fs',String(MAX),output],{timeout:70000,maxBuffer:128*1024,signal});
      }
    }
    const size=(await stat(output)).size;
    if(size<=0||size>=MAX) throw new MediaError('Arquivo vazio ou maior que 150 MiB.',413);
    const handle=await open(output,'r');
    let offset=0,closed=false;
    const close=async()=>{if(!closed){closed=true;try{await handle.close();}finally{await clean();}}};
    const stream=new ReadableStream({
      async pull(controller){
        try{
          const buf=Buffer.allocUnsafe(64*1024);
          const {bytesRead}=await handle.read(buf,0,buf.length,offset);
          if(!bytesRead){await close();controller.close();return;}
          offset+=bytesRead;
          controller.enqueue(new Uint8Array(buf.buffer,buf.byteOffset,bytesRead));
        }catch(e){await close();controller.error(e);}
      },
      async cancel(){await close();}
    });
    return new Response(stream,{headers:{...jsonHeaders,'Content-Type':ext==='mp3'?'audio/mpeg':'video/mp4','Content-Disposition':'attachment; filename="'+fileName(title,ext)+'"'}});
  }catch(e){await clean();throw e;}
}
