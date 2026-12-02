// Rasterize town-wide roads, gravel, terrain elevation, and house wall footprints
// into an RGBA texture for seamless material transitions everywhere in Kesarganj.
// R: signed distance to road/gravel edge | G: terrain elevation | B: distance to nearest building base.
function turnoffPaintMask(index,buffer){
  const origin=[16,0],step=.5,width=300,height=420;
  const cells=width*height;
  const coverage=new Uint8Array(cells), wallCov=new Uint8Array(cells), elevations=new Float32Array(cells);
  for(const m of index.objects){
    const isRoad=m.name==='road'||m.name==='gravel'||m.name==='Town turnoff ramp'||m.name==='Aarav ghat approach'||m.name==='Station bridge walkway';
    const isGround=m.name==='ground'||m.name==='bank';
    const isWall=m.flag===0&&['stone','cream','ochre','pink','brick','ivory','turquoise','teal','terracotta'].includes(m.name);
    if(!isRoad&&!isGround&&!isWall)continue;
    const positions=new Float32Array(buffer,m.p,m.vc*3), triangles=new Uint32Array(buffer,m.i,m.ic);
    for(let t=0;t<triangles.length;t+=3){
      const a=triangles[t]*3,b=triangles[t+1]*3,c=triangles[t+2]*3;
      if(isWall&&Math.min(positions[a+2],positions[b+2],positions[c+2])>14)continue;
      const x0=(positions[a]-origin[0])/step-.5,y0=(positions[a+1]-origin[1])/step-.5;
      const x1=(positions[b]-origin[0])/step-.5,y1=(positions[b+1]-origin[1])/step-.5;
      const x2=(positions[c]-origin[0])/step-.5,y2=(positions[c+1]-origin[1])/step-.5;
      const left=Math.max(0,Math.ceil(Math.min(x0,x1,x2))),right=Math.min(width-1,Math.floor(Math.max(x0,x1,x2)));
      const bottom=Math.max(0,Math.ceil(Math.min(y0,y1,y2))),top=Math.min(height-1,Math.floor(Math.max(y0,y1,y2)));
      if(left>right||bottom>top)continue;
      const den=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2);
      if(Math.abs(den)<1e-6)continue;
      for(let y=bottom;y<=top;y++)for(let x=left;x<=right;x++){
        const u=((y1-y2)*(x-x2)+(x2-x1)*(y-y2))/den;
        const v=((y2-y0)*(x-x2)+(x0-x2)*(y-y2))/den;
        const w=1-u-v;
        if(u<-.0001||v<-.0001||w<-.0001)continue;
        const cell=y*width+x;
        const z=u*positions[a+2]+v*positions[b+2]+w*positions[c+2];
        if(isRoad)coverage[cell]=1;
        else if(isGround)elevations[cell]=Math.max(elevations[cell],z);
        else if(isWall&&z<elevations[cell]+2.6)wallCov[cell]=1;
      }
    }
  }
  const distance=new Float32Array(cells).fill(100);
  const wallDist=new Float32Array(cells).fill(100);
  for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
    const i=y*width+x,r=coverage[i];
    if(r!==coverage[i-1]||r!==coverage[i+1]||r!==coverage[i-width]||r!==coverage[i+width])distance[i]=.5;
    if(wallCov[i])wallDist[i]=0;
  }
  for(const direction of [1,-1]){
    const start=direction===1?1:height-2,end=direction===1?height-1:0;
    const xs=direction===1?1:width-2,xe=direction===1?width-1:0;
    for(let y=start;y!==end;y+=direction)for(let x=xs;x!==xe;x+=direction){
      const i=y*width+x,row=i-direction*width;
      distance[i]=Math.min(distance[i],distance[i-direction]+1,distance[row]+1,distance[row-1]+1.414,distance[row+1]+1.414);
      wallDist[i]=Math.min(wallDist[i],wallDist[i-direction]+1,wallDist[row]+1,wallDist[row-1]+1.414,wallDist[row+1]+1.414);
    }
  }
  const pixels=new Uint8Array(cells*4);
  for(let i=0;i<cells;i++){
    const meters=distance[i]*step*(coverage[i]?1:-1);
    pixels[i*4]=Math.round(255*THREE.MathUtils.clamp(.5+meters/4.,0,1));
    pixels[i*4+1]=Math.round(255*THREE.MathUtils.clamp(elevations[i]/14.,0,1));
    pixels[i*4+2]=Math.round(255*THREE.MathUtils.clamp((wallDist[i]*step)/3.2,0,1));
    pixels[i*4+3]=255;
  }
  const texture=new THREE.DataTexture(pixels,width,height,THREE.RGBAFormat);
  texture.minFilter=texture.magFilter=THREE.LinearFilter;
  texture.needsUpdate=true;
  return {texture,bounds:new THREE.Vector4(...origin,width*step,height*step)};
}

// Stamp a static, world-space wash into the unused alpha channel of the edge atlas.
// Terrain uses the same samples on both sides of a road seam.
function bakeTreeContactWash(mask, roots, crowns, sampleGroundZ) {
  const {data, width, height} = mask.texture.image;
  const {x: left, y: bottom, z: spanX, w: spanY} = mask.bounds;
  const stepX = spanX / width, stepY = spanY / height;
  function stamp(x, y, rx, ry, strength) {
    const x0 = Math.max(0, Math.floor((x - rx - left) / stepX));
    const y0 = Math.max(0, Math.floor((y - ry - bottom) / stepY));
    const x1 = Math.min(width - 1, Math.floor((x + rx - left) / stepX));
    const y1 = Math.min(height - 1, Math.floor((y + ry - bottom) / stepY));
    for (let iy = y0; iy <= y1; iy++) {
      for (let ix = x0; ix <= x1; ix++) {
        const dx = (left + (ix + .5) * stepX - x) / rx;
        const dy = (bottom + (iy + .5) * stepY - y) / ry;
        const roughness = .12 * Math.sin(ix * 1.71 + iy * 2.2) * Math.cos(iy * 1.3);
        const edge = 1 - THREE.MathUtils.smoothstep(dx * dx + dy * dy + roughness, .16, .98);
        const i = (iy * width + ix) * 4 + 3;
        data[i] = Math.min(data[i], 255 - Math.round(edge * strength * 255));
      }
    }
  }
  for (const crown of crowns) {
    const spread = Math.min(6.5, crown.rad * 1.19);
    const rise = Math.max(0, crown.z - sampleGroundZ(crown.x, crown.y, crown.z - 8));
    const offset = Math.min(8, rise * .66);
    stamp(crown.x - offset * .48, crown.y + offset * .88, spread, spread * 1.12, .44);
  }
  for (const root of roots) {
    stamp(root.x, root.y, 1.1 + root.r * 2.3, 1.0 + root.r * 2.5, .78);
  }
  mask.texture.needsUpdate = true;
}
