/* ===== 旋翼无人机性能计算器 — 前端逻辑 ===== */

"use strict";

// ---- Chart.js 全局配置 ----
Chart.defaults.color = "#8b949e";
Chart.defaults.borderColor = "#30363d";
Chart.defaults.font.family = "'Inter','Segoe UI',sans-serif";
Chart.defaults.font.size = 12;

// ---- 颜色常量 ----
const C = {
  blue:   "#58a6ff",
  green:  "#3fb950",
  orange: "#d29922",
  red:    "#f85149",
  purple: "#bc8cff",
  cyan:   "#39d353",
  grid:   "rgba(48,54,61,0.6)",
};

// ---- 图表实例 ----
let chartCT = null, chartFM = null, chartPower = null, chartCQ = null;

// ---- 桨距角滑块联动 ----
const sliderTheta = document.getElementById("theta");
const labelTheta  = document.getElementById("theta-val");

sliderTheta.addEventListener("input", () => {
  labelTheta.textContent = `${sliderTheta.value}°`;
  updateSliderFill(sliderTheta);
});

function updateSliderFill(slider) {
  const min = parseFloat(slider.min), max = parseFloat(slider.max);
  const val = parseFloat(slider.value);
  const pct = ((val - min) / (max - min)) * 100;
  slider.style.setProperty("--pct", pct + "%");
}
updateSliderFill(sliderTheta);

// ---- 收集输入参数 ----
function getParams() {
  return {
    radius:     parseFloat(document.getElementById("radius").value),
    chord:      parseFloat(document.getElementById("chord").value),
    rpm:        parseFloat(document.getElementById("rpm").value),
    blades:     parseInt(document.getElementById("blades").value),
    lift_slope: parseFloat(document.getElementById("lift_slope").value),
    drag_coef:  parseFloat(document.getElementById("drag_coef").value),
    density:    parseFloat(document.getElementById("density").value),
    theta:      parseFloat(sliderTheta.value),
  };
}

// ---- 验证参数 ----
function validate(p) {
  if (p.radius <= 0)        return "旋翼半径必须大于 0";
  if (p.chord <= 0)         return "桨叶弦长必须大于 0";
  if (p.chord >= p.radius)  return "桨叶弦长不能大于旋翼半径";
  if (p.rpm <= 0)           return "转速 RPM 必须大于 0";
  if (p.blades < 1)         return "桨叶数至少为 1";
  if (p.lift_slope <= 0)    return "升力线斜率必须大于 0";
  if (p.drag_coef < 0)      return "阻力系数不能为负";
  if (p.density <= 0)       return "空气密度必须大于 0";
  return null;
}

// ---- 状态栏更新 ----
function setStatus(type, msg) {
  const dot  = document.getElementById("status-dot");
  const text = document.getElementById("status-text");
  dot.className = `status-dot ${type}`;
  text.textContent = msg;
}

// ---- 加载遮罩 ----
function setLoading(on) {
  document.getElementById("loading-overlay").classList.toggle("show", on);
}

// ---- 格式化数字 ----
const fmt = (v, d=4) => isFinite(v) ? v.toFixed(d) : "—";
const fmtPow = (v) => {
  if (!isFinite(v)) return "—";
  if (v >= 1000) return (v/1000).toFixed(2) + " kW";
  return v.toFixed(2) + " W";
};

// ---- 更新指标卡 ----
function updateMetrics(pt) {
  document.getElementById("val-CT").textContent = fmt(pt.CT, 4);
  document.getElementById("val-CQ").textContent = fmt(pt.CQ, 5);
  document.getElementById("val-FM").textContent = fmt(pt.FM, 3);
  document.getElementById("val-thrust").textContent = fmt(pt.thrust, 3);
  document.getElementById("val-power").textContent  = fmtPow(pt.power);
}

