# 旋翼无人机性能计算器

## 项目概述
基于叶素动量理论（BEMT）的旋翼无人机性能计算 Web 应用，使用 Python Flask 后端 + HTML/CSS/JavaScript 前端实现。

## 技术栈
| 层级 | 技术 |
|------|------|
| 后端 | Python 3.x + Flask |
| 计算 | NumPy（BEMT 数值求解） |
| 前端 | HTML5 / CSS3 / Vanilla JS |
| 图表 | Chart.js |

## 项目结构
```
├── CLAUDE.md           # 本文件
├── app.py              # Flask 主程序 & 计算核心
├── requirements.txt    # Python 依赖
├── templates/
│   └── index.html      # 单页应用主模板
└── static/
    ├── css/
    │   └── style.css   # 全局样式（现代深色主题）
    └── js/
        └── main.js     # 前端逻辑 & Chart.js 渲染
```

## 核心算法：叶素动量理论（BEMT）

### 符号定义
| 符号 | 含义 | 单位 |
|------|------|------|
| R | 旋翼半径 | m |
| c | 桨叶弦长 | m |
| Ω | 角速度 | rad/s |
| N | 桨叶数 | — |
| σ | 实度 = Nc/(πR) | — |
| a | 升力线斜率 | /rad |
| Cd0 | 翼型零升阻力系数 | — |
| ρ | 空气密度 | kg/m³ |
| θ | 集体桨距角 | deg |
| λ | 诱导速度比 = vi/(ΩR) | — |

### 联立求解方程组
叶素理论（BET）：
```
CT = (σa/6)·θ - (σa/4)·λ
```

动量理论（悬停）：
```
λ = √(CT / 2)
```

联立后令 x = √CT，化为二次方程求解：
```
x² + (σa/4)/√2 · x - (σa/6)·θ = 0
```

### 输出公式
```
扭矩系数  CQ = σCd0/8 + CT·λ
悬停效率  FM = CT^(3/2) / (√2 · CQ)
推力      T  = CT · ρ · A · (ΩR)²
需用功率  P  = CQ · ρ · A · (ΩR)³
理想功率  Pi = T · vi = T · √(T/(2ρA))
```

## API 接口
| 路由 | 方法 | 说明 |
|------|------|------|
| `/` | GET | 返回主页面 |
| `/calculate` | POST JSON | 接收参数，返回性能曲线 JSON |

## 运行方式
```bash
pip install flask numpy
python app.py
# 浏览器访问 http://127.0.0.1:5000
```

## 默认参数（小型四轴无人机）
- R = 0.15 m，c = 0.022 m，RPM = 8000
- N = 4 桨，a = 5.73 /rad，Cd0 = 0.015
- ρ = 1.225 kg/m³，θ = 10°
