# VisionPulse Enterprise · 多模态视觉智能体工作台

基于 Google 最新 **Gemini Interactions API**（`v1beta/interactions` 与 `google-genai` SDK）打造的企业级多模态视觉分析与空间目标检测工作台，兼顾**零构建单文件便携使用**与 **FastAPI 全栈私有化部署**。

---

## ✨ 核心亮点

### 1. 工业级交互式视觉工作台
- **双主题设计系统**：内置 **Obsidian Dark（曜石暗色）** 与 **Daylight Studio Light（工作室亮色）**，支持一键切换并遵循 `WCAG AA` 对比度与 `prefers-reduced-motion` 无障碍规范。
- **专业画布操控**：支持以鼠标指针为锚点的无级滚轮缩放（`15%`–`800%`）、`1:1` 原始像素检视、自适应复位、自由平移（`V`）、`90°` 顺时针旋转与三分构图参考网格（`G`）。
- **局部 ROI 显微追问（`R`）**：直接在图像上框选感兴趣区域，自动解算归一化坐标并裁剪局部特写附图挂载至提问框，实现针对微小缺陷或模糊角落文本的显微级问答。
- **像素级放大镜取色仪（`I`）**：实时渲染指针邻域显微像素网格、精确像素坐标与 `HEX` 色值，左键点击即可复制色值。

### 2. 客户端光学遥测与 2D 空间联动
- **实时多通道遥测**：离屏解算图像尺寸、平均亮度、RMS 对比度、饱和度、估算色温、主色板聚类（点击色块复制 `HEX`），并支持展开检视 **`RGB & Luminance` 四通道波形直方图** 与 **`3×3` 边缘梯度显著性热力矩阵**。
- **2D 空间目标检测（Spatial Grounding）**：支持 `[ymin, xmin, ymax, xmax]`（`0–1000` 归一化坐标系）边界框渲染；悬停对话中的 `🎯 实体标签` 可实时高亮画布目标框，点击画布框即可自动发起针对该实体的深度追问。

### 3. 四模多模态推理引擎
- **离线视觉引擎 Pro（默认零配置）**：融合客户端实时光学遥测、边缘显著性检测、ROI 局部测算与内置校准样本库，离线零延迟即可完整体验工作流。
- **Google Gemini 4 官方直连**：原生对接 `v1beta/interactions` SSE 流式接口（支持 `gemini-4-hydrogen`、`gemini-4-neon`、`gemini-4-carbon`、`gemini-4-argon`、`gemini-3.5-flash-lite`），支持 `previous_interaction_id` 服务端状态链与 `JSON Schema` 结构化 2D 目标定位。
- **企业本地网关代理**：无缝桥接工作区 FastAPI 后端（`/api/chat/stream`），由服务端 `.env` 托管 `GEMINI_API_KEY`，不在浏览器端暴露企业密钥。
- **OpenAI 兼容视觉网关**：适配标准 `/v1/chat/completions` 多模态流式协议，方便对接企业私有化 `vLLM` 等模型集群。

### 4. 生产力闭环与容错保护
- **多源采集与拦截**：支持本地文件拖拽、点击上传、`Ctrl+V` 剪贴板粘贴、远程 URL 跨源探测及 `WebRTC` 相机实拍；内置格式/体积（`≤20MB`）/空指令/`404` 断链保护横幅。
- **多会话持久化**：基于 `IndexedDB` 自动保存多轮问答历史、检测框与图像状态（含内存安全回退）。
- **一键审计导出**：支持导出 **Markdown 视觉审计报告（`.md`）**、**JSON 遥测数据包（`.json`）** 及 **带 2D 标注框合成图像（`.png`）**。
- **全局命令面板（`Ctrl+K`）**：支持全键盘检索切换模式、执行目标检测、切换样本、导出报告与重播聚光灯引导。

---5.三路真并发推理与弹性引擎组合
支持自由组合 离线 CV 三策略（极速显著性 / 均衡语义 / 深度视觉审计）、Google Gemini 4 全系模型、企业本地网关 与 OpenAI 兼容接口；若无 API Key 默认启用三策略离线对比，零门槛开箱即可评测差异。
三列采用独立 AbortController 通过 Promise.allSettled 并发流式输出，支持单列异常隔离、单列重试、一键复制以及 「全部中止」。

