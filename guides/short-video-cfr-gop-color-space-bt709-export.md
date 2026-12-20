# Export short video with the right frame rate, GOP and BT.709 color

> Diagnose uneven motion, keyframe spacing and washed-out SDR exports with timestamp checks and a scoped H.264 example.

[Test Your Own Video Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=short-video-cfr-gop-color-space-bt709-export#video-preflight)

## Separate motion problems from color problems

A bicycle workshop records a wheel spinning under a work light. The editor adds a diagram over the spokes and exports a vertical lesson. On playback the rim seems to jump, the diagram sometimes arrives late and the black tire looks gray. Turning up the bitrate might reduce block artifacts, but it will leave timing errors and a misinterpreted color range unresolved.

Keep the camera original, the edited master and the delivery copy available for comparison. Find one spoke with a bright sticker that you can track across frames. Also locate a stationary dark surface and a neutral highlight. The sticker gives you a motion reference. The other two patches help distinguish an actual exposure change from a shift in how a player interprets the signal. Make these comparisons in the same player first.

## Inspect presentation times and source color

A constant frame rate, or CFR, means successive pictures occupy a regular presentation schedule. Two matching rate fields in a stream summary are useful hints. They cannot reveal every gap between displayed pictures. Inspect decoded frame timestamps across the problem area. At 30 frames per second expect increments close to 0.033333 seconds, allowing for the precision of the time base. A sustained pattern of unequal intervals deserves investigation.

Inspect the primaries, transfer characteristic, matrix and range independently. The example assumes the finished master already contains correctly graded limited-range BT.709 SDR video at an intended 30 frames per second, plus one mixed audio track. It also assumes even dimensions compatible with the chosen pixel format. Verify these conditions with the editor or source settings. If the source is HDR, wide gamut, full range or unidentified, pause before applying these flags.

Run the inspection commands first. The export below is a compatibility example for this particular project. It preserves the existing dimensions and uses a maximum keyframe interval of sixty frames.

```bash
ffprobe -v error -select_streams V:0 -show_entries \
  stream=width,height,r_frame_rate,avg_frame_rate,time_base,color_range,color_space,color_transfer,color_primaries \
  -of json wheel.mov
ffprobe -v error -select_streams V:0 -read_intervals '%+3' \
  -show_frames -show_entries frame=best_effort_timestamp_time -of csv=p=0 wheel.mov

# Only for a confirmed 30 fps, limited-range BT.709 SDR master.
ffmpeg -n -v error -i wheel.mov -map 0:V:0 -map 0:a:0 \
  -vf fps=30 -c:v libx264 -crf 18 -pix_fmt yuv420p -g 60 \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
  -c:a aac -ar 48000 -b:a 192k -movflags +faststart wheel-check.mp4
ffprobe -v error -select_streams V:0 -skip_frame nokey -show_frames \
  -show_entries frame=best_effort_timestamp_time -of csv=p=0 wheel-check.mp4
```

## Understand what a regular timeline can repair

The fps filter selects, duplicates or drops frames to build the requested schedule. That can help when screen captures and phone footage must share an editing timeline. It cannot recreate a missing camera exposure. If the sticker remains in exactly the same place for two frames and then jumps, check the source at that point. A regular output clock can still contain repeated pictures.

A spinning wheel can also appear to reverse direction through temporal aliasing. Look at the unique sticker instead of the repeated spokes. If its movement is consistent while the identical spokes seem to retreat, a new frame-rate flag is unlikely to fix the illusion. Consider a different wheel speed or capture rate on the next shoot.

Preserve the original cadence when it fits the delivery brief. A master at 30000/1001 frames per second deserves that exact rational value in a matching export. Rounding it to thirty can introduce an occasional correction. Review sync near the end as well as the beginning, especially after mixing footage from multiple devices.

## Choose keyframes for the actual delivery

A group of pictures, or GOP, organizes frames that can depend on other frames for decoding. The example sets a maximum interval of sixty frames for libx264. At thirty frames per second that is roughly two seconds. Scene changes can trigger earlier keyframes. The interval is a convenient working choice for this handoff, and individual destinations can recommend different encoder settings.

Inspect keyframe timestamps on the output. If the wheel close-up begins early with a new keyframe, that can be normal. If a packaging system requires independently decodable segments at exact boundaries, coordinate forced keyframes and closed GOP requirements with that system. A maximum interval alone cannot establish segment alignment. Test a seek across the diagram and compare the result with uninterrupted playback.

## Verify color with actual picture content

BT.709 tags describe how a decoder should interpret the image. Assigning those tags to pixels graded for another transfer function can produce a badly misleading result. For HDR material, create a deliberate SDR grade or use a validated tone-mapping and gamut-conversion workflow. Check highlight detail on the polished rim and shadow texture in the tire before making the SDR derivative.

If only one player lifts the blacks, examine that player’s color management and output range. If the edited master and every derivative share the problem, inspect the timeline’s input interpretation. Compare scopes for the same stationary patch on both files while accounting for range and decoding settings. A black rubber tire still contains texture, so forcing the darkest part of it to zero by eye may hide a legitimate reflection.

Finish with a full-speed phone playback. Watch the sticker cross the diagram, listen for the mechanic’s spoken cue and seek back into the close-up. Keep a short note about the chosen cadence, range and interval so another editor can reproduce the result.

## Verification checklist

- Inspect timestamp spacing and follow one uniquely identifiable moving object.
- Verify the intended SDR grade, matrix, transfer, primaries and range before signaling them.
- Measure keyframe spacing on the encoded output and test uninterrupted playback and seeking.

[ShortForge AI Video Preflight & Hook Deconstructor · $29 Complete CLI](https://soldierking8.gumroad.com/l/ayazln?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=short-video-cfr-gop-color-space-bt709-export)

## Frequently asked questions

### Should I convert every vertical clip to 60 fps?

Preserve the intended motion cadence where possible. Duplicating pictures to reach sixty does not capture new motion and may increase encoding work.

### Does a two-second GOP improve reach?

The interval concerns compression, seeking and delivery requirements. Choose it for your workflow and use the destination’s current encoding guidance.

### Can I fix a washed-out HDR clip with BT.709 tags alone?

Prepare a proper SDR version with suitable tone and gamut handling. Verify actual shadow and highlight detail before attaching matching SDR metadata.

## Technical references

- [YouTube upload encoding recommendations](https://support.google.com/youtube/answer/1722171)

- [FFmpeg filter reference](https://ffmpeg.org/ffmpeg-filters.html)

- [FFmpeg libx264 encoder settings](https://ffmpeg.org/ffmpeg-codecs.html#libx264_002c-libx264rgb)

- [ffprobe options and output formats](https://ffmpeg.org/ffprobe.html)

## Related guides

- [Fix Instagram Reels audio drift from variable frame rate footage](https://soldierking04d.github.io/dev-creator-tools/guides/instagram-reels-vfr-audio-desync-ffmpeg.md)
- [Batch burn word-level SRT subtitles with FFmpeg and libass](https://soldierking04d.github.io/dev-creator-tools/guides/batch-burn-word-level-srt-subtitles-ffmpeg.md)
- [Animate a map with FFmpeg zoompan without jitter or a stretched coastline](https://soldierking04d.github.io/dev-creator-tools/guides/faceless-map-animation-ken-burns-ffmpeg.md)
- [How to test the first three seconds of a YouTube Short](https://soldierking04d.github.io/dev-creator-tools/guides/youtube-shorts-0-3s-hook-retention-formula.md)
- [TikTok shows zero views after a desktop upload. What can you verify?](https://soldierking04d.github.io/dev-creator-tools/guides/desktop-vpn-zero-views-tiktok-sandbox-fix.md)
