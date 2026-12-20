# Audit cut density in an AI-assisted product story

> Count real shot boundaries, locate rushed demonstrations and check whether viewers can follow the action, product evidence and disclosures.

[Test Your Own Video Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=ai-drama-commerce-pacing-cut-density-audit#video-preflight)

## Ask what the audience needs to see

A twenty-four-second vertical ad follows a stagehand trying to find a missing costume button. The story uses generated establishing shots and a filmed demonstration of a compartment organizer. In the rough cut, a fast sequence of drawers and worried faces gives way to a close-up of the product. The client likes the energy but cannot explain how the organizer kept the buttons separate.

Start with three questions for a first-time viewer. What went wrong backstage? Which action solved it? What did the camera actually show about the product? These questions give each shot a purpose. A reaction can make the deadline feel urgent. A continuous view of the latch can show how a compartment opens. A third angle of a hand moving toward the same drawer may contribute very little.

Separate fictional context from evidence about the actual item. If a generated insert shows a divider bending or a latch closing in a way the real product cannot reproduce, replace the insert with a genuine demonstration. A faster cut will only make the discrepancy harder to inspect.

## Count boundaries consistently

Watch the exported file once at normal speed. On a second pass mark the start of every new shot in seconds. Count a hard cut as one boundary and choose a consistent point, such as the midpoint, for each dissolve. Do not count the first frame as a cut. An animated caption over a continuous take deserves a separate annotation because it can compete for attention without changing the shot.

With thirteen shots in a twenty-four-second clip, twelve internal boundaries produce thirty cuts per minute. Mean shot length is twenty-four divided by thirteen, or about 1.85 seconds. The denominators differ because the video starts with a shot already on screen. Neither statistic tells you whether the important action received enough time.

The example groups boundaries into three eight-second windows using a half-open interval. A cut exactly at eight seconds belongs to the middle window. Replace the numbers with your own shot starts and set the duration to the end of the final shot.

```python
from statistics import mean, median

duration = 24.0
starts = [0, 3.1, 5.8, 8, 8.7, 9.2, 9.7, 10.8, 12.4, 14.9, 16, 19, 21.5]
if not starts or starts[0] != 0 or starts != sorted(set(starts)) or starts[-1] >= duration:
    raise ValueError("Use increasing shot starts from zero to before the end")
lengths = [b - a for a, b in zip(starts, starts[1:] + [duration])]
cuts = starts[1:]
print("Cuts/min", round(60 * len(cuts) / duration, 2))
print("Mean / median shot (s)", round(mean(lengths), 2), round(median(lengths), 2))
left = 0
while left < duration:
    right = min(left + 8, duration)
    print(left, right, "cuts", sum(left <= t < right for t in cuts))
    left = right
```

## Find the overloaded interval

The sample produces two cuts in the opening window, seven in the middle and three in the last. The middle section is where the stagehand opens the organizer, selects a button and closes the compartment. A single average would hide the fact that the audience has the most visual work to do precisely when it needs to inspect the mechanism.

Look at the half-second interval from 9.2 to 9.7 seconds. On the first pass the thumb covers the latch. The next angle starts after the lid is open. The missing information is the moment pressure releases the catch. Extending either obstructed shot adds time without revealing the mechanism. Replace both with an uninterrupted take that begins before contact and ends once the compartment is visibly open.

Keep an eye on the surrounding action. In the previous shot the stagehand holds a blue button in the left hand. In a generated reaction insert the button turns silver and moves to the right. That change can lead viewers to infer a second missing item. A reaction framed above the hands may preserve emotional continuity while the live demonstration carries the object through the scene.

## Audit the sound and text on separate passes

Listen without looking. Mark the word that names the latch and the audible click. Then play the clip silently and mark the first frame showing the lid moving. If the click precedes visible contact, viewers may associate it with a different action. Move it into sync with the filmed event. Keep a genuine mechanical sound where a dramatic effect could overstate the product’s construction.

Turn on the final captions and preview them at phone size. The middle section may now ask someone to read a product name, follow a finger and notice a tiny moving tab simultaneously. Move the product name earlier or delay secondary text until the selected button is visible. Retain clear commercial disclosures and any required AI labels. TikTok provides separate guidance for commercial relationships and AI-generated media. Check both when the same post involves both.

## Compare revisions by comprehension

Prepare a second cut with the same runtime. Borrow time from a redundant drawer search and give it to the continuous latch demonstration. Keep the music, offer and final card stable. Show each version to different people unfamiliar with the edit, then ask them to describe the mechanism without suggesting the answer. Record incorrect explanations alongside correct ones.

A viewer who describes a spring-loaded release when the real mechanism is a sliding catch has given you a useful revision note. Review the angle, the sound effect and the narration before adjusting the overall pace. If viewers describe the product correctly but lose track of the backstage problem, restore a brief view of the unfastened costume before the demonstration.

Save the shot timings and the answers with each cut. Use them to explain the editorial decision to the client. The defensible result is a clearer depiction of the action. Any claim about purchases needs separate evidence from actual audience behavior.

## Verification checklist

- Mark real shot changes separately from overlays, camera motion and generated continuity errors.
- Check whether the physical cause and effect are visible in a continuous product demonstration.
- Review the final audio, captions, commercial disclosures and AI labels on a phone.

[ShortForge AI Video Preflight & Hook Deconstructor · $29 Complete CLI](https://soldierking8.gumroad.com/l/ayazln?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=ai-drama-commerce-pacing-cut-density-audit)

## Frequently asked questions

### What is the ideal number of cuts per minute?

The useful density depends on the information in each shot. Compare similar sequences and test whether a new viewer can describe the action accurately.

### Can automated scene detection replace the timing pass?

Lighting flashes can trigger false boundaries and similar angles can conceal actual cuts. Use detection to propose timestamps, then confirm them against the exported sequence.

### Should I shorten the disclosure to keep the ending fast?

Preserve the required disclosure and make it readable. Recover time from repeated reactions or decorative transitions before shortening information viewers need to understand the promotion.

## Technical references

- [TikTok commercial content disclosures](https://support.tiktok.com/en/business-and-creator/creator-and-business-accounts/promoting-a-brand-product-or-service)

- [TikTok guidance on AI-generated content](https://support.tiktok.com/en/using-tiktok/creating-videos/ai-generated-content)

- [FFmpeg filter reference](https://ffmpeg.org/ffmpeg-filters.html)

## Related guides

- [Build a TikTok Shop caption safe zone overlay from actual screen captures](https://soldierking04d.github.io/dev-creator-tools/guides/tiktok-shop-caption-safe-zone-overlay.md)
- [Detect black frames and silence gaps together with FFmpeg](https://soldierking04d.github.io/dev-creator-tools/guides/ffmpeg-detect-black-frames-silence-gaps.md)
- [Animate a map with FFmpeg zoompan without jitter or a stretched coastline](https://soldierking04d.github.io/dev-creator-tools/guides/faceless-map-animation-ken-burns-ffmpeg.md)
- [TikTok shows zero views after a desktop upload. What can you verify?](https://soldierking04d.github.io/dev-creator-tools/guides/desktop-vpn-zero-views-tiktok-sandbox-fix.md)
- [Build an automated ffprobe preflight for short-video exports](https://soldierking04d.github.io/dev-creator-tools/guides/automated-ffprobe-preflight-qa-pipeline.md)
