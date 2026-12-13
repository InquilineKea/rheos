"use strict";

function createCalibrationView() {
    const {fan, zhang, survey, checks, depth} = CalibrationData;
    const el = name => document.getElementById("cal" + name);
    const output = el("Estimate"), outcome = el("Outcome"), plot = el("Plot");
    const pct = n => (100*n).toFixed(1) + "%";
    const fmt = n => n.toFixed(2);
    const signed = n => (n > 0 ? "+" : "") + fmt(n);
    const doi = (id,label) => `<a href="https://doi.org/${id}" target="_blank" rel="noopener">${label} &nearr;</a>`;
    const models = {age:"Age only", moisture:"Age + moisture", elasticity:"Age + elasticity",
        both:"Age + both", interaction:"Age interactions"};
    const variables = {
        rank:["SAAID / optical balance","Q3 / biological elasticity","Cheek hydration"],
        eye:["PC1 / dermal echogenicity","PC2 / elastin-collagen profile"],
        survey:["Age","U-zone moisture","Skin elasticity"],
        local:["Age","Collagen organization","Elastic fiber integrity","Hydration"],
    };
    const outcomes = {
        rank:{Rz:"Rz / average maximum", Ra:"Ra / mean"},
        eye:{Wrinkle:"Crow's feet grade", Hydration:"Hydration", R2:"Elasticity / R2"},
        survey:models, local:{wrinkle:"Wrinkle measurement"},
    };
    let tab = "rank", local, rows = [], generation = 0;
    const values = {rank:[0,0,0],eye:[0,0],survey:[45,15,2],local:[0,0,0,0]};
    const defaults = {rank:"Rz",eye:"Wrinkle",survey:"both",local:"wrinkle"};
    const selected = {...defaults};

    function controls() {
        el("Controls").replaceChildren();
        variables[tab].forEach((label,i) => {
            const group = document.createElement("div"), id = "calInput" + i;
            const numeric = tab !== "survey" || i !== 2;
            const [min,max,step] = tab !== "survey" ? [-1.5,1.5,.05] : i === 0 ? [18,87,1] : [5,29,.5];
            group.innerHTML = `<label for="${id}" class="sk-slider">${label}<output for="${id}"></output></label>` +
                (numeric ? `<input id="${id}" type="range" min="${min}" max="${max}" step="${step}">`
                    : `<select id="${id}"><option value="1">High</option><option value="2">Medium</option><option value="3">Low</option></select>`);
            el("Controls").append(group);
            const input = group.querySelector("input,select");
            input.value = values[tab][i];
            input.oninput = () => { values[tab][i] = Number(input.value); draw(); };
        });
    }

    function sync() {
        [...el("Controls").children].forEach((group,i) => {
            const value = values[tab][i], input = group.querySelector("input,select");
            group.hidden = tab === "survey" && i > 0 && (outcome.value === "age" ||
                outcome.value === (i === 1 ? "elasticity" : "moisture"));
            if (input.type !== "range") return;
            input.style.setProperty("--portion", `${100*(value-input.min)/(input.max-input.min)}%`);
            group.querySelector("output").textContent = tab === "survey" ? value + (i ? "%" : " years")
                : tab === "local" ? fmt(local.scales[i].mean + value*local.scales[i].sd) : signed(value);
        });
    }

    function heading(origin, source, title, unit, secondary) {
        el("Origin").textContent = origin;
        el("Source").hidden = !source;
        if (source) {
            el("Source").href = "https://doi.org/" + source.doi;
            el("Source").textContent = `Study / n = ${source.n} \u2197`;
        }
        el("Title").textContent = title;
        el("Unit").textContent = unit;
        el("Secondary").textContent = secondary;
    }

    function table(headers, body) {
        return `<div class="cal-table"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join("")}</tr></thead>
            <tbody>${body.map(row=>`<tr>${row.map(v=>`<td>${v}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }

    function slopes(fit) {
        const {beta,margin} = fit;
        const scale = Math.max(.6,...beta.map((b,i)=>Math.abs(b)+margin[i]))*1.06;
        const pos = v => 50 + v/scale*50;
        plot.innerHTML = `<div class="cal-forest">${beta.map((b,i) => {
            const lo = b-margin[i], hi = b+margin[i];
            return `<div><span>${variables[tab][i]}</span>
                <div class="cal-line"><i style="left:${pos(lo)}%; width:${pos(hi)-pos(lo)}%"></i>
                <b style="left:${pos(b)}%"></b></div>
                <span>${signed(b)} <small>[${fmt(lo)}, ${fmt(hi)}]</small></span></div>`;
        }).join("")}</div><div class="between cal-key"><span>&larr; Less severe</span><span>0 = no slope</span><span>More severe &rarr;</span></div>`;
    }

    function rank() {
        const key = outcome.value, fit = fan[key], input = values.rank;
        const estimate = Calibration.dot(fit.beta,input);
        heading("Fan et al. / digitized correlations",fan,"Roughness of crow's feet","Fitted roughness / rank SD","How much does age explain?");
        slopes(fit);
        output.textContent = signed(estimate);
        el("Meaning").textContent = "Inputs are standardized ranks, not treatment doses. Zero is the cohort center. SAAID compares collagen signal with autofluorescence. Q3 measures recoil, not elastic fiber integrity.";
        el("Caption").innerHTML = `<strong>${pct(fit.r2)} of rank variance explained in sample.</strong> Each dot is the fitted slope per rank SD, holding the other two inputs fixed. Lines show approximate 95% intervals. Varying each digitized correlation by &plusmn;0.01 gives R&sup2; ${pct(fit.sensitivity[0])}&ndash;${pct(fit.sensitivity[1])} at the tested corners.`;
        const {water,recoil} = depth[key];
        el("Details").innerHTML = `<p>Fan et al. measured 60 women aged 30&ndash;55. Cheek hydration and eye-corner roughness are paired by person, not location. Figure 1a does not include age, so we cannot adjust this fit for age or test it on held-out people.</p>
            <p><strong>Separate age check.</strong> ${doi(depth.doi,"Yang et al.")} measured all three features at the outer eye in 65 women. Accounting for age largely removes the association between torque recovery and ${key}. These instruments differ from Fan&rsquo;s.</p>` +
            table(["Outer eye / " + key,"Spearman r","Age-adjusted r"], [
                ["Moisture at 0.5 mm",...water.map(signed)],["Recovery Ur at 3 mm",...recoil.map(signed)],
            ]);
        rows = fit.beta.map((b,i) => ({source:fan.doi,method:"digitized_rank_ols",n:fan.n,outcome:key,
            predictor:["SAAID","Q3","corneometry"][i],input_rank_sd:input[i],beta:b,
            approx_low:b-fit.margin[i],approx_high:b+fit.margin[i],in_sample_r2:fit.r2,
            fitted_rank_sd:estimate,age_adjusted:false}));
    }

    function eye() {
        const [a,b] = values.eye, key = outcome.value;
        const [base,u,v,r2] = zhang.eye[key];
        const label = {Wrinkle:"Grade / 0 to 6",Hydration:"Corneometer / AU",R2:"Cutometer / R2"};
        const display = n => key === "R2" ? pct(n) : fmt(n);
        heading("Zhang et al. / published fit",zhang,"Eye-corner measurements",label[key],"What the two axes capture");
        output.textContent = display(base+u*a+v*b);
        const yUnit = Math.max(.001,Math.abs(u)+Math.abs(v))*1.65;
        const y = n => 110 - 85*(n-base)/yUnit;
        const x = n => 70+(n+1.5)*143;
        const path = (c,color,dash) => `<path d="M${x(-1.5)} ${y(base+u*c-v*1.5)}L${x(1.5)} ${y(base+u*c+v*1.5)}" stroke="${color}" stroke-width="3" ${dash}/>`;
        plot.innerHTML = `<svg viewBox="0 0 520 248" class="data-plot" role="img" aria-label="Fitted outcome by PC2 at selected PC1. Dashed line at PC1 zero.">
            ${[-1,0,1].map(i=>`<path d="M70 ${y(base+i*yUnit)}H500" class="guide"/>
                <text x="62" text-anchor="end" y="${y(base+i*yUnit)+4}">${display(base+i*yUnit)}</text>`).join("")}
            ${[-1.5,-1,-.5,0,.5,1,1.5].map(i=>`<text x="${x(i)}" text-anchor="middle" y="218">${i}</text>`).join("")}
            <text x="284" y="241" text-anchor="middle">PC2 / elastin-collagen profile</text>
            ${path(0,"#bd6635",'stroke-dasharray="6 5"')}${path(a,"#087f76","")}
            <path class="cursor" d="M${x(b)} 20V200"/><circle cx="${x(b)}" cy="${y(base+u*a+v*b)}" r="6" fill="#123846" stroke="#fff"/></svg>`;
        el("Caption").innerHTML = `<strong>Published R&sup2; ${pct(r2)}.</strong> Solid line: selected PC1. Dashed: PC1 = 0. The lines can overlap. These are separate fitted outcomes from one visit, not predictions of change.`;
        const signals = Object.entries(zhang.loadings).map(([name,[p,q]]) =>
            `<span>${name} <b>${signed(p*a+q*b)}</b></span>`);
        el("Meaning").innerHTML = `Optical signals projected onto these two components (SD):<span class="cal-signals">${signals.join("")}</span>
            These are partial reconstructions, not measured fibers. Grade, hydration and recoil are separate outcomes.`;
        el("Details").innerHTML = `<p>In 547 women aged 18&ndash;65, the first component mainly tracks ultrasound density. A higher second component combines greater autofluorescence with lower collagen SHG and lower SAAID. More autofluorescence can reflect disorganized material. It does not imply healthier elastin.</p>` +
            table(["Eye corner","Fitted value","PC1 slope","PC2 slope","Fit R&sup2;"],Object.entries(zhang.eye).map(([name,[c,p,q,r]]) =>
                [label[name],(c+p*a+q*b).toFixed(3),p,q,pct(r)])) +
            `<p>We apply Table 2 as linear equations per Supplement S3, despite its &ldquo;logistic&rdquo; caption. These models omit age and do not estimate a hydration effect on wrinkles.</p>
            <p><strong>Elastic fiber shape.</strong> In 35 women, better eye-corner fiber structure tracked better wrinkle replica scores (r = 0.43, both scales oriented toward healthier skin). Source: <a href="https://www.fancl.jp/laboratory/pdf/20210929_shiwabuinoerasuchin.pdf" target="_blank" rel="noopener">FANCL research release, Fig. 3 &nearr;</a>. See also ${doi("10.1111/ics.13021","Kondo et al.")}. This score is not PC2.</p>
            <p><strong>Collagen-related structure.</strong> ${doi("10.1111/srt.12960","Yamazaki et al.")} paired eye-corner optics and wrinkle replicas in 21 women. Greater birefringence at 107 &micro;m tracked shallower wrinkles (standardized slope &minus;0.86 in a three-feature model). This small, stepwise fit is not a measurement of collagen alignment in the other cohorts.</p>`;
        const projected = Object.fromEntries(Object.entries(zhang.loadings).map(([k,[p,q]])=>["projected_"+k+"_sd",p*a+q*b]));
        rows = Object.entries(zhang.eye).map(([name,[c,p,q,r]]) => ({source:zhang.doi,method:"published_table_2_linear",
            n:zhang.n,site:"eye_corner",outcome:name,pc1:a,pc2:b,...projected,intercept:c,pc1_slope:p,pc2_slope:q,
            in_sample_r2:r,estimate:c+p*a+q*b,age_adjusted:false}));
    }

    function testAge() {
        const key = outcome.value, model = survey.models[key];
        const [age,water,elastic] = values.survey;
        const [p,lo,hi] = Calibration.survey(survey.models,key,age,water,elastic);
        heading("Mongolia / refit from survey rows",survey,"Predicted vs observed","Large eye wrinkle / fitted share","Does measurement improve on age?");
        output.textContent = pct(p);
        el("Meaning").innerHTML = `Approximate 95% interval for the fitted mean: <b>${pct(lo)}&ndash;${pct(hi)}</b>. Full-data fit for width categories 4&ndash;5. Moisture is measured on temples and cheeks. Elasticity is a survey category, not an image of elastin.`;
        const pos = n => 22+218*n;
        plot.innerHTML = `<svg class="data-plot" viewBox="0 0 314 290" role="img" aria-label="Held-out calibration. Horizontal: predicted percent. Vertical: observed percent.">
            ${[0,.25,.5,.75,1].map(i=>`<path class="guide" d="M56 ${pos(i)}H274 M${56+218*i} 22V240"/>
                <text x="48" y="${pos(1-i)+4}" text-anchor="end">${i*100}%</text><text x="${56+218*i}" y="258" text-anchor="middle">${i*100}%</text>`).join("")}
            <path d="M56 240L274 22" stroke="#ad511f" stroke-dasharray="5 4"/>
            <text x="165" y="282" text-anchor="middle">Predicted</text><text x="56" y="14">Observed</text>
            ${model.bins.map(([n,p,y])=>`<circle fill="#087f76" opacity=".85" stroke="white" cx="${56+218*p}" cy="${pos(1-y)}" r="${2+Math.sqrt(n)*.34}"><title>n = ${n}: ${pct(p)} predicted, ${pct(y)} observed</title></circle>`).join("")}</svg>`;
        el("Caption").innerHTML = `Each point groups held-out records by predicted probability in 10-point bands. Larger dots mean more records. The diagonal is perfect agreement. <strong>The chart tests a model; the controls show one fitted estimate.</strong>`;
        el("Details").innerHTML = `<p>One region was left out at a time, then scored using only the other four for fitting. Lower Brier error is better. Adding both measurements to age lowered error in three of five regions. Age interactions are exploratory, added after inspecting the data.</p>` +
            table(["Held-out model","Brier error","AUC"],Object.entries(survey.models).map(([k,m])=>
                [k === key ? `<strong>${models[k]}</strong>` : models[k],m.brier.toFixed(4),m.auc.toFixed(3)])) +
            `<details><summary>Regional errors and adjusted associations</summary>` +
            table(["Held-out region","Records","Age only",models[key]],["Umnugovi","Khuvsgul","Uvs","Dornod","Ulaanbaatar"].map((name,i)=>
                [name,survey.regionN[i],survey.models.age.regions[i].toFixed(4),model.regions[i].toFixed(4)])) +
            `<p>Separate analysis of ${survey.adjustedN} records adjusting for age, sex, region, tobacco and sun exposure. An odds ratio is not a risk ratio or a treatment effect.</p>` +
            table(["Feature","Odds ratio","Approx. 95% interval"],survey.adjustedOR.map(([odds,l,h],i)=>
                [["Moisture +10 points","Medium vs high elasticity","Low vs high elasticity"][i],fmt(odds),`${fmt(l)} to ${fmt(h)}`])) +
            `</details>` +
            `<p>Separate checks of cheek hydration versus crow&rsquo;s feet grade, adjusting for age by rank. The intervals include zero in both studies. ${doi("10.3389/fragi.2023.1304705","Myers et al.")}</p>` +
            table(["Study","People","Partial r","95% bootstrap interval"],checks.map((d,i)=>
                [i ? "France / left side" : "China / full face",d.n,signed(d.rho),d.ci.map(fmt).join(" to ")]));
        rows = model.bins.map(([n,predicted,observed])=>({source:survey.doi,model:key,n:survey.n,age,
            moisture_pct:["moisture","both","interaction"].includes(key) ? water : "",
            elasticity_category:["elasticity","both","interaction"].includes(key) ? elastic : "",
            fitted_share:p,approx_low:lo,approx_high:hi,held_out_brier:model.brier,held_out_auc:model.auc,
            bin_n:n,bin_predicted:predicted,bin_observed:observed}));
    }

    function imported() {
        heading(`Local linear fit / n = ${local.n}`,null,"Age-adjusted slopes","Fitted mean / input units","Leave one person out");
        slopes(local);
        const predicted = local.mean + local.sd * Calibration.dot(local.beta,values.local);
        output.textContent = fmt(predicted);
        el("Caption").textContent = "Slopes are in outcome SD per predictor SD with approximate 95% HC3 intervals. Small samples and correlated inputs can give unstable estimates.";
        el("Meaning").textContent = "Inputs start at their sample means. Each slider spans 1.5 SD either way. Combinations may fall outside observed profiles. This is not a treatment effect.";
        el("Details").innerHTML = `<p>Root mean squared prediction error in the original wrinkle units. Lower is better. Each person is excluded from their own prediction.</p>` +
            table(["Model","Held-out RMSE"],[["Age alone",local.ageError.toPrecision(4)],["Age + all three measures",local.fullError.toPrecision(4)]]);
        rows = local.beta.map((b,i)=>({method:"local_ols",n:local.n,predictor:variables.local[i],beta_standard:b,
            approx_low:b-local.margin[i],approx_high:b+local.margin[i],mean:local.scales[i].mean,sd:local.scales[i].sd,
            input_sd:values.local[i],outcome_mean:local.mean,outcome_sd:local.sd,fitted_mean:predicted,
            age_loo_rmse:local.ageError,full_loo_rmse:local.fullError}));
    }

    function draw() {
        const empty = tab === "local" && !local;
        el("Result").hidden = empty;
        document.getElementById("export").disabled = empty;
        if (empty) { rows = []; return; }
        sync();
        ({rank,eye,survey:testAge,local:imported})[tab]();
    }
    function show() {
        for (const b of el("Tabs").children) b.setAttribute("aria-pressed",b.value === tab);
        el("Upload").hidden = tab !== "local";
        outcome.hidden = tab === "local";
        outcome.replaceChildren(...Object.entries(outcomes[tab]).map(([k,v])=>new Option(v,k)));
        outcome.value = selected[tab];
        controls();
        draw();
    }
    function clear() {
        generation++;
        local = null;
        el("File").value = "";
        el("Notice").textContent = "";
        values.local.fill(0);
        show();
    }
    el("Header").textContent = Calibration.header;
    el("Clear").onclick = clear;
    el("File").onchange = async e => {
        const file = e.target.files[0];
        if (!file) return;
        clear();
        const request = generation;
        try {
            const text = await file.text();
            if (generation !== request) return;
            local = Calibration.fitCSV(text);
            el("Notice").textContent = `Fit complete: ${local.n} unique participant IDs.`;
        } catch (error) {
            if (generation === request) el("Notice").textContent = error.message;
        }
        if (generation === request && !document.getElementById("calibration").hidden) show();
    };
    for (const b of el("Tabs").children) b.onclick = () => {tab = b.value; show();};
    outcome.onchange = () => { selected[tab] = outcome.value; draw(); };
    el("Reset").onclick = () => {
        if (tab === "survey") values.survey = [45,15,2];
        else values[tab].fill(0);
        selected[tab] = defaults[tab];
        show();
    };
    return {show,rows:()=>rows};
}
