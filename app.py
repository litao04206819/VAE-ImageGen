"""
旋翼无人机性能计算器 - Flask 后端
基于叶素动量理论（BEMT）计算旋翼悬停性能
"""

from flask import Flask, render_template, request, jsonify
import numpy as np

app = Flask(__name__)


def solve_bemt(theta_deg: float, sigma: float, a: float, Cd0: float) -> dict:
    """
    联立叶素理论与动量理论，求解给定集体桨距角下的旋翼性能系数。

    BET:       CT = (σa/6)·θ - (σa/4)·λ
    Momentum:  λ  = √(CT/2)
    令 x=√CT，化为二次方程：x² + B·x + C = 0
    """
    theta = np.deg2rad(theta_deg)
    if theta <= 0:
        return {"CT": 0.0, "CQ": Cd0 * sigma / 8, "FM": 0.0, "lambda_i": 0.0}

    k1 = sigma * a / 6   # CT = k1·θ  (BET, no inflow)
    k2 = sigma * a / 4   # CT = k1·θ - k2·λ (BET, with inflow)

    # Quadratic coefficients for x = √CT
    B = k2 / np.sqrt(2)
    C = -k1 * theta
    discriminant = B ** 2 - 4 * C   # 4·A·C with A=1 → discriminant = B²+4k1θ

    if discriminant < 0:
        CT = 0.0
    else:
        x = (-B + np.sqrt(discriminant)) / 2
        CT = max(x ** 2, 0.0)

    lambda_i = np.sqrt(CT / 2) if CT > 0 else 0.0

    # 扭矩系数：型阻损失 + 诱导损失
    CQ = sigma * Cd0 / 8 + CT * lambda_i

    # 悬停效率（Figure of Merit）
    if CQ > 1e-12 and CT > 1e-12:
        FM = CT ** 1.5 / (np.sqrt(2) * CQ)
    else:
        FM = 0.0

    return {"CT": CT, "CQ": CQ, "FM": FM, "lambda_i": lambda_i}


def calculate_performance(R, c, RPM, N, a, Cd0, rho, theta_input):
    """
    计算旋翼全性能曲线（θ 从 0° 到 25°）以及指定桨距角处的点值。
    """
    Omega = RPM * 2 * np.pi / 60          # 角速度 (rad/s)
    A = np.pi * R ** 2                     # 桨盘面积 (m²)
    sigma = N * c / (np.pi * R)            # 旋翼实度
    tip_speed = Omega * R                  # 桨尖速度 (m/s)
    q = rho * A * tip_speed ** 2           # 动压参考量 (N)

    theta_arr = np.linspace(0, 25, 250)

    CT_list, CQ_list, FM_list = [], [], []
    T_list, P_list, Pi_list = [], [], []

    for th in theta_arr:
        res = solve_bemt(th, sigma, a, Cd0)
        CT = res["CT"]
        CQ = res["CQ"]
        FM = res["FM"]

        T = CT * q
        P = CQ * rho * A * tip_speed ** 3

        # 理想功率 Pi = T·vi，vi = √(T/(2ρA))
        if T > 0:
            vi = np.sqrt(T / (2 * rho * A))
            Pi = T * vi
        else:
            Pi = 0.0

        CT_list.append(round(CT, 6))
        CQ_list.append(round(CQ, 6))
        FM_list.append(round(min(FM, 1.0), 4))
        T_list.append(round(T, 4))
        P_list.append(round(P, 4))
        Pi_list.append(round(Pi, 4))

    # 当前桨距角的点值
    idx = int(np.argmin(np.abs(theta_arr - theta_input)))
    cur = solve_bemt(theta_input, sigma, a, Cd0)
    CT_cur = cur["CT"]
    CQ_cur = cur["CQ"]
    FM_cur = min(cur["FM"], 1.0)
    T_cur = CT_cur * q
    P_cur = CQ_cur * rho * A * tip_speed ** 3
    Pi_cur = T_cur * np.sqrt(T_cur / (2 * rho * A)) if T_cur > 0 else 0.0

    return {
        "curve": {
            "theta":  theta_arr.tolist(),
            "CT":     CT_list,
            "CQ":     CQ_list,
            "FM":     FM_list,
            "thrust": T_list,
            "power":  P_list,
            "ideal_power": Pi_list,
        },
        "point": {
            "theta":   theta_input,
            "CT":      round(CT_cur, 6),
            "CQ":      round(CQ_cur, 6),
            "FM":      round(FM_cur, 4),
            "thrust":  round(T_cur, 4),
            "power":   round(P_cur, 4),
            "ideal_power": round(Pi_cur, 4),
        },
        "derived": {
            "sigma":      round(sigma, 4),
            "tip_speed":  round(tip_speed, 2),
            "omega":      round(Omega, 2),
            "disk_area":  round(A, 6),
        },
    }


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/calculate", methods=["POST"])
def calculate():
    try:
        data = request.get_json(force=True)

        R      = float(data.get("radius",     0.15))
        c      = float(data.get("chord",      0.022))
        RPM    = float(data.get("rpm",        8000))
        N      = int(  data.get("blades",     4))
        a      = float(data.get("lift_slope", 5.73))
        Cd0    = float(data.get("drag_coef",  0.015))
        rho    = float(data.get("density",    1.225))
        theta  = float(data.get("theta",      10.0))

        # 基本校验
        if R <= 0 or c <= 0 or RPM <= 0 or N < 1 or a <= 0 or Cd0 < 0 or rho <= 0:
            return jsonify({"error": "输入参数不合法，请检查各项数值"}), 400
        if c >= R:
            return jsonify({"error": "桨叶弦长不能大于旋翼半径"}), 400

        result = calculate_performance(R, c, RPM, N, a, Cd0, rho, theta)
        return jsonify(result)

    except (ValueError, TypeError) as e:
        return jsonify({"error": f"参数解析错误：{str(e)}"}), 400
    except Exception as e:
        return jsonify({"error": f"计算错误：{str(e)}"}), 500


if __name__ == "__main__":
    print("旋翼无人机性能计算器已启动 → http://127.0.0.1:5000")
    app.run(debug=True, port=5000)
