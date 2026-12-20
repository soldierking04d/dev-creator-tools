# Match a YouTube Shorts loop seam by waveform and frame count

> Find a low-error join near a musical bar, preserve an exact frame budget and audition three decoded repeats to catch clicks and doubled beats.

[Test Your Own Video Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=youtube-shorts-loop-seam-waveform-match#video-preflight)

## The last frame matches and the loop still clicks

A six second Short ends on the same view of a desk where it begins. The hand is clear of the frame and the lighting matches, yet every repeat has a sharp tick. Looking closely at the audio reveals a bass note cut at a positive peak and restarted at a negative peak. Matching picture composition did nothing to address that discontinuity.

Choose the duration in video frames first. At thirty frames per second, one hundred eighty frames last six seconds. At forty eight thousand audio samples per second that is exactly 288000 samples per channel. A shift of only one video frame moves the cut by sixteen hundred samples. That is a coarse adjustment when the waveform is changing hundreds of times per second.

Use a source with handles before and after the desired interval. A continuous recording or a music stem you have permission to edit works well. Dialogue that starts at the first sample rarely leaves enough room for a sliding edit. In that case edit a separate ambience or music bed and preserve the spoken line on its own track.

## Search for a better pair of endpoints

Export a mono analysis stem with `ffmpeg -i bed.wav -ar 48000 -ac 1 -c:a pcm_s16le analysis.wav`. Include at least seven seconds of audio. The Python script searches around a planned start half a second into the file. Every candidate contains exactly six seconds. It compares the samples just before the proposed start with the samples just before the proposed end.

Those earlier samples stand in for the waveform history that would naturally precede the first sample. The score also penalizes a jump between the actual last and first samples. A low score favors similar local phase and level. It cannot recognize the correct musical downbeat, the tail of a spoken word or a change of harmony.

The output is a mono audition file containing three consecutive copies and a printed source sample index. Listen around seconds six and twelve without watching the timeline. Compare those joins with the original planned cut at sample 24000. Use headphones at a safe listening level and listen again through a small speaker.

```python
import array, sys, wave

with wave.open("analysis.wav", "rb") as source:
    if (source.getframerate(), source.getnchannels(), source.getsampwidth()) != (48000, 1, 2):
        sys.exit("Expected 48 kHz mono PCM16")
    samples = array.array("h", source.readframes(source.getnframes()))
if sys.byteorder != "little":
    samples.byteswap()
length, window = 6 * 48000, 192
if len(samples) < 26400 + length:
    sys.exit("Need more audio after the planned cut")

def error(start):
    end = start + length
    history = sum((samples[start-i] - samples[end-i]) ** 2
                  for i in range(1, window + 1))
    jump = samples[end-1] - samples[start]
    return history / window + jump ** 2

start = min(range(21600, 26401), key=error)
print(start, start + length, error(24000), error(start))
cycle = samples[start:start+length]
if sys.byteorder != "little":
    cycle.byteswap()
with wave.open("audition.wav", "wb") as out:
    out.setparams((1, 2, 48000, 0, "NONE", "not compressed"))
    out.writeframes(cycle.tobytes() * 3)
```

## Transfer the decision to the stereo master

Apply the selected start and exclusive end sample numbers to a stereo master already prepared at the same sample rate and timeline origin. For example, a winning start of 24120 gives an end of 312120. Use `atrim=start_sample=24120:end_sample=312120,asetpts=PTS-STARTPTS` on that audio stream. The mono analysis file is useful for auditioning the search and should stay out of the final stereo mix.

Listen to left and right independently. A pair of out of phase signals can cancel when summed to mono and hide a click. If the channels disagree strongly, compute the score separately for both and rank candidates by the larger error. Keep a common cut position for the stereo pair to preserve their timing relationship.

If no candidate sounds convincing, try a different musical bar or overlap a short copy of matching ambience from the source handles. A crossfade between two entire six second copies shortens their combined duration by the overlap. Account for that overlap explicitly before cutting a final cycle of exactly one hundred eighty frames.

## Inspect the encoded repeat

For a moving camera, compare the last few positions with the first few. Movement should advance by one ordinary step across the seam. Repeating the identical endpoint at both edges can create a visible hesitation even when the still frames look perfect side by side.

Decode the exported upload candidate back to PCM and check its length, leading silence and tail. Repeat the decoded cycle in an editor. If the original audition is smooth and the encoded version clicks, investigate padding, trimming and the player’s treatment of compressed audio. A clean local repeat establishes a reference without promising gapless behavior on every platform client.

## Verification checklist

- Confirm that the chosen frame count and sample count describe the same duration at the delivery rates.
- Compare the suggested boundary against the original musical downbeat and listen to two consecutive joins.
- Transfer the sample positions to both original channels and inspect each channel for a discontinuity.
- Decode the final file, verify the last motion step and audition multiple repeats before publishing.

[ShortForge AI Video Preflight & Hook Deconstructor · $29 Complete CLI](https://soldierking8.gumroad.com/l/ayazln?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=youtube-shorts-loop-seam-waveform-match)

## Frequently asked questions

### Is a zero crossing sufficient?

Two crossings can have opposite slopes or belong to different instruments. The signal may turn abruptly even though both samples are near zero. Compare a short surrounding window and listen to the rhythmic transition before accepting the cut.

### How do I handle fractional video rates?

Use the exact rational rate when converting frame counts to sample counts. Some frame counts give fractional sample positions. Choose a compatible cycle length where possible and avoid rounding an independent duration for every repeated segment.

### Why does the score favor a quiet passage?

Squared differences are small near silence even when the musical phrases do not match. Limit the search to an acceptable rhythmic window and compare candidates by ear. A quiet seam that drops the beat is still a failed edit.

## Technical references

- [FFmpeg audio trimming filters](https://ffmpeg.org/ffmpeg-filters.html)

- [Python PCM wave files](https://docs.python.org/3/library/wave.html)

## Related guides

- [Two-pass FFmpeg loudnorm for Shorts and TikTok at −14 LUFS](https://soldierking04d.github.io/dev-creator-tools/guides/ffmpeg-loudnorm-14-lufs-shorts-tiktok.md)
- [How to test the first three seconds of a YouTube Short](https://soldierking04d.github.io/dev-creator-tools/guides/youtube-shorts-0-3s-hook-retention-formula.md)
- [Detect black frames and silence gaps together with FFmpeg](https://soldierking04d.github.io/dev-creator-tools/guides/ffmpeg-detect-black-frames-silence-gaps.md)
- [Batch burn word-level SRT subtitles with FFmpeg and libass](https://soldierking04d.github.io/dev-creator-tools/guides/batch-burn-word-level-srt-subtitles-ffmpeg.md)
