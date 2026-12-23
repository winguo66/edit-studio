// 主体抠图（macOS Vision「拎出主体」，系统自带）：osascript -l JavaScript subject_mask.js <输入图> <输出遮罩.png>
// 和 person_mask.js 不同，这个能抠动物、雕塑、植物等任意主体（相册里长按拎出主体用的就是它）
ObjC.import('Vision');
ObjC.import('CoreImage');
ObjC.import('CoreGraphics');
ObjC.import('Foundation');
function run(argv) {
  const [input, output] = argv;
  const img = $.CIImage.imageWithContentsOfURL($.NSURL.fileURLWithPath(input));
  const req = $.VNGenerateForegroundInstanceMaskRequest.alloc.init;
  const h = $.VNImageRequestHandler.alloc.initWithCIImageOptions(img, $({}));
  const ok = h.performRequestsError($([req]), null);
  if (!ok || !req.results || Number(req.results.count) === 0) return 'no subject'; // 纯风景（没有突出的主角）时 Vision 找不到主体
  const obs = req.results.objectAtIndex(0);
  const buf = obs.generateScaledMaskForImageForInstancesFromRequestHandlerError(obs.allInstances, h, null);
  let m = $.CIImage.imageWithCVPixelBuffer(buf);
  const ctx = $.CIContext.contextWithOptions($());
  ctx.writePNGRepresentationOfImageToURLFormatColorSpaceOptionsError(m, $.NSURL.fileURLWithPath(output), $.kCIFormatRGBA8, $.CGColorSpaceCreateDeviceRGB(), $(), null);
  return `ok instances=${obs.allInstances.count}`;
}
