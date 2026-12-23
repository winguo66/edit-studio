// 人脸框（macOS Vision 人脸检测，系统自带）
// osascript -l JavaScript face_detect.js <输入帧目录> <输出.json>
// 输出 {文件名: [{x, y, w, h, conf}]}，0~1、原点左上；没检测到 = []
// 第三个参数写 body：输出 {文件名: {faces: [...], bodies: [...]}}，bodies = 人体框（VNDetectHumanRectanglesRequest，背影 / 远景也能找到人）
ObjC.import('Vision');
ObjC.import('CoreImage');
ObjC.import('Foundation');
function run(argv) {
  const [inDir, outFile, mode] = argv;
  const fm = $.NSFileManager.defaultManager;
  const files = ObjC.deepUnwrap(fm.contentsOfDirectoryAtPathError(inDir, null)).filter((f) => /\.(png|jpg)$/.test(f)).sort();
  const out = {};
  files.forEach((f) => {
    const req = $.VNDetectFaceRectanglesRequest.alloc.init;
    const img = $.CIImage.imageWithContentsOfURL($.NSURL.fileURLWithPath(inDir + '/' + f));
    const h = $.VNImageRequestHandler.alloc.initWithCIImageOptions(img, $({}));
    h.performRequestsError($([req]), null);
    const res = req.results;
    const faces = [];
    for (let k = 0; k < (res.isNil() ? 0 : res.count); k++) {
      const o = res.objectAtIndex(k);
      const b = o.boundingBox;
      const r = (v) => Math.round(v * 1000) / 1000;
      faces.push({x: r(b.origin.x), y: r(1 - b.origin.y - b.size.height), w: r(b.size.width), h: r(b.size.height), conf: r(Number(o.confidence))});
    }
    if (mode !== 'body') { out[f] = faces; return; }
    const hreq = $.VNDetectHumanRectanglesRequest.alloc.init;
    try { hreq.upperBodyOnly = false; } catch (e) {}
    h.performRequestsError($([hreq]), null);
    const hr = hreq.results;
    const bodies = [];
    for (let k = 0; k < (hr.isNil() ? 0 : hr.count); k++) {
      const o = hr.objectAtIndex(k);
      const b = o.boundingBox;
      const r = (v) => Math.round(v * 1000) / 1000;
      bodies.push({x: r(b.origin.x), y: r(1 - b.origin.y - b.size.height), w: r(b.size.width), h: r(b.size.height), conf: r(Number(o.confidence))});
    }
    out[f] = {faces, bodies};
  });
  $(JSON.stringify(out)).writeToFileAtomicallyEncodingError(outFile, true, $.NSUTF8StringEncoding, null);
  return 'done ' + files.length;
}
