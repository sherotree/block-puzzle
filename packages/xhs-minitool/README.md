# 方块拼图折磨 — 小红书小工具

Live Demo: https://www.blockpuzzletorture.store/

[![Block Puzzle Torture](https://raw.githubusercontent.com/sherotree/block-puzzle/main/og.png)](https://www.blockpuzzletorture.store/)

简体中文版 **方块拼图折磨** 小红书小工具。玩法、3D 画面、动画和音效与网页版一致，界面为简体中文，适配小红书小工具容器（无外网、无内联脚本、ES2017 / WebView 61）。

本目录可直接打包上传。修改根目录网页游戏后，从仓库根目录重新同步再打 ZIP。

## 构建、校验与打包

在仓库根目录：

```bash
node tools/build-xhs-minitool.cjs --zip
```

或在本目录：

```bash
npm run sync    # 从根目录网页游戏同步并校验
npm run zip     # 同步、校验，并写出上传用 ZIP
npm run check   # 只校验已生成的包
```

产物：

- 可上传文件在本目录根下（`index.html` 为唯一入口）
- 上传用 ZIP：`packages/xhs-minitool/dist/block-puzzle-torture-xhs.zip`（已 gitignore）
- ZIP 根目录即为 `index.html`，不含 `README.md`、`package.json`、`dist/`

没有系统 `zip` 命令时，构建脚本会依次尝试 `python3 -m zipfile` 和纯 Node 打包。

## 上传到小红书创作服务平台

1. 打开 [小红书创作服务平台 · 小工具](https://creator.xiaohongshu.com/new/red-app)
2. 上传 `dist/block-puzzle-torture-xhs.zip`
3. **权限：无需勾选任何权限**（不使用相机、麦克风、定位、头像昵称、相册或排行榜）
4. 提交审核并在 App 内真机预览

小工具不能主动联网。包内已含全部脚本、贴图和钢琴采样，打开时无需外网。

## 容器说明

- 仅简体中文，无语言切换
- 经典 Dedicated Worker：`slice-worker.js`（旧客户端无 `Worker` 时自动回退到主线程切割）
- 进度写入小工具 Storage（客户端 9.46+）；明确更旧的客户端才使用 `localStorage`；版本未知时只保留在内存
- 不使用 `eval` / `new Function` / WASM / Service Worker / 外链 / Chrome 扩展 API

## 在线游玩

**网页版：** [https://www.blockpuzzletorture.store/](https://www.blockpuzzletorture.store/)
