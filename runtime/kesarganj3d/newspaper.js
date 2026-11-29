import * as THREE from 'three';

export function makeNewspaper(scene) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 192;
  const cx = canvas.getContext('2d');
  cx.fillStyle='#ede2c8'; cx.fillRect(0,0,256,192);
  for (let i=0;i<2900;i++) {
    const x=(i*97+i*i*11)%256, y=(i*53+i*i*7)%192;
    cx.fillStyle=i%2?'rgba(78,55,39,.09)':'rgba(255,252,230,.22)';
    cx.fillRect(x,y,1+i%3,1);
  }
  cx.fillStyle='#373530'; cx.font='bold 22px serif'; cx.fillText('KESARGANJ',12,26);
  cx.fillRect(12,34,232,3); cx.fillRect(137,52,96,51);
  for (let column=0;column<3;column++) for(let i=0;i<19;i++){
    const y=49+i*7;
    if (column>0 && y<109) continue;
    cx.globalAlpha=.45; cx.fillRect(13+column*78,y,58+(i%3)*5,2);
  }
  cx.globalAlpha=1;
  const ink = new THREE.CanvasTexture(canvas); ink.colorSpace=THREE.SRGBColorSpace;
  const paper = new THREE.Group();
  paper.userData.keep = true;
  scene.add(paper);
  const page = new THREE.PlaneGeometry(.70,.51,24,24);
  const pageRest = page.attributes.position.array.slice();
  const edges = new THREE.MeshLambertMaterial({map:ink,side:THREE.DoubleSide});
  for (let i=0;i<3;i++) {
    const sheet = new THREE.Mesh(page,edges);
    sheet.position.set(0,-.0015*i,-.0013*i);
    paper.add(sheet);
  }

  function shape(t,settle,wind=1) {
      const position=page.attributes.position;
      for(let i=0;i<position.count;i++) {
        const x=pageRest[i*3], y=pageRest[i*3+1];
        const u=x/.35, v=(.255-y)/.51;
        const bend=THREE.MathUtils.lerp(.51,.11,settle);
        const radius=.51/bend;
        position.setXYZ(i,x,.255-radius*Math.sin(v*bend),
          radius*(1-Math.cos(v*bend))+.025*u*u*(1-settle)+.006*v*wind*Math.sin(9*u-6*t));
      }
      position.needsUpdate=true;
      page.computeVertexNormals();
  }
  return { paper, shape };
}
