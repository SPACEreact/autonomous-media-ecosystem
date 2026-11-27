"""CPU-only layered 2.5D renderer and measured visual / final media quality gates."""
from __future__ import annotations

from dataclasses import dataclass
import copy
import json
import math
import re
import shutil
import subprocess
from threading import Timer
from pathlib import Path

from PIL import Image, ImageColor, ImageDraw, ImageFont

from loops.common.factory_clips import CLIP_FPS, CLIP_W, CLIP_H, FRAME_BYTES, scene_clips

W,H = 270,480
FPS = 24
OUT_WIDTH,OUT_HEIGHT = 540,960
REVISION = 1
WHITE = (255,251,240)


@dataclass
class QualityError(Exception):
    gate: str
    detail: str

    def __str__(self):
        return f"{self.gate}: {self.detail}"


def command(args,cwd=None,timeout=45):
    try:
        return subprocess.run(args,cwd=cwd,encoding="utf-8",capture_output=True,check=True,timeout=timeout)
    except subprocess.CalledProcessError as exc:
        raise RuntimeError(f"{Path(args[0]).name}: {exc.stderr.strip()[-900:]}") from None


def require_media():
    for name in ("ffmpeg","ffprobe"):
        if not shutil.which(name):
            raise RuntimeError(f"Missing {name}: install FFmpeg with libx264 and libflite")
    ff = command(["ffmpeg","-hide_banner","-encoders"]).stdout
    if "libx264" not in ff:
        raise RuntimeError("FFmpeg must include libx264")
    flite = command(["ffmpeg","-hide_banner","-filters"]).stdout
    if not re.search(r"\bflite\s",flite):
        raise RuntimeError("FFmpeg must be built with libflite for local narration")


def base_recipe(cfg):
    style=cfg["visual_style"]
    return {
        "engine_revision":REVISION,
        "prompt_template":"{mood}; layered {motif}; keep captions legible",
        "lighting_shader":{"warmth":10},
        "staging_25d":{"parallax_px":style["parallax_px"],"motif":style["motif"]},
        "contrast_mix":style["contrast_mix"],
        "ffmpeg_flags":{"preset":"veryfast","crf":21},
    }


def refine(params,error):
    result=copy.deepcopy(params)
    if error.gate == "visual_contrast":
        result["contrast_mix"]=min(100,params["contrast_mix"]+50)
    elif error.gate == "media":
        # A cleaner encode may address timing/stream decode issues. Do not
        # lower the QA threshold to approve broken audio or output.
        result["ffmpeg_flags"]={"preset":"fast","crf":max(17,params["ffmpeg_flags"]["crf"]-2)}
    return result


def rgb(value):
    return ImageColor.getrgb(value)


def mix(a,b,f):
    return tuple(round(x+(y-x)*f) for x,y in zip(a,b))


def luminance(rgb_triplet):
    def linear(x):
        x/=255
        return x/12.92 if x<=0.04045 else ((x+0.055)/1.055)**2.4
    return sum(k*linear(c) for k,c in zip((0.2126,0.7152,0.0722),rgb_triplet))


def assets(cfg,recipe):
    style=cfg["visual_style"]
    colors={k:rgb(v) for k,v in style["palette"].items()}
    sky=mix(colors["sky"],colors["accent"],recipe["lighting_shader"]["warmth"]/300)
    horizon=colors["horizon"]
    bg=Image.new("RGB",(W,H))
    brush=ImageDraw.Draw(bg)
    for y in range(H):
        brush.line((0,y,W,y),fill=mix(sky,horizon,min(1,y/(H*0.72))))
    panel=mix(horizon,(13,16,26),recipe["contrast_mix"]/100)
    a,b=sorted((luminance(WHITE),luminance(panel)))
    return {"colors":colors,"panel":panel,"contrast":(b+.05)/(a+.05),"background":bg,
            "direction":recipe["prompt_template"].format(mood=style["mood"],motif=recipe["staging_25d"]["motif"])}


def visual_qa(layers,cfg):
    if layers["contrast"]*100 < cfg["qa"]["min_contrast_x100"]:
        raise QualityError("visual_contrast",f"caption contrast {layers['contrast']:.2f}:1 below configured threshold")


def font(size):
    # Bundled Pillow font, so workers don't need matching system fonts.
    return ImageFont.load_default(size=size)


