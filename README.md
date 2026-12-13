# Rheos: human collagen, mechanics and aging

Explore human skin microscopy, scan through a volume of the reticular dermis, and test how well a uniform stretch predicts fiber alignment. The population, synthetic network and fluid experiments are separate. This is not a lifespan predictor.

![Rheos showing the collagen and elastic fiber signals in the same dermal volume, with one optical section on the right](sources/volume-preview.jpg)

*Volume and section adapted from [Ueda et al. (2019), Supplementary Movie 1](https://doi.org/10.1038/s41598-019-47213-5), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).*

## Quick start

Download [index.html](index.html) using GitHub's **Download raw file** button, then open the downloaded file in a browser. This single file includes the microscopy atlas, figures, solver, controls, styles and fonts. No installation, build, server, network access or account is needed to run it. The simulation resets on reload.

**Collagen** opens first. The images come from published human skin studies. No random graph, age slider or lifespan equation generates the collagen observations.

1. Switch between **Fibrils**, **Detail** and **Bundles** to compare two different hip-skin donors, aged 28 and 82. Change the dermal layer to compare roughness distributions; the images do not change with that control.
2. Compare the local indentation measurements with the tensile measurements below. A bundle can resist indentation more strongly even if a whole specimen is easier to stretch. These studies used different donors, sites, preparations and loading methods.
3. Choose **Play stretch** to advance through 10-40% strain on specimen S22. Pause, drag the plot or scrub in 0.1 percentage point steps. The left frame snaps to the nearest published second-harmonic generation (SHG) image at 10%, 15%, 30% or 40%. The right view continuously deforms a crop of the first frame under the selected width assumption. It is a model, not interpolated experimental evidence.
4. Choose one of 24 samples by donor age and tensile modulus, or use its sample ID in the menu. Move the strain slider to compare modeled stress with the observed midpoint and maximum. The published table lacks the initial modulus for three samples; those have no synthetic curve.
5. **Export CSV** includes study DOIs, measurement source, units in column names, digitized values, width assumption, predictions and a stress curve for the selected specimen when available. Strains and signal fractions are on a 0-1 scale. Missing data are blank.

## 3D volume

Select **3D volume** (`#volume`). Drag to orbit, scroll to zoom, or focus the canvas and use the arrow keys, `+`, `-` and `Home`. The channel menu switches between collagen, elastic fibers and both signals. **Scan depth** advances the cut plane. Drag the depth slider or step one section at a time and select the preview to enlarge it. **Orbit** turns the volume automatically. WebGL 2 is used for volume rendering; when unavailable, all 192 sections remain browsable in 2D.

The source is [Ueda et al., *Combined multiphoton imaging and biaxial tissue extension for quantitative analysis of geometric fiber organization in human reticular dermis*](https://doi.org/10.1038/s41598-019-47213-5), Scientific Reports (2019), [Supplementary Movie 1](https://static-content.springer.com/esm/art%3A10.1038%2Fs41598-019-47213-5/MediaObjects/41598_2019_47213_MOESM1_ESM.avi), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). This specimen is cleared and biaxially extended. **Depth is not time or age**. This is a different study from the S22 stretch test and the age-group comparison.

`sources/extract_volume.py` verifies the movie hash, decodes the 192 published JPEG frames in order, downsamples each from 1536 square to 224 square and packs them into a 16-by-12 JPEG atlas. `dermal-volume.js` approximates the cyan SHG signal using the mean of green and blue and the red two-photon autofluorescence signal using red. It ray-marches the 3D texture with adjustable threshold, opacity weighting and depth shading. The volume proportions use the 633-micrometer field width and assume consecutive frames follow the study's 2-micrometer acquisition interval. The movie does not specify an absolute starting depth. Contrast changes, compression and seams between adjacent scan fields are visible. This visualization is neither a raw calibrated image stack nor a segmented map of fiber connectivity or crosslinks.

## What comes from collagen measurements

**Fibrils and bundles.** He, Fisher, Kim and Quan (2023), [Age-related changes in dermal collagen physical properties in human skin](https://doi.org/10.1371/journal.pone.0292791). Fig. 1A and 1D show Sirius red staining and atomic force microscopy of sun-protected hip skin. The overview is cropped to avoid the overlaid insets; **Detail** retains the authors' arrows and 500 nm scale bars. The AFM sections were air-dried, not imaged in living skin. The younger and older groups each had six donors; these are not longitudinal observations.

- Roughness is an approximate transcription of marker centers in Fig. 1F calibrated to its 0 and 100 nm ticks. The plotted mean is calculated from those six points per group and layer. No raw AFM heights, donor identities or cross-layer pairing are inferred.
- Reticular bundle stiffness (mN/nm) and hardness (GPa) are the numerical means and standard errors in the Results paragraph for Fig. 2. Its percentage wording conflicts with its means; the display does not reuse those percentages or substitute the plotted points for the text. The unit of observation is a donor, not an independent person for each indent.

**Fiber alignment.** Zhou et al. (2024), [Uniaxial mechanical stretch properties correlated with three-dimensional microstructure of human dermal skin](https://doi.org/10.1007/s10237-023-01813-3). The four S22 images are cropped from the collagen row of Fig. 6A, with scale bars intact. They are published 2D slices, not a raw volumetric stack. The 3D orientation index is read from the red dots on the right axis in Fig. 6D; the values differ slightly from the prose. It is distinct from the in-plane alignment metric below.

We approximate Fig. 6B's in-plane collagen angular distributions at the midpoints of 36 five-degree bins and normalize each to unit mass. The grey trace at 47.5 degrees is obscured by other curves and is interpolated between neighbors. We calculate the share of the plotted signal within 30 degrees of the pull, treating 0 and 180 degrees as the same axis. This cutoff is an analysis choice, not a reported endpoint or a count of individual fibers.

The alignment model uses only the 10% distribution. Relative axial stretch is `a = (1 + strain) / 1.10`. Transverse stretch `b` is either 1 (fixed width) or `1 / sqrt(a)` (volume preserved with equal lateral contractions). A direction at angle `theta` maps to `atan2(b sin(theta), a cos(theta))`. The code integrates the initial distribution to `atan((a/b) tan(30 degrees))` on each side of the axis, allowing partial bins. Later profiles test the uniform-deformation assumption without fitting them. At 40% strain the digitized share is about 51%, versus 46% for lateral contraction and 42% for fixed width. Disagreement in this single sample does not establish a cause.

**Whole specimens.** [Supplementary Table S1](https://media.springernature.com/original/springer-static/esm/art%3A10.1007%2Fs10237-023-01813-3/MediaObjects/10237_2023_1813_MOESM1_ESM.pdf) supplies measured mechanical and collagen properties of 24 split-thickness thigh specimens, ages 61-95 as tabulated. The tensile response includes other tissue constituents, not just collagen. The continuous tensile test and the paused imaging experiment are different runs. Only S22 has the four illustrated strain states. The reported fiber thickness uncertainty is the standard error.

For a specimen with initial and linear-region moduli `E1` and `E2`, test limit `X` and maximum stress `S`, `collagen.js` interpolates:

```text
p = (E2 - E1) X / (S - E1 X)
stress(x) = E1 x + (S - E1 X) (x / X)^p,  0 <= x <= X
```

This assumes the terminal slope equals the linear-region modulus. The measured strain at `S/2` is **not** used to fit the curve; comparing it to the modeled crossing gives a mean absolute error of about 1.5 percentage points over 21 specimens. That is a within-specimen check, not independent validation, a raw stress trace or an age-progression law. None of these measurements establish a rejuvenation or survival effect.

### Data provenance and rebuild

The microscopy articles are [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes are the stated crops, volume rendering, digitization and derived analyses. The processed assets and numeric inputs are included; **only `node build.js` is needed to rebuild the page**. The large original research files are not included in the repository.

To regenerate the collagen data, download the [He article XML](https://journals.plos.org/plosone/article/file?id=10.1371/journal.pone.0292791&type=manuscript) as `sources/he-2023.xml`, [Fig. 1](https://journals.plos.org/plosone/article/file?id=10.1371/journal.pone.0292791.g001&type=large) as `sources/he-fig1.png`, [Zhou Fig. 6](https://media.springernature.com/full/springer-static/image/art%3A10.1007%2Fs10237-023-01813-3/MediaObjects/10237_2023_1813_Fig6_HTML.png) as `sources/zhou-fig6.png` and the supplementary PDF linked above as `sources/zhou-supplement.pdf`. `sources/extract_collagen.py` verifies their SHA-256 hashes, extracts the table and text, records graph calibration and crops the original images without recoloring. It rebuilds `collagen-data.js` and the ten image panels. The volume extractor downloads the 88 MB movie unless `sources/dermis-2019-movie1.avi` is already present. Python is needed only for data regeneration (tested with Python 3.8, Pillow 7.2.0 and PyPDF2 3.0.1):

```powershell
py -3.8 sources/extract_collagen.py
py -3.8 sources/extract_volume.py
node build.js
```

## Separate 3D sandbox

The **3D sandbox** asks whether reduced collagen production arises from changes in the cells, their extracellular matrix, or both. Its network is synthetic and not reconstructed from the collagen images. The small microscopy panels are actual human skin sections.[^qin]

1. Choose **Replay aging** or scrub from 25 to 80. Select a fibroblast to inspect its contact, signaling and output. Drag the model to rotate, scroll to zoom, or focus it and use the arrow keys, `+`, `-` and `Home`.
2. Compare **Young cells** with **Young matrix**. Each replaces only the named compartment with its starting state. The other compartment keeps its history. Spreading and signaling adjust immediately. These are hypothetical exchanges, not treatments.
3. Select **Injure matrix**. Follow the stiffness gap for up to five more model years. Selecting a different cell or swap repeats the injury there. **Undo injury** returns to the pre-injury state.
4. Compare movement and force at the same age. **New noise** changes the shared disturbance but not the separate contraction test. Switch off individual mechanisms to see how much each conclusion depends on them.
5. **Export CSV** includes the annual baseline, all four immediate exchanges, and, when active, six injury samples with matched reference stiffness. Values are fractions rather than percentages. The mechanical assays are exported for the exchange and injury rows.

### Hypothetical dermal aging model

```mermaid
flowchart LR
    accTitle: Cell and collagen feedback
    accDescr: Matrix loss reduces spreading. Less spreading reduces production and increases protease drive, further weakening the scaffold.
    matrix[Intact collagen] --> contact[Attachment and spreading]
    contact --> signal[TGF-beta response]
    capacity[Intrinsic capacity] --> synthesis[Procollagen output]
    signal --> synthesis
    synthesis -->|Deposition| matrix
    contact -->|Less spreading raises| enzyme[MMP-1 drive]
    enzyme -->|Cleavage| fragments[Fragments]
    enzyme -->|Reduces| matrix
    matrix --> load[Tensile response]
    links[Glycation] --> load
```

### Evidence and assumptions

The human data compare groups, not the same people over decades. Varani et al. measured mean type I procollagen production of 82 vs 56 ng/mL in isolated fibroblasts and 78% vs 58% cell boundary contact in tissue (young 18-29 vs older 80+). They reported a 68% reduction in tissue procollagen and roughly half as much cell spreading.[^varani] The simulation uses the first two contrasts as anchors; the others are comparisons, not independent validation.

| Older vs young | Study | Default model at 80 | Role |
| --- | ---: | ---: | --- |
| Isolated cell capacity | 68.3% | 67.5% | Intrinsic rate anchor before cell variation |
| Attached cell boundary, absolute | 58% | 57.9% | Feedback calibration |
| Spreading | 50% | 55.2% | Comparison |
| Tissue procollagen | 32% | 37.3% | Comparison with synthesized output, not a concentration fit |

The model does **not** infer human aging from fluid flow. Published human and cell studies support the directions of the spreading, TGF-beta and MMP-1 interactions.[^fisher][^qin][^fragment] They do not establish the numerical equations, the simulated swap benefits or the force readouts. Structural support has been associated with increased local collagen production in older human skin,[^support] but an entire matrix exchange is not that experiment.

### Tissue equations

`dermis.js` builds 72 fibroblasts and 244 collagen bundles on a jittered three-dimensional graph (seed 42). Initial intact mass is one per bundle; additional glycation is measured relative to that initial state. At a cell, `m` is the mean intact mass of incident bundles. The following closures are assumptions:

```text
capacity(t) = exp(-pace * ln(82/56) * t/55)  for elapsed years t after 25
r = min(1, 2m/(1+m))                          relative contact
attached fraction = 0.78 r                    spreading = r^2
response = spreading                          MMP drive = 1 + 0.86(1 - spreading)
procollagen output = capacity * response
```

Cell pace and bundle turnover individually vary between 0.65 and 1.35 times their nominal values. The 0.86 gain approximates the older contact measurement. Switching off feedback fixes both response and protease drive to one. These are fast signaling proxies, not measured receptor or enzyme concentrations. The spreading rule is motivated by two-sided support, not a measured force law.

For each bundle, `P` and `M` are the two neighboring cells' mean output and protease drive. `k` is the local turnover coefficient, nominally `ln(2)/15` per year based on a skin collagen half-life estimate.[^turnover] Euler steps of 1/8 year update intact mass `C`, glycated subset `G` and debris `D`. Free space increases deposition, so synthesis and deposition are distinct. Cleavage transfers collagen to debris, which clears separately.

```text
dC/dt = k P (2 - C) - k M C
dG/dt = 0.018 (C - G) - k M G
dD/dt = k M C - 0.5 D
```

### Functional tests

The mechanical probe solves a scalar spring balance on the 3D graph. A bundle with length `L` and axial projection `dx` has stiffness `[0.1 + (dx/L)^2] (C + 0.6 G) / L`. The axial displacement is fixed to zero and one at the left and right faces. Interior displacements relax to force balance. The reaction force relative to the age-25 reference is the stiffness index. Neither the glycation rate nor its stiffness multiplier is inferred from human measurements.

The injury transfers 65% of local intact mass into fragments, removing the same fraction of associated crosslinks. Recovery is `1 - (K_twin - K_injured) / initial_gap`. A smaller gap can reflect deterioration of the reference. Both values are shown. This slow turnover test is not a wound-healing forecast: there are no immune cells, proliferation, vasculature or explicit wound response.

For fast dynamics, hold both faces fixed and freeze remodeling. Integrate the overdamped interior motion with unit drag, time step 0.04, and independent centered random displacement increments of variance 0.04. Discard 200 steps and measure RMS displacement from rest for 600 steps. Use the same sequence for the young and selected networks. Separately, each bundle attempts a shortening proportional to its axial projection and its two cells' average spreading. Linear reciprocity gives the transmitted force from that shortening dotted with the unit-stretch bundle forces. This measures a mechanical task, not organismal adaptability. Neither result changes the survival model.

### Tissue sources

The offline build embeds the crop `sources/qin-2014-fig1a.png` with both scale bars intact.[^qin]

[^qin]: Qin Z, Voorhees JJ, Fisher GJ, Quan T. [Age-associated reduction of cellular spreading/mechanical force up-regulates matrix metalloproteinase-1 expression and collagen fibril fragmentation via c-Jun/AP-1 in human dermal fibroblasts](https://pmc.ncbi.nlm.nih.gov/articles/PMC4326925/#fig01). Aging Cell (2014), DOI 10.1111/acel.12265. Figure 1A, Creative Commons Attribution (CC BY), cropped to the two representative images with age labels added separately.
[^varani]: Varani et al. [Decreased collagen production in chronologically aged skin](https://pmc.ncbi.nlm.nih.gov/articles/PMC1606623/). American Journal of Pathology (2006), DOI 10.2353/ajpath.2006.051302.
[^fisher]: Fisher et al. [Reduction of fibroblast size/mechanical force down-regulates TGF-beta type II receptor](https://pubmed.ncbi.nlm.nih.gov/26780887/). Aging Cell (2016), DOI 10.1111/acel.12410.
[^fragment]: Fisher et al. [Collagen fragmentation promotes oxidative stress and elevates matrix metalloproteinase-1 in fibroblasts in aged human skin](https://pubmed.ncbi.nlm.nih.gov/19116368/). American Journal of Pathology (2009), DOI 10.2353/ajpath.2009.080599.
[^support]: Quan et al. [Enhancing structural support of the dermal microenvironment activates fibroblasts, endothelial cells, and keratinocytes in aged human skin in vivo](https://pubmed.ncbi.nlm.nih.gov/23096713/). Journal of Investigative Dermatology (2013), DOI 10.1038/jid.2012.364.
[^turnover]: Verzijl et al. [Effect of collagen turnover on the accumulation of advanced glycation end products](https://pubmed.ncbi.nlm.nih.gov/10976109/). Journal of Biological Chemistry (2000), DOI 10.1074/jbc.M006700200.

## Separate population model

In **Survival**, inspect any birthday from 40 to 90 and compare the baseline and hypothetical intervention. Change the population and inspect survival, annual death probability, recovery time or fluctuation amplitude. **Export CSV** saves the inputs, yearly probabilities and outcomes. The rows at ages 91 through 100 omit physiological measures; at 100 there is no one-year death probability in the source.

Try three controls before interpreting any modeled gain:

1. Choose **Test zero mortality link**. Faster recovery can coexist with exactly the same survival.
2. Choose **Reduce stress noise**. Variance falls but the isolated recovery curve does not change.
3. Choose **Remove matrix crosslinks once** and set the matrix share to zero. Crosslink burden changes but cannot affect recovery or longevity under that hypothesis.

## What the evidence supports

**Mortality is empirical.** The baseline is a synthetic cohort of 100,000 people alive at 40, subject to the US 2023 period life table for each subsequent age.[^1] For each one-year probability `q`, update `S_next = S (1 - q)`. Mean age at death conditional on reaching 40 is `40 + sum(S (1 - q/2)) + S_100 e_100`. The sum covers ages 40 through 99. The final term uses the published remaining years for the open 100+ interval. This is not an individual prognosis or a forecast of future rates.

**Recovery is literature-guided.** Pyrkov, Fedichev and colleagues reported an increase in the correlation time of a blood-count-derived dynamic organism state indicator from about two weeks to over eight weeks across ages 40 to 90.[^2] `longevity.js` approximates those endpoints as 2 and 8 weeks and interpolates recovery *rates*. There is no fitted individual aging clock, healing time or predicted maximum lifespan.

**The mechanisms are hypotheses.** Matrix crosslink burden `C` and feedback loss `F` start at zero at 40 and increase by 0.02 per year through 90. These are normalized loss indices, not measured concentrations. A small human tendon study found elevated crosslinks in the older group without detecting a significant mechanical difference.[^3] It provides no coefficient for a causal effect on whole-body recovery.

```text
k = 0.5 - 0.375 (w C + (1 - w) F)    per week
dx = -k x dt + sqrt(2 D) dW          D = 0.5 at baseline
correlation time = 1/k               stationary variance V = D/k
isolated shock remaining at t weeks = exp(-k t)
```

At fixed age, the noisy view starts three normalized units above equilibrium. Exact weekly transitions use the same standard normal innovation in all arms and noise scale `sqrt(V (1 - exp(-2 k)))`. The isolated view divides the difference from an unshocked twin by the initial impulse. Increased variability here follows mathematically from slower recovery at fixed noise power. It is not independent evidence for that hypothesis.

The sustained slowdown reduces both future annual increments. A one-time matrix or feedback intervention removes a fraction of the selected stock on the intervention birthday; that deficit from the untreated trajectory halves every selected half-life. Reduced noise scales `D`, not `k`. Chronological age never reverses.

**There is no established conversion to extra years.** For the hypothetical scenario only, a user-specified fraction `f` of the annual hazard scales with variance: `q_scenario = 1 - (1 - q)^(1 - f + f V_scenario/V_baseline)`. Neither study estimates `f` or `w`. The default values (25% and 40%) and the intervention effects are illustrative, not estimates. From age 90 onward both arms resume the same conditional mortality.

**Run matched 3D test** transfers the age-40, selected baseline and scenario states to three fixed-condition fluids. `C` scales the balanced profile's crosslinks, memory and mode restriction. `F` scales feedback loss and noise susceptibility. The external forcing amplitude scales with `sqrt(D/0.5)`. Each comparison uses seeds 42 through 45. The snapshots show seed 42 before the impulse with identical tracer initialization. Fluid measurements never enter the survival equation.

### Sources

[^1]: NCHS, United States Life Tables, 2023. National Vital Statistics Reports 74(6), tables [1](https://ftp.cdc.gov/pub/Health_Statistics/NCHS/Publications/NVSR/74-06/Table01.xlsx), [2](https://ftp.cdc.gov/pub/Health_Statistics/NCHS/Publications/NVSR/74-06/Table02.xlsx) and [3](https://ftp.cdc.gov/pub/Health_Statistics/NCHS/Publications/NVSR/74-06/Table03.xlsx). To regenerate the numeric inputs, download those workbooks into `sources/` with their original filenames, run `py -3.8 sources/extract_life_tables.py` with openpyxl installed, then `node build.js`.
[^2]: Pyrkov et al. (2021), Nature Communications, [article and Figure 3](https://pmc.ncbi.nlm.nih.gov/articles/PMC8149842/#Fig3). DOI: 10.1038/s41467-021-23014-1.
[^3]: Couppé et al. (2009), Journal of Applied Physiology, [Mechanical properties and collagen cross-linking of the patellar tendon in old and young men](https://pubmed.ncbi.nlm.nih.gov/19556458/). DOI: 10.1152/japplphysiol.00291.2009.

## Separate fluid lab

**3D is the default in the fluid lab.** Its independent exposure slider is dimensionless, not chronological age. If 3D fails to start, Rheos falls back to 2D. Append `?mode=2d#simulator` to launch the plane directly. Drag inside the volume to orbit, scroll or pinch to zoom, and use the cube button to restore the camera. With the volume focused, use the arrow keys and `+` / `-`. Moving the camera never advances or changes the physical state. The **3D / 2D** buttons retain separate live runs in memory.

1. Watch the young fluid organize. **Auto-age** changes the exposure from 0 to 100% over 120 simulated time units. Drag **Fluid age** to hold a fixed exposure instead.
2. Choose **Noise-sensitive** or **Rigid network**. The first five sliders specify the *extent of change at full age*, not instantaneous values. **Active drive** operates at every age.
3. Click **Perturb** for the central camera ray, or click the field to place a vortex. In 3D, **Depth** interpolates along that ray from the near face (0%) to the far face (100%). The default 50% on the central ray hits the box center. A ring marks the original impulse location during the four-unit recovery test. A second pulse replaces the previous test. If paused, press **Play** to advance.
4. Click **Rejuvenate** to multiply current exposure by 0.4. Existing strain and circulation persist. Auto-aging continues if enabled. **Reset** repeats seed 42 at age zero with the chosen settings.
5. Select a measurement to view its history. The signal selector includes stored energy, input power, energy expenditure and target error. Space toggles playback with the page focused; Escape exits the expanded field.
6. **Matched trials** in **Fluid lab** runs eight matched seeds without altering the live run. Select **Current simulator settings** to test your sliders at the standardized exposures. **Export CSV** saves the last completed batch on this tab or the simulation history in the fluid lab.

The live solver pauses when another tab of the app is selected. Seeded dynamics do not depend on tracer randomness. For comparisons use simulated time, not wall time.

## Testing the counterhypothesis

**Can a more active fluid become less able to make a useful change?** The experiment compares fluctuations before an intervention with two independent responses. Neither test score is supplied to the equations.

```mermaid
flowchart LR
    accTitle: Matched aging experiment
    accDescr: Each seed creates three age histories. At time 38 each history branches into three interventions with identical future noise. Responses are measured at time 42.
    seed([Shared seed]) --> young[Young throughout]
    seed --> aged[Aged throughout]
    seed --> treated[Aged until 20, then 40%]
    young --> sample[Sample each at 38]
    aged --> sample
    treated --> sample
    sample --> reference[Unchanged]
    sample --> kick[Vortex impulse]
    sample --> command[Shift goal]
    reference --> compare([Compare at 42])
    kick --> compare
    command --> compare
```

For each seed, all three arms have identical initial conditions and identical sequences of standardized noise innovations. The actual forcing amplitude may differ. The aged arm is held at full exposure from initialization; it is not a continuation of the young arm. The third arm shares the aged trajectory until time 20. All branches start their tests at time 38. Fluctuation statistics use times 26 through 38, so the tests cannot inflate baseline activity.

- **Activity** is the RMS deviation of the velocity vector from its own window mean. It is not speed or entropy.
- **Goal response** uses a horizontal translation of the target by pi/3, with the same energy and spectrum. If `d = shifted - target`, the score is `(q_command - q_reference) dot d / ||d||^2` at +4. A value of 1 means the requested displacement along `d`; overshoot can exceed 1. This projection does not penalize orthogonal errors.
- **Functional recovery** is `1 - ||q_pulse - q_reference|| / ||initial impulse||` at +4. The applied impulse has unit RMS. Recovery can be negative; it measures return to the matched flow, not attainment of the goal. A stationary, rigid fluid can damp disturbances without being able to follow a new command.

### Reference runs

These are simulator outputs for seeds 42 through 49, not experimental observations. The count is the number of aged arms with higher activity, weaker goal response **and** poorer recovery than their matched young arms. The tables show the eight-seed means. The app also reports sample standard deviations.

**3D volume**

| Profile and condition | Activity | Goal response | Recovery | Count |
| --- | ---: | ---: | ---: | ---: |
| Young, all default profiles | 0.296 | 106.1% | 95.5% | - |
| Noise-sensitive, aged | 2.246 | 3.1% | -11.6% | 8/8 |
| Noise-sensitive, rejuvenated | 1.100 | 63.0% | 85.6% | - |
| Noise only, aged | 1.806 | 73.5% | 95.5% | 5/8 |
| Rigid network, aged | 0.316 | 3.6% | 79.9% | 8/8 |
| No aging, aged | 0.296 | 106.1% | 95.5% | 0/8 |

Negative recovery in the noise-sensitive arm means the mean distance from the unperturbed twin at +4 was **larger** than the initial impulse. This concerns the distance between trajectories, not a negative speed. The 2D and 3D models have different mode sets, controller targets and spectral cutoffs. Compare conditions *within* a dimension; the difference between tables is not a controlled estimate of the effect of dimensionality alone.

**2D plane**

| Profile and condition | Activity | Goal response | Recovery | Count |
| --- | ---: | ---: | ---: | ---: |
| Young, all default profiles | 0.273 | 108.3% | 97.9% | - |
| Noise-sensitive, aged | 1.569 | 3.2% | 49.0% | 8/8 |
| Noise-sensitive, rejuvenated | 0.873 | 66.5% | 89.4% | - |
| Noise only, aged | 1.658 | 67.1% | 94.2% | 8/8 |
| Rigid network, aged | 0.217 | 3.5% | 84.6% | 0/8 |
| No aging, aged | 0.273 | 108.3% | 97.9% | 0/8 |

**Noise only** changes susceptibility without weakening the controller or changing the linear probe. **No aging** makes all arms identical. In 2D, **Rigid network** illustrates reduced flexibility with *less* fluctuation. The same profile does not give this decrease in the 3D reference run. Try other seeds and parameter combinations. Counts are descriptive, not a significance test or a biological prediction.

## Equations and numerical choices

`fluid.js` implements both periodic Fourier-Galerkin solvers. They retain one member of each pair of opposite wave vectors, exclude mean flow and use spatial RMS-orthonormal cosine/sine coordinates.

**3D:** The box is `4*pi` by `2*pi` by `2*pi`. For each of 50 retained vectors `k = (m/2,n,l)` with `0 < |k| <= 2.25`, two perpendicular unit vectors `e` span the plane normal to `k`. Each polarization contributes `sqrt(2) e (a cos(k.x) + b sin(k.x))` to velocity, yielding `M = 200` real coordinates and identically zero divergence. The nonlinear term projects `-(u dot grad)u` onto these transverse directions, eliminating pressure while permitting vortex stretching. The momentum convolution includes interactions across depth, not a stack of 2D layers. The memory is a reduced modal model, not a full material stress tensor.

`volume.js` reconstructs velocity, curl and memory stress on a 32 by 16 by 16 sampling lattice. Tracers use midpoint integration with periodic trilinear interpolation. The flow view colors trails by signed vertical curl; other views use vector magnitudes. Diffuse color and depth shading are visual aids, not quantitative volume integrals. The 3D impulse is a band-limited vortex about the vertical axis, localized in all three directions.

**2D:** The domain is `4*pi` by `2*pi`. The retained vectors `k = (m/2,n)` have `0 < |k| <= 3.75`. There are 44 pairs, or `M = 88` real coordinates. Each cosine/sine pair represents vorticity divided by wavenumber. Velocity follows from `u = (partial_y psi, -partial_x psi)` and `-Laplacian psi = omega`. `field.js` samples this field on a 128 by 64 visualization grid. Neither visualization grid is used to integrate the physical state.

For each real coordinate `i`, write `k` for its wavenumber, `h` for a Maxwell-like strain memory, `T_i` for the goal coefficient, `z` for external colored noise, and `A` for exposure in `[0,1]`. Slider percentages become fractions. The phase-independent active pump and the phase-selecting feedback are separate.

```text
X = A * links                           G = 0.014 + 0.14 X
tau = 0.4 + 3.6 A * memory              g = 1.12 (1 - A * feedback)
chi = 0.68 + 4 A * noise                B_i = 14 (A * loss)^2 (k/3)^4
m_i = 1 / (1 + B_i)                     D_i = 0.09 + (0.035 + 0.045 X) k^2 + 0.14 B_i
b_i = exp(-((k - 1.86)/0.58)^2)

pump_i = 1.12 drive b_i m_i q_i / (1 + 1.35 ||q||^2)
feedback_i = g m_i (T_i - q_i)
noise_i = chi sqrt(m_i / M) z_i

dq_i/dt = N_i(q) + pump_i + feedback_i + noise_i - D_i q_i - G k h_i
dh_i/dt = k q_i - h_i/tau
```

In 2D, `N` is the retained Fourier convolution of `-u dot grad(omega)` divided by wavenumber. In both solvers advection redistributes kinetic energy without creating it. The chosen target is a fixed unit-RMS mixture of modes, not an independently fitted biological goal. Higher crosslink exposure raises elastic modulus and viscous resistance. Mode restriction progressively attenuates high-frequency actuation and forcing and increases drag, rather than deleting state variables.

The solver advances with explicit midpoint integration at `dt = 0.025`. Standardized independent Ornstein-Uhlenbeck forces use `z_next = rho z + sqrt(1-rho^2) Normal(0,1)` with `rho = exp(-dt/0.28)` and are held during each step. Measurements are sampled every 0.1 units. The live view uses 24 units of young initialization, displaying the final 12 as negative-time history. A rolling statistic can mix exposures, transients and pulses. Time stepping is for the supplied parameter ranges, not arbitrarily large stacked impulses.

## Thermodynamic bookkeeping

For unit mass and an isothermal continuum sink at temperature 1:

```text
E = (||q||^2 + G ||h||^2) / 2
P = sum_i q_i (pump_i + feedback_i + noise_i)
Qdot = sum_i D_i q_i^2 + (G/tau) ||h||^2
dE/dt = P - Qdot + (dG/dt) ||h||^2 / 2
sigma_passive = Qdot / temperature
```

The strain coupling cancels between kinetic and stored elastic energy. Only the indicated frictional and relaxation processes have an assigned irreversible entropy production. The colored drive is external work, not thermal noise. There is no claim about whole-system entropy production, metabolic cost, molecular crosslink chemistry, or an actual rejuvenation treatment.

`power` is signed external power. `expense` sums the positive parts of modal work rates separately by forcing channel; `spent` integrates this non-regenerative budget, including initialization. It depends on the chosen modal basis. `work` integrates signed power plus instantaneous changes of stored energy from impulses and modulus changes. `dissipated` integrates passive losses. `residual = E - E_initial - work + dissipated` monitors integration error. Cumulative values in the three arms include different histories; use instantaneous rates for a current-state comparison.

## Diagnostics and data

| CSV fields | Definition |
| --- | --- |
| `time`, `seed`, `dimensions`, `age`, `event` or `arm` | Simulation time, seed, physical dimension (2 or 3), exposure fraction, and live interventions or batch condition. Pulse coordinates are in domain units. |
| `links`, `feedback`, `memory`, `loss`, `noise`, `drive` | Slider settings as fractions or multipliers. |
| `modulus`, `tau`, `gain`, `susceptibility` | Current `G`, strain time, controller gain and noise sensitivity. |
| `activity`, `dimension` | Square root of the trace of centered covariance `C` and participation ratio `tr(C)^2 / tr(C^2)` over 121 samples. |
| `correlation` | First interpolated 1/e crossing of the centered vector autocorrelation, normalized by the number of pairs at each lag; searched through half the window. |
| `gap`, `control` | Slowest decay rate and mean velocity controllability of the linear response probe below. |
| `speed`, `order`, `alignment`, `error` | RMS speed, band-weighted kinetic fraction, cosine with target and RMS distance to target. |
| `energy`, `entropy`, `power`, `expense`, `spent`, `work`, `dissipated`, `residual` | Stored energy, passive entropy rate, and the work and loss accounts above. |
| `recovery`, `probeTime`, `switchGain` | Recovery fraction, elapsed probe time, and trial-only goal response. The live recovery reading holds at +4 until the next pulse. |

For the response probe, replay the nonlinear transport, pump and noise as common external histories. Freeze the current coefficients. The remaining per-coordinate response to a small goal command has drift and input

```text
L_i = [ -(D_i + g m_i)   -G k ]       U_i = [ g m_i ]
      [       k         -1/tau ]             [   0   ]
```

The spectral gap is `min_i -max Re eig(L_i)`. Controllability is the mean per-coordinate integral from 0 to 2 of the squared velocity component of `exp(L_i t) U_i`, with 64 midpoint intervals. These are conditional linear diagnostics, **not** the spectrum or controllability of the full nonlinear stochastic dynamics. The independent goal-switch test retains the full equations.

Empty CSV cells denote missing or unresolved values. Fractions are not multiplied by 100. Live exports retain one row per sample time since reset; simultaneous actions share a row. Trial rows report the pre-test state at 38 with `recovery` and `switchGain` evaluated at 42.

## Verification

From this folder with Node.js 20 or newer:

```powershell
node --test tests/collagen.test.js tests/dermis.test.js tests/fluid.test.js tests/longevity.test.js
node -e "const f=require('./fluid.js').Fluid3D; console.table(f.trial(42, f.presets.noisy), ['arm','activity','switchGain','recovery','control'])"
node -e "const f=require('./fluid.js'); console.table(f.trial(42, f.presets.noisy), ['arm','activity','switchGain','recovery','control'])"
```

The tests compare the reconstructed life tables to published remaining life at 40 and 65 and survival to 90, and check the null hypotheses, pulse decay and matched shocks. Fluid tests cover transverse bases, 3D energy and helicity conservation, shear-wave interaction, depth-dependent periodic impulses, 2D transport invariants, passive energy decay, deterministic time-step convergence, covariance, a scalar Gramian, intervention work and matched forcing. They do not validate an intervention effect or establish resolution independence.

`app.js` handles controls, data export and comparisons. For development, edit `source.html`, the JavaScript modules and `styles.css`, then run `node build.js` to refresh the portable `index.html`. The local Manrope and IBM Plex Mono font files and their licenses are under `fonts/` and are embedded in the portable page.
