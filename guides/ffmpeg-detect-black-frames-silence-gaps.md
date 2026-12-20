# Detect black frames and silence gaps together with FFmpeg

> Turn blackdetect and silencedetect logs into overlapping review intervals, then test a known bad splice without confusing a dramatic pause with missing media.

[Test Your Own Video Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=ffmpeg-detect-black-frames-silence-gaps#video-preflight)

## A bad splice hides between two good shots

A batch render finishes without a decoder error. During playback the speaker vanishes for a quarter of a second and the soundtrack drops out at the same edit. The source clips are intact. A common cause is an empty region between adjacent events on the editing timeline. The encoder faithfully represented that region as valid black pictures and quiet audio.

Measure three things separately. A black interval may be an intentional transition. A silent interval may be a pause under a title card. Their overlap is a useful way to prioritize inspection when the program normally contains continuous narration and picture. Keep the individual intervals as well because an accidental video dropout under uninterrupted music will never satisfy both tests.

Select a representative clean scene, a deliberate fade and a known gap. Record their expected timestamps from the edit. Start with conservative settings and compare the detector output against those observations. The same settings can behave very differently on a dark interview and a bright screen recording.

## Find overlaps on a shared playback clock

Save this Python script as `gaps.py` and run `python3 gaps.py render.mp4`. It requires FFmpeg on the executable path and expects both video and audio. It explicitly maps the first of each. The null output discards the decoded media while keeping the filter diagnostics. A missing stream or decoder failure should stop the scan so an empty report cannot masquerade as a pass.

Here the video detector needs at least ninety eight percent of pixels below its black threshold for a minimum interval of one tenth of a second. The pixel threshold is relative to the luma range. The audio detector uses a level of minus forty five decibels and a minimum quiet duration of fifteen hundredths of a second. Treat these as starting values for a particular review.

```python
import re, subprocess, sys

proc = subprocess.run([
    "ffmpeg", "-hide_banner", "-nostats", "-xerror", "-i", sys.argv[1],
    "-map", "0:v:0", "-map", "0:a:0",
    "-vf", "blackdetect=d=0.10:pic_th=0.98:pix_th=0.10",
    "-af", "silencedetect=n=-45dB:d=0.15", "-f", "null", "-"
], stderr=subprocess.PIPE, text=True)
if proc.returncode:
    sys.exit(proc.stderr[-2000:])
num = r"([-+]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)"
def intervals(kind):
    found, start = [], None
    for edge, value in re.findall(kind + r"_(start|end):\s*" + num, proc.stderr):
        if edge == "start" and start is None:
            start = float(value)
        elif edge == "end" and start is not None:
            found.append((start, float(value)))
            start = None
        else:
            sys.exit("Unexpected detector sequence for " + kind)
    if start is not None:
        sys.exit("Inspect open interval at EOF for " + kind)
    return found

black, quiet = intervals("black"), intervals("silence")
print("black", black, "quiet", quiet)
for a, b in black:
    for c, d in quiet:
        lo, hi = max(a, c), min(b, d)
        if hi > lo:
            print(f"review {lo:.3f} to {hi:.3f} ({hi-lo:.3f}s)")
```

## Create a predictable failure before trusting the scan

Generate a three second fixture with `ffmpeg -f lavfi -i testsrc2=s=320x180:r=30:d=3 -f lavfi -i sine=d=3 -vf "drawbox=color=black:t=fill:enable='between(t,1,1.4)'" -af "volume=0:enable='between(t,1.1,1.6)'" -c:v ffv1 -c:a pcm_s16le gap.mkv`. Run the script on that file. You should see one shared interval beginning near 1.1 seconds and ending near 1.4 seconds.

The exact boundary depends on video frame times and audio processing blocks. The overlap starts at the later of the two starts and finishes at the earlier end. Adding the separate durations would double count the portion where both signals are absent. Reviewing only equal start times would miss this deliberately staggered failure.

Repeat the fixture with the audio mute removed. Black detection should still report the same picture gap, while the overlap list should be empty. That control tests the interpretation of the report as well as the filters.

## Investigate the frames on both sides

Open the reported region with at least half a second of context on either side. Look for the outgoing and incoming edit boundaries, listen for a clipped syllable and check whether the gap exists on the master timeline. Correct the missing media or transition there. Automatically cutting every qualifying interval can remove intentional pauses and change caption timing throughout the program.

For a one frame flash at thirty frames per second, the example duration threshold is too high. Use `blackdetect=d=0` in a second scan and review short intervals separately. A final black frame can have an ambiguous end timestamp, so inspect the decoded tail directly. Test individual channels separately if a missing microphone can be hidden by a live music channel.

Store the FFmpeg version, command, original interval lists and editorial decision with the export. When a later encode introduces a new gap, those records make it possible to distinguish a changed threshold from a changed timeline.

## Verification checklist

- Confirm both selected streams contain the program material and reject decoder errors.
- Run a staggered synthetic gap and verify the intersection against the expected edit points.
- Repeat with continuous sound and preserve the isolated black interval in the report.
- Inspect the last frames and short flashes separately when they matter for delivery.

[ShortForge AI Video Preflight & Hook Deconstructor · $29 Complete CLI](https://soldierking8.gumroad.com/l/ayazln?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=ffmpeg-detect-black-frames-silence-gaps)

## Frequently asked questions

### Why does a dark scene trigger the detector?

The filter measures pixel brightness and area. A dark set can satisfy both thresholds while still containing meaningful detail. Compare the darkest intended shot with a true blank frame before adjusting the required area or pixel threshold.

### Can I use this on an audio-free clip?

The combined script deliberately rejects a missing track. For silent deliverables, map video alone and remove the audio filter and overlap logic. Record that audio was intentionally absent so the result cannot be confused with a passed sound check.

### Why did a soft noise floor hide a pause?

A room tone or dither above the chosen level keeps the signal active. Measure the quietest intended passage and set the threshold relative to that recording. Speech detection requires a different test from measuring sample amplitude.

## Technical references

- [FFmpeg detection filters](https://ffmpeg.org/ffmpeg-filters.html)

- [FFmpeg mapping and null output](https://ffmpeg.org/ffmpeg.html)

## Related guides

- [Build an automated ffprobe preflight for short-video exports](https://soldierking04d.github.io/dev-creator-tools/guides/automated-ffprobe-preflight-qa-pipeline.md)
- [Audit cut density in an AI-assisted product story](https://soldierking04d.github.io/dev-creator-tools/guides/ai-drama-commerce-pacing-cut-density-audit.md)
- [Build a TikTok Shop caption safe zone overlay from actual screen captures](https://soldierking04d.github.io/dev-creator-tools/guides/tiktok-shop-caption-safe-zone-overlay.md)
- [Match a YouTube Shorts loop seam by waveform and frame count](https://soldierking04d.github.io/dev-creator-tools/guides/youtube-shorts-loop-seam-waveform-match.md)
