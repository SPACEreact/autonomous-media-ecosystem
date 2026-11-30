from random import Random
from math import sin,cos,exp,pi
from pathlib import Path
r=Random(808)
W,H=735,1050
s=[f'<svg xmlns="http://www.w3.org/2000/svg" height="{H}" width="{W}" viewBox="0 0 {W} {H}">']
def add(x):s.append(x)
def path(d,c,o=1,stroke='none',sw=1):
 add(f'<path d="{d}" fill="{c}" opacity="{o:.3f}" stroke="{stroke}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round"/>')
def ellipse(x,y,a,b,c,o=1):
 add(f'<ellipse cx="{x:.2f}" cy="{y:.2f}" rx="{a:.2f}" ry="{b:.2f}" fill="{c}" opacity="{o:.3f}"/>')
def poly(ps,c,o=1):
 path('M'+' L'.join(f'{x:.2f} {y:.2f}' for x,y in ps)+'Z',c,o)
def fs(q):return r.choice(q)
add('''<defs>
<linearGradient id="air" x2=".28" y2="1"><stop stop-color="#385355"/><stop offset=".46" stop-color="#8f9875"/><stop offset=".83" stop-color="#dcca82"/><stop offset="1" stop-color="#e8bb79"/></linearGradient>
<linearGradient id="water" x1=".32" y1="0" x2=".43" y2="1"><stop stop-color="#b9ac69"/><stop offset=".23" stop-color="#778a64"/><stop offset=".63" stop-color="#385d58"/><stop offset="1" stop-color="#263f3e"/></linearGradient>
<radialGradient id="amber"><stop stop-color="#ffedab"/><stop offset=".47" stop-color="#e7c47d"/><stop offset="1" stop-color="#cea76a" stop-opacity="0"/></radialGradient>
<linearGradient id="stone" x1=".9" y1=".18" x2=".27" y2="1"><stop stop-color="#686b51"/><stop offset=".56" stop-color="#3c4f47"/><stop offset="1" stop-color="#172c2b"/></linearGradient>
<linearGradient id="bark" x2="1" y2=".2"><stop stop-color="#111e23"/><stop offset=".72" stop-color="#27352f"/><stop offset="1" stop-color="#626445"/></linearGradient>
<filter id="reflection-soft" x="-.3" y="-.3" width="1.6" height="1.6"><feGaussianBlur stdDeviation="20"/></filter>
<clipPath id="riverclip"><path d="M0 474Q143 416 238 450Q343 469 438 433Q550 408 735 480V916H0Z"/></clipPath>
<clipPath id="stairsclip"><path d="M0 699 Q96 681 232 734 L352 717 489 695 550 706 622 804 735 879V1050H0Z"/></clipPath>
</defs>''')
path('M0 0H735V1050H0Z','url(#air)')
# High atmospheric layers are a single luminous opening, not separate scenic subjects.
ellipse(520,375,342,240,'url(#amber)',.82)
for i in range(92):
 x=r.gauss(438,180);y=r.uniform(96,445)
 path(f'M{x:.1f} {y:.1f} q{r.uniform(22,83):.1f} -8 {r.uniform(66,183):.1f} -{r.uniform(5,21):.1f}','none',r.uniform(.035,.13),fs(['#eddb9b','#bcb88b','#7d8b73']),r.uniform(.8,4.5))
# Far slopes and layered tree masses. Atmospheric contrast falls back into the valley.
def skyline(base,step,ch,strokes,pal):
 pts=[(-30,base)]
 for x in range(-30,790,step):
  y=base-ch*(.14+.54*sin(x/144+base)+r.uniform(-.3,.74))
  pts.append((x,y))
 poly([(-30,562),*pts,(785,566)],pal[0])
 for i in range(strokes):
  x=r.uniform(-35,785);p=min(pts[1:],key=lambda v:abs(v[0]-x));y=p[1]+r.uniform(-9,34)
  a=r.uniform(1.3,14)
  b=a*r.uniform(.27,.96);dx=a*r.uniform(-.46,.49)
  path(f'M{x-a:.2f} {y+b*.22:.2f}q{a*.25:.2f} {-b*.95:.2f} {a*.77:.2f} {-b*.84:.2f}q{a*.94+dx:.2f} {-b*.67:.2f} {a*1.10:.2f} {b*.85:.2f}q{-a*.57:.2f} {b*.68:.2f} {-a*1.87:.2f} {-b*.01:.2f}Z',fs(pal),r.uniform(.37,.93))
