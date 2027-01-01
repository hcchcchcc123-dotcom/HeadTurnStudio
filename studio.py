"""Local-only desktop shell for HeadTurnKit. Model files are served from a per-window allowlist."""
from pathlib import Path
import os,sys,asyncio,base64,traceback,json,tempfile,subprocess,shutil,datetime,urllib.parse
from headturn import project,load,save,draft
from joins import expanded,adjust
HERE=Path(__file__).resolve().parent
OUT=HERE.parent
HOME=Path.home()
VENDOR=Path(os.getenv('HT_VENDOR',HOME/'.langcore-vts-kit/vendor'))
LIB=Path(os.getenv('HT_LIB',HOME/'.langcore-vts-kit/lib'))
EDITOR=Path(os.getenv('HT_EDITOR',HOME/'.langcore-vts-kit/PSD2Live'))
ORIGIN='http://studio.localhost/'
FILES=['live2dcubismcore.min.js','pixi-6.5.10.min.js','pixi-live2d-display-0.4.0.cubism4.min.js']
BASE=OUT/'元宝-Dplus/调参基线/Yuanbao.model3.json'
DEMO=[(BASE,'元宝 · 调参基线','yuanbao'),(OUT/'元宝-D/元宝-D/Yuanbao.model3.json','元宝 · D',''),(OUT/'元宝-Dplus/元宝-Dplus/Yuanbao.model3.json','元宝 · D+','')]
from native import dialog

