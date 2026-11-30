"""Original, scale-aware wet flagstone for the ghat. Blender shader only."""
from math import atan2, cos, sin

def apply_stone(bpy, start, stop, source):
    m=source.copy()
    m.name="Kesar sandstone • rain-darkened, dry noses"
    t=m.node_tree; t.nodes.clear()
    def node(k,label):
        n=t.nodes.new(k);n.label=label;return n
    def setv(n,k,val):
        if hasattr(val,'node'):t.links.new(val,n.inputs[k])
        else:n.inputs[k].default_value=val
    def math(k,a,b):
        n=node('ShaderNodeMath',k);n.operation=k
        setv(n,0,a);setv(n,1,b);return n.outputs[0]
    def vec(k,a,b):
        n=node('ShaderNodeVectorMath',k);n.operation=k
        setv(n,0,a);setv(n,1,b);return n.outputs[1 if k=='DOT_PRODUCT' else 0]
    def noise(v,s,d=2.):
        n=node('ShaderNodeTexNoise','Band-limited mineral variation')
        setv(n,'Vector',v);setv(n,'Scale',s);setv(n,'Detail',d)
        return n.outputs['Fac']
    def ramp(v,points,label):
        n=node('ShaderNodeValToRGB',label)
        for i,(p,c) in enumerate(points):
            e=n.color_ramp.elements[i] if i<2 else n.color_ramp.elements.new(p)
            e.position=p;e.color=(*c,1.)
        setv(n,'Fac',v)
        return n.outputs['Color']
    def mix(f,a,b,label):
        n=node('ShaderNodeMixRGB',label);setv(n,0,f);setv(n,1,a);setv(n,2,b);return n.outputs[0]
    pos=node('ShaderNodeNewGeometry','World scale in meters').outputs['Position']
    local=vec('SUBTRACT',pos,(*start,0))
    a=atan2(stop[1]-start[1],stop[0]-start[0])
    cv=node('ShaderNodeCombineXYZ','Coursing follows stair direction')
    setv(cv,'X',vec('DOT_PRODUCT',local,(-sin(a),cos(a),0)))
    # Give front faces distinct stone courses without changing any collision surfaces.
    upward=node('ShaderNodeNewGeometry','Slope filter').outputs['Normal']
    riser=math('SUBTRACT',1,math('ABSOLUTE',vec('DOT_PRODUCT',upward,(0,0,1)),0))
    step=vec('DOT_PRODUCT',local,(cos(a),sin(a),0))
    setv(cv,'Y',math('ADD',step,math('MULTIPLY',riser,.16)))
    uv=cv.outputs[0]
    brick=node('ShaderNodeTexBrick','Staggered hand-cut blocks')
    for k,v in {'Vector':uv,'Scale':1.,'Brick Width':.79,'Row Height':.43,'Color1':(.325,.238,.147,1),'Color2':(.225,.176,.126,1),'Mortar':(.098,.089,.068,1),'Mortar Size':.018,'Mortar Smooth':.016}.items():setv(brick,k,v)
    grain=vec('MULTIPLY',pos,(.83,1.72,7.8))
    broad=noise(grain,1.6,2)
    stone=ramp(broad,[(.25,(.12,.090,.055)),(.74,(.41,.324,.216)),(.50,(.28,.214,.134))],'Warm mineral layers')
    mottled=mix(.46,brick.outputs['Color'],stone,'Broken surface color')
    z=vec('DOT_PRODUCT',pos,(0,0,1))
    wet=ramp(math('ADD',z,math('MULTIPLY',broad,.44)),[(.45,(.90,.90,.90)),(1.85,(.07,.07,.07))],'Lower treads stay wetter')
    dark=mix(wet,mottled,(.104,.102,.084,1),'Wet stone darkens instead of turning blue')
    base=mix(math('MULTIPLY',brick.outputs['Fac'],.73),dark,(.082,.078,.060,1),'Quiet dark joints')
    gloss=math('ADD',.32,math('MULTIPLY',z,.30))
    gloss=math('MINIMUM',.84,gloss)
    fine=noise(vec('MULTIPLY',pos,(1.0,1.65,3.1)),23.,2)
    b=node('ShaderNodeBump','Subtle mineral breakup');setv(b,'Strength',.28);setv(b,'Distance',.033);setv(b,'Height',fine)
    joint=node('ShaderNodeBump','Shallow joints, not displacement');setv(joint,'Strength',.36);setv(joint,'Distance',.031)
    setv(joint,'Height',math('SUBTRACT',1,brick.outputs['Fac']));setv(joint,'Normal',b.outputs['Normal'])
    bs=node('ShaderNodeBsdfPrincipled','Non-metallic wet sandstone')
    setv(bs,'Base Color',base);setv(bs,'Normal',joint.outputs['Normal']);setv(bs,'Roughness',gloss)
    out=node('ShaderNodeOutputMaterial','Cinematic shader');setv(out,'Surface',bs.outputs[0])
    return m
