"use strict";

const $ = id => document.getElementById(id);
const storageKey = "ba-finance.standard.v2";
let previous;
try { previous = JSON.parse(localStorage.getItem(storageKey)); } catch { /* 隐私模式下仅在内存中保存 */ }
const calc = new Calculator(previous);
const keys = new Map();
const help = document.querySelector("dialog");
$("help").onclick = () => help.showModal();

const inks = {
  black: ["#39393a", "#252526", "#303031", "#fff"],
  white: ["#fff", "#fff", "#e6e5e2", "#151516"],
  grey: ["#b6b2ae", "#9b9794", "#918e8c", "#fff"],
  cream: ["#f4e5c1", "#e1cda1", "#d2bc90", "#fff"]
};
const paint = (color, [top, mid, bottom]) => `
  <linearGradient id="${color}" x2=".2" y2="1">
    <stop stop-color="${top}"/><stop offset=".55" stop-color="${mid}"/>
    <stop offset="1" stop-color="${bottom}"/>
  </linearGradient>`;
document.querySelector(".shell defs").insertAdjacentHTML("beforeend",
  Object.entries(inks).map(([key, values]) => paint(key, values)).join("") +
  paint("capRim", ["#747474", "#444", "#151516"]));

// 以 440 × 900 的机身为坐标系。每个按键的热区包含上方副功能。
function keyShape(i, key, alt = "") {
  const row = Math.floor(i / 5), col = i % 5;
  const numeric = row >= 5 && col > 0 && col < 4;
  const arithmetic = row >= 3 && col === 4;
  const tall = numeric || arithmetic || i === 40;
  const center = 116 + col * 72;
  const y = numeric ? 673 + 62.5 * (row - 5) :
    arithmetic ? 573 + 63 * (row - 3) : i === 40 ? 824 : 416 + row * 50;
  const top = numeric ? y - 36 : arithmetic ? y - 38 : y - (i === 40 ? 41 : 33);
  const height = numeric ? 62.5 : arithmetic ? 63 : i === 40 ? 63 : 50;
  const color = numeric ? "grey" : row === 2 ? "white" : i === 5 ? "cream" : "black";
  const fg = inks[color][3];
  const shape = tall ? "M-29 -13 Q-29 -22 -18 -22 H18 Q29 -22 29 -13 V1 Q29 22 3 22 H-3 Q-29 22 -29 1Z"
    : "M-29 -6 Q-29 -15 -18 -15 Q0 -17 18 -15 Q29 -15 29 -6 V3 Q29 16 0 16 Q-29 16 -29 3Z";
  const font = numeric ? 32 : arithmetic ? 33 : row === 3 || key === "yˣ" ? 24 : row === 2 ? 17 : 20;
  const lengths = {
    CPT: 29, ENTER: 46, "ON/OFF": 51, "2ND": 30, CF: 19, NPV: 30, IRR: 26,
    N: 10, "I/Y": 27, PV: 21, PMT: 34, FV: 21, INV: 26, STO: 30, RCL: 30,
    "CE/C": 31, LN: 19, "1/x": 32, "x²": 24, "yˣ": 24, "(": 7, ")": 7, "+/−": 42
  };
  const special = {
    "↑": '<path d="M-2 9V-3H-7L0 -12L7 -3H2V9Z"/>',
    "↓": '<path d="M-2 -10V2H-7L0 11L7 2H2V-10Z"/>',
    "→": '<path d="M-13 -2H3V-7L15 0L3 7V2H-13Z"/>',
    "√x": '<path d="M-15 -2h3l3 9 5 -15h18" fill="none" stroke="white" stroke-width="2.4"/><text x="5" y="7" font-size="21" font-style="italic">x</text>',
    ".": '<circle r="3.6"/>',
    "÷": '<path d="M-12 -2H12V2H-12Z"/><circle cy="-9" r="2.7"/><circle cy="9" r="2.7"/>',
    "×": '<path stroke="white" stroke-width="4" d="M-9 -9L9 9M9 -9L-9 9"/>',
    "−": '<path stroke="white" stroke-width="4" d="M-12 0H12"/>',
    "+": '<path stroke="white" stroke-width="4" d="M-12 0H12M0 -12V12"/>',
    "=": '<path stroke="white" stroke-width="4" d="M-12 -5H12M-12 5H12"/>',
    "+/−": '<path stroke="white" stroke-width="3" d="M-20 0H-4M-12 -8V8M0 -12V12M4 0H20"/>'
  };
  const legend = special[key] ?? `<text y="${font * .35}" font-size="${font}" textLength="${lengths[key] ?? 16}"
      lengthAdjust="spacingAndGlyphs" font-style="${["x²","yˣ","1/x"].includes(key) ? "italic" : "normal"}">${key.replace("/", key === "ON/OFF" || key === "CE/C" ? "|" : "/")}</text>`;
  const subWidth = {"CLR WORK": 60, "CLR TVM": 54, "Δ%": 22, "xP/Y": 28, "eˣ": 18, "x!": 12, K: 9};
  const sub = alt ? `<text y="${tall ? -25.5 : -19.5}" font-size="15.5" fill="#faeac5" textLength="${subWidth[alt] ?? alt.length * 7.4}"
      lengthAdjust="spacingAndGlyphs">${alt}</text>` : "";
  const button = document.createElement("button");
  button.style.cssText = `left:${(center - 36 - 40) / 4.4}%;top:${(top - 59) / 9}%;width:${72 / 4.4}%;height:${height / 9}%`;
  button.setAttribute("aria-label", key);
  button.dataset.key = key;
  if (alt) button.setAttribute("aria-description", "2ND " + alt);
  button.innerHTML = `<svg viewBox="-36 ${top-y} 72 ${height}" preserveAspectRatio="none" aria-hidden="true"
    font-family="Arial, sans-serif" text-anchor="middle" font-weight="bold">
    ${sub}
    <g class="cap" fill="${fg}">
      ${i === 4 ? '<rect x="-34" width="68" y="-15" height="30" rx="8" fill="#09090a" stroke="#363636"/>' : ""}
      <path d="${shape}" stroke="#070708" stroke-width="4" fill="black"/>
      <path d="${shape}" stroke="url(#capRim)" stroke-width="1.6" fill="url(#${color})"/>
      ${row === 2 ? `<path d="${shape}" fill="none" stroke="#1c1c1d" stroke-width="3"/>` : ""}
      ${legend}
    </g>
  </svg>`;
  return button;
}

