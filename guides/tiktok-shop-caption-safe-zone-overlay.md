# Build a TikTok Shop caption safe zone overlay from actual screen captures

> Map product cards and action buttons back to a 1080 × 1920 master, draw a disposable FFmpeg proof and test the longest caption before export.

[Test Your Own Video Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=tiktok-shop-caption-safe-zone-overlay#video-preflight)

## A readable subtitle disappears when the product card opens

A vertical product demonstration has two caption lines just above the lower edge. In the editor both are readable. On a phone the price label overlaps the second line, and expanding the product panel hides the measurement printed on the package. Moving everything up by a fixed percentage may solve one layout and cover the demonstration in another.

Build a proof from representative screenshots of the actual viewing experience. Include the collapsed card, an expanded description, the action rail and any native captions you expect viewers to use. Record the device, display scaling, language and date. Interface experiments and longer translations can move controls substantially. Treat the numbers in this example as a design exercise and replace them with observations from your own screens.

Use a reference frame with four visible corner marks and a center cross. Place it in a private preview or another permitted test surface. If an interface only appears in a different shopping state, flag that state as unverified. Avoid assuming the generic editing preview includes every commerce control.

## Convert screen coordinates to source pixels

Suppose the visible video starts at screen coordinate one hundred twenty on the vertical axis and spans 1600 pixels in height. The source is 1920 pixels tall. A product card beginning at screen coordinate 1320 maps to `(1320 - 120) × 1920 / 1600`, or source row 1440. Use the same calculation independently for the horizontal axis when the full frame is visible.

If the player crops the video to fill a different shape, the visible rectangle alone no longer gives the scale of the complete source. Use two known marks on each axis to solve the scale and translation. Project a third mark as a check. If the predicted position is wrong, revisit the crop and screen measurement before drawing an overlay.

The command below makes a diagnostic copy from a square pixel vertical master. It shades the bottom, right and top hazards and outlines a candidate caption rectangle. The green outline spans columns 96 through 863 and rows 1040 through 1359. Those boundaries leave room above the example product card and beside the action rail.

```bash
set -eu
mkdir -p proof
ffprobe -v error -select_streams v:0 \
  -show_entries stream=width,height,sample_aspect_ratio \
  -of default=nw=1 master.mp4
ffmpeg -hide_banner -n -i master.mp4 -map 0:v:0 -map '0:a:0?' \
  -vf "scale=1080:1920,setsar=1,\
drawbox=x=0:y=1440:w=1080:h=480:color=red@0.32:t=fill,\
drawbox=x=888:y=0:w=192:h=1920:color=red@0.24:t=fill,\
drawbox=x=0:y=0:w=1080:h=180:color=orange@0.3:t=fill,\
drawbox=x=96:y=1040:w=768:h=320:color=lime:t=5" \
  -c:v libx264 -crf 18 -pix_fmt yuv420p -c:a aac proof/shop-zones.mp4
```

## Test actual glyphs against the rectangle

Render the longest localized price, the widest product name and the tallest two line caption using the delivery font. Include the stroke, shadow and any animated scale overshoot. A text anchor inside the rectangle does not guarantee that every glyph fits. Scrub the first and last frames of each entrance effect as well as the fully visible hold.

Measure the remaining gap between the lowest visible pixel of the subtitle and the nearest overlay. In this example an eighty pixel gap separates the bottom of the green region from the card. A larger translated label may consume it. If simultaneous hazards leave too little space, shorten the sentence, move the demonstration or split the claim across two shots.

A product name can fit perfectly and still hide an essential hand movement. Mark the visual area that proves the claim on the same frame. For a scale demonstration, keep the moving needle and its units visible. For a texture comparison, protect the moment the applicator crosses the surface.

## Keep the proof out of the delivery folder

Save review copies under a directory your uploader never watches. Apply the approved subtitle positions to the clean source and render again without the diagnostic filters. Compare the proof and final at identical timecodes. Look for a different crop, missing font or line break introduced by the last export.

Review the clean result at normal speed and phone size. Ask someone to read the price and unit while watching the action. If they can only do so when paused, the next adjustment is likely the reading interval or sentence length. Extra pixels alone cannot make a rushed caption legible.

## Verification checklist

- Record the active picture bounds and confirm the coordinate conversion with an independent reference mark.
- Check more than one screen layout and include the largest product card you can reproduce.
- Inspect actual subtitle pixels, outlines and motion against both the overlay and the product demonstration.
- Export the clean source separately and confirm that no diagnostic stripe or rectangle survived.

[ShortForge AI Video Preflight & Hook Deconstructor · $29 Complete CLI](https://soldierking8.gumroad.com/l/ayazln?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=tiktok-shop-caption-safe-zone-overlay)

## Frequently asked questions

### Is there a universal bottom margin for shopping videos?

The required margin depends on the visible card, device crop, text settings and viewing state. Keep a versioned set of measurements for the states you support. Retest when controls change or a campaign introduces a longer product title.

### What if the expanded sheet covers most of the video?

Define which information must remain visible before expansion and repeat essential details in the appropriate product fields. Some states leave no usable caption rectangle. Document those states instead of promising continuous visibility.

### Can I apply the command to landscape footage?

Reframe it first. The fixed scale in the example assumes a matching vertical aspect ratio. For a horizontal demonstration, decide which portion of the frame contains the evidence and crop or pad deliberately before measuring any screen coordinates.

## Technical references

- [FFmpeg drawbox and scale filters](https://ffmpeg.org/ffmpeg-filters.html)

- [FFprobe video stream properties](https://ffmpeg.org/ffprobe.html)

## Related guides

- [How to test the first three seconds of a YouTube Short](https://soldierking04d.github.io/dev-creator-tools/guides/youtube-shorts-0-3s-hook-retention-formula.md)
- [Audit cut density in an AI-assisted product story](https://soldierking04d.github.io/dev-creator-tools/guides/ai-drama-commerce-pacing-cut-density-audit.md)
- [Fix Instagram Reels audio drift from variable frame rate footage](https://soldierking04d.github.io/dev-creator-tools/guides/instagram-reels-vfr-audio-desync-ffmpeg.md)
- [Detect black frames and silence gaps together with FFmpeg](https://soldierking04d.github.io/dev-creator-tools/guides/ffmpeg-detect-black-frames-silence-gaps.md)
