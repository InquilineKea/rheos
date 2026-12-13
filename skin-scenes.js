"use strict";

const SkinScenes = (() => {
    const layers = [
        ["Stratum corneum", "#eeb38a", "Corneocytes and intercellular lipids form the outer barrier. Hydration changes the modeled folding threshold."],
        ["Viable epidermis", "#cb746c", "Living epidermal cells replenish the outer layer. This illustration does not infer barrier function from appearance."],
        ["Dermal-epidermal junction", "#823f58", "Ridges join the epidermis to the dermis. Their interlocking geometry is shown here, not fitted to a donor."],
        ["Papillary dermis", "#e99387", "Fine fibers and capillary loops lie near the surface. The cyan threads illustrate elastic support."],
        ["Reticular dermis", "#b86565", "Thicker collagen bundles resist extension. Collagen and elastic integrity contribute separately to the recovery test."],
        ["Hypodermis", "#df9b50", "Fat lobules cushion deeper structures. Changes in facial fat volume and muscular attachments are outside the model."],
    ];

    function surface(canvas) {
        const ctx = canvas.getContext("2d");
        const w = canvas.clientWidth, h = canvas.clientHeight;
        const ratio = Math.min(2, devicePixelRatio);
        if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
            canvas.width = Math.round(w * ratio);
            canvas.height = Math.round(h * ratio);
        }
        ctx.setTransform(ratio, 0, 0, ratio, w * ratio / 2, h * ratio / 2);
        ctx.clearRect(-w/2, -h/2, w, h);
        return { ctx, w, h };
    }

    function orbit(canvas, initial, redraw) {
        let drag;
        const angles = [...initial];
        function turn(yaw, pitch) {
            angles[0] = yaw;
            angles[1] = Math.max(.06, Math.min(1.33, pitch));
            redraw();
        }
        canvas.onpointerdown = e => {
            drag = [e.clientX, e.clientY, ...angles];
            canvas.setPointerCapture(e.pointerId);
        };
        canvas.onpointermove = e => {
            if (drag && canvas.hasPointerCapture(e.pointerId)) {
                turn(drag[2] + (e.clientX - drag[0]) * .01, drag[3] - (e.clientY - drag[1]) * .008);
            }
        };
        canvas.onlostpointercapture = () => { drag = null; };
        canvas.onkeydown = e => {
            if (e.key === "Home") turn(...initial);
            else if (["ArrowUp","ArrowDown"].includes(e.key)) turn(angles[0], angles[1] + (e.key === "ArrowUp" ? .1 : -.1));
            else if (["ArrowLeft","ArrowRight"].includes(e.key)) turn(angles[0] + (e.key === "ArrowLeft" ? -.1 : .1), angles[1]);
            else return;
            e.preventDefault();
        };
        return { angles, reset: () => turn(...initial) };
    }

    // Draw the illustrated histology onto reusable textures, then project
    // the top and two visible faces of each slab at the selected orbit.
    function textures(state,sketch) {
        let seed = 1705;
        let tile;
        if (state.network) {
            tile = document.createElement("canvas");
            tile.width = 480;
            tile.height = 360;
            sketch(tile,state);
        }
        const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
        return layers.map(([, color], i) => {
            const face = document.createElement("canvas");
            face.width = 900;
            face.height = [48, 128, 38, 160, 242, 176][i];
            const c = face.getContext("2d"), height = face.height;
            c.fillStyle = color;
            c.fillRect(0, 0, 900, height);
            const ellipse = (x,y,r,h,angle,ink) => {
                c.fillStyle = ink;
                c.beginPath();
                c.ellipse(x,y,r,h,angle,0,Math.PI*2);
                c.fill();
            };
            if (i === 5) {
                for (let y = 0; y < 225; y += 47) for (let x = -25; x < 935; x += 58) {
                    const u = x + random()*18, v = y + random()*16;
                    ellipse(u,v,31,27,random(),"#c47942");
                    ellipse(u,v,28,25,random(),random() > .5 ? "#ffd588" : "#efb960");
                    ellipse(u-6,v-8,17,10,-.3,"#fff0bb8a");
                }
            } else if (i <= 2) {
                for (let k = 0; k < 900; k++) {
                    const x = random()*900, y = random()*height;
                    const r = i === 0 ? 24 : 10;
                    ellipse(x,y,r,i === 0 ? 3 : 9,random()*.3,"#ffe1bc4d");
                    if (i) ellipse(x,y,5,6,random(),"#7833546b");
                }
            } else {
                if (tile) {
                    const width = i===3 ? 180 : 300;
                    for (let x=0; x<900; x+=width) c.drawImage(tile,x,0,width,height);
                } else for (let k = 0; k < 285; k++) {
                    const x = random()*1100 - 200, y = random()*height, slope = (random()-.5)*170;
                    c.beginPath();
                    c.moveTo(x,y);
                    c.bezierCurveTo(x+60,y+slope*.2+40,x+115,y+slope-55,x+215,y+slope);
                    c.lineWidth = i === 3 ? 2 : 7;
                    c.strokeStyle = "#78314a55";
                    c.stroke();
                    c.lineWidth *= .6;
                    c.strokeStyle = k % 6 ? `rgba(255,202,161,${state.collagen*.78})` : `rgba(76,232,224,${state.elastin})`;
                    c.stroke();
                }
                for (let k = 0; k < 70; k++) ellipse(random()*900, random()*height, 6+state.cells*9, 3, random()*3, "#663052bd");
                if (i === 3) for (let x = 30; x < 900; x += 75) {
                    c.beginPath();
                    c.moveTo(x,height);
                    c.bezierCurveTo(x-35,-15,x+40,-10,x+20,height);
                    c.strokeStyle = "#b53648";
                    c.lineWidth = 5;
                    c.stroke();
                }
            }
            const shade = c.createLinearGradient(0,0,0,height);
            shade.addColorStop(0,"#fff4dc44");
            shade.addColorStop(1,"#52233047");
            c.fillStyle = shade;
            c.fillRect(0,0,900,height);
            const top = document.createElement("canvas");
            top.width = 900;
            top.height = 660;
            const t = top.getContext("2d");
            t.fillStyle = i ? color : "#efb290";
            t.fillRect(0,0,900,660);
            for (let k = 0; k < 4100; k++) {
                const x = random()*900, y = random()*660;
                t.beginPath();
                t.moveTo(x,y);
                t.lineTo(x+24,y+(random()-.5)*50);
                t.strokeStyle = k%2 ? "#fff9dd46" : "#82354224";
                t.lineWidth = i ? 2 : 1 + 2*(1-state.hydration);
                t.stroke();
                if (!i && k%12 === 0) {
                    t.fillStyle = "#96402c77";
                    t.fillRect(x,y,4,5);
                }
            }
            return { top, face };
        });
    }

    function skin(canvas, tex, [yaw, pitch], thickness, gap, picked) {
        const { ctx, w, h } = surface(canvas);
        const c = Math.cos(yaw), s = Math.sin(yaw), u = Math.cos(pitch), t = Math.sin(pitch);
        const heights = thickness.map((v,i) => v * [.045,.115,.025,.145,.25,.16][i]);
        const height = heights.reduce((a,b) => a+b) + gap * 5;
        const scale = Math.min(w / 1.77, h / (height*u + 1.56*t + .16));
        const point = (x,y,z) => [scale*(x*c-y*s),scale*((x*s+y*c)*t+z*u)];
        const project = (img,a,b,d,shade) => {
            ctx.save();
            ctx.transform((b[0]-a[0])/img.width,(b[1]-a[1])/img.width,
                (d[0]-a[0])/img.height,(d[1]-a[1])/img.height,...a);
            ctx.drawImage(img,0,0);
            ctx.fillStyle = shade;
            ctx.fillRect(0,0,img.width,img.height);
            ctx.restore();
        };
        let z = height / 2;
        const x = Math.sign(s || 1)*.62, y = Math.sign(c || 1)*.44;
        for (let i = 5; i >= 0; i--) {
            const a = z - heights[i];
            const tint = i === picked ? "#fff0b622" : "#40132200";
            const p = point(x,y,a), q = point(-x,y,a), r = point(x,-y,a);
            if (Math.abs(c) > .001) project(tex[i].face,p,q,point(x,y,z),tint);
            if (Math.abs(s) > .001) project(tex[i].face,p,r,point(x,y,z),"#341c3644");
            project(tex[i].top,p,q,r,tint);
            if (picked === i) {
                ctx.strokeStyle = "#fff8ce";
                ctx.lineWidth = 1.7;
                ctx.beginPath();
                ctx.moveTo(...q);
                for (const v of [p,r,point(-x,-y,a),q,point(-x,y,z),point(x,y,z),point(x,-y,z),r]) ctx.lineTo(...v);
                ctx.stroke();
            }
            z = a - gap;
        }
    }

    const palette = [[221,115,53],[251,206,153],[224,238,233],[68,185,178],[14,90,111]];
    function color(value) {
        const v = Math.max(0, Math.min(3.999, 2 + value * 10)), i = Math.floor(v);
        return `rgb(${palette[i].map((a,j) => Math.round(a+(palette[i+1][j]-a)*(v-i))).join(",")})`;
    }

    function cheek(canvas, mesh, field, [yaw, pitch], mode, fraction, folds) {
        const { ctx, w, h } = surface(canvas);
        const c = Math.cos(yaw), s = Math.sin(yaw), t = Math.sin(pitch-.4), u = Math.cos(pitch-.4);
        const scale = Math.min(w,h) / (2 * field.radius + 4);
        const relief = new Float64Array(mesh.xyz.length), weight = new Float64Array(relief.length);
        if (mode === "fold") field.elements.forEach(({ a,b,c }, i) => {
            for (const j of [a,b,c]) { relief[j] += folds.amplitudes[i]; weight[j]++; }
        });
        const points = mesh.xyz.map(([x,y,z,X,Y,Z], j) => {
            const a = x+(X-x)*fraction, b = y+(Y-y)*fraction;
            // Schematic corrugation in material coordinates, not measured wrinkle depth.
            const wave = mesh.wave[j];
            const depth = z+(Z-z)*fraction + 19*wave*relief[j]/(weight[j] || 1);
            const d = s*a + c*depth;
            return [(c*a-s*depth)*scale,(u*b-t*d)*scale,u*d+t*b,wave];
        });
        const triangles = field.elements.map(({a,b,c,min,max}, i) => {
            const p = points[a], q = points[b], r = points[c];
            const shade = mode === "fold" ? folds.amplitudes[i] * (p[3]+q[3]+r[3])/3 : 0;
            const tone = mode !== "fold" ? color(mode === "min" ? min : max)
                : `hsl(${23 - 40*folds.amplitudes[i]},62%,${73 - 102*folds.amplitudes[i] + 210*shade}%)`;
            return { p, q, r, tone, depth: p[2]+q[2]+r[2] };
        }).sort((a,b) => b.depth-a.depth);
        ctx.lineWidth = .7;
        ctx.lineJoin = "round";
        for (const { p,q,r,tone } of triangles) {
            ctx.beginPath();
            ctx.moveTo(p[0],p[1]);
            ctx.lineTo(q[0],q[1]);
            ctx.lineTo(r[0],r[1]);
            ctx.closePath();
            ctx.fillStyle = ctx.strokeStyle = tone;
            ctx.fill();
            ctx.stroke();
        }
    }
    return { layers, orbit, textures, skin, cheek };
})();
