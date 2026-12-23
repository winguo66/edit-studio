import {aiOrbit} from './AiOrbit.jsx';
import {avatar} from './Avatar.jsx';
import {sourceCredit} from './SourceCredit.jsx';
import {headlineZh} from './HeadlineZh.jsx';
import {backdrop} from './Backdrop.jsx';
import {badge} from './Badge.jsx';
import {bigTitle} from './BigTitle.jsx';
import {broll} from './BRoll.jsx';
import {compareSplit} from './CompareSplit.jsx';
import {stickerCollage} from './StickerCollage.jsx';
import {cutoutLayer} from './CutoutLayer.jsx';
import {cutoutScene} from './CutoutScene.jsx';
import {filmBurn} from './FilmBurn.jsx';
import {flankTitle} from './FlankTitle.jsx';
import {highlightBox} from './HighlightBox.jsx';
import {iris} from './Iris.jsx';
import {labelTag} from './LabelTag.jsx';
import {medallions} from './Medallions.jsx';
import {numberCard} from './NumberCard.jsx';
import {placeholder} from './Placeholder.jsx';
import {posterTitle} from './PosterTitle.jsx';
import {coverTitle} from './CoverTitle.jsx';
import {textCard} from './TextCard.jsx';
import {plaque} from './Plaque.jsx';
import {profilePage} from './ProfilePage.jsx';
import {quoteBar} from './QuoteBar.jsx';
import {rankCards} from './RankCards.jsx';
import {screenFocus} from './ScreenFocus.jsx';
import {screenMagnify} from './ScreenMagnify.jsx';
import {mosaic} from './Mosaic.jsx';
import {blurBox} from './BlurBox.jsx';
import {agentSwarm} from './AgentSwarm.jsx';
import {articleZh} from './ArticleZh.jsx';
import {stamp} from './Stamp.jsx';
import {titleCard} from './TitleCard.jsx';
import {chapterGold} from './ChapterGold.jsx';
import {vlogText} from './VlogText.jsx';
import {vlogDefine, vlogDoodle, vlogFrameCanvas, vlogIconChain, vlogBuddy, vlogPlaneText} from './VlogDraw.jsx';
import {trendChart} from './TrendChart.jsx';
import {limeTitle, limeData, limePage} from './Lime.jsx';
import {jjPage} from './JJPage.jsx';
import {markovChain} from './MarkovChain.jsx';
import {qzCapsule, qzChapter, qzTags, qzCallout, qzGlowText, qzShrinkList} from './Neon.jsx';
import {holoPanel, holoRibbon, holoTips} from './Holo.jsx';
import {glowTitle} from './GlowTitle.jsx';
import {tzPage} from './GraphPage.jsx';
import {logoFlip} from './LogoFlip.jsx';
import {techCards} from './TechCards.jsx';
import {techTimeline} from './TechTimeline.jsx';
import {techChapter} from './TechChapter.jsx';
import {techList, techQuote, techSteps, techGrid, techWrongRight, techPeople} from './TechPages.jsx';
import {techHandwrite, techTyping, techCheckbox, techComments, techVoice, techSourceTag, techLinkBelow, techLabel, techToast} from './TechOverlays2.jsx';
import {techBooks, techScreenshot, techVersus, techCompareLight, techVideoCard} from './TechPages2.jsx';
import {goldTags, verticalVerse, goldQuote, dualWindow} from './GoldTags.jsx';
import {introCard} from './IntroCard.jsx';
import {starNote} from './StarNote.jsx';
import {techSpotlight, techHighlighter, techFastForward, techKinetic, techBubble, techCallout, techIconPop, techDefine, techNameTag} from './TechOverlays.jsx';

// 动效注册表：新增动效 = 写一个组件 + 在这里登记 {label, desc, component, duration, defaults, schema}
// 组件收到的 props：params, durationInFrames, project, mediaBase, overlay
export const EFFECTS = {
  flankTitle,
  titleCard,
  chapterGold,
  numberCard,
  medallions,
  plaque,
  quoteBar,
  highlightBox,
  labelTag,
  profilePage,
  avatar,
  broll,
  compareSplit,
  iris,
  filmBurn,
  placeholder,
  trendChart,
  limeTitle,
  limeData,
  limePage,
  jjPage,
  markovChain,
  tzPage,
  qzCapsule,
  qzChapter,
  qzTags,
  qzCallout,
  qzGlowText,
  qzShrinkList,
  holoPanel,
  holoRibbon,
  holoTips,
  cutoutScene,
  stickerCollage,
  cutoutLayer,
  aiOrbit,
  rankCards,
  screenFocus,
  screenMagnify,
  mosaic,
  blurBox,
  agentSwarm,
  articleZh,
  stamp,
  vlogText,
  vlogDefine,
  vlogDoodle,
  vlogFrameCanvas,
  vlogIconChain,
  vlogBuddy,
  vlogPlaneText,
  posterTitle,
  coverTitle,
  textCard,
  badge,
  backdrop,
  bigTitle,
  glowTitle,
  logoFlip,
  techCards,
  techTimeline,
  techChapter,
  techList,
  techQuote,
  techSteps,
  techGrid,
  techWrongRight,
  techPeople,
  techSpotlight,
  techHighlighter,
  techFastForward,
  techKinetic,
  techBubble,
  techCallout,
  techIconPop,
  techDefine,
  techNameTag,
  introCard,
  starNote,
  techHandwrite,
  techTyping,
  techCheckbox,
  techComments,
  techVoice,
  techSourceTag,
  sourceCredit,
  headlineZh,
  techLinkBelow,
  techLabel,
  techToast,
  techBooks,
  techScreenshot,
  techVersus,
  techCompareLight,
  techVideoCard,
  goldTags,
  verticalVerse,
  goldQuote,
  dualWindow,
};
