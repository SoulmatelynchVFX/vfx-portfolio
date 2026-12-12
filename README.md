# Seal Wang · 个人网站

这是我的个人网站，用来整理视觉特效作品、技术练习和个人介绍。

除了制作 VFX，我也在开发和维护这个网站。从作品怎么呈现，到视频播放、页面过渡和粒子交互，我把想尝试的东西放进实际页面里，再随着使用慢慢调整。这个仓库记录的就是网站本身的实现。

## 网站里有什么

首页以 Showreel 开场，接着是个人介绍、作品画廊和联系方式。作品按项目与练习分类，点击后可以查看视频、说明和使用的技术。

视觉上采用深色背景与玻璃质感，让界面与作品的风格连贯。视频播放器、首屏粒子和滚动过渡也都在这个仓库里维护。

## 实现

网站使用 Next.js 14、React 18 和 TypeScript，样式用 Tailwind CSS。页面动画由 Framer Motion 配合 Lenis 实现，首屏粒子使用 Canvas，视频播放基于原生 `<video>`。

内容与界面分开维护：更新作品时主要修改数据文件，调整展示方式时再改对应组件。

## 目录结构

```
vfx-portfolio/
├── app/
│   ├── layout.tsx        # 全局布局 + SEO 元数据
│   ├── page.tsx          # 首页：Hero + 个人介绍 + 画廊 + 联系 + 页脚
│   └── globals.css       # 全局样式 / 动画 / 滚动条
├── components/
│   ├── Hero.tsx          # 全屏自动循环背景视频 + 居中姓名（SVG 玻璃字）
│   ├── HeroParticles.tsx # 首屏背景粒子场（视频播放后启动）
│   ├── About.tsx         # 个人介绍页（头像 / 简介 / 能力图谱 / 技能）
│   ├── Contact.tsx       # 合作联系区
│   ├── Gallery.tsx       # 分类过滤 + 网格 + Lightbox 状态管理
│   ├── FilterBar.tsx     # 分类标签（移动端可横滑）
│   ├── ProjectCard.tsx   # 缩略图卡片（封面懒加载 + hover 静音预览）
│   ├── Lightbox.tsx      # 沉浸式弹窗播放器 + 技术栈说明区
│   ├── VideoPlayer.tsx   # 自定义播放器（进度条 / 静音 / 键盘控制 / 全屏）
│   └── SmoothScroll.tsx  # Lenis 平滑滚动 + 锚点接管
├── lib/
│   └── lenis.ts          # Lenis 单例（供 Lightbox stop/start）
├── data/
│   ├── site.ts           # 个人信息 / 联系方式 / 首页视频
│   └── projects.ts       # 作品数据（标题、分类、描述、技术栈）
├── types.ts              # Project / Category 类型定义
└── public/
    ├── avatars/          # 个人头像
    ├── cursors/          # 自定义光标
    ├── posters/          # 封面图
    └── videos/           # 视频素材
```

## 本地预览

```bash
npm install
npm run dev        # http://localhost:3000
```

## 内容维护

新增或更新作品时，将视频和封面放进 `public/videos/`、`public/posters/`，再更新 `data/projects.ts` 中的条目。个人介绍和首页素材入口集中在 `data/site.ts`。


视频加载中会显示状态提示，加载失败时可选择“重试播放”。重试后键盘焦点回到播放器，便于继续用空格、方向键或 Tab 操作。
