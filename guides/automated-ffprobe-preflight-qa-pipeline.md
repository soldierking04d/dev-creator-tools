# Build an automated ffprobe preflight for short-video exports

> Turn a delivery brief into a Python batch check with stream inspection, full decoding, structured results and explicit failure cases.

[Test Your Own Video Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=automated-ffprobe-preflight-qa-pipeline#video-preflight)

## Write a delivery brief a script can test

An editor delivers a folder of narrated language lessons every Friday. Last week one lesson arrived without narration, another had a square cover image where the picture should have been, and a third froze just before the answer. All three filenames ended in MP4. A helpful preflight needs to detect different kinds of failure and tell the editor which file needs attention.

For this example the team accepts one ordinary H.264 video stream, one AAC audio stream and a positive container duration no longer than sixty seconds. It requires a stored portrait raster with square pixels and no rotation. Attached artwork does not count as the lesson video. The team handles subtitles in a separate review. These rules belong to this particular handoff. A bilingual archive with multiple soundtracks needs a different brief.

Decide what the script should say when information is missing. Here, an unknown duration or unspecified pixel aspect ratio sends the lesson to review. A successful result means the file passed these technical checks. It still needs a human to listen to the language and confirm the answer.

## Inspect the container and decode the program

ffprobe can describe streams and container fields without playing every frame. Its JSON output is easier to handle than a formatted terminal listing. In the example, the program separates audio and video streams, excludes attached pictures from the picture count and checks the display rotation when present. It looks at stored width and height only after establishing that the delivery expects an upright raster.

A second process asks FFmpeg to decode the selected picture and audio into a null output. This reads the program without creating another media file. The error policy stops the run on reported errors, and a timeout prevents one stuck file from holding the entire batch indefinitely. Some damaged files can still decode through error concealment, so keep a visual review of the ending.

Save the example as preflight.py and run it with Python 3 and one or more trusted local filenames as arguments. Install both command-line programs first. Use a folder of completed exports. A partially written file can produce a misleading failure while the editor is still rendering.

```python
import json, math, subprocess, sys
from pathlib import Path

def run(args):
    return subprocess.run(args, capture_output=True, check=True,
                          text=True, timeout=120)

def inspect(path):
    stage = "probe"
    try:
        data = json.loads(run(["ffprobe", "-v", "error", "-show_streams",
                               "-show_format", "-of", "json", str(path)]).stdout)
        streams = data.get("streams", [])
        video = [s for s in streams if s.get("codec_type") == "video"
                 and not s.get("disposition", {}).get("attached_pic")]
        audio = [s for s in streams if s.get("codec_type") == "audio"]
        issues = []
        if len(video) != 1:
            issues.append("video_count")
        if len(audio) != 1:
            issues.append("audio_count")
        if issues:
            return issues
        v, a = video[0], audio[0]
        if v.get("codec_name") != "h264" or a.get("codec_name") != "aac":
            issues.append("codec")
        if not 0 < v.get("width", 0) < v.get("height", 0):
            issues.append("portrait")
        if v.get("sample_aspect_ratio") != "1:1":
            issues.append("pixel_aspect")
        rotations = [v.get("tags", {}).get("rotate", 0)]
        rotations += [s.get("rotation", 0) for s in v.get("side_data_list", [])]
        if any(float(r) % 360 for r in rotations):
            issues.append("rotation")
        duration = float(data.get("format", {}).get("duration", "nan"))
        if not math.isfinite(duration) or not 0 < duration <= 60:
            issues.append("duration")
        stage = "decode"
        run(["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-i", str(path),
             "-map", f"0:{v['index']}", "-map", f"0:{a['index']}", "-f", "null", "-"])
        return issues
    except subprocess.TimeoutExpired:
        return [stage + "_timeout"]
    except subprocess.CalledProcessError:
        return [stage + "_error"]
    except OSError:
        return [stage + "_tool_error"]
    except (ValueError, KeyError, TypeError):
        return ["invalid_metadata"]

if len(sys.argv) < 2:
    sys.exit("Usage: python3 preflight.py lesson.mp4 [more files]")
failed = False
for arg in sys.argv[1:]:
    path = Path(arg).absolute()
    issues = inspect(path) if path.is_file() else ["missing_file"]
    print(json.dumps({"file": path.name, "issues": issues}))
    failed |= bool(issues)
sys.exit(int(failed))
```

## Read each result as an assignment

Suppose the batch contains greeting.mp4, numbers.mp4 and directions.mp4. The first returns an empty issue list. The second reports an audio count problem, so the editor checks whether the narration bus was routed to the master. The third passes stream inspection but fails during decoding. Play the last few seconds of the original timeline and compare the delivered file with the export at the source. A truncated transfer and a broken source clip require different repairs.

The script deliberately prints the basename and short reason codes. Full probe reports can contain working titles, comments and other material inappropriate for a shared log. If two folders contain files with identical names, assign unique job identifiers before collecting the reports centrally. Keep detailed diagnostics in a restricted workspace and run the failed command interactively there when you need the exact decoder message.

The process exits with a nonzero status if any file needs attention. A scheduler can use that result to hold the batch for review. The script never replaces, deletes or publishes a file. A corrected version should go through the same checks as the original.

## Test the checker with deliberate failures

Keep a small collection of fixtures with known outcomes. Start with a good portrait lesson. Make a separate copy containing only its video track and expect an audio count issue. Supply a plain text file with an MP4 extension and expect a probe error. Include a landscape clip carrying rotation information to verify that the stored-raster rule catches it even if a phone displays it upright.

A file with silent AAC audio should pass the stream count test. That result exposes the limits of the policy. If silent lessons are a recurring problem, add a separately calibrated loudness or silence analysis step. A language lesson might intentionally leave five seconds for the learner to answer. Flagging every pause would quickly train the editor to ignore the warnings.

Test tool availability and time limits as well. A missing executable is an environment problem. A timeout might indicate a slow storage device or an unreasonable processing budget. Keep those outcomes distinguishable from a media file that FFmpeg explicitly rejected.

## Close the gap between decoding and delivery

After the batch passes, have a reviewer play the opening instruction, a mid-lesson question and the final answer on the intended device. Check subtitle timing, visible accents and whether the narration actually matches the on-screen vocabulary. Verify that the opening thumbnail and the selected lesson agree. A fully decodable export of yesterday’s lesson can satisfy every technical rule above.

When the team changes the delivery specification, version the rules and rerun the fixture collection. Document which previously acceptable files should now fail and why. Keep a small sample of passed lessons in the human review queue so you can discover blind spots before they reach a classroom. The most useful new check often comes from a concrete mistake that escaped the previous version.

## Verification checklist

- Confirm the stream, display and duration rules against the actual delivery brief.
- Run a known good clip, a missing-audio sample and an unreadable file before enabling batch checks.
- Review the words, subtitles and final answer on the playback device even after a clean decode.

[ShortForge AI Video Preflight & Hook Deconstructor · $29 Complete CLI](https://soldierking8.gumroad.com/l/ayazln?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=automated-ffprobe-preflight-qa-pipeline)

## Frequently asked questions

### Why run FFmpeg after ffprobe succeeds?

A readable container can describe a damaged stream. Decoding the selected tracks exercises much more of the file and can reveal failures near the end.

### Can I process hundreds of lessons in parallel?

Measure disk throughput and decoding cost with a small batch first. Use a bounded worker pool and watch for timeouts under load before increasing concurrency.

### Does an empty issue list guarantee the narration is audible?

The audio stream may contain silence, the wrong language or an unusable mix. Add an appropriate signal check and retain a listening pass for meaning and pronunciation.

## Technical references

- [ffprobe options and output formats](https://ffmpeg.org/ffprobe.html)

- [FFmpeg stream selection, metadata and error handling](https://ffmpeg.org/ffmpeg.html)

- [FFmpeg filter reference](https://ffmpeg.org/ffmpeg-filters.html)

## Related guides

- [Fix Instagram Reels audio drift from variable frame rate footage](https://soldierking04d.github.io/dev-creator-tools/guides/instagram-reels-vfr-audio-desync-ffmpeg.md)
- [Detect black frames and silence gaps together with FFmpeg](https://soldierking04d.github.io/dev-creator-tools/guides/ffmpeg-detect-black-frames-silence-gaps.md)
- [Batch burn word-level SRT subtitles with FFmpeg and libass](https://soldierking04d.github.io/dev-creator-tools/guides/batch-burn-word-level-srt-subtitles-ffmpeg.md)
- [Audit cut density in an AI-assisted product story](https://soldierking04d.github.io/dev-creator-tools/guides/ai-drama-commerce-pacing-cut-density-audit.md)
