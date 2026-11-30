"""Phone-readable plan and elevation strip, generated from the same world data."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from math import cos, sin, pi, hypot
import sys
from world import D,xy,river,height,bank_distance,points,sample,WATER

out=Path(sys.argv[1])
out.mkdir(parents=True,exist_ok=True)
im=Image.new('RGB',(1250,1610),'#eee7d6')
d=ImageDraw.Draw(im)
fonts={k:'/usr/share/fonts/truetype/dejavu/DejaVu'+f+'.ttf' for k,f in [('serif','Serif'),('bold','Sans-Bold'),('sans','Sans'),('mono','SansMono')]}
def f(size,face='sans'): return ImageFont.truetype(fonts[face],size)
def txt(p,t,size=22,color='#282e29',face='sans',**k):d.text(p,t,font=f(size,face),fill=color,**k)
txt((57,42),'WORLD DEVELOPMENT   /   FIG. 01',23,'#596155','mono')
txt((52,72),'Kesarganj',82,'#292c26','serif')
txt((57,176),'The river bend',34,'#586653','serif')
d.line([(57,226),(1193,226)],fill='#b2ab98',width=2)
txt((1192,99),'LAYOUT  /  01',21,'#746955','mono',anchor='ra')
txt((1192,135),'TERRAIN STUDY',20,'#746955','mono',anchor='ra')
mx,my=279,247
sx,sy=3.73,4.42
def p(x,y):return (mx+(x+25)*sx,my+(220-y)*sy)
d.rounded_rectangle((57,245,1193,1270),22,fill='#e8dfc9')
# Fine hill shading uses the actual elevation equation, not an invented backdrop.
for yi in range(1,220):
    for xi in range(-25,169):
        x,y=xi+.5,yi+.5
        z=height(x,y);g=height(x,y+.65)-height(x+.65,y)
        if bank_distance(x,y)<0:
            t=min(1,abs(bank_distance(x,y))/14)
            c=(int(112-30*t),int(152-16*t),int(145-13*t))
        else:
            shade=max(-14,min(13,int(g*25)))
            v=min(1,max(0,z/13))
            c=(int(176-48*v)+shade,int(183-38*v)+shade,int(126-37*v)+shade)
        a,b=p(xi,yi+1),p(xi+1,yi);d.rectangle([a,b],fill=c)
for x,y,rx,ry in D['ponds']:
    d.ellipse([p(x-rx,y+ry),p(x+rx,y-ry)],fill='#7a9e85',outline='#607e6e',width=2)

for y in (D['highway_y'],D['riverside_rail_y']):
    a,b=p(16,y),p(164,y)
    d.line((a,b),fill='#595a51',width=15 if y>100 else 10)
    if y>100:
        d.line((a,b),fill='#d6ceba',width=2)
    else:
        for x in range(16,164,3):
            d.line((p(x,y-1.65),p(x,y+1.65)),fill='#d4c5a4',width=2)
for r in D['routes']:
    pts=[p(*a) for a in points(r)]
    if r['mode']=='boat':
        for i,v in enumerate(sample(points(r),.75)):
            if i%5<2:
                a,b=p(*v);d.ellipse((a-3,b-3,a+3,b+3),fill='#fff2c7')
    else:
        dw=max(5,round(r['width']*2))
        d.line(pts,fill='#888468',width=dw+3,joint='curve')
        d.line(pts,fill='#e8d5ae',width=dw,joint='curve')
# Exact plan points; labels are offset from the terraced street rather than printed over it.
labels=[
    ('highway','01','Highway bridge',303),('entry','02','Town turnoff',367),
    ('rhea','03','Rhea’s house',434),('tower','04','Watchtower & garden',506),
    ('houses','05','Old houses & gullies',570),('tea','06','Kabir’s tapri',676),
    ('kabir','07','Kabir’s house',730),('aarav','08','Aarav’s house',801),
    ('ghat','09','Ghat & boat jetty',880),('rail','10','Railway crossing',1082),
    ('station','11','Station / Platform 2',1168)]
for key,num,name,yy in labels:
    x,y=p(*xy(key))
    d.line(((265,yy+10),(280,yy+10),(x,y)),fill='#514f3e',width=2)
    d.ellipse((x-5,y-5,x+5,y+5),fill='#fff0c8',outline='#3f473b',width=2)
    txt((74,yy),num,16,'#8a6c50','mono')
    txt((103,yy-2),name,14 if len(name)>18 else 17,'#353932','bold')
for key,name,yy in [('tank','Water tank',600),('vikram','Vikram’s balcony',667),('temple','Boat-only temple',867),('landing','Temple jetty',934),('east_pond','Jungle pool',740)]:
    x,y=p(*xy(key))
    d.line(((986,yy+9),(966,yy+9),(x,y)),fill='#514f3e',width=2)
    d.ellipse((x-5,y-5,x+5,y+5),fill='#fff0c8',outline='#3f473b',width=2)
    txt((992,yy),name,17,'#353932','bold')
txt((1050,298),'↑',32,'#555f4f','serif',anchor='ma')
txt((1050,339),'UPHILL',18,'#596155','mono',anchor='ma')
x,y=p(*xy('pond'));txt((x-11,y+48),'FOREST POND',13,'#3a4d3b','mono',anchor='ma')
d.line(((930,1158),(962,1158)),fill='#f0d2a1',width=7);txt((973,1150),'Land route',17)
for x in range(931,961,8):d.ellipse((x,1189,x+4,1193),fill='#fff2c7',outline='#648474')
txt((973,1183),'Boat route',17)
txt((76,1233),'LANDMARKS FROM YOUR SKETCH  •  DISTANCES PROVISIONAL',18,'#596155','mono')
# A single oblique cut through the boat approach. Vertical scale exaggerated.
txt((57,1303),'SECTION A',20,'#596155','mono')
txt((57,1333),'Ghat to temple',39,'#34382e','serif')
txt((1194,1332),'ELEVATION EXAGGERATED',17,'#746955','mono',anchor='ra')
a,b=(58,58),(147,73)
profile=[(a[0]+(b[0]-a[0])*i/144,a[1]+(b[1]-a[1])*i/144) for i in range(145)]
def px(i):return 62+1120*i/144
def py(z):return 1489-9.4*z
zl=[height(x,y) for x,y in profile]
flood=[i for i,z in enumerate(zl) if z<WATER]
d.rectangle((px(min(flood)),py(WATER),px(max(flood)),py(-6.4)),fill='#9eb4a1')
poly=[(px(i),py(z)) for i,z in enumerate(zl)]
d.polygon([*poly,(px(144),py(-6.4)),(px(0),py(-6.4))],fill='#b7a583')
d.line(poly,fill='#586653',width=3)
d.line(((px(min(flood)),py(WATER)),(px(max(flood)),py(WATER))),fill='#60877a',width=3)
txt((122,1427),'Town bank',18,'#56584e','bold')
txt((550,1449),'Boat crossing',18,'#56584e','bold',anchor='ma')
txt((970,1392),'Temple rise',18,'#56584e','bold')
txt((57,1572),'KESARGANJ   /   PROVISIONAL BLOCKOUT',17,'#596155','mono')
im.save(out/'Kesarganj - Town Atlas.png',optimize=True)
