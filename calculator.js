"use strict";

const math = typeof module !== "undefined" ? require("./finance.js") : Finance;
const {check, guard} = math;

const keypad = [
  ["CPT", "QUIT"], ["ENTER", "SET"], ["↑", "DEL"], ["↓", "INS"], ["ON/OFF"],
  ["2ND"], ["CF"], ["NPV"], ["IRR"], ["→"],
  ["N", "xP/Y"], ["I/Y", "P/Y"], ["PV", "AMORT"], ["PMT", "BGN"], ["FV", "CLR TVM"],
  ["%", "K"], ["√x"], ["x²"], ["1/x"], ["÷", "RAND"],
  ["INV", "HYP"], ["(", "SIN"], [")", "COS"], ["yˣ", "TAN"], ["×", "x!"],
  ["LN", "eˣ"], ["7", "DATA"], ["8", "STAT"], ["9", "BOND"], ["−", "nPr"],
  ["STO", "ROUND"], ["4", "DEPR"], ["5", "Δ%"], ["6", "BRKEVN"], ["+", "nCr"],
  ["RCL"], ["1", "DATE"], ["2", "ICONV"], ["3", "PROFIT"], ["=", "ANS"],
  ["CE/C", "CLR WORK"], ["0", "MEM"], [".", "FORMAT"], ["+/−", "RESET"]
];

const secondary = Object.fromEntries(keypad);
const registers = {N: "n", "I/Y": "rate", PV: "pv", PMT: "pmt", FV: "fv"};
const precedence = {"+": 1, "−": 1, "×": 2, "÷": 2, "yˣ": 3, nPr: 4, nCr: 4};
const regressions = ["LIN", "Ln", "EXP", "PWR", "1-V"];
const dateKeys = ["sdt", "rdt", "dt1", "dt2"];
const defaultDate = math.serial(1990, 12, 31);
const names = {
  py: "P/Y", cy: "C/Y", cf0: "CFo", next: "NEW", change: "%CH", pd: "#PD",
  n: "n", mx: "x̄", my: "ȳ", sx: "Sx", sy: "Sy", px: "σx", a: "a", b: "b", r: "r",
  xp: "X′", yp: "Y′", sumx: "ΣX", sumy: "ΣY", sumxx: "ΣX²", sumyy: "ΣY²", sumxy: "ΣXY"
};

// 后缀 * 表示可输入和求解，! 仅求解，= 自动计算，? 选择设置。
const templates = {
  FORMAT: "dec rad? euro? separators? aos?",
  "P/Y": "py cy", BGN: "begin?", AMORT: "p1 p2 bal= prn= int=",
  NPV: "i npv!", IRR: "irr!",
  BOND: "sdt cpn rdt rv basis? annual? yld* pri* ai=",
  DATE: "dt1* dt2* dbd* basis?",
  "Δ%": "old* next* change* pd*", ICONV: "nom* eff* cy",
  PROFIT: "cst* sel* mar*", BRKEVN: "fc* vc* p* pft* q*",
  MEM: "m0 m1 m2 m3 m4 m5 m6 m7 m8 m9"
};
const options = {
  rad: ["DEG", "RAD"], euro: ["US", "Eur"], separators: ["US", "Eur"],
  aos: ["Chn", "AOS"], begin: ["END", "BGN"], basis: ["ACT", "360"], annual: ["2/Y", "1/Y"]
};
function defaults() {
  return {
    FORMAT: {dec: 2, rad: false, euro: false, separators: false, aos: false},
    TVM: {n: 0, rate: 0, pv: 0, pmt: 0, fv: 0, py: 1, cy: 1, begin: false},
    AMORT: {p1: 1, p2: 1}, CF: {cf0: 0, rows: []}, NPV: {i: 0, npv: 0}, IRR: {irr: 0},
    BOND: {sdt: defaultDate, cpn: 0, rdt: defaultDate, rv: 100, basis: false,
      annual: false, yld: 0, pri: 0},
    DATA: {rows: []}, STAT: {model: "LIN", xp: 0, yp: 0},
    DEPR: {method: "SL", db: 200, dbx: 200, lif: 1, m01: 1, dt1: defaultDate,
      cst: 0, sal: 0, yr: 1},
    DATE: {dt1: defaultDate, dt2: defaultDate, dbd: 0, basis: false},
    "Δ%": {old: 0, next: 0, change: 0, pd: 1}, ICONV: {nom: 0, eff: 0, cy: 1},
    PROFIT: {cst: 0, sel: 0, mar: 0}, BRKEVN: {fc: 0, vc: 0, p: 0, pft: 0, q: 0},
    MEM: Object.fromEntries(Array.from({length: 10}, (_, i) => ["m" + i, 0])),
    marks: {}, ans: 0, seed: Math.floor(Math.random() * 2147483646) + 1
  };
}

