"use strict";

// Fixed publication protocols, independent of the last interactive settings.
const fs = require("node:fs");
const path = require("node:path");
const model = require("../flexibility");
const data = require("../flex-data");

function write(file,rows) {
    const columns = Object.keys(rows[0]);
    const text = rows.map(row=>columns.map(key=>{
        const value = row[key];
        if (typeof value==="number" && Number.isFinite(value)) return +value.toFixed(9);
        if (typeof value==="string" && /^[a-z]+$/.test(value)) return value;
        throw new Error(`Invalid ${key} in ${file}`);
    }).join(","));
    fs.writeFileSync(path.join(__dirname,file),[columns.join(","),...text,""].join("\n"));
    console.log(file,rows.length);
}

const probes = [], trajectories = [];
for (const material of data.cases) {
    const {axis,mask,elastic} = material;
    const spectrum = model.spectrum(material);
    for (const mode of ["extension","force"]) {
        const {rows,last} = model.simulate(data,material,{mode,strain:.20,force:.6,ramp:4,hold:30,release:1,rest:12,cycles:1});
        const {ramp,hold,rest} = last;
        probes.push({
            axis,mode,fragmentation:mask&1,sliding:(mask>>1)&1,crosslinks:(mask>>2)&1,elastic_recoil:elastic,
            mass_fraction:material.mass,connected_fraction:material.connected,
            ramp_force_equiv_N:ramp.force,hold_force_equiv_N:hold.force,
            ramp_strain:ramp.strain,hold_strain:hold.strain,hold_peak_cell_strain:hold.peak,
            hold_recruited_fraction:hold.recruited,residual_strain:rest.strain,recovered_fraction:last.recovered,
            work_equiv_mJ:rest.work,stored_equiv_mJ:rest.storage,dissipated_equiv_mJ:rest.dissipation,
            effective_modes_10pct:spectrum.effective,relative_compliance_10pct:spectrum.compliance,
        });
        if (elastic && (mask===0 || mask===7)) {
            for (const r of rows) trajectories.push({
                axis,mode,state:mask?"edited":"reference",time_s:r.time,phase:r.phase.toLowerCase(),
                strain:r.strain,force_equiv_N:r.force,peak_cell_strain:r.peak,recruited_fraction:r.recruited,
                work_equiv_mJ:r.work,stored_equiv_mJ:r.storage,dissipated_equiv_mJ:r.dissipation,
            });
        }
    }
}
const {prediction} = model.calibration(data);
write("probes.csv",probes);
write("trajectories.csv",trajectories);
write("forearm-fit.csv",data.fit.time.map((t,i)=>({
    time_s:t,displacement_mm:Math.min(4,t),training_mean_N:data.fit.train[i],
    held_out_mean_N:data.fit.test[i],model_N:prediction[i],
})));