// ---- 更新派生参数 ----
function updateDerived(d) {
  document.getElementById("d-sigma").textContent    = fmt(d.sigma, 4);
  document.getElementById("d-tipspeed").textContent = fmt(d.tip_speed, 1) + " m/s";
  document.getElementById("d-omega").textContent    = fmt(d.omega, 1) + " r/s";
  document.getElementById("d-area").textContent     = fmt(d.disk_area, 5) + " m²";
}

// ---- 更新 FM 进度环 ----
function updateFMRing(fm) {
  const circumference = 2 * Math.PI * 32;
  const offset = circumference * (1 - Math.min(fm, 1));
  const ring = document.getElementById("fm-ring-val");
  ring.style.strokeDasharray  = `${circumference}`;
  ring.style.strokeDashoffset = `${offset}`;

  const pct = Math.round(Math.min(fm, 1) * 100);
  document.getElementById("fm-pct").textContent = pct + "%";

  // 颜色映射
  const color = fm >= 0.75 ? C.green : fm >= 0.5 ? C.orange : C.red;
  ring.style.stroke = color;
  document.getElementById("fm-pct").style.color = color;
  document.getElementById("fm-pct-sub").style.color = color;

  // 文字描述
  const desc = fm >= 0.80 ? "优秀" : fm >= 0.65 ? "良好" : fm >= 0.45 ? "一般" : "偏低";
  document.getElementById("fm-desc-word").textContent = desc;
  document.getElementById("fm-desc-val").textContent  = fmt(fm, 3);
}

// ---- 通用图表配置 ----
function baseOptions(yLabel, yMin) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: "index", intersect: false },
    plugins: {
      legend: { display: true, position: "top",
        labels: { boxWidth: 10, padding: 12, usePointStyle: true } },
      tooltip: {
        backgroundColor: "#161b22",
        borderColor: "#30363d", borderWidth: 1,
        padding: 10,
        callbacks: {
          label: ctx => ` ${ctx.dataset.label}: ${ctx.parsed.y.toFixed(5)}`
        }
      }
    },
    scales: {
      x: {
        title: { display: true, text: "集体桨距角 θ (°)", color: "#8b949e" },
        grid: { color: C.grid },
        ticks: { maxTicksLimit: 10 }
      },
      y: {
        title: { display: true, text: yLabel, color: "#8b949e" },
        grid: { color: C.grid },
        min: yMin ?? undefined,
      }
    },
    animation: { duration: 400 }
  };
}

// ---- 绘制垂直辅助线插件 ----
function makeVertLinePlugin(thetaVal) {
  return {
    id: "vertLine",
    afterDraw(chart) {
      const xScale = chart.scales.x;
      const x = xScale.getPixelForValue(thetaVal);
      const { ctx, chartArea: { top, bottom } } = chart;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x, top); ctx.lineTo(x, bottom);
      ctx.strokeStyle = "rgba(88,166,255,0.4)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.restore();
    }
  };
}

