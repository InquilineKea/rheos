"use strict";

// The cap and four side textures are material sections of the same atlas.
// Only the FE nodes determine motion; optical intensities never change.
function flexTextures(atlas) {
    const side = 224, depth = 192;
    function face(height) {
        const c = document.createElement("canvas");
        c.width = side;
        c.height = height;
        return c.getContext("2d");
    }
    const top = face(side);
    top.drawImage(atlas,0,0,side,side,0,0,side,side);
    const walls = [0,side-1].map(edge=>{
        const yz = face(depth), xz = face(depth);
        yz.setTransform(0,1,1,0,0,0);
        for (let z=0; z<depth; z++) {
            const x = z%16*side, y = Math.floor(z/16)*side;
            xz.drawImage(atlas,x,y+edge,side,1,0,z,side,1);
            yz.drawImage(atlas,x+edge,y,1,side,z,0,1,side);
        }
        return {yz:yz.canvas,xz:xz.canvas};
    });
    return {top:top.canvas,walls};
}

function flexScene(canvas,images,nodes,angles,axis,base=null) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!images || !w || !h) return;
    const ratio = Math.min(2,devicePixelRatio), ctx = canvas.getContext("2d");
    if (canvas.width!==Math.round(w*ratio) || canvas.height!==Math.round(h*ratio)) {
        canvas.width = Math.round(w*ratio);
        canvas.height = Math.round(h*ratio);
    }
    ctx.setTransform(ratio,0,0,ratio,w/2,h/2);
    ctx.clearRect(-w/2,-h/2,w,h);
    const [nx,ny,nz] = FlexData.shape;
    const yaw = angles[0]+(axis==="y"?-Math.PI/2:0);
    const c = Math.cos(yaw), s = Math.sin(yaw), t = Math.sin(angles[1]), u = Math.cos(angles[1]);
    const scale = Math.min(w/1080,h/(1010*t+400*u+95));
    const index = (x,y,z)=>x+(nx+1)*(y+(ny+1)*z);
    const project = ([x,y,z])=>[scale*(c*x-s*y),scale*(t*(s*x+c*y)+u*z)];
    const pts = nodes.map(project);
    function path(q) {
        ctx.beginPath();
        ctx.moveTo(...q[0]);
        for (let i=1; i<q.length; i++) ctx.lineTo(...q[i]);
        ctx.closePath();
    }
    function triangle(img,a,b,d,i,j,cols,rows,sign) {
        const dx = img.width/cols, dy = img.height/rows;
        ctx.save();
        path([a,b,d]);
        ctx.clip();
        ctx.transform(sign*(b[0]-a[0])/dx,sign*(b[1]-a[1])/dx,
            sign*(d[0]-a[0])/dy,sign*(d[1]-a[1])/dy,...a);
        ctx.drawImage(img,-i*dx,-j*dy);
        ctx.restore();
    }
    function sheet(img,cols,rows,at,wall,gripped) {
        for (let j=0; j<rows; j++) for (let i=0; i<cols; i++) {
            const q = [at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1)].map(k=>pts[k]);
            triangle(img,q[0],q[1],q[3],i,j,cols,rows,1);
            triangle(img,q[2],q[3],q[1],i+1,j+1,cols,rows,-1);
            path(q);
            if (wall) {
                ctx.fillStyle = gripped?"#e7a64a45":"#051a2b47";
                ctx.fill();
            }
            ctx.lineWidth = .75;
            ctx.strokeStyle = gripped?"#ffcf7d8c":"#d1fffb54";
            ctx.stroke();
        }
    }
    sheet(images.walls[+(s>0)].yz,ny,nz,(y,z)=>index(s>0?nx:0,y,z),true,axis==="x");
    sheet(images.walls[+(c>0)].xz,nx,nz,(x,z)=>index(x,c>0?ny:0,z),true,axis==="y");
    sheet(images.top,nx,ny,(x,y)=>index(x,y,0),false,false);
    for (const end of [0,1]) {
        const grip = (i,z)=>axis==="x"?index(end*nx,i,z):index(i,end*ny,z);
        path([grip(0,0),grip(nx,0),grip(nx,nz),grip(0,nz)].map(k=>pts[k]));
        ctx.strokeStyle = "#ffce7aa6";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(...pts[grip(0,0)]);
        ctx.lineTo(...pts[grip(nx,0)]);
        ctx.strokeStyle = "#ffcf7c";
        ctx.lineWidth = 4;
        ctx.stroke();
    }
    if (base) {
        ctx.lineWidth = 1.7;
        ctx.strokeStyle = ctx.fillStyle = "#ffe393";
        for (let i=0; i<(nx+1)*(ny+1); i++) {
            const a = project(base[i]), b = pts[i];
            ctx.beginPath();
            ctx.moveTo(...a);
            ctx.lineTo(...b);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(...b,1.9,0,2*Math.PI);
            ctx.fill();
        }
    }
}
