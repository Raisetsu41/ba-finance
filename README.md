# BA II Plus 在线金融计算器

[打开计算器](https://raisetsu41.github.io/ba-finance/)

这是独立开发的 BA II Plus 标准版网页模拟器，与 Texas Instruments 无隶属关系。竖屏按[标准版正面照片](https://media.officedepot.com/images/f_auto,q_auto,e_sharpen,h_1000/products/474700/474700_o01/474700)绘制。手机横屏时，显示屏移到左侧，键盘保留原来的排列。按页面底部的“按键指南”查看操作示例。

## 使用

- 金色功能先按 `2ND`，再按对应键。工作表用 ↑ ↓ 导航，用 ENTER 存值，用 CPT 求解，用 2ND → ENTER 切换设置。
- 按 2ND → CPT 回到普通计算。2ND → FV 清除五个 TVM 变量。2ND → CE/C 清除当前工作表。2ND → +|− → ENTER 重置全部数据。
- 例题按月末还款计算。重置后按 2ND → I/Y → 12 → ENTER → 2ND → CPT。依次输入 360 N、7 I/Y、82000 PV，再按 CPT → PMT，结果为 −545.55。
- 浏览器在本机保存工作表、格式和记忆值。清除浏览器站点数据会移除存值。

## 本地运行和验证

直接打开 `index.html`，或在根目录运行 `python -m http.server 8000` 并访问 [localhost](http://localhost:8000)。静态页面没有第三方运行依赖。

使用 Node.js 22 及以上版本执行回归测试。

```sh
node --test test/calculator.test.cjs
```

| 文件 | 内容 |
| --- | --- |
| `finance.js` | TVM、摊销、现金流、债券、折旧、统计、日期及商业计算 |
| `calculator.js` | 按键、表达式、工作表、存储和显示状态 |
| `app.js` | SVG 键帽与 LCD、触控、键盘和浏览器存储 |
| `index.html`、`style.css` | 机身、响应式布局和中文使用说明 |

## 验证范围

按键规则与算例参照 [Texas Instruments BA II Plus Guidebook](https://education.ti.com/en/guidebook/details/en/ADF11FB65B284B6195B0A7E9502784BA/baii) 和[手册文本副本](https://studylib.net/doc/28138334/baiiplus-guidebook-en)。测试覆盖手册中的贷款摊销、现金流编辑、租赁现值、债券、直线折旧等示例。

计算使用 JavaScript 浮点数，按键运算结果保留 13 位有效数字。利率求解在对数利率空间搜索变号区间。多重根、相距极近的根或极端期限可能影响收敛与选根。RAND 使用独立的可复现伪随机序列。法式折旧采用 360 天直线法和按寿命分段的递减系数。随机序列、法式折旧、边界舍入及异常按键序列尚未逐项与实机比对。
