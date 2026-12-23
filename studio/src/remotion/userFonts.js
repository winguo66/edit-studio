import {useState} from 'react';
import {continueRender, delayRender} from 'remotion';
import sourceHanBold from './fonts/SourceHanSansSC-Bold.otf';
import xinYiGuanHei from './fonts/XinYiGuanHei.ttf';
import shuHeiBold from './fonts/AlimamaShuHeiTi-Bold.ttf';
import houXianDai from './fonts/HouXianDai.otf'; // 文悦后现代体

// 用户自己的字体（~/Library/Fonts 复制到 remotion/fonts/）：按文件加载，不靠系统按名字去找，
// 保证工作台预览和导出用的是同一个字体文件。用的时候字体名写 UF_ 开头的这几个
const FILES = [
  ['UF_SourceHanSansSC', sourceHanBold, '700'],
  ['UF_XinYiGuanHei', xinYiGuanHei, '400'],
  ['UF_ShuHeiTi', shuHeiBold, '700'],
  ['UF_HouXianDai', houXianDai, '400'],
];

let ready = null;
const loadAll = () =>
  (ready ??= Promise.all(
    FILES.map(([family, url, weight]) => {
      const face = new FontFace(family, `url(${url})`, {weight});
      document.fonts.add(face);
      return face.load();
    }),
  ));

// 组件里调用：字体没加载完之前导出会等着（delayRender），预览先用后备字体
export const useUserFonts = () => {
  useState(() => {
    const handle = delayRender('加载用户字体');
    loadAll()
      .catch((e) => console.warn('用户字体加载失败', e))
      .finally(() => continueRender(handle));
    return handle;
  });
};