// ---- 初始化 / 更新图表 ----
function buildCharts(curve, theta) {
  const th = curve.theta;

  // 1. CT vs θ
  const ctCtx = document.getElementById("chart-CT").getContext("2d");
  if (chartCT) chartCT.destroy();
  chartCT = new Chart(ctCtx, {
    type: "line",
    data: {
      labels: th.map(v => v.toFixed(1)),
      datasets: [{
        label: "CT (推力系数)",
        data: curve.CT,
        borderColor: C.blue,
        backgroundColor: "rgba(88,166,255,0.08)",
        fill: true,
        tension: 0.35,
        pointRadius: 0, pointHoverRadius: 5,
        borderWidth: 2,
      }]
    },
    options: baseOptions("CT", 0),
    plugins: [makeVertLinePlugin(theta)]
  });

  // 2. FM vs θ
  const fmCtx = document.getElementById("chart-FM").getContext("2d");
  if (chartFM) chartFM.destroy();
  chartFM = new Chart(fmCtx, {
    type: "line",
    data: {
      labels: th.map(v => v.toFixed(1)),
      datasets: [{
        label: "FM (悬停效率)",
        data: curve.FM,
        borderColor: C.green,
        backgroundColor: "rgba(63,185,80,0.08)",
        fill: true,
        tension: 0.35,
        pointRadius: 0, pointHoverRadius: 5,
        borderWidth: 2,
      }]
    },
    options: (() => {
      const o = baseOptions("FM (Figure of Merit)", 0);
      o.scales.y.max = 1.05;
      return o;
    })(),
    plugins: [makeVertLinePlugin(theta)]
  });

  // 3. 功率 vs θ
  const pwCtx = document.getElementById("chart-power").getContext("2d");
  if (chartPower) chartPower.destroy();
  const pwData   = curve.power.map(v => +v.toFixed(4));
  const iPwData  = curve.ideal_power.map(v => +v.toFixed(4));
  chartPower = new Chart(pwCtx, {
    type: "line",
    data: {
      labels: th.map(v => v.toFixed(1)),
      datasets: [
        {
          label: "需用功率 P (W)",
          data: pwData,
          borderColor: C.orange,
          backgroundColor: "rgba(210,153,34,0.08)",
          fill: false, tension: 0.35,
          pointRadius: 0, pointHoverRadius: 5, borderWidth: 2,
        },
        {
          label: "理想功率 Pi (W)",
          data: iPwData,
          borderColor: C.cyan,
          backgroundColor: "rgba(57,211,83,0.06)",
          fill: false, tension: 0.35,
          pointRadius: 0, pointHoverRadius: 5,
          borderDash: [5, 3], borderWidth: 1.5,
        }
      ]
    },
    options: baseOptions("功率 (W)", 0),
    plugins: [makeVertLinePlugin(theta)]
  });

  // 4. CQ vs θ
  const cqCtx = document.getElementById("chart-CQ").getContext("2d");
  if (chartCQ) chartCQ.destroy();
  chartCQ = new Chart(cqCtx, {
    type: "line",
    data: {
      labels: th.map(v => v.toFixed(1)),
      datasets: [{
        label: "CQ (扭矩系数)",
        data: curve.CQ,
        borderColor: C.purple,
        backgroundColor: "rgba(188,140,255,0.08)",
        fill: true, tension: 0.35,
        pointRadius: 0, pointHoverRadius: 5, borderWidth: 2,
      }]
    },
    options: baseOptions("CQ", 0),
    plugins: [makeVertLinePlugin(theta)]
  });
}

// ---- 主计算函数 ----
async function calculate() {
  const params = getParams();
  const err = validate(params);
  if (err) {
    setStatus("error", err);
    return;
  }

  setLoading(true);
  setStatus("loading", "正在计算…");

  try {
    const resp = await fetch("/calculate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
    const data = await resp.json();

    if (!resp.ok || data.error) {
      setStatus("error", data.error ?? "服务器错误");
      return;
    }

    updateMetrics(data.point);
    updateDerived(data.derived);
    updateFMRing(data.point.FM);
    buildCharts(data.curve, data.point.theta);
    setStatus("ready", `计算完成 — θ = ${data.point.theta}°，T = ${fmt(data.point.thrust, 3)} N，P = ${fmtPow(data.point.power)}`);

  } catch (e) {
    setStatus("error", "网络请求失败：" + e.message);
  } finally {
    setLoading(false);
  }
}

// ---- 回车触发计算 ----
document.querySelectorAll("input[type='number']").forEach(el => {
  el.addEventListener("keydown", e => { if (e.key === "Enter") calculate(); });
});

// ---- 页面加载时自动计算一次 ----
window.addEventListener("DOMContentLoaded", () => {
  // 初始化 FM 环
  const c = 2 * Math.PI * 32;
  document.getElementById("fm-ring-val").style.strokeDasharray = `${c}`;
  document.getElementById("fm-ring-val").style.strokeDashoffset = `${c}`;
  calculate();
});
