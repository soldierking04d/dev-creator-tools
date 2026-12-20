# Animate a map with FFmpeg zoompan without jitter or a stretched coastline

> Build a six second vertical Ken Burns move from a static map, calculate the final crop and verify that a landmark stays inside the frame.

[Test Your Own Video Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=faceless-map-animation-ken-burns-ffmpeg#video-preflight)

## A smooth camera path begins with the right map crop

A narrator describes a crossing between two towns. The editor places a wide map inside a vertical canvas and animates a zoom toward the destination. The coastline looks stretched, the town name slides under the caption and the final frames appear to shake. These are separate errors in aspect ratio, framing and pixel sampling.

Start with a map you own or have permission to reproduce. Check attribution requirements and keep the required credit visible in the final composition. Use a static high resolution export with readable labels and a known projection. A visual pan across an image does not calculate geographic distance or a travel route. Use a geographic tool upstream if those quantities matter to the narration.

Choose the opening view before deciding on the zoom. For the example, export a portrait PNG that already contains both towns and the relevant river. Its dimensions are 2160 by 3840, exactly twice the output size on each axis. Do not squeeze a wide screenshot into this rectangle. Crop in the map editor or render a fresh portrait view at the intended scale.

## Calculate the destination rectangle

At zoom one the camera shows the entire prepared map. At zoom 1.5 the visible width is 1440 source pixels and the visible height is 2560. That leaves 720 horizontal pixels and 1280 vertical pixels of possible travel. The example places the crop origin seventy percent across that spare width and forty percent down the spare height.

The resulting final origin is approximately column 504 and row 512. The camera sees the region from there to column 1944 and row 3072, excluding the far edge. A destination at source coordinate 1500 by 1800 should land near output coordinate 747 by 966. Calculate that point by subtracting the crop origin and multiplying by the output dimension divided by the visible source dimension.

The filter below uses the output frame number to drive a cosine ease. Frame zero starts at the wide view and frame 179 reaches the target. There are exactly 180 output frames. Supply a single still image without an input loop because the filter produces the entire move from that one frame.

```bash
set -eu
size=$(ffprobe -v error -select_streams v:0 -show_entries stream=width,height \
  -of csv=s=x:p=0 map.png)
test "$size" = 2160x3840 || { echo "Prepare a 2160x3840 map"; exit 1; }
ffmpeg -hide_banner -n -i map.png \
  -vf "scale=4320:7680:flags=lanczos,format=yuv444p,\
zoompan=z='1+0.25*(1-cos(PI*on/179))':x='(iw-iw/zoom)*0.70':\
y='(ih-ih/zoom)*0.40':d=180:s=1080x1920:fps=30,setsar=1,format=yuv420p" \
  -frames:v 180 -an -c:v libx264 -crf 18 -movflags +faststart move.mp4
ffprobe -v error -count_frames -select_streams v:0 \
  -show_entries stream=width,height,nb_read_frames,duration -of json move.mp4
ffmpeg -v error -n -i move.mp4 -vf "select='eq(n,0)+eq(n,90)+eq(n,179)'" \
  -fps_mode vfr check-%02d.png
```

## Diagnose stepping and label shimmer

The zoom expression changes continuously, but the crop ultimately lands on a pixel grid. Small movements can round to the same position for several frames and then jump. The example performs the move on a larger working image and uses a full resolution chroma format before converting to the final delivery format. Compare it with a version at native input resolution if memory is limited.

Inspect diagonal rivers, thin roads and small type at normal speed. Shimmer often comes from fine detail passing through different resampling phases. Increase the source line weight, reduce label density or render a simpler base map. Enlarging an already blurry screenshot cannot recover missing place names.

Keep fixed narration captions and attribution in an output space overlay after the camera move. Labels that should travel with the landscape belong in the source image or in a separate layer transformed by the same crop. Mixing the two coordinate systems is a common reason a marker slowly drifts away from its town.

## Time the move against the spoken explanation

Read the narration with the animation at normal speed. The departure point should remain identifiable when the viewer hears its name. The destination should be readable before the camera settles. If the viewer must search for the endpoint, consider holding the final framing or simplifying the landmark labels before increasing the zoom.

Extract the first, middle and last frames and compare their map positions against the intended crop. Inspect the last few frames separately for repeated motion or a sudden stop. A six second animation may need a slightly earlier arrival so the final destination has enough reading time. Reserve that hold explicitly in the frame budget instead of adding an accidental extra cycle.

## Verification checklist

- Verify the source aspect ratio and permission to reproduce the map and its attribution.
- Calculate the destination crop and predict where one recognizable landmark should appear in output pixels.
- Decode the full output and check for one hundred eighty frames, square pixels and a six second duration.
- Compare three extracted frames and watch the thinnest lines and labels during normal playback.

[ShortForge AI Video Preflight & Hook Deconstructor · $29 Complete CLI](https://soldierking8.gumroad.com/l/ayazln?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=faceless-map-animation-ken-burns-ffmpeg)

## Frequently asked questions

### Why does my move keep restarting?

A looped image input feeds additional still frames into the filter. Each input frame can generate a complete animation when duration is set to 180. Use one source frame for one move and cap the output explicitly.

### Can I point the camera at a latitude and longitude?

The filter works in image coordinates. Project geographic coordinates into the original map’s pixel space using its actual bounds and projection first. Check several known points because a simple linear latitude conversion can introduce substantial errors.

### What if the final label hits the edge?

Compute the entire label rectangle at the final zoom. Move the crop origin within its legal range or reduce the zoom until the text fits with room for delivery controls. Protect any nearby river or boundary needed to interpret the name.

## Technical references

- [FFmpeg zoompan and scale](https://ffmpeg.org/ffmpeg-filters.html)

- [FFmpeg image sequence formats](https://ffmpeg.org/ffmpeg-formats.html)

## Related guides

- [Export short video with the right frame rate, GOP and BT.709 color](https://soldierking04d.github.io/dev-creator-tools/guides/short-video-cfr-gop-color-space-bt709-export.md)
- [Audit cut density in an AI-assisted product story](https://soldierking04d.github.io/dev-creator-tools/guides/ai-drama-commerce-pacing-cut-density-audit.md)
- [Batch burn word-level SRT subtitles with FFmpeg and libass](https://soldierking04d.github.io/dev-creator-tools/guides/batch-burn-word-level-srt-subtitles-ffmpeg.md)
- [Why your TikTok stalled near 200 views](https://soldierking04d.github.io/dev-creator-tools/guides/tiktok-200-view-jail-technical-diagnosis.md)
