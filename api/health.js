import { ready, json } from '../lib/media.js';
export default { async fetch(request){ if(request.method!=='GET') return json({error:'Método inválido.'},405); const ok=await ready(); return json({service:'kaly',ready:ok},ok?200:503); } };
