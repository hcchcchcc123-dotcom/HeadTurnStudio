// Read a local exported model. Only a trusted, separately installed Core is executed.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
const [core, folder, profile, out] = process.argv.slice(2);
process.on('uncaughtException',err=>{console.error(err.message);process.exit(1)});
function read(f){return JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''))}
function local(f){
  const root=fs.realpathSync(folder), p=fs.realpathSync(path.resolve(root,f));
  if(!p.startsWith(root+path.sep)) throw Error('External reference '+f);
  return p;
}
const files=fs.readdirSync(folder).filter(f=>f.endsWith('.model3.json'));
if(files.length!==1)throw Error('Expected exactly one .model3.json');
const refs=read(local(files[0])).FileReferences;
const labels=Object.fromEntries((refs.DisplayInfo?read(local(refs.DisplayInfo)).Drawables:[]).map(t=>[t.Id,t.Name]));
const cfg=profile==='-'?{}:read(profile);
globalThis.require=createRequire(import.meta.url);
globalThis.__filename=path.resolve(core);globalThis.__dirname=path.dirname(globalThis.__filename);
vm.runInThisContext(fs.readFileSync(core,'utf8')+'\nglobalThis.CubCore=Live2DCubismCore;');
await new Promise(r=>setTimeout(r,1400));
const Core=globalThis.CubCore;
Core.Memory.initializeAmountOfMemory(67108864);
const b=fs.readFileSync(local(refs.Moc)), moc=Core.Moc.fromArrayBuffer(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));
if(!moc)throw Error('Core refused model');
const m=Core.Model.fromMoc(moc), d=m.drawables, p=m.parameters, c=m.canvasinfo;
const P=Array.from(p.ids),ids=Array.from(d.ids);
const canvas=[c.CanvasWidth,c.CanvasHeight];
const pose=q=>{
  p.values.set(p.defaultValues);
  for (const [k,v] of Object.entries(q)){
    let i=P.indexOf(k);
    if(i<0||v<p.minimumValues[i]||v>p.maximumValues[i])throw Error('Bad parameter '+k+' '+v);
    p.values[i]=v;
  }
  m.update();
};
function resolve(layer){
  let i=ids.indexOf(layer);
  if(i>=0)return i;
  let matches=ids.map((id,j)=>labels[id]===layer?j:-1).filter(j=>j>=0);
  if(matches.length!==1)throw Error('Missing or ambiguous layer '+layer+' (use its ID)');
  return matches[0];
}
function vertices(i){
  let r=d.vertexPositions[i],v=[];
  for(let j=0;j<r.length;j+=2)v.push([c.CanvasOriginX+r[j]*c.PixelsPerUnit,c.CanvasOriginY-r[j+1]*c.PixelsPerUnit]);
  return v;
}
function bounds(v){
  let xx=v.map(a=>a[0]),yy=v.map(a=>a[1]);
  return [Math.min(...xx),Math.min(...yy),Math.max(...xx),Math.max(...yy)];
}
function bind(j,xy){
  const v=vertices(j),tr=d.indices[j]; let best=null;
  if(!xy)return {indices:v.map((_,i)=>i),weights:v.map(()=>1/v.length)};
  for(let i=0;i<tr.length;i+=3){
    let indices=[tr[i],tr[i+1],tr[i+2]];
    let [[a,b],[e,f],[g,h]]=indices.map(k=>v[k]);
    let D=(e-a)*(h-b)-(f-b)*(g-a);
    if(Math.abs(D)<1e-8)continue;
    let u=((xy[0]-a)*(h-b)-(xy[1]-b)*(g-a))/D;
    let w=((xy[1]-b)*(e-a)-(xy[0]-a)*(f-b))/D;
    let weights=[1-u-w,u,w], score=Math.min(...weights);
    if(!best||score>best.score)best={indices,weights,score};
  }
  if(!best||best.score<-.001)throw Error('Choose point inside '+ids[j]+' at '+xy);
  return best;
}
pose({});
let report={canvas,parameters:P.map((id,i)=>[id,p.minimumValues[i],p.defaultValues[i],p.maximumValues[i]]),
 meshes:ids.map((id,i)=>({id,name:labels[id]||id,box:bounds(vertices(i)),opacity:d.opacities[i]})),poses:[]};
const links={};
for(const [name,a] of Object.entries(cfg.anchors||{})){
  const j=resolve(a.layer); links[name]={j,...bind(j,a.at)};
}
if(cfg.axes){
 const {x,y}=cfg.axes;
 for(let X of x.keys)for(let Y of y.keys){
   const q={[x.id]:X,[y.id]:Y};pose(q);
   const points={};
   for(let [name,{j,indices,weights}] of Object.entries(links)){
     let v=vertices(j);
     points[name]={id:ids[j],xy:[0,1].map(k=>indices.reduce((s,t,i)=>s+weights[i]*v[t][k],0)),
       box:bounds(v),opacity:d.opacities[j]};
   }
   report.poses.push({key:q,points});
 }
}
fs.writeFileSync(out,JSON.stringify(report,null,1));
m.release();
