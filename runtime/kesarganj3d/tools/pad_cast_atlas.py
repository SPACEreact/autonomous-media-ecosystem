# Edge-pad the texture atlas of each cast GLB (fill the gaps between UV islands with the nearest island colour)
# so low resolutions never sample the empty background. Usage: python pad_cast_atlas.py out/world/cast3d/NAME.glb ...
import sys, json, struct, io, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
def rd(p):
    b=open(p,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); o=20+n; bl=struct.unpack('<I',b[o:o+4])[0]; return j, bytearray(b[o+8:o+8+bl])
def acc(j,bin,i):
    a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; dt={5126:np.float32,5125:np.uint32,5123:np.uint16,5121:np.uint8}[a['componentType']]
    k={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]; off=v.get('byteOffset',0)+a.get('byteOffset',0)
    return np.frombuffer(bytes(bin[off:off+a['count']*k*np.dtype(dt).itemsize]),dt).reshape(a['count'],k)
for p in sys.argv[1:]:
    j,bin=rd(p); m=j['meshes'][0]['primitives'][0]
    uv=acc(j,bin,m['attributes']['TEXCOORD_0']); tri=acc(j,bin,m['indices']).reshape(-1,3)
    ii=j['images'][0]; v=j['bufferViews'][ii['bufferView']]; o=v.get('byteOffset',0); raw=bytes(bin[o:o+v['byteLength']])
    im=Image.open(io.BytesIO(raw)).convert('RGB'); W,H=im.size
    mask=Image.new('L',(W,H),0); d=ImageDraw.Draw(mask)
    pts=uv*[W,H]
    for t in tri: d.polygon([tuple(pts[k]) for k in t],fill=255,outline=255)
    mk=ndimage.binary_dilation(np.array(mask)>0,iterations=2)
    a=np.array(im); _,ind=ndimage.distance_transform_edt(~mk,return_indices=True); a=a[ind[0],ind[1]]
    buf=io.BytesIO(); Image.fromarray(a).save(buf,'JPEG' if ii.get('mimeType')=='image/jpeg' else 'PNG',quality=90); nb=buf.getvalue()
    # rebuild: put new image at the end of the bin, point the view at it
    pad=(-len(bin))%4; bin+=b'\0'*pad; v['byteOffset']=len(bin); v['byteLength']=len(nb); bin+=nb; bin+=b'\0'*((-len(bin))%4)
    j['buffers'][0]['byteLength']=len(bin)
    js=json.dumps(j).encode(); js+=b' '*((-len(js))%4)
    out=struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(bin))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(bin),0x004E4942)+bytes(bin)
    open(p,'wb').write(out); print(p,W,H,ii.get('mimeType'),round(mask.getbbox() and np.mean(np.array(mask)>0),2),len(out))
