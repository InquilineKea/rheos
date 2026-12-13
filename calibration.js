"use strict";

const Calibration = (() => {
    const dot = (a,b) => a.reduce((v,x,i) => v + x*b[i], 0);
    const logistic = x => 1 / (1 + Math.exp(-x));
    const header = "participant,site,visit,age,collagen,elastin,hydration,wrinkle";

    function survey(models, key, age, hydration, elasticity) {
        const a = (age-45)/10, h = (hydration-15)/10;
        const m = Number(elasticity === 2), l = Number(elasticity === 3);
        const terms = {age:[], moisture:[h], elasticity:[m,l], both:[h,m,l],
            interaction:[h,m,l,a*h,a*m,a*l]};
        const x = [1,a,a*a,...terms[key]], {beta,cov} = models[key];
        const score = dot(x,beta);
        const margin = 1.96 * Math.sqrt(dot(x,cov.map(row => dot(row,x))));
        return [score,score-margin,score+margin].map(logistic);
    }

    function standardize(column) {
        const mean = column.reduce((a,b) => a+b,0) / column.length;
        const values = column.map(x => x-mean);
        const sd = Math.sqrt(dot(values,values) / (values.length-1));
        if (!Number.isFinite(sd) || sd <= 1e-12) throw Error("Every numeric column must vary.");
        return { values:values.map(x => x/sd), mean, sd };
    }

    // Thin QR with reorthogonalization. Each weight vector maps the original
    // columns to a Q column, so it also gives coefficients in the input basis.
    function regress(columns, y) {
        const n = y.length, q = [], weights = [];
        const x = [Array(n).fill(1),...columns];
        for (const [j,col] of x.entries()) {
            const v = col.slice(), w = x.map((_,i) => Number(i === j));
            for (let pass=0; pass<2; pass++) {
                q.forEach((basis,k) => {
                    const a = dot(v,basis);
                    for (let i=0; i<n; i++) v[i] -= a*basis[i];
                    for (let i=0; i<w.length; i++) w[i] -= a*weights[k][i];
                });
            }
            const norm = Math.sqrt(dot(v,v));
            if (norm < 1e-6 * Math.sqrt(n)) throw Error("Predictors are linearly dependent.");
            q.push(v.map(value => value/norm));
            weights.push(w.map(value => value/norm));
        }
        const projection = q.map(col => dot(col,y));
        const beta = x.map((_,j) => dot(projection,weights.map(w => w[j])));
        const errors = y.map((value,i) => {
            const row = q.map(col => col[i]);
            const leverage = dot(row,row);
            if (leverage > 1-1e-8) throw Error("A leave-one-out fit would be singular.");
            return (value-dot(row,projection)) / (1-leverage);
        });
        const margin = x.map((_,j) => {
            const w = weights.map(col => col[j]);
            const influence = errors.map((e,i) => e * dot(w,q.map(col => col[i])));
            return 1.96 * Math.sqrt(dot(influence,influence)); // HC3, normal approximation
        });
        return {beta:beta.slice(1), margin:margin.slice(1), loo:Math.sqrt(dot(errors,errors)/n), errors};
    }

    // Compare the same held-out specimens in every model. Use the original
    // MPa outcome: the deleted residuals are already in physical units.
    function tensile(samples, outcome="e2", adjustAge=false) {
        const structure = ["orientation","angle","thickness"];
        const fields = ["age","density",...structure,outcome];
        if (!["e2","maxStress"].includes(outcome) || new Set(samples.map(r=>r.id)).size!==samples.length ||
            samples.some(r=>fields.some(k=>!Number.isFinite(r[k])))) {
            throw Error("Expected distinct specimens with complete tensile measurements.");
        }
        const density = adjustAge ? ["age","density"] : ["density"];
        const fit = (rows,features) => {
            const y = rows.map(r=>r[outcome]);
            const columns = features.map(k=>standardize(rows.map(r=>r[k])).values);
            const {errors,loo} = regress(columns,y);
            const mae = errors.reduce((sum,e)=>sum+Math.abs(e),0)/rows.length;
            return {mae,rmse:loo,predictions:errors.map((e,i)=>y[i]-e)};
        };
        const compare = rows => {
            const simple = fit(rows,density), full = fit(rows,[...density,...structure]);
            return {simple,full,gain:simple.mae-full.mae};
        };
        const models = compare(samples);
        const rows = samples.map((sample,i)=>{
            const actual = sample[outcome], simple = models.simple.predictions[i], full = models.full.predictions[i];
            // Repeat the *whole* cross-validation after deletion, not just
            // the average of the remaining errors from the original fits.
            const omitted = compare(samples.filter((_,j)=>i!==j)).gain;
            return {sample,actual,simple,full,omitted,gain:Math.abs(actual-simple)-Math.abs(actual-full)};
        });
        return {...models,rows,mean:fit(samples,[]),age:fit(samples,["age"])};
    }

    function fitCSV(text) {
        const [first,...lines] = text.trim().split(/\r?\n/);
        if (first !== header) throw Error("Use the exact header shown, in that order.");
        const ids = new Set(), columns = Array.from({length:5},() => []);
        let site, visit;
        lines.forEach((line,i) => {
            const [id,s,v,...numbers] = line.split(",").map(cell => cell.trim());
            if (!id || !s || !v || numbers.length !== 5 || line.includes('"') ||
                numbers.some(x => !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(x) || !Number.isFinite(+x))) {
                throw Error(`Row ${i+2}: expected three plain identifiers and five complete numbers.`);
            }
            if (ids.has(id)) throw Error(`Row ${i+2}: duplicate participant. Use one row per person.`);
            if (i && (s !== site || v !== visit)) throw Error("Choose one site and one visit label for this fit.");
            site = s;
            visit = v;
            ids.add(id);
            numbers.forEach((x,j) => columns[j].push(+x));
        });
        if (ids.size < 7) throw Error("Need at least seven complete people for leave-one-out regression.");
        const scaled = columns.map(standardize);
        const y = scaled.pop(), x = scaled.map(item => item.values);
        const age = regress([x[0]],y.values), full = regress(x,y.values);
        return { n:ids.size, beta:full.beta, margin:full.margin, mean:y.mean, sd:y.sd,
            ageError:age.loo*y.sd, fullError:full.loo*y.sd,
            scales:scaled.map(({mean,sd}) => ({mean,sd})) };
    }

    return { dot, survey, header, fitCSV, tensile };
})();

if (typeof module !== "undefined") module.exports = Calibration;