class Calculator {
  constructor(saved) {
    this.data = saved ?? defaults();
    this.off = false;
    this.standard();
  }

  clearMath() {
    this.x = 0;
    this.entry = this.mode = this.caption = this.mark = "";
    this.stack = [];
    this.error = 0;
    this.dirty = this.pending = this.inv = this.hyp = this.second = false;
    this.constant = null;
  }

  standard() {
    this.clearMath();
    this.sheet = "";
    this.index = 0;
  }

  get format() { return this.data.FORMAT; }
  get book() {
    return ["BGN", "P/Y"].includes(this.sheet) ? this.data.TVM : this.data[this.sheet];
  }
  get methods() {
    return this.format.euro || this.format.separators
      ? ["SL", "SLF", "SYD", "DB", "DBX", "DBF"] : ["SL", "SYD", "DB", "DBX"];
  }
  get list() {
    if (this.sheet === "DEPR") {
      return ("method? lif " + (this.book.method === "SLF" ? "dt1" : "m01") +
        " cst sal yr dep= rbv= rdv=").split(" ");
    }
    if (this.sheet === "STAT") {
      return (this.book.model === "1-V" ? "model? n= mx= sx= px= sumx= sumxx=" :
        "model? n= mx= sx= px= my= sy= py= a= b= r= xp* yp* sumx= sumxx= sumy= sumyy= sumxy=").split(" ");
    }
    return templates[this.sheet]?.split(" ") ?? [];
  }

  get field() {
    const sheet = this.sheet, d = this.book, i = this.index;
    if (!sheet) return {label: this.caption};
    if (sheet === "RESET") return {label: "RST ?", enter: true, setting: true};
    if (sheet === "CF" || sheet === "DATA") {
      const cf = sheet === "CF";
      if (cf && !i) return {key: "cf0", label: "CFo", enter: true};
      const row = Math.floor((i - Number(cf)) / 2), col = (i - Number(cf)) % 2;
      const label = (cf ? "CF" : "XY")[col] + String(row + 1).padStart(2, "0");
      const del = !col && row < d.rows.length;
      return {row, col, label, key: label, enter: true, del, ins: del && d.rows.length < (cf ? 24 : 50)};
    }
    const token = this.list[i];
    let key = token.replace(/[=?!*]/, "");
    let label = sheet === "STAT" && key === "py" ? "σy" : names[key] ?? key.toUpperCase();
    const set = token.endsWith("?");
    let enter = !set && !/[!=]$/.test(token);
    if (set) {
      label = options[key]?.[Number(d[key])] ?? d[key];
      if (key === "method" && ["DB", "DBX"].includes(label)) {
        key = label.toLowerCase();
        enter = true;
      }
    }
    const advance = ["p1", "p2", "yr"].includes(key);
    const compute = (/[*!]$/.test(token) || advance) &&
      !(sheet === "DATE" && d.basis && dateKeys.includes(key));
    return {key, label, set, setting: set && !enter, enter, compute, auto: token.endsWith("=")};
  }

  compute(key) {
    const d = this.book, all = this.data;
    switch (this.sheet) {
      case "AMORT": return math.amortize(all.TVM, d, this.format.dec)[key];
      case "DEPR": return math.depreciate(d, this.format.dec)[key];
      case "BOND": return math.bond(d, key);
      case "DATE": return math.dateSolve(d, key);
      case "STAT": return math.statistics(all.DATA.rows, d, key);
      case "NPV": return math.cash(all.CF, d.i, false);
      case "IRR": return math.cash(all.CF, 0, true);
      default: return math.business(d, key);
    }
  }

