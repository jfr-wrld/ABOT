# Third-party data in ABOT

## Body and muscle shapes

`src/components/anatomy/bodyPaths.generated.ts` contains SVG path data from
[react-muscle-highlighter](https://github.com/soroojshehryar/react-muscle-highlighter) 1.2.0,
vendored by `scripts/vendor-muscle-paths.py`. Only the path data is used, not the component.

```
MIT License

Copyright (c) 2024 My Muscle Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Exercise data and images

The WebP files in `public/illustrations/` come from
[Open Exercise Illustrations v1.0.0](https://github.com/hitmanrepo/open-exercise-illustrations)
under [CC0 1.0](public/illustrations/LICENSE). The filenames combine the source exercise ID
and pose. The mapping in `src/data/exercise-illustrations.ts` uses stable ABOT IDs.
The source describes the illustrations as AI-generated and advises checking form before use.

[free-exercise-db](https://github.com/yuhonas/free-exercise-db) provides exercise data under
the Unlicense. ABOT still uses legacy photos from that project for unmatched exercises and
fallbacks, including thumbnails in `public/thumbs/`. The project's
[image rights discussion](https://github.com/yuhonas/free-exercise-db/issues/13)
remains relevant. The data license does not establish rights to the photos.

## ABOT Vision

MediaPipe Tasks Vision 1.5.0 (Google), Apache-2.0. The build copies LICENSE
and NOTICE to /vision/runtime/ along with the local WebAssembly runtime.
[Pose Landmarker Lite, float16 revision 1](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task)
is the unmodified Google model used for pose detection.
