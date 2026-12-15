"use strict";

const {test} = require("node:test");
const assert = require("node:assert/strict");
const {Calculator, keypad} = require("../calculator.js");
const finance = require("../finance.js");

// 测试只发送实体按键。以空格分隔键名，数字串逐位录入。
function fixture() {
  const c = new Calculator();
  const press = (sequence, expected, label) => {
    for (const part of sequence.split(" ").filter(Boolean)) {
      for (const key of /^\d*\.?\d+$/.test(part) ? part : [part]) {
        assert(keypad.some(([k]) => k === key), key);
        c.press(key);
      }
    }
    const screen = c.display();
    if (expected != null) assert.equal(screen.text, expected, sequence);
    if (label != null) assert.equal(screen.label, label, sequence);
    return screen;
  };
  return {c, press};
}

test("44 个实体键及 34 个副功能", () => {
  assert.equal(new Set(keypad.map(v => v[0])).size, 44);
  assert.equal(new Set(keypad.map(v => v[1]).filter(Boolean)).size, 34);
});

test("链式、括号、AOS、百分比", () => {
  const {press} = fixture();
  press("3 + 2 × 4 =", "20.00");
  press("7 × ( 3 + 5 =", "56.00");
  press("14 ÷ 25 % =", "56.00");
  press("498 + 7 %", "34.86");
  press("=", "532.86");
  press("2ND . ↑ 2ND ENTER", "", "AOS");
  press("2ND CPT 3 + 2 × 4 =", "11.00");
  press("2 + 2 × ( 4 + 1 ) yˣ 2 =", "52.00");
  press("2 yˣ 2ND =", "52.00");
  press("=", "4.503600e+15");
});

test("常数、存储器、随机种子和末位删除", () => {
  const {press} = fixture();
  press("3 × 8 2ND % =", "24.00");
  press("45 =", "360.00");
  press("5 STO 2 3 STO + 2 RCL 2", "8.00");
  press("2ND 0 ↓ ↓ × 3 ENTER", "24.00", "M2");
  press("2ND CE/C", "0.00", "M0");
  press("2ND CPT 1234.86 → → 56", "1,234.56");
  const first = press("123 STO 2ND ÷ 2ND ÷").text;
  press("123 STO 2ND ÷ 2ND ÷", first);
});

test("科学计算、反函数和双曲函数", () => {
  const {press} = fixture();
  press("52 2ND + 5 =", "2,598,960.00");
  press("8 2ND − 3 =", "336.00");
  press("5 2ND ×", "120.00");
  press("11.54 2ND (", "0.20");
  press("0.2 INV (", "11.54");
  press("0.5 2ND INV (", "0.52");
  press("5 2ND INV INV (", "2.31");
  press("120 2ND )", "-0.50");
  press("4 INV yˣ", "75.96");
  press("9 √x x² 1/x", "0.11");
  press("123 LN 2ND LN", "123.00");
  press("2 ÷ 3 = 2ND STO × 100 =", "67.00");
  press("8 +/− yˣ ( 1 ÷ 3 ) =", "-2.00");
});

test("DEC、弧度、欧式日期及数字格式，重置须确认", () => {
  const {press} = fixture();
  press("2ND . 9 ENTER ↓ 2ND ENTER", "", "RAD");
  press("↓ 2ND ENTER", "31-12-1990", "Eur");
  press("↓ 2ND ENTER", "1.000,00", "Eur");
  press("2ND CPT 1 ÷ 3 =", "0,333333333");
  press("2ND +/−", "", "RST ?");
  press("2ND CPT 1 INV (", "1,570796327");
  press("2ND +/− ENTER", "0.00", "RST");
});

test("TVM 五个未知量和期初年金", () => {
  const {press} = fixture();
  press("10 N 5 I/Y 1000 +/− PV CPT FV", "1,628.89", "FV");
  press("CPT I/Y", "5.00");
  press("CPT N", "10.00");
  press("CPT PV", "-1,000.00");
  press("2ND FV 2 N 10 I/Y 100 +/− PMT CPT FV", "210.00");
  press("2ND PMT 2ND ENTER", "", "BGN");
  press("2ND CPT CPT FV", "231.00");
  press("CPT PMT", "-100.00");
  press("2ND PMT 2ND CE/C", "", "END");
});

