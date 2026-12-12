# 星球破坏者 · Planet Killer

[在 GitHub Pages 上开始游戏](https://deepshawn.github.io/planet-killer/)

旋转星球，追踪移动的金色弱点，击穿地表。连续命中会增加伤害，击碎速度越快，获得的星币越多。回到武器库更换装备，或在技能面板升级连击、暴击和自动僚机。

## 3.1 · 从浅坑到贯穿

- **按住星球上的同一处**。每次命中都会剥落岩层，产生碎片、热光和撞击声。关卡和无尽模式会在连击数旁显示这条路径的穿深。基础装备对准球心通常约 5 次命中可以打通，暴击、装备和落点会影响结果。继续攻击会扩大洞口。按住攻击键或空格会每 6 发换一个目标。
- **查看出口**。从星球外侧开始拖动，或双指平移、按住鼠标右键拖动。斜着看可以看见内壁，沿通道看可以直接看到星空。点击加减键之间的翻面按钮，会对准最近一次贯穿的另一端。安卓兼容模式的翻面按钮在左上角。
- **调整反馈**。设置里的「震动反馈」控制画面震动和设备支持的触感反馈。可以单独关闭音效。安卓兼容模式可在主界面切换音效和震动。
- **地形的保留范围**。同一颗星球上，旋转、缩放、暂停和更换装备都会保留坑洞。换星球、重新开局或退出后重置。星核守卫中拦截的是无人机，拦截成功不会破坏星球。

## 怎么玩

| 模式 | 目标与操作 |
| --- | --- |
| 关卡模式 | 按住星球、攻击键或空格持续攻击。瞄准金色弱点可造成双倍伤害。每击碎一颗星球就保存下一关。 |
| 无尽挑战 | 从 45 秒开始，每击碎一颗星球增加 5 秒。倒计时归零后结算最高波数。 |
| 星核守卫 | 坚持 60 秒。点击红色无人机进行拦截。长按拦截键可以自动拦截，手动点击速度更快、奖励更高。 |
| 人机对决 | 30 秒内与 AI 比拼累计伤害。追踪弱点能拉开分差。 |
| 双人对决 | 两人分别连续点按屏幕左右的 P1 和 P2 按钮。电脑上可用鼠标和空格键，或 A 和 L 键。两人使用相同的伤害与冷却规则。 |

主界面可拖动星球旋转，用左右箭头选择起始星球。双指捏合、鼠标滚轮及对局内的加减键可以缩放视角。打开面板、按 Esc 或切至后台都会暂停对局。安卓返回键会优先关闭面板或暂停。

游戏包含 20 个星球、70 件装备、32 项技能和 88 个成就。达成成就后，在成就页领取星币。

## 存档

- 进度保存在当前浏览器或安卓应用的本地存储，两端独立。清除站点数据或卸载应用会移除对应进度。
- 网页版首次运行会读取同源的旧版 `planet_destroyer_v2`，迁移等级、经验、积分、装备槽位、技能等级、已领取成就及统计。星币取整，经验按新升级门槛适配。新版键名为 `planet-killer.3`，保留旧键。装备名称、技能效果和价格已重新设计。
- 关卡保存到最近通过的星球。重新启动后从当前关卡开始，限时对局不会跨重启续跑。

## 开发与测试

使用 Node.js 22.18 或更新版本。运行下列命令启动本地开发服务，默认地址为 `http://127.0.0.1:3000/`。

```sh
npm ci
npm run dev
```

```sh
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

若系统已有 Chromium，可跳过浏览器安装。测试脚本会查找 `/usr/bin/chromium`，也可通过 `CHROMIUM_PATH` 指定。端到端测试在本地的 `/planet-killer/` 子路径运行，覆盖六种窗口尺寸、五种模式、升级、存档、暂停、双人触控、WebGL 2 和软件渲染。测试直接读取画布像素，检查挖坑、贯穿、暂停恢复、翻面和侧向遮挡。

## GitHub Pages

本仓库使用 GitHub Pages 的分支发布，来源为 `main` 根目录。修改 TypeScript 后运行 `npm run build`，同时提交生成的 `game.js` 和源码。资源使用相对路径，生产环境无需 CDN。构建也会生成独立的 `dist/`，可部署到其他静态服务器。请使用 HTTP 服务加载，浏览器可能限制 `file://` 下的纹理访问。

回退时用 `git revert` 撤销对应发布提交并推送，保留完整历史。重写前的版本为 [ad4bb18](https://github.com/DeepShawn/planet-killer/tree/ad4bb18)。

## 安卓

使用 JDK 17 或 21、Android SDK Platform 35、Build Tools 35.0.0，配置 `ANDROID_HOME` 或 `android/local.properties`。在仓库根目录执行以下命令。

```sh
npm ci
npm run android
```

调试包位于 `android/app/build/outputs/apk/debug/app-debug.apk`。也可以先运行 `npm run build`，再用 Android Studio 打开 `android/`。正式分发时使用自己的发布密钥签名，并妥善保存密钥供后续版本升级。

安卓应用支持 Android 8.0 及以上，无需联网权限。建议保持 Android System WebView 更新。

- 默认通过本地 HTTPS 来源读取 APK 内的静态资源，运行和网页相同的 Three.js 场景。无法创建 WebGL 2 上下文时会切换到 CPU 球面渲染，网页端可直接打开[软件渲染模式](https://deepshawn.github.io/planet-killer/#software)。
- 缺少 WebView、版本低于 100 或渲染进程异常退出时，应用会改用 Android Canvas 绘制星球。在支持应用快捷方式的桌面上，可长按应用图标选择「兼容模式」直接启动。该模式使用简化的岩层和菜单，保留撞击声、碎屑和触感反馈。为控制开销，每颗星球最多记录 96 处独立坑洞，继续命中原有坑洞可以加深或扩大它。渲染进程崩溃后，应用会记住出错的 WebView 版本，待组件更新后重试默认模式。
- 两种安卓界面共用一份应用内存档和同一套 TypeScript 对局逻辑。`npm run build` 同时生成 `dist/` 网页资源、`dist-native/` 下的撞击音效和 `engine.js`，后者由后台线程中的 [Rhino](android/app/src/main/assets/Rhino.txt) 解释执行。

## 代码结构

| 路径 | 职责 |
| --- | --- |
| `src/session.ts` | 对局状态、命中、计时、奖励与结算，独立于浏览器 API |
| `src/content.ts`、`src/profile.ts` | 内容配置、升级、成就与存档迁移 |
| `src/excavation.ts` | 行星局部坐标下的 128³ 距离场，记录每次挖空的体积，供 WebGL 与 CPU 共用 |
| `src/scene.ts`、`src/shaders.ts`、`src/ejecta.ts` | 光线与内壁求交、地表和岩层着色、飞溅岩块及烟尘 |
| `src/viewport.ts`、`src/software.ts` | 视图坐标和软件渲染 |
| `src/input.ts`、`src/audio.ts`、`src/impactAudio.ts` | 多指输入、键盘与合成音效 |
| `src/main.ts`、`src/panels.ts`、`style.css` | 页面生命周期、对局界面、菜单和屏幕适配 |
| `src/native.ts` | 安卓兼容模式的触控指令、菜单和对局状态转换 |
| `android/` | 离线 WebView 宿主、原生球面渲染、存档、返回键与生命周期处理 |

第三方资源和字体授权见 [NOTICE.txt](NOTICE.txt) 与 [fonts](fonts/)。