// 十位七段液晶。小数点和千分位跟随前一位，占用段间空隙。
const segments = ["abcdef","bc","abdeg","abcdg","bcfg","acdfg","acdefg","abc","abcdefg","abcdfg"];
const paths = [
  "M2 3L5 0H16L19 3L16 6H5Z", "M19 4L21 6V24L18 27L15 24V8Z",
  "M18 28L21 31V49L19 52L15 48V31Z", "M2 52L5 49H16L19 52L16 55H5Z",
  "M0 31L3 28L6 31V48L2 52L0 49Z","M2 4L6 8V24L3 27L0 24V6Z","M4 27.5L7 24.5H14L17 27.5L14 30.5H7Z"
];
function digit(token, x) {
  const active = segments[token[0]] || (token[0] === "-" ? "g" : "");
  const dot = token[1] ? '<circle cx="24" cy="52.5" r="2.5"/>' : "";
  const comma = token[1] === "," ? '<path d="M23 53h3l-4 7h-1Z"/>' : "";
  return `<g transform="translate(${x} 26) skewX(-5) scale(.95 1)">` +
    paths.map((p, i) => `<path d="${p}" opacity="${active.includes("abcdefg"[i]) ? 1 : .026}"/>`).join("") +
    dot + comma + "</g>";
}