CAPTION_FONT=font(16)
LABEL_FONT=font(12)


def wrap(draw,text,maximum):
    lines=[""]
    for word in text.split():
        if draw.textlength(word,font=CAPTION_FONT)>maximum:
            raise QualityError("script","A word cannot fit the caption safe area")
        candidate=(lines[-1]+" "+word).strip()
        if draw.textlength(candidate,font=CAPTION_FONT)>maximum:
            lines.append(word)
        else:
            lines[-1]=candidate
    if len(lines)>5:
        raise QualityError("script","Caption needs more than five lines")
    return "\n".join(lines)


def draw_motif(draw,motif,x,y,t,color):
    if motif=="lamp":
        draw.ellipse((x-67,y-13,x+67,y+22),fill=(57,31,43))
        draw.pieslice((x-52,y-21,x+52,y+37),0,180,fill=color)
        tip=x+round(math.sin(t*5)*4)
        draw.polygon([(x-12,y-11),(tip,y-58),(x+12,y-11)],fill=(255,160,65))
        draw.ellipse((x-6,y-29,x+6,y-11),fill=WHITE)
    elif motif=="book":
        draw.polygon([(x-61,y-18),(x-9,y-11),(x,y),(x+9,y-11),(x+61,y-18),
                      (x+61,y+26),(x,y+39),(x-61,y+26)],fill=color)
        draw.line((x,y,x,y+39),fill=(65,40,44),width=2)
    elif motif=="bars":
        for i,h in enumerate((22,39,62)):
            draw.rectangle((x-45+i*32,y+31-h,x-25+i*32,y+31),fill=color)
    else:
        draw.ellipse((x-35,y-35,x+35,y+35),fill=color)


