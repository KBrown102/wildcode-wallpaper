/**
 * 主题自带背景素材：由 Vite 打进渲染产物，文件名对应 shared/theme.ts 里的 backdrop 字段。
 * 新增主题时在这里补一行 import 即可。
 */
import rock from './themes/assets/rock.jpg';
import sea from './themes/assets/sea.jpg';
import pine from './themes/assets/pine.jpg';
import sand from './themes/assets/sand.jpg';
import paper from './themes/assets/paper.jpg';

export const THEME_BACKDROPS: Record<string, string> = {
  'rock.jpg': rock,
  'sea.jpg': sea,
  'pine.jpg': pine,
  'sand.jpg': sand,
  'paper.jpg': paper,
};
