'use strict';
const $=id=>document.getElementById(id), make=(tag,c,t)=>{let e=document.createElement(tag);if(c)e.className=c;if(t!==undefined)e.textContent=t;return e}, clone=structuredClone;
const icons={folder:'M2 19V5h7l2 3h11v11z M2 11h20',up:'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',down:'M12 3v13m-5-5 5 5 5-5M4 15v5h16v-5',box:'M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5M12 12v10',grid:'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18',solo:'M3 3h18v18H3zM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',play:'M6 3v18l15-9z',pause:'M7 4v16M17 4v16',target:'M12 2v5m0 10v5M2 12h5m10 0h5M4 12a8 8 0 1 1 16 0 8 8 0 1 1-16 0',image:'M3 4h18v16H3zM3 17l5-5 4 4 4-6 5 7M8 8h.1',split:'M12 2v20M9 5H3v14h6M15 5h6v14h-6',fit:'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6M9 12h6M12 9v6',reset:'M3 11a9 9 0 1 1 2 7M3 4v7h7',map:'M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3zM9 4v13m6-10v13'};
function icon(e,key,text){e.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[key]+'"/></svg>';e.append(text)}
for(const el of document.querySelectorAll('[data-i]'))icon(el,el.dataset.i,el.textContent)
function status(t){$('status').textContent=t}
let hide;function toast(t){let e=$('toast');e.textContent=t;e.style.display='block';clearTimeout(hide);hide=setTimeout(()=>e.style.display='none',4750)}
function fail(e){console.error(e);toast(String(e.message||e).split('\n')[0]);status('请核对参数或文件')}
window.onunhandledrejection=e=>fail(e.reason)
const click=(id,fn)=>$(id).onclick=async()=>{try{await fn()}catch(e){fail(e)}}
function btn(s,action,c){let b=make('button',c,s);b.onclick=action;return b}
function sel(items,value,choose){let s=make('select');for(let [id,title] of items)s.add(new Option(title,id));s.value=value;s.onchange=()=>choose(s.value);return s}
function dlg(t){let d=$('dialog');$('title').textContent=t;$('content').replaceChildren();if(!d.open)d.showModal();return $('content')}
const closeDialog=()=>$('dialog').close(), clamp=(t,l,h)=>Math.max(l,Math.min(h,t)),tick=()=>new Promise(r=>requestAnimationFrame(r))
let app,model,im,p,d,info,P,ids,c,unit,baseWidth,profile,saved,index,ref={},bindings={},offsets=[],part=0,tab='head',dirty=false,readOnly=false
let tx=0,ty=0,span=0,zoom=1,bg=0,points=false,grid=true,original=false,playing=false,anim=0,angle=[0,0],tiles=[],pick=null,physics=true,cache=null,ready=false,job=0,pending=0,valid=false,active=-1
const names={crown:'发顶',rear:'后发',lockLeft:'左鬓发',lockRight:'右鬓发',bunLeft:'左发髻',bunRight:'右发髻',earLeft:'左耳',earRight:'右耳',flower:'珠花',bead:'发珠',wispLeft:'左碎发',wispRight:'右碎发',cheekLeft:'左脸颊',cheekRight:'右脸颊',forelock:'刘海',hat:'帽子',lengthLeft:'左长发',lengthRight:'右长发',face:'脸部',left:'左侧',right:'右侧'}
const nice=n=>names[n]||info.labels[profile.anchors[n]?.layer]||n
const param=(axis)=>profile.axes[axis]
let lastCustom=null,exporting=false
function lockTools(locked){
 for(const e of document.querySelectorAll('header button:not(#open),main .bar button,main .bottom button,aside button'))e.disabled=locked
}
function resolve(n){let j=ids.indexOf(n);if(j>=0)return j;let found=ids.map((k,i)=>info.labels[k]===n?i:-1).filter(i=>i>=0)
 if(found.length!==1)throw Error('图层不存在或重名，请改用 ID · '+n);return found[0]}
