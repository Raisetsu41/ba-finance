"use strict";

// 独立计算模块。用编号异常把输入错误传回面板。
const Finance = (() => {
  function check(condition, code = 2) {
    if (!condition) throw new RangeError(String(code));
  }

  function guard(value) {
    check(!Number.isNaN(value));
    check(Number.isFinite(value) && Math.abs(value) < 1e100, 1);
    return Math.abs(value) < 1e-99 ? 0 : Number(value.toPrecision(13));
  }

  // 十进制舍入，负数的中点向远离零的方向取整。
  function round(value, dec) {
    if (dec === 9) return Number(value.toPrecision(10));
    const [base, power] = Math.abs(value).toExponential(12).split("e");
    const integer = Math.round(Number(base + "e" + (Number(power) + dec)));
    return Math.sign(value) * integer / 10 ** dec;
  }

  function divide(a, b) {
    check(b !== 0, 1);
    return a / b;
  }

  function power(a, b) {
    if (a >= 0 || Number.isInteger(b)) return a ** b;
    const n = Math.round(1 / b);
    check(Math.abs(n % 2) === 1 && Math.abs(n * b - 1) < 1e-11);
    return -((-a) ** b);
  }

  function binary(op, a, b) {
    switch (op) {
      case "+": return a + b;
      case "−": return a - b;
      case "×": return a * b;
      case "÷": return divide(a, b);
      case "yˣ": return power(a, b);
      case "nCr":
      case "nPr": {
        check(Number.isInteger(a) && Number.isInteger(b) && a >= b && b >= 0);
        const k = op === "nCr" ? Math.min(b, a - b) : b;
        let result = 1;
        for (let i = 1; i <= k; i++) {
          result *= (a - i + 1) / (op === "nCr" ? i : 1);
          check(result < 1e100, 1);
        }
        return Math.round(result);
      }
      default: throw Error("Unknown operator");
    }
  }

  // t = ln(1 + 每期利率)。按零点两侧逐步扩展区间，比较实际利率的绝对值。
  function root(fn) {
    const zero = fn(0);
    if (!zero) { check(zero === 0, 7); return 0; }
    function search(direction) {
      let a = 0;
      for (let i = 1; i <= 1600; i++) {
        let b = direction * (i <= 1000 ? i / 1000 : 1 + (i - 1000) ** 2 / 1500);
        const f = fn(b);
        if (f === 0) return b;
        if (Number.isNaN(f)) break;
        if (Math.sign(f) !== Math.sign(zero)) {
          for (let j = 0; j < 75; j++) {
            const mid = (a + b) / 2;
            const y = fn(mid);
            if (!y) { check(y === 0, 7); return mid; }
            if (Math.sign(y) === Math.sign(zero)) a = mid;
            else b = mid;
          }
          return (a + b) / 2;
        }
        a = b;
      }
      return Infinity;
    }
    const pos = search(1), neg = search(-1);
    const best = Math.abs(Math.expm1(neg)) < Math.expm1(pos) ? neg : pos;
    check(Number.isFinite(best), 7);
    return best;
  }

  function logRate({rate, py, cy}) {
    check(rate > -100 * cy, 5);
    return Math.log1p(rate / (100 * cy)) * cy / py;
  }

  function tvm(d, key) {
    const {n, pv, pmt, fv, begin, py, cy} = d;
    // 以现值或终值中较小的增长因子折算，避免长周期求根时溢出。
    function factors(t) {
      const pvFactor = Math.exp(Math.min(0, n * t));
      const fvFactor = Math.exp(Math.min(0, -n * t));
      let annuity = n;
      if (t !== 0) {
        const q = n * t > 0 ? -Math.expm1(-n * t) : Math.expm1(n * t);
        annuity = q / (begin ? -Math.expm1(-t) : Math.expm1(t));
      }
      return [pvFactor, annuity, fvFactor];
    }
    if (key === "rate") {
      const signs = [pv, n * pmt, fv];
      check(n !== 0 && Math.min(...signs) < 0 && Math.max(...signs) > 0, 5);
      const t = root(t => {
        const [a, b, c] = factors(t);
        return pv * a + pmt * b + fv * c;
      });
      return 100 * cy * Math.expm1(t * py / cy);
    }
    const t = logRate(d);
    if (key === "n") {
      if (t === 0) return divide(-(pv + fv), pmt);
      const r = Math.expm1(t);
      const amount = pmt * (begin ? Math.exp(t) : 1);
      const change = divide(-(pv + fv) * r, amount + pv * r);
      check(change > -1, 5);
      return Math.log1p(change) / t;
    }
    const [a, b, c] = factors(t);
    if (key === "pv") return divide(-(pmt * b + fv * c), a);
    if (key === "fv") return divide(-(pv * a + pmt * b), c);
    return divide(-(pv * a + fv * c), b);
  }

  function amortize(d, {p1, p2}, dec) {
    check(p2 >= p1);
    const rate = Math.expm1(logRate(d));
    const payment = round(d.pmt, dec);
    let bal = d.pv, prn = 0, int = 0;
    for (let i = 1; i <= p2; i++) {
      const interest = i === 1 && d.begin ? 0 : round(-bal * rate, dec);
      const principal = payment - interest;
      bal = guard(bal + principal);
      if (i >= p1) { prn += principal; int += interest; }
    }
    return {bal, prn, int};
  }

  // 把重复现金流写成等比数列，负利率求根时从末期反向折现。
  function cash({cf0, rows}, discount, irr) {
    function sum(t) {
      const reverse = irr && t < 0;
      if (reverse) t = -t;
      let value = reverse ? 0 : cf0, period = reverse ? 0 : 1;
      for (let i = 0; i < rows.length; i++) {
        const [amount, freq] = rows[reverse ? rows.length - i - 1 : i];
        if (amount) {
          const weight = t === 0 ? freq : Math.expm1(-t * freq) / Math.expm1(-t);
          value += amount * weight * Math.exp(-period * t);
        }
        period += freq;
      }
      return value + (reverse ? cf0 * Math.exp(-period * t) : 0);
    }
    if (!irr) {
      check(discount > -100, 5);
      return sum(Math.log1p(discount / 100));
    }
    const amounts = [cf0, ...rows.map(row => row[0])];
    check(Math.min(...amounts) < 0 && Math.max(...amounts) > 0, 5);
    // 首尾零现金流会使折现多项式在极端利率下数值下溢。
    const trimmed = rows.slice();
    while (trimmed.length && !trimmed.at(-1)[0]) trimmed.pop();
    rows = trimmed;
    while (!cf0 && rows.length) {
      const [amount, freq] = rows.shift();
      cf0 = amount;
      if (amount && freq > 1) rows.unshift([amount, freq - 1]);
    }
    return Math.expm1(root(sum)) * 100;
  }

  // 日期按 UTC 自 Unix 纪元起的天数存储，避免夏令时影响。
  const day = 86400000;
  const serial = (y, m, d) => Date.UTC(y, m - 1, d) / day;
  function parts(num) {
    const date = new Date(num * day);
    return [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()];
  }
  function parseDate(value, euro) {
    const code = Math.round(value * 10000);
    check(Math.abs(code - value * 10000) < 1e-6 && value > 0, 6);
    const front = Math.floor(code / 10000), back = Math.floor(code / 100) % 100;
    const [m, d] = euro ? [back, front] : [front, back];
    const y = (code % 100 >= 80 ? 1900 : 2000) + code % 100;
    const number = serial(y, m, d);
    check(m >= 1 && m <= 12 && d >= 1 && parts(number)[2] === d, 6);
    return number;
  }
  const two = n => String(n).padStart(2, "0");
  function dateText(num, euro, input = false) {
    const [y, m, d] = parts(num);
    const [first, second] = euro ? [d, m] : [m, d];
    return input ? Number(first + "." + two(second) + two(y % 100))
      : [two(first), two(second), y].join("-");
  }
  function daysBetween(first, last, use360) {
    if (!use360) return last - first;
    const [y1, m1, d1] = parts(first), [y2, m2, d2] = parts(last);
    return 360 * (y2 - y1) + 30 * (m2 - m1) +
      (d1 >= 30 ? Math.min(d2, 30) : d2) - Math.min(d1, 30);
  }
  function dateSolve({dt1, dt2, dbd, basis}, key) {
    if (key === "dbd") return daysBetween(dt1, dt2, basis);
    check(!basis, 4);
    const result = key === "dt1" ? dt2 - dbd : dt1 + dbd;
    check(result >= serial(1980, 1, 1) && result < serial(2080, 1, 1), 4);
    return result;
  }

  function bond({sdt, rdt, cpn, rv, basis, annual, yld, pri}, key) {
    check(rdt > sdt, 6);
    const freq = annual ? 1 : 2, coupon = cpn / freq;
    const [year, month, date] = parts(rdt);
    const endOfMonth = date === parts(serial(year, month + 1, 0))[2];
    function couponDate(k) {
      const m = month - k * 12 / freq;
      const last = serial(year, m + 1, 0);
      return endOfMonth ? last : Math.min(last, serial(year, m, date));
    }
    let n = 1;
    while (couponDate(n) > sdt) n++;
    const prev = couponDate(n), next = couponDate(n - 1);
    const period = basis ? 360 / freq : next - prev;
    const ai = coupon * daysBetween(prev, sdt, basis) / period;
    if (key === "ai") return ai;
    const remaining = daysBetween(sdt, next, basis) / period;
    if (n === 1) {
      return key === "pri" ? divide(rv + coupon, 1 + remaining * yld / (100 * freq)) - ai :
        divide((divide(rv + coupon, pri + ai) - 1) * 100 * freq, remaining);
    }
    function price(t) {
      const coupons = t === 0 ? n : Math.expm1(-n * t) / Math.expm1(-t);
      return rv * Math.exp(-t * (n - 1 + remaining)) +
        (coupon ? coupon * coupons * Math.exp(-t * remaining) : 0) - ai;
    }
    if (key === "pri") {
      check(yld > -100 * freq, 5);
      return price(Math.log1p(yld / (100 * freq)));
    }
    check(pri > 0, 4);
    return 100 * freq * Math.expm1(root(t => price(t) - pri));
  }

  function depreciate({method, lif, m01, dt1, cst, sal, yr, db, dbx}, dec) {
    check(sal <= cst);
    check(lif > 0 && (method.startsWith("SL") || Number.isInteger(lif)), 4);
    let delay = (m01 - 1) / 12;
    if (method === "SLF") {
      const [, month, date] = parts(dt1);
      delay = ((month - 1) * 30 + Math.min(date - 1, 30)) / 360;
    }
    const lifeSum = lif * (lif + 1) / 2;
    const french = lif < 3 ? 1 : lif <= 4 ? 1.5 : lif <= 6 ? 2 : 2.5;
    const ratio = (method === "DBF" ? french : (method === "DBX" ? dbx : db) / 100) / lif;
    let rbv = cst, dep = 0;
    for (let year = 1; year <= yr; year++) {
      const remain = rbv - sal, left = lif + delay - year + 1;
      const portion = year === 1 ? 1 - delay : 1;
      if (remain <= 0 || left <= 0) { dep = 0; break; }
      if (left <= 1) dep = remain;
      else if (method.startsWith("SL")) dep = (cst - sal) / lif * portion;
      else if (method === "SYD") {
        dep = (cst - sal) * (year === 1 ? lif * portion : left) / lifeSum;
      } else {
        dep = Math.min(remain, rbv * ratio) * portion;
        if (method !== "DB") dep = Math.max(dep, remain * portion / (year === 1 ? lif : left));
      }
      dep = Math.min(remain, round(dep, dec));
      rbv = guard(rbv - dep);
    }
    return {dep, rbv, rdv: rbv - sal};
  }

  function statistics(rows, {model, xp, yp}, key) {
    check(rows.length, 1);
    const single = model === "1-V";
    const logX = model === "Ln" || model === "PWR";
    const logY = model === "EXP" || model === "PWR";
    let n = 0, mx = 0, my = 0, xx = 0, yy = 0, xy = 0;
    let sumx = 0, sumy = 0, sumxx = 0, sumyy = 0, sumxy = 0;
    // 加权在线更新均值和离差，避免大数相减丢失精度。
    for (let [x, y] of rows) {
      const w = single ? y : 1;
      check(w >= 0 && (!logX || x > 0) && (!logY || y > 0));
      if (!w) continue;
      if (logX) x = Math.log(x);
      if (logY) y = Math.log(y);
      const dx = x - mx, dy = y - my;
      n += w;
      mx += w / n * dx;
      my += w / n * dy;
      xx += w * dx * (x - mx);
      yy += w * dy * (y - my);
      xy += w * dx * (y - my);
      sumx += w * x; sumy += w * y;
      sumxx += w * x * x; sumyy += w * y * y; sumxy += w * x * y;
    }
    check(n > 0, 1);
    const base = {n, mx, my, sumx, sumy, sumxx, sumyy, sumxy,
      sx: Math.sqrt(xx / (n - 1)), sy: Math.sqrt(yy / (n - 1)),
      px: Math.sqrt(xx / n), py: Math.sqrt(yy / n)};
    if (key in base) { check(Number.isFinite(base[key]), 1); return base[key]; }
    const b = divide(xy, xx), a = my - b * mx;
    if (key === "r") return divide(xy, Math.sqrt(xx * yy));
    if (key === "a") return logY ? Math.exp(a) : a;
    if (key === "b") return model === "EXP" ? Math.exp(b) : b;
    if (key === "xp") {
      const estimate = divide((logY ? Math.log(yp) : yp) - a, b);
      return logX ? Math.exp(estimate) : estimate;
    }
    const estimate = a + b * (logX ? Math.log(xp) : xp);
    return logY ? Math.exp(estimate) : estimate;
  }

  function business(d, key) {
    const {old, next, change, pd, nom, eff, cy, cst, sel, mar, fc, vc, p, pft, q} = d;
    switch (key) {
      case "old": return divide(next, power(1 + change / 100, pd));
      case "next": return old * power(1 + change / 100, pd);
      case "change": return 100 * (power(divide(next, old), divide(1, pd)) - 1);
      case "pd": return divide(Math.log(divide(next, old)), Math.log1p(change / 100));
      case "nom": return 100 * cy * Math.expm1(Math.log1p(eff / 100) / cy);
      case "eff": return 100 * Math.expm1(cy * Math.log1p(nom / (100 * cy)));
      case "cst": return sel * (1 - mar / 100);
      case "sel": return divide(cst, 1 - mar / 100);
      case "mar": return 100 * divide(sel - cst, sel);
      case "fc": return (p - vc) * q - pft;
      case "vc": return p - divide(fc + pft, q);
      case "p": return vc + divide(fc + pft, q);
      case "pft": return (p - vc) * q - fc;
      case "q": return divide(fc + pft, p - vc);
    }
  }

  return {check, guard, round, binary, tvm, amortize, cash, bond, parseDate,
    dateText, dateSolve, serial, depreciate, statistics, business};
})();
if (typeof module !== "undefined") module.exports = Finance;
