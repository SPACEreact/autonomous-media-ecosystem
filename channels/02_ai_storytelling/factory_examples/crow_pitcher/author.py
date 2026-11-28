"""Draw original cut-paper inserts; the shared factory assembles and QA-checks the film."""
from __future__ import annotations

import argparse
from hashlib import sha256
import json
import math
from pathlib import Path
import random
import subprocess

from PIL import Image, ImageDraw

SIDE, FPS = 360, 24
CHANNEL = "02_ai_storytelling"
SOURCE = "https://www.loc.gov/static/collections/childrens-book-selections/articles-and-essays/aesop/012.html"
PITCHER = [(155,126),(255,126),(255,155),(278,176),(294,221),(289,271),(269,302),(163,302),
           (142,276),(140,233),(146,187),(160,154)]
STONE_TIMES=(1.6,3.25,4.90)
STONE_X=(208,230,188)
WATER=(271,232,192,151)


def ease(x):
    x=min(1,max(0,x))
    return x*x*(3-2*x)


def background():
    im=Image.new("RGB",(SIDE,SIDE))
    d=ImageDraw.Draw(im)
    for y in range(SIDE):
        x=y/SIDE
        d.line((0,y,SIDE,y),fill=(round(249-51*x),round(215-55*x),round(169-60*x)))
    d.ellipse((231,23,294,86),fill="#f7e5b4")
    d.polygon([(0,115),(86,71),(147,107),(240,88),(360,129),(360,213),(0,213)],fill="#d9a878")
    d.polygon([(0,137),(105,108),(191,145),(307,109),(360,144),(360,239),(0,239)],fill="#c79670")
    d.polygon([(0,219),(79,193),(173,209),(277,175),(360,204),(360,360),(0,360)],fill="#bc855f")
    d.polygon([(0,308),(66,298),(180,305),(285,288),(360,305),(360,360),(0,360)],fill="#a56d50")
    rng=random.Random(2026)
    for _ in range(3000):
        x,y=rng.randrange(SIDE),rng.randrange(SIDE)
        shade=rng.choice((-9,-6,4,6))
        d.point((x,y),fill=tuple(max(0,min(255,v+shade)) for v in im.getpixel((x,y))))
    return im


BG=background()
MASK=Image.new("1",(SIDE,SIDE))
ImageDraw.Draw(MASK).polygon([(166,135),(246,135),(246,160),(271,189),(283,230),(279,270),
                              (262,291),(171,291),(151,266),(150,230),(157,193),(171,158)],fill=1)


def shape(draw,pts,color):
    draw.polygon([(round(x),round(y)) for x,y in pts],fill=color)


def crow(d,head_x,head_y,tip_x,tip_y):
    shape(d,[(45,173),(20,239),(57,218),(72,202)],"#30263f")
    d.ellipse((36,147,103,206),fill="#30273d")
    shape(d,[(44,163),(75,151),(92,163),(84,182),(49,196),(58,178)],"#4b4058")
    shape(d,[(56,177),(79,168),(67,185),(45,198)],"#635166")
    shape(d,[(82,177),(71,159),(head_x-17,head_y-8),(head_x+7,head_y+13)],"#30273d")
    d.ellipse((head_x-19,head_y-18,head_x+20,head_y+20),fill="#29243a")
    shape(d,[(head_x+12,head_y+2),(tip_x,tip_y),(tip_x-4,tip_y+10),(head_x+11,head_y+14)],"#503a46")
    shape(d,[(head_x+17,head_y+6),(tip_x,tip_y),(tip_x-9,tip_y+3)],"#d59b5c")
    d.ellipse((head_x+2,head_y-7,head_x+9,head_y),fill="#f1cf96")
    d.point((head_x+6,head_y-5),fill="#211a2e")
    d.line((66,195,61,218,69,220),fill="#483849",width=4)
    d.line((80,196,83,217,93,219),fill="#483849",width=4)