const indicators = [
  ["2nd", 6, 21], ["INV", 30, 18], ["HYP", 51, 22], ["COMPUTE", 77, 54],
  ["ENTER", 134, 38], ["SET", 175, 20], ["↕", 200, 17], ["DEL", 220, 21],
  ["INS", 245, 18], ["BGN", 267, 24], ["RAD", 294, 24], ["◁", 321, 12], ["*", 336, 10]
];

// 变量区为 5×7 点阵，数字区为独立的七段显示。
const glyphs = {
  A:"0e11111f111111", B:"1e11111e11111e", C:"0f10101010100f", D:"1e11111111111e",
  E:"1f10101e10101f", F:"1f10101e101010", G:"0f10101711110f", H:"1111111f111111",
  I:"0e04040404040e", J:"0702020212120c", K:"11121418141211", L:"1010101010101f",
  M:"111b1515111111", N:"11191915131311", O:"0e11111111110e", P:"1e11111e101010",
  Q:"0e11111115120d", R:"1e11111e141211", S:"0f10100e01011e", T:"1f040404040404",
  U:"1111111111110e", V:"11111111110a04", W:"1111111515150a", X:"11110a040a1111",
  Y:"11110a04040404", Z:"1f01020408101f", "0":"0e11131519110e", "1":"040c040404040e",
  "2":"0e11010204081f", "3":"1e01010601011e", "4":"02060a121f0202", "5":"1f10101e01011e",
  "6":"0e10101e11110e", "7":"1f010204080808", "8":"0e11110e11110e", "9":"0e11110f01010e",
  a:"00000e010f110f", b:"1010161911111e", h:"10101619111111", n:"00001619111111",
  o:"00000e1111110e", r:"00001619101010", u:"0000111111130d", x:"0000110a040a11",
  y:"000011110f010e", "ẋ":"1f00110a040a11", "ȳ":"1f0011110f010e", "σ":"00000f1212120c",
  "Σ":"1f10080408101f", "²":"06010207000000", "′":"06020400000000", "/":"01020204080810",
  "%":"18190204081303", "#":"0a0a1f0a1f0a0a", "?":"0e110102040004", "-":"0000001f000000"
};
function matrix(label, width, assigned) {
  if (!label) return "";
  const chars = [...label.replace("x̄", "ẋ")];
  let dots = "";
  chars.forEach((char, i) => {
    const rows = glyphs[char]?.match(/../g) ?? [];
    rows.forEach((row, j) => {
      for (let k = 0; k < 5; k++) {
        if (parseInt(row, 16) & (16 >> k)) dots += `M${i*6+k} ${j}h.87v.925h-.87Z`;
      }
    });
  });
  return `<g transform="translate(10 29) skewX(-5)">
    <path transform="scale(${width/(chars.length*6-1)} 7)" d="${dots}"/>
    ${assigned ? `<path d="M${width+4} 19h13v4h-13z M${width+4} 26h13v4h-13z"/>` : ""}
    </g>`;
}
function render() {
  const {label, text, flags, assigned} = calc.display();
  $("lcd").setAttribute("aria-label", [label, assigned ? "=" : "", text, ...flags].filter(Boolean).join(" "));
  keys.get("2ND").setAttribute("aria-pressed", String(calc.second));
  if (calc.off) { $("screen").replaceChildren(); return; }
  const info = indicators.map(([flag, x, width]) => flags.includes(flag) ?
    `<text x="${x}" y="18" textLength="${width}" lengthAdjust="spacingAndGlyphs">${flag === "↕" ? "⬆⬇" : flag}</text>` : "").join("");
  const [number, exponent] = text.split("e");
  const tokens = number.match(/.[.,]?/g) ?? [];
  const available = label ? Math.min(74, label.replace("x̄","x").length * 18) : 0;
  const start = available + (assigned ? 32 : 10);
  const end = exponent ? 310 : 350;
  const step = Math.min(25.7, (end - start) / (tokens.length || 1));
  const digits = tokens.map((token, i) => digit(token, i * 25.7)).join("");
  const header = matrix(label, available, assigned);
  $("screen").innerHTML = `<g font-family="Arial,sans-serif" font-size="12" font-weight="bold">${info}</g>
    ${header}<g transform="translate(${end-step*tokens.length} 0) scale(${step/25.7} 1)">${digits}</g>
    ${exponent ? `<text x="311" y="77" textLength="38" lengthAdjust="spacingAndGlyphs" font-size="28" font-family="monospace">${exponent}</text>` : ""}`;
}