## 📁 目录结构

```text
d:\反重力\
├── visionpulse_agent.html       # 零构建单文件企业级工作台（双击即可离线/直连使用）
├── run.py                       # FastAPI 全栈服务启动脚本 (默认 127.0.0.1:8000)
├── cli.py                       # 终端交互式 / 单次执行 CLI 客户端
├── requirements.txt             # Python 依赖清单
├── .env.example                 # 环境变量配置模板
├── app/
│   ├── __init__.py
│   ├── main.py                  # FastAPI 服务 (托管网页入口 + /api/health + /api/chat/stream)
│   ├── gemini_service.py        # Gemini Interactions API 核心封装
│   └── static/
│       ├── index.html           # 线上托管入口（与 visionpulse_agent.html 同步）
│       ├── index.legacy.html    # 原基础前端入口备份
│       ├── app.js
│       └── styles.css
└── README.md
```

---

## 🛠️ 快速启动

### 方式一：单文件便携模式（零配置）
直接用现代浏览器（Chrome / Edge / Safari）打开根目录下的 `visionpulse_agent.html` 即可使用全部画布遥测、离线视觉引擎 Pro 与 Gemini 4 直连能力。

### 方式二：全栈网页端服务（推荐企业/团队使用）

1. **安装 Python 依赖（Python 3.10+）**
   ```bash
   pip install -r requirements.txt
   ```

2. **配置环境变量**
   ```bash
   copy .env.example .env
   ```
   在 `.env` 中配置密钥与默认模型：
   ```env
   GEMINI_API_KEY=AIzaSy...
   GEMINI_MODEL=gemini-4-hydrogen
   HOST=127.0.0.1
   PORT=8000
   ```

3. **启动 Web 服务**
   ```bash
   python run.py
   ```
   启动后访问：`http://127.0.0.1:8000/`。在右上角 **引擎配置** 中选择 **「企业本地网关代理」** 并点击 **「测试连通性」**，即可启用后端托管的流式服务。

### 方式三：终端 CLI 模式

```bash
# 单次文本问答
python cli.py "请解释 Python 异步编程中 Event Loop 的底层运作机制"

# 多模态图像 / 文档分析
python cli.py -f "path/to/diagram.png" "分析这张架构图的微服务流向"

# 进入交互式连续会话（支持 /file <路径> 追加附件）
python cli.py -i
```

---

## ⌨️ 常用快捷键

| 快捷键 | 功能说明 |
| :--- | :--- |
| `Ctrl + K` | 打开全局命令面板 |
| `Ctrl + B` | 折叠 / 展开左侧资产与会话侧边栏 |
| `Ctrl + V` | 从系统剪贴板直接粘贴图像载入画布 |
| `V` / `R` / `I` | 切换「平移」 / 「局部框选 ROI」 / 「像素取色仪」 |
| `B` / `G` | 显隐 2D 空间目标检测框 / 开关三分构图参考网格 |
| `Esc` | 立即中止智能体流式输出 / 关闭弹窗 |

---

## 📡 后端 API 接口参考

| 接口路径 | 方法 | 说明 |
| :--- | :--- | :--- |
| `/` | `GET` | 返回 VisionPulse Enterprise 网页工作台 |
| `/api/health` | `GET` | 检查网关健康状态及服务端 `GEMINI_API_KEY` 配置状态 |
| `/api/models` | `GET` | 获取可用 Gemini 模型列表 |
| `/api/chat/stream` | `POST` | 多模态 SSE 流式对话端点（支持 `prompt`、`files`、`model`、`previous_interaction_id` 等） |
| `/api/chat` | `POST` | 单次非流式多模态对话端点 |

---

## ☁️ 静态云端发布（Spacefast）

工作台单文件 `visionpulse_agent.html` 可直接部署为纯静态在线服务（如托管至 Spacefast）：
- 已发布演示站点：https://publish-dist.space.fast/
- 公网访客默认使用内置「离线视觉引擎 Pro」，如需云端模型推理可在右上角切换 **Google Gemini 4 官方直连** 或接入公网网关地址。