def draw_frame(scene,t):
    image=BG.copy()
    d=ImageDraw.Draw(image)
    d.ellipse((122,288,321,325),fill="#895840")
    d.ellipse((32,205,107,225),fill="#825539")
    d.rounded_rectangle((27,213,115,231),radius=5,fill="#bd936b",outline="#a57556",width=2)
    d.line((37,220,95,220),fill="#d5aa7b",width=2)

    # Fixed side-on camera: the pitcher is opaque in the setup, cutaway thereafter.
    d.ellipse((156,114,253,142),fill="#704737")
    d.line((257,165,290,149,315,161,326,188,310,226,286,239),fill="#7d493b",width=14,joint="curve")
    d.line((258,162,292,148,316,160,324,188,307,224,287,237),fill="#be7751",width=7,joint="curve")
    d.polygon(PITCHER,fill="#ba744c",outline="#804635",width=3)
    shape(d,[(162,133),(178,137),(174,174),(159,210),(158,271),(170,298),(154,280),(146,232),(154,188),(164,155)],"#e4a66d")
    d.ellipse((156,115,253,142),fill="#e7ad75",outline="#87503d",width=2)
    d.ellipse((166,122,244,136),fill="#644139")
    if scene==0:
        for y in (210,238,267):
            d.line((152,y,190,y+9,248,y+9,284,y),fill="#d48c5a",width=2)
        f=ease((t-1.15)/1.2)*(1-ease((t-3.0)/.55))
        crow(d,111+9*f,117+16*f,152+31*f,124+12*f)
        return image

    if scene==2:
        y=float(WATER[-1])
        drops=3
    else:
        y=float(WATER[0])
        drops=0
        for index,at in enumerate(STONE_TIMES):
            y+=(WATER[index+1]-WATER[index])*ease((t-at)/.42)
            drops+=t>=at
    inner=Image.new("RGB",(SIDE,SIDE),"#694638")
    di=ImageDraw.Draw(inner)
    di.polygon([(156,144),(189,151),(189,299),(146,299)],fill="#845946")
    di.rectangle((135,round(y),300,308),fill="#247d85")
    di.rectangle((135,round(y+4),300,308),fill="#367b80")
    di.line((135,round(y),300,round(y)),fill="#b7ead8",width=4)
    di.line((142,round(y+13),298,round(y+13)),fill="#438d87",width=1)
    for n in range(drops):
        x=STONE_X[n]
        di.ellipse((x-10,271-(n%2)*2,x+10,288-(n%2)*2),fill="#343044",outline="#807e8e",width=2)
    image.paste(inner,mask=MASK)
    d=ImageDraw.Draw(image)
    d.line((165,135,169,157,155,195,150,232,153,264,169,291,258,291,279,268,283,232,273,193,246,160,246,136),
           fill="#efb97e",width=4,joint="curve")

    if scene==1:
        # Each pebble hits the *previous* line. Only then does the visible line rise.
        for index,at in enumerate(STONE_TIMES):
            x=STONE_X[index]
            phase=(t-(at-.67))/.67
            if 0<=phase<1:
                px=169+(x-169)*ease(phase/.48)
                py=102+phase**1.7*(WATER[index]-102)-26*math.sin(math.pi*phase)
                d.ellipse((px-9,py-8,px+9,py+8),fill="#433848",outline="#d1ae98",width=2)
            age=t-at
            if 0<=age<=.38:
                width=round(26*age/.38)+5
                d.arc((x-width,y-4,x+width,y+6),0,180,fill="#e0f7df",width=2)
        f=max((math.sin(math.pi*max(0,min(1,(t-at+.8)/.8))) for at in STONE_TIMES),default=0)
        crow(d,113+4*f,104-3*f,157+21*f,109-6*f)
    else:
        f=ease((t-.5)/1.2)
        crow(d,115+22*f,108+32*f,161+46*f,114+37*f)
        if t>1.6:
            x=207
            span=4+round(12*((t-1.6)%1))
            d.arc((x-span,y-4,x+span,y+6),0,185,fill="#e0f7df",width=2)
    return image


def make_clip(path,scene,seconds):
    argv=["ffmpeg","-v","error","-nostdin","-y","-f","rawvideo","-pix_fmt","rgb24",
          "-s",f"{SIDE}x{SIDE}","-framerate",str(FPS),"-i","pipe:0","-an","-c:v","libx264",
          "-pix_fmt","yuv420p","-threads","2","-movflags","+faststart",str(path)]
    with subprocess.Popen(argv,stdin=subprocess.PIPE) as worker:
        try:
            for n in range(seconds*FPS):
                worker.stdin.write(draw_frame(scene,n/FPS).tobytes())
            worker.stdin.close()
            if worker.wait(timeout=25):
                raise RuntimeError("Could not render original clip")
        except BaseException:
            worker.kill()
            raise


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--work",type=Path,required=True)
    args=parser.parse_args()
    clips=args.work/"assets"
    clips.mkdir(parents=True,exist_ok=True)
    scenes=[]
    for i,(seconds,line,passage) in enumerate((
        (5,"The crow saw water, but his beak could not reach it.","opening paragraph"),
        (8,"He dropped in pebbles, one at a time. With each pebble, the water rose.","second paragraph"),
        (5,"At last, the water was high enough for a drink.","second paragraph"),
    )):
        name=f"crow-pitcher-{i+1}.mp4"
        path=clips/name
        make_clip(path,i,seconds)
        scenes.append({"duration_sec":seconds,"narration":line,
                       "evidence":{"url":SOURCE,"locator":f"The Crow & the Pitcher, {passage}",
                                   "reviewed_narration":line},
                       "local_clip":{"path":name,"sha256":sha256(path.read_bytes()).hexdigest(),
                                     "review_note":"Original procedural artwork. Internal visual proof only."}})
    seed={"channel_id":CHANNEL,"source_id":"aesop:1919:crow-pitcher:internal-v1",
          "visual_goal_tag":"tactile_cutaway_reveal",
          "rights_note":"Internal original retelling. Aesop, 1919 Rand McNally edition (Library of Congress item 19014083, U.S. public domain). New copy and artwork; no scans, quoted text, or third-party media. No release-market clearance claimed.",
          "script":{"title":"The Crow and the Pitcher","scenes":scenes}}
    path=args.work/"crow-pitcher.json"
    path.write_text(json.dumps(seed,indent=2)+"\n",encoding="utf-8")
    print(path)


if __name__=="__main__":
    main()