class Session:
    def __init__(self):
        self.files={x:VENDOR/x for x in FILES}
        self.files.update({n:HERE/n for n in ['index.html','studio.css','studio.js']})
        self.mapping={}; self.seq=0;self.busy=False
    async def route(self,route):
        url=route.request.url
        if not url.startswith(ORIGIN):return await route.abort()
        key=urllib.parse.unquote(urllib.parse.urlsplit(url).path[1:]) or 'index.html'
        if key in self.mapping:
            return await route.fulfill(json=self.mapping[key])
        if key in self.files:
            return await route.fulfill(path=self.files[key])
        await route.abort()
    def model(self,f,name='',preset=None):
        f=Path(f).resolve();m=load(f)
        if not f.name.endswith('.model3.json') or m.get('Version')!=3:raise ValueError('请选择 Cubism 3+ 的 .model3.json')
        self.seq+=1
        prefix=f'p{self.seq}/'
        r=m['FileReferences']
        def file(s):
            p=(f.parent/s).resolve()
            if not p.is_relative_to(f.parent) or not p.is_file():raise ValueError('文件缺少或超出模型目录 '+s)
            if p.suffix.lower() not in ('.json','.png','.moc3','.webp','.jpg','.jpeg'):raise ValueError('不支持的文件 '+s)
            return p
        def asset(s):
            path=file(s);k=str(len(self.files))+path.suffix
            self.files[prefix+k]=path
            return k
        if not r.get('Textures'):raise ValueError('模型缺少纹理')
        refs=dict(Moc=asset(r['Moc']),Textures=[asset(x) for x in r['Textures']])
        if r.get('Physics'):refs['Physics']=asset(r['Physics'])
        labels={i['Id']:i['Name'] for i in load(file(r['DisplayInfo'])).get('Drawables',[])} if r.get('DisplayInfo') else {}
        address=prefix+'view.model3.json'
        self.mapping[address]={'Version':3,'FileReferences':refs,'Groups':m.get('Groups',[])}
        return dict(url=ORIGIN+address,name=name or f.parent.name,labels=labels,profile=load(HERE/'profiles'/(preset+'.json')) if preset else None,readyModel=preset=='',physics=bool(refs.get('Physics')))
    async def action(self,op,data=None):
        if op=='init':return [n if f.is_file() else None for f,n,p in DEMO]
        if op=='demo':return self.model(*DEMO[int(data)])
        if op=='draft':return draft(data)
        if op=='links':return expanded(data)
        if op=='solve':return project(data['profile'],data['sample'])
        if op=='joins':return adjust(data['profile'],data['plan'],data['sample'])
        if op=='preset':
            if data not in ['yuanbao','yuanbao_d','aurelia']:raise ValueError('未知预设')
            return load(HERE/'profiles'/(data+'.json'))
        if op in ['model','profile','save','image']:
            f=dialog(op,'HeadTurn-'+datetime.datetime.now().strftime('%m%d-%H%M%S'))
            if not f:return None
            if op=='model':return self.model(f)
            if op=='profile':return load(f)
            if not f.lower().endswith('.png' if op=='image' else '.json') or f.lower().endswith(('model3.json','physics3.json','vtube.json','cdi3.json','exp3.json','motion3.json','pose3.json','userdata3.json')):raise ValueError('请另取一个新文件名')
            if op=='save':save(f,data)
            if op=='image':Path(f).write_bytes(base64.b64decode(data))
            return f
        if op=='bake':
            if self.busy:raise ValueError('请等待当前导出结束')
            if not (EDITOR/'PSD2Live.exe').is_file() or not (LIB/'p2l_session.py').is_file():raise ValueError('请在启动配置设置 HT_LIB、HT_EDITOR')
            f=dialog('source')
            if not f:return
            if Path(f).suffix.lower()!='.psd2live':raise ValueError('请选择 .psd2live 工程')
            parent=dialog('folder')
            if not parent:return
            self.busy=True
            try:
                return await asyncio.to_thread(self.run_bake,f,parent,data)
            finally:self.busy=False
    def run_bake(self,f,parent,data):
        out=Path(parent)/('HeadTurn-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S-%f'))
        with tempfile.TemporaryDirectory() as td:
            cfg=Path(td)/'profile.json'
            save(cfg,data)
            py=Path(sys.executable).with_name('python.exe')
            env=dict(os.environ,PYTHONUTF8='1',PYTHONDONTWRITEBYTECODE='1')
            cmd=[py if py.exists() else sys.executable,HERE/'headturn.py','bake','--core',VENDOR/FILES[0],'--lib',LIB,'--editor',EDITOR,'--source',f,'--out',out,'--profile',cfg]
            for attempt in range(3):
                if attempt:
                    out=Path(str(out)+'-retry')
                    cmd[cmd.index('--out')+1]=out
                result=subprocess.run(cmd,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,encoding='utf-8',errors='replace',creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
                if not result.returncode or 'Rig object checksum mismatch' not in result.stdout:break
            if result.returncode:raise ValueError(result.stdout.strip().splitlines()[-1][:260]+'  '+str(out))
            return dict(path=str(out),fit=load(out/'fit.json'),model=self.model(next((out/'export').glob('*.model3.json')),'已导出 · '+Path(f).stem,''))
async def run(check=None):
    from playwright.async_api import async_playwright
    for f in FILES:
        if not (VENDOR/f).is_file():raise FileNotFoundError(str(VENDOR/f))
    async with async_playwright() as pw:
        with tempfile.TemporaryDirectory(prefix='HeadTurn-',ignore_cleanup_errors=True) as tmp:
            session=Session()
            opts=['--disable-background-networking','--no-first-run','--disable-extensions','--disable-sync','--mute-audio','--enable-webgl','--ignore-gpu-blocklist','--disable-features=msEdgeSidebarV2']
            opts+=['--app=about:blank','--start-maximized'] if not check else ['--use-angle=swiftshader','--enable-unsafe-swiftshader']
            ctx=await pw.chromium.launch_persistent_context(tmp,channel='msedge',headless=bool(check),no_viewport=not check,args=opts,service_workers='block',accept_downloads=False,ignore_default_args=['about:blank'] if not check else [])
            try:
                await ctx.route('**/*',session.route)
                page=ctx.pages[0] if ctx.pages else await ctx.new_page()
                async def prompt(d):
                    import ctypes
                    result=ctypes.windll.user32.MessageBoxW(None,d.message,'HeadTurn Studio',0x40000|(0x124 if d.type=='confirm' else 0x40))
                    if result in [1,6]:await d.accept()
                    else:await d.dismiss()
                if not check:page.on('dialog',prompt)
                await page.expose_function('host',session.action)
                await page.goto(ORIGIN)
                if check:await check(page,session)
                elif not page.is_closed():await page.wait_for_event('close',timeout=0)
            finally:
                try:await ctx.close()
                except Exception:pass
if __name__=='__main__':
    try:asyncio.run(run())
    except Exception as e:
        if 'Target page, context or browser has been closed' not in str(e):
            import ctypes
            ctypes.windll.user32.MessageBoxW(None,str(e)[:750],'HeadTurn Studio',16)
