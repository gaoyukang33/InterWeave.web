# G1 Motion Room · 室内场景交互演示

本演示已导入当前 Blender 室内场景和三条 G1 + BrainCo（强脑）灵巧手动作。页面在浏览器实时渲染，不依赖 Blender 运行，不需要推理服务器。

## 打开

在本目录运行 `python start.py`，浏览器会自动打开 `http://127.0.0.1:8765/`。若端口占用，运行 `python start.py --port 8766`。使用近期版本 Chrome / Edge；需启用 WebGL。不要直接双击 index.html，浏览器通常会阻止 file:// 下的模型请求。

## 操作与内容

- 三机同播：约 72.5 秒，沿用 Blender 已处理的完整场景动作时间轴，三机同步推进。
- 单条动作：搬衣架 14.0 秒、搬塑料箱 7.7 秒、扫帚 9.4 秒，播放动作包的原始序列。切换时自动定位到对应区域。
- 拖动旋转、滚轮缩放、右键平移；支持重置视角、场景显隐、全屏。
- 支持暂停/播放、时间轴定位、0.25–1.5 倍速、循环开关；空格可暂停。
- 每个循环的末尾约 0.35 秒渐隐，回到开头后约 0.25 秒渐显；首次打开从完整可见状态播放。完整时间轴内部的透明度沿用 Blender 版本。
- 所有人体已移除；三个机器人和各自的交互物体保留。采用 Blender 当前可见的剖切墙体，排除隐藏的碰撞几何和备用完整墙体。

## HandQuery 最后一个 demo 的实现

检查的公开资源：

- 项目主页：https://reconworldlab.github.io/handquery/
- 播放器源码：https://reconworldlab.github.io/handquery/static/js/retarget_viewer.js
- 渲染库入口：https://reconworldlab.github.io/handquery/static/js/three_orbit.js

该 demo 使用 Three.js r147 和 OrbitControls。场景是浏览器中的实时三维几何，鼠标操作直接改变相机。机器人和物体不是由视频生成的假交互视角。

模型资源与动作片段分开：静态三角网格以量化顶点、面索引等数据存储；动作通过逐帧 qpos 驱动机器人树形关节，物体用位置与四元数轨迹驱动。其人体 MANO 网格另有低秩压缩形变路径。requestAnimationFrame 更新动画，时间轴和速度控件控制帧索引；片段按需加载并缓存。对照模式用分区渲染显示两个视图，或用透明材料叠加模型。页面还包含与八视角视频同步的播放逻辑，视频用于对照。浏览器端解码和播放意味着该 viewer 可以静态托管。

我们的版本使用相同的技术路线，并针对现有 Blender 资产采用 GLB + 二进制动作轨迹：

1. Blender 导出可见场景、机器人层级、灵巧手及交互物体。保留米制和 Z-up，不再次旋转或平移已对齐的动作。
2. 保留源贴图精度（本场景最高 1024），源贴图的透明度保留，仅对特别密集的网格减面，GLB 使用 Draco 压缩与 gzip 传输。机器人重复几何共享；透明度材料分别管理。
3. 将每个机器人的 73 个 body 局部位置/四元数、交互物体世界变换及透明度导出为 静态通道分离 + 16 位量化差分 + gzip。机器人网格依附原有 body，手指随相应关节运动。
4. 网页在相邻源帧间插值位置并用 slerp 插值四元数，机器人和物体使用同一时间索引。场景一次加载，时间轴只更新刚体变换。

因此无需导出每帧整场景，也无需在线运行 MuJoCo。这里是动作数据回放，没有重新做接触物理仿真。网页对几何、纹理和灯光做了实时渲染适配，外观不与 Blender 离线渲染逐像素一致。

## 文件组织