  loadField() {
    this.clearMath();
    const f = this.field, d = this.book;
    if (!this.sheet || f.setting) return;
    if (f.auto) {
      this.data.ans = this.x = guard(this.compute(f.key));
      this.mark = "*";
      return;
    }
    let value = f.row === undefined ? d[f.key] : d.rows[f.row]?.[f.col] ?? f.col;
    if (dateKeys.includes(f.key)) value = math.dateText(value, this.format.euro, true);
    this.x = value;
    this.mark = this.data.marks[this.sheet + f.key] ?? "";
    if (f.row !== undefined && f.row < d.rows.length) this.mark = "◁";
  }

  open(sheet) {
    this.sheet = sheet;
    this.index = 0;
    this.loadField();
  }

  navigate(step) {
    if (!this.sheet || this.sheet === "RESET") return;
    const count = this.sheet === "CF" ? 49 : this.sheet === "DATA" ? 100 : this.list.length;
    if (this.sheet === "DEPR" && this.index === 8 && step === 1) this.index = 5;
    else this.index = (this.index + step + count) % count;
    this.loadField();
  }

  invalidate(sheet) {
    const marks = this.data.marks;
    for (const id of Object.keys(marks)) {
      if (id.startsWith(sheet) && marks[id] === "*") delete marks[id];
    }
    if (sheet === "CF") {
      delete marks.NPVnpv;
      delete marks.IRRirr;
    }
    if (sheet === "DATA") this.invalidate("STAT");
  }

  toggle() {
    if (!this.field.set) return;
    const d = this.book, {key} = this.field;
    if (this.sheet === "DEPR") {
      d.method = this.methods[(this.methods.indexOf(d.method) + 1) % this.methods.length];
    } else if (key === "model") d.model = regressions[(regressions.indexOf(d.model) + 1) % 5];
    else d[key] = !d[key];
    if (!this.methods.includes(this.data.DEPR.method)) this.data.DEPR.method = "SL";
    this.invalidate(this.sheet);
    this.loadField();
  }

  clearSheet() {
    const sheet = this.sheet, d = this.book, fresh = defaults();
    if (!sheet) return;
    if (sheet === "RESET") return this.standard();
    if (sheet === "BGN") d.begin = false;
    else if (sheet === "P/Y") d.py = d.cy = 1;
    else if (sheet === "DEPR") Object.assign(d, {lif: 1, yr: 1, cst: 0, sal: 0});
    else if (sheet === "ICONV") d.nom = d.eff = 0;
    else if (sheet === "DATE") Object.assign(d, {...fresh.DATE, basis: d.basis});
    else this.data[sheet] = fresh[sheet];
    if (sheet === "DATA") this.data.STAT.xp = this.data.STAT.yp = 0;
    for (const k of Object.keys(this.data.marks)) {
      if (k.startsWith(sheet)) delete this.data.marks[k];
    }
    if (!this.methods.includes(this.data.DEPR.method)) this.data.DEPR.method = "SL";
    this.invalidate(sheet);
    this.open(sheet);
  }

  editRow(insert) {
    const f = this.field;
    if (insert ? !f.ins : !f.del) return;
    if (insert) this.book.rows.splice(f.row, 0, [0, 1]);
    else this.book.rows.splice(f.row, 1);
    this.invalidate(this.sheet);
    this.loadField();
  }

