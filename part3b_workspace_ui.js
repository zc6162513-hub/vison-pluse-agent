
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
  </script>
</body>
</html>
