// Remotion 导出入口（scripts/render.mjs 打包这个文件）
import {Composition, registerRoot} from 'remotion';
import {Main} from './Main.jsx';
import {projectDuration} from './timeline.js';

const Root = () => (
  <Composition
    id="Main"
    component={Main}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={30}
    defaultProps={{project: null}}
    calculateMetadata={({props}) => {
      const m = props.project.meta;
      return {width: m.width, height: m.height, fps: m.fps, durationInFrames: Math.round(projectDuration(props.project) * m.fps)};
    }}
  />
);

registerRoot(Root);
