import {Component} from 'react';
import {Vid} from './Vid.jsx';
import {Easing, AbsoluteFill, Audio, Img, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {EFFECTS} from './effects/index.js';
import {assetSrc, videoRange} from './effects/media.js';
import {Subtitles} from './Subtitles.jsx';
import {layoutClips, toFrames} from './timeline.js';
import {camAt, camRect, camStyle} from './camera.js';
import {StarField} from './StarField.jsx';
import {PHONE_LOOK} from './phoneLook.js';

// 背景音乐：project.music = {src(项目内路径), from(从音乐第几秒开始用), volume, fadeIn, fadeOut}，铺满整条片子，首尾淡入淡出
// bed = project.bedGain：音乐 + 音效整体增益（人声已经顶到峰值上限时，用压低垫底声音的办法让人声突出）
const Music = ({music, mediaBase, bed, mg}) => {
  const {fps, durationInFrames} = useVideoConfig();
  const fi = Math.max(1, (music.fadeIn ?? 1) * fps);
  const fo = Math.max(1, (music.fadeOut ?? 2) * fps);
  return (
    <Audio
      src={mediaBase ? `${mediaBase}/${music.src}` : staticFile(music.src)}
      trimBefore={toFrames(music.from ?? 0, fps)}
      volume={(f) => (music.volume ?? 1) * (bed ?? 1) * (mg ?? 1) * Math.min(1, f / fi, (durationInFrames - f) / fo)}
    />
  );
};

// 分段背景音乐：project.musicCues = [{src, at(成片第几秒开始), dur, from(从音乐第几秒开始用), volume, fadeIn, fadeOut}]
// 比如开场一首、进入第一点换一首；每段自己淡入淡出（单首铺满整条片子仍然用 project.music）
const MusicCue = ({cue, mediaBase, bed, mg}) => {
  const {fps} = useVideoConfig();
  const n = Math.max(1, Math.round(cue.dur * fps));
  const fi = Math.max(1, (cue.fadeIn ?? 1) * fps);
  const fo = Math.max(1, (cue.fadeOut ?? 1.5) * fps);
  return (
    <Audio
      src={mediaBase ? `${mediaBase}/${cue.src}` : staticFile(cue.src)}
      trimBefore={toFrames(cue.from ?? 0, fps)}
      volume={(f) => (cue.volume ?? 0.15) * (bed ?? 1) * (mg ?? 1) * Math.max(0, Math.min(1, f / fi, (n - f) / fo))}
    />
  );
};

// 盖住整个口播画面的动效类型（B roll 轨上显示的那些），切换时前一段多留几帧压底
const COVER_TYPES = new Set(['broll', 'chapterGold', 'goldTags', 'profilePage', 'cutoutScene', 'stickerCollage', 'screenFocus', 'backdrop', 'compareSplit', 'qzChapter', 'qzShrinkList']);

// 用户拉的淡入淡出（秒）→ 每帧的系数
export const userFade = (c, D, fps) => {
  const fi = (c.fadeIn ?? 0) * fps;
  const fo = (c.fadeOut ?? 0) * fps;
  return (f) => Math.max(0, Math.min(1, fi > 0 ? f / fi : 1, fo > 0 ? (D - f) / fo : 1));
};

// 分离出来的音频（project.audioClips：{src, in, out, at, volume, fadeIn, fadeOut, voice}）：右键视频片段「分离音频」生成
const AudioClip = ({a, mediaBase, project}) => {
  const {fps} = useVideoConfig();
  const D = Math.max(1, toFrames(a.at + (a.out - a.in), fps) - toFrames(a.at, fps));
  const uf = userFade(a, D, fps);
  const g = (a.volume ?? 1) * (a.voice ? project.voiceGain ?? 1 : 1);
  return (
    <Audio
      src={mediaBase ? `${mediaBase}/${a.src}` : staticFile(a.src)}
      trimBefore={toFrames(a.in, fps)}
      trimAfter={toFrames(a.out, fps)}
      volume={(f) => (project.muted ? 0 : g * uf(f) * Math.min(1, (f + 1) / 3, (D - f) / 3))}
    />
  );
};



const ClipView = ({clip, asset, project, durationInFrames, fps, mediaBase, muted, hideVideo, contIn, contOut, covers, start}) => {
  const frame = useCurrentFrame();
  const {width: W, height: H} = useVideoConfig();
  // 横屏素材（录屏）的镜头：按源素材时间取 cam 关键帧，见 camera.js
  const view = camAt(clip.cam, clip.in + frame / fps);
  // clip.bg：横屏素材放在纯色底上（整宽显示 + 推镜），不用星空底
  const rect = view ? camRect(view, asset.width ?? 1920, asset.height ?? 1080, W, H, !!clip.bg) : null;
  // 镜头框用 transform 画（camera.js 的 camStyle），不逐帧改 left/top/width，否则慢推镜会抖
  const camSt0 = view ? camStyle(view, camAt(clip.cam, clip.in), asset.width ?? 1920, asset.height ?? 1080, W, H, !!clip.bg) : null;
  // clip.phone：竖屏手机录屏完整放在纯色底上，加圆角 + 软阴影，看着像一块手机屏
  const camSt = camSt0 && clip.phone ? {...camSt0, ...PHONE_LOOK} : camSt0;
  // 推镜用二次方缓出（快起慢收），不用线性：线性放大看着假
  // clip.zoomPart = {s0, z, f0, f1}：这段是同一个推镜被切成几段中的一段（build-edit 按停顿切开的），
  // 整个推镜只缓出一次，这段只取其中 f0~f1 那一截；不然每段各自从快到慢一次，看着就是在来回晃。
  // 用户在工作台里改过这段的缩放（scale/zoomTo 和记下的不一样）就按手改的值走
  const zp = clip.zoomPart;
  const zpOk = zp && Math.abs((clip.scale ?? 1) - zp.s) < 1e-3 && Math.abs((clip.zoomTo ?? clip.scale ?? 1) - zp.zt) < 1e-3;
  const prog = Math.min(1, Math.max(0, frame / Math.max(1, durationInFrames - 1)));
  const scale = zpOk
    ? zp.s0 + (zp.z - zp.s0) * Easing.out(Easing.quad)(zp.f0 + (zp.f1 - zp.f0) * prog)
    : interpolate(frame, [0, Math.max(1, durationInFrames - 1)], [clip.scale ?? 1, clip.zoomTo ?? clip.scale ?? 1], {
        easing: Easing.out(Easing.quad),
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
  // 每个切点前后 2 帧淡入淡出，避免「咔」声；口播（主讲人素材）另乘 project.voiceGain（人声单独加减，音乐 / 音效 / 原声不动）
  const gain = asset.kind === 'video' || clip.voice ? (project.voiceGain ?? 1) : 1;
  // 声音和前 / 后一段是连着的（同一条人声、出点 = 下一段的入点，比如一句话按行拆成几段画面）就不淡：
  // 不然每个行界都会把说到一半的声音压到 0 再抬回来，听着「嘚」一下
  // clip.fadeIn / fadeOut（秒）：时间线上片段音量线左右的圆点拖出来的淡入淡出
  const uf = userFade(clip, durationInFrames, fps);
  const volume = (f) => (muted ? 0 : (clip.volume ?? 1) * gain * uf(f) * Math.min(1, contIn ? 1 : (f + 1) / 3, contOut ? 1 : (durationInFrames - f) / 3));
  // 工作台里用切好的小片段（预先下载到内存），导出用原地址；trim 跟着换算
  // 素材的取帧范围按这个片段在时间线上占的帧数算（+1 帧余量），不按 clip.out 另外取整：
  // 两边分别取整会差 1 帧，序列最后一帧要的素材帧落在范围外，导出来就是一帧黑
  const speed = clip.speed ?? 1; // 画面变速（声音另取时才用：画面按这句原来的时长配速，手势跟着话走）
  const {src: vsrc, ...trim} = videoRange(project, asset, mediaBase, clip.in, clip.in + ((durationInFrames + 1) / fps) * speed, fps);
  const rate = speed !== 1 ? {playbackRate: speed} : {};
  // 人声轨单独处理过（asset.voice，scripts/voice-proc.mjs）：画面静音，声音从人声轨取，预览 / 导出都一样
  // clip.voice = {asset, in, out}：声音从另一条素材取（比如重录的人声配旧画面，build-edit 按文稿的 pic 映射生成）
  const vAsset = clip.voice ? project.assets[clip.voice.asset] : null;
  const vRel = vAsset ? (vAsset.voice ?? vAsset.proxy) : asset.voice;
  const url = (rel) => (mediaBase ? `${mediaBase}/${rel}` : staticFile(rel));
  const voiceSrc = vRel ? url(vRel) : null;
  const vIn = clip.voice ? clip.voice.in : clip.in;
  const vOut = clip.voice ? clip.voice.out : clip.out;
  // project.voiceTracks = [{id, asset, file, label, muted}]：同一段话的几种处理 / 几台设备各一条轨，时间线上可以静音 / 独听；
  // 开着的都播（一般只开一条）。别的设备录的那条按 assets.<asset>.syncTo.offset 平移
  const tracks = clip.voice && project.voiceTracks?.length ? project.voiceTracks.filter((t) => t.enabled !== false && !t.muted) : null;
  const split = !!tracks || !!voiceSrc || (!mediaBase && asset.master);
  const silentClip = (clip.volume ?? 1) === 0; // 音量 0 的片段（句尾补的静音、留白）根本不挂声音元素，别去 12 分钟的文件里跳
  // 分轨导出时不属于这一轨的片段（muted）一个声音元素都不挂：只靠 volume 回调返回 0 不保险，插入的原声曾经漏进人声 wav
  const splitAudio = silentClip || muted
    ? null
    : tracks
      ? tracks.map((t) => {
          const sync = project.assets[t.asset]?.syncTo;
          const off = t.asset === clip.voice.asset ? 0 : sync?.asset === clip.voice.asset ? sync.offset : 0;
          // pauseWhenBuffering：没跳到位之前先等，别放一段没声音的（每个片段都是新的 <audio> 元素在 280 秒的人声轨里跳）
          // t.gain：这条人声轨的整体增益（工作台点轨道名 → 属性面板的 dB 滑杆）
          return <Audio key={t.id} src={url(t.file)} trimBefore={toFrames(vIn + off, fps)} trimAfter={toFrames(vOut + off, fps)} volume={(f) => volume(f) * (t.gain ?? 1)} pauseWhenBuffering />;
        })
      : split
        ? <Audio src={voiceSrc ?? staticFile(asset.proxy)} trimBefore={toFrames(vIn, fps)} trimAfter={toFrames(vOut, fps)} volume={volume} />
        : null;
  // 导出时被不透明的全屏 B roll 完全盖住的帧（covers，见 Main 里的 opaqueCovers）：不解码口播画面，只出口播声音
  // 
  if (covers?.length && (split || !clip.speed)) {
    const tt = (start ?? 0) + frame / fps;
    if (covers.some(([a, b]) => tt >= a && tt <= b)) return <AbsoluteFill>{voiceSrc || tracks ? splitAudio : <Audio src={assetSrc(asset, mediaBase, true)} {...trim} volume={volume} />}</AbsoluteFill>;
  }
  // 主轨只当声音用（project.hideMainVideo）：画面是干净的星空背景板，讲什么画面由上面的 B roll / 推进放什么，不会从边上透出旧录屏
  if (hideVideo)
    return (
      <AbsoluteFill>
        <StarField />
        {voiceSrc ? splitAudio : <Audio src={mediaBase ? vsrc : assetSrc(asset, mediaBase, true)} {...trim} volume={volume} />}
      </AbsoluteFill>
    );
  // 横屏素材进竖屏（clip.fit = 'blurFill'）：前景完整显示横画面放在中间，背景用同一段画面放大 + 模糊 + 压暗铺满上下
  // 选了 blurFill 就不看 cam
  // clip.crop = {l, r, t, b}（0~1，可选）：前景横画面四边裁掉一点，剩下的放大回整宽。片方水印 / 时间码默认不裁，用「局部模糊」动效层盖
  if (clip.fit === 'blurFill') {
    const {l: cl = 0, r: cr = 0, t: ct = 0, b: cb = 0} = clip.crop || {};
    const ck = 1 / Math.max(0.2, 1 - cl - cr);
    // 素材自己带黑边：clip.crop 裁掉黑边后，模糊底也只取裁剪后的那块画面放大铺满，
    // 不然模糊底拿整帧来铺，上下还是黑的。要知道素材宽高（asset.width / height），没有就照旧整帧铺
    const fgFit = {width: '100%', transform: clip.crop ? `scale(${ck}) translate(${((cr - cl) / 2) * 100}%, ${((cb - ct) / 2) * 100}%)` : undefined};
    const inset = clip.crop ? `inset(${ct * 100}% ${cr * 100}% ${cb * 100}% ${cl * 100}%)` : undefined;
    const bandH = clip.crop && asset.width && asset.height ? (1 - ct - cb) * W * ck * (asset.height / asset.width) : 0;
    const kb = bandH > 0 ? Math.max(1, H / bandH) * 1.15 : 0;
    return (
      <AbsoluteFill>
        <AbsoluteFill style={{overflow: 'hidden'}}>
          {kb ? (
            <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', transform: `scale(${kb})`}}>
              <div style={fgFit}>
                <Vid
                  mediaBase={mediaBase}
                  project={project}
                  src={vsrc}
                  {...trim}
                  {...rate}
                  muted
                  style={{width: '100%', height: 'auto', display: 'block', clipPath: inset, filter: `blur(${project.exportNoBlur ? 0 : (clip.blur ?? 40) / kb}px) brightness(0.55)`}}
                  pauseWhenBuffering
                />
              </div>
            </AbsoluteFill>
          ) : (
          <Vid
            mediaBase={mediaBase}
            project={project}
            src={vsrc}
            {...trim}
            {...rate}
            muted
            style={{width: '100%', height: '100%', objectFit: 'cover', transform: 'scale(1.15)', filter: `blur(${project.exportNoBlur ? 0 : (clip.blur ?? 40)}px) brightness(0.55)`}}
            pauseWhenBuffering
          />
          )}
        </AbsoluteFill>
        {/* 横画面默认往上挪 5%，给下方字幕留位置 */}
        <AbsoluteFill style={{transform: `translate(${clip.x ?? 0}%, ${clip.y ?? -5}%) scale(${scale})`, alignItems: 'center', justifyContent: 'center'}}>
          <div style={{width: '100%', transform: clip.crop ? `scale(${ck}) translate(${((cr - cl) / 2) * 100}%, ${((cb - ct) / 2) * 100}%)` : undefined, filter: 'drop-shadow(0 20px 40px rgba(0,0,0,0.6))'}}>
            <Vid
              mediaBase={mediaBase}
              project={project}
              src={vsrc}
              {...trim}
              {...rate}
              {...(split || muted ? {muted: true} : {volume})}
              style={{width: '100%', height: 'auto', display: 'block', clipPath: clip.crop ? `inset(${ct * 100}% ${cr * 100}% ${cb * 100}% ${cl * 100}%)` : undefined, boxShadow: clip.crop ? undefined : '0 20px 60px rgba(0,0,0,0.6)'}}
              pauseWhenBuffering
            />
          </div>
        </AbsoluteFill>
        {splitAudio}
      </AbsoluteFill>
    );
  }
  // 照片 / 截图（asset.image：一张静态图）直接用 <Img> 画，不用 <video>：视频层在推镜时会被浏览器取整像素，播放时一抖一抖
  // 
  if (asset.image)
    return (
      <AbsoluteFill style={{transform: `translate(${clip.x ?? 0}%, ${clip.y ?? 0}%) scale(${scale})`}}>
        <Img src={url(asset.image)} style={rect ? camSt : {width: '100%', height: '100%', objectFit: 'cover'}} />
        {splitAudio}
      </AbsoluteFill>
    );
  return (
    <AbsoluteFill style={{transform: `translate(${clip.x ?? 0}%, ${clip.y ?? 0}%) scale(${scale})`}}>
      {rect ? (clip.bg ? <AbsoluteFill style={{background: clip.bg}} /> : <StarField />) : null}
      <Vid
        mediaBase={mediaBase}
        project={project}
        src={vsrc}
        {...trim}
        {...rate}
        {...(split || muted ? {muted: true} : {volume})}
        style={rect ? camSt : {width: '100%', height: '100%', objectFit: 'cover'}}
        pauseWhenBuffering
      />
      {splitAudio}
    </AbsoluteFill>
  );
};

// 文字动效压在亮的画面（录屏的白色界面）上时，在它后面压一层暗：params.scrim = 不透明度（0~1），scrimArea = top / full
// 跟着动效淡入淡出（0.3 秒）
const Scrim = ({amount, area, total}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const k = Math.min(1, frame / (0.3 * fps), (total - frame) / (0.3 * fps));
  const bg =
    area === 'full'
      ? `rgba(0,0,0,${amount})`
      : `linear-gradient(180deg, rgba(0,0,0,${amount}) 0%, rgba(0,0,0,${amount * 0.85}) 26%, rgba(0,0,0,0) 46%)`;
  return <AbsoluteFill style={{background: bg, opacity: Math.max(0, k)}} />;
};

// 工作台预览里，单个动效出错只让它自己消失（左上角留一个小红条），视频和其他动效照常播放，
// 不会整个播放器黑屏（AI 改动效代码改到一半时常见）。代码改好后 React 热更新会自动重试；
// 参数变了（resetKey）也重试。导出时不拦：有错就让导出失败，不能悄悄少一个动效。
class Safe extends Component {
  state = {error: null, key: null};
  static getDerivedStateFromProps(props, state) {
    return props.resetKey !== state.key ? {error: null, key: props.resetKey} : null;
  }
  componentDidCatch(error) {
    if (this.props.preview) console.warn(`动效「${this.props.label}」出错，预览里先隐藏：`, error);
  }
  static getDerivedStateFromError(error) {
    return {error};
  }
  render() {
    if (!this.state.error) return this.props.children;
    if (!this.props.preview) throw this.state.error;
    return (
      <div style={{position: 'absolute', left: 16, top: 16, padding: '6px 12px', borderRadius: 6, background: 'rgba(200,40,40,0.85)', color: '#fff', font: '600 26px sans-serif'}}>
        ⚠ {this.props.label} 出错（修改中）
      </div>
    );
  }
}

const Grade = ({grade}) => {
  const t = grade.temperature ?? 0;
  return (
    <>
      {t !== 0 && (
        <AbsoluteFill
          style={{background: t > 0 ? '#ff9a3c' : '#3c8cff', opacity: Math.abs(t) * 0.35, mixBlendMode: 'soft-light'}}
        />
      )}
      {grade.vignette > 0 && (
        <AbsoluteFill
          style={{background: `radial-gradient(ellipse at center, transparent 45%, rgba(0,0,0,${grade.vignette}) 100%)`}}
        />
      )}
    </>
  );
};

// mediaBase：工作台预览时素材的 URL 前缀；导出时为空，走 staticFile（项目目录即 public 目录）
// 分层导出（给剪映用，scripts/export-layers.mjs）：project.renderLayer =
//   'base'：画面底层（素材、B roll、推进、卡牌这些「画面」，不含文字动效和字幕，不出声音）
//   'fx'  ：透明动效层（只有文字类动效，背景透明，配合 ProRes 4444 带 alpha 导出）
export const FX_TEXT_TYPES = ['flankTitle', 'titleCard', 'numberCard', 'medallions', 'plaque', 'quoteBar', 'highlightBox', 'labelTag', 'badge', 'bigTitle', 'stamp', 'vlogText', 'posterTitle'];
export const Main = ({project, mediaBase}) => {
  const {fps} = project.meta;
  const g = project.grade;
  const layer = project.renderLayer;
  // project.fxIds = ['G01_0', …]：只画这几个动效
  const keep = (o) => (project.fxIds ? project.fxIds.includes(o.id) : layer === 'fx' ? FX_TEXT_TYPES.includes(o.type) : layer === 'base' ? !FX_TEXT_TYPES.includes(o.type) : true);
  const overlays = [...project.overlays].filter(keep).sort((a, b) => (a.track ?? 0) - (b.track ?? 0));
  const mainClips = layoutClips(project);
  // 不透明、铺满画面、没有入场退场动画的 B roll 区间（两头各留 0.1 秒不算）：导出时这段不解码口播画面
  const opaqueCovers = mediaBase || layer
    ? null
    : overlays
        .filter((o) => o.type === 'broll' && !o.hidden && ['cover', 'blurFill'].includes(o.params?.fit ?? 'cover'))
        .map((o) => [o.start + 0.1, o.start + o.duration - 0.1])
        .filter(([a, b]) => b - a > 0.3);
  if (layer === 'fx')
    return (
      <AbsoluteFill>
        {overlays.map((o) => {
          const fx = EFFECTS[o.type];
          const d = toFrames(o.start + o.duration, fps) - toFrames(o.start, fps); // 先算首尾帧再相减：相邻两段严丝合缝，不会因为分别取整漏出一帧
          if (!fx || o.hidden || d <= 0) return null;
          const Comp = fx.component;
          return (
            <Sequence key={o.id} from={toFrames(o.start, fps)} durationInFrames={d}>
              {o.params?.scrim ? <Scrim amount={o.params.scrim} area={o.params.scrimArea ?? 'top'} total={d} /> : null}
              <Comp params={{...fx.defaults, ...o.params}} durationInFrames={d} project={project} mediaBase={mediaBase} overlay={o} />
            </Sequence>
          );
        })}
      </AbsoluteFill>
    );
  return (
    <AbsoluteFill style={{background: '#000'}}>
      {/* 分轨导出（render.mjs --stems）：renderStem = 'bed' 只出音乐 + 音效，'voice' 只出口播人声，'orig' 只出插入的原声 */}
      {project.music?.src && !project.music.muted && (!project.renderStem || project.renderStem === 'bed') ? <Music music={project.music} mediaBase={mediaBase} bed={project.bedGain} mg={project.musicGain} /> : null}
      {(project.musicCues ?? []).filter((c) => !c.muted && (!project.renderStem || project.renderStem === 'bed')).map((c, i) => (
        <Sequence key={c.id ?? i} from={toFrames(c.at, fps)} durationInFrames={Math.max(1, toFrames(c.dur, fps))}>
          <MusicCue cue={c} mediaBase={mediaBase} bed={project.bedGain} mg={project.musicGain} />
        </Sequence>
      ))}
      {(project.audioClips ?? []).filter((a) => !a.muted && (!project.renderStem || project.renderStem === (a.voice ? 'voice' : 'orig'))).map((a) => (
        <Sequence key={a.id} from={toFrames(a.at, fps)} durationInFrames={Math.max(1, toFrames(a.at + (a.out - a.in), fps) - toFrames(a.at, fps))} premountFor={fps}>
          <AudioClip a={a} mediaBase={mediaBase} project={project} />
        </Sequence>
      ))}
      {/* 音效：project.sfx = [{id, src, at(成片秒), dur, from(从音效第几秒开始，拉左头裁剪), volume}]，文稿里按句子 / 动效定位，build-edit 换算成成片时间 */}
      {!project.sfxMuted && (!project.renderStem || project.renderStem === 'bed') &&
        (project.sfx ?? []).filter((x) => !x.hidden).map((x) => (
          <Sequence key={x.id} from={toFrames(x.at, fps)} durationInFrames={toFrames(x.dur ?? 2, fps)}>
            <Audio src={mediaBase ? `${mediaBase}/${x.src}` : staticFile(x.src)} trimBefore={toFrames(x.from ?? 0, fps)} volume={(x.volume ?? 1) * (project.bedGain ?? 1) * (project.sfxGain ?? 1)} />
          </Sequence>
        ))}
      <AbsoluteFill style={{filter: `brightness(${g.brightness}) contrast(${g.contrast}) saturate(${g.saturate})`}}>
        {(() => {
          // 和相邻片段的声音连着（同一条声音、首尾相接）：切点处不淡入淡出
          const cont = (a, b) => !!(a && b && (a.volume ?? 1) > 0 && (b.volume ?? 1) > 0 && ((a.voice && b.voice) ? a.voice.asset === b.voice.asset && Math.abs(a.voice.out - b.voice.in) < 0.002 : !a.voice && !b.voice && a.asset === b.asset && Math.abs(a.out - b.in) < 0.002 && (a.speed ?? 1) === (b.speed ?? 1)));
          // 工作台预览：声音连续的几段（同一条人声、首尾相接）合成一个 <Audio> 元素播，不按片段切开。
          // 每段一个元素时，切点处前一个元素还没停、后一个已经从同一位置开播，切点那半个字会放两遍。
          // 导出的声音不走这里（audio-mix.mjs 按剪辑表直接混），所以只在预览合并。
          const runs = [];
          mainClips.forEach((c, i) => {
            const last = runs[runs.length - 1];
            if (last && last.end === i - 1 && cont(mainClips[i - 1], c) && c.voice && mainClips[last.start].voice) last.end = i;
            else runs.push({start: i, end: i});
          });
          const merged = new Set();
          const mergedAudio = [];
          if (mediaBase && !project.voiceTracks?.length && !project.renderStem) {
            for (const r of runs) {
              if (r.end === r.start) continue;
              const first = mainClips[r.start];
              const last = mainClips[r.end];
              const va = project.assets[first.voice.asset];
              const rel = va?.voice ?? va?.proxy;
              if (!rel) continue;
              for (let i = r.start; i <= r.end; i++) merged.add(i);
              const f0 = toFrames(first.start, fps);
              const D = toFrames(last.start + last.duration, fps) - f0;
              // 每段自己的音量 / 用户淡入淡出（时间线上拖的圆点）也要算进去：按帧找到落在哪一段
              const segs = [];
              for (let i = r.start; i <= r.end; i++) {
                const c = mainClips[i];
                const a = toFrames(c.start, fps) - f0;
                const b = toFrames(c.start + c.duration, fps) - f0;
                segs.push([a, b, (c.volume ?? 1), userFade(c, b - a, fps)]);
              }
              const at = (f) => segs.find(([a, b]) => f >= a && f < b) ?? segs[segs.length - 1];
              const vol = (f) => {
                if (project.muted) return 0;
                const [a, , v, uf] = at(f);
                return v * (project.voiceGain ?? 1) * uf(f - a) * Math.min(1, (f + 1) / 3, (D - f) / 3);
              };
              mergedAudio.push(
                <Sequence key={`va_${first.id}`} from={f0} durationInFrames={D} premountFor={fps}>
                  <Audio src={`${mediaBase}/${rel}`} trimBefore={toFrames(first.voice.in, fps)} trimAfter={toFrames(last.voice.out, fps)} volume={vol} />
                </Sequence>,
              );
            }
          }
          return [
            ...mergedAudio,
            ...mainClips.map((c, i, all) => {
              const d = toFrames(c.start + c.duration, fps) - toFrames(c.start, fps); // 片段之间首尾相接，不漏帧
              if (d <= 0) return null;
              return (
                <Sequence key={c.id} from={toFrames(c.start, fps)} durationInFrames={d} premountFor={fps}>
                  <Safe preview={!!mediaBase} label="视频片段" resetKey={JSON.stringify([c, project.assets[c.asset]])}>
                    <ClipView clip={c} asset={project.assets[c.asset]} project={project} durationInFrames={d} fps={fps} mediaBase={mediaBase} muted={merged.has(i) || project.muted || (project.renderStem && project.renderStem !== (project.assets[c.asset]?.kind === 'video' || c.voice ? 'voice' : 'orig'))} hideVideo={project.hideMainVideo} contIn={cont(all[i - 1], c)} contOut={cont(c, all[i + 1])} covers={opaqueCovers} start={c.start} />
                  </Safe>
                </Sequence>
              );
            }),
          ];
        })()}
        <Grade grade={g} />
      </AbsoluteFill>
      {overlays.map((o, oi) => {
        const fx = EFFECTS[o.type];
        let d = toFrames(o.start + o.duration, fps) - toFrames(o.start, fps); // 先算首尾帧再相减：相邻两段严丝合缝，不会因为分别取整漏出一帧
        if (!fx || o.hidden || d <= 0) return null;
        // 两段盖住口播的画面首尾相接时，前一段多留 8 帧压在后一段底下：工作台里后一段的 <video> 还没画出第一帧的那一两帧，
        // 露出来的是前一段的画面而不是口播。后一段画出来就把它盖住了。
        // 后一段如果是主轨上插入的原声片段就不延（延了会盖住原声的开头）。
        if (COVER_TYPES.has(o.type)) {
          const end = o.start + o.duration;
          const nextCover = overlays.some((p, pi) => pi > oi && !p.hidden && COVER_TYPES.has(p.type) && Math.abs(p.start - end) < 0.02);
          const nextInsert = mainClips.some((c) => c.asset !== project.clips[0]?.asset && Math.abs(c.start - end) < 0.3 && c.start >= end - 0.02);
          if (nextCover && !nextInsert) d += 8;
        }
        const Comp = fx.component;
        return (
          <Sequence key={o.id} from={toFrames(o.start, fps)} durationInFrames={d} premountFor={fps}>
            {o.params?.scrim ? <Scrim amount={o.params.scrim} area={o.params.scrimArea ?? 'top'} total={d} /> : null}
            <Safe preview={!!mediaBase} label={fx.label ?? o.type} resetKey={JSON.stringify(o)}>
              <Comp params={{...fx.defaults, ...o.params}} durationInFrames={d} project={project} mediaBase={mediaBase} overlay={o} />
            </Safe>
          </Sequence>
        );
      })}
      {project.subtitles.enabled !== false && !layer && (
        <Safe preview={!!mediaBase} label="字幕" resetKey={JSON.stringify(project.subtitles)}>
        <Subtitles
          subtitles={project.subtitles}
          // 标题卡等动效出现期间隐藏字幕
          hidden={project.overlays
            .filter((o) => !o.hidden && ({...EFFECTS[o.type]?.defaults, ...o.params}).hideSubtitles)
            .map((o) => [o.start, o.start + o.duration])}
          // 动效参数里写了 subtitleY 的，在它出现期间字幕挪到这个高度（距底部 %），比如卡片占满中间时把字幕放到最下面
          moved={project.overlays
            .filter((o) => !o.hidden && o.params?.subtitleY != null)
            .map((o) => [o.start, o.start + o.duration, o.params.subtitleY])}
        />
        </Safe>
      )}
    </AbsoluteFill>
  );
};
