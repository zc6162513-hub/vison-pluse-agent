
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


    /* -----------------------------------------------------------------------
     * 6. 全局轻量通知系统 Toast
     * ----------------------------------------------------------------------- */
    const Toast = {
      show(message, type = 'info', duration = 2800) {
        const container = document.getElementById('toastContainer');
        if (!container) return;

        const palette = {
          info:    { icon: 'info',          ring: 'border-blue-500/40',    text: 'text-blue-400' },
          success: { icon: 'check-circle-2', ring: 'border-emerald-500/40', text: 'text-emerald-400' },
          warn:    { icon: 'alert-triangle', ring: 'border-amber-500/40',   text: 'text-amber-400' },
          error:   { icon: 'alert-octagon',  ring: 'border-rose-500/45',    text: 'text-rose-400' }
        }[type] || { icon: 'info', ring: 'border-blue-500/40', text: 'text-blue-400' };

        const el = document.createElement('div');
        el.className = `pointer-events-auto vp-panel ${palette.ring} rounded-xl px-3.5 py-2.5 shadow-2xl flex items-center gap-2.5 text-xs max-w-sm transition-all duration-200 opacity-0 translate-y-2`;
        el.setAttribute('role', 'status');
        el.innerHTML = `
          <i data-lucide="${palette.icon}" class="w-4 h-4 ${palette.text} shrink-0"></i>
          <span class="leading-snug" style="color: var(--text-primary);">${Utils.escapeHtml(message)}</span>
        `;
        container.appendChild(el);
        Utils.refreshIcons(el);

        requestAnimationFrame(() => {
          el.classList.remove('opacity-0', 'translate-y-2');
        });

        setTimeout(() => {
          el.classList.add('opacity-0', 'translate-y-2');
          setTimeout(() => el.remove(), 220);
        }, duration);
      },
      info(msg, d)    { this.show(msg, 'info', d); },
      success(msg, d) { this.show(msg, 'success', d); },
      warn(msg, d)    { this.show(msg, 'warn', d); },
      error(msg, d)   { this.show(msg, 'error', d); }
    };

    /* -----------------------------------------------------------------------
     * 7. IndexedDB 企业级多会话持久化引擎 SessionStore (含沙箱内存回退)
     * ----------------------------------------------------------------------- */
    const SessionStore = {
      DB_NAME: 'visionpulse_enterprise_db',
      DB_VERSION: 1,
      STORE_NAME: 'sessions',
      db: null,
      memoryFallback: new Map(),
      useMemory: false,

      async init() {
        if (!window.indexedDB) {
          this.useMemory = true;
          return;
        }
        try {
          this.db = await new Promise((resolve, reject) => {
            const req = indexedDB.open(this.DB_NAME, this.DB_VERSION);
            req.onupgradeneeded = (e) => {
              const db = e.target.result;
              if (!db.objectStoreNames.contains(this.STORE_NAME)) {
                const store = db.createObjectStore(this.STORE_NAME, { keyPath: 'id' });
                store.createIndex('updatedAt', 'updatedAt', { unique: false });
              }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
          });
        } catch {
          this.useMemory = true;
        }
      },

      async listAll() {
        if (this.useMemory || !this.db) {
          return [...this.memoryFallback.values()].sort((a, b) => b.updatedAt - a.updatedAt);
        }
        try {
          return await new Promise((resolve, reject) => {
            const tx = this.db.transaction(this.STORE_NAME, 'readonly');
            const store = tx.objectStore(this.STORE_NAME);
            const req = store.getAll();
            req.onsuccess = () => {
              const items = (req.result || []).sort((a, b) => b.updatedAt - a.updatedAt);
              resolve(items);
            };
            req.onerror = () => reject(req.error);
          });
        } catch {
          return [...this.memoryFallback.values()].sort((a, b) => b.updatedAt - a.updatedAt);
        }
      },

      async save(session) {
        if (!session || !session.id) return;
        // 存储优化：若为内置校准样本，仅存 sampleId，读取时动态绑定内置高清图，避免重复占用磁盘配额
        const record = {
          ...session,
          imageSrc: session.sampleId ? '__SAMPLE_REF__' : session.imageSrc,
          updatedAt: session.updatedAt || Date.now()
        };
        this.memoryFallback.set(record.id, record);
        if (this.useMemory || !this.db) return;

        try {
          await new Promise((resolve, reject) => {
            const tx = this.db.transaction(this.STORE_NAME, 'readwrite');
            tx.objectStore(this.STORE_NAME).put(record);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
          });
        } catch {
          // 配额满或隐私限制时静默保持内存态
        }
      },

      async remove(id) {
        this.memoryFallback.delete(id);
        if (this.useMemory || !this.db) return;
        try {
          await new Promise((resolve, reject) => {
            const tx = this.db.transaction(this.STORE_NAME, 'readwrite');
            tx.objectStore(this.STORE_NAME).delete(id);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
          });
        } catch {}
      },

      async clearAll() {
        this.memoryFallback.clear();
        if (this.useMemory || !this.db) return;
        try {
          await new Promise((resolve, reject) => {
            const tx = this.db.transaction(this.STORE_NAME, 'readwrite');
            tx.objectStore(this.STORE_NAME).clear();
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
          });
        } catch {}
      },

      hydrate(record) {
        if (!record) return null;
        const copy = { ...record };
        if (copy.sampleId) {
          const sample = SAMPLE_GALLERY.find(s => s.id === copy.sampleId);
          if (sample) {
            copy.imageSrc = sample.src;
          }
        }
        copy.boxes = Array.isArray(copy.boxes) ? copy.boxes : [];
        copy.messages = Array.isArray(copy.messages) ? copy.messages : [];
        return copy;
      }
    };

    /* -----------------------------------------------------------------------
     * 8. 交互式视觉画布与显微工具控制器 CanvasController
     *    支持：自适应缩放、滚轮锚点缩放、拖拽平移、90°旋转、ROI 局部框选、
     *          7×7 像素级放大镜取色仪、2D 目标检测框双向联动
     * ----------------------------------------------------------------------- */
    const CanvasController = {
      scale: 1,
      fitScale: 1,
      tx: 0,
      ty: 0,
      rotation: 0,
      tool: 'pan',       // 'pan' | 'roi' | 'loupe'
      showBbox: true,
      showGrid: false,
      isDragging: false,
      dragStartX: 0,
      dragStartY: 0,
      startTx: 0,
      startTy: 0,
      roiDrawing: false,
      roiStartNorm: null,
      activeRoiData: null,
      loupeSourceCanvas: null,
      loupeSourceCtx: null,
      lastSampledHex: '#000000',

      init() {
        this.stageEl = document.getElementById('imageStage');
        this.layerEl = document.getElementById('canvasTransformLayer');
        this.imgEl = document.getElementById('previewImage');
        this.bboxLayerEl = document.getElementById('bboxOverlayLayer');
        this.gridEl = document.getElementById('gridOverlay');
        this.roiBoxEl = document.getElementById('roiSelectionBox');
        this.roiDimTagEl = document.getElementById('roiDimTag');
        this.modeHintEl = document.getElementById('canvasModeHint');
        this.loupeEl = document.getElementById('pixelLoupe');
        this.loupeCanvas = document.getElementById('loupeCanvas');

        this.bindEvents();
      },

      bindEvents() {
        // 工具切换按钮
        document.getElementById('toolPan').addEventListener('click', () => this.setTool('pan'));
        document.getElementById('toolRoi').addEventListener('click', () => this.setTool('roi'));
        document.getElementById('toolLoupe').addEventListener('click', () => this.setTool('loupe'));

        document.getElementById('btnToggleBbox').addEventListener('click', () => this.toggleBbox());
        document.getElementById('btnToggleGrid').addEventListener('click', () => this.toggleGrid());
        document.getElementById('btnRotateImg').addEventListener('click', () => this.rotateClockwise());

        document.getElementById('btnZoomIn').addEventListener('click', () => this.zoomBy(1.25, true));
        document.getElementById('btnZoomOut').addEventListener('click', () => this.zoomBy(0.8, true));
        document.getElementById('btnZoomReset').addEventListener('click', () => this.fitToStage(true));
        document.getElementById('btnZoomActual').addEventListener('click', () => this.zoomActual(true));

        document.getElementById('btnClearRoi').addEventListener('click', () => this.clearRoi());

        // 滚轮以指针位置为中心无级缩放
        this.stageEl.addEventListener('wheel', (e) => {
          if (!AppController.imageState.valid) return;
          e.preventDefault();
          const factor = e.deltaY < 0 ? 1.14 : 0.88;
          const nextScale = Utils.clamp(this.scale * factor, 0.15, 8.0);
          const ratio = nextScale / this.scale;

          const rect = this.stageEl.getBoundingClientRect();
          const cx = rect.left + rect.width / 2 + this.tx;
          const cy = rect.top + rect.height / 2 + this.ty;
          const dx = e.clientX - cx;
          const dy = e.clientY - cy;

          this.tx -= dx * (ratio - 1);
          this.ty -= dy * (ratio - 1);
          this.scale = nextScale;
          this.applyTransform(false);
        }, { passive: false });

        // 指针按下：区分 Pan 平移、ROI 框选与 Loupe 点击复制色值
        this.stageEl.addEventListener('pointerdown', (e) => {
          if (!AppController.imageState.valid || e.button !== 0) return;
          // 若点击在 2D 目标检测框上且当前为平移工具，交由检测框自身 click 处理
          if (this.tool === 'pan' && e.target.closest('.bbox-item')) return;

          if (this.tool === 'loupe') {
            if (!AppController.imageState.features?.pixelAccessible) {
              Toast.warn('当前跨源远程图像受浏览器安全限制，无法读取单像素色值');
              return;
            }
            if (this.lastSampledHex) {
              navigator.clipboard?.writeText(this.lastSampledHex).catch(() => {});
              Toast.success(`已复制取色器 HEX 色值：${this.lastSampledHex}`);
            }
            return;
          }

          if (this.tool === 'roi') {
            const pt = this.clientToImageNorm(e.clientX, e.clientY, true);
            if (!pt) return;
            this.roiDrawing = true;
            this.roiStartNorm = pt;
            this.stageEl.setPointerCapture(e.pointerId);
            this.updateRoiVisual(pt.u, pt.v, pt.u, pt.v);
            return;
          }

          // 默认平移模式
          this.isDragging = true;
          this.dragStartX = e.clientX;
          this.dragStartY = e.clientY;
          this.startTx = this.tx;
          this.startTy = this.ty;
          this.stageEl.setPointerCapture(e.pointerId);
          this.updateCursor();
        });

        this.stageEl.addEventListener('pointermove', (e) => {
          if (!AppController.imageState.valid) return;

          if (this.tool === 'loupe') {
            this.updateLoupeHud(e.clientX, e.clientY);
            return;
          }

          if (this.roiDrawing && this.roiStartNorm) {
            const pt = this.clientToImageNorm(e.clientX, e.clientY, true);
            if (pt) {
              this.updateRoiVisual(this.roiStartNorm.u, this.roiStartNorm.v, pt.u, pt.v);
            }
            return;
          }

          if (this.isDragging) {
            this.tx = this.startTx + (e.clientX - this.dragStartX);
            this.ty = this.startTy + (e.clientY - this.dragStartY);
            this.applyTransform(false);
          }
        });

        const endPointer = (e) => {
          if (this.isDragging) {
            this.isDragging = false;
            this.updateCursor();
          }
          if (this.roiDrawing) {
            this.roiDrawing = false;
            const pt = this.clientToImageNorm(e.clientX, e.clientY, true);
            if (pt && this.roiStartNorm) {
              this.finalizeRoiSelection(this.roiStartNorm, pt);
            }
          }
        };

        this.stageEl.addEventListener('pointerup', endPointer);
        this.stageEl.addEventListener('pointercancel', endPointer);
        this.stageEl.addEventListener('pointerleave', () => {
          this.loupeEl.classList.add('hidden');
        });

        // 视口尺寸变化时如果在初始自适应状态附近，保持平稳响应
        window.addEventListener('resize', () => {
          if (AppController.imageState.valid && Math.abs(this.tx) < 2 && Math.abs(this.ty) < 2) {
            this.fitToStage(false);
          }
        });
      },

      preparePixelSampler() {
        this.loupeSourceCanvas = null;
        this.loupeSourceCtx = null;
        const f = AppController.imageState.features;
        if (!AppController.imageState.valid || !f?.pixelAccessible) return;
        try {
          const nw = this.imgEl.naturalWidth;
          const nh = this.imgEl.naturalHeight;
          const c = document.createElement('canvas');
          const scale = Math.min(1, 1600 / Math.max(nw, nh));
          c.width = Math.max(16, Math.round(nw * scale));
          c.height = Math.max(16, Math.round(nh * scale));
          const ctx = c.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(this.imgEl, 0, 0, c.width, c.height);
          this.loupeSourceCanvas = c;
          this.loupeSourceCtx = ctx;
        } catch {
          this.loupeSourceCanvas = null;
        }
      },

      setTool(nextTool) {
        this.tool = nextTool;
        ['pan', 'roi', 'loupe'].forEach(t => {
          const btnId = t === 'pan' ? 'toolPan' : (t === 'roi' ? 'toolRoi' : 'toolLoupe');
          document.getElementById(btnId).classList.toggle('active', t === nextTool);
        });
        this.loupeEl.classList.add('hidden');

        if (nextTool === 'roi') {
          this.modeHintEl.textContent = '局部框选模式：在图像上按住鼠标拖拽框定分析区域';
          this.modeHintEl.classList.remove('hidden');
        } else if (nextTool === 'loupe') {
          this.modeHintEl.textContent = '像素取色仪模式：移动检视显微网格，点击复制 HEX';
          this.modeHintEl.classList.remove('hidden');
        } else {
          this.modeHintEl.classList.add('hidden');
        }
        this.updateCursor();
      },

      updateCursor() {
        if (!AppController.imageState.valid) {
          this.stageEl.style.cursor = 'default';
          return;
        }
        if (this.tool === 'roi' || this.tool === 'loupe') {
          this.stageEl.style.cursor = 'crosshair';
        } else {
          this.stageEl.style.cursor = this.isDragging ? 'grabbing' : 'grab';
        }
      },

      toggleBbox(forceVal) {
        this.showBbox = typeof forceVal === 'boolean' ? forceVal : !this.showBbox;
        document.getElementById('btnToggleBbox').classList.toggle('active', this.showBbox);
        this.bboxLayerEl.classList.toggle('hidden', !this.showBbox);
      },

      toggleGrid() {
        this.showGrid = !this.showGrid;
        document.getElementById('btnToggleGrid').classList.toggle('active', this.showGrid);
        this.gridEl.classList.toggle('visible', this.showGrid);
      },

      rotateClockwise() {
        if (!AppController.imageState.valid) return;
        this.rotation = (this.rotation + 90) % 360;
        this.fitToStage(true);
      },

      fitToStage(smooth = true) {
        if (!AppController.imageState.valid) return;
        const nw = this.imgEl.naturalWidth || 800;
        const nh = this.imgEl.naturalHeight || 600;
        const stageRect = this.stageEl.getBoundingClientRect();
        const pad = 36;
        const availW = Math.max(120, stageRect.width - pad);
        const availH = Math.max(120, stageRect.height - pad);

        const isRotated90 = this.rotation === 90 || this.rotation === 270;
        const effW = isRotated90 ? nh : nw;
        const effH = isRotated90 ? nw : nh;

        this.fitScale = Math.min(availW / effW, availH / effH, 1.5);
        this.scale = this.fitScale;
        this.tx = 0;
        this.ty = 0;
        this.applyTransform(smooth);
      },

      zoomActual(smooth = true) {
        if (!AppController.imageState.valid) return;
        this.scale = 1;
        this.tx = 0;
        this.ty = 0;
        this.applyTransform(smooth);
      },

      zoomBy(factor, smooth = true) {
        if (!AppController.imageState.valid) return;
        this.scale = Utils.clamp(this.scale * factor, 0.15, 8.0);
        this.applyTransform(smooth);
      },

      applyTransform(smooth = false) {
        if (smooth) {
          this.layerEl.classList.add('smooth-transform');
        } else {
          this.layerEl.classList.remove('smooth-transform');
        }
        this.layerEl.style.transform = `translate3d(${this.tx.toFixed(1)}px, ${this.ty.toFixed(1)}px, 0) scale(${this.scale.toFixed(4)}) rotate(${this.rotation}deg)`;
        document.getElementById('btnZoomReset').textContent = `${Math.round(this.scale * 100)}%`;
      },

      /**
       * 将屏幕指针坐标逆向解算为未变换原始图像的归一化坐标 (u, v) ∈ [0, 1]
       */
      clientToImageNorm(clientX, clientY, clampToBounds = false) {
        const nw = this.imgEl.naturalWidth;
        const nh = this.imgEl.naturalHeight;
        if (!nw || !nh) return null;

        const stageRect = this.stageEl.getBoundingClientRect();
        const cx = stageRect.left + stageRect.width / 2 + this.tx;
        const cy = stageRect.top + stageRect.height / 2 + this.ty;

        const sx = (clientX - cx) / this.scale;
        const sy = (clientY - cy) / this.scale;

        let ix = sx, iy = sy;
        if (this.rotation === 90) {
          ix = sy;
          iy = -sx;
        } else if (this.rotation === 180) {
          ix = -sx;
          iy = -sy;
        } else if (this.rotation === 270) {
          ix = -sy;
          iy = sx;
        }

        const px = ix + nw / 2;
        const py = iy + nh / 2;
        let u = px / nw;
        let v = py / nh;

        if (!clampToBounds && (u < 0 || u > 1 || v < 0 || v > 1)) {
          return null;
        }
        u = Utils.clamp(u, 0, 1);
        v = Utils.clamp(v, 0, 1);
        return {
          u,
          v,
          px: Utils.clamp(Math.round(u * nw), 0, nw - 1),
          py: Utils.clamp(Math.round(v * nh), 0, nh - 1)
        };
      },

      updateRoiVisual(u1, v1, u2, v2) {
        const xmin = Math.min(u1, u2);
        const xmax = Math.max(u1, u2);
        const ymin = Math.min(v1, v2);
        const ymax = Math.max(v1, v2);

        this.roiBoxEl.classList.remove('hidden');
        this.roiBoxEl.style.left = `${(xmin * 100).toFixed(2)}%`;
        this.roiBoxEl.style.top = `${(ymin * 100).toFixed(2)}%`;
        this.roiBoxEl.style.width = `${((xmax - xmin) * 100).toFixed(2)}%`;
        this.roiBoxEl.style.height = `${((ymax - ymin) * 100).toFixed(2)}%`;

        const nw = this.imgEl.naturalWidth || 0;
        const nh = this.imgEl.naturalHeight || 0;
        const rw = Math.round((xmax - xmin) * nw);
        const rh = Math.round((ymax - ymin) * nh);
        this.roiDimTagEl.textContent = `${rw} × ${rh} px`;
      },

      finalizeRoiSelection(p1, p2) {
        const nw = this.imgEl.naturalWidth || 1;
        const nh = this.imgEl.naturalHeight || 1;
        const xmin = Math.min(p1.u, p2.u);
        const xmax = Math.max(p1.u, p2.u);
        const ymin = Math.min(p1.v, p2.v);
        const ymax = Math.max(p1.v, p2.v);

        if ((xmax - xmin) * nw < 14 || (ymax - ymin) * nh < 14) {
          this.clearRoi();
          return;
        }

        const normBox = [
          Math.round(ymin * 1000),
          Math.round(xmin * 1000),
          Math.round(ymax * 1000),
          Math.round(xmax * 1000)
        ];
        const roiAnalysis = VisualAnalyzer.analyzeRoiRegion(this.imgEl, normBox);
        roiAnalysis.normBox = normBox;
        this.activeRoiData = roiAnalysis;

        // 更新右侧提问器上方的 ROI 附件预览卡片
        const bar = document.getElementById('roiAttachmentBar');
        const thumb = document.getElementById('roiThumbImg');
        const coordText = document.getElementById('roiCoordText');
        bar.classList.remove('hidden');
        if (roiAnalysis.dataUrl) {
          thumb.src = roiAnalysis.dataUrl;
          thumb.classList.remove('hidden');
        } else {
          thumb.classList.add('hidden');
        }
        coordText.textContent = `归一化 [${normBox.join(', ')}] · ${roiAnalysis.pixelRect.w}×${roiAnalysis.pixelRect.h}px${roiAnalysis.avgHex ? ` · 主色 ${roiAnalysis.avgHex}` : ''}`;

        // 选框完成后自动切回平移模式避免误操作，并引导提问
        this.setTool('pan');
        const qInput = document.getElementById('questionInput');
        qInput.placeholder = '已锁定局部 ROI 选框！输入针对该局部细节的问题（Enter 立即分析）...';
        qInput.focus();
        Toast.info('已锁定局部感兴趣区域 (ROI)，可直接针对该区域提问');
      },

      clearRoi() {
        this.activeRoiData = null;
        this.roiBoxEl.classList.add('hidden');
        document.getElementById('roiAttachmentBar').classList.add('hidden');
        document.getElementById('questionInput').placeholder = '输入关于图像的任何问题（Enter 发送，Shift+Enter 换行）...';
      },

      updateLoupeHud(clientX, clientY) {
        const pt = this.clientToImageNorm(clientX, clientY, false);
        if (!pt || !this.loupeSourceCanvas || !this.loupeSourceCtx) {
          this.loupeEl.classList.add('hidden');
          return;
        }

        const sw = this.loupeSourceCanvas.width;
        const sh = this.loupeSourceCanvas.height;
        const cx = Utils.clamp(Math.floor(pt.u * sw), 0, sw - 1);
        const cy = Utils.clamp(Math.floor(pt.v * sh), 0, sh - 1);

        // 采样 9×7 显微像素邻域
        const cols = 9, rows = 7;
        const halfC = Math.floor(cols / 2), halfR = Math.floor(rows / 2);
        const lctx = this.loupeCanvas.getContext('2d');
        const cw = this.loupeCanvas.width;
        const ch = this.loupeCanvas.height;
        const cellW = cw / cols;
        const cellH = ch / rows;

        lctx.clearRect(0, 0, cw, ch);
        let centerHex = '#000000';

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const sx = Utils.clamp(cx + (c - halfC), 0, sw - 1);
            const sy = Utils.clamp(cy + (r - halfR), 0, sh - 1);
            const pixel = this.loupeSourceCtx.getImageData(sx, sy, 1, 1).data;
            const hex = VisualAnalyzer.toHex(pixel[0], pixel[1], pixel[2]);
            if (r === halfR && c === halfC) centerHex = hex;

            lctx.fillStyle = hex;
            lctx.fillRect(c * cellW, r * cellH, Math.ceil(cellW), Math.ceil(cellH));
            lctx.strokeStyle = 'rgba(255,255,255,0.08)';
            lctx.lineWidth = 0.5;
            lctx.strokeRect(c * cellW, r * cellH, cellW, cellH);
          }
        }

        // 高亮中心十字像素格
        lctx.strokeStyle = '#ffffff';
        lctx.lineWidth = 1.75;
        lctx.strokeRect(halfC * cellW + 0.5, halfR * cellH + 0.5, cellW - 1, cellH - 1);

        this.lastSampledHex = centerHex;
        document.getElementById('loupeCoord').textContent = `X:${pt.px} Y:${pt.py}`;
        document.getElementById('loupeSwatch').style.backgroundColor = centerHex;
        document.getElementById('loupeHex').textContent = centerHex;

        // 定位浮动框并防止溢出视口右/下边界
        const offset = 18;
        const hudW = 142, hudH = 132;
        const left = (clientX + offset + hudW > window.innerWidth - 8) ? (clientX - hudW - offset) : (clientX + offset);
        const top = (clientY + offset + hudH > window.innerHeight - 8) ? (clientY - hudH - offset) : (clientY + offset);
        this.loupeEl.style.left = `${Math.max(8, left)}px`;
        this.loupeEl.style.top = `${Math.max(8, top)}px`;
        this.loupeEl.classList.remove('hidden');
      },

      renderBoxes(boxes = []) {
        this.bboxLayerEl.innerHTML = '';
        const countBadge = document.getElementById('bboxCountBadge');
        countBadge.textContent = String(boxes.length);

        boxes.forEach((b, idx) => {
          if (!Array.isArray(b.box_2d) || b.box_2d.length !== 4) return;
          const [ymin, xmin, ymax, xmax] = b.box_2d;
          const color = BBOX_PALETTE[idx % BBOX_PALETTE.length];

          const item = document.createElement('div');
          item.className = `bbox-item${ymin < 48 ? ' tag-inside' : ''}`;
          item.dataset.bboxIndex = String(idx);
          item.style.setProperty('--bbox-color', color);
          item.style.top = `${(ymin / 10).toFixed(2)}%`;
          item.style.left = `${(xmin / 10).toFixed(2)}%`;
          item.style.height = `${Math.max(1.2, (ymax - ymin) / 10).toFixed(2)}%`;
          item.style.width = `${Math.max(1.2, (xmax - xmin) / 10).toFixed(2)}%`;
          item.title = `点击针对「${b.label}」深入提问`;

          const confStr = b.confidence ? ` ${Math.round(b.confidence * 100)}%` : '';
          item.innerHTML = `<span class="bbox-tag">${Utils.escapeHtml(b.label)}${confStr}</span>`;

          item.addEventListener('click', (e) => {
            e.stopPropagation();
            const qInput = document.getElementById('questionInput');
            qInput.value = `请重点分析画面中「${b.label}」的外观细节、状态特征及其在场景中的作用。`;
            if (window.innerWidth < 1024) {
              AppController.switchMobilePane('chat');
            }
            qInput.focus();
            document.getElementById('inputWrapper').classList.add('pulse-attention');
            setTimeout(() => document.getElementById('inputWrapper').classList.remove('pulse-attention'), 1600);
            Toast.info(`已填充实体「${b.label}」追问指令，按 Enter 即可发送`);
          });

          this.bboxLayerEl.appendChild(item);
        });

        this.bboxLayerEl.classList.toggle('hidden', !this.showBbox);
      },

      highlightBox(index, active) {
        if (active && !this.showBbox) {
          this.toggleBbox(true);
        }
        const target = this.bboxLayerEl.querySelector(`.bbox-item[data-bbox-index="${index}"]`);
        if (target) {
          target.classList.toggle('highlighted', active);
        }
      }
    };

    /* -----------------------------------------------------------------------
     * 9. WebRTC 实时光学相机采集模块 CameraController
     * ----------------------------------------------------------------------- */
    const CameraController = {
      stream: null,

      async open() {
        const modal = document.getElementById('cameraModal');
        const video = document.getElementById('cameraVideo');
        const statusMsg = document.getElementById('cameraStatusMsg');
        const snapBtn = document.getElementById('btnSnapPhoto');

        modal.classList.add('open');
        video.srcObject = null;
        statusMsg.classList.remove('hidden');
        statusMsg.textContent = '正在请求系统光学摄像头权限...';
        snapBtn.disabled = true;

        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          statusMsg.textContent = '当前浏览器环境不支持 WebRTC 实时相机接口，请使用本地上传。';
          return;
        }

        try {
          this.stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'environment', width: { ideal: 1600 }, height: { ideal: 1080 } },
            audio: false
          });
          video.srcObject = this.stream;
          await video.play().catch(() => {});
          statusMsg.classList.add('hidden');
          snapBtn.disabled = false;
        } catch (err) {
          statusMsg.textContent = `无法启用摄像头（${err.name || '权限受限或未接入硬件'}），请改用本地文件上传。`;
        }
      },

      captureAndLoad() {
        const video = document.getElementById('cameraVideo');
        if (!this.stream || !video.videoWidth) return;

        const c = document.createElement('canvas');
        c.width = video.videoWidth;
        c.height = video.videoHeight;
        c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
        const dataUrl = c.toDataURL('image/jpeg', 0.92);
        const tsName = `相机实拍_${Utils.formatTime(Date.now()).replace(/:/g, '')}`;

        this.close();
        AppController.loadImageSource({
          src: dataUrl,
          sourceLabel: `相机实拍 · ${tsName}`,
          sampleMeta: null
        });
      },

      close() {
        if (this.stream) {
          this.stream.getTracks().forEach(t => t.stop());
          this.stream = null;
        }
        const video = document.getElementById('cameraVideo');
        if (video) video.srcObject = null;
        document.getElementById('cameraModal').classList.remove('open');
      }
    };

    /* -----------------------------------------------------------------------
     * 10. Ctrl+K 全局命令面板 CommandPalette
     * ----------------------------------------------------------------------- */
    const CommandPalette = {
      isOpen: false,
      activeIndex: 0,
      filteredCommands: [],

      getCommands() {
        return [
          { id: 'detect_now',   icon: 'scan-search',        title: '立即运行 2D 空间目标检测',       hint: '标注物体归一化坐标', action: () => AppController.quickRunDetection() },
          { id: 'new_session',  icon: 'plus-circle',        title: '新建多模态视觉分析会话',         hint: 'Session',          action: () => AppController.createNewSession() },
          { id: 'tool_roi',     icon: 'crop',               title: '启用局部感兴趣区域 (ROI) 框选',  hint: '快捷键 R',          action: () => CanvasController.setTool('roi') },
          { id: 'tool_loupe',   icon: 'pipette',            title: '启用 7×7 像素放大镜与取色仪',     hint: '快捷键 I',          action: () => CanvasController.setTool('loupe') },
          { id: 'tool_pan',     icon: 'hand',               title: '切换至画布自由平移缩放工具',      hint: '快捷键 V',          action: () => CanvasController.setTool('pan') },
          { id: 'toggle_hist',  icon: 'bar-chart-3',        title: '展开 / 收起 RGB 与亮度通道直方图', hint: 'Telemetry',         action: () => AppController.toggleHistogramDrawer() },
          { id: 'toggle_grid',  icon: 'grid-3x3',           title: '开关三分构图辅助参考线',         hint: '快捷键 G',          action: () => CanvasController.toggleGrid() },
          { id: 'mode_extract', icon: 'file-json-2',        title: '切换至「结构化提取」工作模式',    hint: 'JSON + 表格',      action: () => AppController.setTaskMode('extract') },
          { id: 'mode_qa',      icon: 'message-square',     title: '切换至「智能问答」工作模式',      hint: 'VQA',              action: () => AppController.setTaskMode('qa') },
          { id: 'engine_cfg',   icon: 'sliders-horizontal', title: '配置推理引擎 (Gemini 4 / 本地网关)', hint: 'API Config',    action: () => AppController.openEngineModal() },
          { id: 'theme_switch', icon: 'sun-moon',           title: '切换暗色 / 亮色工业主题',        hint: 'Obsidian / Light', action: () => AppController.toggleTheme() },
          { id: 'sample_cafe',  icon: 'coffee',             title: '载入校准样本：晨光咖啡桌',       hint: '室内办公静物',      action: () => AppController.selectSample('cafe') },
          { id: 'sample_alp',   icon: 'mountain-snow',      title: '载入校准样本：雪山镜面湖',       hint: '高山风光摄影',      action: () => AppController.selectSample('alpine') },
          { id: 'sample_neon',  icon: 'sparkles',           title: '载入校准样本：雨夜霓虹巷',       hint: '城市夜景 OCR',     action: () => AppController.selectSample('neon') },
          { id: 'export_md',    icon: 'file-text',          title: '导出 Markdown 视觉审计报告 (.md)', hint: 'Export',          action: () => AppController.exportMarkdownReport() },
          { id: 'export_json',  icon: 'braces',             title: '导出 JSON 遥测与对话数据包 (.json)', hint: 'Export',        action: () => AppController.exportJsonPacket() },
          { id: 'export_png',   icon: 'image-down',         title: '导出带 2D 标注框合成图像 (.png)',  hint: 'Export',          action: () => AppController.exportAnnotatedPng() },
          { id: 'replay_tour',  icon: 'compass',            title: '重新播放产品交互式聚光灯导览',    hint: 'Onboarding',       action: () => TutorialEngine.start() }
        ];
      },

      open() {
        this.isOpen = true;
        const modal = document.getElementById('commandPaletteModal');
        const input = document.getElementById('cmdSearchInput');
        modal.classList.add('open');
        input.value = '';
        this.activeIndex = 0;
        this.renderList('');
        setTimeout(() => input.focus(), 30);
      },

      close() {
        this.isOpen = false;
        document.getElementById('commandPaletteModal').classList.remove('open');
      },

      renderList(query) {
        const q = (query || '').trim().toLowerCase();
        const all = this.getCommands();
        this.filteredCommands = q
          ? all.filter(c => c.title.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q) || c.id.includes(q))
          : all;
        this.activeIndex = 0;
        this.paintActiveList();
      },

      paintActiveList() {
        const listEl = document.getElementById('cmdList');
        if (!this.filteredCommands.length) {
          listEl.innerHTML = `<div class="py-8 text-center text-xs" style="color: var(--text-muted);">未找到匹配的命令，请尝试其他关键字</div>`;
          return;
        }

        listEl.innerHTML = this.filteredCommands.map((cmd, idx) => `
          <button type="button" data-cmd-idx="${idx}" role="option" aria-selected="${idx === this.activeIndex}"
            class="w-full px-3 py-2 rounded-xl text-left flex items-center justify-between gap-3 text-xs transition-colors ${idx === this.activeIndex ? 'bg-blue-600 text-white' : 'vp-btn-ghost'}">
            <span class="flex items-center gap-2.5 min-w-0">
              <i data-lucide="${cmd.icon}" class="w-3.5 h-3.5 shrink-0 ${idx === this.activeIndex ? 'text-white' : 'text-blue-500'}"></i>
              <span class="truncate font-medium">${Utils.escapeHtml(cmd.title)}</span>
            </span>
            <span class="text-[10px] font-mono shrink-0 ${idx === this.activeIndex ? 'text-blue-100' : 'opacity-60'}">${Utils.escapeHtml(cmd.hint)}</span>
          </button>
        `).join('');
        Utils.refreshIcons(listEl);

        const activeBtn = listEl.querySelector(`[data-cmd-idx="${this.activeIndex}"]`);
        activeBtn?.scrollIntoView({ block: 'nearest' });
      },

      executeIndex(idx) {
        const item = this.filteredCommands[idx];
        if (!item) return;
        this.close();
        item.action();
      }
    };

    /* -----------------------------------------------------------------------
     * 11. 视口自适应聚光灯导览引擎 TutorialEngine
     * ----------------------------------------------------------------------- */
    const TutorialEngine = {
      STORAGE_KEY: 'vp_enterprise_tour_seen_v24',
      active: false,
      currentIndex: 0,
      steps: [
        {
          targetId: 'tourInputArea',
          mobilePane: 'sidebar',
          title: '多源光学采集与容错校验',
          desc: '支持本地拖拽、Ctrl+V 剪贴板粘贴、远程 URL 跨源探测及 WebRTC 相机实拍；内置严格的体积与断链拦截机制。'
        },
        {
          targetId: 'tourSampleFeatures',
          mobilePane: 'sidebar',
          title: '预标定校准样本与持久化会话',
          desc: '内置 3 张高清多场景基准样张（含像素级 2D 目标框），所有分析会话均通过 IndexedDB 自动持久化保存。'
        },
        {
          targetId: 'canvasToolbar',
          mobilePane: 'canvas',
          title: '工业级视觉画布与显微工具链',
          desc: '自由缩放平移画布，随时启用「局部框选 ROI」针对细节追问、「取色仪」检视 7×7 像素网格，或一键运行 2D 目标检测。'
        },
        {
          targetId: 'telemetryDock',
          mobilePane: 'canvas',
          title: '实时多通道直方图与显著性遥测',
          desc: '客户端离屏解算亮度、对比度、色温、主色板（点击即可复制 HEX），展开抽屉即可检视 RGB+L 波形直方图与九宫格边缘能量。'
        },
        {
          targetId: 'tourQuestionArea',
          mobilePane: 'chat',
          title: 'Gemini 4 流式智能体与审计导出',
          desc: '支持智能问答、目标检测、结构化提取三大模式；可无缝切换离线引擎、Gemini 4 Interactions SSE 或本地网关，并一键导出 Markdown/JSON/PNG 报告。'
        }
      ],

      start() {
        // 确保桌面端侧边栏展开以便前两步聚光灯准确定位
        document.getElementById('workspaceSidebar').classList.remove('collapsed');
        this.active = true;
        this.currentIndex = 0;
        document.getElementById('tourBackdrop').classList.add('active');
        document.getElementById('tourSpotlight').classList.remove('hidden');
        document.getElementById('tourCard').classList.remove('hidden');
        this.renderStep();
      },

      stop(markSeen = true) {
        this.active = false;
        document.getElementById('tourBackdrop').classList.remove('active');
        document.getElementById('tourSpotlight').classList.add('hidden');
        document.getElementById('tourCard').classList.add('hidden');
        if (markSeen) {
          try { localStorage.setItem(this.STORAGE_KEY, '1'); } catch {}
        }
      },

      renderStep() {
        if (!this.active) return;
        const step = this.steps[this.currentIndex];
        if (window.innerWidth < 1024 && step.mobilePane) {
          AppController.switchMobilePane(step.mobilePane);
        }

        document.getElementById('tourStepBadge').textContent = `STEP ${this.currentIndex + 1} / ${this.steps.length}`;
        document.getElementById('tourTitle').textContent = step.title;
        document.getElementById('tourDesc').textContent = step.desc;

        const prevBtn = document.getElementById('btnTourPrev');
        const nextBtn = document.getElementById('btnTourNext');
        prevBtn.disabled = this.currentIndex === 0;
        nextBtn.textContent = this.currentIndex === this.steps.length - 1 ? '开始使用' : '下一步';

        const dotsEl = document.getElementById('tourDots');
        dotsEl.innerHTML = this.steps.map((_, idx) => `
          <span class="h-1.5 rounded-full transition-all ${idx === this.currentIndex ? 'w-5 bg-blue-500' : 'w-1.5 bg-slate-500/40'}"></span>
        `).join('');

        requestAnimationFrame(() => this.positionSpotlight());
      },

      positionSpotlight() {
        if (!this.active) return;
        const step = this.steps[this.currentIndex];
        const target = document.getElementById(step.targetId);
        if (!target) return;

        const rect = target.getBoundingClientRect();
        const spot = document.getElementById('tourSpotlight');
        const card = document.getElementById('tourCard');
        const pad = 6;

        spot.style.top = `${Math.max(4, rect.top - pad)}px`;
        spot.style.left = `${Math.max(4, rect.left - pad)}px`;
        spot.style.width = `${Math.min(window.innerWidth - 8, rect.width + pad * 2)}px`;
        spot.style.height = `${Math.min(window.innerHeight - 8, rect.height + pad * 2)}px`;

        const cardW = Math.min(360, window.innerWidth - 24);
        const cardH = card.offsetHeight || 185;
        let top = rect.bottom + 14;
        let left = rect.left;

        // 若下方空间不足则置于目标上方；若仍不足则贴视口安全边距
        if (top + cardH > window.innerHeight - 12) {
          top = rect.top - cardH - 14;
        }
        if (top < 12) {
          top = Math.max(12, Math.min(window.innerHeight - cardH - 12, rect.top + 16));
          left = rect.right + 14;
          if (left + cardW > window.innerWidth - 12) {
            left = Math.max(12, rect.left - cardW - 14);
          }
        }
        left = Utils.clamp(left, 12, window.innerWidth - cardW - 12);
        top = Utils.clamp(top, 12, window.innerHeight - cardH - 12);

        card.style.left = `${left}px`;
        card.style.top = `${top}px`;
      }
    };

    /* -----------------------------------------------------------------------
     * 12. 企业级主工作台应用控制器 AppController
     * ----------------------------------------------------------------------- */
    const AppController = {
      THEME_KEY: 'vp_enterprise_theme_v24',
      ENGINE_CFG_KEY: 'vp_enterprise_engine_cfg_v24',
      ENGINE_SECRET_SESSION_KEY: 'vp_enterprise_api_key_session',

      theme: 'dark',
      taskMode: 'qa', // 'qa' | 'detect' | 'extract'
      mobilePane: 'canvas',
      histogramOpen: false,
      isBusy: false,
      abortController: null,
      loadSeq: 0,

      sessions: [],
      currentSession: null,

      imageState: {
        valid: false,
        sourceLabel: '',
        sampleMeta: null,
        externalUrl: null,
        features: null
      },

      engineConfig: {
        mode: 'local', // 'local' | 'gemini' | 'gateway' | 'openai'
        model: 'gemini-4-hydrogen',
        endpoint: 'http://127.0.0.1:8000',
        apiKey: '',
        rememberSession: false
      },
      draftEngineMode: 'local',

      async init() {
        this.restorePreferences();
        CanvasController.init();
        this.renderSampleGallery();
        this.bindGlobalEvents();
        Utils.refreshIcons();

        await SessionStore.init();
        const saved = await SessionStore.listAll();
        this.sessions = saved.map(s => SessionStore.hydrate(s)).filter(Boolean);

        if (this.sessions.length > 0) {
          await this.activateSession(this.sessions[0].id);
        } else {
          await this.createNewSession('cafe');
        }

        // 首次访问延迟 450ms 启动丝滑聚光灯导览
        try {
          if (!localStorage.getItem(TutorialEngine.STORAGE_KEY)) {
            setTimeout(() => TutorialEngine.start(), 450);
          }
        } catch {}
      },

      restorePreferences() {
        try {
          const savedTheme = localStorage.getItem(this.THEME_KEY);
          if (savedTheme === 'light' || savedTheme === 'dark') {
            this.applyTheme(savedTheme);
          } else {
            this.applyTheme('dark');
          }

          const rawCfg = localStorage.getItem(this.ENGINE_CFG_KEY);
          if (rawCfg) {
            const parsed = JSON.parse(rawCfg);
            this.engineConfig = { ...this.engineConfig, ...parsed, apiKey: '' };
          }
          const sessionKey = sessionStorage.getItem(this.ENGINE_SECRET_SESSION_KEY);
          if (sessionKey) {
            this.engineConfig.apiKey = sessionKey;
            this.engineConfig.rememberSession = true;
          }
        } catch {}
        this.updateEngineHeaderBadge();
      },

      applyTheme(themeName) {
        this.theme = themeName;
        document.documentElement.setAttribute('data-theme', themeName);
        document.getElementById('themeIconDark')?.classList.toggle('hidden', themeName === 'light');
        document.getElementById('themeIconLight')?.classList.toggle('hidden', themeName === 'dark');
        try { localStorage.setItem(this.THEME_KEY, themeName); } catch {}

        if (this.histogramOpen && this.imageState.valid) {
          VisualAnalyzer.renderHistogram(document.getElementById('histogramCanvas'), this.imageState.features?.histograms);
        }
      },

      toggleTheme() {
        this.applyTheme(this.theme === 'dark' ? 'light' : 'dark');
        Toast.info(`已切换至${this.theme === 'dark' ? '曜石暗色' : '工作室亮色'}主题`);
      },

      switchMobilePane(pane) {
        this.mobilePane = pane;
        document.querySelectorAll('.mobile-pane-btn').forEach(btn => {
          btn.classList.toggle('active', btn.dataset.mobilePane === pane);
        });
        const sidebar = document.getElementById('workspaceSidebar');
        const canvas = document.getElementById('visionCanvasPane');
        const chat = document.getElementById('agentCopilotPane');

        if (window.innerWidth < 1024) {
          sidebar.classList.toggle('hidden', pane !== 'sidebar');
          sidebar.classList.toggle('flex', pane === 'sidebar');
          canvas.classList.toggle('hidden', pane !== 'canvas');
          canvas.classList.toggle('flex', pane === 'canvas');
          chat.classList.toggle('hidden', pane !== 'chat');
          chat.classList.toggle('flex', pane === 'chat');
          if (pane === 'canvas' && this.imageState.valid) {
            requestAnimationFrame(() => CanvasController.fitToStage(false));
          }
        }
      },

      renderSampleGallery() {
        const grid = document.getElementById('sampleGrid');
        grid.innerHTML = SAMPLE_GALLERY.map(s => `
          <button type="button" data-sample-id="${s.id}" class="sample-card group relative rounded-lg overflow-hidden border transition-all text-left aspect-[4/3] focus:outline-none" style="border-color: var(--border-default);">
            <img src="${s.src}" alt="${Utils.escapeHtml(s.title)}" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
            <div class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-1.5 py-1">
              <div class="text-[10px] font-semibold text-white truncate">${Utils.escapeHtml(s.title)}</div>
            </div>
          </button>
        `).join('');

        grid.querySelectorAll('.sample-card').forEach(btn => {
          btn.addEventListener('click', () => this.selectSample(btn.dataset.sampleId));
        });
      },

      highlightActiveSampleCard(sampleId) {
        document.querySelectorAll('.sample-card').forEach(btn => {
          const active = btn.dataset.sampleId === sampleId;
          btn.style.borderColor = active ? 'var(--accent-primary)' : 'var(--border-default)';
          btn.style.boxShadow = active ? '0 0 0 2px rgba(59,130,246,0.35)' : 'none';
        });
      },

      /* -------------------- 多会话管理 -------------------- */
      async createNewSession(defaultSampleId = 'cafe') {
        if (this.isBusy) this.stopActiveStream();
        const sample = SAMPLE_GALLERY.find(s => s.id === defaultSampleId) || SAMPLE_GALLERY[0];
        const session = {
          id: Utils.uid('sess'),
          title: `${sample.title} · 视觉分析`,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          sampleId: sample.id,
          sourceLabel: `校准样本 · ${sample.title}`,
          imageSrc: sample.src,
          externalUrl: null,
          boxes: [...sample.boxes],
          messages: [],
          previousInteractionId: null
        };
        this.sessions.unshift(session);
        await SessionStore.save(session);
        await this.activateSession(session.id);
      },

      async activateSession(sessionId) {
        const target = this.sessions.find(s => s.id === sessionId);
        if (!target) return;
        if (this.isBusy) this.stopActiveStream();

        this.currentSession = target;
        this.renderSessionList();
        CanvasController.clearRoi();

        const sampleMeta = target.sampleId ? SAMPLE_GALLERY.find(s => s.id === target.sampleId) : null;
        await this.loadImageSource({
          src: target.imageSrc,
          sourceLabel: target.sourceLabel,
          sampleMeta,
          externalUrl: target.externalUrl,
          preserveSessionMessages: true
        });
      },

      async deleteSession(sessionId, ev) {
        ev?.stopPropagation();
        if (this.isBusy && this.currentSession?.id === sessionId) {
          this.stopActiveStream();
        }
        this.sessions = this.sessions.filter(s => s.id !== sessionId);
        await SessionStore.remove(sessionId);

        if (this.sessions.length === 0) {
          await this.createNewSession('cafe');
        } else if (this.currentSession?.id === sessionId) {
          await this.activateSession(this.sessions[0].id);
        } else {
          this.renderSessionList();
        }
      },

      renderSessionList() {
        const listEl = document.getElementById('sessionList');
        if (!this.sessions.length) {
          listEl.innerHTML = `<div class="text-[11px] py-4 text-center" style="color: var(--text-muted);">暂无历史会话</div>`;
          return;
        }

        listEl.innerHTML = this.sessions.map(s => {
          const active = this.currentSession?.id === s.id;
          const turnCount = Math.floor((s.messages?.length || 0) / 2);
          return `
            <div data-sess-id="${s.id}" class="sess-item group rounded-lg px-2.5 py-2 cursor-pointer flex items-center justify-between gap-2 transition-all border ${active ? 'vp-elevated' : 'border-transparent hover:bg-slate-500/10'}"
              style="${active ? 'border-color: var(--border-accent);' : ''}">
              <div class="min-w-0 flex-1">
                <div class="text-xs font-medium truncate" style="color: var(--text-primary);">${Utils.escapeHtml(s.title)}</div>
                <div class="text-[10px] flex items-center gap-1.5 mt-0.5 tabular-nums" style="color: var(--text-muted);">
                  <span>${turnCount} 轮对话</span>
                  <span>·</span>
                  <span>${Utils.formatTime(s.updatedAt)}</span>
                </div>
              </div>
              <button type="button" data-del-sess="${s.id}" class="opacity-0 group-hover:opacity-100 vp-btn vp-btn-ghost p-1 hover:text-rose-500" title="删除该会话" aria-label="删除会话">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          `;
        }).join('');

        Utils.refreshIcons(listEl);

        listEl.querySelectorAll('.sess-item').forEach(el => {
          el.addEventListener('click', () => this.activateSession(el.dataset.sessId));
        });
        listEl.querySelectorAll('[data-del-sess]').forEach(btn => {
          btn.addEventListener('click', (e) => this.deleteSession(btn.dataset.delSess, e));
        });
      },

      /* -------------------- 图像加载与光学解码管线 -------------------- */
      selectSample(sampleId) {
        const sample = SAMPLE_GALLERY.find(s => s.id === sampleId);
        if (!sample) return;
        this.loadImageSource({
          src: sample.src,
          sourceLabel: `校准样本 · ${sample.title}`,
          sampleMeta: sample,
          externalUrl: null,
          preserveSessionMessages: false
        });
      },

      async loadImageSource({ src, sourceLabel, sampleMeta = null, externalUrl = null, preserveSessionMessages = false }) {
        const seq = ++this.loadSeq;
        this.hideImageError();
        this.hideQuestionError();
        CanvasController.clearRoi();
        CanvasController.rotation = 0;

        const loadingEl = document.getElementById('imgLoadingOverlay');
        const emptyEl = document.getElementById('stageEmptyState');
        const layerEl = document.getElementById('canvasTransformLayer');
        const imgEl = document.getElementById('previewImage');
        const srcTag = document.getElementById('imageSourceTag');

        loadingEl.classList.remove('hidden');

        // 若是外部 http(s) 直链，优先尝试 crossOrigin='anonymous' 解锁像素分析；失败则自动回退普通展示模式
        const tryDecode = (allowCors) => new Promise((resolve, reject) => {
          const probe = new Image();
          if (allowCors && /^https?:/i.test(src)) {
            probe.crossOrigin = 'anonymous';
          }
          const timer = setTimeout(() => {
            probe.src = '';
            reject(new Error('TIMEOUT'));
          }, 12000);

          probe.onload = () => {
            clearTimeout(timer);
            if (!probe.naturalWidth || !probe.naturalHeight) {
              reject(new Error('INVALID_DIM'));
            } else {
              resolve({ probe, corsEnabled: allowCors });
            }
          };
          probe.onerror = () => {
            clearTimeout(timer);
            reject(new Error('LOAD_ERROR'));
          };
          probe.src = src;
        });

        try {
          let decoded;
          if (/^https?:/i.test(src)) {
            try {
              decoded = await tryDecode(true);
            } catch {
              decoded = await tryDecode(false);
            }
          } else {
            decoded = await tryDecode(false);
          }

          if (seq !== this.loadSeq) return;

          if (decoded.corsEnabled && /^https?:/i.test(src)) {
            imgEl.crossOrigin = 'anonymous';
          } else {
            imgEl.removeAttribute('crossOrigin');
          }
          imgEl.src = src;
          await new Promise(r => {
            if (imgEl.complete && imgEl.naturalWidth) return r();
            imgEl.onload = () => r();
            imgEl.onerror = () => r();
          });

          const features = VisualAnalyzer.analyze(decoded.probe);
          this.imageState = {
            valid: true,
            sourceLabel,
            sampleMeta,
            externalUrl: externalUrl || (/^https?:/i.test(src) ? src : null),
            features
          };

          loadingEl.classList.add('hidden');
          emptyEl.classList.add('hidden');
          layerEl.classList.remove('hidden');

          srcTag.textContent = sourceLabel;
          srcTag.classList.remove('hidden');
          this.highlightActiveSampleCard(sampleMeta?.id || null);

          // 同步更新当前会话数据
          if (this.currentSession) {
            this.currentSession.sampleId = sampleMeta?.id || null;
            this.currentSession.sourceLabel = sourceLabel;
            this.currentSession.externalUrl = this.imageState.externalUrl;
            this.currentSession.imageSrc = sampleMeta ? sampleMeta.src : (features.base64DataUrl || src);

            if (!preserveSessionMessages) {
              this.currentSession.title = `${sourceLabel.replace(/^(校准样本|本地文件|相机实拍|远程直链)\s*·\s*/, '')} · 视觉分析`;
              this.currentSession.messages = [];
              this.currentSession.previousInteractionId = null;
              this.currentSession.boxes = sampleMeta ? [...sampleMeta.boxes] : [...(features.heuristicBoxes || [])];
            }
            this.currentSession.updatedAt = Date.now();
            await SessionStore.save(this.currentSession);
            this.renderSessionList();
          }

          CanvasController.preparePixelSampler();
          CanvasController.fitToStage(false);
          CanvasController.updateCursor();
          CanvasController.renderBoxes(this.currentSession?.boxes || []);

          this.renderTelemetryBar(features);
          this.renderQuickPrompts();
          this.renderChatStream();

          if (window.innerWidth < 1024 && this.mobilePane === 'sidebar') {
            this.switchMobilePane('canvas');
          }
        } catch (err) {
          if (seq !== this.loadSeq) return;
          loadingEl.classList.add('hidden');

          // 若当前已有有效图像，保留原画布不致空白崩溃，仅弹出显著顶部错误横幅；若尚无有效图像则置空状态
          const reason = err.message === 'TIMEOUT'
            ? '目标图像服务器超过 12 秒无响应，请检查网络连通性或更换链接。'
            : '无法解码该图像资源（可能为 404 断链、防盗链拦截或非标准损坏文件）。已自动拦截异常输入并保护当前工作区。';
          this.showImageError('图像资源加载失败 (容错保护已触发)', reason);

          if (!this.imageState.valid) {
            layerEl.classList.add('hidden');
            srcTag.classList.add('hidden');
            emptyEl.classList.remove('hidden');
          }
        }
      },

      handleLocalFile(file) {
        const check = InputValidator.validateFile(file);
        if (!check.ok) {
          this.showImageError(check.title, check.detail);
          Toast.error(check.title);
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 24) || '本地图像';
          this.loadImageSource({
            src: reader.result,
            sourceLabel: `本地文件 · ${cleanName}`,
            sampleMeta: null
          });
        };
        reader.onerror = () => {
          this.showImageError('本地文件读取异常', '浏览器未能读取该文件字节流，请检查文件权限后重试。');
        };
        reader.readAsDataURL(file);
      },

      handleUrlLoad(rawUrl) {
        const check = InputValidator.validateUrl(rawUrl);
        if (!check.ok) {
          this.showImageError(check.title, check.detail);
          return;
        }
        let host = '远程图像';
        try { host = new URL(check.url).hostname; } catch {}
        this.loadImageSource({
          src: check.url,
          sourceLabel: `远程直链 · ${host}`,
          sampleMeta: null,
          externalUrl: check.url
        });
      },

      showImageError(title, detail) {
        const banner = document.getElementById('imageErrorBanner');
        document.getElementById('imageErrorTitle').textContent = title;
        document.getElementById('imageErrorDesc').textContent = detail;
        banner.classList.remove('hidden');
        banner.classList.remove('shake-error');
        void banner.offsetWidth;
        banner.classList.add('shake-error');
      },

      hideImageError() {
        document.getElementById('imageErrorBanner').classList.add('hidden');
      },

      /* -------------------- 遥测船坞与直方图渲染 -------------------- */
      renderTelemetryBar(f) {
        document.getElementById('metaRes').textContent = f ? `${f.width}×${f.height}` : '--';
        document.getElementById('metaBright').textContent = f?.pixelAccessible ? `${f.brightness}%` : '受限';
        document.getElementById('metaContrast').textContent = f?.pixelAccessible ? `${f.contrast}%` : '受限';
        document.getElementById('metaSat').textContent = f?.pixelAccessible ? `${f.saturation}%` : '受限';
        document.getElementById('metaTone').textContent = f?.warmthLabel || '--';
        document.getElementById('metaFocus').textContent = f?.pixelAccessible ? f.focusZone : '--';

        const swatchWrap = document.getElementById('paletteSwatches');
        if (f?.palette?.length) {
          swatchWrap.innerHTML = f.palette.slice(0, 5).map(c => `
            <button type="button" data-hex="${c.hex}" title="${c.name} ${c.hex} (${c.pct}%) · 点击复制"
              class="w-4 h-4 rounded border border-white/25 transition-transform hover:scale-125 focus:outline-none"
              style="background:${c.hex};"></button>
          `).join('');
          swatchWrap.querySelectorAll('[data-hex]').forEach(btn => {
            btn.addEventListener('click', () => {
              navigator.clipboard?.writeText(btn.dataset.hex).catch(() => {});
              Toast.success(`已复制主色板色值：${btn.dataset.hex}`);
            });
          });
        } else {
          swatchWrap.innerHTML = '';
        }

        // 九宫格显著性矩阵
        const gridEl = document.getElementById('saliencyGrid');
        const norms = f?.zoneNormalized || new Array(9).fill(0.15);
        gridEl.innerHTML = norms.map((val, i) => {
          const alpha = (0.15 + val * 0.8).toFixed(2);
          return `<div class="rounded-[2px]" style="background: rgba(56, 189, 248, ${alpha});" title="区域 #${i + 1} 能量 ${(val * 100).toFixed(0)}%"></div>`;
        }).join('');

        document.getElementById('metaEdgeDetail').textContent = f?.pixelAccessible
          ? `复杂度 ${f.edgeDensity}/100`
          : '跨源像素受保护';
        document.getElementById('metaColorSpaceNote').textContent = f?.pixelAccessible
          ? `sRGB 采样 (${f.sampleMatrix})`
          : '本地上传解锁波形';

        if (this.histogramOpen) {
          VisualAnalyzer.renderHistogram(document.getElementById('histogramCanvas'), f?.histograms || null);
        }
      },

      toggleHistogramDrawer() {
        this.histogramOpen = !this.histogramOpen;
        const drawer = document.getElementById('histogramDrawer');
        const btn = document.getElementById('btnToggleHistogram');
        drawer.classList.toggle('hidden', !this.histogramOpen);
        btn.classList.toggle('active', this.histogramOpen);

        if (this.histogramOpen) {
          requestAnimationFrame(() => {
            VisualAnalyzer.renderHistogram(document.getElementById('histogramCanvas'), this.imageState.features?.histograms || null);
          });
        }
      },

      /* -------------------- 任务模式与快捷指令 -------------------- */
      setTaskMode(mode) {
        this.taskMode = mode;
        ['qa', 'detect', 'extract'].forEach(m => {
          const btnId = m === 'qa' ? 'modeQA' : (m === 'detect' ? 'modeDetect' : 'modeExtract');
          const el = document.getElementById(btnId);
          el.classList.toggle('active', m === mode);
          el.setAttribute('aria-selected', String(m === mode));
        });
        this.renderQuickPrompts();
      },

      renderQuickPrompts() {
        const wrap = document.getElementById('quickPrompts');
        const sample = this.imageState.sampleMeta;
        let list = [];

        if (sample && sample.prompts?.[this.taskMode]) {
          list = sample.prompts[this.taskMode];
        } else if (this.taskMode === 'detect') {
          list = ['检测并标出画面中的所有显著物体位置', '定位画面核心视觉主体区域'];
        } else if (this.taskMode === 'extract') {
          list = ['输出图像光学遥测指标与实体结构化 JSON 报告', '生成画面主色板与视觉构图审计表格'];
        } else {
          list = [
            '全面解析这张图片的视觉主体、光影影调与构图特征',
            '分析画面的冷暖色彩搭配与商业视觉应用场景',
            '识别画面中可能包含的文字或关键细节信息'
          ];
        }

        wrap.innerHTML = list.map(p => `
          <button type="button" data-prompt="${Utils.escapeHtml(p)}"
            class="vp-btn vp-btn-secondary px-2.5 py-1 text-[11px] rounded-full shrink-0 hover:border-blue-500/50">
            <i data-lucide="sparkles" class="w-3 h-3 text-blue-500"></i>
            <span>${Utils.escapeHtml(p)}</span>
          </button>
        `).join('');
        Utils.refreshIcons(wrap);

        wrap.querySelectorAll('[data-prompt]').forEach(btn => {
          btn.addEventListener('click', () => {
            if (this.isBusy) return;
            document.getElementById('questionInput').value = btn.dataset.prompt;
            this.submitQuestion();
          });
        });
      },

      quickRunDetection() {
        if (!this.imageState.valid) {
          this.showQuestionError('请先载入有效图像后再运行目标检测。', 'NO_IMAGE');
          return;
        }
        if (this.isBusy) return;
        this.setTaskMode('detect');
        if (window.innerWidth < 1024) this.switchMobilePane('chat');
        document.getElementById('questionInput').value = '检测并标出画面中所有显著核心目标的精确空间坐标';
        this.submitQuestion();
      },

      /* -------------------- 对话流渲染与智能体执行管线 -------------------- */
      renderChatStream() {
        const streamEl = document.getElementById('chatStream');
        const msgs = this.currentSession?.messages || [];
        const turnCount = Math.floor(msgs.length / 2);
        document.getElementById('msgCountBadge').textContent = `${turnCount} 轮`;

        if (msgs.length === 0) {
          const f = this.imageState.features;
          const engineText = this.getEngineShortName();
          streamEl.innerHTML = `
            <div class="vp-elevated rounded-2xl p-4 my-auto flex flex-col gap-3">
              <div class="flex items-center gap-2.5">
                <div class="w-8 h-8 rounded-xl bg-blue-600/15 text-blue-500 flex items-center justify-center shrink-0">
                  <i data-lucide="bot" class="w-4 h-4"></i>
                </div>
                <div>
                  <h3 class="text-xs font-semibold">VisionPulse 多模态智能体已就绪</h3>
                  <p class="text-[11px]" style="color: var(--text-secondary);">当前引擎：${Utils.escapeHtml(engineText)}</p>
                </div>
              </div>
              <p class="text-xs leading-relaxed" style="color: var(--text-secondary);">
                ${this.imageState.valid
                  ? `已完成对「<strong style="color:var(--text-primary)">${Utils.escapeHtml(this.imageState.sourceLabel)}</strong>」(${f?.width}×${f?.height}) 的视觉预检。您可以直接提问、使用画布<strong>局部框选 (ROI)</strong> 追问细节，或切换上方模式执行 <strong>2D 目标检测</strong> 与 <strong>JSON 结构化提取</strong>。`
                  : '请先从左侧工作区上传本地图片、粘贴图像链接或选择校准样本。'}
              </p>
              <div class="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                <button type="button" id="welcomeBtnDetect" class="vp-btn vp-btn-secondary py-2 px-2.5 justify-start">
                  <i data-lucide="scan-search" class="w-3.5 h-3.5 text-emerald-500"></i>
                  <span>一键 2D 空间目标定位</span>
                </button>
                <button type="button" id="welcomeBtnExtract" class="vp-btn vp-btn-secondary py-2 px-2.5 justify-start">
                  <i data-lucide="file-json-2" class="w-3.5 h-3.5 text-amber-500"></i>
                  <span>生成 JSON 视觉审计表</span>
                </button>
              </div>
            </div>
          `;
          Utils.refreshIcons(streamEl);
          document.getElementById('welcomeBtnDetect')?.addEventListener('click', () => this.quickRunDetection());
          document.getElementById('welcomeBtnExtract')?.addEventListener('click', () => {
            this.setTaskMode('extract');
            document.getElementById('questionInput').value = '输出完整的视觉特征、色彩遥测与空间实体 JSON 审计报告';
            this.submitQuestion();
          });
          return;
        }

        const sessionBoxes = this.currentSession?.boxes || [];
        streamEl.innerHTML = msgs.map((m, idx) => this.buildMessageHtml(m, idx, sessionBoxes)).join('');
        Utils.refreshIcons(streamEl);
        streamEl.scrollTop = streamEl.scrollHeight;
      },

      buildMessageHtml(msg, idx, sessionBoxes) {
        if (msg.role === 'user') {
          const roiBadge = msg.roiMeta
            ? `<div class="mb-1.5 inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-black/25 text-[10px] font-mono text-amber-200">
                 ${msg.roiMeta.thumb ? `<img src="${msg.roiMeta.thumb}" alt="ROI" class="w-5 h-5 rounded object-cover border border-amber-300/40" />` : ''}
                 <span>ROI [${msg.roiMeta.normBox.join(', ')}]</span>
               </div>`
            : '';
          return `
            <div class="group flex flex-col items-end gap-1">
              <div class="max-w-[88%] rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-xs leading-relaxed shadow-sm" style="background: var(--msg-user-bg); color: var(--msg-user-text);">
                ${roiBadge}
                <div class="whitespace-pre-wrap break-words">${Utils.escapeHtml(msg.content)}</div>
              </div>
              <div class="flex items-center gap-2 px-1 text-[10px] opacity-0 group-hover:opacity-100 transition-opacity" style="color: var(--text-muted);">
                <span>${Utils.formatTime(msg.timestamp)}</span>
                <button type="button" data-edit-msg="${idx}" class="hover:text-blue-500">编辑重发</button>
              </div>
            </div>
          `;
        }

        // Assistant message
        const thoughtHtml = msg.thought
          ? `<details class="mb-2 rounded-lg vp-subtle px-2.5 py-1.5 text-[11px]">
               <summary class="cursor-pointer font-medium select-none" style="color: var(--text-secondary);">多模态推理思考链摘要</summary>
               <p class="mt-1 leading-relaxed" style="color: var(--text-muted);">${Utils.escapeHtml(msg.thought)}</p>
             </details>`
          : '';

        const stats = msg.stats || {};
        const statsLine = [
          stats.engineLabel || 'VisionPulse',
          stats.ttftMs ? `TTFT ${stats.ttftMs}ms` : null,
          stats.totalMs ? `耗时 ${(stats.totalMs / 1000).toFixed(2)}s` : null,
          stats.tokens ? `${stats.tokens} tok` : null
        ].filter(Boolean).join(' · ');

        return `
          <div class="group flex flex-col items-start gap-1">
            <div class="w-full rounded-2xl rounded-tl-sm p-3.5 border shadow-sm" style="background: var(--msg-agent-bg); border-color: var(--border-default);">
              ${thoughtHtml}
              <div class="vp-markdown">${MarkdownRenderer.render(msg.content, sessionBoxes)}</div>
              ${msg.aborted ? `<div class="mt-2 text-[11px] text-amber-500 font-medium">[生成已被用户手动中止]</div>` : ''}
              ${msg.isError ? `<div class="mt-1 text-[11px] text-rose-500 font-medium">建议检查引擎密钥/网关连接，或切换回「离线视觉引擎 Pro」。</div>` : ''}
              <div class="mt-2.5 pt-2 border-t flex items-center justify-between gap-2 flex-wrap text-[10px] tabular-nums" style="border-color: var(--border-default); color: var(--text-muted);">
                <span class="font-mono truncate">${Utils.escapeHtml(statsLine)}</span>
                <div class="flex items-center gap-1">
                  <button type="button" data-copy-plain="${idx}" class="vp-btn vp-btn-ghost px-1.5 py-1 text-[10px]" title="复制纯文本">
                    <i data-lucide="copy" class="w-3 h-3"></i> 文本
                  </button>
                  <button type="button" data-copy-md="${idx}" class="vp-btn vp-btn-ghost px-1.5 py-1 text-[10px]" title="复制原始 Markdown">
                    <i data-lucide="file-code" class="w-3 h-3"></i> MD
                  </button>
                  <button type="button" data-speak-msg="${idx}" class="vp-btn vp-btn-ghost px-1.5 py-1 text-[10px]" title="语音播报回答">
                    <i data-lucide="volume-2" class="w-3 h-3"></i>
                  </button>
                  <button type="button" data-regen-msg="${idx}" class="vp-btn vp-btn-ghost px-1.5 py-1 text-[10px]" title="重新生成该轮回答">
                    <i data-lucide="refresh-cw" class="w-3 h-3"></i>
                  </button>
                </div>
              </div>
            </div>
          </div>
        `;
      },

      showQuestionError(msg, code) {
        const tip = document.getElementById('questionErrorTip');
        document.getElementById('questionErrorText').textContent = msg;
        tip.classList.remove('hidden');
        tip.classList.add('flex');

        const wrapper = document.getElementById('inputWrapper');
        wrapper.classList.remove('shake-error');
        void wrapper.offsetWidth;
        wrapper.classList.add('shake-error');

        if (code === 'NO_IMAGE') {
          const inputArea = document.getElementById('tourInputArea');
          inputArea.classList.remove('pulse-attention');
          void inputArea.offsetWidth;
          inputArea.classList.add('pulse-attention');
        }
      },

      hideQuestionError() {
        const tip = document.getElementById('questionErrorTip');
        tip.classList.add('hidden');
        tip.classList.remove('flex');
      },

      setPipelineStage(activeStep, statusLabel) {
        const bar = document.getElementById('pipelineBar');
        bar.classList.remove('hidden');
        document.getElementById('pipelineTelemetry').textContent = statusLabel || '';

        document.querySelectorAll('#pipelineSteps .pipe-step').forEach(el => {
          const s = Number(el.dataset.step);
          const dot = el.querySelector('.pipe-dot');
          if (s < activeStep) {
            el.style.color = 'var(--accent-emerald)';
            dot.className = 'pipe-dot w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0';
          } else if (s === activeStep) {
            el.style.color = 'var(--accent-primary)';
            dot.className = 'pipe-dot w-1.5 h-1.5 rounded-full bg-blue-500 animate-ping shrink-0';
          } else {
            el.style.color = 'var(--text-muted)';
            dot.className = 'pipe-dot w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0';
          }
        });
      },

      setBusyUI(busy, statusText = '就绪') {
        this.isBusy = busy;
        document.getElementById('btnAsk').classList.toggle('hidden', busy);
        document.getElementById('btnStopStream').classList.toggle('hidden', !busy);
        document.getElementById('scanOverlay').classList.toggle('active', busy);
        document.getElementById('scanPillWrap').classList.toggle('hidden', !busy);
        if (busy) {
          document.getElementById('scanStatusText').textContent = statusText;
        }

        const badge = document.getElementById('agentStatusBadge');
        if (busy) {
          badge.className = 'inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-500 border border-blue-500/30 tabular-nums';
          badge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-blue-500 animate-ping"></span>${Utils.escapeHtml(statusText)}`;
        } else {
          badge.className = 'inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-500 border border-emerald-500/25 tabular-nums';
          badge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>就绪`;
        }
      },

      stopActiveStream() {
        if (this.abortController) {
          this.abortController.abort();
          this.abortController = null;
        }
      },

      async submitQuestion(overrideQuestion = null) {
        if (this.isBusy) return;
        const qInput = document.getElementById('questionInput');
        const rawText = overrideQuestion !== null ? overrideQuestion : qInput.value;
        const check = InputValidator.validateQuestion(rawText, this.imageState.valid);

        if (!check.ok) {
          this.showQuestionError(check.message, check.code);
          return;
        }
        this.hideQuestionError();

        const question = check.question;
        qInput.value = '';

        const roiSnapshot = CanvasController.activeRoiData ? { ...CanvasController.activeRoiData } : null;
        const userMsg = {
          id: Utils.uid('u'),
          role: 'user',
          content: question,
          taskMode: this.taskMode,
          roiMeta: roiSnapshot ? { normBox: roiSnapshot.normBox, thumb: roiSnapshot.dataUrl } : null,
          timestamp: Date.now()
        };

        const priorHistory = [...(this.currentSession?.messages || [])];
        this.currentSession.messages.push(userMsg);
        this.renderChatStream();

        // 创建流式实时挂载 DOM 气泡
        const streamEl = document.getElementById('chatStream');
        const liveWrap = document.createElement('div');
        liveWrap.className = 'flex flex-col items-start gap-1';
        liveWrap.innerHTML = `
          <div class="w-full rounded-2xl rounded-tl-sm p-3.5 border shadow-sm" style="background: var(--msg-agent-bg); border-color: var(--border-accent);">
            <div class="live-thought hidden mb-2 rounded-lg vp-subtle px-2.5 py-1.5 text-[11px]" style="color: var(--text-secondary);"></div>
            <div class="live-skeleton space-y-2 py-1">
              <div class="h-3 w-3/5 rounded shimmer-bar"></div>
              <div class="h-3 w-4/5 rounded shimmer-bar"></div>
            </div>
            <div class="live-md vp-markdown hidden"></div>
          </div>
        `;
        streamEl.appendChild(liveWrap);
        streamEl.scrollTop = streamEl.scrollHeight;

        const thoughtBox = liveWrap.querySelector('.live-thought');
        const skeletonBox = liveWrap.querySelector('.live-skeleton');
        const mdBox = liveWrap.querySelector('.live-md');

        this.abortController = new AbortController();
        const signal = this.abortController.signal;
        const tStart = performance.now();
        let ttftMs = null;
        let streamedText = '';
        let streamedThought = '';

        try {
          this.setBusyUI(true, '正在校验与编码视觉信号...');
          this.setPipelineStage(0, '校验输入通过');
          await Utils.sleep(90, signal);

          this.setPipelineStage(1, `${this.imageState.features?.width}×${this.imageState.features?.height} 特征就绪`);
          await Utils.sleep(100, signal);

          const engineLabel = this.getEngineShortName();
          this.setBusyUI(true, `${engineLabel} 深度推理中...`);
          this.setPipelineStage(2, `请求 ${engineLabel}`);

          const onThought = (txt) => {
            streamedThought = txt;
            thoughtBox.textContent = `思考链：${txt}`;
            thoughtBox.classList.remove('hidden');
          };

          const onDelta = (chunk) => {
            if (ttftMs === null) {
              ttftMs = Math.round(performance.now() - tStart);
              skeletonBox.classList.add('hidden');
              mdBox.classList.remove('hidden');
              this.setBusyUI(true, '正在流式生成分析结果...');
              this.setPipelineStage(3, `TTFT ${ttftMs}ms · 流式输出中`);
            }
            streamedText += chunk;
            mdBox.innerHTML = MarkdownRenderer.render(streamedText, this.currentSession?.boxes || []) + '<span class="stream-cursor"></span>';
            streamEl.scrollTop = streamEl.scrollHeight;
          };

          let result;
          if (this.engineConfig.mode === 'gemini') {
            result = await GeminiInteractionsEngine.execute({
              question,
              taskMode: this.taskMode,
              imageState: this.imageState,
              roiData: roiSnapshot,
              config: this.engineConfig,
              previousInteractionId: this.currentSession.previousInteractionId,
              onThought,
              onDelta,
              signal
            });
          } else if (this.engineConfig.mode === 'gateway') {
            result = await LocalGatewayEngine.execute({
              question,
              taskMode: this.taskMode,
              imageState: this.imageState,
              roiData: roiSnapshot,
              config: this.engineConfig,
              previousInteractionId: this.currentSession.previousInteractionId,
              onDelta,
              signal
            });
          } else if (this.engineConfig.mode === 'openai') {
            result = await OpenAICompatibleEngine.execute({
              question,
              taskMode: this.taskMode,
              imageState: this.imageState,
              roiData: roiSnapshot,
              config: this.engineConfig,
              onDelta,
              signal
            });
          } else {
            result = await LocalVisionEnginePro.execute({
              question,
              taskMode: this.taskMode,
              imageState: this.imageState,
              roiData: roiSnapshot,
              history: priorHistory,
              onThought,
              onDelta,
              signal
            });
          }

          const totalMs = Math.round(performance.now() - tStart);
          if (result.interactionId) {
            this.currentSession.previousInteractionId = result.interactionId;
          }
          if (Array.isArray(result.boxes) && result.boxes.length > 0) {
            this.currentSession.boxes = result.boxes;
            CanvasController.toggleBbox(true);
            CanvasController.renderBoxes(result.boxes);
          }

          this.currentSession.messages.push({
            id: Utils.uid('a'),
            role: 'assistant',
            content: result.text || streamedText,
            thought: streamedThought || null,
            stats: {
              engineLabel,
              ttftMs: ttftMs ?? totalMs,
              totalMs,
              tokens: result.tokens || 0
            },
            timestamp: Date.now()
          });

          this.setPipelineStage(4, `完成 · 总耗时 ${(totalMs / 1000).toFixed(2)}s`);
        } catch (err) {
          const totalMs = Math.round(performance.now() - tStart);
          if (err.name === 'AbortError') {
            this.currentSession.messages.push({
              id: Utils.uid('a'),
              role: 'assistant',
              content: streamedText || '已根据您的指令停止本次流式推理。',
              thought: streamedThought || null,
              aborted: true,
              stats: { engineLabel: this.getEngineShortName(), ttftMs, totalMs },
              timestamp: Date.now()
            });
            Toast.info('已中止智能体流式输出');
          } else {
            this.currentSession.messages.push({
              id: Utils.uid('a'),
              role: 'assistant',
              content: `**推理请求未完成**：${err.message || '未知连接异常'}`,
              isError: true,
              stats: { engineLabel: this.getEngineShortName(), totalMs },
              timestamp: Date.now()
            });
            Toast.error('多模态推理请求异常');
          }
          document.getElementById('pipelineBar').classList.add('hidden');
        } finally {
          this.abortController = null;
          this.setBusyUI(false);
          this.currentSession.updatedAt = Date.now();
          await SessionStore.save(this.currentSession);
          this.renderSessionList();
          this.renderChatStream();
        }
      },

      /* -------------------- 引擎配置与连通性探针 -------------------- */
      getEngineShortName() {
        const m = this.engineConfig.mode;
        if (m === 'gemini') return `Gemini · ${this.engineConfig.model || 'gemini-4-hydrogen'}`;
        if (m === 'gateway') return `企业本地网关 · ${this.engineConfig.model || 'gemini-4-hydrogen'}`;
        if (m === 'openai') return `OpenAI 网关 · ${this.engineConfig.model || 'gpt-4o'}`;
        return '离线视觉引擎 Pro';
      },

      updateEngineHeaderBadge() {
        const dot = document.getElementById('engineDot');
        const label = document.getElementById('engineLabel');
        label.textContent = this.getEngineShortName();

        const colors = {
          local: 'bg-emerald-500',
          gemini: 'bg-blue-500',
          gateway: 'bg-sky-500',
          openai: 'bg-amber-500'
        };
        dot.className = `w-2 h-2 rounded-full shrink-0 ${colors[this.engineConfig.mode] || 'bg-emerald-500'}`;
      },

      openEngineModal() {
        this.draftEngineMode = this.engineConfig.mode;
        const modal = document.getElementById('engineModal');
        const selectEl = document.getElementById('cfgModelSelect');
        const customInput = document.getElementById('cfgCustomModel');

        const presetValues = [...selectEl.options].map(o => o.value).filter(v => v !== 'custom');
        if (presetValues.includes(this.engineConfig.model)) {
          selectEl.value = this.engineConfig.model;
          customInput.classList.add('hidden');
        } else {
          selectEl.value = 'custom';
          customInput.value = this.engineConfig.model || '';
          customInput.classList.remove('hidden');
        }

        document.getElementById('cfgEndpoint').value = this.engineConfig.endpoint || 'http://127.0.0.1:8000';
        document.getElementById('cfgApiKey').value = this.engineConfig.apiKey || '';
        document.getElementById('cfgRememberSession').checked = Boolean(this.engineConfig.rememberSession);
        document.getElementById('pingResultBox').classList.add('hidden');

        this.syncEngineModalFields();
        modal.classList.add('open');
      },

      syncEngineModalFields() {
        const m = this.draftEngineMode;
        document.querySelectorAll('.engine-opt-card').forEach(card => {
          const active = card.dataset.engineOpt === m;
          card.style.borderColor = active ? 'var(--accent-primary)' : 'var(--border-default)';
          card.style.backgroundColor = active ? 'var(--bg-active)' : 'var(--bg-elevated)';
        });

        const paramPanel = document.getElementById('engineParamPanel');
        const endpointWrap = document.getElementById('endpointFieldWrap');
        const optionalHint = document.getElementById('apiKeyOptionalHint');
        const endpointInput = document.getElementById('cfgEndpoint');

        if (m === 'local') {
          paramPanel.classList.add('hidden');
          paramPanel.classList.remove('flex');
        } else {
          paramPanel.classList.remove('hidden');
          paramPanel.classList.add('flex');
          endpointWrap.classList.toggle('hidden', m === 'gemini');
          optionalHint.classList.toggle('hidden', m !== 'gateway');

          if (m === 'gateway' && (!endpointInput.value || endpointInput.value.includes('openai.com'))) {
            endpointInput.value = 'http://127.0.0.1:8000';
          } else if (m === 'openai' && (!endpointInput.value || endpointInput.value.includes('127.0.0.1:8000'))) {
            endpointInput.value = 'https://api.openai.com/v1/chat/completions';
          }
        }
      },

      readModalEngineDraft() {
        const selectVal = document.getElementById('cfgModelSelect').value;
        const customVal = document.getElementById('cfgCustomModel').value.trim();
        const model = selectVal === 'custom' ? (customVal || 'gpt-4o') : selectVal;
        return {
          mode: this.draftEngineMode,
          model,
          endpoint: document.getElementById('cfgEndpoint').value.trim(),
          apiKey: document.getElementById('cfgApiKey').value.trim(),
          rememberSession: document.getElementById('cfgRememberSession').checked
        };
      },

      async pingDraftEngine() {
        const draft = this.readModalEngineDraft();
        const box = document.getElementById('pingResultBox');
        box.classList.remove('hidden');
        box.className = 'text-[11px] px-2.5 py-1.5 rounded-lg font-mono vp-panel';
        box.textContent = '正在执行端到端连通性探测...';

        const t0 = performance.now();
        try {
          if (draft.mode === 'local') {
            box.className = 'text-[11px] px-2.5 py-1.5 rounded-lg font-mono bg-emerald-500/12 text-emerald-500 border border-emerald-500/30';
            box.textContent = '✓ 离线视觉引擎算子就绪 (0ms 本地零延迟)';
            return;
          }
          if (draft.mode === 'gateway') {
            const base = (draft.endpoint || 'http://127.0.0.1:8000').replace(/\/+$/, '').replace(/\/api\/chat\/stream$/, '');
            const resp = await fetch(`${base}/api/health`);
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const data = await resp.json();
            const ms = Math.round(performance.now() - t0);
            box.className = 'text-[11px] px-2.5 py-1.5 rounded-lg font-mono bg-emerald-500/12 text-emerald-500 border border-emerald-500/30';
            box.textContent = `✓ 本地网关在线 (${ms}ms) · 服务端密钥: ${data.api_key_configured ? '已托管' : '未配置(需前端传入)'}`;
            return;
          }
          if (draft.mode === 'gemini') {
            if (!draft.apiKey) throw new Error('请先输入 Google Gemini API Key');
            const resp = await fetch(GeminiInteractionsEngine.ENDPOINT, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': draft.apiKey,
                'Api-Revision': '2026-05-20'
              },
              body: JSON.stringify({ model: draft.model || 'gemini-4-hydrogen', input: 'ping' })
            });
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const ms = Math.round(performance.now() - t0);
            box.className = 'text-[11px] px-2.5 py-1.5 rounded-lg font-mono bg-emerald-500/12 text-emerald-500 border border-emerald-500/30';
            box.textContent = `✓ Gemini Interactions API 握手成功 (${ms}ms · ${draft.model})`;
            return;
          }
          if (draft.mode === 'openai') {
            if (!draft.apiKey) throw new Error('请先输入 API Key');
            const resp = await fetch(draft.endpoint || 'https://api.openai.com/v1/chat/completions', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${draft.apiKey}`
              },
              body: JSON.stringify({ model: draft.model, max_tokens: 4, messages: [{ role: 'user', content: 'hi' }] })
            });
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const ms = Math.round(performance.now() - t0);
            box.className = 'text-[11px] px-2.5 py-1.5 rounded-lg font-mono bg-emerald-500/12 text-emerald-500 border border-emerald-500/30';
            box.textContent = `✓ OpenAI 兼容网关握手成功 (${ms}ms)`;
          }
        } catch (err) {
          box.className = 'text-[11px] px-2.5 py-1.5 rounded-lg font-mono bg-rose-500/12 text-rose-500 border border-rose-500/30';
          box.textContent = `✕ 连通性测试未通过：${err.message || '网络不可达'}`;
        }
      },

      saveEngineSettings() {
        const draft = this.readModalEngineDraft();
        this.engineConfig = draft;
        try {
          localStorage.setItem(this.ENGINE_CFG_KEY, JSON.stringify({
            mode: draft.mode,
            model: draft.model,
            endpoint: draft.endpoint,
            rememberSession: draft.rememberSession
          }));
          if (draft.rememberSession && draft.apiKey) {
            sessionStorage.setItem(this.ENGINE_SECRET_SESSION_KEY, draft.apiKey);
          } else {
            sessionStorage.removeItem(this.ENGINE_SECRET_SESSION_KEY);
          }
        } catch {}

        this.updateEngineHeaderBadge();
        document.getElementById('engineModal').classList.remove('open');
        if ((this.currentSession?.messages?.length || 0) === 0) {
          this.renderChatStream();
        }
        Toast.success(`已启用推理引擎：${this.getEngineShortName()}`);
      },

      /* -------------------- 企业级报告与标注导出中心 -------------------- */
      triggerDownload(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
      },

      exportMarkdownReport() {
        document.getElementById('exportDropdown').classList.add('hidden');
        if (!this.currentSession) return;
        const f = this.imageState.features;
        const boxes = this.currentSession.boxes || [];
        const msgs = this.currentSession.messages || [];

        const lines = [
          `# VisionPulse Enterprise 视觉审计报告`,
          `- **会话标题**：${this.currentSession.title}`,
          `- **图像来源**：${this.imageState.sourceLabel || '未载入'}`,
          `- **导出时间**：${new Date().toLocaleString('zh-CN')}`,
          `- **推理引擎**：${this.getEngineShortName()}`,
          ``,
          `## 一、 光学信号遥测指标`,
          f ? [
            `| 指标项 | 实测数值 |`,
            `| :--- | :--- |`,
            `| 分辨率与构图 | ${f.aspectLabel} |`,
            `| 平均亮度 (Luminance) | ${f.pixelAccessible ? f.brightness + '%' : '跨源受限'} |`,
            `| RMS 对比度 | ${f.pixelAccessible ? f.contrast + '%' : '跨源受限'} |`,
            `| 平均饱和度 | ${f.pixelAccessible ? f.saturation + '%' : '跨源受限'} |`,
            `| 色温倾向 | ${f.warmthLabel} |`,
            `| 边缘能量焦点 | ${f.focusZone} (复杂度 ${f.edgeDensity ?? '--'}/100) |`,
            `| 主色调聚类 | ${(f.palette || []).map(c => `${c.name} ${c.hex} (${c.pct}%)`).join(' / ') || '--'} |`
          ].join('\n') : '当前无可用光学指标。',
          ``,
          `## 二、 2D 空间目标检测清单 (${boxes.length} 项)`,
          boxes.length ? [
            `| 序号 | 目标标签 | 类别 | 归一化坐标 [ymin, xmin, ymax, xmax] | 置信度 |`,
            `| :--- | :--- | :--- | :--- | :--- |`,
            ...boxes.map((b, i) => `| ${i + 1} | ${b.label} | ${b.category || '--'} | \`[${b.box_2d.join(', ')}]\` | ${b.confidence ? Math.round(b.confidence * 100) + '%' : '--'} |`)
          ].join('\n') : '暂无目标边界框记录。',
          ``,
          `## 三、 多模态智能体对话记录 (${Math.floor(msgs.length / 2)} 轮)`,
          msgs.length ? msgs.map(m => m.role === 'user'
            ? `### 👤 用户提问 (${Utils.formatTime(m.timestamp)})\n${m.content}`
            : `### 🤖 VisionPulse 回答\n${m.content}`
          ).join('\n\n') : '暂无问答交互记录。'
        ].join('\n');

        const blob = new Blob([lines], { type: 'text/markdown;charset=utf-8' });
        this.triggerDownload(blob, `VisionPulse_Report_${Date.now()}.md`);
        Toast.success('已导出 Markdown 视觉审计报告 (.md)');
      },

      exportJsonPacket() {
        document.getElementById('exportDropdown').classList.add('hidden');
        if (!this.currentSession) return;
        const f = this.imageState.features;

        const packet = {
          schema_version: 'visionpulse.enterprise.v2.4',
          exported_at: new Date().toISOString(),
          engine: this.getEngineShortName(),
          session: {
            id: this.currentSession.id,
            title: this.currentSession.title,
            source_label: this.imageState.sourceLabel
          },
          telemetry: f ? {
            width: f.width,
            height: f.height,
            ratio: f.ratio,
            orientation: f.orientation,
            brightness_pct: f.brightness,
            contrast_pct: f.contrast,
            saturation_pct: f.saturation,
            warmth: f.warmthLabel,
            focus_zone: f.focusZone,
            edge_density: f.edgeDensity,
            palette: f.palette
          } : null,
          spatial_boxes_2d: this.currentSession.boxes || [],
          messages: (this.currentSession.messages || []).map(m => ({
            role: m.role,
            content: m.content,
            thought: m.thought || null,
            roi_meta: m.roiMeta ? { norm_box: m.roiMeta.normBox } : null,
            stats: m.stats || null,
            timestamp: m.timestamp
          }))
        };

        const blob = new Blob([JSON.stringify(packet, null, 2)], { type: 'application/json;charset=utf-8' });
        this.triggerDownload(blob, `VisionPulse_Telemetry_${Date.now()}.json`);
        Toast.success('已导出 JSON 遥测数据包 (.json)');
      },

      exportAnnotatedPng() {
        document.getElementById('exportDropdown').classList.add('hidden');
        if (!this.imageState.valid) {
          Toast.warn('画布暂无有效图像，无法合成导出');
          return;
        }
        if (!this.imageState.features?.pixelAccessible) {
          Toast.warn('远程跨源图像受浏览器安全沙箱限制无法导出画布像素，请下载后本地上传');
          return;
        }
        try {
          const dataUrl = VisualAnalyzer.composeAnnotatedPng(
            document.getElementById('previewImage'),
            this.currentSession?.boxes || []
          );
          const a = document.createElement('a');
          a.href = dataUrl;
          a.download = `VisionPulse_Annotated_${Date.now()}.png`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          Toast.success('已导出带 2D 空间标注的合成图像 (.png)');
        } catch {
          Toast.error('合成标注图像时遇到跨源限制');
        }
      },

      /* -------------------- 全局 DOM 事件绑定与快捷键中枢 -------------------- */
      bindGlobalEvents() {
        // 顶栏按钮
        document.getElementById('btnToggleSidebar').addEventListener('click', () => {
          if (window.innerWidth < 1024) {
            this.switchMobilePane(this.mobilePane === 'sidebar' ? 'canvas' : 'sidebar');
          } else {
            document.getElementById('workspaceSidebar').classList.toggle('collapsed');
            setTimeout(() => CanvasController.fitToStage(true), 250);
          }
        });

        document.getElementById('btnCommandPalette').addEventListener('click', () => CommandPalette.open());
        document.getElementById('btnEngineModal').addEventListener('click', () => this.openEngineModal());
        document.getElementById('btnThemeToggle').addEventListener('click', () => this.toggleTheme());
        document.getElementById('btnArchModal').addEventListener('click', () => document.getElementById('archModal').classList.add('open'));
        document.getElementById('btnCloseArchModal').addEventListener('click', () => document.getElementById('archModal').classList.remove('open'));
        document.getElementById('btnReplayTour').addEventListener('click', () => TutorialEngine.start());

        // 导出下拉菜单
        const exportBtn = document.getElementById('btnExportMenu');
        const exportDrop = document.getElementById('exportDropdown');
        exportBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const willOpen = exportDrop.classList.contains('hidden');
          exportDrop.classList.toggle('hidden', !willOpen);
          exportBtn.setAttribute('aria-expanded', String(willOpen));
        });
        document.addEventListener('click', () => exportDrop.classList.add('hidden'));
        document.getElementById('btnExportMd').addEventListener('click', () => this.exportMarkdownReport());
        document.getElementById('btnExportJson').addEventListener('click', () => this.exportJsonPacket());
        document.getElementById('btnExportPng').addEventListener('click', () => this.exportAnnotatedPng());

        // 移动端面板切换
        document.querySelectorAll('.mobile-pane-btn').forEach(btn => {
          btn.addEventListener('click', () => this.switchMobilePane(btn.dataset.mobilePane));
        });
        window.addEventListener('resize', () => {
          if (window.innerWidth >= 1024) {
            // 恢复桌面三栏布局类名
            const sidebar = document.getElementById('workspaceSidebar');
            const canvas = document.getElementById('visionCanvasPane');
            const chat = document.getElementById('agentCopilotPane');
            sidebar.classList.remove('hidden', 'flex');
            sidebar.classList.add('hidden', 'lg:flex');
            canvas.classList.remove('hidden');
            canvas.classList.add('flex');
            chat.classList.remove('hidden', 'flex');
            chat.classList.add('hidden', 'lg:flex');
          } else {
            this.switchMobilePane(this.mobilePane);
          }
          if (TutorialEngine.active) TutorialEngine.positionSpotlight();
        });

        // 左侧采集源切换与上传
        document.getElementById('btnNewSession').addEventListener('click', () => this.createNewSession('cafe'));
        document.getElementById('btnClearAllSessions').addEventListener('click', async () => {
          await SessionStore.clearAll();
          this.sessions = [];
          await this.createNewSession('cafe');
          Toast.info('已清空全部历史会话并重置工作区');
        });

        const tabUp = document.getElementById('tabUpload');
        const tabUrl = document.getElementById('tabUrl');
        const pUp = document.getElementById('panelUpload');
        const pUrl = document.getElementById('panelUrl');

        tabUp.addEventListener('click', () => {
          tabUp.classList.add('active');
          tabUrl.classList.remove('active');
          pUp.classList.remove('hidden');
          pUrl.classList.add('hidden');
          pUrl.classList.remove('flex');
        });
        tabUrl.addEventListener('click', () => {
          tabUrl.classList.add('active');
          tabUp.classList.remove('active');
          pUrl.classList.remove('hidden');
          pUrl.classList.add('flex');
          pUp.classList.add('hidden');
        });
        document.getElementById('btnOpenCamera').addEventListener('click', () => CameraController.open());

        const dropZone = document.getElementById('dropZone');
        const fileInput = document.getElementById('fileInput');
        dropZone.addEventListener('click', () => fileInput.click());
        dropZone.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
        });
        fileInput.addEventListener('change', () => {
          if (fileInput.files?.[0]) {
            this.handleLocalFile(fileInput.files[0]);
            fileInput.value = '';
          }
        });

        // 全页面拖拽图像快速导入支持
        ['dragenter', 'dragover'].forEach(evName => {
          dropZone.addEventListener(evName, (e) => {
            e.preventDefault();
            dropZone.style.borderColor = 'var(--accent-primary)';
          });
        });
        ['dragleave', 'drop'].forEach(evName => {
          dropZone.addEventListener(evName, (e) => {
            e.preventDefault();
            dropZone.style.borderColor = 'var(--border-strong)';
          });
        });
        dropZone.addEventListener('drop', (e) => {
          const f = e.dataTransfer?.files?.[0];
          if (f) this.handleLocalFile(f);
        });
        window.addEventListener('dragover', e => e.preventDefault());
        window.addEventListener('drop', (e) => {
          if (e.target.closest('#dropZone')) return;
          e.preventDefault();
          const f = e.dataTransfer?.files?.[0];
          if (f && f.type.startsWith('image/')) this.handleLocalFile(f);
        });

        // 全局 Ctrl+V 剪贴板图像粘贴
        window.addEventListener('paste', (e) => {
          const items = e.clipboardData?.items;
          if (!items) return;
          for (const item of items) {
            if (item.type.startsWith('image/')) {
              const blob = item.getAsFile();
              if (blob) {
                e.preventDefault();
                this.handleLocalFile(blob);
                Toast.success('已从系统剪贴板导入图像');
                break;
              }
            }
          }
        });

        // 远程 URL 与断链容错演练
        document.getElementById('btnLoadUrl').addEventListener('click', () => {
          this.handleUrlLoad(document.getElementById('urlInput').value);
        });
        document.getElementById('urlInput').addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            this.handleUrlLoad(e.target.value);
          }
        });
        document.getElementById('btnTestBrokenUrl').addEventListener('click', () => {
          const broken = 'https://invalid-visionpulse-test.example.invalid/broken_404.png';
          document.getElementById('urlInput').value = broken;
          this.handleUrlLoad(broken);
        });
        document.getElementById('btnDismissImgError').addEventListener('click', () => this.hideImageError());

        // 中栏快捷检测与直方图开关
        document.getElementById('btnRunDetectQuick').addEventListener('click', () => this.quickRunDetection());
        document.getElementById('btnToggleHistogram').addEventListener('click', () => this.toggleHistogramDrawer());

        // 右栏模式、清空与表单提交
        document.getElementById('modeQA').addEventListener('click', () => this.setTaskMode('qa'));
        document.getElementById('modeDetect').addEventListener('click', () => this.setTaskMode('detect'));
        document.getElementById('modeExtract').addEventListener('click', () => this.setTaskMode('extract'));

        document.getElementById('btnClearChat').addEventListener('click', async () => {
          if (this.isBusy) this.stopActiveStream();
          if (this.currentSession) {
            this.currentSession.messages = [];
            this.currentSession.previousInteractionId = null;
            this.currentSession.updatedAt = Date.now();
            await SessionStore.save(this.currentSession);
            this.renderSessionList();
            this.renderChatStream();
            document.getElementById('pipelineBar').classList.add('hidden');
            Toast.info('已清空当前会话对话记录');
          }
        });

        document.getElementById('qaForm').addEventListener('submit', (e) => {
          e.preventDefault();
          this.submitQuestion();
        });
        const qInput = document.getElementById('questionInput');
        qInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
            e.preventDefault();
            this.submitQuestion();
          }
        });
        qInput.addEventListener('input', () => this.hideQuestionError());
        document.getElementById('btnStopStream').addEventListener('click', () => this.stopActiveStream());

        // 对话流事件委托：实体框悬停联动、代码复制、消息工具栏
        const streamEl = document.getElementById('chatStream');
        streamEl.addEventListener('mouseover', (e) => {
          const entity = e.target.closest('.entity-ref');
          if (entity) {
            CanvasController.highlightBox(Number(entity.dataset.bboxIndex), true);
          }
        });
        streamEl.addEventListener('mouseout', (e) => {
          const entity = e.target.closest('.entity-ref');
          if (entity) {
            CanvasController.highlightBox(Number(entity.dataset.bboxIndex), false);
          }
        });
        streamEl.addEventListener('click', (e) => {
          const entity = e.target.closest('.entity-ref');
          if (entity) {
            const idx = Number(entity.dataset.bboxIndex);
            if (window.innerWidth < 1024) this.switchMobilePane('canvas');
            CanvasController.highlightBox(idx, true);
            setTimeout(() => CanvasController.highlightBox(idx, false), 1400);
            return;
          }

          const codeBtn = e.target.closest('.btn-copy-code');
          if (codeBtn) {
            const raw = decodeURIComponent(codeBtn.dataset.rawCode || '');
            navigator.clipboard?.writeText(raw).catch(() => {});
            codeBtn.textContent = '已复制 ✓';
            setTimeout(() => { codeBtn.textContent = '复制代码'; }, 1500);
            return;
          }

          const copyPlain = e.target.closest('[data-copy-plain]');
          if (copyPlain) {
            const m = this.currentSession?.messages?.[Number(copyPlain.dataset.copyPlain)];
            if (m) {
              const plain = m.content.replace(/[#*`>\[\]]/g, '');
              navigator.clipboard?.writeText(plain).catch(() => {});
              Toast.success('已复制纯文本内容');
            }
            return;
          }

          const copyMd = e.target.closest('[data-copy-md]');
          if (copyMd) {
            const m = this.currentSession?.messages?.[Number(copyMd.dataset.copyMd)];
            if (m) {
              navigator.clipboard?.writeText(m.content).catch(() => {});
              Toast.success('已复制原始 Markdown');
            }
            return;
          }

          const speakBtn = e.target.closest('[data-speak-msg]');
          if (speakBtn) {
            const m = this.currentSession?.messages?.[Number(speakBtn.dataset.speakMsg)];
            if (m && 'speechSynthesis' in window) {
              if (window.speechSynthesis.speaking) {
                window.speechSynthesis.cancel();
                Toast.info('已停止语音播报');
              } else {
                const utter = new SpeechSynthesisUtterance(m.content.replace(/[#*`|\[\]-]/g, ' '));
                utter.lang = 'zh-CN';
                window.speechSynthesis.speak(utter);
                Toast.info('正在语音播报智能体回答');
              }
            }
            return;
          }

          const regenBtn = e.target.closest('[data-regen-msg]');
          if (regenBtn && !this.isBusy) {
            const aIdx = Number(regenBtn.dataset.regenMsg);
            const msgs = this.currentSession?.messages || [];
            // 找到紧邻的上一条用户提问
            let uIdx = aIdx - 1;
            while (uIdx >= 0 && msgs[uIdx]?.role !== 'user') uIdx--;
            if (uIdx >= 0) {
              const prevQ = msgs[uIdx].content;
              this.currentSession.messages = msgs.slice(0, uIdx);
              this.submitQuestion(prevQ);
            }
            return;
          }

          const editBtn = e.target.closest('[data-edit-msg]');
          if (editBtn && !this.isBusy) {
            const uIdx = Number(editBtn.dataset.editMsg);
            const m = this.currentSession?.messages?.[uIdx];
            if (m) {
              this.currentSession.messages = this.currentSession.messages.slice(0, uIdx);
              this.renderChatStream();
              qInput.value = m.content;
              qInput.focus();
            }
          }
        });

        // 引擎弹窗事件
        document.querySelectorAll('.engine-opt-card').forEach(card => {
          card.addEventListener('click', () => {
            this.draftEngineMode = card.dataset.engineOpt;
            this.syncEngineModalFields();
          });
        });
        document.getElementById('cfgModelSelect').addEventListener('change', (e) => {
          document.getElementById('cfgCustomModel').classList.toggle('hidden', e.target.value !== 'custom');
        });
        document.getElementById('btnPingEngine').addEventListener('click', () => this.pingDraftEngine());
        document.getElementById('btnSaveEngine').addEventListener('click', () => this.saveEngineSettings());
        ['btnCloseEngineModal', 'btnCancelEngine'].forEach(id => {
          document.getElementById(id).addEventListener('click', () => document.getElementById('engineModal').classList.remove('open'));
        });

        // 相机弹窗事件
        ['btnCloseCameraModal', 'btnCancelCamera'].forEach(id => {
          document.getElementById(id).addEventListener('click', () => CameraController.close());
        });
        document.getElementById('btnSnapPhoto').addEventListener('click', () => CameraController.captureAndLoad());

        // 命令面板搜索与点击
        const cmdInput = document.getElementById('cmdSearchInput');
        cmdInput.addEventListener('input', (e) => CommandPalette.renderList(e.target.value));
        cmdInput.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (CommandPalette.filteredCommands.length) {
              CommandPalette.activeIndex = (CommandPalette.activeIndex + 1) % CommandPalette.filteredCommands.length;
              CommandPalette.paintActiveList();
            }
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (CommandPalette.filteredCommands.length) {
              CommandPalette.activeIndex = (CommandPalette.activeIndex - 1 + CommandPalette.filteredCommands.length) % CommandPalette.filteredCommands.length;
              CommandPalette.paintActiveList();
            }
          } else if (e.key === 'Enter') {
            e.preventDefault();
            CommandPalette.executeIndex(CommandPalette.activeIndex);
          }
        });
        document.getElementById('cmdList').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-cmd-idx]');
          if (btn) CommandPalette.executeIndex(Number(btn.dataset.cmdIdx));
        });

        // 点击遮罩关闭模态框
        ['commandPaletteModal', 'engineModal', 'archModal', 'cameraModal'].forEach(id => {
          const modal = document.getElementById(id);
          modal.addEventListener('click', (e) => {
            if (e.target === modal) {
              if (id === 'cameraModal') CameraController.close();
              else if (id === 'commandPaletteModal') CommandPalette.close();
              else modal.classList.remove('open');
            }
          });
        });

        // 聚光灯导览按钮
        document.getElementById('btnTourSkip').addEventListener('click', () => TutorialEngine.stop(true));
        document.getElementById('btnTourPrev').addEventListener('click', () => {
          if (TutorialEngine.currentIndex > 0) {
            TutorialEngine.currentIndex--;
            TutorialEngine.renderStep();
          }
        });
        document.getElementById('btnTourNext').addEventListener('click', () => {
          if (TutorialEngine.currentIndex < TutorialEngine.steps.length - 1) {
            TutorialEngine.currentIndex++;
            TutorialEngine.renderStep();
          } else {
            TutorialEngine.stop(true);
          }
        });

        // 全局键盘工作流快捷键
        window.addEventListener('keydown', (e) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            if (CommandPalette.isOpen) CommandPalette.close();
            else CommandPalette.open();
            return;
          }
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
            e.preventDefault();
            document.getElementById('btnToggleSidebar').click();
            return;
          }
          if (e.key === 'Escape') {
            if (CommandPalette.isOpen) { CommandPalette.close(); return; }
            if (TutorialEngine.active) { TutorialEngine.stop(true); return; }
            if (document.getElementById('cameraModal').classList.contains('open')) { CameraController.close(); return; }
            if (document.getElementById('engineModal').classList.contains('open')) { document.getElementById('engineModal').classList.remove('open'); return; }
            if (document.getElementById('archModal').classList.contains('open')) { document.getElementById('archModal').classList.remove('open'); return; }
            if (this.isBusy) { this.stopActiveStream(); return; }
            if (CanvasController.activeRoiData) { CanvasController.clearRoi(); return; }
          }

          // 单键画布工具快捷键（仅当焦点不在文本输入域且无组合键时触发）
          const activeTag = document.activeElement?.tagName;
          const isTyping = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT' || document.activeElement?.isContentEditable;
          if (isTyping || e.ctrlKey || e.metaKey || e.altKey || CommandPalette.isOpen) return;

          const k = e.key.toLowerCase();
          if (k === 'v') CanvasController.setTool('pan');
          else if (k === 'r') CanvasController.setTool('roi');
          else if (k === 'i') CanvasController.setTool('loupe');
          else if (k === 'b') CanvasController.toggleBbox();
          else if (k === 'g') CanvasController.toggleGrid();
          else if (e.key === '?') document.getElementById('archModal').classList.add('open');
        });
      }
    };

    // 启动企业级多模态工作台
    window.addEventListener('DOMContentLoaded', () => {
      AppController.init();
    });
  