def frames(script,layers,recipe,cfg,clips):
    colors=layers["colors"]
    staging=recipe["staging_25d"]
    for scene_no,scene in enumerate(script["scenes"],1):
        count=scene["duration_sec"]*FPS
        source=clips.get(scene_no)
        screen=None
        caption=wrap(ImageDraw.Draw(layers["background"]),scene["narration"],195)
        for n in range(count):
            t=n/FPS
            parallax=round(staging["parallax_px"]*math.sin(n/max(1,count-1)*math.pi/2))
            frame=layers["background"].copy()
            d=ImageDraw.Draw(frame)
            d.polygon([(-70,287),(25-parallax//3,190),(111-parallax//3,260),
                       (202-parallax//3,179),(W+40,253),(W+40,H),(-70,H)],
                      fill=mix(colors["foreground"],colors["horizon"],.32))
            d.polygon([(-54,263),(75-parallax,242),(150-parallax,298),
                       (248-parallax,216),(W+50,260),(W+50,H),(-54,H)],
                      fill=colors["foreground"])
            if source is None:
                draw_motif(d,staging["motif"],W//2+parallax//5,235,t,colors["accent"])
            else:
                if n % (FPS // CLIP_FPS) == 0:
                    screen=Image.frombytes("RGB",(CLIP_W,CLIP_H),source.read(FRAME_BYTES))
                frame.paste(screen,(18,73))
            d.rounded_rectangle((18,309,235,424),radius=10,fill=layers["panel"])
            d.multiline_text((29,322),caption,font=CAPTION_FONT,fill=WHITE,spacing=3)
            d.rounded_rectangle((18,37,235,62),radius=7,fill=(13,16,26))
            d.text((25,44),cfg["display_name"][:31],font=LABEL_FONT,fill=WHITE)
            d.rectangle((18,431,18+int(217*(n+1)/count),434),fill=colors["accent"])
            yield frame.tobytes()


def audio(script,voice,folder):
    tracks=[]
    for index,scene in enumerate(script["scenes"],1):
        text=folder/f"narration_{index}.txt"
        track=folder/f"spoken_{index}.wav"
        at_length=folder/f"scene_{index}.wav"
        text.write_text(scene["narration"],encoding="utf-8")
        # Fixed filenames in cwd avoid ffmpeg filter string escaping/injection.
        command(["ffmpeg","-nostdin","-y","-v","error","-f","lavfi","-i",
                 f"flite=textfile={text.name}:voice={voice}","-ar","24000",track.name],folder)
        measured=probe(track)["format"]["duration"]
        if float(measured)>scene["duration_sec"]-.12:
            raise QualityError("script",f"Narration exceeds scene {index} time; shorten or extend it")
        command(["ffmpeg","-nostdin","-y","-v","error","-i",track.name,"-af","apad",
                 "-t",str(scene["duration_sec"]),at_length.name],folder)
        tracks.append(at_length)
    listing=folder/"audio.txt"
    listing.write_text("".join(f"file '{p.name}'\n" for p in tracks),encoding="utf-8")
    output=folder/"voice.wav"
    command(["ffmpeg","-nostdin","-y","-v","error","-f","concat","-safe","1","-i",listing.name,
             "-c","copy",output.name],folder)
    return output


def render(script,layers,recipe,cfg,folder,voice_path,clip_paths):
    output=folder/"video.mp4"
    fmt=recipe["ffmpeg_flags"]
    argv=["ffmpeg","-nostdin","-y","-v","error","-f","rawvideo","-pix_fmt","rgb24","-s",f"{W}x{H}",
          "-r",str(FPS),"-i","pipe:0","-i",str(voice_path),
          "-map","0:v:0","-map","1:a:0","-vf",f"scale={OUT_WIDTH}:{OUT_HEIGHT}:flags=lanczos",
          "-c:v","libx264","-threads","2","-preset",fmt["preset"],"-crf",str(fmt["crf"]),
          "-pix_fmt","yuv420p","-c:a","aac","-movflags","+faststart",str(output)]
    with (folder/"ffmpeg.log").open("wb") as log:
        with subprocess.Popen(argv,stdin=subprocess.PIPE,stderr=log) as proc:
            watchdog=Timer(180,proc.kill)
            watchdog.daemon=True
            watchdog.start()
            try:
                with scene_clips(clip_paths) as clips:
                    for frame in frames(script,layers,recipe,cfg,clips):
                        proc.stdin.write(frame)
                proc.stdin.close()
                if proc.wait(timeout=60):
                    raise RuntimeError("FFmpeg encode failed; inspect ffmpeg.log")
            except BrokenPipeError:
                proc.wait(timeout=5)
                raise RuntimeError("FFmpeg stopped reading frames; inspect ffmpeg.log") from None
            except BaseException:
                proc.kill()
                raise
            finally:
                watchdog.cancel()
                watchdog.join()
    return output


def probe(path):
    run=command(["ffprobe","-v","error","-show_streams","-show_format","-of","json",str(path)])
    return json.loads(run.stdout)


def final_qa(path,script,layers,cfg):
    expected=sum(s["duration_sec"] for s in script["scenes"])
    try:
        result=probe(path)
        video=[s for s in result["streams"] if s["codec_type"]=="video"]
        audio_streams=[s for s in result["streams"] if s["codec_type"]=="audio"]
        if len(video)!=1 or len(audio_streams)!=1:
            raise QualityError("media","Expected one video and one audio stream")
        v,a=video[0],audio_streams[0]
        duration=float(result["format"]["duration"])
        if (v["width"],v["height"])!=(OUT_WIDTH,OUT_HEIGHT) or abs(duration-expected)>.15:
            raise QualityError("media","Incorrect vertical resolution or total duration")
        if (abs(float(a["duration"])-expected)>.15 or abs(float(v["duration"])-expected)>.15
                or int(v["nb_frames"])!=expected*FPS):
            raise QualityError("media","Stream lengths or frame count do not match the script")
        volumes=[]
        start=0
        for scene in script["scenes"]:
            length=scene["duration_sec"]
            volume=command(["ffmpeg","-nostdin","-hide_banner","-v","info","-xerror","-ss",str(start),
                            "-i",str(path),"-t",str(length),"-vn","-af","volumedetect","-f","null","-"])
            level=re.search(r"mean_volume:\s+(-?[\d.]+) dB",volume.stderr)
            if level is None or float(level[1])<cfg["qa"]["min_audio_db"]:
                raise QualityError("media",f"Missing or silent narration in scene {len(volumes)+1}")
            volumes.append(float(level[1]))
            start+=length
    except (KeyError,ValueError,RuntimeError) as exc:
        raise QualityError("media",str(exc)) from exc
    return {"duration":duration,"width":v["width"],"height":v["height"],
            "audio_mean_db_by_scene":volumes,"frame_count":int(v["nb_frames"]),
            "caption_contrast":round(layers["contrast"],2),"qa_score":100}
