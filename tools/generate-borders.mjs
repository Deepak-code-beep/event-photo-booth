import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const frames=[["aurora","Aurora","Luminous green gradients","#65dca4"],["cosmic","Cosmic","Deep blue starfield","#69b8ff"],["neon","Neon","Vivid cyan geometry","#5eead4"],["sunset","Sunset","Warm orange and coral","#fb923c"],["midnight","Midnight","Indigo and violet","#a78bfa"],["celebrate","Celebrate","Festive gold confetti","#facc15"],["rose","Rose","Vibrant pink accents","#f472b6"],["mono","Mono","Minimal silver lines","#cbd5e1"]];
const out=join(root,'frontend','public','borders');mkdirSync(out,{recursive:true});
for(const [i,[id,name,description,color]] of frames.entries()){
 const geometry=Array.from({length:12},(_,j)=>{const x=(j*151+i*71)%1800;return '<circle cx="'+x+'" cy="48" r="'+(4+j%5*3)+'" fill="'+color+'" opacity=".65"/><circle cx="'+(1800-x)+'" cy="1152" r="'+(3+j%4*3)+'" fill="'+color+'" opacity=".45"/>';}).join('');
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1200" viewBox="0 0 1800 1200"><defs><linearGradient id="rim"><stop stop-color="'+color+'"/><stop offset="1" stop-color="#0b1220"/></linearGradient></defs><path d="M0 0H1800V1200H0Z M72 72H1728V1128H72Z" fill-rule="evenodd" fill="#0b1220" opacity=".92"/><rect x="42" y="42" width="1716" height="1116" rx="18" fill="none" stroke="url(#rim)" stroke-width="12"/>'+geometry+'<path d="M72 180V72H180 M1620 72H1728V180 M1728 1020V1128H1620 M180 1128H72V1020" stroke="'+color+'" stroke-width="14" fill="none" stroke-linejoin="round"/><text x="84" y="51" fill="'+color+'" font-family="sans-serif" font-size="26" font-weight="700">'+name.toUpperCase()+'</text></svg>';
 writeFileSync(join(out,id+'.svg'),svg);
}
console.log('Generated '+frames.length+' original demo frames.');
