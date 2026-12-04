import {payload,downloadMedia,errorResponse} from '../lib/media.js';
export default { async fetch(request){try{return await downloadMedia(await payload(request));}catch(e){return errorResponse(e);}} };
