import {Easing, interpolate} from 'remotion';

// Xcode 下载 / App Store 更新版本 / 数据线连电脑和手机 / 手机上出现 App）。全部自己画的线稿图标，不用官方图标。
// 每一步一个场景：在那一步出现时淡入，下一步出现时淡出；场景内时间 lt = 从这一步出现算起的秒数。
const INK = '#1d1d1b', SUB = '#77736b', RED = '#c8372d', NAVY = '#2f5a85', BLUE = '#1f6fe0', GREEN = '#2f8f5b', CARD = '#fffdf8', LINE = 'rgba(29,29,27,0.16)';
const HEI = '"Source Han Sans SC", "PingFang SC", "Noto Sans SC", sans-serif';
const MONO = '"SF Mono", "Menlo", "JetBrains Mono", monospace';
const back = Easing.bezier(0.34, 1.56, 0.64, 1);
const cl = (v) => Math.max(0, Math.min(1, v));
const ramp = (t, a, d, e = Easing.out(Easing.cubic)) => e(cl((t - a) / d));

const Laptop = ({x, y, w = 300, screen}) => {
  const h = w * 0.62;
  return (
    <g transform={`translate(${x}, ${y})`}>
      <rect x={0} y={0} width={w} height={h} rx={16} fill={CARD} stroke={INK} strokeWidth={5} />
      <rect x={14} y={14} width={w - 28} height={h - 28} rx={6} fill="#eef1f5" />
      {screen}
      <path d={`M ${-28} ${h + 6} L ${w + 28} ${h + 6} L ${w + 6} ${h + 26} L ${-6} ${h + 26} Z`} fill={CARD} stroke={INK} strokeWidth={5} strokeLinejoin="round" />
    </g>
  );
};

const Phone = ({x, y, h = 300, screen}) => {
  const w = h * 0.5;
  return (
    <g transform={`translate(${x}, ${y})`}>
      <rect x={0} y={0} width={w} height={h} rx={26} fill={CARD} stroke={INK} strokeWidth={5} />
      <rect x={10} y={10} width={w - 20} height={h - 20} rx={18} fill="#eef1f5" />
      <rect x={w / 2 - 22} y={18} width={44} height={10} rx={5} fill={INK} />
      {screen}
    </g>
  );
};

// 锤子 + 蓝底（Xcode 风格，自己画的）
const XGlyph = ({x, y, s = 1}) => (
  <g transform={`translate(${x}, ${y}) scale(${s})`}>
    <rect x="-44" y="-44" width="88" height="88" rx="22" fill={BLUE} />
    <rect x="-44" y="-44" width="88" height="44" rx="22" fill="#3b8bf5" />
    <path d="M-20 20 L8 -8" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
    <path d="M0 -20 L16 -24 L26 -14 L20 0 Z" fill="#fff" />
  </g>
);

// 应用商店（购物袋 + 向下箭头，自己画的）
const StoreGlyph = ({x, y, s = 1}) => (
  <g transform={`translate(${x}, ${y}) scale(${s})`}>
    <rect x="-44" y="-44" width="88" height="88" rx="22" fill="#2a8cf0" />
    <path d="M-22 -8 L22 -8 L18 28 L-18 28 Z" fill="none" stroke="#fff" strokeWidth="6" strokeLinejoin="round" />
    <path d="M-10 -8 C-10 -26 10 -26 10 -8" fill="none" stroke="#fff" strokeWidth="6" />
    <path d="M0 2 L0 18 M-7 11 L0 18 L7 11" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
  </g>
);

const Check = ({x, y, k, r = 22, color = GREEN}) => (
  <g transform={`translate(${x}, ${y}) scale(${interpolate(k, [0, 0.6, 1], [0.3, 1.15, 1])})`} opacity={Math.min(1, k * 2)}>
    <circle r={r} fill={color} />
    <path d={`M${-r * 0.45} 0 L${-r * 0.1} ${r * 0.35} L${r * 0.5} ${-r * 0.35}`} fill="none" stroke="#fff" strokeWidth={r * 0.22} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="60" strokeDashoffset={60 * (1 - k)} />
  </g>
);

const Label = ({x, y, children, size = 38, color = INK, anchor = 'middle', weight = 900, font = HEI}) => (
  <text x={x} y={y} textAnchor={anchor} fontFamily={font} fontWeight={weight} fontSize={size} fill={color}>
    {children}
  </text>
);

