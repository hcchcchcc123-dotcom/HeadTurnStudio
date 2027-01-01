"""Editor-free regression checks. Run python -B test_projection.py."""
import unittest
from project import project,residual
from draft import draft

def example(scale=1):
    cfg={'canvas':[200*scale,240*scale],
         'axes':{a:{'id':a,'keys':[-1,0,1]} for a in ['x','y']},
         'head':{'pivot':[100*scale,120*scale],'radius':50*scale,'yaw':22,'pitch':14,'track':['centre']},
         'rules':[{'anchors':['left','right'],'depth':.12,'width':[1,-.08,.04]},
                  {'anchors':['ornament'],'follow':['left']}]}
    def pt(n,x):
        return {'id':n,'xy':[x*scale,120*scale],'box':[v*scale for v in [x-15,105,x+15,135]]}
    points={'centre':pt('base',100),'left':pt('west',42),'right':pt('east',158),'ornament':pt('gem',50)}
    data={'canvas':cfg['canvas'],'parameters':[['x',-1,0,1],['y',-1,0,1]],
          'poses':[{'key':{'x':x,'y':y},'points':points} for x in (-1,0,1) for y in (-1,0,1)]}
    return cfg,data

class Tests(unittest.TestCase):
    def test_size(self):
        self.assertEqual(project(*example())['geometry'],project(*example(4))['geometry'])
    def test_symmetry_and_follow(self):
        p=project(*example())
        a={(g['anchor'],*g['key'].values()):g['aim'] for g in p['goals']}
        self.assertEqual(len(a),24)
        for n,x,y in a:
            if n=='right':
                self.assertAlmostEqual(a[n,x,y][0]+a['left',-x,y][0],200)
                self.assertAlmostEqual(a[n,x,y][1],a['left',-x,y][1])
                self.assertAlmostEqual(a['ornament',x,y][0]-a['left',x,y][0],8)
        self.assertNotIn(('right',0,0),a)
    def test_refuse_feedback(self):
        c,s=example();c['rules'][0]['follow']=['ornament','ornament']
        with self.assertRaises(ValueError):project(c,s)
    def test_preserve_head(self):
        c,s=example();c['rules'][0]['anchors']=['centre']
        with self.assertRaises(ValueError):project(c,s)
    def test_omit_missing_layers(self):
        d=draft({'canvas':[300,400],'parameters':[], 'meshes':[
            {'id':'a','name':'脸底','opacity':1,'box':[1,2,30,40]},
            {'id':'b','name':'帽身','opacity':1,'box':[1,2,30,40]}]})
        self.assertEqual(list(d['anchors']),['face','hat1'])

if __name__=='__main__':unittest.main()
