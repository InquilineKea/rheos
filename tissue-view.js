"use strict";

// Orthographic view of the same nodes and bundles used by the turnover and load
// solvers. Fine fibrils, nuclei and cell contours are illustrative, not resolved.
function tissueView(canvas, onPick) {
    const ctx = canvas.getContext("2d");
    let yaw, tilt, zoom, drag, frame, scene, projected;
    const tau = 2 * Math.PI;
    const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

    function reset() {
        yaw = -0.24;
        tilt = -0.24;
        zoom = 1;
        schedule();
    }

    function draw() {
        frame = 0;
        const width = canvas.clientWidth, height = canvas.clientHeight;
        if (!scene || !width || !height) return;
        const dpr = Math.min(2, window.devicePixelRatio);
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        ctx.scale(dpr, dpr);
        const { state, active, selected, mode, load } = scene;
        const { nodes, edges } = state.net;
        const scale = Math.min(width / 7.3, height / 4.15) * zoom;
        const cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
        projected = nodes.map(n => {
            const depth = n.z * cy - n.x * sy;
            const stretch = mode === "load" ? (load.u[n.id] - 0.5) * 0.65 : 0;
            return {
                x: width / 2 + scale * ((n.x + stretch) * cy + n.z * sy),
                y: height / 2 + scale * (n.y * ct - (depth - stretch * sy) * st),
                z: (depth - stretch * sy) * ct + n.y * st,
                id: n.id,
            };
        });
        const layers = projected.map(p => ({ z: p.z, cell: p }));
        for (const edge of edges) {
            layers.push({ z: (projected[edge.a].z + projected[edge.b].z) / 2 - 0.08, edge });
        }
        layers.sort((a, b) => a.z - b.z);
        const maxForce = Math.max(...load.forces.map(Math.abs), 1e-8);
        ctx.lineCap = "round";
        for (const layer of layers) {
            const focus = clamp(0.55 + layer.z * 0.32, 0.11, 1);
            if (layer.edge) {
                const e = layer.edge;
                bundle(e, projected[e.a], projected[e.b], focus, Math.abs(load.forces[e.id]) / maxForce);
            } else if (layer.cell.id !== selected) fibroblast(layer.cell, focus);
        }
        const p = projected[selected];
        fibroblast(p, 1);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = "#f9f4dd";
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 4; i++) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, Math.max(15, scale * 0.24), (i + 0.1) * tau / 4, (i + 0.53) * tau / 4);
            ctx.stroke();
        }

        function bundle(e, a, b, focus, tension) {
            const random = Dermis.rng(e.id * 7927 + 95);
            const c = state.intact[e.id], links = state.linked[e.id];
            const dx = b.x - a.x, dy = b.y - a.y;
            const len = Math.hypot(dx, dy);
            if (len < 0.5) return;
            ctx.save();
            ctx.translate(a.x, a.y);
            ctx.rotate(Math.atan2(dy, dx));
            const bow = (random() - 0.5) * 0.64 * scale;
            const curl = (random() - 0.5) * 0.48 * scale;
            const middle = random() * 0.38 + 0.31;
            const dim = mode === "cells" ? 0.16 : 1;
            const strength = (0.26 + 0.74 * focus) * dim;
            const loaded = mode === "load";
            const ink = loaded ? `hsl(${186 - 165 * tension} 95% 66%)` : "#71edda";
            // Split the center of successive strands as intact material is lost.
            for (let j = 0; j < 7; j++) {
                const offset = (random() - 0.5) * 0.106 * scale;
                const u = bow + (random() - 0.5) * scale * 0.12;
                const v = curl + (random() - 0.5) * scale * 0.11;
                const gap = Math.max(0, 1 - c - 0.49 * random()) * 0.74;
                const point = t => [
                    len * t,
                    3 * t * (1 - t) * (u * (1 - t) + v * t) + offset + 0.012 * scale * Math.sin(13 * t + j * 0.35),
                ];
                ctx.beginPath();
                let pen = false;
                for (let r = 0; r <= 22; r++) {
                    const t = r / 22;
                    if (Math.abs(t - middle) < gap / 2) { pen = false; continue; }
                    const xy = point(t);
                    if (!pen) ctx.moveTo(...xy);
                    else ctx.lineTo(...xy);
                    pen = true;
                }
                ctx.lineWidth = Math.max(0.48, scale * (j === 0 ? 0.049 : 0.009) * Math.sqrt(c));
                ctx.strokeStyle = !loaded && j % 3 === 0 ? "#3798be" : ink;
                ctx.globalAlpha = Math.min(1, strength * (j === 0 ? 0.32 : 0.58) * (loaded ? 0.3 + tension * 1.8 : 1));
                ctx.stroke();
                const t = 0.13 + 0.72 * random();
                if (!loaded && random() < links * 0.7) {
                    if (Math.abs(t - middle) <= gap / 2) continue;
                    const [x, y] = point(t);
                    ctx.beginPath();
                    ctx.moveTo(x - 1, y - 0.035 * scale);
                    ctx.lineTo(x + 1, y + 0.035 * scale);
                    ctx.strokeStyle = "#ffd287";
                    ctx.lineWidth = Math.max(1, scale * 0.017);
                    ctx.globalAlpha = strength;
                    ctx.stroke();
                }
            }
            ctx.globalAlpha = strength * 0.48;
            ctx.strokeStyle = "#9ac4b9";
            ctx.lineWidth = scale * 0.009;
            for (let n = 0; n < Math.floor(state.debris[e.id] * 19); n++) {
                const x = random() * len, y = (random() - 0.5) * scale * 0.54;
                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.lineTo(x + random() * scale * 0.065, y + (random() - 0.5) * 0.09 * scale);
                ctx.stroke();
            }
            ctx.restore();
        }

        function fibroblast(pos, focus) {
            const n = nodes[pos.id], c = active[pos.id];
            const random = Dermis.rng(73831 * n.id + 245);
            const size = scale * (0.85 + random() * 0.35);
            const far = n.incident.map(i => {
                const e = edges[i], q = projected[e.a === n.id ? e.b : e.a];
                const x = q.x - pos.x, y = q.y - pos.y;
                return { x, y, length: Math.hypot(x, y), strength: state.intact[i] };
            }).sort((a, b) => b.length - a.length);
            const axis = Math.atan2(far[0].y, far[0].x);
            const length = 0.094 + c.spread * 0.163;
            const breadth = 0.073 + 0.035 * (1 - c.spread);
            ctx.save();
            ctx.translate(pos.x, pos.y);
            ctx.scale(size, size);
            ctx.globalAlpha = (0.24 + focus * 0.76) * (mode === "load" ? 0.56 : 1);
            const haze = ctx.createRadialGradient(0, 0, 0.03, 0, 0, 0.36);
            haze.addColorStop(0, "rgba(255,108,69,.47)");
            haze.addColorStop(1, "rgba(241,76,81,0)");
            ctx.fillStyle = haze;
            ctx.fillRect(-0.37, -0.37, 0.74, 0.74);
            for (const q of far.slice(0, 4)) {
                ctx.save();
                ctx.rotate(Math.atan2(q.y, q.x));
                const tip = Math.min(q.length / size * 0.58, 0.13 + 0.39 * c.spread * q.strength);
                const bend = (random() - 0.5) * 0.17;
                ctx.beginPath();
                ctx.moveTo(0, -0.062);
                ctx.bezierCurveTo(tip * 0.5, bend, tip * 0.69, -0.022, tip, bend * 0.55);
                ctx.bezierCurveTo(tip * 0.7, 0.009, tip * 0.35, bend + 0.035, 0, 0.063);
                ctx.fillStyle = "#e9625b";
                ctx.fill();
                ctx.restore();
            }
            ctx.rotate(axis);
            const membrane = ctx.createRadialGradient(0, -0.03, 0.01, 0, 0, length);
            membrane.addColorStop(0, "#ffb582");
            membrane.addColorStop(0.48, "#fa7566");
            membrane.addColorStop(1, "#ce464d");
            ctx.fillStyle = membrane;
            ctx.beginPath();
            ctx.ellipse(0, 0, length, breadth, 0, 0, tau);
            ctx.fill();
            ctx.lineWidth = 0.005;
            ctx.strokeStyle = "#ffb28c";
            ctx.stroke();
            ctx.fillStyle = "#ffd3a6";
            for (let j = 0; j < 17; j++) {
                const angle = random() * tau, r = Math.sqrt(random());
                ctx.beginPath();
                ctx.arc(Math.cos(angle) * length * r, Math.sin(angle) * breadth * r, 0.005, 0, tau);
                ctx.fill();
            }
            ctx.beginPath();
            ctx.ellipse(0, 0, 0.052 + 0.033 * c.spread, 0.046, 0, 0, tau);
            ctx.fillStyle = "#493859";
            ctx.fill();
            ctx.strokeStyle = "#ffc9c2";
            ctx.stroke();
            ctx.fillStyle = "#dbb2da";
            ctx.beginPath();
            ctx.arc(0.015, -0.01, 0.013, 0, tau);
            ctx.fill();
            ctx.restore();
        }
    }

    function schedule() {
        if (!frame) frame = requestAnimationFrame(draw);
    }
    canvas.onpointerdown = e => {
        canvas.setPointerCapture(e.pointerId);
        drag = { x: e.clientX, y: e.clientY, yaw, tilt };
    };
    canvas.onpointermove = e => {
        if (!drag) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.hypot(dx, dy) < 4) return;
        drag.moved = true;
        yaw = drag.yaw + 0.009 * dx;
        tilt = clamp(drag.tilt - 0.009 * dy, -1.5, 1.5);
        schedule();
    };
    canvas.onpointerup = e => {
        if (drag && !drag.moved && projected) {
            const distance = p => Math.hypot(p.x - e.offsetX, p.y - e.offsetY);
            onPick(projected.reduce((a, b) => distance(a) < distance(b) ? a : b).id);
        }
        drag = null;
    };
    canvas.onpointercancel = () => { drag = null; };
    canvas.onwheel = event => {
        event.preventDefault();
        zoom = clamp(zoom * Math.exp(-event.deltaY * 0.001), 0.6, 2.4);
        schedule();
    };
    canvas.onkeydown = event => {
        if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "+", "-", "Home"].includes(event.key)) return;
        event.preventDefault();
        if (event.key === "Home") reset();
        yaw += (Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft")) * 0.13;
        tilt = clamp(tilt + (Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp")) * 0.13, -1.5, 1.5);
        zoom = clamp(zoom + (Number(event.key === "+") - Number(event.key === "-")) * 0.13, 0.6, 2.4);
        schedule();
    };
    new ResizeObserver(schedule).observe(canvas);
    reset();
    return { reset, show(data) { scene = data; schedule(); } };
}
