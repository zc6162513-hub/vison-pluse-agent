import re
from pathlib import Path

scratch = Path(r"C:\Users\Admini\.gemini\antigravity\brain\53b08fab-6488-4d18-9ec9-e5e975b1df0a\scratch")
backup_path = scratch / "visionpulse_agent.backup.html"
target_path = Path(r"d:\反重力\visionpulse_agent.html")

backup_text = backup_path.read_text(encoding="utf-8")
data_urls = re.findall(r"data:image/jpeg;base64,[A-Za-z0-9+/=]+", backup_text)
assert len(data_urls) == 3, f"期望提取 3 张完整高清校准图像，实际提取到 {len(data_urls)} 张"
for idx, u in enumerate(data_urls):
    assert len(u) > 140000, f"第 {idx} 张图片长度异常: {len(u)}"
    print(f"[OK] Sample #{idx} Data URL length = {len(u):,}")

p1 = (scratch / "part1_head_styles.html").read_text(encoding="utf-8")
p2 = (scratch / "part2_body_layout.html").read_text(encoding="utf-8")
p3a = (scratch / "part3a_engines.js").read_text(encoding="utf-8")
p3b = (scratch / "part3b_workspace_ui.js").read_text(encoding="utf-8")

full_js_section = p3a + "\n" + p3b
full_html = p1 + "\n" + p2 + "\n" + full_js_section

# 静态审计所有 document.getElementById('xxx') 是否存在于 HTML/JS 模板中
all_defined_ids = set(re.findall(r'\bid="([^"]+)"', full_html))
referenced_ids = set(re.findall(r"getElementById\(['\"]([^'\"]+)['\"]\)", full_js_section))
missing_ids = referenced_ids - all_defined_ids
assert not missing_ids, f"发现未定义的 DOM ID 引用: {missing_ids}"
print(f"[OK] DOM ID 引用完整性校验通过: 共核验 {len(referenced_ids)} 个静态/动态 ID")

# 导出纯 JS 用于 node --check 语法验证
main_script_match = re.search(r"<script>([\s\S]*?)<\/script>", full_js_section)
assert main_script_match, "未匹配到主业务 <script> 块"
(scratch / "syntax_check.js").write_text(main_script_match.group(1), encoding="utf-8")
print(f"[OK] 已提取主脚本 syntax_check.js ({len(main_script_match.group(1)):,} chars)")

# 注入 3 张完整高清 Base64 图像
full_html = full_html.replace("__SAMPLE_0_B64__", data_urls[0], 1)
full_html = full_html.replace("__SAMPLE_1_B64__", data_urls[1], 1)
full_html = full_html.replace("__SAMPLE_2_B64__", data_urls[2], 1)
assert all(f"__SAMPLE_{i}_B64__" not in full_html for i in range(3)), "存在未替换的图像占位符！"

target_path.write_text(full_html, encoding="utf-8")
print(f"[SUCCESS] 已写入企业级单文件产品 -> {target_path} ({target_path.stat().st_size:,} bytes, {full_html.count(chr(10)) + 1} lines)")
