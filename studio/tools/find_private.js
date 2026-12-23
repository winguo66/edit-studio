// 隐私文字定位（macOS Vision OCR，系统自带）：一批帧里找邮箱 / 用户名 / 联系人等，输出每帧的框
// osascript -l JavaScript find_private.js <帧目录> <输出.json> <关键词1,关键词2…> [联系人关键词,…]
// 输出 {"0001.png": [[x, y, w, h, kind], …]}，坐标 0~1、左上角原点；kind = "text"（只框这个词）| "contact"（分享面板里的联系人，整排连头像都盖）
// 含 @ 的词（邮箱）整段框住
ObjC.import('Vision');
ObjC.import('CoreImage');
ObjC.import('Foundation');

function boxOf(c, line, a0, len) {
  const r = c.boundingBoxForRangeError($.NSMakeRange(a0, len), null);
  const b = r && !r.isNil() ? r.boundingBox : line;
  return [b.origin.x, 1 - b.origin.y - b.size.height, b.size.width, b.size.height];
}

function run(argv) {
  const [inDir, outFile, kw, ckw] = argv;
  const keys = kw.split(',').map((k) => k.trim().toLowerCase()).filter(Boolean);
  const ckeys = (ckw || '').split(',').map((k) => k.trim().toLowerCase()).filter(Boolean);
  const fm = $.NSFileManager.defaultManager;
  const files = ObjC.deepUnwrap(fm.contentsOfDirectoryAtPathError(inDir, null)).filter((f) => f.endsWith('.png')).sort();
  const out = {};
  files.forEach((f, i) => {
    const img = $.CIImage.imageWithContentsOfURL($.NSURL.fileURLWithPath(inDir + '/' + f));
    const found = [];
    for (const level of [0, 1]) {
      const req = $.VNRecognizeTextRequest.alloc.init;
      req.recognitionLevel = level;
      req.usesLanguageCorrection = false;
      req.minimumTextHeight = 0;
      if (level === 0) req.recognitionLanguages = $(['zh-Hans', 'en-US']);
      $.VNImageRequestHandler.alloc.initWithCIImageOptions(img, $({})).performRequestsError($([req]), null);
      const res = req.results;
      for (let k = 0; k < res.count; k++) {
        const ob = res.objectAtIndex(k);
        const cand = ob.topCandidates(1);
        if (!cand.count) continue;
        const c = cand.objectAtIndex(0);
        const s = ObjC.unwrap(c.string);
        const low = s.toLowerCase();
        const line = ob.boundingBox;
        // 邮箱：整段
        const re = /[\w.+-]*@[\w-]+(\.[\w-]+)*/g;
        let m;
        while ((m = re.exec(s))) if (m[0].length > 3) found.push([...boxOf(c, line, m.index, m[0].length), 'text']);
        for (const key of keys) {
          let at = low.indexOf(key);
          while (at >= 0) {
            found.push([...boxOf(c, line, at, key.length), 'text']);
            at = low.indexOf(key, at + key.length);
          }
        }
        for (const key of ckeys) if (low.includes(key)) found.push([line.origin.x, 1 - line.origin.y - line.size.height, line.size.width, line.size.height, 'contact']);
      }
    }
    out[f] = found.map((b) => b.map((v) => (typeof v === 'number' ? Math.round(v * 10000) / 10000 : v)));
    if (i % 25 === 0) console.log(`ocr ${i + 1}/${files.length}`);
  });
  $.NSString.alloc.initWithUTF8String(JSON.stringify(out)).writeToFileAtomicallyEncodingError(outFile, true, 4, null);
  return 'done';
}
