# Batch burn word-level SRT subtitles with FFmpeg and libass

> Pair video and subtitle files deterministically, reject overlapping word cues and prevent quoting errors when a batch contains spaces or apostrophes.

[Test Your Own Video Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=batch-burn-word-level-srt-subtitles-ffmpeg#video-preflight)

## Why the right words appear on the wrong clip

An editor exports a folder of vertical videos and another folder of word timestamps. A shell loop sorts both lists and pairs them by position. One missing translation shifts every later subtitle file onto the next video. FFmpeg returns success because both inputs are valid. The first reliable fix is to make the pairing rule explicit and abort the batch before rendering any ambiguous pair.

This example requires one UTF-8 SRT file beside every lowercase MP4 with exactly the same stem. The video already has its delivery dimensions and a zero based timeline. Each cue contains a word or a short phrase with its own start and end. The script burns the supplied intervals as written. It cannot recover word timing from an ordinary sentence subtitle.

Check that your build lists the `subtitles` filter with `ffmpeg -hide_banner -filters`. That filter uses libass. If it is missing, install a build with that support before debugging paths or fonts. Confirm the chosen typeface covers every language in the batch on the rendering machine.

## Validate the cue sequence and isolate filter paths

Put inputs in `incoming` and save this Python script beside that directory. Run it from the parent directory. It accepts a deliberately narrow SRT format with numeric indices and comma separated milliseconds. The parser rejects empty bodies, malformed timestamps, reversed intervals and overlapping cues. It also stops on an unmatched subtitle or an existing output to avoid silently overwriting prior work.

Passing a list of arguments to the subprocess avoids shell interpolation. Filter expressions still have their own escaping rules, so the script copies each subtitle into a temporary working directory under a constant filename. The video and output paths are absolute arguments outside the filter expression. A filename like `Chef's demo 2.mp4` never enters the filter parser.

The example assumes one writer per output folder. Each encode goes into a temporary file on the same filesystem and is renamed after FFmpeg succeeds. A failed encode can leave earlier completed outputs in place. Move verified results to a separate archive before retrying the unfinished subset.

```python
from pathlib import Path
import re, subprocess, tempfile

def millis(s):
    m = re.fullmatch(r"(\d{2}):([0-5]\d):([0-5]\d),(\d{3})", s)
    if not m:
        raise ValueError(s)
    h, minute, sec, ms = map(int, m.groups())
    return ((h * 60 + minute) * 60 + sec) * 1000 + ms

src = Path("incoming").resolve()
out = Path("burned").resolve()
out.mkdir(exist_ok=True)
videos = sorted(src.glob("*.mp4"))
if not videos or {v.with_suffix(".srt") for v in videos} != set(src.glob("*.srt")):
    raise SystemExit("Expected one matching SRT per MP4")
jobs = []
for video in videos:
    text = video.with_suffix(".srt").read_text(encoding="utf-8-sig")
    previous = 0
    for block in re.split(r"\n[ \t]*\n+", text.strip()):
        index, timing, body = block.split("\n", 2)
        a, b = map(millis, timing.split(" --> "))
        if not index.isdigit() or not body.strip() or a < previous or b <= a:
            raise ValueError((video.name, timing))
        previous = b
    final = out / video.name
    if final.exists():
        raise FileExistsError(final)
    jobs.append((video, text, final))

for video, text, final in jobs:
    with tempfile.TemporaryDirectory(dir=out) as work:
        temp = Path(work)
        (temp / "words.srt").write_text(text, encoding="utf-8")
        subprocess.run([
            "ffmpeg", "-v", "error", "-n", "-i", str(video),
            "-map", "0:v:0", "-map", "0:a:0?", "-vf",
            "subtitles=words.srt:force_style='FontSize=18,Outline=2,MarginV=36'",
            "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "result.mp4"
        ], cwd=work, check=True)
        (temp / "result.mp4").rename(final)
```

## Check what a word means on the frame grid

A timestamp can describe a ten millisecond cue even when no delivered frame falls inside it. At thirty frames per second, adjacent frames are about thirty three milliseconds apart. A short cue may appear on one frame or disappear completely depending on its phase. Inspect the rendered sequence one frame at a time around rapid speech and punctuation.

Do not blindly extend every short word. Extending a cue past the next start creates collisions and can push later words into another line. Merge tightly spaced words into a readable phrase while keeping the first start and final end. Listen to the voice at normal speed and check whether the grouped phrase still follows the speaker.

For an effect where an entire line stays visible and one active word changes color, use an ASS karaoke authoring workflow with explicit syllable durations. Independent SRT cues replace each other. They contain no durable description of a highlighted word inside a persistent line.

## Verify the output after a font or layout change

Choose one fixture with a long word, one with punctuation and one with a non-Latin script. Render them on the actual production host. Compare line breaks, missing glyphs, the baseline and the gap above any product controls. A successful process exit can still hide a fallback font that changes the text width.

Review the first spoken word and the final word near the cut. A subtitle beginning after the last video frame is syntactically valid and never visible. For long batches, compare the last cue time with the video duration from FFprobe and flag obvious overruns before dispatch. Keep the source captions for accessibility and later corrections.

## Verification checklist

- Confirm one matching subtitle per input and test an apostrophe and spaces in a filename.
- Add an overlapping cue to the final input and verify that validation stops before the first encode.
- Inspect very short cues against actual frame times and group words where readability suffers.
- Check representative glyphs, the first and last spoken word and the clean output directory before delivery.

[ShortForge AI Video Preflight & Hook Deconstructor · $29 Complete CLI](https://soldierking8.gumroad.com/l/ayazln?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=batch-burn-word-level-srt-subtitles-ffmpeg)

## Frequently asked questions

### Why is the subtitle visible twice?

The input may already have burned text or the player may display a sidecar automatically. Open the output in a separate folder with external subtitles disabled and inspect a decoded frame. Existing burned pixels require the original clean video.

### Can I copy the video stream to save time?

Drawing text changes decoded pixels, so the filtered video must be encoded again. An unchanged compatible audio stream can often be copied. The example encodes audio for predictable MP4 compatibility across a mixed source folder.

### Why are captions consistently early?

Check whether the transcription service received audio with leading silence removed. Compare the first and last visible words with the waveform. A constant offset can be corrected in the timestamps, while increasing drift requires a separate clock investigation.

## Technical references

- [FFmpeg subtitle rendering](https://ffmpeg.org/ffmpeg-filters.html)

- [Python subprocess argument handling](https://docs.python.org/3/library/subprocess.html)

## Related guides

- [Build an automated ffprobe preflight for short-video exports](https://soldierking04d.github.io/dev-creator-tools/guides/automated-ffprobe-preflight-qa-pipeline.md)
- [Export short video with the right frame rate, GOP and BT.709 color](https://soldierking04d.github.io/dev-creator-tools/guides/short-video-cfr-gop-color-space-bt709-export.md)
- [Match a YouTube Shorts loop seam by waveform and frame count](https://soldierking04d.github.io/dev-creator-tools/guides/youtube-shorts-loop-seam-waveform-match.md)
- [Animate a map with FFmpeg zoompan without jitter or a stretched coastline](https://soldierking04d.github.io/dev-creator-tools/guides/faceless-map-animation-ken-burns-ffmpeg.md)