skyline(318,37,69,420,['#849477','#89987b','#949d7d'])
skyline(369,24,82,520,['#617b68','#71907b','#7f947a','#5a7768'])
path('M0 424 Q73 365 187 390 Q269 400 304 445 Q384 416 425 369 Q475 340 507 369 Q545 391 596 389 Q652 350 735 398 L735 560H0Z','#465f52')
skyline(414,19,69,680,['#465f52','#526e59','#62795e','#3a594f'])
# Distant India-specific stone shikhara, one amber threshold and half-hidden base.
path('M508 430 L512 373 518 372 Q528 354 537 319 L545 301 551 322 Q561 354 575 370 L575 426Z','#5c6851')
path('M520 407 L523 374 530 368 Q538 348 545 309 Q552 349 564 369 L570 374 570 413 Z','#aa9a68')
path('M545 310 Q538 346 533 369 L546 374 550 360Z','#d1b779')
path('M545 314 Q560 347 563 368 L573 375 573 415 556 409 556 375Z','#827853')
for i in range(7):
 y=334+i*5.1;w=5+(i/7)*17
 path(f'M{545-w} {y} q{w} 3 {2*w} 0','none',.65,fs(['#776d51','#b6a16c']),1.2)
path('M508 397 L576 396 586 402 583 405 508 406Z','#ba9f65')
path('M508 406 L583 405V423L508 429Z','#7e7958')
path('M535 423 L535 407 Q539 400 544 407 L544 423Z','#e8c789')
path('M544 301 l0 -9 3 7 -1 5Z','#c4a66b')
path('M0 469 Q111 429 210 447 Q353 477 433 441 Q494 412 563 420 Q646 404 735 461 V547 H0Z','#536856')
for i in range(495):
 x=r.uniform(0,735);y=443+17*sin(x/93)+r.gauss(0,12)
 a=r.uniform(1.1,11);b=r.uniform(1.2,7.3)
 path(f'M{x-a:.2f} {y:.2f}q{a*.82:.2f} {-b:.2f} {2*a:.2f} {-b*.24:.2f}q{-a*.28:.2f} {b*1.24:.2f} {-2*a:.2f} {b*.24:.2f}Z',fs(['#556b57','#637b60','#485f53','#72836a']),r.uniform(.24,.86))
for i in range(32):
 x=r.uniform(105,700);y=r.uniform(407,476)
 path(f'M{x-80:.2f} {y:.2f} Q{x:.2f} {y-12:.2f} {x+146:.2f} {y+2:.2f}','none',.11,'#decea2',r.uniform(1.0,10))
# River: thin horizon and one long interrupted ribbon of brass that widens toward viewer.
path('M0 474Q143 416 238 450Q343 469 438 433Q550 408 735 480V916H0Z','url(#water)')
add('<g clip-path="url(#riverclip)">')
add('<g filter="url(#reflection-soft)">')
path('M474 437 Q490 406 583 436 Q506 474 548 502 Q578 537 552 583 Q493 625 600 697 Q628 727 686 799 L286 815 Q320 772 350 714 Q368 667 361 629 Q348 591 422 558 Q458 509 441 484 Q432 471 474 437Z','#e2bc6e',.53)
add('</g>')
for i in range(1600):
 y=r.uniform(446,928);t=(y-446)/482
 center=516-105*t+36*sin(t*13)
 x=(r.gauss(center,18+119*t) if i<1010 else r.uniform(-10,750))
 sx=r.uniform(1.2,10+50*t)
 if i<1010 and abs(x-center)< (33+119*t):p=('#dfc382','#f1d799','#d6ba75','#b49560','#b7a870','#8b9164');op=r.uniform(.26,.71)
 else:p=('#315750','#436e63','#65806b','#7d8e71','#95a282');op=r.uniform(.15,.64)
 path(f'M{x-sx:.2f} {y:.2f} q{sx*.47:.2f} {r.uniform(-2,1):.2f} {2*sx:.2f} -{r.uniform(0,3.1):.2f} q-{sx*.72:.2f} {r.uniform(1.2,4):.2f} -{2*sx:.2f} {r.uniform(1.2,3.4):.2f}Z',fs(p),op)