  assign(computed = false) {
    const f = this.field, d = this.book, key = f.key;
    if (!this.sheet || !(computed ? f.compute : f.enter)) return;
    if (this.sheet === "RESET") {
      this.data = defaults();
      this.standard();
      this.caption = "RST";
      return;
    }
    if (computed && (key === "p1" || key === "p2")) {
      const width = d.p2 - d.p1 + 1;
      check(width > 0);
      check(d.p2 + width <= 9999, 4);
      d.p1 += width;
      d.p2 += width;
      this.data.marks.AMORTp1 = this.data.marks.AMORTp2 = "◁";
      return this.loadField();
    }
    if (!computed && this.stack.length) this.finish();
    let value = computed ? guard(key === "yr" ? d.yr + 1 : this.compute(key)) : this.x;
    if (!computed && dateKeys.includes(key)) value = math.parseDate(value, this.format.euro);
    if (f.row !== undefined) {
      if (this.sheet === "CF" && f.col) {
        check(value >= 0.5 && value <= 9999, 4);
        value = Math.round(value);
      }
      while (d.rows.length <= f.row) d.rows.push([0, 1]);
      d.rows[f.row][f.col] = value;
    } else {
      if (key === "dec") { check(value >= 0 && value <= 9, 4); value = Math.round(value); }
      if (["p1", "p2", "yr"].includes(key)) {
        check(value >= 1 && value <= 9999, 4);
        value = Math.round(value);
      }
      if (["py", "cy", "rv", "pri", "db", "dbx", "lif"].includes(key)) check(value > 0, 4);
      if (["cpn", "cst", "sal"].includes(key) && this.sheet !== "PROFIT") check(value >= 0, 4);
      if (key === "lif" && !d.method.startsWith("SL")) check(Number.isInteger(value), 4);
      if (key === "m01") check(value >= 1 && value < 13, 4);
      if (key === "dbd") value = Math.round(value);
      d[key] = value;
      if (key === "py") d.cy = value;
    }
    this.invalidate(this.sheet);
    this.data.marks[this.sheet + key] = computed ? "*" : "◁";
    this.loadField();
    this.data.ans = this.x;
  }

  variable(key, action) {
    const d = this.data.TVM, name = registers[key], id = "TVM" + name;
    if (action === "CPT") {
      this.x = guard(math.tvm(d, name));
      this.data.ans = d[name] = this.x;
      this.invalidate("TVM");
      this.data.marks[id] = "*";
    } else if (action === "RCL") this.x = d[name];
    else {
      d[name] = this.x;
      this.invalidate("TVM");
      this.data.marks[id] = "◁";
    }
    this.input(this.x);
    if (!this.sheet) {
      this.caption = key;
      this.mark = this.data.marks[id] ?? "";
    }
  }

  input(value, entry = "") {
    this.x = guard(value);
    this.pending = false;
    this.entry = entry;
    this.dirty = true;
    this.caption = this.mark = "";
  }

  reduce(level) {
    while (this.stack.length) {
      const {op, left} = this.stack.at(-1);
      if (op === "(" || (this.format.aos && precedence[op] < level)) break;
      this.stack.pop();
      this.input(math.binary(op, left, this.x));
    }
  }

  operator(op) {
    if (this.pending && this.stack.at(-1)?.op !== "(") this.stack.pop();
    this.reduce(precedence[op]);
    check(this.stack.filter(item => item.op !== "(").length < 8, 3);
    this.stack.push({op, left: this.x});
    this.input(this.x);
    this.pending = true;
  }

  finish() {
    if (this.constant && !this.stack.length) {
      const {op, right, percent} = this.constant;
      this.input(math.binary(op, this.x, percent ? this.x * right / 100 : right));
    }
    if (this.constant && this.stack.length && this.constant.right === undefined) {
      this.constant.right = this.x;
    }
    while (this.stack.length) {
      this.reduce(0);
      if (this.stack.length) this.stack.pop();
    }
    this.input(this.x);
    this.data.ans = this.x;
  }

