"""Project a shared head pivot onto calibrated 2-D material anchors. No editor dependencies."""
from math import sin,cos,radians,hypot,isfinite

def dims(p):
    a,b,c,d=p['box']
    return c-a,d-b

def neutral(data):
    return next(r['points'] for r in data['poses'] if all(v==0 for v in r['key'].values()))

def project(cfg,data):
    h=cfg['head']
    pivot=h['pivot']
    R=h['radius']
    if R<=0 or len(pivot)!=2 or min(cfg['canvas'])<=0:raise ValueError('Invalid pivot or canvas')
    if cfg['canvas']!=data['canvas']:raise ValueError('Profile canvas differs from the runtime canvas')
    ax,ay=(cfg['axes'][k] for k in 'xy')
    for a in [ax,ay]:
        keys=a['keys']
        if not (keys==sorted(set(keys)) and 0 in keys and keys[0]<0<keys[-1] and len(keys)<=11):
            raise ValueError('Need an ordered axis including zero and both extremes')
        _,lo,default,hi=next(p for p in data['parameters'] if p[0]==a['id'])
        if (lo,default,hi)!=(keys[0],0,keys[-1]):raise ValueError('Check default and endpoints of '+a['id'])
    if ax['id']==ay['id'] or len(data['poses'])!=len(ax['keys'])*len(ay['keys']):raise ValueError('Invalid grid')
    ref=neutral(data)
    tracked=h['track']
    if not tracked:raise ValueError('Need at least one reference point')
    rules={}
    for rule in cfg['rules']:
        for i,name in enumerate(rule['anchors']):
            if name in rules or name in tracked:raise ValueError('Duplicate or locked anchor '+name)
            follow=rule.get('follow',[None]*len(rule['anchors']))[i]
            if follow is not None and (follow not in ref or follow==name):raise ValueError('Bad follow target')
            rules[name]=(rule,follow)
    if len({ref[n]['id'] for n in rules})!=len(rules):raise ValueError('Each mesh may be edited once')
    if {ref[n]['id'] for n in rules} & {ref[n]['id'] for n in tracked}:raise ValueError('Reference mesh cannot be edited')
    for idx,(name,(_,lead)) in enumerate(rules.items()):
        if lead in rules and lead not in list(rules)[:idx]:raise ValueError('Place parent before follower')
    def norm(k,a):
        v=k[a['id']]
        return v/abs(a['keys'][-1 if v>=0 else 0])
    todo=[]; seed=[]; alpha=[]; goal=[]; cages={}
    for pose in data['poses']:
        key=pose['key']; pts=pose['points']
        x,y=norm(key,ax),norm(key,ay)
        a,b=radians(h['yaw']*x),radians(h['pitch']*y)
        origin=[sum(pts[t]['xy'][k]-ref[t]['xy'][k] for t in tracked)/len(tracked) for k in (0,1)]
        aims={}; spans={}
        for name,(rule,lead) in rules.items():
            base=ref[name]; now=pts[name]; target='mesh:'+base['id']
            if rule.get('cage'):
                warp='WarpProjection'+str(list(rules).index(name))
                cages[warp]=target
                target='warp:'+warp
            pos=base['xy']; live=now['xy']
            X,Y=pos[0]-pivot[0],pos[1]-pivot[1]
            s=1 if X>=0 else -1
            far,near=max(0,s*x),max(0,-s*x)
            if lead is not None:
                dest=aims.get(lead,pts[lead]['xy'])
                stretch=spans.get(lead,[1,1]) if rule.get('inheritScale') else [1,1]
                pred=[dest[k]+(pos[k]-ref[lead]['xy'][k])*stretch[k] for k in (0,1)]
            else:
                # Orthographic projection after yaw, then pitch in the rotated frame.
                Z=R*rule.get('depth',0)
                z1=Z*cos(a)-X*sin(a)*h.get('pitchParallax',1)
                dx=X*(cos(a)-1)*rule.get('compress',1)+Z*sin(a)
                dy=Y*(cos(b)-1)-z1*sin(b)
                dx+=s*R*(near*rule.get('nearOut',0)-far*rule.get('farInset',0))
                pred=[pos[0]+origin[0]+dx,pos[1]+origin[1]+dy]
            mix=rule.get('blend',[1,1])
            aim=[live[k]+mix[k]*(pred[k]-live[k]) for k in (0,1)]
            aims[name]=aim
            w0=dims(base); w=dims(now)
            factor=[1.,1.]
            for k,attr in enumerate(('width','height')):
                if attr in rule:
                    both,f,n=rule[attr]
                    ratio=1+(both-1)*x*x+f*far+n*near
                    factor[k]=ratio*w0[k]/w[k]
                elif lead and rule.get('inheritScale'):
                    factor[k]=stretch[k]*w0[k]/w[k]
            spans[name]=[factor[k]*w[k]/w0[k] for k in (0,1)]
            seed.append(dict(op='seed',key=key,target=target))
            if x==y==0:continue
            offset=[(aim[k]-live[k])/w[k] for k in (0,1)]
            if any(not isfinite(i) or abs(i)>.75 for i in offset) or not all(.64<=i<=1.55 for i in factor):
                raise ValueError('Excessive local correction on '+name+' '+str(key)+' '+str((offset,factor)))
            ops=[]
            if any(abs(t-1)>1e-5 for t in factor):
                pt=[(pos[k]-base['box'][k])/w0[k] for k in (0,1)]
                ops.append(dict(type='scale',factors=factor,pivot=pt))
            shift=dict(type='translate',delta=offset)
            if 'influence' in rule:
                if rule.get('cage'):raise ValueError('Influence uses the local mesh domain')
                brush=rule['influence']
                loc=[(pos[k]-base['box'][k])/w0[k]+brush.get('offset',[0,0])[k] for k in (0,1)]
                shift['selection']=dict(center=loc,radius=brush['radius'],hardness=brush['hardness'])
            ops.append(shift)
            # A shallow cap: the painted centre travels further than the silhouette.
            # Combine a recessed shell and the projected depth of the central tuft.
            if 'cap' in rule:
                if rule.get('cage'):raise ValueError('Cap uses the local mesh domain')
                cap=rule['cap']; dz=R*cap['relief']
                parallax=[dz*sin(a)/w[0],-dz*cos(a)*sin(b)*cap.get('vertical',0)/w[1]]
                ops.append(dict(type='translate',delta=[-v for v in parallax]))
                center=[(pos[k]-base['box'][k])/w0[k]+offset[k]-parallax[k] for k in (0,1)]
                ops.append(dict(type='translate',delta=parallax,selection=dict(
                    center=center,radius=cap['radius'],hardness=cap.get('hardness',.15))))
            todo.append(dict(target=target,key=key,operations=ops))
            goal.append(dict(anchor=name,key=key,from_xy=live,aim=aim))
    for row in cfg.get('opacity',[]):
        sign=1 if ref[row['anchor']]['xy'][0]>pivot[0] else -1
        for val in [ax['keys'][0],0,ax['keys'][-1]]:
            alpha.append(dict(op='set',target=row['target'],key={ax['id']:val},
                              channels={'opacity':row['far'] if sign*val>0 else 1}))
    return dict(cages=cages,seed=seed,opacity=alpha,geometry=todo,goals=goal)

def residual(plan,result):
    lookup={tuple(sorted(p['key'].items())):p['points'] for p in result['poses']}
    errors={}
    for g in plan['goals']:
        t=lookup[tuple(sorted(g['key'].items()))][g['anchor']]['xy']
        err=hypot(*(a-b for a,b in zip(t,g['aim'])))
        errors[g['anchor']]=max(errors.get(g['anchor'],0),err)
    return errors