test("按月还款和自动推进摊销区间", () => {
  const {press} = fixture();
  press("2ND I/Y 12 ENTER ↓", "12.00", "C/Y");
  press("2ND CPT 30 2ND N N 7 I/Y 82000 PV CPT PMT", "-545.55");
  press("2ND PV ↓ 5 2ND N ENTER ↓", "77,187.72", "BAL");
  press("↓", "-4,812.28", "PRN");
  press("↓", "-27,920.72", "INT");
  press("↓ CPT", "61.00", "P1");
  press("↓", "120.00", "P2");
});

test("现金流频数、插入删除、NPV、IRR 和分表清除", () => {
  const {press} = fixture();
  press("CF 100 +/− ENTER ↓ 110 ENTER ↓ 2 ENTER NPV 5 ENTER ↓ CPT", "104.54", "NPV");
  press("CF ↓ 2ND ↓ 80 ENTER ↓ ↓", "110.00", "C02");
  press("↑ ↑ 2ND ↑", "110.00", "C01");
  press("↓ 1 ENTER IRR CPT", "10.00", "IRR");
  press("NPV 2ND CE/C CF", "-100.00");
  press("2ND CE/C IRR CPT", "5", "Error");
  press("CE/C CF ↑", "1.00", "F24");
});

test("多根 IRR 选择最接近零的解", () => {
  const {press} = fixture();
  press("CF 100 +/− ENTER ↓ 230 ENTER ↓ ↓ 132 +/− ENTER IRR CPT", "10.00");
});

test("手册现金流示例，调换第二和第三组后计算", () => {
  const {press} = fixture();
  press("CF 7000 +/− ENTER ↓ 3000 ENTER ↓ ↓ 5000 ENTER ↓ 4 ENTER ↓ 4000 ENTER");
  press("2ND ↑ ↑ ↑ 2ND ↓ 4000 ENTER ↓ ↓", "5,000.00", "C03");
  press("NPV 20 ENTER ↓ CPT", "7,266.44", "NPV");
  press("IRR CPT", "52.71", "IRR");
  press("CF 2ND CE/C ↓ ↓ 3 ENTER ↓ 5000 +/− ENTER ↓ 8 ENTER ↓ ↓ 3 ENTER");
  press("↓ 6000 +/− ENTER ↓ 9 ENTER ↓ ↓ 2 ENTER ↓ 7000 +/− ENTER ↓ 10 ENTER");
  press("NPV 10 ÷ 12 ENTER ↓ CPT", "-138,088.44", "NPV");
});

test("复利频率和还款频率可以独立设置，清 TVM 保留频率", () => {
  const {press} = fixture();
  press("2ND I/Y 12 ENTER ↓ 2 ENTER 2ND CPT 12 N 10 I/Y 1000 +/− PV CPT FV", "1,102.50");
  press("CPT I/Y", "10.00");
  press("2ND FV 2ND I/Y", "12.00", "P/Y");
  press("↓", "2.00", "C/Y");
  press("2ND CE/C ↓", "1.00", "C/Y");
});

test("欧洲日期开启法式折旧选项", () => {
  const {press} = fixture();
  press("2ND . ↓ ↓ 2ND ENTER 2ND 4 2ND ENTER", "", "SLF");
  press("↓ 5 ENTER ↓ 1.0124 ENTER ↓ 1000 ENTER ↓ ↓ ↓", "200.00", "DEP");
  press("2ND 4 2ND ENTER 2ND ENTER 2ND ENTER 2ND ENTER", "", "DBF");
  press("↓ ↓ ↓ ↓ ↓ ↓", "400.00", "DEP");
});

test("债券 30/360 和实际天数，价格与收益率互逆", () => {
  const {press} = fixture();
  press("2ND 9 6.1206 ENTER ↓ 7 ENTER ↓ 12.3107 ENTER ↓ ↓ 2ND ENTER", "", "360");
  press("↓ ↓ 8 ENTER ↓ CPT", "98.56", "PRI");
  press("↓", "3.15", "AI");
  press("↑ ↑ CPT", "8.00", "YLD");
  press("2ND 9 1.0124 ENTER ↓ ↓ 1.0125 ENTER ↓ ↓ 2ND ENTER ↓ 2ND ENTER ↓ 7 ENTER ↓ CPT", "100.00");
});