add('</g>')
# A small ferry is a stroke in the reflection, not another focal object.
path('M590 561 Q623 564 643 555 L635 565 Q624 573 598 569Z','#4b5345',.82)
path('M594 563 L632 562','none',.78,'#ac9a6c',1.1)
path('M604 575 q21 1 41 -4','none',.53,'#ac9a6c',1)
# Surfaces of the ghat bend with the bank rather than forming a ruled plaza.
path('M0 699 Q96 681 232 734 L352 717 489 695 550 706 622 804 735 879V1050H0Z','url(#stone)')
add('<g clip-path="url(#stairsclip)">')
for j in range(8):
 y=702+j*26+j*j*3.0
 a=y-13;b=y+22+j*3.7
 p=[(-60,a),(110,a-13),(250,a+12),(420,a-14),(531,a-29),(660,a+12),(788,a+16),(782,b+26),(595,b+9),(370,b-6),(220,b+12),(10,b+7)]
 poly(p,fs(['#354945','#47594c','#526051','#40564e']),.91)
 path(f'M-10 {a-2}Q115 {a-10} 238 {a+9}T467 {a-20}Q523 {a-37} 584 {a-13}T780 {a+13}','none',.79,'#747659',2+min(j,4))
 for k in range(8):
  x=k*104+r.uniform(-34,25)
  path(f'M{x:.1f} {a+1:.1f}l{r.uniform(-27,31):.1f} {b-a:.1f}','none',.47,'#263c36',2.6)
for i in range(1450):
 x=r.uniform(0,750);y=r.uniform(689,1065);w=r.uniform(.45,13)
 d=r.uniform(-.9,1)
 path(f'M{x:.2f} {y:.2f}q{w*.48:.2f} {1.2*d:.2f} {w:.2f} {d:.2f}q-{w*.42:.2f} {r.uniform(.2,1.9):.2f} -{w:.2f} {r.uniform(.5,1.8):.2f}Z',fs(['#b2a17a','#83916d','#455c50','#273e36','#527455','#7d8564']),r.uniform(.11,.52))
add('</g>')
# Shadow cliff and riverbank giant peepal: silhouette structure first, foliage strokes last.
path('M0 0H735V34 Q589 20 523 57 Q467 81 404 72 Q371 100 322 84 Q292 111 263 129 Q219 160 184 171 Q171 222 131 255 Q111 320 86 356 Q108 397 58 475 Q68 510 41 544 Q74 615 60 678 Q100 724 159 766 Q100 799 133 858 L180 948 240 1050H0Z','#182a29')
path('M0 0H236 Q184 111 115 166 Q102 248 74 298 Q52 374 55 447 Q44 494 62 559 Q55 618 68 676 Q83 737 143 786 Q92 783 92 848 Q117 916 162 949 Q151 1012 220 1050H0Z','url(#bark)')
path('M19 859 Q65 784 47 693 Q85 751 92 838 Q117 874 171 906 Q117 902 65 891 Q53 921 46 989 L0 1050V988Z','#293a32')
path('M29 539 Q79 409 48 341 Q80 244 133 191 Q160 156 207 112 L219 109 Q134 219 109 283 Q83 352 80 428 Q64 520 50 579Z','#54624c',.76)
path('M60 227 Q88 189 135 164 Q148 154 184 139 L213 95 Q265 83 317 45 Q365 12 424 0H523 Q450 30 411 68 Q363 82 310 123 Q278 139 246 152 Q178 161 141 199 Q111 231 69 264Z','#2e4339')
path('M106 167 Q193 132 227 75 Q270 31 322 0 H380 Q321 38 294 71 Q244 96 215 128 Q183 161 106 189Z','#677457',.54)
for i in range(240):
 y=r.uniform(72,1034);x=r.uniform(-10,90 if y>220 else 180)
 x+=sin(y/91)*14
 d=r.uniform(7,51)
 path(f'M{x:.2f} {y:.2f} q{r.uniform(-4,8):.2f} {d*.47:.2f} {r.uniform(-2,12):.2f} {d:.2f}','none',r.uniform(.12,.46),fs(['#152826','#304237','#697254','#7f7954','#172a29']),r.uniform(.4,2.4))
# A combination of fuzzy canopy clusters and visible peepal leaf tips.
for i in range(2200):
 x=r.uniform(-28,760);y=r.uniform(-29,430)
 bound=299*exp(-max(0,x)/149)+54+24*sin(x/29)
 if y>bound+r.uniform(-25,28):continue
 a=r.uniform(1.9,15.4); b=r.uniform(1.1,7.7)
 pal=('#263c31','#314b3d','#375747','#43634b','#627652','#7e845d','#ac9c67') if y>bound-48 else ('#142825','#1c332d','#234033','#2c4639','#375247','#53694c')
 shape=fs(pal)
 dx=r.uniform(-1.3,1.3)*a
 path(f'M{x-a:.2f} {y:.2f}Q{x+dx:.2f} {y-b*1.8:.2f} {x+a*1.45:.2f} {y+b*.44:.2f}Q{x+dx:.2f} {y+b*2.1:.2f} {x-a:.2f} {y:.2f}Z',shape,r.uniform(.38,.82))
