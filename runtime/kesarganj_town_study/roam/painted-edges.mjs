// Rasterize the real road and ground onto a small world-space paint mask.
// Red is signed distance to the road edge. Green stores terrain elevation.
function turnoffPaintMask(index,buffer){
  const origin=[43,149],step=.1,width=240,height=270;
  const cells=width*height;
  const coverage=new Uint8Array(cells), elevations=new Float32Array(cells);
  for(const m of index.objects){
    const isRoad=m.name==='road',isGround=m.name==='ground'||m.name==='bank';
    if(!isRoad&&!isGround)continue;
    const positions=new Float32Array(buffer,m.p,m.vc*3), triangles=new Uint32Array(buffer,m.i,m.ic);
    for(let t=0;t<triangles.length;t+=3){
      const a=triangles[t]*3,b=triangles[t+1]*3,c=triangles[t+2]*3;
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
        if(isRoad)coverage[cell]=1;
        else elevations[cell]=Math.max(elevations[cell],u*positions[a+2]+v*positions[b+2]+w*positions[c+2]);
      }
    }
  }
  const distance=new Float32Array(cells).fill(100);
  for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
    const i=y*width+x,r=coverage[i];
    if(r!==coverage[i-1]||r!==coverage[i+1]||r!==coverage[i-width]||r!==coverage[i+width])distance[i]=.5;
  }
  for(const direction of [1,-1]){
    const start=direction===1?1:height-2,end=direction===1?height-1:0;
    const xs=direction===1?1:width-2,xe=direction===1?width-1:0;
    for(let y=start;y!==end;y+=direction)for(let x=xs;x!==xe;x+=direction){
      const i=y*width+x,row=i-direction*width;
      distance[i]=Math.min(distance[i],distance[i-direction]+1,distance[row]+1,distance[row-1]+1.414,distance[row+1]+1.414);
    }
  }
  const pixels=new Uint8Array(cells*2);
  for(let i=0;i<cells;i++){
    const meters=distance[i]*step*(coverage[i]?1:-1);
    pixels[i*2]=Math.round(255*THREE.MathUtils.clamp(.5+meters/3,0,1));
    pixels[i*2+1]=Math.round(255*THREE.MathUtils.clamp(elevations[i]/12,0,1));
  }
  const texture=new THREE.DataTexture(pixels,width,height,THREE.RGFormat);
  texture.minFilter=texture.magFilter=THREE.LinearFilter;
  texture.needsUpdate=true;
  return {texture,bounds:new THREE.Vector4(...origin,width*step,height*step)};
}
