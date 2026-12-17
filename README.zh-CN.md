# Terminator

[![Deploy to GitHub Pages](https://github.com/Sanjeever/terminator/actions/workflows/pages.yml/badge.svg)](https://github.com/Sanjeever/terminator/actions/workflows/pages.yml)

[在线版本](https://sanjeever.github.io/terminator/) · [English](README.md)

一件展示地球上昼与夜分界线的实时图集。

![深色主题下的 Terminator，展示横跨亚洲与澳大利亚的晨昏线](docs/preview-dark.png)

*浅色主题预览：[docs/preview-light.png](docs/preview-light.png)*

可直接访问[在线版本](https://sanjeever.github.io/terminator/)，或在本地构建后用较新的浏览器打开 `dist/index.html`。

## 功能

- 在可交互的正交投影地球上实时绘制晨昏线，并显示海岸线、国界、回归线、极圈与夜间城市灯光。
- 可从 533 个地点中选择任意一处，查看当地时间、太阳高度、日出、日落、太阳中天、昼长、各级曙暮光与月相。
- 拖动地球下方的两条滑轨，可在当地一天与今天前后半年之间移动；地球、天文年历与昼长曲线同步变化。
- 在各种浏览器缩放比例下尽量保持一屏展示：宽高不低于 640 × 350 CSS 像素的横屏视口按高度分档压缩；屏幕更大时居中显示带边框的仪器。
- 支持英文与简体中文，以及跟随系统、浅色、深色三种外观。偏好保存在当前浏览器中。
- 所有计算都在本机完成，不需要账户，不发起网络请求，不收集数据。

## 运行

```sh
pnpm install
pnpm dev        # 开发服务器
pnpm verify     # 代码检查、单元测试与生产构建
pnpm build      # 在 dist/index.html 生成单文件产物
pnpm prepare-data  # 可选：重新下载 Natural Earth 与 GeoNames 数据并生成 src/data
```

`prepare-data` 需要网络访问与 `unzip`。生成后的 `src/data` 文件已提交，因此运行应用与测试时不需要重新下载。

## 操作

- 拖动地球，或聚焦后使用方向键转动；点击城市光点即可选中。双击或按 `Home` 回到所选地点。
- 地球下方的两条时间滑轨基于原生范围输入：可点击、拖动，或使用方向键、`Home` 与 `End`。
- 顶部时钟显示的不是此刻时，点击“回到此刻”恢复实时视图。

## 精度

太阳与月亮位置由浏览器按 NOAA 太阳公式与 Meeus 第 47 章计算。在测试用例中，日出、日落、曙暮光与月出月落时刻与 PyEphem 的差异约在半分钟以内，位置差异在百分之几度以内。时间采用各地 IANA 时区，自动包含夏令时。数值对应地点中心，并假定海平面地平线与标准大气折射。

## 发布方式

每次推送到 `main` 都会依次运行代码检查、测试和生产构建，再由 `.github/workflows/pages.yml` 将单文件产物部署到 GitHub Pages。

## 数据与字体

- 海岸线、湖泊与国界：[Natural Earth](https://www.naturalearthdata.com/)，1:50m。
- 地名、坐标与时区：[GeoNames](https://www.geonames.org/)，采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 许可。
- 字体：Geist、Geist Mono 与 Instrument Serif，经 Fontsource 分发（SIL Open Font License）。
