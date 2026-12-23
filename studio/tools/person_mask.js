// 人像分割（macOS Vision，系统自带，不用下载模型、不用编译）
// osascript -l JavaScript person_mask.js <输入帧目录> <输出遮罩目录>   每张 png 输出同名遮罩（白 = 人）
ObjC.import('Vision');
ObjC.import('CoreImage');
ObjC.import('Foundation');
ObjC.import('CoreGraphics');
function run(argv) {
  const [inDir, outDir] = argv;
  const fm = $.NSFileManager.defaultManager;
  fm.createDirectoryAtPathWithIntermediateDirectoriesAttributesError(outDir, true, $(), null);
  const files = ObjC.deepUnwrap(fm.contentsOfDirectoryAtPathError(inDir, null)).filter((f) => f.endsWith('.png')).sort();
  const ctx = $.CIContext.contextWithOptions($());
  const cs = $.CGColorSpaceCreateDeviceRGB();
  const req = $.VNGeneratePersonSegmentationRequest.alloc.init;
  req.qualityLevel = 0; // accurate
  req.outputPixelFormat = 1278226488; // kCVPixelFormatType_OneComponent8
  files.forEach((f, i) => {
    const img = $.CIImage.imageWithContentsOfURL($.NSURL.fileURLWithPath(inDir + '/' + f));
    const h = $.VNImageRequestHandler.alloc.initWithCIImageOptions(img, $({}));
    h.performRequestsError($([req]), null);
    let m = $.CIImage.imageWithCVPixelBuffer(req.results.objectAtIndex(0).pixelBuffer);
    const sx = img.extent.size.width / m.extent.size.width;
    const sy = img.extent.size.height / m.extent.size.height;
    m = m.imageByApplyingTransform($.CGAffineTransformMakeScale(sx, sy));
    ctx.writePNGRepresentationOfImageToURLFormatColorSpaceOptionsError(m, $.NSURL.fileURLWithPath(outDir + '/' + f), $.kCIFormatRGBA8, cs, $(), null);
    if (i % 10 === 0) console.log(`mask ${i + 1}/${files.length}`);
  });
  return 'done';
}
