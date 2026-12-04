import {payload,getMedia,json,errorResponse} from '../lib/media.js';
export default { async fetch(request){try{const data=await payload(request);const {title,channel,duration}=await getMedia(data.id);return json({title,channel,duration});}catch(e){return errorResponse(e);}} };