  unary(key, action) {
    const x = this.x;
    switch (key) {
      case "ANS": return this.input(this.data.ans);
      case "xP/Y": return this.input(x * this.data.TVM.py);
      case "ROUND": return this.input(math.round(x, this.format.dec));
      case "x²": return this.input(x * x);
      case "√x": return this.input(Math.sqrt(x));
      case "1/x": return this.input(math.binary("÷", 1, x));
      case "LN": check(x > 0); return this.input(Math.log(x));
      case "eˣ": return this.input(Math.exp(x));
      case "x!": {
        check(Number.isInteger(x) && x >= 0 && x <= 69);
        let result = 1;
        for (let n = 2; n <= x; n++) result *= n;
        return this.input(result);
      }
      case "RAND":
        if (action === "STO") {
          check(x > 0 && Number.isInteger(x));
          this.data.seed = x % 2147483647 || 1;
          return this.input(x);
        }
        this.data.seed = this.data.seed * 16807 % 2147483647;
        return this.input(this.data.seed / 2147483647);
      case "%": {
        const last = this.stack.at(-1);
        const relative = ["+", "−"].includes(last?.op);
        if (relative && this.constant) Object.assign(this.constant, {percent: true, right: x});
        return this.input(x / 100 * (relative ? last.left : 1));
      }
      case "SIN": case "COS": case "TAN": {
        const scale = this.hyp || this.format.rad ? 1 : Math.PI / 180;
        const fn = (this.inv ? "a" : "") + key.toLowerCase() + (this.hyp ? "h" : "");
        const arg = this.inv ? x : x * scale;
        if (fn === "tan") check(Math.abs(Math.cos(arg)) > 1e-14);
        let result = Math[fn](arg) / (this.inv ? scale : 1);
        if (!this.hyp && !this.inv && Math.abs(result) < 1e-14 && Math.abs(arg) > 1) result = 0;
        this.hyp = this.inv = false;
        return this.input(result);
      }
    }
  }

  press(physical) {
    if (physical === "ON/OFF") {
      if (!this.off) this.standard();
      this.off = !this.off;
      return;
    }
    if (this.off) return;
    if (this.error) {
      if (physical === "CE/C") {
        if (this.field.auto) { this.clearMath(); this.dirty = true; }
        else this.loadField();
      }
      return;
    }
    if (physical === "2ND") { this.second = !this.second; return; }
    const key = this.second || (this.inv || this.hyp) && ["(", ")", "yˣ"].includes(physical)
      ? secondary[physical] ?? physical : physical;
    this.second = false;
    try {
      this.handle(key);
    } catch (e) {
      if (!(e instanceof RangeError) || !/^[1-8]$/.test(e.message)) throw e;
      this.clearMath();
      this.error = Number(e.message);
    }
  }

  handle(key) {
    const action = this.mode;
    this.mode = "";
    if (key === "QUIT") return this.standard();
    if (this.sheet === "RESET") {
      if (key === "ENTER") this.assign();
      else if (key === "CE/C") this.standard();
      return;
    }
    if (key !== "=" && key !== "%" && !/^[0-9.]$/.test(key)) this.constant = null;
    if (key in templates || ["DATA", "STAT", "DEPR", "CF", "RESET"].includes(key)) return this.open(key);
    if (key === "CLR WORK") return this.clearSheet();
    if (key === "CLR TVM" && !this.sheet) {
      for (const name of Object.values(registers)) {
        this.data.TVM[name] = 0;
        delete this.data.marks["TVM" + name];
      }
      return this.standard();
    }
    if (key === "SET") return this.toggle();
    if (key === "DEL" || key === "INS") return this.editRow(key === "INS");
    if (key === "↓" || key === "↑") return this.navigate(key === "↓" ? 1 : -1);
    if (key === "ENTER") return this.assign();
    if (key === "CPT" && this.sheet) return this.assign(true);
    if (key === "CE/C") {
      if (this.entry) return this.input(0);
      return this.loadField();
    }
    if (["STO", "RCL", "CPT"].includes(key)) {
      this.mode = key;
      this.entry = "";
      return;
    }
    if (key in registers) return this.variable(key, action);
    if (action === "STO" && key in precedence) { this.mode = "STO" + key; return; }
    if ((action.startsWith("STO") || action === "RCL") && /^\d$/.test(key)) {
      const memory = this.data.MEM, id = "m" + key;
      if (action === "RCL") return this.input(memory[id]);
      memory[id] = action === "STO" ? this.x : guard(math.binary(action.slice(3), memory[id], this.x));
      this.data.marks["MEM" + id] = "◁";
      return;
    }
    if (/^[0-9.]$/.test(key)) {
      let str = this.entry;
      if (key === "." && str.includes(".")) return;
      if (str.replace(/\D/g, "").length >= 10 && key !== ".") return;
      if (key !== "." && /^-?0$/.test(str)) str = str.slice(0, -1);
      str += key === "." && !str ? "0." : key;
      return this.input(Number(str), str);
    }
    if (key === "→") {
      if (!this.entry) return;
      const str = this.entry.slice(0, -1);
      return str === "-" || !str ? this.input(0) : this.input(Number(str), str);
    }
    if (key === "+/−") {
      const str = this.entry;
      return this.input(-this.x, str ? (str.startsWith("-") ? str.slice(1) : "-" + str) : "");
    }
    if (key === "INV") { this.inv = !this.inv; return; }
    if (key === "HYP") { this.hyp = !this.hyp; return; }
    if (key === "K") {
      const last = this.stack.at(-1);
      if (last && last.op !== "(") this.constant = {op: last.op, right: this.pending ? undefined : this.x};
      return;
    }
    if (key in precedence) return this.operator(key);
    if (key === "(") {
      check(this.stack.filter(v => v.op === "(").length < 15, 3);
      this.stack.push({op: "("});
      this.pending = true;
      this.entry = "";
      return;
    }
    if (key === ")") {
      this.reduce(0);
      if (this.stack.length) this.stack.pop();
      return this.input(this.x);
    }
    if (key === "=") return this.finish();
    this.unary(key, action);
  }