let sleepTimer, calculation;
function sleepAfterIdle() {
  clearTimeout(sleepTimer);
  if (!calc.off) sleepTimer = setTimeout(() => {
    calc.off = true;
    render();
  }, 300000);
}

function commitKey(key) {
  calc.press(key);
  try { localStorage.setItem(storageKey, JSON.stringify(calc.data)); } catch { /* 禁用存储时不打断计算 */ }
  render();
  sleepAfterIdle();
}

function press(key) {
  if (calculation) {
    if (key === "ON/OFF") {
      clearTimeout(calculation.timer);
      calculation = null;
      calc.clearMath();
      calc.error = 8;
      render();
    } else {
      const next = calculation.key;
      clearTimeout(calculation.timer);
      calculation = null;
      commitKey(next);
      commitKey(key);
    }
    return;
  }
  const iterative = (calc.mode === "CPT" && key === "I/Y") ||
    (key === "CPT" && ["irr","yld"].includes(calc.field.key)) ||
    (key === "↓" && ["p2","yr"].includes(calc.field.key));
  if (iterative && !calc.second && !calc.off && !calc.error) {
    calculation = {key, timer: setTimeout(() => {
      calculation = null;
      commitKey(key);
    }, 120)};
    return;
  }
  commitKey(key);
}

keypad.forEach(([key, alt], i) => {
  const button = keyShape(i, key, alt);
  $("keys").append(button);
  keys.set(key, button);
  let repeating = false, repeat;
  button.onclick = () => {
    if (!repeating) press(key);
    repeating = false;
  };
  if (key === "↓" || key === "↑") {
    button.onpointerdown = e => {
      repeating = false;
      if (calc.second || !e.isPrimary) return;
      button.setPointerCapture(e.pointerId);
      function scroll() {
        repeating = true;
        press(key);
        repeat = setTimeout(scroll, 140);
      }
      repeat = setTimeout(scroll, 480);
    };
    button.onlostpointercapture = button.onpointercancel = button.onpointerup = () => clearTimeout(repeat);
  }
});
const keyboard = {
  Escape: "CE/C", Backspace: "→", "*": "×", "/": "÷", "-": "−", "^": "yˣ",
  ArrowDown: "↓", ArrowUp: "↑", Shift: "2ND", F2: "2ND", ",": ".", c: "CPT",
  n: "N", i: "I/Y", p: "PV", t: "PMT", f: "FV", s: "STO", r: "RCL"
};
document.addEventListener("keydown", event => {
  if (help.open || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === "Enter" && event.target === $("help")) return;
  if (event.key === "Shift" || event.key === "Tab") return;
  const key = event.key === "Enter" ? (calc.field.enter || calc.second ? "ENTER" : "=") :
    keyboard[event.key] ?? event.key;
  if (keys.has(key)) {
    event.preventDefault();
    const button = keys.get(key);
    button.classList.add("pressed");
    setTimeout(() => button.classList.remove("pressed"), 100);
    press(key);
  }
});
let shiftOnly;
document.addEventListener("keydown", e => { shiftOnly = e.key === "Shift"; });
document.addEventListener("keyup", e => {
  if (e.key === "Shift" && shiftOnly && !help.open) press("2ND");
  shiftOnly = false;
});
sleepAfterIdle();
render();