test("直线折旧、部分年度、下一年、SYD、DB、DBX", () => {
  const {press} = fixture();
  press("2ND 4 ↓ 31.5 ENTER ↓ 3.5 ENTER ↓ 1000000 ENTER ↓ ↓ ↓", "25,132.28", "DEP");
  press("↓ ↓", "974,867.72", "RDV");
  press("↓ CPT ↓", "31,746.03");
  press("2ND 4 2ND ENTER ↓ 5 ENTER ↓ 1 ENTER ↓ 1000 ENTER ↓ ↓ 1 ENTER ↓", "333.33");
  press("2ND 4 2ND ENTER ↓ ↓ ↓ ↓ ↓ ↓", "400.00");
  press("2ND 4 2ND ENTER ↓ ↓ ↓ ↓ ↓ 4 ENTER ↓", "108.00");
});

test("线性回归、预测和加权单变量统计", () => {
  const {press} = fixture();
  press("2ND 7 1 ENTER ↓ 3 ENTER ↓ 2 ENTER ↓ 5 ENTER ↓ 3 ENTER ↓ 7 ENTER");
  press("2ND 8 ↓ ↓ ↓ ↓ ↓ ↓ ↓ ↓", "1.00", "a");
  press("↓", "2.00", "b");
  press("↓", "1.00", "r");
  press("↓ 5 ENTER ↓ CPT", "11.00", "Y′");
  press("2ND 8 2ND ENTER 2ND ENTER 2ND ENTER 2ND ENTER ↓", "15.00", "n");
  press("↓", "2.27", "x̄");
  press("2ND 7 2ND ↑", "2.00", "X01");
  press("2ND ↓", "0.00", "X01");
  press("↑", "1.00", "Y50");
});

test("三种非线性回归反求 X 和预测 Y", () => {
  for (const [model, fn] of [["Ln", x => 2 + 3 * Math.log(x)], ["EXP", x => 2 * 3 ** x], ["PWR", x => 2 * x ** 3]]) {
    const rows = [1, 2, 3, 4].map(x => [x, fn(x)]);
    const stat = key => finance.statistics(rows, {model, xp:5, yp:fn(5)}, key);
    for (const [key, expected] of [["a", 2], ["b", 3], ["xp",5], ["yp",fn(5)]]) {
      assert(Math.abs(stat(key) - expected) < 1e-9, model + key);
    }
  }
});

test("日期跨闰日、360 计日和星期", () => {
  const {press} = fixture();
  press("2ND 1 2.2824 ENTER ↓ 3.0124 ENTER ↓ CPT", "2.00");
  press("↑ CPT", "03-01-2024", "FRI");
  press("↓ ↓ 2ND ENTER ↑ CPT", "3.00");
  press("2ND 1 2.2923 ENTER", "6", "Error");
});

test("利率转换、百分比变化、利润率和盈亏平衡", () => {
  const {press} = fixture();
  press("2ND 2 15 ENTER ↓ ↓ 4 ENTER ↑ CPT", "15.87", "EFF");
  press("↑ CPT", "15.00", "NOM");
  press("2ND 5 658 ENTER ↓ 700 ENTER ↓ CPT", "6.38", "%CH");
  press("7 +/− ENTER ↑ CPT", "611.94", "NEW");
  press("2ND 3 100 ENTER ↓ 125 ENTER ↓ CPT", "20.00", "MAR");
  press("2ND 6 1000 ENTER ↓ 6 ENTER ↓ 10 ENTER ↓ ↓ CPT", "250.00", "Q");
});

test("跨工作表存值，手动关机和重新加载", () => {
  const {press, c} = fixture();
  press("5000 PV 42 STO 1 2ND 1 RCL PV", "5,000.00", "DT1");
  press("ON/OFF", "");
  press("ON/OFF", "0.00");
  press("RCL 1", "42.00");
  const copy = new Calculator(JSON.parse(JSON.stringify(c.data)));
  copy.press("RCL"); copy.press("PV");
  assert.equal(copy.display().text, "5,000.00");
});

test("溢出、无效参数、嵌套上限、越界及错误锁定", () => {
  const {press} = fixture();
  press("1 ÷ 0 =", "1", "Error");
  press("3", "1", "Error");
  press("CE/C 70 2ND ×", "2", "Error");
  press("CE/C " + "( ".repeat(16), "3", "Error");
  press("CE/C 2ND I/Y 0 ENTER", "4", "Error");
  press("CE/C 2ND CPT 1 N 100 PV 10 FV CPT I/Y", "5", "Error");
});