  display() {
    if (this.off) return {label: "", text: "", flags: []};
    if (this.error) return {label: "Error", text: String(this.error), flags: []};
    const f = this.field, fmt = this.format;
    const flags = [this.second && "2nd", this.inv && "INV", this.hyp && "HYP",
      (f.compute || this.mode === "CPT") && "COMPUTE", f.enter && "ENTER", f.set && "SET",
      this.sheet && this.sheet !== "RESET" && this.sheet !== "BGN" && "↕",
      f.del && "DEL", f.ins && "INS", this.data.TVM.begin && "BGN", fmt.rad && "RAD", this.mark].filter(Boolean);
    let label = f.label;
    const assigned = !this.dirty && !!this.sheet && !f.setting || !!this.caption && this.caption !== "RST";
    let text = "";
    if (assigned && dateKeys.includes(f.key)) {
      text = math.dateText(this.book[f.key], fmt.euro);
      if (this.sheet === "DATE" && this.mark === "*") {
        label = ["SUN","MON","TUE","WED","THU","FRI","SAT"][new Date(this.book[f.key] * 86400000).getUTCDay()];
      }
    } else if (!this.dirty && f.setting) {
      if (f.key === "euro") text = math.dateText(defaultDate, fmt.euro);
      if (f.key === "separators") text = fmt.separators ? "1.000,00" : "1,000.00";
    } else {
      text = this.entry || formatNumber(this.x, fmt.dec);
      const [integer, fraction] = text.split(".");
      if (!text.includes("e")) {
        text = integer.replace(/\B(?=(\d{3})+(?!\d))/g, fmt.separators ? "." : ",");
        if (fraction !== undefined) text += (fmt.separators ? "," : ".") + fraction;
      } else if (fmt.separators) text = text.replace(".", ",");
    }
    return {label, text, flags, assigned};
  }
}

function formatNumber(x, dec) {
  const magnitude = Math.abs(x);
  if (magnitude >= 9999999999.5 || (magnitude > 0 && magnitude < 1e-9)) return x.toExponential(6);
  if (dec === 9) {
    const value = Number(x.toPrecision(10));
    return value.toFixed(9).replace(/\.?0+$/, "");
  }
  let places = Math.min(dec, 10 - Math.trunc(magnitude).toString().length);
  let rounded = math.round(x, places);
  if (Math.trunc(Math.abs(rounded)).toString().length + places > 10) {
    places--;
    rounded = math.round(x, places);
  }
  return rounded.toFixed(places);
}

if (typeof module !== "undefined") module.exports = {Calculator, keypad};
