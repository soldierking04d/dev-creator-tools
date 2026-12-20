# Two-pass FFmpeg loudnorm for Shorts and TikTok at −14 LUFS

> Measure a finished stereo mix, run a two-pass normalization, then check true peaks and dialogue on the encoded AAC file.

[Test Your Own Video Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=ffmpeg-loudnorm-14-lufs-shorts-tiktok#video-preflight)

## Choose a target you can explain

A cooking channel alternates between close-miked instructions and loud shots of food hitting a hot pan. The editor adjusts every upload until it sounds comfortable on studio speakers. Played in sequence on a phone, one recipe sounds distant and the next starts with a startling burst of oil. A consistent measurement gives the editor a repeatable starting point for comparing episodes.

Use −14 LUFS integrated as an example house target for this series. It is a production choice, with no guarantee that Shorts or TikTok will play the result at that exact loudness. Integrated loudness summarizes the program using a gated measurement. True peak estimates the highest level of the reconstructed waveform. Loudness range describes variation over time and can be less informative on very short material. Each answers a different question about the mix.

## Estimate the available headroom

Suppose the finished stereo program measures −19 LUFS integrated with a true peak of −2.5 dBTP. Raising the whole mix by five decibels would put its estimated peak at +2.5 dBTP. The example ceiling is −1.5 dBTP, leaving a four-decibel conflict. A fixed gain adjustment alone cannot satisfy both goals. In this kitchen, the offending sound may be one metal spoon striking the pan.

Listen at that moment before processing the entire program. Lower the spoon hit in the edit, keep enough attack to sound natural, then export a fresh mix. If the narration is already hard to hear under music, automate the bed around the words. Global loudness adjustment will move both elements together.

The Python example uses FFmpeg on the command line. It expects one approved stereo mix on the first audio stream and MP4-compatible video. It writes a new viewing copy with a single video and audio track. Preserve captions and alternate languages separately if your delivery needs them.

```python
import json, math, re, subprocess

target = "loudnorm=I=-14:TP=-1.5:LRA=11"

def run(args):
    result = subprocess.run(["ffmpeg", "-nostdin", "-hide_banner", *args],
                            stderr=subprocess.PIPE, text=True)
    if result.returncode:
        raise RuntimeError(result.stderr[-1500:])
    blocks = re.findall(r'\{\s*"input_i".*?\}', result.stderr, re.S)
    if not blocks:
        raise ValueError("Missing loudnorm report")
    return json.loads(blocks[-1])

def measure(path):
    return run(["-i", path, "-map", "0:a:0", "-af",
                target + ":print_format=json", "-f", "null", "-"])

source, out = "recipe.mov", "recipe-check.mp4"
first = measure(source)
fields = {"measured_I":"input_i", "measured_LRA":"input_lra",
          "measured_TP":"input_tp", "measured_thresh":"input_thresh",
          "offset":"target_offset"}
params = []
for name, key in fields.items():
    value = float(first[key])
    if not math.isfinite(value):
        raise ValueError("Check the source audio: " + key)
    params.append(f"{name}={value}")
effect = ":".join([target, *params, "linear=true", "print_format=json"])
second = run(["-n", "-i", source, "-map", "0:V:0", "-map", "0:a:0",
              "-c:v", "copy", "-af", effect, "-ar", "48000",
              "-c:a", "aac", "-b:a", "192k", out])
final = measure(out)
print(second["normalization_type"], final["input_i"], "LUFS",
      final["input_tp"], "dBTP")
```

## Read the second pass as a report

The first run sends the filtered sound to a null output. FFmpeg prints a JSON block on its diagnostic stream containing measured input loudness, range, peak, gate threshold and a target offset. The second run supplies those measurements to the same filter with the same targets. Both runs must hear the same program from beginning to end. A trim, a new fade or a changed channel layout invalidates the first pass.

Look at the second report’s normalization type. Requesting linear processing permits a uniform gain change when the input range and peak allow it. FFmpeg can fall back to dynamic normalization when those constraints cannot be satisfied. Listen for a bed that swells between sentences or a transient that loses its shape. If the dynamics sound unnatural, revisit the isolated event or choose a quieter integrated target.

Dynamic processing can use a higher internal sample rate to estimate peaks. The example explicitly requests 48 kHz for the encoded output. That choice also makes it easier to compare episodes produced by different editors.

## Measure the file that actually leaves the edit

The final measurement reads the AAC delivery file. Inspect its input figures, which describe the newly decoded track before another normalization cycle. The output figures describe a hypothetical additional pass. Mixing these up can make every file appear to hit the target even when the delivered audio is too quiet.

Lossy encoding can change the reconstructed peak. If the master meets the ceiling but the AAC file measures above it, leave more room in the processing target and repeat from the original mix. Record the change. For this series the editor might accept half a loudness unit either side of the target while reviewing every peak above the chosen ceiling. These are internal review criteria that the production team can change after listening.

## Investigate measurements that make little sense

A silent track can return a nonfinite loudness value. The script stops in that case. Confirm that the correct audio stream was selected, play it directly and check whether the intended sound begins after a long silent leader. For a tiny logo sting, judge its level inside the episode where it will actually play. A separate normalization pass on every sound effect can ruin the relative balance of the scene.

Finish by matching playback volume across a few recent recipes. Listen once on headphones for distortion and then on a phone speaker for intelligibility. Pay attention to numbers and ingredients during the loudest cooking sounds. If “fifteen” still sounds like “fifty,” move the sizzle or rerecord the line. A precise integrated measurement cannot resolve an ambiguous instruction.

## Verification checklist

- Listen for the peak event and repair the mix before adding global gain.
- Use identical audio, trims and channel layouts in both measurement and processing.
- Read the decoded delivery file’s input loudness and true peak, then listen at a fixed volume.

[ShortForge AI Video Preflight & Hook Deconstructor · $29 Complete CLI](https://soldierking8.gumroad.com/l/ayazln?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=ffmpeg-loudnorm-14-lufs-shorts-tiktok)

## Frequently asked questions

### Is −14 LUFS a mandatory upload setting?

Treat it as a testable house reference. Confirm any explicit delivery specification with the recipient and prioritize intelligible speech across the series.

### Why did the script report dynamic processing?

The requested range or peak may prevent linear gain. Compare the predicted peak after gain with the ceiling and inspect any sharp sound that dominates the measurement.

### Can this example handle a mono voice recording?

Decide how the mono track will play in the intended layout. Build that mix first, or review the filter’s dual_mono option and apply the same choice consistently in both passes.

## Technical references

- [FFmpeg loudnorm options and modes](https://ffmpeg.org/ffmpeg-filters.html#loudnorm)

- [FFmpeg stream selection, metadata and error handling](https://ffmpeg.org/ffmpeg.html)

- [YouTube upload encoding recommendations](https://support.google.com/youtube/answer/1722171)

## Related guides

- [Match a YouTube Shorts loop seam by waveform and frame count](https://soldierking04d.github.io/dev-creator-tools/guides/youtube-shorts-loop-seam-waveform-match.md)
- [How to remove private video metadata while preserving AI disclosures](https://soldierking04d.github.io/dev-creator-tools/guides/ffmpeg-strip-ai-video-metadata-fingerprint.md)
- [How to test the first three seconds of a YouTube Short](https://soldierking04d.github.io/dev-creator-tools/guides/youtube-shorts-0-3s-hook-retention-formula.md)
