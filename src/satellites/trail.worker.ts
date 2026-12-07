import {calculateTrail} from './trail';
self.onmessage=async({data})=>{try{const result=await calculateTrail(data.elements,data.start,data.days,value=>self.postMessage({type:'progress',value}));self.postMessage({type:'ready',value:result});}catch(e){self.postMessage({type:'error',value:e instanceof Error?e.message:'Spurberechnung fehlgeschlagen'});}};