# Nearby ferns show character at the frame edge only.
for cx,cy,length in [(73,701,83),(95,796,100),(139,835,74),(29,914,119),(101,989,104),(658,934,82),(681,1010,118),(717,965,121),(54,633,64),(105,1009,142)]:
 for angle in (-1,-.65,-.32,0,.25,.55,.92):
  ex=cx+sin(angle)*length;ey=cy-cos(angle)*length
  mx=(cx+ex)*.5+angle*12;my=(cy+ey)*.5-16
  path(f'M{cx} {cy}Q{mx:.2f} {my:.2f} {ex:.2f} {ey:.2f}','none',.76,'#6c7f54',1.4)
  for j in range(1,8):
   t=j/9;x=(1-t)**2*cx+2*t*(1-t)*mx+t*t*ex;y=(1-t)**2*cy+2*t*(1-t)*my+t*t*ey
   z=12+10*sin(pi*t);pal=['#364f3d','#536c48','#758251','#708359','#87915b']
   for sign in (-1,1):
    dx=sign*z*cos(angle);dy=sign*z*sin(angle)-z*.35
    path(f'M{x:.2f} {y:.2f}Q{x+dx*.65:.2f} {y+dy*.4-4:.2f} {x+dx:.2f} {y+dy:.2f}Q{x+dx*.65:.2f} {y+dy*.7+5:.2f} {x:.2f} {y:.2f}Z',fs(pal),.88)
# Carefully limited flowers in the foreground.
for i in range(100):
 x=r.uniform(-12,178) if i<75 else r.uniform(628,760)
 y=r.uniform(714,1060);z=r.uniform(7,28)
 if r.random()<.63 and x>113 and y<840:continue
 path(f'M{x:.2f} {y:.2f}q-2 -{z*.55:.2f} 0 -{z:.2f}','none',.7,'#637c50',1.15)
 for a in range(5):
  ellipse(x+cos(a*1.26)*1.8,y-z+sin(a*1.26)*1.5,r.uniform(.65,1.8),r.uniform(.65,1.8),fs(['#c49870','#b89986','#a2848f','#d4ad79']),.83)
# Small backlit Rhea. Silhouette cues only; this is NOT a character model or face redesign.
add('<g transform="translate(368,655) scale(.82)">')
ellipse(18,146,35,6,'#25372f',.54)
path('M2 72 Q8 67 15 71 L22 113 17 142 6 141 8 117 -2 95Z','#223836')
path('M18 70 Q27 68 30 75 L39 106 47 132 41 139 29 113 16 94Z','#324541')
path('M5 138 L16 140 15 146 0 147 Q-4 143 5 138Z','#8e9680')
path('M40 136 l7 -6 8 4 -1 6 -12 2Z','#979c85')
path('M4 31 Q13 22 24 31 Q27 40 30 54 L32 79 Q19 83 0 74 L-2 52 Q-2 39 4 31Z','#926b45')
path('M4 31 Q15 25 23 32 L21 52 25 77 20 79 Q8 76 4 71 L8 50Z','#b5844e')
path('M22 32 Q30 34 31 47 L31 69 35 74 30 79 26 73 25 56Z','#b0875a')
path('M5 33 Q3 44 0 54 L2 72 -3 74 -6 55 -4 42Z','#624e39')
path('M31 69 l5 7 -1 5 -4 0 -4 -7Z','#bb8a67')
path('M3 14 Q4 3 14 1 Q26 1 29 9 L30 19 26 26 20 29 14 32 6 25Z','#423e33')
path('M21 8 Q27 10 30 17 L33 19 29 24 24 26 23 31 18 31 18 23Z','#9c7659')
path('M4 12 Q6 0 20 1 29 1 29 9 Q18 8 19 18 Q15 23 20 29 L13 30 7 23 Q-3 23 4 12Z','#2a3934')
path('M4 20 Q1 22 1 28 Q10 29 11 35 L8 42 3 41 5 35 Q-2 31 -1 25Z','#2b3b34')
path('M7 6 Q14 1 22 4 M22 32Q12 29 6 34 M21 43l3 17 M5 78l7 28','none',.65,'#d0a272',1.3)
add('</g>')
# Grain is fine and sparse, fully seeded; depth is composed by shape before detail.
for i in range(6000):
 x=r.uniform(0,W);y=r.uniform(0,H)
 ellipse(x,y,r.uniform(.20,.78),r.uniform(.15,.77),fs(['#d8d2a4','#192d2b','#485844']),r.uniform(.035,.15))
add('</svg>')
Path(__file__).with_name('ghat-storybook.svg').write_text('\n'.join(s))
