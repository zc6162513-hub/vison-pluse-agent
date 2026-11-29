  <script>
    /**
     * =========================================================================
     * VisionPulse Enterprise v2.4 — Core Multimodal & Telemetry Runtime
     * 严格遵循中文工程注释规范与 Google Gemini 4 Interactions API 最新标准
     * =========================================================================
     */

    /* -----------------------------------------------------------------------
     * 0. 图标兜底与通用安全工具函数
     * ----------------------------------------------------------------------- */
    const Utils = {
      uid(prefix = 'vp') {
        return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      },
      escapeHtml(str) {
        return String(str ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      },
      clamp(val, min, max) {
        return Math.max(min, Math.min(max, val));
      },
      formatTime(ts) {
        const d = new Date(ts || Date.now());
        return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
      },
      sleep(ms, signal) {
        return new Promise((resolve, reject) => {
          if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'));
          const timer = setTimeout(resolve, ms);
          if (signal) {
            signal.addEventListener('abort', () => {
              clearTimeout(timer);
              reject(new DOMException('Aborted', 'AbortError'));
            }, { once: true });
          }
        });
      },
      refreshIcons(root = document) {
        if (window.lucide && typeof window.lucide.createIcons === 'function') {
          try { window.lucide.createIcons({ root }); return; } catch {}
        }
        // 内网离线无 CDN 时的内联 SVG 安全兜底
        root.querySelectorAll('i[data-lucide]').forEach(el => {
          if (el.dataset.fallbackApplied) return;
          el.dataset.fallbackApplied = '1';
          el.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none"><circle cx="12" cy="12" r="8"/></svg>';
        });
      }
    };

    /* -----------------------------------------------------------------------
     * 1. 内置标准校准图像资产库 (含预标定高精度 [ymin, xmin, ymax, xmax] 0-1000 空间框)
     * ----------------------------------------------------------------------- */
    const BBOX_PALETTE = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6', '#f43f5e'];

    const SAMPLE_GALLERY = [
      {
        id: 'cafe',
        title: '晨光咖啡桌',
        badge: '室内办公静物',
        src: '__SAMPLE_0_B64__',
        prompts: {
          qa: [
            '画面里有哪些主要物品？桌面布局有什么讲究？',
            '分析清晨自然窗光的方向、阴影形态与冷暖氛围',
            '这张照片如果作为商业海报配图，文字适合排版在哪里？'
          ],
          detect: [
            '检测并标出桌面上所有核心物品的精确空间位置',
            '定位画面中的电子设备与餐饮器皿'
          ],
          extract: [
            '输出桌面物品清单、材质属性与商业视觉评估 JSON 报告',
            '提取画面主色板、光照参数与构图审计表格'
          ]
        },
        boxes: [
          { label: '银色笔记本电脑', category: '电子设备', confidence: 0.99, box_2d: [0, 0, 825, 542] },
          { label: '树叶拉花拿铁咖啡', category: '饮品器皿', confidence: 0.98, box_2d: [192, 535, 496, 765] },
          { label: '不锈钢咖啡勺', category: '餐具细节', confidence: 0.95, box_2d: [368, 556, 466, 742] },
          { label: '陶盆多肉绿植', category: '桌面绿植', confidence: 0.97, box_2d: [118, 769, 324, 902] },
          { label: '法式牛角可颂', category: '烘焙轻食', confidence: 0.98, box_2d: [635, 622, 838, 845] },
          { label: '白瓷圆餐盘', category: '餐饮器皿', confidence: 0.97, box_2d: [522, 574, 966, 898] }
        ],
        ocrTexts: ['键盘丝印字符 (QWERTY 英文配列)', '屏幕顶部文档工具栏界面'],
        scene: {
          summary: '高角度俯拍（Flat-lay）的暖色调胡桃木办公桌面静物摄影，呈现富有秩序感的清晨远程办公与精品轻食场景。',
          objects: [
            '左侧斜置一台开启的 [[银色笔记本电脑]]，屏幕处于浅色文档编辑工作态，黑色巧控键盘与大尺寸触控板清晰可辨；',
            '中上部放置一杯带有细腻郁金香/树叶拉花的 [[树叶拉花拿铁咖啡]]，搭配粗陶质感底碟与 [[不锈钢咖啡勺]]；',
            '右上角点缀一盆白色粗陶盆栽种的 [[陶盆多肉绿植]]，形成暖木背景上的清冷绿意视觉平衡点；',
            '右下角 [[白瓷圆餐盘]] 内盛放一只起酥层次分明的金黄色 [[法式牛角可颂]]，盘面散落真实自然的酥皮碎屑。'
          ],
          lighting: '右侧低角度清晨自然窗光斜射入画，在胡桃木纹表面形成柔和温暖的窗框条纹光斑与向左侧延伸的器皿长影，高光不溢、暗部温润。',
          composition: '严格遵循对角线几何平衡构图：左上至左下的硬朗金属笔记本与右上至右下的圆形器皿矩阵形成“方与圆、冷科技与暖生活”的视觉张力。',
          layoutAdvice: '画面中下部偏左（笔记本下方与白瓷盘左侧之间的胡桃木纹理净空区，约 `[760, 180, 980, 560]`）纹理均匀、干扰极少，适合放置副标题或品牌标识。',
          useCases: '数字游民/效率 SaaS 官网首屏、精品咖啡品牌季节海报、生活方式专栏封面、企业混合办公文化宣传册。'
        }
      },
      {
        id: 'alpine',
        title: '雪山镜面湖',
        badge: '高山风光摄影',
        src: '__SAMPLE_1_B64__',
        prompts: {
          qa: [
            '解析这张风光摄影的前中远景空间层次感',
            '前景的木船在构图中起到什么视觉引导作用？',
            '分析日出黄金时刻的冷暖色温碰撞与水面反射特征'
          ],
          detect: [
            '检测画面中的雪峰、针叶林、停泊木船与倒影区域',
            '定位前景核心视觉锚点与远景地貌轮廓'
          ],
          extract: [
            '生成自然风光摄影机位、曝光影调与地理生态要素 JSON 报告',
            '提取冷暖色调分区指标与商业壁纸评级表'
          ]
        },
        boxes: [
          { label: '停泊木质小船', category: '前景主体', confidence: 0.99, box_2d: [706, 514, 842, 682] },
          { label: '阿尔卑斯积雪主峰群', category: '远景地貌', confidence: 0.99, box_2d: [234, 88, 425, 868] },
          { label: '右侧常青针叶林带', category: '中景植被', confidence: 0.96, box_2d: [262, 488, 560, 1000] },
          { label: '左侧常青针叶林带', category: '中景植被', confidence: 0.96, box_2d: [326, 0, 555, 376] },
          { label: '翡翠湖面镜像倒影', category: '水体光学', confidence: 0.95, box_2d: [542, 35, 848, 955] },
          { label: '黄金时刻朝霞云层', category: '天光云影', confidence: 0.94, box_2d: [0, 0, 340, 995] }
        ],
        ocrTexts: ['纯自然风光画面，无人工文字标识 (No OCR Text Detected)'],
        scene: {
          summary: '黄金时刻（Golden Hour）广角拍摄的阿尔卑斯式高山冰川湖泊风光大片，兼具磅礴雪岭气势与静谧如镜的水面反射。',
          objects: [
            '远景横亘着棱角分明的 [[阿尔卑斯积雪主峰群]]，向阳岩壁被初升朝阳镀上一层暖金色日照金山辉光；',
            '中景由 [[左侧常青针叶林带]] 与 [[右侧常青针叶林带]] 合围成天然峡谷视框，引导视线通往湖心远山；',
            '中下部 [[翡翠湖面镜像倒影]] 风平浪静，近乎无损地对称复刻了雪峰、松林与天空暖云；',
            '右下方浅滩砾石岸边静静停泊着一艘系绳 [[停泊木质小船]]，船体木纹质感细腻，赋予画面强烈的人文故事感。'
          ],
          lighting: '左侧低角度日出侧逆光，将 [[黄金时刻朝霞云层]] 染成绚丽的琥珀金橙色，与右上方深邃的暮蓝天空及青碧色冷调湖水构成教科书级冷暖互补色对比。',
          composition: '“上下镜像对称 + 右下黄金分割破局点”复合构图：水平湖岸线稳居画面中轴偏下，[[停泊木质小船]] 精准落位右下视觉趣味中心，打破纯对称呆板感并拉出前景纵深。',
          layoutAdvice: '右上方暮蓝天空区域（`[30, 560, 210, 960]`）渐变平滑，极适合叠加白色或浅金色大标题文案。',
          useCases: '高端户外装备品牌视觉、4K/8K 显示器色彩校准样张、文旅目的地形象大片、冥想与身心健康应用背景。'
        }
      },
      {
        id: 'neon',
        title: '雨夜霓虹巷',
        badge: '城市夜景人文',
        src: '__SAMPLE_2_B64__',
        prompts: {
          qa: [
            '画面中的人物在做什么？街巷两侧有哪些烟火气细节？',
            '识别画面中招牌和灯笼上的文字内容 (OCR)',
            '解析这张夜景的赛博霓虹配色与湿滑地面反射光效'
          ],
          detect: [
            '检测撑伞行人、雨伞、霓虹招牌、日式提灯与街巷设施',
            '定位画面中的所有人工光源与商业招牌位置'
          ],
          extract: [
            '提取街拍场景要素、招牌 OCR 识别结果与影视布光参数 JSON',
            '生成夜景色彩冷暖分区与镜头空间透视分析表'
          ]
        },
        boxes: [
          { label: '撑伞独行行人', category: '核心人物', confidence: 0.99, box_2d: [485, 456, 822, 556] },
          { label: '透明长柄雨伞', category: '随身道具', confidence: 0.98, box_2d: [432, 440, 556, 608] },
          { label: '「中華菜館」霓虹灯牌', category: '招牌 OCR', confidence: 0.97, box_2d: [170, 405, 348, 446] },
          { label: '右侧暖红居酒屋提灯组', category: '环境光源', confidence: 0.96, box_2d: [372, 695, 508, 805] },
          { label: '左侧暖黄提灯串', category: '环境光源', confidence: 0.96, box_2d: [336, 200, 474, 294] },
          { label: '黄色周转箱与空调外机', category: '街巷设施', confidence: 0.93, box_2d: [608, 218, 752, 324] },
          { label: '积水柏油路霓虹倒影', category: '镜面反射', confidence: 0.95, box_2d: [762, 245, 992, 825] }
        ],
        ocrTexts: [
          '左侧高处竖排洋红霓虹灯箱：「中華菜館」',
          '左侧屋檐下暖黄长提灯：「おさやん」(日式酒馆店招)',
          '右侧高处白底青字竖招：局部可见汉字餐饮店招字符'
        ],
        scene: {
          summary: '极具电影叙事张力的东亚雨夜窄巷人文街拍，湿润柏油路面将高饱和洋红青蓝霓虹与温暖居酒屋灯笼交织成绚丽的镜面光河。',
          objects: [
            '视觉中心是一位身穿深色夹克、手撑 [[透明长柄雨伞]] 向前独行的 [[撑伞独行行人]] 背影，右脚微抬处于自然行走动态；',
            '左上方悬挂醒目的紫粉色竖排 [[「中華菜館」霓虹灯牌]]，左下方木门外挂满 [[左侧暖黄提灯串]]，门边整齐堆放 [[黄色周转箱与空调外机]]；',
            '右侧食肆屋檐下垂挂布质暖帘与 [[右侧暖红居酒屋提灯组]]，远处巷尾弥漫着雨夜水雾与高空交错电线；',
            '前景至中景的 [[积水柏油路霓虹倒影]] 将两侧暖橙灯光与高处洋红霓虹拉长成油画般的纵向光带。'
          ],
          lighting: '典型暗调多色温混合夜景照明：建筑上层为冷艳的洋红（Magenta）与冰青色（Cyan）气体放电霓虹灯，底层门廊为 2700K 暖橙色传统提灯，透明雨伞边缘被逆光勾勒出晶莹轮廓光。',
          composition: '经典单点线性透视（One-Point Perspective）隧道构图：两侧密集店面立面、排水沟与路面反光带共同汇聚于巷弄深处的水雾消失点，将观众视线牢牢锁定在人物剪影上。',
          layoutAdvice: '适合电影感竖版裁切或留空顶部暗色雨幕区域叠加极简字距标题。',
          useCases: '电影/游戏概念美术参考、都市悬疑与科幻文学封面、大光圈定焦镜头夜景样张、影视后期 LUT 调色基准图。'
        }
      }
    ];

    /* -----------------------------------------------------------------------
     * 2. 输入安全校验器 InputValidator
     * ----------------------------------------------------------------------- */
    const InputValidator = {
      MAX_FILE_BYTES: 20 * 1024 * 1024,
      ALLOWED_TYPES: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],

      validateFile(file) {
        if (!file) return { ok: false, title: '未检测到图像文件', detail: '请选择或拖入有效的本地图片文件。' };
        if (!this.ALLOWED_TYPES.includes(file.type)) {
          return {
            ok: false,
            title: '不支持的文件格式',
            detail: `检测到格式「${file.type || '未知'}」，企业安全策略仅允许 JPG、PNG、WebP 或 GIF 图像。`
          };
        }
        if (file.size > this.MAX_FILE_BYTES) {
          const mb = (file.size / (1024 * 1024)).toFixed(2);
          return {
            ok: false,
            title: '图像体积超出配额',
            detail: `当前文件为 ${mb} MB，单张内联处理上限为 20 MB，请压缩或裁剪后重试。`
          };
        }
        return { ok: true };
      },

      validateUrl(rawUrl) {
        const trimmed = (rawUrl || '').trim();
        if (!trimmed) {
          return { ok: false, title: '图片链接为空', detail: '请输入以 https:// 或 http:// 开头的完整图片 URL。' };
        }
        try {
          const parsed = new URL(trimmed);
          if (!['http:', 'https:'].includes(parsed.protocol)) {
            return { ok: false, title: '不支持的 URL 协议', detail: '仅允许标准 HTTP / HTTPS 图像资源地址。' };
          }
          return { ok: true, url: trimmed };
        } catch {
          return { ok: false, title: 'URL 语法格式无效', detail: '请检查链接拼写是否完整（例如 https://example.com/sample.png）。' };
        }
      },

      validateQuestion(rawText, hasValidImage) {
        const text = (rawText || '').trim();
        if (!hasValidImage) {
          return { ok: false, code: 'NO_IMAGE', message: '画布尚未载入有效图像，请先上传本地图片、加载链接或选择左侧校准样本。' };
        }
        if (!text) {
          return { ok: false, code: 'EMPTY_QUESTION', message: '指令内容不能为空，请输入问题或点击上方推荐指令胶囊。' };
        }
        if (text.length > 2000) {
          return { ok: false, code: 'TOO_LONG', message: `单次指令上限 2000 字符（当前 ${text.length} 字符），请精简输入。` };
        }
        return { ok: true, question: text };
      }
    };

    /* -----------------------------------------------------------------------
     * 3. 企业级安全 GFM Markdown 渲染器 (防 XSS + 代码块复制 + 表格 + 实体框联动)
     * ----------------------------------------------------------------------- */
    const MarkdownRenderer = {
      render(rawMarkdown, boxes = []) {
        if (!rawMarkdown) return '';
        const codeBlocks = [];

        // 1. 先提取围栏代码块避免内部内容被误解析
        let text = String(rawMarkdown).replace(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
          const idx = codeBlocks.length;
          codeBlocks.push({ lang: (lang || 'text').toLowerCase(), code: code.replace(/\n$/, '') });
          return `\x00CODEBLOCK_${idx}\x00`;
        });

        // 2. 转义 HTML 特殊字符防止 XSS 注入
        text = Utils.escapeHtml(text);

        // 3. 解析 GFM 表格
        text = text.replace(/((?:^\|.+\|[ \t]*$\n?)+)/gm, (tableBlock) => {
          const rows = tableBlock.trim().split('\n').map(r => r.trim()).filter(Boolean);
          if (rows.length < 2 || !/^\|[\s:-]+\|/.test(rows[1])) return tableBlock;
          const parseRow = row => row.replace(/^\||\|$/g, '').split('|').map(c => this.renderInline(c.trim(), boxes));
          const headers = parseRow(rows[0]);
          const bodyRows = rows.slice(2).map(parseRow);
          return `<div class="table-wrap"><table><thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${
            bodyRows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')
          }</tbody></table></div>`;
        });

        // 4. 按行解析标题、引用、列表与段落
        const lines = text.split('\n');
        const out = [];
        let inUl = false, inOl = false;

        const closeLists = () => {
          if (inUl) { out.push('</ul>'); inUl = false; }
          if (inOl) { out.push('</ol>'); inOl = false; }
        };

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          const trimmed = line.trim();

          if (!trimmed) {
            closeLists();
            continue;
          }
          if (/^\x00CODEBLOCK_\d+\x00$/.test(trimmed) || trimmed.startsWith('<div class="table-wrap">')) {
            closeLists();
            out.push(trimmed);
            continue;
          }
          const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
          if (hMatch) {
            closeLists();
            const level = hMatch[1].length;
            out.push(`<h${level}>${this.renderInline(hMatch[2], boxes)}</h${level}>`);
            continue;
          }
          if (trimmed.startsWith('&gt;')) {
            closeLists();
            out.push(`<blockquote>${this.renderInline(trimmed.replace(/^&gt;\s?/, ''), boxes)}</blockquote>`);
            continue;
          }
          const ulMatch = trimmed.match(/^[-*•]\s+(.+)$/);
          if (ulMatch) {
            if (inOl) { out.push('</ol>'); inOl = false; }
            if (!inUl) { out.push('<ul>'); inUl = true; }
            out.push(`<li>${this.renderInline(ulMatch[1], boxes)}</li>`);
            continue;
          }
          const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
          if (olMatch) {
            if (inUl) { out.push('</ul>'); inUl = false; }
            if (!inOl) { out.push('<ol>'); inOl = true; }
            out.push(`<li>${this.renderInline(olMatch[1], boxes)}</li>`);
            continue;
          }
          closeLists();
          out.push(`<p>${this.renderInline(trimmed, boxes)}</p>`);
        }
        closeLists();

        // 5. 还原围栏代码块并附带复制按钮
        let finalHtml = out.join('');
        finalHtml = finalHtml.replace(/\x00CODEBLOCK_(\d+)\x00/g, (_, idxStr) => {
          const item = codeBlocks[Number(idxStr)];
          const escapedCode = Utils.escapeHtml(item.code);
          const encodedRaw = encodeURIComponent(item.code);
          return `<div class="code-block-wrap">
            <div class="code-block-header">
              <span>${Utils.escapeHtml(item.lang)}</span>
              <button type="button" class="btn-copy-code hover:text-blue-400 transition-colors" data-raw-code="${encodedRaw}">复制代码</button>
            </div>
            <pre><code>${escapedCode}</code></pre>
          </div>`;
        });

        return finalHtml;
      },

      renderInline(str, boxes) {
        let s = str;
        // 行内代码
        s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
        // 粗体与斜体
        s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
        s = s.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
        // 空间实体双向高亮标签 [[实体名]]
        s = s.replace(/\[\[(.+?)\]\]/g, (_, entityName) => {
          const boxIdx = boxes ? boxes.findIndex(b => b.label === entityName || entityName.includes(b.label) || b.label.includes(entityName)) : -1;
          if (boxIdx >= 0) {
            return `<span class="entity-ref" data-bbox-index="${boxIdx}" title="悬停在画布高亮定位，点击聚焦">🎯 ${entityName}</span>`;
          }
          return `<strong>${entityName}</strong>`;
        });
        return s;
      }
    };

    /* -----------------------------------------------------------------------
     * 4. 客户端专业视觉信号与空间显著性分析仪 VisualAnalyzer
     * ----------------------------------------------------------------------- */
    const VisualAnalyzer = {
      nameColor(r, g, b) {
        const max = Math.max(r, g, b), min = Math.min(r, g, b);
        const l = (max + min) / 510;
        const d = max - min;
        const s = d === 0 ? 0 : d / (255 - Math.abs(max + min - 255));
        if (l < 0.13) return '深曜黑';
        if (l > 0.88 && s < 0.18) return '高光白';
        if (s < 0.13) return l > 0.55 ? '冷银灰' : '板岩灰';
        let h = 0;
        if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
        else if (max === g) h = ((b - r) / d + 2) * 60;
        else h = ((r - g) / d + 4) * 60;

        if (h < 18 || h >= 342) return l < 0.4 ? '深绯红' : '暖珊瑚红';
        if (h < 42) return l < 0.45 ? '胡桃暖棕' : '琥珀金橙';
        if (h < 68) return l < 0.48 ? '橄榄暖金' : '明柠檬黄';
        if (h < 155) return l < 0.35 ? '深松林绿' : '生态翠绿';
        if (h < 202) return l < 0.4 ? '深海青蓝' : '冰湖青';
        if (h < 252) return l < 0.35 ? '午夜靛蓝' : '晴空蔚蓝';
        if (h < 298) return l < 0.4 ? '暗暮紫' : '霓虹电紫';
        return '洋红玫粉';
      },

      toHex(r, g, b) {
        return '#' + [r, g, b].map(v => Utils.clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('').toUpperCase();
      },

      analyze(imgEl) {
        const width = imgEl.naturalWidth || 0;
        const height = imgEl.naturalHeight || 0;
        const ratio = height ? (width / height) : 1;
        const orientation = ratio > 1.15 ? '横版宽幅' : (ratio < 0.85 ? '竖版构图' : '均衡方幅');

        const result = {
          width,
          height,
          ratio: Number(ratio.toFixed(2)),
          aspectLabel: `${width}×${height} (${orientation})`,
          orientation,
          pixelAccessible: false,
          brightness: null,
          contrast: null,
          saturation: null,
          warmthLabel: '跨源受限',
          estimatedKelvin: null,
          palette: [],
          focusZone: '中心视场',
          zoneNormalized: new Array(9).fill(0.3),
          edgeDensity: null,
          histograms: null,
          heuristicBoxes: [],
          base64DataUrl: null,
          pixelBuffer: null
        };

        try {
          const canvas = document.getElementById('analysisCanvas');
          const maxDim = 200;
          const scale = Math.min(1, maxDim / Math.max(width || 1, height || 1));
          const cw = Math.max(24, Math.round(width * scale));
          const ch = Math.max(24, Math.round(height * scale));
          canvas.width = cw;
          canvas.height = ch;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(imgEl, 0, 0, cw, ch);
          const { data } = ctx.getImageData(0, 0, cw, ch);

          // 生成用于多模态 VLM 传输的高清压缩图 (最大边 1280px)
          const apiCanvas = document.createElement('canvas');
          const apiScale = Math.min(1, 1280 / Math.max(width || 1, height || 1));
          apiCanvas.width = Math.max(32, Math.round(width * apiScale));
          apiCanvas.height = Math.max(32, Math.round(height * apiScale));
          apiCanvas.getContext('2d').drawImage(imgEl, 0, 0, apiCanvas.width, apiCanvas.height);
          result.base64DataUrl = apiCanvas.toDataURL('image/jpeg', 0.88);

          const histR = new Uint32Array(256);
          const histG = new Uint32Array(256);
          const histB = new Uint32Array(256);
          const histL = new Uint32Array(256);

          let lumSum = 0, lumSqSum = 0, satSum = 0, warmScore = 0;
          const total = cw * ch;
          const lumGrid = new Float32Array(total);
          const buckets = new Map();

          for (let i = 0, p = 0; i < data.length; i += 4, p++) {
            const r = data[i], g = data[i + 1], b = data[i + 2];
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            const lumInt = Utils.clamp(Math.round(lum), 0, 255);

            histR[r]++;
            histG[g]++;
            histB[b]++;
            histL[lumInt]++;

            lumGrid[p] = lum;
            lumSum += lum;
            lumSqSum += lum * lum;

            const max = Math.max(r, g, b), min = Math.min(r, g, b);
            satSum += max === 0 ? 0 : (max - min) / max;
            warmScore += (r - b) / 255;

            const qr = (r >> 4) << 4;
            const qg = (g >> 4) << 4;
            const qb = (b >> 4) << 4;
            const key = (qr << 16) | (qg << 8) | qb;
            const entry = buckets.get(key) || { count: 0, r: 0, g: 0, b: 0 };
            entry.count++;
            entry.r += r;
            entry.g += g;
            entry.b += b;
            buckets.set(key, entry);
          }

          const meanLum = lumSum / total;
          const stdLum = Math.sqrt(Math.max(0, lumSqSum / total - meanLum * meanLum));
          const meanSat = satSum / total;
          const avgWarm = warmScore / total;

          // 聚类去重提取前 6 个代表性主色调
          const sorted = [...buckets.values()].sort((a, b) => b.count - a.count);
          const palette = [];
          for (const item of sorted) {
            const r = item.r / item.count, g = item.g / item.count, b = item.b / item.count;
            const tooClose = palette.some(c => Math.hypot(c.r - r, c.g - g, c.b - b) < 42);
            if (!tooClose) {
              palette.push({
                r: Math.round(r), g: Math.round(g), b: Math.round(b),
                hex: this.toHex(r, g, b),
                name: this.nameColor(r, g, b),
                pct: Math.max(1, Math.round((item.count / total) * 100))
              });
            }
            if (palette.length >= 6) break;
          }

          // 3×3 九宫格梯度能量计算 + 启发式显著性框生成
          const zoneEnergy = new Array(9).fill(0);
          const edgeMap = new Float32Array(total);
          let totalEdge = 0;

          for (let y = 1; y < ch - 1; y++) {
            const zy = Math.min(2, Math.floor((y / ch) * 3));
            for (let x = 1; x < cw - 1; x++) {
              const zx = Math.min(2, Math.floor((x / cw) * 3));
              const idx = y * cw + x;
              const gx = Math.abs(lumGrid[idx + 1] - lumGrid[idx - 1]);
              const gy = Math.abs(lumGrid[idx + cw] - lumGrid[idx - cw]);
              const e = gx + gy;
              edgeMap[idx] = e;
              zoneEnergy[zy * 3 + zx] += e;
              totalEdge += e;
            }
          }

          const zoneNames = [
            '左上方', '中上方', '右上方',
            '左中部', '正中心', '右中部',
            '左下方', '中下方', '右下方'
          ];
          let maxZoneIdx = 4;
          zoneEnergy.forEach((v, i) => { if (v > zoneEnergy[maxZoneIdx]) maxZoneIdx = i; });
          const maxZoneVal = Math.max(1, ...zoneEnergy);

          // 离线启发式显著区域框提取（供自定义图片无网目标检测使用）
          result.heuristicBoxes = this.extractSaliencyBoxes(edgeMap, lumGrid, cw, ch, zoneNames[maxZoneIdx]);

          result.pixelAccessible = true;
          result.brightness = Math.round((meanLum / 255) * 100);
          result.contrast = Math.round((stdLum / 128) * 100);
          result.saturation = Math.round(meanSat * 100);
          result.estimatedKelvin = Math.round(Utils.clamp(5600 - avgWarm * 4200, 2600, 9200));
          result.warmthLabel = avgWarm > 0.07 ? `暖调 (~${result.estimatedKelvin}K)` : (avgWarm < -0.05 ? `冷调 (~${result.estimatedKelvin}K)` : `中性 (~${result.estimatedKelvin}K)`);
          result.palette = palette;
          result.focusZone = zoneNames[maxZoneIdx];
          result.zoneNormalized = zoneEnergy.map(v => Number((v / maxZoneVal).toFixed(2)));
          result.edgeDensity = Utils.clamp(Math.round((totalEdge / (total * 52)) * 100), 1, 100);
          result.sampleMatrix = `${cw}×${ch}`;
          result.histograms = { r: histR, g: histG, b: histB, l: histL };
        } catch {
          result.pixelAccessible = false;
        }
        return result;
      },

      extractSaliencyBoxes(edgeMap, lumGrid, cw, ch, primaryZoneName) {
        // 基于高频纹理能量质心与分位数包络框定位自定义图像的核心显著区
        let sumE = 0;
        for (let i = 0; i < edgeMap.length; i++) sumE += edgeMap[i];
        const meanE = sumE / Math.max(1, edgeMap.length);
        const thresh = meanE * 1.65;

        let minX = cw, minY = ch, maxX = 0, maxY = 0, count = 0;
        let hiMinX = cw, hiMinY = ch, hiMaxX = 0, hiMaxY = 0, hiCount = 0;

        for (let y = 2; y < ch - 2; y++) {
          for (let x = 2; x < cw - 2; x++) {
            const idx = y * cw + x;
            if (edgeMap[idx] > thresh) {
              minX = Math.min(minX, x); maxX = Math.max(maxX, x);
              minY = Math.min(minY, y); maxY = Math.max(maxY, y);
              count++;
            }
            if (lumGrid[idx] > 215 && edgeMap[idx] > meanE * 0.9) {
              hiMinX = Math.min(hiMinX, x); hiMaxX = Math.max(hiMaxX, x);
              hiMinY = Math.min(hiMinY, y); hiMaxY = Math.max(hiMaxY, y);
              hiCount++;
            }
          }
        }

        const boxes = [];
        if (count > 20 && maxX > minX && maxY > minY) {
          // 适度收缩极值噪点
          const padX = Math.round((maxX - minX) * 0.08);
          const padY = Math.round((maxY - minY) * 0.08);
          boxes.push({
            label: `主视觉显著区 (${primaryZoneName})`,
            category: '纹理焦点',
            confidence: 0.91,
            box_2d: [
              Math.round(((minY + padY) / ch) * 1000),
              Math.round(((minX + padX) / cw) * 1000),
              Math.round(((maxY - padY) / ch) * 1000),
              Math.round(((maxX - padX) / cw) * 1000)
            ]
          });
        }
        if (hiCount > 15 && hiMaxX - hiMinX > cw * 0.08 && hiMaxY - hiMinY > ch * 0.08) {
          boxes.push({
            label: '高光能量聚集区',
            category: '光学显著区',
            confidence: 0.84,
            box_2d: [
              Math.round((hiMinY / ch) * 1000),
              Math.round((hiMinX / cw) * 1000),
              Math.round((hiMaxY / ch) * 1000),
              Math.round((hiMaxX / cw) * 1000)
            ]
          });
        }
        return boxes;
      },

      analyzeRoiRegion(imgEl, roiBoxNorm) {
        // 对用户框选的 [ymin, xmin, ymax, xmax] (0-1000) 区域单独裁剪并做显微像素特征测算
        const nw = imgEl.naturalWidth || 1;
        const nh = imgEl.naturalHeight || 1;
        const [ymin, xmin, ymax, xmax] = roiBoxNorm;
        const sx = Math.round((xmin / 1000) * nw);
        const sy = Math.round((ymin / 1000) * nh);
        const sw = Math.max(8, Math.round(((xmax - xmin) / 1000) * nw));
        const sh = Math.max(8, Math.round(((ymax - ymin) / 1000) * nh));

        const c = document.createElement('canvas');
        const maxSide = 640;
        const scale = Math.min(1, maxSide / Math.max(sw, sh));
        c.width = Math.max(16, Math.round(sw * scale));
        c.height = Math.max(16, Math.round(sh * scale));
        const ctx = c.getContext('2d', { willReadFrequently: true });

        try {
          ctx.drawImage(imgEl, sx, sy, sw, sh, 0, 0, c.width, c.height);
          const dataUrl = c.toDataURL('image/jpeg', 0.92);
          const { data } = ctx.getImageData(0, 0, c.width, c.height);
          let rSum = 0, gSum = 0, bSum = 0, lumSum = 0;
          const total = c.width * c.height;
          for (let i = 0; i < data.length; i += 4) {
            rSum += data[i]; gSum += data[i + 1]; bSum += data[i + 2];
            lumSum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          }
          const mr = rSum / total, mg = gSum / total, mb = bSum / total;
          return {
            ok: true,
            pixelRect: { x: sx, y: sy, w: sw, h: sh },
            dataUrl,
            brightness: Math.round((lumSum / total / 255) * 100),
            avgHex: this.toHex(mr, mg, mb),
            avgColorName: this.nameColor(mr, mg, mb)
          };
        } catch {
          return { ok: false, pixelRect: { x: sx, y: sy, w: sw, h: sh }, dataUrl: null };
        }
      },

      renderHistogram(canvas, histograms) {
        if (!canvas) return;
        const dpr = window.devicePixelRatio || 1;
        const rectW = canvas.clientWidth || 400;
        const rectH = canvas.clientHeight || 76;
        canvas.width = Math.round(rectW * dpr);
        canvas.height = Math.round(rectH * dpr);
        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, rectW, rectH);

        if (!histograms) {
          ctx.fillStyle = 'rgba(148,163,184,0.45)';
          ctx.font = '11px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('外部跨源受限图像无法读取原始通道直方图', rectW / 2, rectH / 2 + 4);
          return;
        }

        // 排除极端 0 与 255 截断尖峰，使曲线动态范围更平滑美观
        let maxVal = 1;
        for (let i = 2; i < 254; i++) {
          maxVal = Math.max(maxVal, histograms.r[i], histograms.g[i], histograms.b[i], histograms.l[i]);
        }

        const drawChannel = (arr, stroke, fill) => {
          ctx.beginPath();
          ctx.moveTo(0, rectH);
          for (let i = 0; i < 256; i++) {
            const x = (i / 255) * rectW;
            const norm = Math.min(1, arr[i] / maxVal);
            const y = rectH - norm * (rectH - 6);
            ctx.lineTo(x, y);
          }
          ctx.lineTo(rectW, rectH);
          ctx.closePath();
          ctx.fillStyle = fill;
          ctx.fill();

          ctx.beginPath();
          for (let i = 0; i < 256; i++) {
            const x = (i / 255) * rectW;
            const norm = Math.min(1, arr[i] / maxVal);
            const y = rectH - norm * (rectH - 6);
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = stroke;
          ctx.lineWidth = 1.25;
          ctx.stroke();
        };

        drawChannel(histograms.r, 'rgba(244, 63, 94, 0.85)', 'rgba(244, 63, 94, 0.14)');
        drawChannel(histograms.g, 'rgba(16, 185, 129, 0.85)', 'rgba(16, 185, 129, 0.14)');
        drawChannel(histograms.b, 'rgba(59, 130, 246, 0.85)', 'rgba(59, 130, 246, 0.14)');
        drawChannel(histograms.l, 'rgba(226, 232, 240, 0.9)', 'rgba(226, 232, 240, 0.08)');
      },

      composeAnnotatedPng(imgEl, boxes = []) {
        const nw = imgEl.naturalWidth || 800;
        const nh = imgEl.naturalHeight || 600;
        const c = document.createElement('canvas');
        c.width = nw;
        c.height = nh;
        const ctx = c.getContext('2d');
        ctx.drawImage(imgEl, 0, 0, nw, nh);

        const strokeW = Math.max(2, Math.round(Math.min(nw, nh) * 0.0035));
        const fontSize = Math.max(12, Math.round(Math.min(nw, nh) * 0.022));
        ctx.font = `600 ${fontSize}px Inter, "Microsoft YaHei", sans-serif`;

        boxes.forEach((b, idx) => {
          const [ymin, xmin, ymax, xmax] = b.box_2d;
          const x = (xmin / 1000) * nw;
          const y = (ymin / 1000) * nh;
          const w = ((xmax - xmin) / 1000) * nw;
          const h = ((ymax - ymin) / 1000) * nh;
          const color = BBOX_PALETTE[idx % BBOX_PALETTE.length];

          ctx.strokeStyle = color;
          ctx.lineWidth = strokeW;
          ctx.strokeRect(x, y, w, h);
          ctx.fillStyle = color + '22';
          ctx.fillRect(x, y, w, h);

          const conf = b.confidence ? ` ${Math.round(b.confidence * 100)}%` : '';
          const label = `${b.label}${conf}`;
          const tw = ctx.measureText(label).width + fontSize * 0.8;
          const th = fontSize * 1.45;
          const ty = y > th + 4 ? y - th : y;
          ctx.fillStyle = color;
          ctx.fillRect(x, ty, tw, th);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(label, x + fontSize * 0.4, ty + fontSize * 1.05);
        });

        return c.toDataURL('image/png');
      }
    };

    /* -----------------------------------------------------------------------
     * 5. 四模企业级多模态推理引擎架构
     *    - LocalVisionEnginePro     : 离线像素遥测 + 校准样本接地 + ROI 显微分析
     *    - GeminiInteractionsEngine : 官方最新 v1beta/interactions SSE + JSON Schema 目标检测
     *    - LocalGatewayEngine       : 后端 FastAPI /api/chat/stream 代理桥接
     *    - OpenAICompatibleEngine   : 私有化 /v1/chat/completions 多模态 SSE
     * ----------------------------------------------------------------------- */
    const LocalVisionEnginePro = {
      async execute({ question, taskMode, imageState, roiData, history, onThought, onDelta, signal }) {
        const f = imageState.features;
        const sample = imageState.sampleMeta;
        const q = question.toLowerCase();

        await Utils.sleep(160, signal);
        onThought?.(`已锁定视觉源「${imageState.sourceLabel}」(${f.width}×${f.height})，正在融合${roiData ? '局部 ROI 选框信号与' : ''}多通道特征矩阵...`);
        await Utils.sleep(220, signal);

        let fullMarkdown = '';
        let detectedBoxes = null;

        // 1. 目标检测专项模式或问题明确要求定位检测
        if (taskMode === 'detect' || /检测|定位|框出|标出|bounding|位置在哪/.test(q)) {
          const boxes = sample?.boxes?.length ? sample.boxes : (f.heuristicBoxes || []);
          detectedBoxes = boxes;
          onThought?.(`空间坐标回归完成：共检出 ${boxes.length} 个显著视觉实体（归一化坐标系 [0, 1000]）。`);

          if (boxes.length > 0) {
            const rows = boxes.map((b, i) => `| ${i + 1} | [[${b.label}]] | ${b.category || '视觉目标'} | \`[${b.box_2d.join(', ')}]\` | ${b.confidence ? (b.confidence * 100).toFixed(0) + '%' : '--'} |`).join('\n');
            fullMarkdown = [
              `### 2D 空间目标检测报告`,
              `已在左侧交互式视觉画布上绘制 **${boxes.length}** 个目标边界框（将鼠标悬停于下方实体标签可联动高亮画布目标框）：`,
              `| 序号 | 识别目标 | 语义类别 | 归一化坐标 \`[ymin, xmin, ymax, xmax]\` | 置信度 |`,
              `| :--- | :--- | :--- | :--- | :--- |`,
              rows,
              sample ? `> 提示：点击画布上的任意彩色边界框，可直接针对该单一目标发起显微级追问。` : `> 说明：当前运行于离线视觉引擎，已通过边缘梯度显著性聚类定位核心区域；如需开放词汇语义检测，可在右上角切换至 **Gemini 4 Hydrogen / Carbon**。`
            ].join('\n');
          } else {
            fullMarkdown = `未能在当前图像中提取到显著边界框（可能是外部跨源图像限制了像素读取）。建议本地上传图像或启用云端 **Gemini 4** 引擎。`;
          }
        }
        // 2. 结构化数据与 JSON 审计提取模式
        else if (taskMode === 'extract' || /json|结构化|审计|提取表格/.test(q)) {
          const payload = {
            asset_metadata: {
              source: imageState.sourceLabel,
              resolution: `${f.width}x${f.height}`,
              aspect_ratio: f.ratio,
              orientation: f.orientation
            },
            optical_telemetry: f.pixelAccessible ? {
              luminance_pct: f.brightness,
              rms_contrast_pct: f.contrast,
              hsv_saturation_pct: f.saturation,
              color_temperature: f.warmthLabel,
              primary_focus_zone: f.focusZone,
              edge_complexity_score: f.edgeDensity,
              dominant_palette: f.palette.slice(0, 5).map(c => ({ name: c.name, hex: c.hex, share_pct: c.pct }))
            } : { note: 'CORS restricted pixel buffer' },
            semantic_entities: (sample?.boxes || f.heuristicBoxes || []).map(b => ({
              label: b.label,
              category: b.category,
              box_2d: b.box_2d,
              confidence: b.confidence
            })),
            ocr_Content: sample?.ocrTexts || []
          };
          fullMarkdown = [
            `### 多模态结构化视觉提取结果`,
            sample ? `**场景摘要**：${sample.scene.summary}` : `已完成图像光学特征与显著性结构化抽取：`,
            '```json\n' + JSON.stringify(payload, null, 2) + '\n```',
            `可通过顶部导航栏 **「导出 → JSON 遥测数据包」** 下载完整审计文件。`
          ].join('\n\n');
        }
        // 3. 智能问答模式 (含 ROI 局部追问与多维度语义推理)
        else {
          const sections = [];
          if (roiData && roiData.ok) {
            // 检查该 ROI 与哪些已知检测框重叠
            const hitEntities = (sample?.boxes || []).filter(b => {
              const [by1, bx1, by2, bx2] = b.box_2d;
              const [ry1, rx1, ry2, rx2] = roiData.normBox;
              const interW = Math.min(bx2, rx2) - Math.max(bx1, rx1);
              const interH = Math.min(by2, ry2) - Math.max(by1, ry1);
              return interW > 20 && interH > 20;
            });
            sections.push(`### 局部感兴趣区域 (ROI) 显微分析\n- **采样像素范围**：\`X:${roiData.pixelRect.x}, Y:${roiData.pixelRect.y}\`，尺寸 \`${roiData.pixelRect.w} × ${roiData.pixelRect.h} px\`\n- **局部光学特征**：平均亮度 **${roiData.brightness}%**，区域主色调为 **${roiData.avgColorName}** (\`${roiData.avgHex}\`)${hitEntities.length ? `\n- **命中空间实体**：${hitEntities.map(e => `[[${e.label}]] (${e.category})`).join('、')}` : ''}`);
          }

          const paletteStr = f.palette.length
            ? f.palette.slice(0, 5).map(c => `${c.name} \`${c.hex}\` (${c.pct}%)`).join('、')
            : '外部跨源图像暂未直接采样 RGB 矩阵';

          if (sample) {
            const s = sample.scene;
            if (/文字|ocr|招牌|写了什么|字幕/.test(q)) {
              sections.push(`### 光学字符与文本识别 (OCR)\n${sample.ocrTexts.map(t => `- ${t}`).join('\n')}`);
            } else if (/光|亮|暗|色|调|氛围|曝光/.test(q)) {
              sections.push(`### 光影布光与色彩科学解析\n${s.lighting}\n\n- **实测光学遥测**：平均亮度 **${f.brightness}%** ｜ RMS 对比度 **${f.contrast}%** ｜ 平均饱和度 **${f.saturation}%** ｜ 色温倾向 **${f.warmthLabel}**\n- **核心色板分布**：${paletteStr}`);
            } else if (/构图|排版|海报|标题|焦点|船|引导|透视/.test(q)) {
              sections.push(`### 空间构图与视觉商业排版建议\n- **构图法则**：${s.composition}\n- **文案安全区建议**：${s.layoutAdvice}\n- **适用商业场景**：${s.useCases}`);
            } else {
              sections.push(`### 视觉场景深度理解\n${s.summary}`);
              sections.push(`### 关键视觉元素拆解\n${s.objects.map(o => `- ${o}`).join('\n')}`);
              sections.push(`### 影调与构图遥测\n- **光影特征**：${s.lighting}\n- **主色调提取**：${paletteStr}\n- **焦点重心**：九宫格「**${f.focusZone}**」（纹理复杂度 \`${f.edgeDensity}/100\`）`);
            }
          } else if (!f.pixelAccessible) {
            sections.push(`### 远程跨源图像状态说明\n图像已成功渲染（原始尺寸 \`${f.width} × ${f.height}\`），但由于目标图床未返回 \`Access-Control-Allow-Origin\` 响应头，浏览器安全沙箱禁止离线读取其像素矩阵。\n\n**企业级解决方案**：\n1. 将图片保存至本地后拖入左侧上传框，立即解锁完整 RGB 直方图、取色仪与 ROI 裁剪；\n2. 点击右上角引擎配置切换至 **企业本地网关代理** 或 **Google Gemini 4** 云端推理。`);
          } else {
            sections.push(`### 自定义图像多维遥测分析\n- **几何规格**：\`${f.width} × ${f.height} px\`（${f.orientation}，宽高比 \`${f.ratio}:1\`）\n- **曝光与影调**：平均亮度 **${f.brightness}%**（${f.brightness < 35 ? '低调暗场' : f.brightness > 70 ? '高调明快' : '均衡曝光'}），RMS 对比度 **${f.contrast}%**，平均饱和度 **${f.saturation}%**，色温估算 **${f.warmthLabel}**\n- **空间显著性焦点**：边缘梯度最高能量落位于「**${f.focusZone}**」，整体细节复杂度 **${f.edgeDensity}/100**\n- **主色板聚类**：${paletteStr}`);
            sections.push(`> 如需对自定义上传图像执行开放域细粒度物体识别、复杂图表解读与手写 OCR，请点击顶部 **「离线视觉引擎 Pro」** 切换至 **Google Gemini 4 (\`gemini-4-hydrogen\` / \`gemini-4-carbon\`)** 或连接本地 FastAPI 网关。`);
          }

          if (history && history.length > 0 && /刚才|上一|继续|对比/.test(q)) {
            sections.unshift(`> 已结合当前会话前 **${history.length}** 轮上下文记忆进行延续推演。`);
          }
          fullMarkdown = sections.join('\n\n');
        }

        // 流式增量输出模拟，支持随时通过 Esc 中断
        const chunkLen = Math.max(3, Math.ceil(fullMarkdown.length / 55));
        for (let i = 0; i < fullMarkdown.length; i += chunkLen) {
          await Utils.sleep(14, signal);
          onDelta?.(fullMarkdown.slice(i, i + chunkLen));
        }

        return {
          text: fullMarkdown,
          boxes: detectedBoxes,
          interactionId: null,
          tokens: Math.round((question.length + fullMarkdown.length) * 0.65)
        };
      }
    };

    const GeminiInteractionsEngine = {
      ENDPOINT: 'https://generativelanguage.googleapis.com/v1beta/interactions',

      buildMultimodalInput(promptText, imageDataUrl, roiData) {
        const items = [];
        if (imageDataUrl) {
          const [meta, b64] = imageDataUrl.split(',');
          const mimeMatch = meta.match(/data:([^;]+);/);
          items.push({
            type: 'image',
            data: b64,
            mime_type: mimeMatch ? mimeMatch[1] : 'image/jpeg'
          });
        }
        if (roiData?.ok && roiData.dataUrl) {
          const [, roiB64] = roiData.dataUrl.split(',');
          items.push({
            type: 'image',
            data: roiB64,
            mime_type: 'image/jpeg'
          });
          promptText = `[用户额外框选了原图局部区域 ROI 归一化坐标 [${roiData.normBox.join(', ')}]，第 2 张附图即为该局部特写放大图] \n用户问题：${promptText}`;
        }
        items.push({ type: 'text', text: promptText });
        return items;
      },

      async execute({ question, taskMode, imageState, roiData, config, previousInteractionId, onThought, onDelta, signal }) {
        const apiKey = (config.apiKey || '').trim();
        if (!apiKey) {
          throw new Error('尚未配置 Google Gemini API Key，请在右上角引擎配置中填写密钥，或切换至「企业本地网关」/「离线视觉引擎 Pro」。');
        }
        const dataUrl = imageState.features?.base64DataUrl;
        if (!dataUrl) {
          throw new Error('当前远程链接图片受跨源策略限制无法转为内联字节流，请将该图片下载后通过「本地上传」载入再调用 Gemini 4。');
        }

        const model = (config.model || 'gemini-4-hydrogen').trim();

        // 若为目标检测模式，使用官方 Interactions API 结构化输出 JSON Schema 获取精确 2D 边界框
        if (taskMode === 'detect') {
          onThought?.(`正在请求 ${model} 执行 [0, 1000] 归一化 2D 空间目标检测...`);
          const detectPrompt = `${question}\n请检测图像中所有显著目标，返回中文标签(label)、简短中文类别(category)、置信度(confidence 0-1)以及归一化到 0-1000 的整数坐标 box_2d [ymin, xmin, ymax, xmax]。`;
          const schema = {
            type: 'object',
            properties: {
              summary: { type: 'string', description: '简短的中文检测总结' },
              boxes: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    label: { type: 'string' },
                    category: { type: 'string' },
                    confidence: { type: 'number' },
                    box_2d: { type: 'array', items: { type: 'integer' } }
                  },
                  required: ['label', 'box_2d']
                }
              }
            },
            required: ['summary', 'boxes']
          };

          const resp = await fetch(this.ENDPOINT, {
            method: 'POST',
            signal,
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey,
              'Api-Revision': '2026-05-20'
            },
            body: JSON.stringify({
              model,
              input: this.buildMultimodalInput(detectPrompt, dataUrl, null),
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema
              }
            })
          });

          if (!resp.ok) {
            const errTxt = await resp.text().catch(() => '');
            throw new Error(`Gemini Interactions API 响应错误 (${resp.status})：${errTxt.slice(0, 180)}`);
          }
          const json = await resp.json();
          const rawOut = this.extractTextFromInteraction(json);
          const parsed = JSON.parse(rawOut);
          const validBoxes = (parsed.boxes || []).filter(b => Array.isArray(b.box_2d) && b.box_2d.length === 4).map(b => ({
            label: b.label,
            category: b.category || '检测目标',
            confidence: b.confidence ?? 0.92,
            box_2d: b.box_2d.map(v => Utils.clamp(Math.round(Number(v) || 0), 0, 1000))
          }));

          const rows = validBoxes.map((b, i) => `| ${i + 1} | [[${b.label}]] | ${b.category} | \`[${b.box_2d.join(', ')}]\` | ${Math.round(b.confidence * 100)}% |`).join('\n');
          const md = [
            `### Gemini 4 空间目标检测完成`,
            parsed.summary || `共定位到 **${validBoxes.length}** 个显著目标：`,
            validBoxes.length ? `| 序号 | 识别目标 | 类别 | 归一化坐标 \`[ymin, xmin, ymax, xmax]\` | 置信度 |\n| :--- | :--- | :--- | :--- | :--- |\n${rows}` : '未检出符合条件的目标。'
          ].join('\n\n');
          onDelta?.(md);
          return {
            text: md,
            boxes: validBoxes,
            interactionId: json.id || null,
            tokens: json?.usage?.total_tokens || 0
          };
        }

        // 标准多模态问答与结构化提取：启用原生 Interactions API SSE 流式输出
        const sysPrompt = taskMode === 'extract'
          ? '你是企业级多模态视觉审计智能体。请基于图像输出严谨的结构化中文报告（包含清晰的 Markdown 表格与规范的 JSON 数据块）。'
          : '你是 VisionPulse 企业级多模态视觉问答智能体。请基于图像细节给出专业、结构清晰、准确严谨的简体中文回答。';

        const payload = {
          model,
          system_instruction: sysPrompt,
          input: previousInteractionId && !roiData
            ? question
            : this.buildMultimodalInput(question, dataUrl, roiData),
          stream: true
        };
        if (previousInteractionId && !roiData) {
          payload.previous_interaction_id = previousInteractionId;
        }

        const resp = await fetch(`${this.ENDPOINT}?alt=sse`, {
          method: 'POST',
          signal,
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'text/event-stream',
            'x-goog-api-key': apiKey,
            'Api-Revision': '2026-05-20'
          },
          body: JSON.stringify(payload)
        });

        if (!resp.ok) {
          const errTxt = await resp.text().catch(() => '');
          throw new Error(`Gemini Interactions 流式请求失败 (${resp.status})：${errTxt.slice(0, 180)}`);
        }

        let fullText = '';
        let thoughtBuf = '';
        let newInteractionId = null;
        let totalTokens = 0;

        await this.consumeSseStream(resp.body, signal, (evtObj) => {
          const evType = evtObj.event_type;
          if (evType === 'interaction.created' && evtObj.interaction?.id) {
            newInteractionId = evtObj.interaction.id;
          } else if (evType === 'step.start' && evtObj.step?.type === 'model_output' && Array.isArray(evtObj.step.content)) {
            for (const c of evtObj.step.content) {
              if (c.type === 'text' && c.text) {
                fullText += c.text;
                onDelta?.(c.text);
              }
            }
          } else if (evType === 'step.delta' && evtObj.delta) {
            if (evtObj.delta.type === 'thought_summary' && evtObj.delta.text) {
              thoughtBuf += evtObj.delta.text;
              onThought?.(thoughtBuf);
            } else if (evtObj.delta.type === 'text' && evtObj.delta.text) {
              fullText += evtObj.delta.text;
              onDelta?.(evtObj.delta.text);
            }
          } else if (evType === 'interaction.completed') {
            if (evtObj.interaction?.id) newInteractionId = evtObj.interaction.id;
            if (evtObj.interaction?.usage?.total_tokens) totalTokens = evtObj.interaction.usage.total_tokens;
          }
        });

        if (!fullText.trim()) {
          throw new Error('模型流已结束但未返回可见文本，请检查输入内容或切换模型后重试。');
        }
        return { text: fullText, boxes: null, interactionId: newInteractionId, tokens: totalTokens };
      },

      extractTextFromInteraction(interactionJson) {
        if (typeof interactionJson.output_text === 'string' && interactionJson.output_text) {
          return interactionJson.output_text;
        }
        const steps = interactionJson.steps || [];
        const texts = [];
        for (const s of steps) {
          if (s.type === 'model_output' && Array.isArray(s.content)) {
            for (const part of s.content) {
              if (part.type === 'text' && part.text) texts.push(part.text);
            }
          }
        }
        return texts.join('');
      },

      async consumeSseStream(readableStream, signal, onJsonEvent) {
        const reader = readableStream.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';
        try {
          while (true) {
            if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split(/\r?\n/);
            buffer = lines.pop() || '';
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith('data:')) continue;
              const payloadStr = trimmed.slice(5).trim();
              if (!payloadStr || payloadStr === '[DONE]') continue;
              try {
                onJsonEvent(JSON.parse(payloadStr));
              } catch {}
            }
          }
        } finally {
          reader.releaseLock();
        }
      }
    };

    const LocalGatewayEngine = {
      async execute({ question, taskMode, imageState, roiData, config, previousInteractionId, onDelta, signal }) {
        const base = (config.endpoint || 'http://127.0.0.1:8000').replace(/\/+$/, '');
        const streamUrl = base.endsWith('/api/chat/stream') ? base : `${base}/api/chat/stream`;
        const dataUrl = roiData?.ok && roiData.dataUrl ? roiData.dataUrl : imageState.features?.base64DataUrl;

        const files = [];
        if (dataUrl && (!previousInteractionId || roiData)) {
          const [meta, b64] = dataUrl.split(',');
          const mimeMatch = meta.match(/data:([^;]+);/);
          files.push({
            name: 'vision_frame.jpg',
            type: 'image',
            mime_type: mimeMatch ? mimeMatch[1] : 'image/jpeg',
            data: b64
          });
        }

        const promptPrefix = taskMode === 'extract'
          ? '[请输出包含 Markdown 表格与 JSON 代码块的结构化视觉分析报告] '
          : (taskMode === 'detect' ? '[请识别图中主要目标并列出其名称、特征与大致方位] ' : '');

        const resp = await fetch(streamUrl, {
          method: 'POST',
          signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: promptPrefix + question,
            files: files.length ? files : null,
            model: config.model || 'gemini-4-hydrogen',
            previous_interaction_id: roiData ? null : (previousInteractionId || null),
            system_instruction: '你是 VisionPulse 企业级多模态视觉智能体，请使用专业准确的简体中文回答。',
            api_key: config.apiKey?.trim() || null
          })
        });

        if (!resp.ok) {
          const errTxt = await resp.text().catch(() => '');
          throw new Error(`企业本地网关响应异常 (${resp.status})：${errTxt.slice(0, 160) || '请确认后端服务已启动 (python run.py)'}`);
        }

        let fullText = '';
        let newInteractionId = null;
        let totalTokens = 0;

        await GeminiInteractionsEngine.consumeSseStream(resp.body, signal, (evt) => {
          if (evt.type === 'error') throw new Error(evt.error || '网关流式处理出错');
          if (evt.type === 'created' && evt.interaction_id) newInteractionId = evt.interaction_id;
          if (evt.type === 'delta' && evt.text) {
            fullText += evt.text;
            onDelta?.(evt.text);
          }
          if (evt.type === 'completed') {
            if (evt.interaction_id) newInteractionId = evt.interaction_id;
            if (evt.total_tokens) totalTokens = evt.total_tokens;
          }
        });

        return { text: fullText, boxes: null, interactionId: newInteractionId, tokens: totalTokens };
      }
    };

    const OpenAICompatibleEngine = {
      async execute({ question, taskMode, imageState, roiData, config, onDelta, signal }) {
        const endpoint = (config.endpoint || 'https://api.openai.com/v1/chat/completions').trim();
        const apiKey = (config.apiKey || '').trim();
        if (!apiKey) throw new Error('尚未配置 OpenAI 兼容网关 API Key。');

        const imageUrl = (roiData?.ok && roiData.dataUrl)
          ? roiData.dataUrl
          : (imageState.features?.base64DataUrl || imageState.externalUrl);
        if (!imageUrl) throw new Error('当前图片无法编码，请重新上传。');

        const resp = await fetch(endpoint, {
          method: 'POST',
          signal,
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
          },
          body: JSON.stringify({
            model: config.model || 'gpt-4o',
            stream: true,
            messages: [
              {
                role: 'system',
                content: taskMode === 'extract'
                  ? '你是企业级多模态视觉智能体，请输出严谨的中文 Markdown 表格与 JSON 结构化提取结果。'
                  : '你是企业级多模态视觉智能体，请基于图像给出准确、结构清晰的简体中文回答。'
              },
              {
                role: 'user',
                content: [
                  { type: 'text', text: question },
                  { type: 'image_url', image_url: { url: imageUrl } }
                ]
              }
            ]
          })
        });

        if (!resp.ok) {
          const errTxt = await resp.text().catch(() => '');
          throw new Error(`OpenAI 兼容接口错误 (${resp.status})：${errTxt.slice(0, 160)}`);
        }

        let fullText = '';
        await GeminiInteractionsEngine.consumeSseStream(resp.body, signal, (evt) => {
          const chunk = evt?.choices?.[0]?.delta?.content;
          if (chunk) {
            fullText += chunk;
            onDelta?.(chunk);
          }
        });

        return { text: fullText, boxes: null, interactionId: null, tokens: 0 };
      }
    };