// ① 下载 Xcode：图标弹出 → 进度条走满 → 打勾
const S1 = ({lt}) => {
  const pop = ramp(lt, 0, 0.5, back);
  const prog = ramp(lt, 0.5, 2.6, Easing.inOut(Easing.quad));
  const done = ramp(lt, 3.2, 0.4, back);
  const bob = Math.sin(lt * 7) * 6 * (1 - prog);
  return (
    <g>
      <g opacity={Math.min(1, pop * 2)}>
        <XGlyph x={260} y={230} s={1.5 * (0.6 + 0.4 * pop)} />
      </g>
      <path d={`M 260 ${80 + bob} L 260 ${120 + bob} M 244 ${106 + bob} L 260 ${122 + bob} L 276 ${106 + bob}`} fill="none" stroke={BLUE} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" opacity={(1 - done) * pop} />
      <Label x={430} y={190} anchor="start" size={52} color={INK}>Xcode</Label>
      <Label x={430} y={240} anchor="start" size={30} color={SUB} weight={700}>Mac 上的免费软件</Label>
      <rect x={430} y={280} width={420} height={22} rx={11} fill="#e6e1d6" />
      <rect x={430} y={280} width={420 * prog} height={22} rx={11} fill={BLUE} />
      <Label x={430} y={350} anchor="start" size={28} color={done > 0.5 ? GREEN : SUB} weight={700} font={MONO}>
        {done > 0.5 ? '已下载' : `下载中 ${Math.round(prog * 100)}%`}
      </Label>
      <Check x={820} y={190} k={done} r={30} />
    </g>
  );
};

// ② 确认版本：电脑、手机各一个「更新」→ 转圈 → 版本号一样，中间出等号
const S2 = ({lt}) => {
  const a = ramp(lt, 0, 0.45);
  const store = ramp(lt, 0.2, 0.5, back);
  const spinL = cl((lt - 0.9) / 1.6), spinR = cl((lt - 3.2) / 1.6);
  const okL = ramp(lt, 2.5, 0.4, back), okR = ramp(lt, 4.8, 0.4, back);
  const eq = ramp(lt, 5.3, 0.4);
  const ring = (cx, cy, k, ok) => (
    <g>
      <circle cx={cx} cy={cy} r={24} fill="none" stroke="#e6e1d6" strokeWidth={6} />
      <circle cx={cx} cy={cy} r={24} fill="none" stroke={BLUE} strokeWidth={6} strokeDasharray={151} strokeDashoffset={151 * (1 - k)} transform={`rotate(-90 ${cx} ${cy})`} opacity={1 - ok} />
      <Check x={cx} y={cy} k={ok} r={26} />
    </g>
  );
  return (
    <g opacity={a}>
      <g transform={`translate(0, ${(1 - a) * 20})`}>
        <Laptop x={70} y={110} w={300} screen={<XGlyph x={150} y={93} s={0.8} />} />
        <Phone x={660} y={70} h={330} screen={<XGlyph x={82} y={150} s={0.6} />} />
      </g>
      <g opacity={Math.min(1, store * 2)}>
        <StoreGlyph x={480} y={140} s={0.9 * (0.6 + 0.4 * store)} />
      </g>
      <Label x={480} y={240} size={28} color={SUB} weight={700}>App Store 更新</Label>
      {ring(220, 380, spinL, okL)}
      {ring(742, 440, spinR, okR)}
      <Label x={220} y={460} size={30} color={okL > 0.5 ? INK : SUB} weight={700} font={MONO}>{okL > 0.5 ? 'v26.3' : '更新中…'}</Label>
      <Label x={742} y={520} size={30} color={okR > 0.5 ? INK : SUB} weight={700} font={MONO}>{okR > 0.5 ? 'v26.3' : lt > 3.1 ? '更新中…' : '待更新'}</Label>
      <Label x={480} y={330} size={84} color={RED} weight={900} font={MONO}>{eq > 0 ? '=' : ''}</Label>
      <Label x={480} y={400} size={30} color={RED}>{eq > 0.5 ? '版本一致' : ''}</Label>
    </g>
  );
};

