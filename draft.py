"""Suggest a profile from exported bounds. No project is changed here."""
import re

def draft(index):
    def clean(s):
        return re.sub(r'[\W_]+','',s.casefold())
    roles={'face':r'facebase|脸底|脸部底色|artmeshface',
           'ear':r'(?:ear|artmeshears?)[lr]|[左右]耳(?:朵)?',
           'lock':r'hairside[lr]|[左右](?:鬓发|鬓角|侧发)',
           'bun':r'bun[lr]|[左右](?:发髻|丸子头)',
           'hat':r'headwear|artmeshheadwear|帽子|帽身'}
    groups={r:[] for r in roles}
    for mesh in index['meshes']:
        if mesh['opacity']<.1:continue
        for k,pattern in roles.items():
            if any(re.fullmatch(pattern,clean(mesh[field])) for field in ('name','id')):
                groups[k].append(mesh)
                break
    axes={}
    for dim in 'xy':
        key='ParamAngle'+dim.upper()
        params=[a for a in index['parameters'] if a[0]==key]
        if params:
            _,lo,mid,hi=params[0]
            if lo<mid==0<hi:axes[dim]={'id':key,'keys':[lo,0,hi]}
    result={'canvas':index['canvas'],'axes':axes,'anchors':{},'rules':[]}
    if len(groups['face'])!=1:
        result['notes']='Identify one face mesh, its radius and rotation pivot. Check input axis IDs.'
        return result
    f=groups['face'][0]
    x,y,r,t=f['box']
    cx=(x+r)/2
    result['head']={'pivot':[cx,y+.67*(t-y)],'radius':(r-x)/2,'yaw':20,'pitch':12,
                    'track':['face'],'pitchParallax':.4}
    result['anchors']['face']={'layer':f['id']}
    # Prefer the screen position over suffix conventions. Unrecognised layers stay untouched.
    for role,depth in [('ear',-.05),('lock',.08),('bun',-.05),('hat',.12)]:
        names=[]
        for i,m in enumerate(sorted(groups[role],key=lambda item:sum(item['box'][::2]))):
            name=role+str(i+1)
            result['anchors'][name]={'layer':m['id']}
            names.append(name)
        if names:
            result['rules'].append({'anchors':names,'depth':depth,'cage':True,
                                    'compress':.55,'blend':[.32,.22]})
    result['notes']='Draft only. Confirm role, position, mesh parent and axes before baking. No at means mean of mesh vertices.'
    return result
