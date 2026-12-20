# Fix Instagram Reels audio drift from variable frame rate footage

> Measure sync at three landmarks, inspect presentation timestamps and export a constant frame rate copy with FFmpeg while preserving the original audio clock.

[Test Your Own Video Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=instagram-reels-vfr-audio-desync-ffmpeg#video-preflight)

## A clap starts in sync and ends four frames late

A phone recording plays correctly in the camera roll. After editing for Reels, a hand clap near the beginning looks convincing, but a closing product tap sounds early. Moving the entire soundtrack fixes the tap and spoils the clap. That is the signature of a timing problem that changes over the clip. A fixed offset alone cannot explain both observations.

Keep the camera file, the editor export and a local copy of the upload candidate. For each, identify three visible impacts with sharp audio transients near the beginning, middle and end. Measure sound time minus picture time using the same convention throughout. A negative value means the sound arrives early. Check the source with wired monitoring or a waveform display to remove Bluetooth latency from the measurement.

If the three measurements are roughly minus eighty milliseconds, investigate a consistent start offset. If they are zero, minus sixty and minus one hundred twenty milliseconds, investigate a clock or frame interpretation error. If the change occurs at one cut, inspect that edit for a slipped audio region or missing packet before converting the entire project.

## Examine the presentation timeline before encoding

The following Bash recipe expects a short file called `camera.mov` with one intended video track and one intended audio track. It prints stream information and a sample of decoded presentation times, then builds a new MP4. It assumes the original presentation timestamps already describe synchronized action. Work from that source when an intermediate editor has discarded them.

Compare successive frame times. At thirty frames per second most steps should be near 0.0333 seconds. Occasional rounding differences of a single timebase tick are ordinary. A sustained mixture of substantially different intervals can indicate variable capture cadence. The nominal and average rate fields alone cannot establish the timing of a particular frame.

The `fps` filter selects or duplicates pictures on a regular output grid using their presentation timestamps. It can preserve a visible pause by repeating a frame. Replacing the timeline with a formula based only on frame number would erase that pause and move every later visual event.

```bash
set -eu
ffprobe -v error -show_entries \
  stream=index,codec_type,start_time,duration,time_base,r_frame_rate,avg_frame_rate,sample_rate \
  -of json camera.mov
ffprobe -v error -select_streams v:0 -show_frames \
  -show_entries frame=best_effort_timestamp_time -of csv=p=0 camera.mov \
  > camera-times.csv
sed -n '1,20p' camera-times.csv
ffmpeg -hide_banner -n -i camera.mov -map 0:v:0 -map 0:a:0 \
  -vf "fps=30,format=yuv420p" -c:v libx264 -crf 18 \
  -c:a aac -ar 48000 -b:a 192k -movflags +faststart reels-cfr.mp4
ffprobe -v error -select_streams v:0 -count_frames \
  -show_entries stream=nb_read_frames,avg_frame_rate,duration \
  -of default=nw=1 reels-cfr.mp4
```

## Choose a cadence and keep the original relationship

Thirty is an example for a project edited on a thirty frame grid. A project built around fractional broadcast cadence may need `30000/1001` instead. Confirm the intended sequence rate before changing it. Conforming a clip by interpreting every captured frame at a new rate deliberately changes its duration, which is a separate operation from resampling a timeline.

The example encodes audio at forty eight kilohertz and leaves deliberate track offsets alone. Changing the sample rate during encoding does not repair a soundtrack recorded against a faulty clock. Avoid resetting video and audio to zero independently when one track intentionally starts later. Check stream start times along with the first visible impact.

If the source audio itself drifts, measure the elapsed sound interval between two known events and divide it by the corresponding picture interval. For audio that spans 60.12 seconds over exactly 60 seconds of picture, an experimental `atempo=1.002` shortens that interval. Align the first landmark separately, check the middle one and reject the correction if the drift is nonlinear.

## Verify the file that will actually be uploaded

Import the new copy into a clean timeline with the intended rate. Disable automatic speed adjustments. Export a short section around the problematic cut and measure the same three landmarks in the finished sequence. A stable camera conversion followed by a drifting editor export directs the investigation toward project settings or a secondary audio recording.

Keep a local reference of the delivered file. If only platform playback looks wrong, compare another device and repeat after processing has completed. Do not keep stretching the master to compensate for one playback path.

## Verification checklist

- Record signed sync errors for three identifiable impacts in both the camera source and the editor export.
- Inspect consecutive decoded timestamps across a suspected gap as well as the first few frames.
- Check the intended track selection, cadence and start offset before replacing media in an existing edit.
- Verify the final file on a second playback path and keep a copy of the unmodified source.

[ShortForge AI Video Preflight & Hook Deconstructor · $29 Complete CLI](https://soldierking8.gumroad.com/l/ayazln?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=instagram-reels-vfr-audio-desync-ffmpeg)

## Frequently asked questions

### Can I fix this with an input frame rate flag?

For a timestamped phone recording, forcing an input rate can reinterpret timing that was already correct. Inspect decoded presentation times first. Input rate declarations are useful for sources such as image sequences that lack their own playback clock.

### Why did the duration change by a small amount?

A video grid ends on a frame boundary and compressed audio uses blocks of samples. Inspect decoded event alignment and the last visible frame before treating a small container duration discrepancy as evidence of accumulating drift.

### Will this preserve HDR from my phone?

This example assumes an SDR source suitable for an eight bit delivery copy. Inspect color primaries, transfer characteristics and mastering metadata first. Use a deliberate color managed conversion for HDR footage and compare highlights on a suitable display.

## Technical references

- [FFmpeg video filter reference](https://ffmpeg.org/ffmpeg-filters.html)

- [FFprobe stream and frame options](https://ffmpeg.org/ffprobe.html)

## Related guides

- [Export short video with the right frame rate, GOP and BT.709 color](https://soldierking04d.github.io/dev-creator-tools/guides/short-video-cfr-gop-color-space-bt709-export.md)
- [Build an automated ffprobe preflight for short-video exports](https://soldierking04d.github.io/dev-creator-tools/guides/automated-ffprobe-preflight-qa-pipeline.md)
- [Build a TikTok Shop caption safe zone overlay from actual screen captures](https://soldierking04d.github.io/dev-creator-tools/guides/tiktok-shop-caption-safe-zone-overlay.md)
