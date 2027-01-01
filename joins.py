"""Constrain only the overlap between two layers. Measure in the intermediate export."""
from project import neutral,dims
from copy import deepcopy

def expanded(profile):
    cfg=deepcopy(profile)
    for i,join in enumerate(cfg.get('joins',[])):
        for side in ['driver','target']:
            cfg['anchors'][f'_j{i}{side}']={'layer':cfg['anchors'][join[side]]['layer'],'at':join['at']}
    return cfg

def adjust(profile,plan,data,domains=None):
    domains=domains or {}
    rest=neutral(data)
    jobs={}
    cages={mesh:'warp:'+w for w,mesh in plan['cages'].items()}
    used={e['target'] for e in plan['geometry']}
    for i,j in enumerate(profile.get('joins',[])):
        src=f'_j{i}driver';dst=f'_j{i}target'
        base=rest[dst]
        mesh='mesh:'+base['id']
        target=cages.get(mesh,mesh)
        if target not in used or base['id']==rest[src]['id']:raise ValueError('Check overlap target')
        x,y,r,b=domains.get(target,[0,0,1,1])
        span=[r-x,b-y]
        ctr=[lo+(base['xy'][k]-base['box'][k])/dims(base)[k]*span[k] for k,lo in enumerate((x,y))]
        for pose in data['poses']:
            key=pose['key']
            if not any(key.values()):continue
            a,d=(pose['points'][n] for n in (src,dst))
            delta=[j['strength']*(a['xy'][k]-d['xy'][k])/dims(d)[k]*span[k] for k in (0,1)]
            if max(map(abs,delta))>.4:raise ValueError('Overlap too far apart')
            brush=dict(center=ctr,radius=j['radius']*min(span),hardness=j.get('hardness',.25))
            task=jobs.setdefault((target,tuple(key.items())),dict(target=target,key=key,operations=[]))
            task['operations'].append(dict(type='translate',delta=delta,selection=brush))
    return list(jobs.values())

def dynamics(c,path,cfg):
    """Rescale existing outputs in a regular, uniform chain without changing its input weights."""
    from headturn import load
    if not cfg.get('physicsGain'):return
    gs=load(next(path.glob('*.physics3.json')))['PhysicsSettings']
    for group,values in cfg['physicsGain'].items():
        g=next(k for k in gs if k['Id']==group)
        v=g['Vertices'][1:]
        if not v or not all(all(t[k]==v[0][k] for k in ['Radius','Delay','Mobility','Acceleration']) for t in v):
            raise ValueError('Requires a uniform chain')
        inputs=[dict(parameter=i['Source']['Id'],type=i['Type'].lower(),weight=i['Weight'],reflect=i['Reflect']) for i in g['Input']]
        outputs=[]
        for o in g['Output']:
            n=o['Destination']['Id']
            if o['Type']!='Angle':raise ValueError('Requires angle output')
            outputs.append(dict(parameter=n,vertex=o['VertexIndex'],weight=o['Weight'],scale=round(o['Scale']*values.get(n,1),5),reflect=o['Reflect']))
        if not set(values)<={o['parameter'] for o in outputs}:raise ValueError('Unknown physics output')
        c.edit('physics_put',id=group,name=cfg.get('groupNames',{}).get(group,group),inputs=inputs,outputs=outputs,
               segment_count=len(v),length=sum(t['Radius'] for t in v),delay=v[0]['Delay'],mobility=v[0]['Mobility'],acceleration=v[0]['Acceleration'])