function pose(x,y,step=0){
 p.values.set(p.defaultValues)
 for(let [a,val]of [['x',x],['y',y]]){let k=P.indexOf(param(a)?.id);if(k>=0)p.values[k]=val}
 if(step&&im.physics&&physics){
  im.physics.evaluate(im.coreModel,step)
  if(!original&&!readOnly)for(let obj of Object.values(profile.physicsGain||{}))for(let [n,g]of Object.entries(obj)){let i=P.indexOf(n);if(i>=0)p.values[i]=clamp(p.values[i]*g,p.minimumValues[i],p.maximumValues[i])}
 }
 im.coreModel.update()
}
function coords(i){let v=d.vertexPositions[i],out=[];for(let k=0;k<v.length;k+=2)out.push([c.CanvasOriginX+unit*v[k],c.CanvasOriginY-unit*v[k+1]]);return out}
function box(v){let x=v.map(a=>a[0]),y=v.map(a=>a[1]);return [Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)]}
function bind(i,pos){
 const v=ref[i].v
 if(!pos)return {i,ii:v.map((p,j)=>j),weights:v.map(()=>1/v.length)}
 const tr=d.indices[i];let best=null
 for(let j=0;j<tr.length;j+=3){let ii=[tr[j],tr[j+1],tr[j+2]],[[a,b],[e,f],[g,h]]=ii.map(k=>v[k]),det=(e-a)*(h-b)-(f-b)*(g-a)
 if(Math.abs(det)<1e-8)continue
 let u=((pos[0]-a)*(h-b)-(pos[1]-b)*(g-a))/det,w=((e-a)*(pos[1]-b)-(f-b)*(pos[0]-a))/det
 let weights=[1-u-w,u,w],score=Math.min(...weights)
 if(!best||best.score<score)best={i,ii,weights,score}}
 if(!best||best.score<-.001)throw Error('点位超出网格 · '+(info.labels[ids[i]]||ids[i]));return best
}
const at=(link,v)=>[0,1].map(k=>link.ii.reduce((s,j,n)=>s+link.weights[n]*v[j][k],0))
function buildData(config){
 let links={}
 for(let [n,o] of Object.entries(config.anchors))links[n]=bind(resolve(o.layer),o.at)
 let poses=[],raw=[]
 for(let x of param('x').keys)for(let y of param('y').keys){
  pose(x,y);let key={[param('x').id]:x,[param('y').id]:y},points={},layers={}
  for(let [n,l]of Object.entries(links)){
   let i=l.i,v=layers[i]??=coords(i)
   points[n]={id:ids[i],xy:at(l,v),box:box(v),opacity:d.opacities[i]}
  }
  poses.push({key,points});raw.push(layers)
 }
 return {links,raw,data:{canvas:index.canvas,parameters:index.parameters,poses}}
}
const smooth=t=>t*t*(3-2*t)
function applySteps(layers,steps,cages){
 for(let {target,operations}of steps){
 let i=ids.indexOf((cages[target.slice(5)]||target).slice(5)),v=layers[i]
 if(!v)continue
 let [a,b,h,k]=box(v),w=h-a,l=k-b
 for(let op of operations)for(let j=0;j<v.length;j++){
 let pt=v[j],s=op.selection,alpha=1
 if(s){let r=Math.hypot((pt[0]-a)/w-s.center[0],(pt[1]-b)/l-s.center[1])/s.radius
 alpha=smooth(clamp((1-r)/(1-s.hardness),0,1))}
 if(op.type==='translate'){pt[0]+=alpha*w*op.delta[0];pt[1]+=alpha*l*op.delta[1]}
 else if(op.type==='scale'){pt[0]+=(pt[0]-a-w*op.pivot[0])*(op.factors[0]-1);pt[1]+=(pt[1]-b-l*op.pivot[1])*(op.factors[1]-1)}
 }
 }
}
function stateText(){return original?'原版 · 已停用调参预览':readOnly?'成品模型 · 真实网格':valid?'实时拟合预览 · 生成工程后可核对成品':'模型预览 · 请指定图层'}
async function solve(){
 let id=++job,cfg=clone(profile)
 valid=false
 if(readOnly||!cfg.rules.length||cfg.head.track.length===0||!cfg.axes.x||!cfg.axes.y){cache=null;offsets=[];bindings={};draw();status(!readOnly&&(!cfg.axes.x||!cfg.axes.y)?'请在「图层与锚点」指定转头参数 X / Y':stateText());return}
 try{
 let sig=JSON.stringify([cfg.anchors,cfg.axes,cfg.joins?.map(j=>[j.driver,j.target,j.at])])
 if(cache?.sig!==sig){
 let ext=await host('links',cfg);if(id!==job)return
 cache={sig,...buildData(ext)}
 }
 let {data,raw,links}=cache
 const plan=await host('solve',{profile:cfg,sample:data});if(id!==job)return
 let edited=clone(raw),temp=clone(data),steps=(list,key)=>list.filter(s=>Object.entries(key).every(([k,v])=>s.key[k]===v))
 for(let [t,o] of temp.poses.entries()){
 applySteps(edited[t],steps(plan.geometry,o.key),plan.cages)
 for(let [name,l] of Object.entries(links)){let v=edited[t][l.i],q=o.points[name];q.xy=at(l,v);q.box=box(v)}
 }
 if(cfg.joins?.length){
  const jobs=await host('joins',{profile:cfg,sample:temp,plan:{cages:plan.cages,geometry:plan.geometry.map(s=>({target:s.target}))}});if(id!==job)return
  for(let [t,o] of temp.poses.entries())applySteps(edited[t],steps(jobs,o.key),plan.cages)
 }
 let newOffsets=edited.map((layers,t)=>{
 let delta={}
 for(let i in layers)delta[i]=Float32Array.from(layers[i].flatMap((v,j)=>[(v[0]-raw[t][i][j][0])/unit,(raw[t][i][j][1]-v[1])/unit]))
 return delta})
 offsets=newOffsets;bindings=links;valid=true;status(stateText());draw()
 }catch(e){if(id!==job)return;offsets=[];bindings={};status('参数无效 · 当前显示原版');draw();throw e}
}
function request(){dirty=true;valid=false;job++;clearTimeout(pending);pending=setTimeout(()=>solve().catch(fail),65)}
function bracket(keys,v){
 let j=keys.findIndex(k=>k>=v);if(j<=0)return [[j<0?keys.length-1:0,1]]
 let f=(v-keys[j-1])/(keys[j]-keys[j-1]);return [[j-1,1-f],[j,f]].filter(v=>v[1]>0)
}
function deform(x,y){
 let back=[]
 if(!offsets.length||original||readOnly)return ()=>{}
 let xx=param('x').keys,yy=param('y').keys
 for(let [i,wx]of bracket(xx,x))for(let [j,wy]of bracket(yy,y)){
 let r=offsets[i*yy.length+j];for(let [k,arr]of Object.entries(r)){
 let v=d.vertexPositions[k],t=wx*wy
 if(!back[k])back[k]=v.slice()
 for(let n=0;n<arr.length;n++)v[n]+=arr[n]*t
 }}
 let opacity=d.opacities.slice()
 for(let row of profile.opacity||[]){
 let link=bindings[row.anchor];if(!link)continue
 let sign=at(link,ref[link.i].v)[0]>profile.head.pivot[0]?1:-1
 d.opacities[link.i]=1-(1-row.far)*Math.max(0,sign*x/Math.abs(x>=0?xx.at(-1):xx[0]))
 }
 return ()=>{back.forEach((v,i)=>d.vertexPositions[i].set(v));d.opacities.set(opacity)}
}
function draw(){
 if(!model||!tiles.length)return
 let w=tiles[0].el.clientWidth,h=tiles[0].el.clientHeight
 if(!w||!h)return
 let dpi=Math.min(2,grid?520/Math.max(w,h):1120/Math.max(w,h))
 w=Math.round(w*dpi);h=Math.round(h*dpi)
 if(app.screen.width!==w||app.screen.height!==h)app.renderer.resize(w,h)
 const scale=Math.min(w/1.10,h)/span*zoom
 model.scale.set(scale*index.canvas[0]/baseWidth);model.position.set(w/2-tx*scale,h/2-ty*scale)
 for(let cell of tiles){
  let [x,y]=grid?cell.xy:angle
  pose(x,y,playing?1/30:0)
  const undo=deform(x,y)
  try{
   app.renderer.render(app.stage)
   const g=cell.g,cv=g.canvas
   if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
   g.clearRect(0,0,w,h);g.drawImage(app.view,0,0)
   const mark=([px,py],color,r=4)=>{
    g.fillStyle=color;g.strokeStyle='#14282d';g.lineWidth=1.3*dpi;g.beginPath()
    g.arc((px-tx)*scale+w/2,(py-ty)*scale+h/2,r*dpi,0,7);g.fill();g.stroke()}
   if(points){
    for(let [n,l]of Object.entries(bindings))if(!n.startsWith('_j')||tab==='joint')mark(at(l,coords(l.i)),n.startsWith('_j')?'#ffd67f':'#5af4db',3)
    mark(profile.head.pivot,'#ff856d',5)
   }
   if(pick)for(let anchor of pick.layers){
    let i=resolve(anchor),v=coords(i),t=d.indices[i]
    g.beginPath();g.strokeStyle='#008c81aa';g.lineWidth=.8*dpi
    for(let j=0;j<t.length;j+=3){
     for(let n=0;n<3;n++){let [a,b]=v[t[j+n]];g[n?'lineTo':'moveTo']((a-tx)*scale+w/2,(b-ty)*scale+h/2)}g.closePath()
    }g.stroke()
   }
   cell.coord.textContent='X '+Math.round(x)+'   Y '+Math.round(y)
   cell.scale=scale/dpi
  }finally{undo()}
 }
 $('zoom').textContent=Math.round(zoom*100)+'%'
}
function stop(){playing=false;cancelAnimationFrame(anim);icon($('play'),'play','转头预览');$('play').classList.remove('active')}
function show(isGrid=true,xy=angle){
 stop();pick=null;grid=isGrid;angle=xy.slice();tiles=[];let panel=$('grid');panel.replaceChildren();panel.classList.toggle('solo',!grid)
 $('nine').classList.toggle('active',grid);$('solo').classList.toggle('active',!grid)
 $('tip').textContent=grid?'单击放大 · 滚轮缩放 · 右键平移':'拖动转头 · 双击返回九轴 · 右键平移'
 let xx=param('x')?.keys||[-30,0,30],yy=param('y')?.keys||[-20,0,20]
 for(let [t,name]of (grid?['左上','抬头','右上','左转','正面','右转','左下','低头','右下']:['单姿势']).entries()){
  let el=make('div','tile'+(grid&&t===4?' home':'')),canvas=make('canvas'),coord=make('span','coord')
  let xy=[[xx[0],0,xx.at(-1)][t%3],[yy.at(-1),0,yy[0]][Math.floor(t/3)]]
  el.append(canvas,make('span','tag',name),coord);panel.append(el)
  let cell={el,xy,coord,g:canvas.getContext('2d')};tiles.push(cell)
  el.oncontextmenu=e=>e.preventDefault()
  el.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*(e.deltaY<0?1.12:1/1.12),.2,6);draw()}
  el.ondblclick=()=>{if(!grid&&!pick)show(true)}
  el.onpointerdown=e=>{
    let start=[e.clientX,e.clientY,tx,ty],right=e.button===2||e.shiftKey
    if(pick&&!right){
      let b=el.getBoundingClientRect(),v=[Math.round(tx+(e.clientX-b.left-b.width/2)/cell.scale),Math.round(ty+(e.clientY-b.top-b.height/2)/cell.scale)]
      try{for(let lay of pick.layers)bind(resolve(lay),v);pick.fn(v);pick=null;show(false,[0,0]);request()}catch(err){toast(err.message)}return
    }
    if(!right&&grid){show(false,xy);return}
    el.setPointerCapture(e.pointerId)
    if(!right)stop()
    el.onpointermove=m=>{
      if(right){tx=start[2]-(m.clientX-start[0])/cell.scale;ty=start[3]-(m.clientY-start[1])/cell.scale}
      else{
       let b=el.getBoundingClientRect(),u=clamp(2*(m.clientX-b.left)/b.width-1,-1,1),v=clamp(1-2*(m.clientY-b.top)/b.height,-1,1)
       angle[0]=u*Math.abs(u>=0?xx.at(-1):xx[0]);angle[1]=v*Math.abs(v>=0?yy.at(-1):yy[0]);updateAngles()
      }draw()}
    el.onlostpointercapture=()=>el.onpointermove=null
  }
 }
 controls();draw()
}
function home(){
 const h=profile.head,r=h.radius
 tx=h.pivot[0];ty=h.pivot[1]-r*.48;span=r*3.92;zoom=1
 if(profile.anchors.hat){let top=ref[resolve(profile.anchors.hat.layer)].box[1]-.18*r,bottom=ty+span/2
 if(top<ty-span/2){span=bottom-top;ty=(top+bottom)/2}}
 $('zoom').textContent='100%'
}
function timeline(){
 if(playing){stop();return}
 show(false);playing=true;icon($('play'),'pause','暂停');$('play').classList.add('active')
 let start=performance.now(),last=0
 function frame(now){
 if(!playing)return
 if(now-last>30){
 let t=(now-start)/1000;last=now
 let ax=param('x')?.keys||[-30,0,30],ay=param('y')?.keys||[-20,0,20]
 let x=clamp(Math.sin(t*1.97)*1.17,-1,1),y=Math.sin(t*2.32+.8)*.78
 angle[0]=x*Math.abs(x>0?ax.at(-1):ax[0]);angle[1]=y*Math.abs(y>0?ay.at(-1):ay[0])
 updateAngles();draw()
 }anim=requestAnimationFrame(frame)
 }anim=requestAnimationFrame(frame)
}
function updateAngles(){for(let i=0;i<2;i++)$('angle'+i)?.refresh(angle[i])}
const ctrl=$('controls')
function group(name){ctrl.append(make('h3','',name))}
function slider(label,obj,k,min,max,step=1,def=0,cb=request){
 let e=make('div','range'),row=make('div','line'),num=make('input'),input=make('input')
 input.type='range';num.type='number'
 for(let b of [input,num]){b.setAttribute('aria-label',label);b.min=min;b.max=max;b.step=step}
 row.append(make('label','',label),num);e.append(row,input);ctrl.append(e)
 e.refresh=v=>{input.value=v;num.value=Number(v.toFixed(step===1?0:step===.1?1:3));input.style.setProperty('--percent',clamp(100*(v-min)/(max-min),0,100)+'%')}
 function change(v){if(!Number.isFinite(v))return;e.refresh(obj[k]=clamp(v,min,max));cb()}
 input.oninput=()=>change(+input.value);num.onchange=()=>change(+num.value);e.refresh(obj[k]??def)
 return e
}
function assignPoint(layers,fn){
 closeDialog();show(false,[0,0]);pick={layers,fn}
 $('tip').textContent='单击网格设点 · Esc 取消';draw()
}
function controls(){
 ctrl.replaceChildren()
 for(let b of document.querySelectorAll('#tabs button'))b.classList.toggle('active',b.dataset.t===tab)
 for(let k of ['save','bake','map','reset'])$(k).disabled=readOnly
 $('bake').disabled=exporting||readOnly
 if(!grid){
  group('预览角度')
  for(let [i,n]of ['x','y'].entries()){let keys=param(n)?.keys||[-30,0,30];slider(i?'俯仰 Y':'左右 X',angle,i,keys[0],keys.at(-1),.1,0,()=>{stop();draw()}).id='angle'+i}
  if(info.physics){let row=make('div','row');row.append(btn(physics?'摆动物理 · 开':'摆动物理 · 关',()=>{physics=!physics;controls();draw()},physics?'active':''));ctrl.append(row)}
  ctrl.append(make('hr'))
 }
 if(readOnly){
  group('成品预览');ctrl.append(make('p','','正在显示已生成的运行包。可检查九轴、拖动转头和回放摆动。要调整绑定，请切换回调参基线。'))
  const next=info.name==='元宝 · D'?2:info.name==='元宝 · D+'?1:null
  if(next&&$('models').querySelector('option[value="'+next+'"]')){
    let swap=btn('同角度看 '+(next===2?'D+':'D'),async()=>{
      swap.disabled=true
      try{await loadDemo(next)}finally{swap.disabled=false}
    })
    swap.id='swap';ctrl.append(swap)
  }
  if(info.name.startsWith('元宝 · ')&&$('models').querySelector('option[value="0"]'))ctrl.append(btn('返回调参基线',()=>loadDemo(0),'primary'))
  return
 }
 if(tab==='head'){
  group('投影范围')
  slider('水平转角  °',profile.head,'yaw',0,45,.5);slider('俯仰转角  °',profile.head,'pitch',0,35,.5);slider('斜转高低差',profile.head,'pitchParallax',0,1,.01,1)
  ctrl.append(make('hr'));group('头部支点')
  slider('中心 X',profile.head.pivot,0,0,index.canvas[0]);slider('中心 Y',profile.head.pivot,1,0,index.canvas[1])
  slider('头部半径',profile.head,'radius',5,index.canvas[0]/2)
  let row=make('div','row');row.append(btn('在正面定位支点',()=>assignPoint([],v=>{profile.head.pivot=v;points=true;$('pin').classList.add('active')})));ctrl.append(row)
  ctrl.append(make('p','','参数作用于已绑定的部件。正面保留原形，观察四角的远近和遮挡变化。'))
 }else if(tab==='part'){
  if(!profile.rules.length){ctrl.append(make('p','','先从「图层与锚点」添加需要调整的部件。'));return}
  part=clamp(part,0,profile.rules.length-1);group('当前部件')
  ctrl.append(sel(profile.rules.map((r,i)=>[i,r.anchors.map(nice).join(' / ')]),part,n=>{part=+n;controls()}))
  let a=profile.rules[part];a.blend??=[1,1]
  if(!a.follow){slider('相对深度',a,'depth',-.8,1,.01);slider('横向压缩',a,'compress',0,1.6,.01,1)}
  else ctrl.append(make('p','','跟随 '+a.follow.map(nice).join(' / ')))
  slider('水平跟随',a.blend,0,0,1,.01);slider('垂直跟随',a.blend,1,0,1,.01)
  if(a.width){slider('远侧宽度补偿',a.width,1,-.32,.22,.005);slider('近侧宽度补偿',a.width,2,-.2,.25,.005)}
  if(a.cap){group('发顶弧面');slider('中心起伏',a.cap,'relief',0,.65,.01);slider('影响范围',a.cap,'radius',.18,.9,.01)}
  if(a.influence){group('局部贴合');slider('影响范围',a.influence,'radius',.1,.9,.01);slider('边缘硬度',a.influence,'hardness',0,.88,.01)}
  if(a.farInset!==undefined){slider('远耳内收',a,'farInset',0,.16,.002);slider('近耳外展',a,'nearOut',0,.12,.002)}
  for(let o of profile.opacity||[])if(a.anchors.includes(o.anchor))slider('远侧不透明度',o,'far',0,1,.01)
  for(let n of a.anchors){let q=profile.anchors[n],row=make('div','row');row.append(btn(nice(n)+' · 重设挂点',()=>assignPoint([q.layer],v=>q.at=v)));ctrl.append(row)}
 }else{
  group('交界贴合')
  for(let [i,j] of (profile.joins||[]).entries()){
    slider(nice(j.driver)+' → '+nice(j.target)+'  · '+(i+1),j,'strength',0,1,.01)
  }
  if(!profile.joins?.length)ctrl.append(make('p','','为两层的重叠区域设置同一贴合点，局部补偿转头时的位移差。'))
  ctrl.append(btn('编辑贴合点',jointDialog))
  if(profile.physicsGain){group('摆动幅度 · 播放时生效');for(let grp of Object.values(profile.physicsGain))for(let id of Object.keys(grp))slider(({ParamSides:'鬓发',ParamBun:'发髻'})[id]||id,grp,id,.05,1.2,.01)}
 }
}
function jointDialog(){
 let list=profile.joins??=[],c=dlg('交界贴合点'),opts=Object.keys(profile.anchors).map(n=>[n,nice(n)])
 if(!profile.rules.length){c.append(make('p','','请先指定驱动图层和要调整的部件。'));return}
 if(list.length){
 let s=sel(list.map((j,i)=>[i,(i+1)+' · '+nice(j.driver)+' → '+nice(j.target)+'   ('+j.at.join(', ')+')']),0,()=>r.value=list[+s.value].radius)
 let r=make('input');r.type='number';r.step=.01;r.min=.1;r.max=.9;r.value=list[0].radius
 r.onchange=()=>{list[+s.value].radius=clamp(+r.value,.1,.9);r.value=list[+s.value].radius;request()}
 c.append(s,'作用半径  ',r,btn('重新定位',()=>{let j=list[+s.value];assignPoint([profile.anchors[j.driver].layer,profile.anchors[j.target].layer],v=>j.at=v)}),btn('删除此点',()=>{list.splice(+s.value,1);controls();request();jointDialog()}),make('hr'))
 }
 let dst=profile.rules.flatMap(r=>r.anchors).map(n=>[n,nice(n)]),a=sel(opts,opts[0][0],()=>{}),b=sel(dst,dst[0][0],()=>{})
 c.append('跟随来源',a,'接受补偿的部件',b,btn('在两层重叠处添加点',()=>{
 let layers=[profile.anchors[a.value].layer,profile.anchors[b.value].layer]
 if(resolve(layers[0])===resolve(layers[1]))return
 assignPoint(layers,v=>list.push({driver:a.value,target:b.value,at:v,radius:.34,hardness:.26,strength:.6}))
 },'primary'))
}
function mapping(){
 let c=dlg('图层与锚点'),h=profile.head
 let layers=index.meshes.map(m=>[m.id,m.name+'  ·  '+m.id]),pars=index.parameters.filter(a=>a[1]<0&&a[2]===0&&a[3]>0)
 c.append('转头参数 X / Y')
 for(let k of ['x','y'])c.append(sel([['','选择轴…'],...pars.map(a=>[a[0],a[0]])],param(k)?.id||'',n=>{
  if(!n)return;let [id,l,,r]=pars.find(a=>a[0]===n);profile.axes[k]={id,keys:[l,0,r]};offsets=[];show(grid);request()
 }))
 c.append('参考图层 · 选择后以网格中心跟踪')
 let refLayer=h.track[0]?resolve(profile.anchors[h.track[0]].layer):-1
 c.append(sel([['','选择参考图层…'],...layers],refLayer<0?'':ids[refLayer],layer=>{
  if(!layer)return;profile.anchors.headRef={layer};h.track=['headRef'];let [x,y,u,v]=ref[resolve(layer)].box
  h.pivot=[(x+u)/2,y+.67*(v-y)];h.radius=(u-x)/2;home();request();controls()
 }))
 let opts=profile.rules.flatMap(r=>r.anchors).map(n=>[n,nice(n)+'  ·  '+profile.anchors[n].layer])
 if(opts.length){
  let a=sel(opts,opts[0][0],()=>{b.value=ids[resolve(profile.anchors[a.value].layer)]})
  let b=sel(layers,ids[resolve(profile.anchors[a.value].layer)],v=>{let n=a.value;profile.anchors[n]={layer:v};profile.joins=(profile.joins||[]).filter(q=>q.driver!==n&&q.target!==n);profile.opacity=(profile.opacity||[]).filter(q=>q.anchor!==n);request();controls();mapping()})
  c.append('已绑定部件 / 更换图层',a,b,btn('移除选中部件',()=>{
   let n=a.value
   if(profile.rules.some(r=>r.follow?.includes(n)))return alert('请先移除跟随此项的部件')
   let rule=profile.rules.find(r=>r.anchors.includes(n)),j=rule.anchors.indexOf(n)
   rule.anchors.splice(j,1);rule.follow?.splice(j,1);profile.rules=profile.rules.filter(r=>r.anchors.length)
   profile.joins=(profile.joins||[]).filter(q=>q.driver!==n&&q.target!==n);profile.opacity=(profile.opacity||[]).filter(q=>q.anchor!==n);delete profile.anchors[n]
   request();controls();mapping()
  }))
 }
 let other=sel(layers,layers[0][0],()=>{}),follow=sel([['','独立投影'],...opts],'',()=>{})
 c.append(make('hr'),'添加部件 · 生成独立变形器',other,follow,btn('添加到部件',()=>{
  let id=other.value
  if(Object.values(profile.anchors).some(b=>ids[resolve(b.layer)]===id))return alert('这个图层已有关联点')
  let n='mesh'+resolve(id)
  profile.anchors[n]={layer:id};let r={anchors:[n],depth:.05,cage:true,blend:[.35,.35]}
  if(follow.value)r.follow=[follow.value];profile.rules.push(r);part=profile.rules.length-1;tab='part'
  closeDialog();controls();request()
 },'primary'))
}
function normalize(cfg){
 if(!cfg||cfg.canvas.join()!=index.canvas.join())throw Error('配置和画布尺寸不符')
 cfg.head??={radius:index.canvas[0]/4,pivot:[index.canvas[0]/2,index.canvas[1]*.29],track:[],yaw:20,pitch:12,pitchParallax:.4}
 cfg.rules??=[];cfg.axes??={};cfg.anchors??={}
 for(let o of Object.values(cfg.anchors))bind(resolve(o.layer),o.at)
 return cfg
}
async function use(cfg,ro=false){
 profile=normalize(cfg);readOnly=ro;saved=clone(profile);dirty=false;cache=null;offsets=[];bindings={};part=0;tab='head';clearTimeout(pending)
 original=false;points=false;for(let n of ['orig','pin'])$(n).classList.remove('active')
 $('orig').disabled=ro;$('pin').disabled=ro;$('load').disabled=ro;$('templates').disabled=ro
 home();show(true,[0,0]);await solve()
}
async function loadModel(data){
 if(!data)return
 stop();clearTimeout(pending);job++;status('加载模型…')
 let next=await PIXI.live2d.Live2DModel.from(data.url,{autoInteract:false,autoUpdate:false})
 if(model){app.stage.removeChild(model);model.destroy({children:true,texture:true,baseTexture:true})}
 model=next;app.stage.addChild(model)
 info=data;im=model.internalModel;let raw=im.coreModel._model
 p=raw.parameters;d=raw.drawables;c=raw.canvasinfo;unit=c.PixelsPerUnit;P=Array.from(p.ids);ids=Array.from(d.ids);baseWidth=model.width
 p.values.set(p.defaultValues);im.coreModel.update()
 ref=ids.map((id,i)=>{let v=coords(i);return {id,name:info.labels[id]||id,v,box:box(v),opacity:d.opacities[i]}})
 index={canvas:[c.CanvasWidth,c.CanvasHeight],parameters:P.map((id,i)=>[id,p.minimumValues[i],p.defaultValues[i],p.maximumValues[i]]),meshes:ref.map(({v,...row})=>row)}
 $('info').textContent=index.canvas.join(' × ')+'　·　'+ids.length+' 图层　·　'+P.length+' 参数'
 $('splash').hidden=true;lockTools(false)
 let cfg=info.profile||await host('draft',index)
 await use(cfg,info.readyModel)
 if(!cfg.head.track.length&&!readOnly)toast('先在「图层与锚点」选择脸部参考图层')
 ready=true
}
async function loadDemo(n){
 const keep=(active===1&&n===2)||(active===2&&n===1)
 const view=[tx,ty,span,zoom,grid,angle.slice()]
 if(keep)stop()
 await loadModel(await host('demo',n));$('models').value=n;active=n
 if(keep){
  tx=view[0];ty=view[1];span=view[2];zoom=view[3];show(view[4],view[5])
  status('成品模型 · 同角度对照，已保留镜头和姿势')
 }
}
async function custom(v){
 if(!v)return;await loadModel(v);lastCustom=v
 let s=$('models');s.querySelector('option[value="-1"]')?.remove();s.add(new Option(v.name,'-1'));s.value='-1';active=-1
}
function confirmLoss(){return !dirty||confirm('当前配置尚未保存。继续切换并舍弃改动？')}
click('open',async()=>{if(confirmLoss())await custom(await host('model'))})
$('models').onchange=async e=>{let n=+e.target.value;e.target.value=active;if(!confirmLoss())return;if(n<0)await custom(lastCustom);else await loadDemo(n)}
click('templates',()=>{
 let c=dlg('角色预设');for(let [k,n]of [['yuanbao','元宝 D+ · 交界贴合'],['yuanbao_d','元宝 D · 独立发束'],['aurelia','Aurelia · 长发与帽子'],['auto','按当前模型重新识别']])c.append(btn(n,async()=>{if(confirmLoss()){closeDialog();await use(k==='auto'?await host('draft',index):await host('preset',k))}}))
})
click('load',async()=>{if(confirmLoss()){let cfg=await host('profile');if(cfg)await use(cfg)}})
click('save',async()=>{let f=await host('save',profile);if(f){saved=clone(profile);dirty=false;toast('配置已保存 · '+f)}})
click('reset',async()=>{if(confirmLoss())await use(clone(saved))})
click('nine',()=>show(true));click('solo',()=>show(false));click('play',timeline);click('map',mapping)
click('pin',()=>{$('pin').classList.toggle('active',points=!points);draw()})
click('orig',()=>{$('orig').classList.toggle('active',original=!original);status(stateText());draw()})
click('center',()=>{home();draw()});for(let [id,f]of [['minus',.87],['plus',1.15]])click(id,()=>{zoom=clamp(zoom*f,.2,6);draw()})
let papers=['#f6f1ed','#b2c9c3','#434754','#ffffff']
click('paper',()=>{bg=(bg+1)%papers.length;document.documentElement.style.setProperty('--paper',papers[bg])})
click('snap',async()=>{
 let cv=make('canvas'),g=cv.getContext('2d'),t=tiles[0].g.canvas,w=t.width,h=t.height,cols=grid?3:1
 cv.width=cols*w;cv.height=cols*h;g.fillStyle=papers[bg];g.fillRect(0,0,cv.width,cv.height)
 tiles.forEach((cell,i)=>{let x=i%cols*w,y=Math.floor(i/cols)*h;g.drawImage(cell.g.canvas,x,y);if(grid){g.strokeStyle='#8885';g.strokeRect(x,y,w,h);g.font='16px Microsoft YaHei';g.fillStyle=bg===2?'#fff':'#353638';g.fillText(cell.coord.textContent,x+12,y+24)}})
 let f=await host('image',cv.toDataURL().split(',')[1]);if(f)toast('已保存 · '+f)
})
click('bake',async()=>{
 if(!valid)return toast('先完成图层绑定并检查参数')
 const a=dlg('生成独立工程')
 a.append(make('p','','选择与当前预览配套的未校准 .psd2live 工程，再选择输出文件夹。原工程保持不变。'),make('p','','元宝示例请选「元宝-D / 复现基线 / Yuanbao.psd2live」。导出包含真实模型和检查报告。'))
 a.append(btn('选择工程与输出目录',async()=>{
   a.replaceChildren(make('p','','生成中，请等待检查完成。可以关闭此面板，请勿退出工作台。'))
   exporting=true;$('bake').disabled=true
   try{
    let r=await host('bake',profile)
    if(!r){closeDialog();return}
    let body=dlg('工程已保存')
    body.append(make('p','',r.path),make('p','','原始工程保留。另需核对 VTS 映射、表情及热键。'),btn('加载实际导出模型',async()=>{if(!confirmLoss())return;closeDialog();await custom(r.model)},'primary'))
   }catch(e){dlg('导出未完成').append(make('p','',String(e.message||e)))}
   finally{exporting=false;$('bake').disabled=readOnly}
 },'primary'))
})
for(let t of document.querySelectorAll('#tabs button'))t.onclick=()=>{if(profile){tab=t.dataset.t;controls();ctrl.scrollTop=0;draw()}}
document.onkeydown=e=>{if(!model||$('dialog').open||e.target.matches('input,select'))return;if(e.key==='Escape')show(true);if(e.code==='Space'){e.preventDefault();timeline()}}
new ResizeObserver(()=>{if(model)requestAnimationFrame(draw)}).observe($('stage'))
async function boot(){
 lockTools(true)
 Live2DCubismCore.Memory.initializeAmountOfMemory(134217728)
 app=new PIXI.Application({width:480,height:390,backgroundAlpha:0,antialias:true,preserveDrawingBuffer:true,autoStart:false,resolution:1})
 let demos=await host('init')
 demos.forEach((label,i)=>{if(label)$('models').add(new Option(label,i))})
 if(demos.some(Boolean))await loadDemo(demos.findIndex(Boolean))
 else{$('splash').replaceChildren(make('b','','打开角色开始预览'),make('span','','选择运行包内的 .model3.json 文件'),btn('打开模型',()=>$('open').click(),'primary'));status('本地模式')}
}
boot().catch(e=>{fail(e);$('splash').textContent='加载失败 · '+e.message})
