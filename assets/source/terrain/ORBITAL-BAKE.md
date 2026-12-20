# Orbital surface recipe

The four `*.jpg` paintings in this directory are the geography and palette inputs. They derive from the project's original OpenAI ImageGen `assets/source/planets/region-albedos.png`; its November 2026 attribution and unknown generator revision/seed are recorded in `assets/source/planets/README.md`. The resulting assets are inspired game art, not screen captures. No external source was added. The procedural detail and bake code were authored for this project on 2026-12-01. The owner approved the in-game results on 2026-12-01.

Run `node tools/validation/bake-orbital-native.mjs` on Windows with Microsoft Edge installed. An optional biome argument limits the bake. Edge's canvas decodes each source, resamples it to 1024×512, softly deblocks it, reconciles the longitude seam, converges the poles, and restores mid-frequency edges. `orbital-native.mjs` adds deterministic, domain-warped 3D value noise evaluated on a sphere at every pixel. This is an art-directed surface, not measured topography. The 2K color is filtered from the new 4K bake. Relief combines the same procedural height with a restrained color gradient before compression; the ocean mask is generated from the corresponding colors. No source or generated output is supplied by a network service at bake time.

Color is sRGB lossy WebP, quality .94, 4096×2048 and 2048×1024. Relief and ocean reflectance are lossless PNG at 2048×1024: data channels are linear, with no gamma conversion in the material. Red and green encode the signed negative U/V height gradients, blue positive Z; this matches the existing orbital normal bake's channel convention. The renderer must verify Babylon's tangent basis and green convention under directional light. Reflectance uses grayscale values with blue ocean discrimination and suppresses clouds, matching the old gloss formula. Neither normal nor reflectance is a measured physical map.

RGBA8 decoded budgets: 32 MiB per 4K color, 8 MiB per 2K map, before mipmaps (approximately 4/3 of each base allocation with a full chain). The 4K color plus 2K relief consume roughly 53.3 MiB with full mip chains; ocean reflectance adds about 10.7 MiB. File sizes do not describe GPU memory. WebP decoding and available texture sizes still need runtime/device review; KTX2 is unavailable on this host and remains future work.

| Biome | 4K WebP bytes | 2K WebP bytes | 2K relief PNG bytes |
| --- | ---: | ---: | ---: |
| Desert | 967,820 | 437,586 | 4,109,933 |
| Basalt | 1,104,710 | 458,724 | 4,635,029 |
| Ocean | 1,590,410 | 685,382 | 3,200,104 |
| Ice | 1,054,222 | 494,022 | 4,058,562 |

The ocean reflectance PNG is 973,312 bytes.

Run `node tools/validation/check-orbital-native.mjs` to decode the shipped images, print dimensions and seam/pole statistics, and create old/new comparison crops in `.tmp/orbital-bake/`. Edge output and compression may vary by browser version. The numerical continuity check complements visual inspection; it does not replace orbit/grazing, seam/pole, and lighting review in the actual renderer.
