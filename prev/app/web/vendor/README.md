# Vendored code

`three/` is three.js **0.188.0** from the npm registry (MIT, `three/LICENSE`). The package `three-0.188.0.tgz` had the
registry's integrity `sha512-GaivmqgAanchd5Jcw3qV2BY6HwWjkJsYDIuG7MHFNAiVFqrJJjgUtZR+wfCNNIfoWb7pFGcI5nywzfeyvCamYg==`.
From `build/`: `three.module.js`, `three.core.js`. From `examples/jsm/`: the rest. Loaded only when a 3D model is shown.
The only change: the files from `examples/jsm/` import `'../three.module.js'` instead of `'three'` (the page's CSP allows no import map).
To update: take the same files from a newer package, run
`sed -i "s#^} from 'three';#} from '../three.module.js';#" three/{controls,loaders,utils}/*.js`, and write the sums again.

SHA-256 (`sha256sum -c` from this folder):

```
8b378ebe60e2fe500158cb0ac71cb5e8b7d92953c2abcc63a0eb90499653b5bc  three/LICENSE
30a86b3cd836c905b9ad65f4d460568e875dd7625bfdf31f9aaab47eecbfc5d3  three/controls/OrbitControls.js
acaaa49c5635f6dc53f8c0c0574dc8a64ea36118c37f2bf71104315a201f6316  three/loaders/GLTFLoader.js
f0244d3c2623e2547df97b190cff6c5e639df2c45e4cd51288585861a614fd90  three/loaders/OBJLoader.js
319e88198321782ea1beb1f9d916e6c1a00489e894925b1aa01baba3155bec35  three/loaders/STLLoader.js
d1b39908842386771ba74ea324af1e0e9778f9c3667a95fb2e4bef07038519a7  three/three.core.js
39285d39d35cc2200d6f702a4ecdd72289ee905fdc47efee823b3b254221e25d  three/three.module.js
60b42dc4fbee5fba9fd05e3812b98af5ea49fa9fc9c525f8886c5abfff37c460  three/utils/BufferGeometryUtils.js
6ed06893a413aea61b6031867cb145a2e6f79b92a4f70f5cb24b403c262e9308  three/utils/SkeletonUtils.js
```
