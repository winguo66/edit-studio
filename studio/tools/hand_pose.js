// 手部关键点（macOS Vision 手势识别，系统自带，不用下载模型、不用编译）
// osascript -l JavaScript hand_pose.js <输入帧目录> <输出.json>
// 每张 png 一项：[{side: 'L'|'R'|'?', conf, tip, thumb, wrist, palm}]，坐标是 0~1、原点左上（和 CSS 一样）；没检测到手 = []
ObjC.import('Vision');
ObjC.import('CoreImage');
ObjC.import('Foundation');
function run(argv) {
  const [inDir, outFile] = argv;
  const fm = $.NSFileManager.defaultManager;
  const files = ObjC.deepUnwrap(fm.contentsOfDirectoryAtPathError(inDir, null)).filter((f) => f.endsWith('.png')).sort();
  const req = $.VNDetectHumanHandPoseRequest.alloc.init;
  req.maximumHandCount = 2;
  // JXA 拿不到 VNHumanHandPoseObservationJointName… 这些常量，直接用它们的原始值（o.availableJointNames 能列出来）
  const J = {tip: 'VNHLKITIP', thumb: 'VNHLKTTIP', wrist: 'VNHLKWRI', palm: 'VNHLKMMCP'};
  const out = files.map((f, i) => {
    const img = $.CIImage.imageWithContentsOfURL($.NSURL.fileURLWithPath(inDir + '/' + f));
    const h = $.VNImageRequestHandler.alloc.initWithCIImageOptions(img, $({}));
    h.performRequestsError($([req]), null);
    const res = req.results;
    const hands = [];
    for (let k = 0; k < (res.isNil() ? 0 : res.count); k++) {
      const o = res.objectAtIndex(k);
      const c = Number(o.chirality); // JXA 返回的是字符串 '-1' / '1'
      const hand = {side: c === -1 ? 'L' : c === 1 ? 'R' : '?', conf: Math.round(Number(o.confidence) * 100) / 100};
      for (const [key, name] of Object.entries(J)) {
        const p = o.recognizedPointForJointNameError($(name), null);
        // Vision 的原点在左下，换成左上（JXA 读不到点的 confidence，总是 0，所以不按它过滤）
        hand[key] = p.isNil() ? null : [Math.round(p.location.x * 1000) / 1000, Math.round((1 - p.location.y) * 1000) / 1000];
      }
      hands.push(hand);
    }
    if (i % 30 === 0) console.log(`hand ${i + 1}/${files.length}`);
    return hands;
  });
  $(JSON.stringify(out)).writeToFileAtomicallyEncodingError(outFile, true, $.NSUTF8StringEncoding, null);
  return 'done';
}
