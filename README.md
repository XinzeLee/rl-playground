# RL Reward Function Playground

<!-- clone-stats:start -->
<p align="center">
  <a href="https://github.com/XinzeLee/rl-playground/graphs/traffic">
    <img src="https://img.shields.io/badge/Total_Clones-103-7c3aed?style=flat-square" alt="Total tracked repository clones: 103" />
  </a>
  <a href="https://github.com/XinzeLee/rl-playground/graphs/traffic">
    <img src="https://img.shields.io/badge/Unique_Clones-58-b45309?style=flat-square" alt="Unique repository cloners in the past 14 days: 58" />
  </a>
</p>

<p align="center"><sub>GitHub traffic (monitoring started on December 25, 2026) · cumulative tracked clones · Till 2026-12-29 UTC</sub></p>
<!-- clone-stats:end -->

[**Open the playground**](https://xinzelee.github.io/rl-playground/) and train a reinforcement learning controller for a simulated buck converter in your browser. Change one term in the reward and watch what happens to the output voltage, inductor current and duty cycle.

## Keep the output close to 9 V

Choose **Reward shape**, leave the training seed at **7** and click **+200**. Click **Freeze** to keep the first response in purple. Switch from **Squared error** to **Absolute error** and click **+200** again. Which controller spends more of the final 0.6 ms within ±0.2 V of the reference?

[![Absolute error and squared error compared after 200 episodes each, with the reward curve and the two converter responses](assets/rl-reward.png)](https://xinzelee.github.io/rl-playground/)

## Compare duty cycle changes and voltage error

Choose **Fast or smooth?**, clear any frozen result and set the training seed to **123**. Click **+200** with the **Duty change** weight at **150**, then click **Freeze**. Set the weight to **5000** and click **+200** again. Compare the typical duty step (**RMS ΔD**) with the voltage tracking error (**RMSE**). Repeat with seed **7**. Does a larger penalty always give you a smoother duty cycle?

[![Frozen response at a duty change weight of 150 compared with a weight of 5000, showing the voltage error and RMS duty change](assets/rl-duty.png)](https://xinzelee.github.io/rl-playground/)

## Run locally

Open [RL-Reward-Playground.html](RL-Reward-Playground.html) after downloading it, or open `index.html` alongside `style.css`, `dqn.js`, `plots.js` and `app.js`. Training works offline.

To develop or run tests, install Node.js 24.

```sh
npm run build  # regenerate the standalone HTML after editing the app
npm test       # check the standalone copy and run tests
```

The app and unit tests have no npm dependencies. See the [classroom experiments and benchmark results](docs/performance.md) or the [GitHub Actions setup guide](docs/actions.md).

## Attribution

Built by [Xinze Li](https://github.com/XinzeLee). The converter model and reward experiments are adapted from the [DQN buck converter notebook](https://github.com/XinzeLee/Fundamentals_of_AI_for_PE/blob/main/7_Reinforcement_Learning/RL_buck_control.ipynb). The interface follows [Neural Network Playground](https://github.com/XinzeLee/nn-playground).