- index.html / style.css：页面与控件。
- viewer.js：场景加载、轨迹回放、透明度和相机控制。
- manifest.json：动作名称、帧数、文件及数据布局。
- assets/lightmapped.<hash>.glb.gz：包含纹理的场景 GLB。
- assets/video-agx.<hash>.png：从视频源场景生成的 AgX 色彩查找表。
- assets/room-lighting.<hash>.webp：4096² 静态房间 Combined 光照与材质图集。
- assets/*_native.<hash>.q16.gz：三条原始动作。
- assets/*_montage.<hash>.q16.gz：三条完整时间轴轨迹。
- vendor/：本地 Three.js、OrbitControls、GLTFLoader、Draco 解码器。运行时不请求 CDN。

轨迹解码后每帧为 519 个 Float32：73 × 7 个 body 局部变换（xyz + quaternion wxyz），随后 7 个物体世界变换，最后 1 个透明度值。文件头 G1Q1、帧数、stride、活动通道数，随后静态基线、活动通道索引和比例、按通道排列的 Uint16 模 65536 差分。常量通道只存一次。body 顺序为 MuJoCo body_id 1–73；GLB 节点 extras 保留 mujoco_body_id 和 sequence 用于匹配。

源场景：`HSSD_室内场景_仅G1三动作.blend`。网页生成时不覆盖原 blend。导出与打包脚本保存在本工作区 `work/web_g1/export_scene.py`、`work/web_g1/package_motion.py`。

## 放入你们的主页

将整个目录部署到静态站点，例如网站的 `/g1-demo/` 子目录，页面本身即可直接访问。可用下面的 iframe 嵌入现有主页：

```html
<iframe src="./g1-demo/index.html" title="G1 室内动作交互演示"
        style="width:100%;height:900px;border:0;border-radius:12px"
        allow="fullscreen" loading="lazy"></iframe>
```

也支持 `index.html?motion=03_plastic_box` 直接打开某一动作。首次三机同播的模型、动作、烘焙图集和色彩表下载约 26.26 MB，另有约 1 MB 本地库和解码器；单条动作点击时才加载，约 58–102 KB，之后复用缓存。静态服务器应原样发送 `.gz` 文件，不要额外设置 `Content-Encoding: gzip`；页面负责显式解压。所有资源使用相对路径，部署子目录不需要修改 JS。

本包已准备好用于静态托管，尚未上传到公网。Three.js 及附带 controls/loader 遵循 vendor/THREE-LICENSE.txt；Draco 解码器遵循 vendor/draco/LICENSE.txt；场景与机器人素材沿用原资产授权。

## 按用户 Blender 场景设置烘焙

参考文件：HSSD_坐姿_最终_椅子连接_移位_干净版.blend。直接读取其实际材质数据、世界环境及三盏面积灯，应用到当前 G1 房间，保留现有三条机器人和交互物体的轨迹。

灯光：主光 2400 W / 8 m，天空补光 1000 W / 9 m，轮廓光 750 W / 7 m；位置、方向和灯光颜色直接来自参考文件。世界环境颜色 (0.91, 0.94, 1.0)，强度 0.45。色彩管理为 AgX / Medium High Contrast，曝光 -0.05、Gamma 1。参考文件与既有 AgX LUT 的这些设置相同，因此继续使用同一输出 LUT。

Cycles 使用 128 次采样，adaptive threshold 0.01，最多 6 次反弹、漫反射 3 次、光泽反射 3 次，其他反弹/钳制设置继承参考文件。使用 Combined 烘焙，包含材质颜色、法线细节、漫反射、光泽反射、透射、自发光和静态柔和阴影；不再使用简化漫反射图集，通过同一 UV 下的 albedo 烘焙归一化为明暗图，与原始颜色贴图相乘；设置 0.40 的明暗下限，以缓解薄面和烘焙空白处的死黑。

299 个静态网格合并为一个网格、原始材质分组和一张 4096×4096 图集，12 像素扩边。原始颜色贴图和透明遮罩继续保留，避免把木纹等细节限制在光照图集分辨率内。RGBM8 保存 HDR 光照与材质外观，RGB 以 WebP quality 92 压缩，alpha 亮度倍率无损保存。网页将原始颜色乘以解码明暗，再统一应用 AgX；极少量高于编码范围的亮部会截断，见 lightmap_bake_report.json。

烘焙时隐藏机器人和可移动物体，因此没有固定的机器人阴影。机器人与交互物体继续使用实时材质、照明和投影。静态房间不重复参加实时投影，关闭 SSAO 以避免重复遮蔽。自由旋转、时间轴、动作切换、循环播放和暂停按需绘制继续可用。

静态反射已烘焙，不会随视角更新；透明表面的视角变化也有局限。改变静态家具、材质或灯光后需重新烘焙。此方案接近参考渲染的静态外观，并非逐像素还原所有相机角度的路径追踪。原始参考 blend 和 G1 blend 均未覆盖。

脚本：work/web_g1/bake_reference_room.py、finish_reference_room.py。lightmap_bake_report.json 保存本次烘焙记录，lightmap_asset_report.json 保存导出验证。资源使用内容哈希；HTML、manifest.json 和 viewer.js 应配置 no-cache，assets 可缓存一年。
