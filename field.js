"use strict";

// Sampling and particle lifetimes are purely visual. They never feed the solver.
const FieldView = (() => {
    const W = 128, H = 64, L = Fluid.TAU, N = 6400;
    const grid = () => new Float32Array(W * H);
    const basis = Fluid.modes.map(mode => {
        const c = grid(), s = grid();
        for (let j = 0; j < W * H; j++) {
            const phi = (mode.x * (j % W) + mode.y * Math.floor(j / W)) * L / H;
            c[j] = Math.SQRT2 * Math.cos(phi);
            s[j] = Math.SQRT2 * Math.sin(phi);
        }
        return { ...mode, c, s };
    });

    function interpolate(a, i, b, u, v) {
        const r = (i & (W - 1)) === W - 1 ? 1 - W : 1;
        return (1 - v) * ((1 - u) * a[i] + u * a[i + r])
            + v * ((1 - u) * a[b] + u * a[b + r]);
    }

    const colors = [
        [173, 255, 241], [41, 236, 215], [22, 190, 196], [64, 178, 203],
        [112, 170, 202], [178, 190, 205], [251, 179, 118], [255, 149, 75],
        [255, 169, 72], [255, 206, 108], [255, 242, 183],
    ];
    const backgrounds = [
        [18, 184, 171], [6, 128, 144], [4, 83, 106], [4, 49, 75], [5, 28, 48],
        [7, 21, 38], [29, 30, 43], [70, 43, 45], [134, 65, 39], [205, 99, 42], [255, 185, 83],
    ];

    return class {
        constructor(canvas) {
            this.canvas = canvas;
            this.ctx = canvas.getContext("2d", { alpha: false });
            this.bg = document.createElement("canvas");
            this.bg.width = W;
            this.bg.height = H;
            this.base = this.bg.getContext("2d");
            this.image = this.base.createImageData(W, H);
            this.lines = document.createElement("canvas");
            this.pen = this.lines.getContext("2d");
            this.vx = grid();
            this.vy = grid();
            this.curl = grid();
            this.stress = grid();
            this.x = new Float64Array(N);
            this.y = new Float64Array(N);
            this.life = new Float32Array(N);
            this.buckets = Array.from({ length: 2 * colors.length }, () => []);
            this.mode = "flow";
        }

        sample(state, p) {
            const { vx, vy, curl, stress } = this;
            vx.fill(0);
            vy.fill(0);
            curl.fill(0);
            stress.fill(0);
            for (const { x, y, k, i, c, s } of basis) {
                const a = state.q[i], b = state.q[i + 1];
                const h = p.modulus * state.h[i], g = p.modulus * state.h[i + 1];
                const dx = y / k, dy = -x / k;
                for (let j = 0; j < W * H; j++) {
                    const tangential = b * c[j] - a * s[j];
                    vx[j] += dx * tangential;
                    vy[j] += dy * tangential;
                    curl[j] += k * (a * c[j] + b * s[j]);
                    stress[j] += h * c[j] + g * s[j];
                }
            }
            const pixels = this.image.data;
            for (let j = 0; j < W * H; j++) {
                let level = curl[j] / 4;
                if (this.mode === "speed") level = 2 * Math.sqrt(vx[j] ** 2 + vy[j] ** 2) / 3 - 1;
                if (this.mode === "stress") level = stress[j] / 0.3;
                const t = Math.max(0, Math.min(10, 5 + 5 * level));
                const lo = Math.min(9, Math.floor(t)), mix = t - lo;
                const brightness = this.mode === "flow" ? 0.72 : 1.18;
                for (let channel = 0; channel < 3; channel++) {
                    pixels[j * 4 + channel] = brightness * (backgrounds[lo][channel] * (1 - mix)
                        + backgrounds[lo + 1][channel] * mix);
                }
                pixels[j * 4 + 3] = 255;
            }
            this.base.putImageData(this.image, 0, 0);
        }

        trace(dt) {
            const { x, y, life, buckets, vx, vy, curl, pen, lines } = this;
            const scale = lines.width / W, delta = dt * H / L;
            pen.globalCompositeOperation = "destination-out";
            pen.fillStyle = `rgba(0,0,0,${1 - Math.exp(-dt / 0.26)})`;
            pen.fillRect(0, 0, lines.width, lines.height);
            pen.globalCompositeOperation = "source-over";
            for (const batch of buckets) batch.length = 0;
            for (let j = 0; j < N; j++) {
                if ((life[j] -= dt) <= 0) {
                    x[j] = Math.random() * W;
                    y[j] = Math.random() * H;
                    life[j] = 0.25 + Math.random() * 1.15;
                }
                const a = x[j], b = y[j];
                const u = a % 1, v = b % 1, i = (a | 0) + (b | 0) * W;
                const next = (i + W) % (W * H);
                const dx = delta * interpolate(vx, i, next, u, v);
                const dy = delta * interpolate(vy, i, next, u, v);
                const w = interpolate(curl, i, next, u, v);
                const color = Math.max(0, Math.min(10, Math.round(5 + 1.25 * w)));
                const bucket = buckets[color + (j % 6 === 0 ? colors.length : 0)];
                bucket.push(a * scale, b * scale, (a + dx) * scale, (b + dy) * scale);
                x[j] = (a + dx + W) % W;
                y[j] = (b + dy + H) % H;
            }
            pen.lineCap = "round";
            buckets.forEach((points, j) => {
                const bright = j >= colors.length;
                pen.strokeStyle = `rgba(${colors[j % colors.length]},${bright ? 0.88 : 0.49})`;
                pen.lineWidth = lines.width / (bright ? 790 : 1420);
                pen.beginPath();
                for (let k = 0; k < points.length; k += 4) {
                    pen.moveTo(points[k], points[k + 1]);
                    pen.lineTo(points[k + 2], points[k + 3]);
                }
                pen.stroke();
            });
        }

        draw(dt, prime = false) {
            const { canvas, ctx, lines, pen } = this;
            const width = 2 * Math.round(Math.min(900, canvas.clientWidth * devicePixelRatio / 2));
            if (!width) return;
            if (canvas.width !== width || canvas.height !== width / 2 || lines.width !== width) {
                lines.width = canvas.width = width;
                lines.height = canvas.height = width / 2;
                prime = true;
            }
            ctx.drawImage(this.bg, -width / W / 2, -width / W / 2, width, width / 2);
            // The last half-cell wraps to the first row and column of the torus.
            const half = width / W / 2;
            ctx.drawImage(this.bg, 0, 0, 1, H, width - half, -half, 2 * half, width / 2);
            ctx.drawImage(this.bg, 0, 0, W, 1, -half, width / 2 - half, width + half, 2 * half);
            if (this.mode === "flow") {
                if (prime) {
                    this.life.fill(0);
                    pen.clearRect(0, 0, width, width / 2);
                    for (let i = 0; i < 26; i++) this.trace(0.028);
                } else if (dt > 0) {
                    const count = Math.min(4, Math.ceil(dt / 0.033));
                    for (let j = 0; j < count; j++) this.trace(Math.min(0.04, dt / count));
                }
                ctx.drawImage(lines, 0, 0);
            }
        }
    };
})();
