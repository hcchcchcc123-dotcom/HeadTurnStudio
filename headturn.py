"""HeadTurnKit: sample, project and bake corrections on a fresh copy of a PSD2Live project."""
from pathlib import Path
import argparse,sys,json,subprocess
from draft import draft
from joins import adjust,expanded,dynamics
from project import project,residual,neutral

def load(file):
    return json.loads(Path(file).read_text(encoding='utf-8-sig'))

def save(file,data):
    Path(file).write_text(json.dumps(data,indent=1,ensure_ascii=False,allow_nan=False),encoding='utf-8')

def sample(core,model,profile,dest):
    subprocess.run(['node',str(Path(__file__).with_name('sample.mjs')),str(core),str(model),str(profile or '-'),str(dest)],check=True)
    return load(dest)

def export(c,folder):
    folder.mkdir()
    settings={k:'true' for k in ('physics','display_info','user_data','hidden_parts','hidden_meshes')}
    settings['guide_parts']='false'
    c.call('project_export_target',dict(state=c.state(),target='vtube-studio',output_directory=str(folder),settings=settings))
    return load(next(folder.glob('*.vtube-studio.report.json')))['losses']

def edit(c,plan,cfg):
    domains={}
    ax,ay=(cfg['axes'][k] for k in 'xy')
    for warp,target in plan['cages'].items():
        mesh=c.call('workspace_inspect',dict(target=target))[0]
        if not (0 < mesh['mesh_stats']['vertices'] and mesh.get('parent')):
            raise ValueError('Expected mesh with existing local parent '+target)
        x,y,u,v=mesh['mesh_stats']['bounds']
        domains['warp:'+warp]=[x,y,u,v]
        if max(abs(z) for z in [x,y,u,v])>3:raise ValueError('Cage needs normalized parent bounds')
        c.edit('rig_create_warp',id=warp,name='HeadTurn / '+target[5:],targets=[target],fit_local=False,rows=8,columns=8)
        for step in plan['geometry']:
            if step['target']!='warp:'+warp:continue
            for op in step['operations']:
                if op['type']=='translate':
                    dx,dy=op['delta'];op['delta']=[(u-x)*dx,(v-y)*dy]
                elif op['type']=='scale':
                    px,py=op['pivot'];op['pivot']=[x+(u-x)*px,y+(v-y)*py]
    grid={a['id']:a['keys'] for a in (ax,ay)}
    for target in sorted({r['target'] for r in plan['seed']}):
        info=c.call('workspace_inspect',dict(target=target))[0]
        axes=info.get('axes') or {}
        if axes and target.startswith('mesh:'):
            raise ValueError('Existing mesh poses need a non-destructive cage: '+target)
        for axis,vals in axes.items():
            if axis not in grid or not set(vals)<=set(grid[axis]):
                raise ValueError('Preserve existing grid, adapt profile or use an independent warp: '+target+' '+axis)
    for target in sorted({r['target'] for r in plan['opacity']}):
        info=c.call('workspace_inspect',dict(target=target))[0]
        chan=next(ch for ch in info['channels'] if ch['channel']=='opacity')
        if chan['axes']!={ax['id']:[ax['keys'][0],0,ax['keys'][-1]]}:raise ValueError('Unsupported opacity channel '+target)
    for cmd,edits in [('keyform_apply',plan['seed']),('keyform_apply',plan['opacity']),('rig_deform',plan['geometry'])]:
        for i in range(0,len(edits),48):
            c.edit(cmd,changes=edits[i:i+48])
        print(cmd,len(edits),flush=True)
    return domains

def bake(opt,cfg,out):
    sys.path.insert(0,str(opt.lib.resolve()))
    import p2l_session
    projectfile=opt.source.resolve()
    with p2l_session.session(out/'session',opt.editor.resolve(),timeout=420) as c:
        c.call('project_open',dict(state=c.state(),path=str(projectfile),discard_unsaved=True))
        summary=c.call('workspace_overview',dict(limit=1))[0]
        if summary['canvas']!=cfg['canvas']:raise ValueError('Canvas mismatch')
        source=out/'baseline'
        save(out/'baseline-losses.json',export(c,source))
        data=sample(opt.core,source,opt.profile,out/'before.json')
        plan=project(cfg,data)
        save(out/'plan.json',plan)
        domains=edit(c,plan,cfg)
        dynamics(c,source,cfg)
        if cfg.get('joins'):
            save(out/'links.json',expanded(cfg))
            export(c,out/'pass1')
            sampled=sample(opt.core,out/'pass1',out/'links.json',out/'pass1.json')
            jobs=adjust(cfg,plan,sampled,domains)
            save(out/'joins.json',jobs)
            for i in range(0,len(jobs),48): c.edit('rig_deform',changes=jobs[i:i+48])
        save(out/'applied.json',plan)
        audit=c.call('workspace_audit',dict(include_keyforms=True,max_issues_per_category=200))[0]
        save(out/'audit.json',audit)
        print('audit',audit['summary'],flush=True)
        if not audit['ok']:raise RuntimeError('See audit.json')
        c.call('project_save_as',dict(state=c.state(),path=str(out/projectfile.name)))
        save(out/'losses.json',export(c,out/'export'))
    result=sample(opt.core,out/'export',opt.profile,out/'after.json')
    errors=residual(plan,result)
    drift=max(abs(x-y) for n,v in neutral(data).items() for x,y in zip(v['xy'],neutral(result)[n]['xy']))
    summary={'max_neutral_anchor_drift':drift,'peak_error_px':errors}
    save(out/'fit.json',summary)
    print(summary)
    if drift>.1:raise RuntimeError('Neutral pose drift detected')
    if max(errors.values(),default=0)>.05*cfg['head']['radius']:raise RuntimeError('Projection residual high, review fit.json')

def main():
    a=argparse.ArgumentParser()
    a.add_argument('mode',choices=['scan','plan','bake'])
    a.add_argument('--core',type=Path,required=True)
    a.add_argument('--out',type=Path,required=True)
    for arg in ('profile','model','lib','editor','source'):
        a.add_argument('--'+arg,type=Path)
    opt=a.parse_args()
    required={'scan':['model'],'plan':['model','profile'],'bake':['profile','lib','source','editor']}[opt.mode]
    for arg in required:
        if not getattr(opt,arg):a.error('Missing --'+arg)
    out=opt.out.resolve()
    out.mkdir(parents=True,exist_ok=False)
    if opt.mode=='scan':
        raw=sample(opt.core,opt.model,None,out/'index.json')
        save(out/'draft.json',draft(raw))
        return
    cfg=load(opt.profile);save(out/'profile.json',cfg)
    if not cfg.get('rules') or 'head' not in cfg or set(cfg.get('axes',{}))!={'x','y'}:
        raise ValueError('Incomplete profile. Check anchors, head, rules and axes.')
    if opt.mode=='plan':
        data=sample(opt.core,opt.model,opt.profile,out/'before.json')
        save(out/'plan.json',project(cfg,data))
    else:bake(opt,cfg,out)

if __name__=='__main__':main()
