"""Lightweight authored-layout and source-rig audit. No Blender required."""
from pathlib import Path
from collections import defaultdict, deque
import sys, struct, json
from math import hypot, cos, sin, tau
from world import D, xy, points, sample, bank_distance, height, river, stair_nodes

def reached(nodes, modes):
    graph=defaultdict(list)
    for r in D['routes']:
        if r['mode'] in modes:
            a,b=r['nodes'];graph[a].append(b);graph[b].append(a)
    visited=set(nodes);q=deque(nodes)
    while q:
        for v in graph[q.popleft()]:
            if v not in visited:
                visited.add(v);q.append(v)
    return visited

def check():
    walked=reached(['entry'], {'walk'})
    expected={'rhea','tower','houses','lane','tea','kabir','vikram','tank','aarav','ghat','dock','station'}
    assert expected<=walked, expected-walked
    assert {'landing','temple'}.isdisjoint(reached(['entry','highway','rail'], {'walk','highway'}))
    assert 'temple' in reached(['entry'], {'walk','boat'})
    assert xy('highway')[1]>xy('rhea')[1]>xy('tower')[1]>xy('tea')[1]>xy('aarav')[1]>xy('ghat')[1]>xy('rail')[1]>xy('station')[1]
    assert all(sum((a-b)**2 for a,b in zip(xy('tea'),xy(k)))**.5 <15 for k in ('kabir','vikram'))
    assert max((r['width'] for r in D['routes'] if r['nodes']==['tower','houses'])) < min(r['width'] for r in D['routes'] if r['nodes'] in (['entry','rhea'],['edge','underpass']))
    for r in D['routes']:
        check_pts=list(sample(points(r),.20))
        if r['mode']=='boat':
            # The two piers touch the water; no point of the actual crossing hits land.
            assert all(bank_distance(*p)<=0 for p in check_pts)
            assert min(bank_distance(*p) for p in check_pts)<-11
        elif r['nodes'] not in (['ghat','dock'],['landing','temple']):
            assert all(bank_distance(*p)>r['width']/2+.6 for p in check_pts),r
    for begin,end in (('ghat','dock'),('landing','temple')):
        pts=stair_nodes(begin,end)
        assert len(pts)>20
        assert max(abs(a[2]-b[2]) for a,b in zip(pts,pts[1:]))<.18
        assert all(z>=height(x,y) for x,y,z in pts)
    for y in (D['highway_y'],D['riverside_rail_y']):
        center,half=river(y)
        assert 15 < center-half < center+half <164
    for x,y,rx,ry in D['ponds']:
        assert all(bank_distance(x+rx*cos(tau*i/96),y+ry*sin(tau*i/96))>1 for i in range(96))
    print('OK: 12 land landmarks; temple only by boat in route graph; wet ferry path; two bridge spans; river steps <=18 cm; inner/outer street widths.')

def inspect_cast(folder):
    rows=[]
    for name in ('rhea','kabir','vikram','aarav'):
        source=folder/(name+'.glb')
        with source.open('rb') as stream:
            magic, version, _=struct.unpack('<4sII',stream.read(12))
            size, kind=struct.unpack('<II',stream.read(8))
            if (magic, version, kind)!=(b'glTF',2,0x4e4f534a):
                raise ValueError('Not a glTF 2 binary JSON chunk: '+str(source))
            d=json.loads(stream.read(size))
        rows.append(dict(character=name,skins=len(d.get('skins',[])),joints=[len(s.get('joints',[])) for s in d.get('skins',[])],clips=[a.get('name','<unnamed>') for a in d.get('animations',[])]))
    print(json.dumps(rows,indent=2))

if __name__=='__main__':
    check()
    if len(sys.argv)>1:inspect_cast(Path(sys.argv[1]))
