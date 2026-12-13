"use strict";

// Project physical 3D tracer paths on the CPU so this also works without WebGL.
const VolumeView = (() => {
    const L = Fluid.TAU, S = 16, W = 2 * S, SIZE = W * S * S;
    const COUNT = 1900, LENGTH = 36, STEP = 0.04, FOCAL = 7;
    const grid = () => new Float32Array(SIZE);
    const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const palette = [
        "#63fff0", "#25eedc", "#1cdacb", "#29bfca", "#35a6c4", "#5494bd",
        "#82a4c7", "#b4b9cc", "#e4ac92", "#ff9b64", "#ff8a44", "#ffab45", "#ffce6b", "#ffedab",
    ];
    const corners = Array.from({ length: 8 }, (_, i) =>
        [i & 1 ? 1 : -1, i & 2 ? 0.5 : -0.5, i & 4 ? 0.5 : -0.5]);

    const bases = new WeakMap();
    function makeBasis(modes) {
        let c, s;
        return modes.map(({ x, y, z, i, pol, e }) => {
            if (pol === 0) {
                c = grid();
                s = grid();
                for (let j = 0; j < SIZE; j++) {
                    const phase = L / S * (x * (j % W) + y * (Math.floor(j / W) % S) + z * Math.floor(j / W / S));
                    c[j] = Math.SQRT2 * Math.cos(phase);
                    s[j] = Math.SQRT2 * Math.sin(phase);
                }
            }
            const curl = [y * e[2] - z * e[1], z * e[0] - x * e[2], x * e[1] - y * e[0]];
            return { e, curl, i, c, s };
        });
    }

    // Grid coordinates are periodic; interpolation is only for the visualization.
    function sample(a, x, y, z) {
        const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
        const u = x - ix, v = y - iy, w = z - iz;
        const i = (ix & (W - 1)) + W * ((iy & (S - 1)) + S * (iz & (S - 1)));
        const dx = (ix & (W - 1)) === W - 1 ? 1 - W : 1;
        const dy = (iy & (S - 1)) === S - 1 ? W * (1 - S) : W;
        const j = i + ((iz & (S - 1)) === S - 1 ? W * S * (1 - S) : W * S);
        return (1 - w) * ((1 - v) * ((1 - u) * a[i] + u * a[i + dx])
            + v * ((1 - u) * a[i + dy] + u * a[i + dy + dx]))
            + w * ((1 - v) * ((1 - u) * a[j] + u * a[j + dx])
            + v * ((1 - u) * a[j + dy] + u * a[j + dy + dx]));
    }

    return class {
        constructor(canvas, model, random = Math.random) {
            this.canvas = canvas;
            this.model = model;
            this.random = random;
            this.ctx = canvas.getContext("2d", { alpha: false });
            if (!bases.has(model)) bases.set(model, makeBasis(model.modes));
            this.basis = bases.get(model);
            this.fields = Array.from({ length: 9 }, grid);
            this.tint = grid();
            this.mode = "flow";
            this.history = new Float32Array(COUNT * LENGTH * 3);
            this.age = new Uint16Array(COUNT);
            this.life = new Uint16Array(COUNT);
            this.head = 0;
            this.elapsed = 0;
            this.batches = Array.from({ length: palette.length * 6 }, () => []);
            this.mist = document.createElement("canvas");
            this.mist.width = 240;
            this.mist.height = 138;
            this.clouds = ["#00d7c8", "#ff842f"].map(color => {
                const tile = document.createElement("canvas");
                tile.width = tile.height = 48;
                const pen = tile.getContext("2d");
                const glow = pen.createRadialGradient(24, 24, 0, 24, 24, 24);
                glow.addColorStop(0, color);
                glow.addColorStop(0.5, color + "6a");
                glow.addColorStop(1, color + "00");
                pen.fillStyle = glow;
                pen.fillRect(0, 0, 48, 48);
                return tile;
            });
            this.resetCamera();
        }

        resetCamera() {
            this.yaw = 0.34;
            this.pitch = 0.26;
            this.zoom = 1;
        }

        camera() {
            const a = Math.cos(this.yaw), b = Math.sin(this.yaw);
            const c = Math.cos(this.pitch), d = Math.sin(this.pitch);
            this.right = [a, b, 0];
            this.up = [-b * d, a * d, c];
            this.front = [b * c, -a * c, d];
            const { width, height } = this.canvas;
            const span = Math.abs(b) * 2 + Math.abs(a);
            this.scale = this.zoom * Math.min(width * 0.393, height * 0.84 / (c + Math.abs(d) * span));
        }

        project(point) {
            const s = this.scale / (1 - dot(point, this.front) / FOCAL);
            return [this.canvas.width / 2 + s * dot(point, this.right),
                this.canvas.height / 2 - s * dot(point, this.up)];
        }

        // Intersect a perspective ray with all three slabs, then choose a
        // fraction of the visible chord (0 = near face, 1 = far face).
        pick(u, v, depth) {
            const x = (u - 0.5) * this.canvas.width / this.scale;
            const y = (0.5 - v) * this.canvas.height / this.scale;
            const origin = this.front.map(t => FOCAL * t);
            const direction = origin.map((t, i) => this.right[i] * x + this.up[i] * y - t);
            let near = 0, far = Infinity;
            for (let i = 0; i < 3; i++) {
                const half = i ? 0.5 : 1, d = direction[i];
                if (Math.abs(d) < 1e-10) {
                    if (Math.abs(origin[i]) > half) return null;
                    continue;
                }
                const a = (-half - origin[i]) / d, b = (half - origin[i]) / d;
                near = Math.max(near, Math.min(a, b));
                far = Math.min(far, Math.max(a, b));
            }
            if (near > far) return null;
            const t = near + depth * (far - near);
            return origin.map((o, i) => (o + direction[i] * t + (i ? 0.5 : 1)) * L);
        }

        sample(state, p) {
            this.redrawMist = true;
            const [vx, vy, vz, wx, wy, wz, hx, hy, hz] = this.fields;
            for (const field of this.fields) field.fill(0);
            for (const { e, curl, i, c, s } of this.basis) {
                const a = state.q[i], b = state.q[i + 1];
                const h = p.modulus * state.h[i], g = p.modulus * state.h[i + 1];
                for (let j = 0; j < SIZE; j++) {
                    const speed = a * c[j] + b * s[j], derivative = b * c[j] - a * s[j];
                    const stress = h * c[j] + g * s[j];
                    vx[j] += speed * e[0];
                    vy[j] += speed * e[1];
                    vz[j] += speed * e[2];
                    wx[j] += derivative * curl[0];
                    wy[j] += derivative * curl[1];
                    wz[j] += derivative * curl[2];
                    hx[j] += stress * e[0];
                    hy[j] += stress * e[1];
                    hz[j] += stress * e[2];
                }
            }
            for (let i = 0; i < SIZE; i++) {
                if (this.mode === "flow") this.tint[i] = 0.5 + wz[i] / 5;
                if (this.mode === "curl") this.tint[i] = Math.hypot(wx[i], wy[i], wz[i]) / 4;
                if (this.mode === "speed") this.tint[i] = Math.hypot(vx[i], vy[i], vz[i]) / 2.5;
                if (this.mode === "stress") this.tint[i] = Math.hypot(hx[i], hy[i], hz[i]) / 0.2;
            }
        }

        // Low-resolution volume splats give the same scalar as the path colors
        // a diffuse backdrop. Weight by depth so front structures stand out.
        atmosphere() {
            const { ctx, canvas, mist, tint } = this;
            if (this.redrawMist) {
                const pen = mist.getContext("2d");
                pen.clearRect(0, 0, mist.width, mist.height);
                pen.globalCompositeOperation = "lighter";
                const ratioX = mist.width / canvas.width, ratioY = mist.height / canvas.height;
                for (let z = 1; z < S; z += 2) {
                    for (let y = 1; y < S; y += 2) {
                        for (let x = 1; x < W; x += 2) {
                            const value = tint[x + W * (y + S * z)] * 2 - 1;
                            const point = [x / S - 1, y / S - 0.5, z / S - 0.5];
                            const depth = dot(point, this.front);
                            const [a, b] = this.project(point);
                            const r = 0.195 * this.scale / (1 - depth / FOCAL);
                            const density = this.mode === "flow" ? 0.045 : 0.024;
                            pen.globalAlpha = density * Math.min(1, value * value) * (1 + 0.8 * depth);
                            pen.drawImage(this.clouds[value > 0 ? 1 : 0], (a - r) * ratioX, (b - r) * ratioY,
                                2 * r * ratioX, 2 * r * ratioY);
                        }
                    }
                }
                this.redrawMist = false;
            }
            ctx.globalCompositeOperation = "lighter";
            ctx.drawImage(mist, 0, 0, canvas.width, canvas.height);
            ctx.globalCompositeOperation = "source-over";
        }

        drawMarker() {
            const { ctx, marker } = this;
            const center = marker.map((x, i) => x / L - (i ? 0.5 : 1));
            const [x, y] = this.project(center);
            ctx.save();
            ctx.shadowColor = "#061827";
            ctx.shadowBlur = 3;
            ctx.strokeStyle = "#fff";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(x, y, 5, 0, L);
            ctx.fillStyle = "#061827ad";
            ctx.fill();
            ctx.stroke();
            ctx.strokeStyle = "#ffffff99";
            ctx.beginPath();
            for (let j = 0; j <= 48; j++) {
                const t = L * j / 48;
                ctx.lineTo(...this.project([center[0] + 0.11 * Math.cos(t), center[1] + 0.11 * Math.sin(t), center[2]]));
            }
            ctx.stroke();
            ctx.restore();
        }

        advance() {
            const { history, life, age } = this;
            const [vx, vy, vz] = this.fields;
            const dt = S * STEP / L;
            const old = this.head;
            this.head = (old + 1) % LENGTH;
            for (let n = 0; n < COUNT; n++) {
                const i = (n * LENGTH + old) * 3, j = (n * LENGTH + this.head) * 3;
                if (!life[n]) {
                    history[j] = this.random() * W;
                    history[j + 1] = this.random() * S;
                    history[j + 2] = this.random() * S;
                    age[n] = 0;
                    life[n] = 50 + this.random() * 170;
                    continue;
                }
                const x = history[i], y = history[i + 1], z = history[i + 2];
                const a = x + sample(vx, x, y, z) * dt / 2;
                const b = y + sample(vy, x, y, z) * dt / 2;
                const c = z + sample(vz, x, y, z) * dt / 2;
                const X = x + sample(vx, a, b, c) * dt;
                const Y = y + sample(vy, a, b, c) * dt;
                const Z = z + sample(vz, a, b, c) * dt;
                const wrap = X < 0 || X >= W || Y < 0 || Y >= S || Z < 0 || Z >= S;
                age[n] = wrap ? 0 : Math.min(LENGTH - 1, age[n] + 1);
                history[j] = (X + W) % W;
                history[j + 1] = (Y + S) % S;
                history[j + 2] = (Z + S) % S;
                life[n]--;
            }
        }

        box() {
            const { ctx } = this;
            const line = (a, b) => {
                ctx.moveTo(...this.project(a));
                ctx.lineTo(...this.project(b));
            };
            ctx.beginPath();
            for (let i = -7; i <= 7; i++) line([i / 8, -0.5, -0.5], [i / 8, 0.5, -0.5]);
            for (let i = -3; i <= 3; i++) line([-1, i / 8, -0.5], [1, i / 8, -0.5]);
            ctx.lineWidth = 1;
            ctx.strokeStyle = "#7cccee24";
            ctx.stroke();
            ctx.beginPath();
            corners.forEach((point, i) => {
                for (const axis of [1, 2, 4]) if (!(i & axis)) line(point, corners[i | axis]);
            });
            ctx.strokeStyle = "#8ed4e47a";
            ctx.stroke();
            ctx.fillStyle = "#c7f8ffe0";
            for (const point of corners) {
                const [x, y] = this.project(point);
                ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
            }
        }

        trails() {
            const { ctx, front, right, up, batches, history, head, scale } = this;
            const { width, height } = this.canvas;
            for (const group of batches) group.length = 0;
            for (let n = 0; n < COUNT; n++) {
                const start = n * LENGTH;
                const j = (start + head) * 3;
                const value = sample(this.tint, history[j], history[j + 1], history[j + 2]);
                const color = Math.round(clamp(value, 0, 1) * (palette.length - 1));
                let prevX, prevY, group;
                for (let t = 0; t <= this.age[n]; t++) {
                    const i = (start + (head - t + LENGTH) % LENGTH) * 3;
                    const x = history[i] / S - 1, y = history[i + 1] / S - 0.5, z = history[i + 2] / S - 0.5;
                    const depth = x * front[0] + y * front[1] + z * front[2];
                    const size = scale / (1 - depth / FOCAL);
                    const X = width / 2 + size * (x * right[0] + y * right[1]);
                    const Y = height / 2 - size * (x * up[0] + y * up[1] + z * up[2]);
                    if (t === 1 || t === 4 || t === 11 || t === 22) {
                        const fade = t === 1 ? 4 : t === 4 ? 3 : t === 11 ? 2 : 1;
                        const level = clamp(fade + Math.round(depth * 1.5) - (n % 3 === 0 ? 1 : 0), 0, 5);
                        group = batches[level * palette.length + color];
                        group.push(NaN, prevX, prevY);
                    }
                    if (t) group.push(X, Y);
                    prevX = X;
                    prevY = Y;
                }
            }
            ctx.globalCompositeOperation = "lighter";
            ctx.lineJoin = ctx.lineCap = "round";
            batches.forEach((points, index) => {
                const level = Math.floor(index / palette.length);
                ctx.globalAlpha = [0.055, 0.115, 0.22, 0.38, 0.66, 0.92][level];
                ctx.lineWidth = (0.56 + 0.21 * level) * Math.max(0.75, width / 890);
                ctx.strokeStyle = palette[index % palette.length];
                ctx.beginPath();
                for (let i = 0; i < points.length;) {
                    if (Number.isNaN(points[i])) {
                        ctx.moveTo(points[i + 1], points[i + 2]);
                        i += 3;
                    } else {
                        ctx.lineTo(points[i], points[i + 1]);
                        i += 2;
                    }
                }
                ctx.stroke();
            });
            ctx.globalAlpha = 1;
            ctx.globalCompositeOperation = "source-over";
        }

        draw(dt, prime = false) {
            const { canvas, ctx } = this;
            if (!canvas.clientWidth) return;
            const ratio = Math.min(devicePixelRatio, 1700 / canvas.clientWidth);
            const w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
            if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w;
                canvas.height = h;
            }
            this.elapsed += dt;
            if (prime) {
                this.life.fill(0);
                this.elapsed = 0;
                for (let i = 0; i < LENGTH; i++) this.advance();
            } else if (dt > 0 && this.elapsed < STEP) return;
            while (this.elapsed >= STEP) {
                this.advance();
                this.elapsed -= STEP;
            }
            this.camera();
            const bg = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.59);
            bg.addColorStop(0, "#0b293d");
            bg.addColorStop(1, "#030f20");
            ctx.fillStyle = bg;
            ctx.fillRect(0, 0, w, h);
            if (!dt) this.redrawMist = true;
            this.atmosphere();
            this.box();
            this.trails();
            if (this.marker) this.drawMarker();
        }
    };
})();
