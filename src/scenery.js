(() => {
  "use strict";
  const {THREE, Guest}=window;
  const {sin,cos,sqrt,max,min,PI}=Math;
  const tau=PI*2;
  const colors=new Map();
  const basis=new THREE.Object3D();
  const shapes=new Map();
  // Reuse parametric rings for pebbles, petals, crowns, beams and posts.
  function rings(rows,n) {
    const verts=[],index=[];
    for(let j=0;j<rows.length;j++){
      const [y,r,ny,nr]=rows[j];
      for(let i=0;i<n;i++) {
        const a=tau*i/n,s=sin(a),c=cos(a);
        verts.push(s*r,y,c*r,s*nr,ny,c*nr);
        if(!j) continue;
        const p=(j-1)*n+i,q=(j-1)*n+(i+1)%n;
        if(rows[j-1][1])index.push(p,q,p+n);
        if(r)index.push(p+n,q,q+n);
      }
    }
    return {verts,index};
  }
  function round(n) {
    if(!shapes.has(n)){
      const m=n<=6?2:Math.max(3,Math.round(n*0.56));
      const rows=[];
      for(let j=0;j<=m;j++){
        const a=PI*j/m-PI/2;
        rows.push([sin(a),j===0||j===m?0:cos(a),sin(a),cos(a)]);
      }
      shapes.set(n,rings(rows,n));
    }
    return shapes.get(n);
  }
  const post=rings([[-1,0,-1,0],[-1,0.84,-1,0],[-0.94,1,0,1],[0.94,1,0,1],[1,0.84,1,0],[1,0,1,0]],10);
  let plank;
  // Static pieces share position and colour buffers. Bake diffuse sky light,
  // warm key and a cool rim once, before the first frame.
  class Scenery {
    constructor(){this.pos=[];this.rgb=[];this.ids=[];}
    add(shape,color,x,y,z,w,h,d,rz=0,ry=0,rx=0) {
      if (!colors.has(color)) colors.set(color,new THREE.Color(color));
      const c=colors.get(color);
      basis.rotation.set(rx,ry,rz,"YXZ");basis.updateMatrix();
      const m=basis.matrix.elements;
      const start=this.pos.length/3;
      const v=shape.verts;
      for(let j=0;j<v.length;j+=6) {
        const a=v[j]*w,b=v[j+1]*h,e=v[j+2]*d;
        this.pos.push(x+a*m[0]+b*m[4]+e*m[8],y+a*m[1]+b*m[5]+e*m[9],z+a*m[2]+b*m[6]+e*m[10]);
        const u=v[j+3]/w,k=v[j+4]/h,l=v[j+5]/d;
        const f=1/(sqrt(u*u+k*k+l*l)||1);
        const nx=(u*m[0]+k*m[4]+l*m[8])*f,ny=(u*m[1]+k*m[5]+l*m[9])*f,nz=(u*m[2]+k*m[6]+l*m[10])*f;
        const sun=max(0,-0.51*nx+0.78*ny+0.36*nz);
        const rim=max(0,0.59*nx+0.35*ny-0.72*nz);
        const light=0.58+0.15*ny+sun*0.52+rim*0.34;
        this.rgb.push(c.r*(light+0.08*sun),c.g*light,c.b*(light+0.14-0.19*sun)+0.015);
      }
      for(const id of shape.index)this.ids.push(id+start);
    }
    puff(color,x,y,z,w,h=w,d=w,tilt=0,n=10,yaw=0){
      this.add(round(n),color,x,y,z,w,h,d,tilt,yaw);
    }
    pole(color,x,y,z,r,h,tilt=0,rx=0){
      this.add(post,color,x,y,z,r,h*0.5,r,tilt,0,rx);
    }
    // Share one hard-edged unit box between beams and planks.
    block(color,x,y,z,w,h,d,yaw=0,tilt=0,rx=0) {
      if(!plank){
        const flat={verts:[],index:[]};
        for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
          const first=flat.verts.length/6;
          for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
            const p=[0,0,0],normal=[0,0,0];
            p[axis]=normal[axis]=sign;p[(axis+1)%3]=sign*a;p[(axis+2)%3]=b;
            flat.verts.push(...p,...normal);
          }
          flat.index.push(first,first+1,first+2,first,first+2,first+3);
        }
        plank=flat;
      }
      this.add(plank,color,x,y,z,w/2,h/2,d/2,tilt,yaw,rx);
    }
    lathe(color,x,y,z,profile,n=16) {
      const rows=profile.map(([py,r],i)=>{
        const a=profile[max(0,i-1)],b=profile[min(profile.length-1,i+1)];
        const dy=b[0]-a[0],dr=b[1]-a[1];
        return [py,r,-dr,dy];
      });
      this.add(rings(rows,n),color,x,y,z,1,1,1);
    }
    build(root,name) {
      if (!this.pos.length) return;
      const geometry=new THREE.PlaneGeometry();
      const Attribute=geometry.attributes.position.constructor;
      geometry.deleteAttribute("normal").deleteAttribute("uv");
      geometry.setAttribute("position",new Attribute(this.pos,3));
      geometry.setAttribute("color",new Attribute(this.rgb,3));
      geometry.setIndex(this.ids);
      geometry.computeBoundingSphere();
      const obj=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
      obj.name=name;
      root.add(obj);
      this.pos=this.rgb=this.ids=null;
      return obj;
    }
  }
  Guest.Scenery=Scenery;
})();
