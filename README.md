# Rheos: skin quality, mechanics and aging

Compare human skin measurements, inspect the matrix and simulate how skin deforms and recovers. Rheos is an offline research and teaching tool, not a validated skin-quality score, treatment recommendation or lifespan predictor. The population, synthetic network and fluid experiments are separate.

[Run the gripped dermis experiment](https://inquilinekea.github.io/rheos/#flexibility) &middot; [Read the results](https://inquilinekea.github.io/rheos/results/) &middot; [Download the 64 simulated probes](results/probes.csv)

![Rheos showing the collagen and elastic fiber signals in the same dermal volume, with one optical section on the right](sources/volume-preview.jpg)

*Volume and section adapted from [Ueda et al. (2019), Supplementary Movie 1](https://doi.org/10.1038/s41598-019-47213-5), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).*

## Quick start

Download [index.html](index.html) using GitHub's **Download raw file** button, then open the downloaded file in a browser. This single file includes the microscopy atlas, figures, solver, controls, styles and fonts. No installation, build, server, network access or account is needed to run it. The simulation resets on reload.

**Skin quality** opens first. There are six primary tabs:

| Tab | What to try |
| --- | --- |
| Skin quality (`#quality`) | Compare five age bands or open [Wrinkle calibration](index.html#calibration) to test matched human measurements against age alone. |
| Living skin (`#living`) | Drag the six-layer schematic, separate the layers, select one and change its illustrated thickness. |
| Matrix architecture (`#collagen`) | Inspect volumetric dermis (`#volume`), compare mass loss (`#fatigue`) against [fixed-mass damage and gripped loading](index.html#flexibility), explore spatial cells (`#matrix`) or test finite deformation (`#tensor`). |
| Mechanical resilience (`#resilience`) | Hold stress or strain, then unload. Scrub the history, inspect hysteresis and switch off softening. |
| Facial expressions (`#expressions`) | Select a participant and pose. Compare the measured strain field to modeled wrinkle relief, and play the release. |
| Rejuvenation lab (`#rejuvenation`) | Compare six restoration scenarios or test [collagen quantity vs quality](index.html#fibers) at fixed density, equal load or matched stiffness. |

**Set baseline** edits the shared model inputs. Scenario, loading protocol, pose and baseline persist while navigating, not on reload. The atlas only selects reference data. Changing an age or site never modifies the modeled tissue. **Export CSV** saves the current tab's data. The footer retains Methods and the separate sandbox, survival and fluid labs.

## Skin quality references

`sources/extract_skin.py` transcribes the three CC BY 4.0 supplementary Table 1 files by Alena Roessle and Martina Kerscher (2025):

* [Skin firmness](https://doi.org/10.1111/jocd.16773), PMC11712028. Corneometer CM 825 surface hydration and Cutometer MPA 580 R0-R9, 2 mm aperture, 450 mbar, five cycles of 2 s suction and 2 s relaxation. The four R ratios are fractions; displacements are mm. R7 = immediate retraction / peak distension, R2 = total retraction / peak distension.
* [Surface evenness](https://doi.org/10.1111/jocd.70383), PMC12374563. Visioscan SELS indices SEr, SEsc, SEsm and SEw. These are instrument indices, not AFM roughness, absolute wrinkle depths or counts.
* [Skin glow](https://doi.org/10.1111/jocd.70373), PMC12374564. Melanin, erythema and corrected gloss indices. A single optical reading is not a measure of spatial color uniformity, perceived radiance or health.

There are **450 aggregate entries**: 18 measures x five sites x five age bands. The browser uses `values[age][site] = [n, mean, SD, optional Q1, median, Q3]`. We normalize decimal separators and keep the reported precision numerically. Missing quartiles remain blank in exports. The skin-quality CSV contains all 90 entries for the selected site. Bars show one SD, not confidence intervals or estimated normal distributions. The studies cover women aged 20-69 with Fitzpatrick types I-IV in Hamburg. The first two report 60 per age band; the optical sample sizes vary by instrument and group. The studies may share participants. Do not add their sample sizes, infer correlations across tables or use these cross-sectional summaries as aging trajectories. They do not calibrate the simulator.

## Wrinkle calibration

`#calibration` separates measurements paired **within a person** from the hypothetical cheek-fold model. No accessible participant file located here measures collagen fiber architecture, elastic fiber integrity, hydration and wrinkles together. Instead, each analysis uses only the variables measured together in one study. Do not add study sizes or combine coefficients across cohorts, sites, instruments or outcomes. These are cross-sectional associations, not treatment effects. The calibration page has independent inputs and never changes the simulated tissue.

### Matrix and roughness

[Fan, Wang & Ling, Cosmetics 13:4](https://doi.org/10.3390/cosmetics13010004), CC BY 4.0, Figure 1a. The article describes the correlation analysis for 60 women aged 30-55, not just the 30 selected for extreme-group comparisons. We use the three simultaneous predictors SAAID (SHG versus autofluorescence contrast, not fiber geometry), Cutometer Q3 (biological elasticity, not an elastin assay) and Corneometer CM 825 hydration. The measurements cross sites: cheek hydration and elasticity, eye-corner FOITS roughness; the precise SAAID site is unclear. Rz and Ra are different surface metrics, neither is wrinkle count or expression-induced fold area.

* Recover approximate Spearman correlations from the [original figure](https://mdpi-res.com/d_attachment/cosmetics/cosmetics-13-00004/article_deploy/html/images/cosmetics-13-00004-g001.png) by matching median cell RGB to the printed color ramp. Four separately annotated correlations (.368, .277, .333 and .303) agree within .004. We cannot check individual ranks, outliers, pairwise missingness or age adjustment. The paper's hydration scatterplots also appear to have a lower maximum than the high-hydration group's reported mean; we do not infer raw hydration units from them.
* For predictor rank correlation matrix `R` and correlations `r` with each outcome, solve `b = inverse(R) r`, `R2 = b' r`. This equals OLS on standardized ranks if all correlations use the same people. The sliders use rank SDs. The fit explains about 14% of Rz and 17% of Ra rank variance **in sample**. Approximate slope intervals use `t(56) * sqrt(diag(inverse(R)) (1-R2)/56)`, assuming a common n=60 and ordinary regression errors. They are not rank-bootstrap intervals and ignore digitization uncertainty. The separate sensitivity check perturbs each of six off-diagonal correlations by +/-0.01 in all 64 corner combinations. It is not a confidence interval.
* [Yang et al., Tables 3-5](https://doi.org/10.1111/jocd.70354), CC BY 4.0: 65 women, all measurements at the outer eye. Recover partial rank correlation as `(r_xy - r_xa r_ya) / sqrt((1-r_xa^2)(1-r_ya^2))` where `a` denotes age. At 3 mm, Dermal Torque Meter Ur versus PRIMOS Rz changes from -0.336 to +0.062; at 0.5 mm, moisture versus Rz changes from -0.091 to +0.011. This checks confounding in a different cohort, not an adjustment to Fan's coefficients.

### Clinical grading

[Zhang et al.](https://doi.org/10.1007/s13555-026-01931-7), Table 2 and [supplement, Table 3](https://media.springernature.com/original/springer-static/esm/art%3A10.1007%2Fs13555-026-01931-7/MediaObjects/13555_2026_1931_MOESM1_ESM.pdf), CC BY-NC 4.0. In 547 Chinese women aged 18-65 the same visit included two-photon microscopy, ultrasound, corneometry, Cutometer R2 and clinical grading. We reproduce the published eye-corner fits, **not** an independent refit. Together the first two components account for 48.5% of structural variation, not 48.5% of wrinkle variation. Use the study's component-score units:

```text
Crow's feet grade (0-6) = 2.875 - 0.036 PC1 + 0.730 PC2   R2 = 0.144
Hydration (AU)          = 63.04 + 0.154 PC1 - 1.277 PC2   R2 = 0.011
Cutometer R2            = 0.631 - 0.002 PC1 - 0.025 PC2   R2 = 0.051
```

We follow the supplement's multiple linear regression description and numeric rows rather than the inconsistent "logistic" caption or narrative sign for wrinkle grading. PC1 reflects echogenicity; PC2 includes increased AF and lower SHG and SAAID. We use the first two loadings per variable to display only the corresponding part of standardized optical variation. These are not recovered subject measurements or a way to infer scores from microscopy alone. Hydration and wrinkle grade are separate outcomes, not predictors of each other. No age term or out-of-sample test is available.

Two independent structural checks: [FANCL, September 2021, Figure 3](https://www.fancl.jp/laboratory/pdf/20210929_shiwabuinoerasuchin.pdf) reports r=0.43 between elastic fiber quality and eye-corner replica score, with both scales oriented toward healthier skin (35 women, company research release). [Kondo et al.](https://doi.org/10.1111/ics.13021) describe fiber morphology and R7; do not assume an independent replication. [Yamazaki et al.](https://doi.org/10.1111/srt.12960) report a standardized coefficient of -0.860 for birefringence at 107.1 micrometers and replica wrinkle depth in a stepwise three-variable OCT model (21 women, in-sample R2=0.649). These small studies are context, not inputs to either equation.

### Prediction versus age

[Nanzadsuren et al., PLOS ONE, Mongolia](https://doi.org/10.1371/journal.pone.0249506), [S2 workbook](https://doi.org/10.1371/journal.pone.0249506.s002), CC BY 4.0. Start with 2,731 rows. Require nonmissing `Skin aging grades` to reproduce the authors' 2,720 completers, verify all 25 eye-wrinkle counts against Table 3, remove 35 exact duplicate rows, exclude two absent wrinkle categories and two U-zone readings outside the device's stated 1-45% range (0.1 and 229). This leaves 2,681 records aged 18-87; no stable participant ID is published to rule out further duplication. No skin-aging grade enters the fit.

* Outcome: `Wrinkle_cat` 4-5 (large/very large eye wrinkle on photographs, 1,376 records) vs 1-3. We do not convert the workbook's raw width field to millimeters. U-zone moisture is from temples/cheeks, not the eye. `Elasticity_cat` uses the workbook categories 1=high, 2=medium, 3=low; the measurement protocol is insufficiently documented to interpret it as Cutometer recoil or elastic fiber integrity.
* Fit binomial logistic models with `a = (age-45)/10`, `a^2`, optionally `h = (U-zone moisture-15)/10`, and/or two category indicators relative to high elasticity. Exploratory interactions add products of `a` with each additional term after inspecting age dependence. Sliders display full-data model means with approximate 95% HC0 sandwich intervals on the logit scale. These assume independent records, not cluster-robust population inference. Rare input combinations can extrapolate. A separate sensitivity model adds region, gender, sun exposure time and tobacco, dropping two records with missing tobacco status (n=2,679).
* Hold out each of five regions in turn. Pool predictions from the five excluded regions to compute mean squared probability error (Brier), ROC AUC and observed fractions in 0.1-wide prediction bands. Age alone: Brier 0.1996, AUC 0.754. Adding elasticity and moisture: 0.1984 and 0.759, with worse Brier error in two regions. The interaction variant is exploratory, not confirmation on an untouched test cohort. The large disagreement in the lowest probability bin is a warning against individual use.
* Independent checks: [Myers et al.](https://doi.org/10.3389/fragi.2023.1304705), studies [11](https://www.ebi.ac.uk/ena/browser/view/PRJEB71520) and [14](https://www.ebi.ac.uk/ena/browser/view/PRJEB71684). Only clinical metadata are used. Verify accessions against each project, then group on `host_subject_id` within study and require agreement on age, cheek corneometry and crow's feet grade. China: 200 people, full-face grade. France: 58 bilateral records collapse to 29 people, left-side grade and moisture. Age-partial Spearman r is -0.069 and -0.033 respectively; percentile intervals resample people 2,000 times, recomputing ranks. Both intervals include zero. These are not external validation of the Mongolian endpoint.

### Fitting a direct matched cohort

Use **Fit matched CSV** for a compatible de-identified study. The header must be exactly:

```csv
participant,site,visit,age,collagen,elastin,hydration,wrinkle
```

Use plain unquoted fields, one unique pseudonym per row, a single site and visit label, age in years, quantitative collagen organization, elastic fiber integrity, hydration and a continuous wrinkle endpoint. Use consistent units, positive direction for better organization/integrity and higher values for more severe wrinkling. Verify measurement identity and common acquisition conditions before import. No automatic joining, imputation or cross-study conversion. The browser rejects duplicate IDs, incomplete rows and singular fits. Seven is a numerical minimum, not an adequate sample-size recommendation.

We use standardized OLS with an intercept, reorthogonalized QR, approximate normal 95% HC3 intervals and leave-one-person-out RMSE in original outcome units via `e_i/(1-h_ii)`. Compare age only with age plus all three inputs. Standardization is an affine change of basis with an intercept; the deleted predictions in original units are unchanged. No transformations or tuning are selected by validation error. This model only adjusts for linear age; site, sun exposure and other confounding remain the study designer's responsibility. The app processes the file in memory, retains aggregate results only and exports no participant identifiers. Clear fit or reload to discard the estimates.

To regenerate the built-in aggregate data, run `python sources/extract_calibration.py` with NumPy, SciPy, pandas, openpyxl, statsmodels, Pillow, requests, Beautiful Soup and lxml, then `node build.js`. Downloads are cached under ignored `sources/` files. No raw survey or participant metadata are embedded. Run `node --test` to check the source counts, held-out metrics and independent numerical comparisons.

## Collagen quantity vs quality

Open `#fibers` under Rejuvenation lab. This is a **hypothesis test inside a model**, not an estimate of rejuvenation efficacy. Four arms cross two amounts with two architectural profiles at fixed tissue volume. Select a network to inspect it in Living skin, Mechanical resilience and Facial expressions. The original six scenarios use their own collagen support score, not the fiber model's density. Returning to either lab reselects its last arm. Both labs share baseline elastin, hydration, cell capacity, step count, cyclic protocol, participant and pose. **Reset experiment** resets the fiber comparison, not these shared settings.

* **Quantity only** increases density without altering the profile. **Architecture only** changes the profile without adding collagen. **Both** applies exactly the same two edits. The starting density is S22's reported 0.61 and the initial comparison uses the highest reported study density, 0.70. These imaging fractions are model proxies for quantity, not grams of collagen. The shaded band spans 0.33-0.70 in the [24 thigh specimens, Table S1](https://doi.org/10.1007/s10237-023-01813-3). The two simulated curves are not regressions or confidence intervals.
* **No change** copies the original profile. With zero added density all four outcomes must coincide. **Reconnect only** subtracts ten percentage points of initial fragmentation (floor zero). **Match stiffness** solves for the original network density at which its normalized stress matches the architecture-only arm at 15% extension along the chosen direction. At fixed strain stress is affine in density, so this is an exact inversion, not a search over the plotted grid. Matching is unavailable when it would require lowering the original density or exceeding 100%. Equal elastic stress here does not imply equal hysteresis or recovery.
* **Repair mix** changes several assumed properties at once; its magnitude is a chosen scenario, not an equal-cost comparison. Try **Align only**, then rotate the pull by 90 degrees to see why one orientation need not be beneficial for every load. **High crosslinks** increases the link index to one. Disable **Assume crosslinks slow recovery** to isolate elastic stiffening from the assumed effects on transient modulus, relaxation time and fatigue.
* The separate measured table groups whole specimens by the *reported* two-decimal density, not by donor or treatment. For example, S11, S12 and S17 share D=0.48 but have E2 of 30.11, 13.03 and 10.91 MPa. They also differ in other respects; neither this comparison nor the model isolates causation in real skin. The measured 3D orientation index is not the alignment slider.

### Tracing the simulated difference

**Play load** moves all four schematics through the same protocol. The scrubber follows the sampled probe rows, including both sides of instantaneous load changes; playback follows model time, compressed to at most 18 seconds. Current strain (creep) or normalized stress (relaxation) appears below each network. The large number is the selected endpoint and does not change as time is scrubbed. Each drawing stretches along the test axis; connected fibers straighten and brighten with the recruitment fraction computed from the projected instantaneous strain. This is a visualization of the assumed response, not tracked tissue or a separate numerical solution for each fiber.

**What drives the change?** compares the edited and original architectures at the same starting density. "Alone" changes only one input. "Contribution" averages its marginal change over every order of editing the changed inputs (exact Shapley allocation). For `n` changed inputs, each subset of `k` other edits has weight `k! (n-k-1)! / n!`. The implementation evaluates at most 64 profiles, not 720 separate sequences. Contributions add to the architecture-only contrast before rounding. The isolated effects need not add up because of interactions. These are deterministic sensitivities of these equations, not causal effects or statistical importance estimates. The quantity-only contrast stays separate. **Density sweep** retains the original two-profile comparison.

For example, in the initial five-cycle test the architecture changes increase recovery by 7.56 percentage points. Reducing the crosslink index from 70% to 40% contributes 2.36 points, and reducing mean crimp strain from 8.5% to 5.5% contributes 2.00 points. The size and even direction of an effect depend on the operating point and assumptions. Repeat with crosslink drag off. The architecture-only CSV row includes each contribution and isolated effect in the selected metric's units.

### Human specimen test

The [human specimen test](index.html#fiberdata) uses the 24 rows of Zhou et al., Supplementary Table S1. This is an exploratory prediction comparison, **not** validation of the dynamic simulation. It does not reuse the angular template, sliders or cheek data. Outcomes are the linear-region tensile modulus E2 and maximum measured stress in MPa. These and the chosen predictors are complete; the three missing E1 measurements are neither used nor imputed. Maximum stress depends on the test interval and is not necessarily failure stress.

For each specimen compare two ordinary least squares models with intercepts: collagen density alone versus density plus fiber thickness, 3D orientation index and main angle in degrees. Optionally include age in both. Separately show age alone and the training-set mean. No feature tuning or model selection is performed. `Calibration.tensile` uses the existing QR solver: `prediction_i = y_i - residual_i/(1 - leverage_i)` equals refitting without specimen `i`. Standardization with an intercept is a change of basis, not fitted regularization. Tests compare against explicit scikit-learn refits and perturb one held-out outcome to check independence.

| Outcome | Include age in both | Base MAE | With architecture MAE | Cases improved |
|---|---|---:|---:|---:|
| E2 | No | 7.24 | 6.82 | 12/24 |
| E2 | Yes | 5.48 | 5.44 | 13/24 |
| Maximum stress | No | 1.37 | 1.53 | 11/24 |
| Maximum stress | Yes | 1.18 | 1.42 | 9/24 |

MAE is mean absolute error and RMSE is root mean squared error, both in MPa. Positive gain means lower absolute error with architecture. For sensitivity, remove each specimen and rerun leave-one-out on the remaining 23 (22 training rows per fit). For E2 without age the gain spans -0.14 to +1.27 MPa. This range is not a confidence interval. Age alone has E2 MAE 5.30 MPa. The small, older, single-study sample and correlated predictors preclude claiming that architecture generally beats quantity. These are specimen-level splits, not independent cohort tests. The CSV exports observed inputs and outcomes, four held-out predictions, individual gains and omission checks. The reported-density table is now on this page.

### Fiber law and surface proxies

`fibers.js` uses the 36 normalized angular weights of the digitized S22 **10% stretch** distribution as a reference shape, not as unloaded cheek anatomy. There is no subject match between S22 and the [Rupani cheek meshes](https://doi.org/10.5281/zenodo.13939433). The drawn fibers are deterministic illustrations; mechanics integrate the weighted bins, not the canvas. Amount, quality and time are independently configurable. The other constants below are dimensionless assumptions except for the illustrative time and wavelength scales.

```text
D = density, A = alignment, F = initial fragmentation, L = crosslink index
c = mean slack strain, r = turnover rate per step, U = collagen-elastin coupling
E = elastic integrity, H = hydration, B = cell capacity, N = turnover steps
broken = F exp(-r B N)                M = D (1 - broken)
transfer = E U M                      ground = 0.15 + 0.2 (1-H) + 0.55 E + 0.48 transfer
theta' = atan2((1 - 0.95 A) sin(theta), cos(theta))
p = cos(theta' - pull angle)^2        x = strain p
t = min(1, x/(2c))                   [at c=0 use 1 for x>0 and 0 otherwise]
stress = ground strain + 4 M (0.55 + 1.3 L) sum_i w_i p_i t_i (x_i - c t_i)
```

Replacement removes and deposits the same amount. It is assumed to reconnect broken segments, not to create more mass. Integrating a tension-only spring with slack uniform on `[0,2c]` gives the factor `t(x-ct)`. Taut fraction is `sum w_i t_i` among connected orientations. The equilibrium pull is a small-strain projection, not the separate finite-strain tensor solver. In creep solve for equilibrium strain by bisection; in relaxation use imposed strain. Freeze the secant `K = stress/strain` at that point for the cyclic standard linear solid below. No nonlinear updating inside a cycle is implied.

```text
T = M L^2 if crosslink drag is on, otherwise 0
G = 0.35 + 0.65 (1-E) + 0.18 (1-H) + 0.85 T + 0.28 D broken
tau = 0.36 + 1.2 (1-H) + 0.85 (1-E) + 2 T
wear = 0.025 (1-0.45 B) (1-0.55 M) + 0.012 T
```

The sag proxy is equilibrium Y strain under normalized stress 0.04, not a prediction of gravitational displacement. The surface uses `Ks = sqrt(Kx Ky)` with both secants taken at 15% strain. This fixed biaxial summary replaces `K` for expression release; `(Ks - ground + 0.48 transfer)/0.75` replaces `C` in the fold threshold below. Rotating the probe does not rotate the cheek. For local amplitude/wavelength `a_i` at the held pose and assumed wavelength `lambda=8 mm`, the mean peak-to-trough depth is `2 lambda mean(a)` and RMS texture is `lambda sqrt(mean(a^2)/2)` assuming sinusoidal folds. Both means use full rest-area weights, including zeros. They are neither adjacent-surface profilometry nor measured resting wrinkles. Changing the assumed wavelength would scale both heights proportionally.

`Export CSV` on the comparison saves one row per arm with source identifiers, parameters, effective mechanics, last-cycle outcomes and surface proxies. Fractions use 0-1 rather than display percentages, angles are degrees, time is in seconds and stress is normalized. Run `node --test` for null contrasts, mass balance, crimp, directional response, coupling, matched stiffness, drag sensitivity and energy accounting.

## Tissue scenarios and recovery

`skin.js` uses four independent **assumed fractions**, initially collagen support C = 0.58, elastic integrity E = 0.47, surface hydration H = 0.55 and cell capacity B = 0.58. A dose d changes an input x to `x + d (1 - x)`. The lab applies a single dose to one input, to all four together or to none. All arms then get the same number of remodeling steps (default 12; no calendar units). Each step updates C by `0.055 B (0.4 + 0.6 C) (1 - C) - 0.018 C`. Thus an untreated control can change, and zero dose preserves the untreated result. The optional one-way matrix snapshot uses the displayed arm's normalized mechanical support and synthesis output as baseline C and B (capped at one). This is a hypothetical translation between two models, not an observed cell property. No transcript counts or microscopy are changed.

The living skin drawing uses projected textured slabs for stratum corneum, viable epidermis, junction, papillary and reticular dermis, and hypodermis. Textures are procedural; selected thickness, separation and camera changes are for inspection, not a calibrated layered finite-element solve. The `#volume` scan remains separate. The living-skin CSV records the four tissue parameters and six illustrative thickness multipliers.

The mechanical probe is a one-dimensional standard linear solid, not an extension of the 3D hyperelastic solver or a suction-device simulation. For strain `e`, normalized stress `s` and internal strain `q`:

```text
K = 0.15 + 0.55 C + 0.70 E + 0.20 (1-H)
G = 0.35 + 0.65 (1-E) + 0.18 (1-H)
tau = 0.36 + 1.2 (1-H) + 0.85 (1-E)    [illustrative seconds]
s = K e + G (e-q)                      dq/dt = (e-q)/tau
stored energy = (K e^2 + G (e-q)^2)/2
viscous loss rate = G tau (dq/dt)^2
```

During each hold, q approaches the imposed strain with time constant tau, or imposed stress divided by K with time constant `tau (K+G)/K`. A stress-free interval follows each hold with the latter time constant. We integrate the exponential and its squared derivative analytically. Instantaneous jumps have duplicate timestamps but continuous q. Recovered fraction is `1 - residual strain / peak strain`, referenced to the original unloaded geometry. First and last cycles are shown separately. With fatigue enabled both moduli decrease after each recovery, except after the last, by the fraction `min(0.045, 0.025 (1 - 0.55 C - 0.45 B) (peak strain / 0.2)^2)`. The energy lost to this softening is tracked separately. The stress and energy scales are arbitrary. A finite trace can end with stored energy; the path need not close. No permanent plasticity, month-scale repair, or biological time constants have been fitted. The linear law should not be extrapolated to large strains. Compare [Langton et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC6851988/) for experimental motivation, not parameter estimates.

## Cheek meshes and wrinkle hypothesis

The [Rupani, Cleland & Saal dataset](https://doi.org/10.5281/zenodo.13939433) and [study](https://doi.org/10.1098/rsif.2024.0794) supply the **processed human deformation fields**. Adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). All 16 combinations of pp01, pp03, pp04 and pp0B with smile, open, pout and puff are included. These are four people, not 16 people or thousands of independent observations.

* Source: `face/<pose>/<participant>/DIC3DPPresults.mat`. Use rest and pose from `Rupani_Data_Overview.xlsx` (trials 1 and 5 in numeric image order). Two arrays store images out of numeric order: for pp0B smile we interpret trial 5 as image 13 (MAT slot 3) and for pp0B pout as image 10 (slot 2). In both cases stored slot 5 instead names a baseline image. This ordering is our interpretation, not a confirmed author correction. The UI and CSV identify the frame and one-based slot.
* Use `Points3D_ARBM`, `Faces` and `Deform_ARBM` after rigid-motion removal. Drop triangles with nonfinite endpoints or principal strains; 72,380 of 74,052 remain. Retain extreme values, including possible tracking artifacts, in the data. Display colors saturate at +/-0.20. Triangle medians are unweighted. The extractor independently checks that the eigenvalues of the deformed metric relative to the reference metric equal `1 + 2 E` for the two recorded Green-Lagrange strains. Store coordinates relative to the rest centroid to 0.0001 mm and strains to six decimals. CSV triangle IDs are one-based source rows.
* The recorded field is fixed at the pose. Animate vertex positions between the two surfaces with a half-cosine ramp over one second, hold one second, then use the solid's residual fraction during free recovery, smoothing the elastic jump over 250 ms. This timing is **not** from a video. The local compression proxy is `max(0, 1 - sqrt(1 + 2 Emin))` times the current pose fraction. Above `0.012 + 0.045 H + 0.02 C`, the modeled amplitude/wavelength is `sqrt(excess compression) / pi`, motivated by shallow sinusoidal arc length. Fold area is the fraction of the original tracked area above threshold. The lab compares peak area for the selected participant, not a prediction of clinical wrinkle severity.
* To illustrate relief, deterministic overlapping cosine patches follow the recorded local minor strain directions, using an assumed 8 mm wavelength, Gaussian blending and exaggerated depth. The stored `wave` channel is synthetic. Nothing in the files measures folds, skin age, actual recoil, a lifetime of expressions or treatment response. [Hara et al.](https://doi.org/10.1111/ics.12349) motivates a hydration-dependent hypothesis; their eye-corner experiment is not a cheek calibration.

To regenerate `skin-data.js`, use Python with NumPy, SciPy, openpyxl and requests: `python sources/extract_skin.py`. It caches the DOCX and spreadsheet files, ZIP directory tail and 16 MAT entries locally under `sources/`, checks the spreadsheet hash and ZIP entry CRCs and requests only the required ranges of the 2.92 GB archive. Run `node build.js` afterward. Regeneration needs network access on the first run; opening the built page does not.

## Matrix architecture

The images come from published human skin studies. No random graph, age slider or lifespan equation generates the collagen observations.

1. Switch between **Fibrils**, **Detail** and **Bundles** to compare two different hip-skin donors, aged 28 and 82. Change the dermal layer to compare roughness distributions; the images do not change with that control.
2. Compare the local indentation measurements with the tensile measurements below. A bundle can resist indentation more strongly even if a whole specimen is easier to stretch. These studies used different donors, sites, preparations and loading methods.
3. Choose **Play stretch** to advance through 10-40% strain on specimen S22. Pause, drag the plot or scrub in 0.1 percentage point steps. The left frame snaps to the nearest published second-harmonic generation (SHG) image at 10%, 15%, 30% or 40%. The right view continuously deforms a crop of the first frame under the selected width assumption. It is a model, not interpolated experimental evidence.
4. Choose one of 24 samples by donor age and tensile modulus, or use its sample ID in the menu. Move the strain slider to compare modeled stress with the observed midpoint and maximum. The published table lacks the initial modulus for three samples; those have no synthetic curve.
5. **Export CSV** includes study DOIs, measurement source, units in column names, digitized values, width assumption, predictions and a stress curve for the selected specimen when available. Strains and signal fractions are on a 0-1 scale. Missing data are blank.

## Skin collagen in 3D

Select **Matrix architecture > 3D dermis** (`#volume`). Drag to orbit, scroll to zoom, or focus the canvas and use the arrow keys, `+`, `-` and `Home`. The channel menu switches between collagen, elastic fibers and both signals. **Scan depth** advances the cut plane. Drag the depth slider or step one section at a time and select the preview to enlarge it. **Orbit** turns the volume automatically. WebGL 2 is used for volume rendering; when unavailable, all 192 sections remain browsable in 2D.

**Play stretch** or set 0-30% added strain along image X or Y. Zero is the already extended scan. For added strain `e`, the pull dimension scales by `1 + e` and the other two by `1 / sqrt(1 + e)`. This hypothetical uniform deformation preserves volume. The dashed reference box and **View original** let you compare geometry at the same cut and camera angle. The small preview never stretches. No S22 stiffness, donor age or treatment effect is transferred to this specimen.

The alignment bars describe the selected section only. We estimate local texture tangents perpendicular to central differences of the cyan signal, excluding the outer border and a narrow strip around each mosaic seam. We bin directions into 1-degree intervals weighted by squared gradient magnitude. We compare the share within 30 degrees of the chosen axis before and after transforming the directions, retaining the original weights. This is a texture proxy, not a count of individual fibers, the published 3D orientation index or a direct measurement under new loads.

### Simultaneous comparison and linked cuts

The viewer opens at 15% added X stretch, section 30, **Uniform** on the left and **Image-based** on the right. **Compare with** switches the left pane to the original scan. **Strain grid** toggles the projected color map without changing the motion. Select **Uniform** to use the previous 0.1 percentage point controls. **Reset** returns to the unloaded scan and uniform controls. A handoff from the matrix experiment also uses uniform mode so arbitrary input strains are not silently rounded. At zero added strain the comparison button offers **Compare +15%** as a starting example. Both panes share the same image texture, magnification, rotation, threshold and material section. The section channel menu filters displayed colors without modifying the original preview or the material model.

In **Follow one patch through depth**, choose a square in XY to mark its position on the main cut plane and sample the XZ and YZ views through the patch center. The side views come from rows or columns of all 192 frames, from first to last down the display. Click either side view or use its arrow keys to select a location and depth. **Whole field** recenters the side cuts and pools the statistics. The two axes are in image coordinates, not anatomical directions. Orthogonal images and depth coordinates always refer to the original atlas, even during extra stretch.

### Paired directional texture

`sources/extract_texture.py` reads the checked-in atlas, verifies its SHA-256 and creates `texture-data.js`. The two display proxies are analyzed separately at voxel spacings `(2, 633/224, 633/224)` micrometers in ZYX order. Gaussian smoothing (2.5 micrometers) precedes spatial derivatives. Average the outer products of these gradients with a 6-micrometer Gaussian. Exclude the outer three XY pixels and pixels within three of the two mosaic joins in either direction from the gradient products and summaries. Filters use neighboring sections across band boundaries. At each point the least-eigenvalue eigenvector estimates an undirected tangent; the gap between the two smallest eigenvalues weights directional evidence. All voxels with nonzero weight contribute. This is separate from the lower-resolution, collagen-only template used by the tensor-loading model.

- The 6 x 6 patches use rounded pixel boundaries; 16 bands of 12 consecutive sections yield 576 spatial summaries, **not** 576 independent specimens. The 3D alignment measure integrates an acute-angle histogram (2-degree bins, normalized and rounded to 1/100000 then renormalized) within a 30-degree cone about X or Y. For model stretches `a` along the pull and `b` transverse to it, integrate up to `atan(tan(30 degrees) a/b)` in the original coordinates, interpolating within a bin. The 2D section bars and 3D band numbers need not agree.
- For unit texture directions `u` and `v`, weight each matched position by the geometric mean of the two eigenvalue gaps. The **same-position** statistic is the weighted mean of `(u dot v)^2`. It is invariant to reversing either direction. The **independent** reference is `trace(E[uu^T] E[vv^T])`, exactly the expectation of the same score when positions are drawn independently with replacement from the same patch and band, using the same normalized weights. No random seed is needed. This retains the local preference for a common axis. Whole-field results average both scores using each patch's total paired weight.
- **Map excess agreement** labels each patch with the signed difference between these scores, not a probability or a significance test. In sections 1-12 the pooled score is 0.759 vs 0.663 independently. The difference is not positive everywhere. Spatial smoothing, attenuation, compression, seams and shared features of the color composite can affect both directions. These image statistics cannot establish physical coupling, fiber integrity, distinct fiber counts, elastic function, differences between people or clinical benefit.
- CSV export in `#volume` writes the selected region's 16 bands, pixel bounds (zero-based, exclusive upper edges), section numbers (one-based), relative depth in micrometers, selected band, pull axis, strain, original and modeled fractions and scan-only squared-cosine scores. Camera, display channel and threshold never change the estimates.

To regenerate these summaries from the local atlas run `python sources/extract_texture.py` with NumPy, Pillow and SciPy, then `node build.js`. The normal build requires only Node. Run `node --test` to check the assembled data and transforms and `python -m unittest discover -s tests` to check the extractor against synthetic volumes and explicit all-pairs calculations.

The source is [Ueda et al., *Combined multiphoton imaging and biaxial tissue extension for quantitative analysis of geometric fiber organization in human reticular dermis*](https://doi.org/10.1038/s41598-019-47213-5), Scientific Reports (2019), [Supplementary Movie 1](https://static-content.springer.com/esm/art%3A10.1038%2Fs41598-019-47213-5/MediaObjects/41598_2019_47213_MOESM1_ESM.avi), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). This specimen is cleared and biaxially extended. **Depth is not time or age**. This is a different study from the S22 stretch test and the age-group comparison.

`sources/extract_volume.py` verifies the movie hash, decodes the 192 published JPEG frames in order, downsamples each from 1536 square to 224 square and packs them into a 16-by-12 JPEG atlas. `dermal-volume.js` approximates the cyan SHG signal using the mean of green and blue and the red two-photon autofluorescence signal using red. It ray-marches the 3D texture with adjustable threshold, opacity weighting and depth shading. The volume proportions use the 633-micrometer field width and assume consecutive frames follow the study's 2-micrometer acquisition interval. The movie does not specify an absolute starting depth. Contrast changes, compression and seams between adjacent scan fields are visible. This visualization is neither a raw calibrated image stack nor a segmented map of fiber connectivity or crosslinks.

### Image-based heterogeneous mechanics

**This experiment solves for local motion, not for age, rejuvenation or tissue damage.** The geometry and orientation inputs come from one already extended ex vivo specimen. The material law, coefficients and boundary conditions are hypotheses. There is no matched loaded image volume, force calibration or measured stress field for these added stretches.

1. `sources/solve_dermis.py` uses the same atlas and 3D tangent estimates as the paired texture analysis. For each signal in each region, assign every undirected tangent to the nearest of the 13 antipodal pairs of nonzero directions in `{-1,0,1}^3` by absolute cosine. Flip polarities to agree with the bin axis, then normalize the weighted vector mean. Empty families get zero weight. Normalize the eigenvalue-gap weights separately within each signal and region. Multiplying all weights in one region and signal by a constant has no effect. This deliberately uses **organization rather than brightness as a surrogate for collagen quantity**.
2. The nominal 633 x 633 x 382 micrometer reference box has 6 x 6 x 16 equal trilinear hexahedra. Subpixel material boundaries are idealized as regular grid planes; texture sampling rounds XY boundaries to atlas pixels. The 576 elements share 833 nodes. All six outer faces follow the imposed affine displacement. The 375 interior nodes have 1,125 free displacement components. For a pull along X or Y, the axial stretch is `1+e` with both transverse stretches `(1+e)^(-1/2)`. The box preserves volume, but each element need not. This constrained experiment is not a free-sided tensile test; prescribed surface motions can suppress local strain differences.
3. With deformation gradient `F`, `J = det(F)` and unit family axes `n`, the energy density in reference shear units is

```text
W = (F:F - 3)/2 - log(J) + 5 log(J)^2
    + 1.5 sum_n w_n max(0, |F n|^2 - 1)^2
```

This is the normalized ground and tension-only reinforcement law in `tensor.js`, here with **spatially varying directions**. The SHG weights sum to 1. The TPAF weights sum to 0, 0.25 (default) or 0.5 as a sensitivity analysis. Zero turns off that reinforcement, not the background matrix or the displayed signal. The two signals move together; this model does not resolve sliding, rupture, fluid transport, remodeling or hysteresis.

4. Integrate at eight Gauss points per element. Newton iterations use the consistent tangent, sparse shared-node assembly and an energy-decreasing line search. The stopping threshold is `||f_free|| / ||f_all|| < 1e-8`, including boundary reactions in the denominator, before rounding the saved solution. Reject nonpositive Gauss-point determinants. Check mean `J` against 1 and equilibrium energy against the same spatial material forced to deform affinely. These are numerical checks, not evidence that the material coefficients predict human tissue behavior. No mesh-convergence or clinical validation is implied.
5. The 180 nonzero solutions (1-30% in 1% steps, X and Y, three reinforcement weights) are **precomputed**, not solved anew in the browser. Zero is the identity. The app reconstructs the nodal field from displacement corrections in micrometers and interpolates within each element. The WebGL ray marcher inverts that displacement to sample the original atlas at material coordinates. The enlarged 2D view projects the same deformed material sheet onto XY, rather than reslicing at a fixed laboratory depth. The grid follows the sheet without motion exaggeration. It is drawn as an overlay even when viewed from behind. The separate 2D direction bars and texture depth profile retain the uniform geometric comparison only.

**Run results.** With 15% nominal stretch the default computed regional axial strain ranges are 12.72-16.94% along X and 12.44-17.67% along Y. The greatest nodal departures from affine motion are 3.12 and 5.62 micrometers respectively. The mean over all elements (and each complete depth band) is 15% by the prescribed boundaries. Allowing interior equilibration reduces stored energy by 1.39% and 1.76% relative to forced uniform deformation, respectively. This is a difference between two elastic states, not dissipated energy.

| TPAF weight | X peak (patch, sections) | Y peak (patch, sections) |
|---|---|---|
| 0 | 16.62% (C4, 97-108) | 17.59% (C4, 25-36) |
| 0.25 | 16.94% (E4, 25-36) | 17.67% (E2, 121-132) |
| 0.50 | 17.43% (E4, 25-36) | 17.91% (E2, 121-132) |

Repeating the same material everywhere instead returns uniform strain. The peak locations depend on the assumed relative reinforcement. They are **not** observed weak points, injury sites or wrinkle locations.

**Export 576 regions** saves every material region under the current load, with a flag for the selected patch or band. Strain is the signed reference-volume average `F_aa - 1`, where `a` is the pull axis, not principal strain or fiber stretch. The nine `Fij` entries are cell means in XYZ order (1=X). Stress is the mean first Piola component `P_aa`; energy is mean stored energy per reference volume, both relative, not MPa. Center offsets `delta_*_um` are departures from affine motion. Global diagnostics repeat on every row. The page-header CSV remains the 16-band texture export.

To reproduce all loads from the checked-in atlas, run `python -m sources.solve_dermis` from the project root with NumPy, SciPy and Pillow, then `node build.js`. For reduced BLAS overhead set `OPENBLAS_NUM_THREADS=1` and `MKL_NUM_THREADS=1` when running the Python command. Only the generated `mechanics-data.js` is needed for the normal offline build. `python -m unittest discover -s tests` checks the energy derivative, tangent, homogeneous solution, zero load, volume and force balance. `node --test` checks the bundled load cases and the inverse rendering map.

### Repeated loading and matched repair

Open **Matrix architecture > Fatigue & repair** (`#fatigue`). The comparison uses the same Ueda volume, mesh, normalized nonlinear law, reference geometry, imposed face displacements and TPAF weight 0.25 as the single-load model. It is separate from the schematic seven-property `#fibers` experiment. No specimen properties, crosslinks, aging rates or wrinkle measurements are transferred between them.

**Protocol.** Run 15% and 25% peak added stretch separately along image X and Y. Each of the four protocols starts from the same material, completes 20 load-release cycles, branches at zero added stretch, and runs another 10 cycles per arm. For each state we solve equilibrium at the peak of a diagnostic reload. The initial peak precedes any loss. The before- and after-repair readings both have 20 completed releases. Each subsequent point follows another release. The solver uses an analytical zero-load return (`F = I`, zero added stress) for the hyperelastic law. It does not integrate the intervening time history. The previous peak displacements initialize the numerical search, not a permanent set. There are 21 shared and 4 x 11 branched peak tests per protocol, 260 total. The standalone viewer reads these precomputed equilibria.

**Damage assumption.** In each element keep a separate amount `w_k` for each of 13 collagen orientation families. Initially the amounts sum to 1 per element. Their proportions are derived from the scanned SHG texture; this is **not** measured absolute collagen mass. At release apply

```text
extension_gk = |F_g n_k| - 1
dose_k = mean_g( max(0, (extension_gk - 0.05)/0.10)^2 )
w_k(next) = w_k(now) exp(-0.02 dose_k)
```

Here `g` indexes eight integration points at the peak; `n_k` is a reference direction. The amount lost is an assumed proxy for fatigue, not observed fiber breakage. All constants and cycle counts are illustrative. Re-solve the entire connected mesh on every reload. Both the normalized ground matrix and TPAF reinforcement stay fixed. There is no damage redistribution by hand, biological repair between cycles, hysteresis, time scale, viscosity or residual geometry. Peak energy differences are not a dissipation measurement.

**Intervention.** Let `m = sum(w_k)` and `p_k = w_k/m` locally, with `m0,p0` denoting the initial state. All four arms start from exactly the same spatially varying loss:

| Arm | New local amounts | Interpretation |
|---|---|---|
| No repair | `m p_k` | Continue from the damaged state |
| Quantity only | `m0 p_k` | Restore the initial amount in each region, keeping its surviving proportions |
| Architecture only | `m p0_k` | Restore the original proportions at the remaining mass in each region |
| Both | `m0 p0_k` | Return exactly to the reference model by construction |

The controlled differences apply at intervention. Subsequent local losses can diverge. Architecture here means directional composition, **not** fiber connectivity, crosslink correction or a claim that the initial distribution is optimal. Direction shift is total variation `0.5 sum_k |p_k - p0_k|`. Full restorations do not imply equal biological cost.

**Endpoints.** A hotspot is a material cell whose mean axial strain strictly exceeds the applied strain times `1 + relative margin`. The default 10% margin gives 16.5% at 15% stretch and 27.5% at 25% stretch. This display threshold does not drive damage. Counts cover all 576 regions, not just the displayed band. Compare corresponding cell IDs to distinguish retained, cleared and new hotspots against cycle 0 in shared history and the pre-intervention cycle 20 in branched history. A clearance at one time need not be permanent. P95 is the nearest-rank 95th percentile. Mean nominal stress relative to the initial peak is a load-bearing comparison at fixed displacement, not an ultimate strength measurement. Map colors and rings overlay the undeformed middle section of each band; **Inspect in 3D** loads that arm's actual nodal displacement field and freezes the load controls until released.

**One run, not a biological conclusion.** At 25% Y stretch, 20 releases reduce mean modeled mass to 80.08% and stress to 65.11% while hotspot count falls from 24 to 10. With the 10% cutoff margin, quantity immediately clears 2 and introduces 7 (15 total); architecture clears 1 and introduces 8 (17 total). Peak strains are 29.26% and 29.09% respectively. With a 12% margin the count ordering reverses (11 vs 7). After 10 more releases both single repairs have 14 hotspots at the original cutoff, but mean stress is 69.45% vs 63.75% of the starting value. This is a threshold- and direction-sensitive comparison under a particular uncalibrated fatigue law, not a treatment recommendation. Repeated regions of one image are not independent participants.

**Files and reproduction.** `python -m sources.solve_fatigue` uses the checked-in atlas and writes `fatigue-data.js` (about 9.4 MB: nodal corrections, local stress, energy, remaining amounts, direction shifts and diagnostics). Use the same dependencies and single-thread BLAS settings as the single-load solver, then `node build.js`. Check with `python -m unittest discover -s tests` and `node --test`. The header **Export CSV** contains all 65 peak summaries for one chosen protocol. **Export regions** contains 576 rows in the shared phase or 2,304 across the four arms at the selected post-repair checkpoint. Strains, mass, shift and relative stress are fractions; nominal stress and energy density use normalized shear units. These CSVs are generated locally on demand.

## Mechanical aging and reversible flexibility

Open **Matrix architecture > Reversible flexibility** (`#flexibility`). This is a separate experiment from the uniform-boundary, mass-losing fatigue model. Switch between **Displacement** for relaxation and **Force** for creep. **Play test** shows the reference or edited mesh. The comparison plots always use the same imposed protocol. Change the response menu to inspect the force-extension loop, stored and dissipated energy, recruitment, local peaks, elastic constituent shares or the prior conditioning history. The time slider and plot markers follow the probe, not the 20 conditioning cycles.

### Loading the microscopy mesh

The reference is the same cleared, already extended Ueda scan, not relaxed living skin. The two end faces translate as rigid grips, without transverse motion. All other faces have natural zero-traction conditions, including unconstrained lateral contraction between the grips. This leaves 1,785 free components on the same 833-node, 576-element mesh with eight Gauss points per element. The equilibrium reaction per reference area is the volume mean of the axial first Piola stress. The solver tests positive determinants and a relative force residual below `1e-8`. This is a displacement path with a scalar inverse for force control, not a pressure load on the image or a new 3D solve at every animation frame.

For each axis, all 8 combinations of the three damage effects and 2 elastic-fiber settings have independent gripped equilibria every 2.5 percentage points from 2.5% to 30% extension (384 nonzero states). Zero is known analytically. The browser linearly interpolates monotone reaction curves, recruitment and element-average peak strains. It uses the corresponding nodal corrections (0.01 micrometre quantization) to warp the first XY section and orthogonal outer cuts from the original atlas. The mesh view is textured outer surfaces, not a segmentation or an additional scan. The model does not extrapolate past its solved range. The upper part above 20% is outside the force calibration.

### Constituents and fixed-mass damage

Use the normalized ground matrix from `solve_dermis.py`. In each cell the SHG proxy supplies 13 reference directions and normalized weights `w_k`, not a measured density. For extension `x = |F n_k| - 1` and uniform slack `s` from `l` to `l+b`, a connected collagen spring stores `Kc/2 * mean_s(max(x-s,0)^2)`. Equivalently the mean energy per unit stiffness is `([x-l]_+^3 - [x-l-b]_+^3)/(6b)`. The recruited fraction is `clamp((x-l)/b,0,1)`, weighted over connected collagen. The 13 TPAF-proxy families instead store `Ke x^2/2` with no slack and a restoring force in either direction. These effective springs are not measurements of pure elastin or a prestress reconstruction. The elastic shares plot decomposes the instantaneous axial reaction before memory, not time-dependent attribution.

Both axes start independently. For 20 prior excursions to 20% grip strain, solve equilibrium, unload elastically and update each cell and collagen direction:

```text
D_k += 2 mean_gauss(max(x_k - 0.03, 0)^2)
fragmentation: transmitting fraction = exp(-0.75 D_k)
sliding:       added slack          = 0.075 (1 - exp(-1.75 D_k))
crosslinks:    h                    = 1.2 (1 - exp(-mean_k D_k))
               additional energy    = h ||dev(F^T F)||^2 / 4
```

The dose is a hypothesis, not fitted. All three effects feed back into the next conditioning solve. Fragmented weights cease transmitting part of their tension but stay in the mass ledger, sliding increases effective slack without changing direction, and extra constraints resist distortion. None of the 13 amounts in any cell is changed. There is no reconstruction of individual breaks, molecular links or literal fiber sliding. The displayed interventions remove chosen effects **at the same accumulated dose**; they do not rerun a different history. **Restore all** sets the edited state equal to the reference. The elastic-fiber control removes only its mechanical springs. The subsequent timed probes do not add damage.

### Independent human calibration

The force source is [Ammam et al. (2024)](https://doi.org/10.1098/rsos.231712), [supplementary collection](https://doi.org/10.6084/m9.figshare.c.7249293), CC BY 4.0. Use the numeric attachment [rsos231712_si_002.txt](https://doi.org/10.6084/m9.figshare.25886331) (Figshare file 46495416), **not** the item titled "Extension Data", which contains a movie. SHA-256 `04b285811d0238a6a22882090559f8a4988fdb601dc114567d80982774f47192`. There are 24 usable forearm records, 8,501 samples per record (250 Hz), two directions per volunteer. The provided table spans one 4 s ramp to 4 mm across a 20 mm gap followed by 30 s at fixed displacement. It does not include an unloading trace. Subtract each initial force and retain every tenth sample. Average 45 and 135 degrees within each person and hold out index 3 in each of the four sex/group cells, keeping both directions together (8 training, 4 held out). No resampling of frames as independent people.

The average of the two reference-axis reaction curves is a shape template, **not** a mapping of scan axes to Langer lines. Fit to the mean training force, weighting each ramp sample by `30/4` relative to a hold sample in the squared-error objective. Search `Kc = 24,90,240`, `Ke = 1,5`, `l = 0.01,0.06` with `b = 0.10`. At each of the 12 combinations fit a positive force multiplier, two nonnegative shares with total at most 0.97 and time constants in `[0.04,2]` and `[2,90]` s. The selected `(240,5,0.06,0.10)` reaches grid boundaries; it is **not** unique identification of either constituent. The gain is 2.364 equivalent N per normalized reaction. This is a transfer of aggregate response shape and scale between unrelated datasets, not participant matching, a prediction in MPa, or a force measured on the 633 micrometre scan.

The mean absolute force error, averaged over the 851 time samples within person and then over the four held-out people, is 0.4715 N versus 0.4718 N for reusing the training curve. At 4 s the model predicts 4.22 N vs 3.27 N for the held-out mean; at 34 s it predicts 1.74 N vs 1.31 N. The small split gives no convincing individual prediction advantage. The viewer exports a display subset of the time points; errors use all 851. Calibration does not test the damage, recovery, force-controlled or modal predictions.

### Reduced time response and work

Let `q(e)` be the scaled elastic grip reaction at engineering strain `e`. A positive two-branch quasi-linear memory acts on this scalar reaction:

```text
tau_i dz_i/dt = q(e) - z_i,  z_i(0) = 0
force = q(e) - sum_i g_i z_i
(g_1,g_2) = (0.58304,0.18328), (tau_1,tau_2) = (0.7501,9.9140) s
```

The fitted time constants describe the combined forearm response. At each step (at most 0.04 s), integrate the branch exactly for a linear change of `q`. With force prescribed, solve the resulting linear equation for `q` and invert the piecewise-linear gripped path. The local shape is the static solution at that strain. This reduction omits local time-dependent stress redistribution, inertia, fluid transport and changes in the relaxation spectrum with damage. A one-second linear **force** release follows either hold; free recovery continues at zero force. Later cycles start from the current state including branch memory. A finite residual is delayed recoil, not permanent set. Recovery is `1 - residual strain / hold-end strain`. Turning off memory leaves the same instantaneous elastic path.

For `V(e) = integral_0^e q(x) dx` and `r_i = inverse_q(z_i)`, stored energy is `20 * [V(e) - sum_i g_i (V(r_i) + z_i (e-r_i))]` in equivalent mJ (N mm). Work integrates the elastic part exactly across the knots and the memory correction by trapezoidal quadrature, with exactly zero external work during free recovery. Dissipation is work minus storage; net loop area alone includes any change in stored energy. The probe does not estimate metabolic expenditure or damage energy.

### Tangent modes and checks

At a common 10% strain, hold both grips fixed. Solve `K v = lambda M v` for the 12 lowest eigenpairs of the consistent elastic tangent using a lumped geometric volume matrix `M`. Report `lambda` times reference grip length squared in the normalized matrix units. These are elastic stiffness modes, not measured vibration frequencies or relaxation times. Compliance weights `w_i = 1/lambda_i` give an effective count `(sum w_i)^2 / sum(w_i^2)` within the 12-mode subset. Sum compliance measures magnitude, not evenness. Modes are sorted by stiffness separately; signs and rotations in nearly degenerate subspaces are arbitrary. Display vectors are rescaled to at most 70 micrometres and quantized to signed bytes. The animation is for inspection only.

In the default Y probe, fixed mass with all three damage effects changes effective count from 8.16 to 8.11, but sum compliance from 0.350 to 0.405. In X the effective count instead rises from 7.95 to 8.05. An inevitable reduction of accessible modes is **not** established. At 0.6 equivalent N along Y, the 30 s hold reaches 11.03% vs 15.99% strain. For these two endpoint backbone reactions, separate nonlinear solves give 11.16% and 16.12% (about 0.13 percentage points interpolation error each). This is a spot check, not an error bound. Reducing the time step from 0.04 to 0.01 s changes final stored-work loss by less than 0.001 equivalent mJ in both default Y protocols. Mesh convergence and experimental validation of the deformation field remain open.

**Rebuild.** `node build.js` uses the included `flex-data.js` and requires no network. To regenerate the approximately 4 MB data module, use `python -m sources.solve_flexibility` with the same Python dependencies and single-threaded BLAS settings as the original dermis solver. The script retrieves only the verified numeric supplement if absent, writes local intermediate files `sources/flex-families.npz` and `sources/flex-fit.json`, and uses up to five workers. The first cache stores texture-derived directions keyed by the atlas hash. Run `node build.js` afterwards. Run `node --test` and `python -m unittest discover -s tests` for offline checks, including grip reactions, frame indifference, tangent differences, mass, passivity, held-out error and control laws. The top CSV button exports both trajectories; the other two exports give mode and calibration summaries.

### Published results

[The results article](https://inquilinekea.github.io/rheos/results/) compares one timed probe per state. [probes.csv](results/probes.csv) has 32 mechanical states by two control laws. [trajectories.csv](results/trajectories.csv) contains the full 0.04 s histories of the reference and all-three-damage states with recoil on, for both image axes and both protocols. [forearm-fit.csv](results/forearm-fit.csv) contains the displayed calibration means and the reference model, not individual participant records. Equivalents in N and mJ refer to the 20 mm test. Strains, mass, recruitment and recovery are fractions. The 10% mode statistics repeat across the two protocols for each material state.

Recreate the three tables from the offline model with `node results/export.js`, then the figure with `python results/plot.py` (Matplotlib). Neither needs a server or a new fit. These are deterministic model comparisons, not replicates or biological effect sizes.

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

## Matrix rescue

Select **Matrix rescue** (`#matrix`), then **Run experiment**. Switch between **Matrix repair** and **No treatment** to see the same candidate cells at the same time. The two images are intentionally **not** overlaid. Choose a gene for observed counts, or model output for the relative response (marker radius follows simulated spreading, not measured morphology). The original optical section never changes with damage. Select **Model stress** for the separate tile calculation. The field can be inspected by click or arrow keys.

### What was transferred

1. **Nanometers.** [Huang et al. 2023](https://doi.org/10.3389/fragi.2023.1178566), Figs. 2 and 3, `huang-g002.jpg` and `huang-g003.jpg`, reproduced from PMC10266548. Figure 3A's illustrative 100 patches are 12% gaps, 9% unclear, 37% unregistered and 42% registered. This is not an age comparison or a porosity estimate. [Wolters et al., S-BIAD3412](https://doi.org/10.6019/S-BIAD3412), skin control from [Sokol et al.](https://www.cellimagelibrary.org/images/49701): `Sokol-01-r4-c7-detail.png` is a grayscale crop of [raw tile r4-c7](https://ftp.ebi.ac.uk/biostudies/fire/S-BIAD/412/S-BIAD3412/Files/Wolters_2026/Skin/Tile_r4-c7_15129%20B2.tif), x=[8200,9600), y=[9750,10518), ~2.5 nm/pixel. SEM and He's digitized roughness values are independent visual references; no 3D connectivity follows from either.
2. **Micromechanics.** [Li, Katsamenis and Limbert 2026](https://doi.org/10.1007/s10237-026-02090-6), Figs. 5 and 24 (`li-fig5.jpg`, `li-fig24.png`), respectively one serial SEM section and simulated von Mises stress. `matrix.js` tabulates approximate *nominal* stress manually read from Figs. 21b/22b (1A uniform / 1C heterogeneous, X/Y), not from the stress color image. Values are rounded; some traces overlap. Linear interpolation uses Green-Lagrange strain `E = e + e^2/2` for engineering strain `e` in 0-30%. The original SEM stack, AFM height maps, FE mesh and full force histories are not included.
3. **Volume.** From Ueda's RGB atlas above, `extract_matrix.py` averages G/B as a cyan texture proxy. It uses approximate spacings (2, 633/224, 633/224) micrometers in Z,Y,X, Gaussian smoothing at 2.5 micrometers and gradient outer products smoothed at 6 micrometers, excluding mosaic joins. The smallest-eigenvalue eigenvector estimates a texture tangent. In each of eight 24-section slabs, sample every fourth section and aggregate the fourth power of the axial component over 12 x 12 tiles, weighted by the gap between the two smallest eigenvalues. This is **not** a fiber segmentation. Each 1C tile receives `Li stress * (0.2 + tile moment)/(0.2 + mean moment)`; 1A uses the same stress in every tile. The 0.2 isotropic floor is an assumption. This preserves area-mean nominal stress before damage. No true anatomical axis correspondence is assumed.
4. **Cells.** [Restrepo et al. 2026](https://doi.org/10.1038/s41588-026-02552-8), Supplementary Tables 1, 2 and 4, [S-BIAD2376](https://doi.org/10.6019/S-BIAD2376), D004_SKIN_NS_S03_R01, normal eyebrow skin, age 45, panel NSv1. Joined 132,207 Baysor object IDs without rounding. Retained objects with >=20 transcripts in **three adjacent windows of one section**, lower coordinate bounds (633,4431), (1266,4431), (1899,4431) micrometers, side 633 micrometers. No age comparison, formal cell typing, imputation or atlas-wide inference. The heuristic gate is `(PDGFRA and (SFRP2 or CCDC80 or C1R)) or (SFRP2 and CCDC80)` with detection defined as count >0. It deliberately does not require COL1A1. This gives 660, 356 and 332 candidate cells respectively. Observed counts are not concentrations. The 633 micrometer field match specifies a model length scale only, not registration.
5. **Tissue.** [Quan et al. 2026](https://doi.org/10.1016/j.jid.2026.07.028), Fig. 1b: 90% vs 66% bundle volume occupancy in younger vs older skin sets the default perturbation. We use these published summary numbers only. The observed groups are **not** the same people over time. [Varani et al. 2006](https://doi.org/10.2353/ajpath.2006.051302) provides a young contact reference (78%) and independent older-group comparisons (58% contact, 0.5 relative spreading, 0.32 relative tissue procollagen). The proxies are not interchangeable with tissue concentrations. Zhou's fit is a separate one-way projection: `intact fitted stress * candidate-mean k`, missing if `e1` is unavailable. No age variable drives this experiment.

The reused Huang, Sokol/Wolters, Li, Ueda and Restrepo image/data assets are [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); transformations are described above. Full source URLs and SHA-256 hashes of the two MERFISH CSV inputs are stored in the extraction script and `matrix-data.js`. To regenerate the small extract, run `python sources/extract_matrix.py` with NumPy, pandas, Pillow and SciPy. This downloads about 160 MB of public tables if missing and reads the checked-in atlas. Only the extract is shipped. `node build.js` needs no network or Python.

### Hypothesis, not an intervention estimate

The references above do not establish the following equations, rate constants, or reversal mechanism. In `matrix.js` let `m` be bundle occupancy relative to 0.90, `g` the gapped patch fraction and `k = m*(1-g)/0.88`. At step 1 set `m` and `g` to the damage settings. At step 31 move each toward its intact value by the chosen fraction, **once**, without changing any response state or observed RNA. The matched control skips this pulse. Steps are dimensionless. Per occupied neighborhood, with intact tile stress `u` in units of 1 MPa:

```text
local stress = k*u MPa
relative support h = k*(1+u)/(1+k*u)      contact = 0.78*h; spread = h^2
loss = feedback*(1-spread)                 target = 1-loss
cell output = (YAP proxy + Smad proxy)/2
YAP proxy += 0.32*(target-YAP proxy)       Smad proxy += rate*(target-Smad proxy)
m += 0.02*(tile output*(2-m) - (1+loss)*m)   clipped to [0,1]
```

Both response states start at one. Updates use pre-update values. The two-anchor spreading rule and the separate lags are hypotheses, not measurements of intracellular signaling. With RNA weights enabled, the slow rate is `0.08 + 0.16*t/(t+0.01)` for TGFBR2 fraction `t`; synthesis is weighted by each candidate's COL1A1 fraction, normalized within tile for turnover and across the field for total output. A tile with no detected COL1A1 uses equal weights for turnover. Empty tiles receive only the external perturbations. Disabling RNA weights uses equal weights and rate 0.16. Disabling feedback keeps both response signals at one but does not freeze the scaffold. The degradation term is not inferred enzyme activity.

Nine cyclic translations of the mechanical field (0, 4 or 8 tiles along each axis) give the range of paired **output differences**, not a confidence interval, uncertainty on biological effects or nine independent donors. The displayed map uses the unshifted convention. Top-bar CSV includes both arms and placement bounds at every step. The Cells panel exports candidate counts, local micrometer coordinates relative to the stated origin, and distinct model fields at the current step. Ratios and strains are fractions in CSV. Neither export claims measured treatment effects.

## 3D loads

**3D loads** (`#tensor`) takes the current **Matrix rescue** snapshot (default step 80) and compares intact, untreated and matrix-repaired states. The loading bench is a secondary virtual probe: changing it does not change the experiment that produced the snapshot. Changing rescue settings or its step before returning updates the three test materials. Before the pulse, the two perturbed states coincide. At step zero all three coincide.

Drag any canvas, or focus one and use the arrow keys, to orbit all three at the same scale. **Home** resets the camera. Choose **Pull X/Y/Z**, **Biaxial**, **Compress**, one of three simple shears, or combine the six components manually. **Cycle load** repeats the same reversible path, not a fatigue or relaxation test. **Unload** shows the original geometry. **Fiber tension** overlays the selected slab's model directions in occupied tiles; their projected lengths follow `F*n`, not pixel brightness. Gray means slack. Yellow to orange maps the individual normalized tensile stress contribution `6*k_j*max(lambda^2-1,0)*lambda^2/J` from zero to four (clipped for display). Glyphs are drawn on top, not depth-occluded or traced fibrils.

- **3D template:** Ueda's 192-section atlas is inverse-mapped through the camera and deformation into a WebGL ray marcher. Only the selected 24-section slab drives orientation statistics. Per tile, the largest eigenvector of the confidence-weighted mean tangent dyad `n*n^T` represents one undirected family. This additional compression loses crossing directions. The material weights are `w_j = k_j * candidates_j / total_candidates` from the unshifted pairing; `k` is the candidate-mean support in the matrix model. A different pairing would change these weights.
- **Planar templates:** Ueda's optical section, He's younger and older fibril and bundle crops, Huang Fig. 3A, the Sokol SEM detail, Li Fig. 5 and the four Zhou S22 SHG images. Crops remove annotations where possible. Image gradients perpendicular to local texture give 90 in-plane orientation bins weighted by squared gradient magnitude. The weights sum to `k`. Applying the 3D map to a flat plane at Z=0 leaves its shape unchanged for some out-of-plane loads. There is no invented depth. The scalar 3D background response is assumed, not observed. Without WebGL the stack option explicitly falls back to a single section and its planar texture law.
- **Meaning of the images:** the same template supplies geometry in all three panels. Only their model support differs; damage and repair do not synthesize new microscopy. Added strains are relative to the chosen template, even one already imaged under load. The separate **Aging data** tab retains the measured strain points.

`tensor.js` uses a finite-deformation, compressible neo-Hookean background and tension-only fiber energy. With `J = det F > 0`, `I4_j = |F*n_j|^2`, `P = dW/dF`, and `E` the Green-Lagrange strain tensor:

```text
W = k * ((trace(F^T F)-3)/2 - log J + 5*(log J)^2)
    + 1.5 * sum_j w_j * max(I4_j - 1, 0)^2
E = (F^T F - I)/2
sigma = P F^T / J
von Mises = sqrt(1.5 * dev(sigma):dev(sigma))
```

The diagonal of `F(t)` is `(1+e_i)^t`; the upper triangle is `t*(gamma_xy, gamma_xz, gamma_yz)` and the lower triangle is zero. Thus `F_xy` moves X with original Y. The pull and biaxial presets have `J=1` over the full path; manually set normal components can change volume. Reported extensions are `sqrt(1+2*principal_E)-1`. Stretched direction weight is the fraction of model fiber weight with `I4 > 1`, not a count.

**Equal strain** uses the same `F` for all panels. **Equal load** matches the intact path reaction `dW/dt = P:dF/dt` along the chosen path by bisection. This is a generalized loading coordinate, not a free-boundary uniaxial force or equal Cauchy stress. Search stops at `t=2`, diagonal stretches 0.6-1.6, or absolute shear 0.8. Unreachable targets show **Load limit** and the actual reaction. Stress, path reaction and energy density are in arbitrary reference shear-modulus units. Coefficients are illustrative; this is not a specimen-calibrated FE solve or a prediction of rupture. The CSV exports all three current states, controls, actual path values, cap flags, full tensors, principal strains and normalized readouts.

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
node --test
node -e "const f=require('./fluid.js').Fluid3D; console.table(f.trial(42, f.presets.noisy), ['arm','activity','switchGain','recovery','control'])"
node -e "const f=require('./fluid.js'); console.table(f.trial(42, f.presets.noisy), ['arm','activity','switchGain','recovery','control'])"
```

The tests compare the reconstructed life tables to published remaining life at 40 and 65 and survival to 90, and check the null hypotheses, pulse decay and matched shocks. Fluid tests cover transverse bases, 3D energy and helicity conservation, shear-wave interaction, depth-dependent periodic impulses, 2D transport invariants, passive energy decay, deterministic time-step convergence, covariance, a scalar Gramian, intervention work and matched forcing. They do not validate an intervention effect or establish resolution independence.

`app.js` handles controls, data export and comparisons. For development, edit `source.html`, the JavaScript modules and `styles.css`, then run `node build.js` to refresh the portable `index.html`. The local Manrope and IBM Plex Mono font files and their licenses are under `fonts/` and are embedded in the portable page.