// ③ 数据线：电脑 ↔ 手机，线画出来 → 光点沿线流过去 → 手机上进度
const S3 = ({lt}) => {
  const a = ramp(lt, 0, 0.45);
  const draw = ramp(lt, 0.3, 0.9, Easing.inOut(Easing.quad));
  const flow = lt > 1.1 ? lt - 1.1 : 0;
  const prog = ramp(lt, 1.3, 3.6, Easing.inOut(Easing.quad));
  const cable = 'M 370 300 C 470 300, 470 470, 560 470 S 700 470, 735 420';
  return (
    <g opacity={a}>
      <Laptop x={70} y={120} w={300} screen={<Label x={150} y={110} size={30} color={SUB} font={MONO} weight={700}>Mac</Label>} />
      <Phone
        x={660} y={60} h={360}
        screen={
          <g>
            <rect x={20} y={200} width={140} height={14} rx={7} fill="#e0dbd0" />
            <rect x={20} y={200} width={140 * prog} height={14} rx={7} fill={GREEN} />
            <Label x={90} y={180} size={22} color={SUB} weight={700}>{prog >= 1 ? '安装完成' : '安装中'}</Label>
          </g>
        }
      />
      <path d={cable} fill="none" stroke={INK} strokeWidth={9} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} />
      {flow > 0 ? (
        <path d={cable} fill="none" stroke="#ffd400" strokeWidth={9} strokeLinecap="round" pathLength={100} strokeDasharray="3 9" strokeDashoffset={-flow * 40} opacity={prog < 1 ? 1 : 0.4} />
      ) : null}
      <rect x={362} y={290} width={20} height={20} rx={4} fill={INK} opacity={draw > 0 ? 1 : 0} />
      <Label x={510} y={560} size={34} color={INK}>数据线连接 · 传输中</Label>
      <Check x={830} y={70} k={ramp(lt, 5.0, 0.4, back)} r={28} />
    </g>
  );
};

// ④ 手机桌面上冒出 App 图标
const S4 = ({lt}) => {
  const a = ramp(lt, 0, 0.4);
  const pop = ramp(lt, 0.1, 0.5, back);
  const tap = ramp(lt, 1.2, 0.3);
  const grid = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) grid.push([30 + c * 62, 60 + r * 74]);
  return (
    <g opacity={a}>
      <Phone
        x={385} y={20} h={480}
        screen={
          <g>
            {grid.map(([gx, gy], i) =>
              i === 4 ? (
                <g key={i} transform={`translate(${gx + 24}, ${gy + 24}) scale(${pop * (1 - 0.08 * Math.sin(Math.PI * tap))})`} opacity={Math.min(1, pop * 2)}>
                  <rect x={-30} y={-30} width={60} height={60} rx={15} fill={GREEN} />
                  <circle r={17} fill="none" stroke="#fff" strokeWidth={5} />
                  <path d="M-8 0 L-2 6 L9 -6" fill="none" stroke="#fff" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
                </g>
              ) : (
                <rect key={i} x={gx} y={gy} width={48} height={48} rx={12} fill="#dcd7cc" />
              ),
            )}
            <text x={120} y={160} textAnchor="middle" fontFamily={HEI} fontWeight={700} fontSize={13} fill={INK} opacity={pop}>我的 App</text>
          </g>
        }
      />
      <Label x={180} y={250} size={46} color={INK}>手机上</Label>
      <Label x={180} y={310} size={46} color={GREEN}>就有了</Label>
      <Label x={790} y={290} size={30} color={SUB} weight={700}>点开就能用</Label>
    </g>
  );
};

const SCENES = [S1, S2, S3, S4];

export const StepIllus = ({t, starts, y = 1080, height = 600}) => (
  <div style={{position: 'absolute', left: 60, right: 60, top: y, height, borderRadius: 26, background: 'rgba(255,253,248,0.75)', border: `2px solid ${LINE}`, overflow: 'hidden', opacity: ramp(t, starts[0] - 0.1, 0.35)}}>
    <svg viewBox="0 0 960 600" width="100%" height="100%">
      {SCENES.map((S, i) => {
        if (starts[i] == null || t < starts[i]) return null;
        const next = starts[i + 1];
        const out = next != null ? ramp(t, next - 0.05, 0.3) : 0;
        if (out >= 1) return null;
        return (
          <g key={i} opacity={1 - out}>
            <S lt={t - starts[i]} />
          </g>
        );
      })}
    </svg>
  </div>
);
