# The paint-mixing model

*Carried over from The Artist's Archive with the model itself (`web/core/pigments.js`), unchanged apart from this note and the file's path. In this app the model is used by the Colour tool on the study page.*

The assistant now selects actual pigment identities and gives practical mixing advice. It does **not** calculate measured physical oil-paint colors. No spectral reflectance, absorption/scattering coefficients, brand calibration or dry-film measurements were supplied.

## Trait source

The live manufacturer page was retrieved and read on 2026-11-13:

- Gamblin Artist Grade Oil Colors: https://gamblincolors.com/oil-painting/color/artist-grade-oil-colors/

The page identifies Titanium White as PW6 with high opacity/tinting strength; Hansa Yellow Medium as PY74, semi-transparent; Yellow Ochre as PY43, semi-transparent; Naphthol Red as PR112, semi-transparent with Lightfastness II; Quinacridone Red as PV19, transparent; Ultramarine Blue as PB29, transparent with moderate tinting strength; Phthalo Blue as PB15:2, transparent with high tinting strength; Burnt Umber as manganese-containing PBr7, semi-transparent and a vigorous drier; Ivory Black as PBk9, semi-transparent and relatively weak tinting strength. The page compares Mars Black as faster drying than Ivory Black. These are characteristics of the referenced formulations, not guarantees for every tube with the same pigment code. Manufacturers may change formulations.

Pigment IDs are a useful starting point. Particle size, crystal form, additives, oil binder, pigment loading, thickness, support and lighting change real results. PV19, for example, can refer to different hues. A model palette does not imply endorsement or an affiliation with Gamblin.

## Deliberately approximate model

`web/core/pigments.js` stores **editorial illustrative RGB swatches**, not manufacturer color samples. Numerical `tintStrength` factors are heuristic weights expressing relative mixing caution; they are not physical measurements. Mixtures average RGB-derived optical density in linear light, weighted by those factors, then convert to sRGB. This gives a subtractive-looking preview but is not Kubelka–Munk, spectral simulation or proof of what real oil paint will look like. Optional coverage over a ground is a simple screen preview, not an actual glaze model.

Target matching searches a fixed palette for one/two-pigment mixtures and bounded three-pigment mixtures containing white or black. It scores illustrative previews using CIE76 Lab distance and refines a candidate locally. Ratios are approximate parts of tube paint. The displayed error is the model's screen-color error, **not** an instrument measurement. A target far from the palette range is explicitly described as outside its useful range.

Practical recommendations warn about the tinting power of phthalo, titanium white's covering/chroma effect, black's muting effect and umber's possible influence on drying. They suggest adding strong color gradually, keeping an unmixed reserve and checking a dry swatch under consistent light. No exact drying times, medium amounts, conservation guarantees or chemical recipes are supplied.

For reliable production-grade physical matches, the next step is calibrated brand-specific wet/dry spectral measurements, film thickness and ground controls, and validation against actual mixtures. The present assistant is useful for deciding a direction to test on a palette.
